// Die nächtliche Kopie. Der Server liest beide Datenbanken, verschlüsselt sie und legt sie bei einem zweiten Anbieter in der Schweiz ab.
//
// - **Lesen kann sie niemand ausser zwei Personen.** Verschlüsselt wird mit ihren öffentlichen Schlüsseln (JWE nach RFC 7516, Bibliothek jose). Die
//   geheimen liegen in ihren Passwortspeichern. Der Server kann seine eigenen Kopien nicht mehr öffnen.
// - **Löschen kann sie niemand.** Jedes Stück ist 26 Tage gesperrt, auch für den Schlüssel des Servers. Danach räumt der Speicher selbst auf.
// - **Unterschieben lässt sich keine.** Zuletzt kommt das Verzeichnis mit einem Prüfwert je Stück, unterschrieben mit dem Geheimnis des Servers.
//   Fehlt es, ist die Kopie unvollständig und zählt nicht. Die Namen enden zufällig, damit niemand schon vorher etwas unter ihnen ablegt.
//
// Was nach dem Zurückspielen ohnehin endet (Sitzungen, Codes, wartende Mails, Zähler), kommt gar nicht erst hinein.
//
// Die zweite Datenbank mit der Löschliste liegt zusätzlich allein im Ordner «liste/», nach jeder Änderung neu. Gehen beide Datenbanken zugleich verloren,
// weiss sie auch noch, was erst nach der letzten Nacht gelöscht wurde.

import { GeneralEncrypt, generalDecrypt } from "jose";
import { storage } from "../plattform/ablage.js";
import { clock, db, hash, keyedHash, random, sameText, secondDb, secret } from "../plattform/index.js";
import { pack } from "../plattform/packen.js";

/** So lange kann eine Kopie niemand löschen. Danach löscht sie der Speicher, spätestens am 30. Tag. Er rundet zweimal auf ganze Tage (betrieb/ablage.js). */
export const LOCKED_DAYS = 26;
const WITHOUT_ROWS = new Set(["auth_session", "auth_token", "mail_code", "mail_queue", "counter"]);
const PIECE = 4_000_000; // Zeichen je Stück. Der Server hat 128 MB Speicher, und ein Stück liegt darin mehrmals: als Zeilen, als Text, gepackt, verschlüsselt
const CONTENTS = "inhalt.json";
const LISTS = "liste/";

/** Diese Kopie taugt nicht: halb, beschädigt, verändert oder nicht von uns. Ist nur der Speicher gerade nicht erreichbar, kommt ein anderer Fehler. */
export class Unusable extends Error {}

// ---- Lesen ----------------------------------------------------------------------------------------------------------------------------------

// Hier stehen Namen von Tabellen und Spalten im SQL-Text, denn für sie gibt es kein Fragezeichen. Sie kommen aus der Datenbank selbst, nie von aussen.
const quoted = (name) => {
  if (!/^\w+$/.test(name)) throw new TypeError(`Unerwarteter Name ${name}`);
  return `"${name}"`;
};

async function schemaOf(database) {
  const all = await database.all("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'");
  return all.filter((entry) => !entry.name.startsWith("_cf_")).map((entry) => ({ ...entry }));
}

/** Zuerst die Tabellen, auf die andere zeigen. In dieser Reihenfolge lassen sie sich füllen. */
function parentsFirst(tables) {
  const known = new Map(tables.map((table) => [table.name, table]));
  const depth = (name, trail = []) =>
    1 + Math.max(0, ...known.get(name).links.map(({ target }) => (target === name || trail.includes(target) ? 0 : depth(target, [...trail, name]))));
  return tables.toSorted((a, b) => depth(a.name) - depth(b.name) || a.name.localeCompare(b.name));
}

/**
 * In dieser Reihenfolge wird gelesen, denn Menschen schreiben und löschen auch, während die Kopie entsteht. Zuerst, was mit dem Konto oder dem Dokument
 * verschwindet, erst danach dieses selbst. Wird es dazwischen gelöscht, zeigen die Zeilen ins Leere, und beim Einspielen fallen sie weg. Zuletzt, was
 * bleibt und nur geleert wird, wie eine Meldung. Vor dem Konto gelesen, stünde darin noch alles von einer Person, die es nicht mehr gibt.
 */
function readingOrder(tables) {
  const known = new Map(tables.map((table) => [table.name, table]));
  const stays = (name, trail = []) => {
    const links = known.get(name).links.filter(({ target }) => target !== name && !trail.includes(target));
    const bound = links.filter((link) => link.on_delete !== "SET NULL");
    return bound.length ? bound.some(({ target }) => stays(target, [...trail, name])) : links.length > 0;
  };
  const sorted = parentsFirst(tables);
  const last = sorted.filter(({ name }) => stays(name));
  return [...sorted.filter((table) => !last.includes(table)).reverse(), ...last];
}

/** Tabellen mit Spalten und Verweisen. */
async function tablesOf(database, schema) {
  const tables = [];
  for (const { name } of schema.filter((entry) => entry.type === "table")) {
    const columns = (await database.all("SELECT name FROM pragma_table_info(?)", name)).map((row) => row.name);
    const links = await database.all(
      'SELECT id, seq, "table" AS target, "from" AS field, "to" AS key, on_delete FROM pragma_foreign_key_list(?) ORDER BY id, seq',
      name,
    );
    tables.push({ name, columns, links: links.map((link) => ({ ...link })) });
  }
  return readingOrder(tables);
}

/** Liest eine Tabelle in Stücken: so viele Zeilen, wie in PIECE Zeichen passen, mindestens eine. */
async function* piecesOf(database, { name, columns }) {
  const table = quoted(name);
  const size = columns.map((column) => `coalesce(length(${quoted(column)}), 0)`).join(" + ");
  const next = ["SELECT rowid AS at,", size, "AS size FROM", table, "WHERE rowid > ?1 ORDER BY rowid LIMIT 1000"].join(" "); // nie alles, was noch kommt
  const sql = [
    `SELECT rowid AS "#", * FROM`,
    table,
    "WHERE rowid > ?1 AND rowid <= coalesce((SELECT max(at) FROM (SELECT at, sum(size) OVER (ORDER BY at) AS total FROM (",
    next,
    ")) WHERE total <= ?2), (SELECT min(rowid) FROM",
    table,
    "WHERE rowid > ?1)) ORDER BY rowid",
  ].join(" ");
  for (let last = -1; ; ) {
    const rows = await database.all(sql, last, PIECE);
    if (!rows.length) return;
    yield rows.map((row) => columns.map((column) => row[column]));
    last = rows.at(-1)["#"];
  }
}

// ---- Packen und verschlüsseln ---------------------------------------------------------------------------------------------------------------

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Zwei Schlüssel gehören zusammen: der öffentliche steht in den Einstellungen des Servers, der geheime im Passwortspeicher einer Person. Beide sind eine
// Zeile Text, damit man sie kopieren kann.
const CURVE = { name: "ECDH", namedCurve: "P-256" };
const SECRET_START = "openahv-kopie-";
const toText = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/[+/=]/g, (sign) => ({ "+": "-", "/": "_", "=": "" })[sign]);
const toBytes = (text) => Uint8Array.from(atob(text.replace(/[-_]/g, (sign) => ({ "-": "+", _: "/" })[sign])), (sign) => sign.charCodeAt(0));

/** Ein neues Paar für eine Person. @returns {Promise<{ open: string, secret: string }>} open: «person-1=…» */
export async function newKeyPair(name) {
  if (!/^[a-z0-9-]{2,30}$/.test(name)) throw new TypeError("Der Name besteht aus kleinen Buchstaben, Ziffern und Strichen, zum Beispiel person-1");
  const { publicKey, privateKey } = await crypto.subtle.generateKey(CURVE, true, ["deriveBits"]);
  const [open, hidden] = [await crypto.subtle.exportKey("raw", publicKey), await crypto.subtle.exportKey("pkcs8", privateKey)];
  return { open: `${name}=${toText(open)}`, secret: SECRET_START + toText(hidden) };
}

/** Der geheime Schlüssel aus der Zeile im Passwortspeicher. */
export async function secretKey(text) {
  const line = text.trim();
  if (!line.startsWith(SECRET_START)) throw new Error(`Der geheime Schlüssel beginnt mit «${SECRET_START}»`);
  return crypto.subtle.importKey("pkcs8", toBytes(line.slice(SECRET_START.length)), CURVE, false, ["deriveBits"]);
}

/** Die öffentlichen Schlüssel der Personen, die eine Kopie öffnen können. */
async function readers() {
  const lines = secret("OPENAHV_KOPIE_FUER")
    .split(/[\s,]+/)
    .filter(Boolean);
  const people = lines.map((line) => /^([a-z0-9-]{2,30})=([\w-]{87})$/.exec(line));
  if (!people.length || people.includes(null))
    throw new Error("OPENAHV_KOPIE_FUER: für jede Person «name=öffentlicher Schlüssel», mit Komma getrennt");
  return Promise.all(people.map(async ([, kid, key]) => ({ kid, key: await crypto.subtle.importKey("raw", toBytes(key), CURVE, true, []) })));
}

async function seal(content, people) {
  let jwe = new GeneralEncrypt(pack(encoder.encode(JSON.stringify(content)))).setProtectedHeader({ enc: "A256GCM", cty: "application/gzip" });
  for (const { kid, key } of people) jwe = jwe.addRecipient(key).setUnprotectedHeader({ alg: "ECDH-ES+A256KW", kid });
  return JSON.stringify(await jwe.encrypt());
}

/** Öffnet ein Stück mit dem geheimen Schlüssel einer der Personen. */
async function open(text, key) {
  const { plaintext } = await generalDecrypt(JSON.parse(text), key);
  return new Response(new Blob([plaintext]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
}

const signature = (contents) => keyedHash("sicherung", JSON.stringify(contents));

/**
 * Legt eine Kopie beider Datenbanken ab, oder nur die Löschliste.
 * @param {{ listOnly?: boolean }} [what]
 * @returns {Promise<{ folder: string, rows: Record<string, number> }>}
 */
export async function writeCopy({ listOnly = false } = {}) {
  const place = storage();
  const people = await readers();
  const started_at = clock.now();
  const folder = `${listOnly ? LISTS : ""}${started_at.slice(0, 19).replace(/:/g, "-")}-${random.id().slice(-8)}`;
  const lockedUntil = clock.plus({ days: LOCKED_DAYS });
  const pieces = [];
  const rows = {};
  async function put(content, count = 0) {
    const text = await seal(content, people);
    const name = `${folder}/${String(pieces.length + 1).padStart(4, "0")}-${random.id().slice(-8)}.jwe`;
    await place.put(name, encoder.encode(text), { lockedUntil });
    pieces.push({ name, sha256: await hash(text), database: content.database, table: content.table ?? null, rows: count });
  }
  for (const [name, database] of Object.entries(listOnly ? { second: secondDb } : { main: db, second: secondDb })) {
    const schema = await schemaOf(database);
    const tables = await tablesOf(database, schema);
    await put({ database: name, schema, tables });
    for (const table of tables) {
      let count = 0;
      if (!WITHOUT_ROWS.has(table.name))
        for await (const part of piecesOf(database, table)) {
          await put({ database: name, table: table.name, rows: part }, part.length);
          count += part.length;
        }
      rows[`${name}.${table.name}`] = count;
    }
  }
  const contents = { format: 1, started_at, finished_at: clock.now(), pieces, rows };
  const text = JSON.stringify({ ...contents, signature: await signature(contents) });
  await place.put(`${folder}/${CONTENTS}`, encoder.encode(text), { lockedUntil });
  // Dieser Name ist bekannt, sobald das erste Stück daliegt, und im Speicher zählt immer die erste Datei. War jemand schneller, taugt die Kopie nichts
  const kept = await place.get(`${folder}/${CONTENTS}`);
  if (!kept || decoder.decode(kept) !== text) throw new Error("Im Speicher liegt nicht, was der Server abgelegt hat");
  return { folder, rows };
}

// ---- Zurück ---------------------------------------------------------------------------------------------------------------------------------

/** Das Verzeichnis einer Kopie, oder null, wenn es fehlt oder keines ist. Ob es von uns stammt, sagt erst `isOurs`. */
async function contentsOf(place, folder) {
  const bytes = await place.get(`${folder}/${CONTENTS}`);
  try {
    const contents = JSON.parse(decoder.decode(bytes));
    return Array.isArray(contents.pieces) && Number.isInteger(contents.rows["main.member"] ?? contents.rows["second.stop_list"]) ? contents : null;
  } catch {
    return null;
  }
}

/** Trägt sie unsere Unterschrift, und liegen ihre Stücke im selben Ordner? Sonst sähe eine alte Kopie an einem neuen Ort aus wie die neuste. */
async function isOurs(folder, { signature: given, ...contents }) {
  return sameText(String(given), await signature(contents)) && contents.pieces.every(({ name }) => String(name).startsWith(`${folder}/`));
}

/**
 * Alle vollständigen Kopien, die neuste zuerst.
 * @param {{ check?: boolean }} [more] check: sagt mit `ours`, ob sie unsere Unterschrift trägt. Dafür braucht es das Geheimnis des Servers
 * @returns {Promise<{ folder: string, finished_at: string, rows: Record<string, number>, ours?: boolean }[]>}
 */
export async function listCopies({ check = false } = {}) {
  const place = storage();
  const found = [];
  for (const folder of (await place.folders()).reverse()) {
    if (`${folder}/` === LISTS) continue;
    const contents = await contentsOf(place, folder);
    if (contents) found.push({ folder, ...contents, ...(check && { ours: await isOurs(folder, contents) }) });
  }
  return found;
}

/**
 * Holt eine Kopie, prüft sie und öffnet sie.
 * @param {string} folder @param {CryptoKey} key geheimer Schlüssel einer der beiden Personen
 * @returns {Promise<{ finished_at: string, main: Loaded, second: Loaded }>} Loaded: `{ schema, tables: [{ name, columns, links, rows }] }`
 */
export async function readCopy(folder, key) {
  const place = storage();
  const contents = await contentsOf(place, folder);
  if (!contents) throw new Unusable(`Die Kopie ${folder} gibt es nicht, oder sie ist unvollständig`);
  if (!(await isOurs(folder, contents))) throw new Unusable("Diese Kopie hat nicht unser Server gemacht, oder jemand hat sie verändert");
  const copy = { finished_at: contents.finished_at };
  for (const piece of contents.pieces) {
    const bytes = await place.get(piece.name);
    const sealed = bytes && decoder.decode(bytes);
    if (!sealed || (await hash(sealed)) !== piece.sha256) throw new Unusable(`Das Stück ${piece.name} fehlt oder ist beschädigt`);
    const { database, schema, tables, table, rows } = await open(sealed, key);
    if (schema) copy[database] = { schema, tables: tables.map((entry) => ({ ...entry, rows: [] })) };
    else copy[database].tables.find((entry) => entry.name === table).rows.push(...rows);
  }
  return copy;
}

/**
 * Die neuste Löschliste, die für sich allein im Speicher liegt. Halbe, veränderte und untergeschobene zählen nicht. Antwortet der Speicher nicht, scheitert
 * es, statt still eine ältere zu nehmen, denn darin fehlte, was seither gelöscht wurde.
 * @param {CryptoKey} key @returns {Promise<{ finished_at: string, second: Loaded } | null>}
 */
export async function newestList(key) {
  for (const folder of (await storage().folders(LISTS)).reverse()) {
    try {
      return await readCopy(folder, key);
    } catch (error) {
      if (!(error instanceof Unusable)) throw error;
    }
  }
  return null;
}

const BATCH = { steps: 50, letters: 1_000_000 };
async function inSteps(target, steps) {
  let [batch, letters] = [[], 0];
  for (const step of steps) {
    const size = step.reduce((sum, value) => sum + (typeof value === "string" ? value.length : 8), 0);
    if (batch.length === BATCH.steps || (batch.length && letters + size > BATCH.letters)) {
      await target.batch(batch);
      [batch, letters] = [[], 0];
    }
    batch.push(step);
    letters += size;
  }
  await target.batch(batch);
}

/**
 * Dieselbe Zeile kann zweimal dastehen, wenn jemand sie ersetzte, während die Kopie las, zum Beispiel mit neuen Ersatzcodes. Es gilt die spätere. Was
 * einmalig sein muss, weiss die neue Datenbank.
 */
async function withoutTwice(target, { name, columns, rows }) {
  const unique = await target.all(
    `SELECT group_concat(i.name) AS fields FROM pragma_index_list(?) l JOIN pragma_index_info(l.name) i WHERE l."unique" = 1 AND l.partial = 0 GROUP BY l.name`,
    name,
  );
  const known = unique.map(({ fields }) => ({ at: fields.split(",").map((field) => columns.indexOf(field)), values: new Set() }));
  const latest = rows.toReversed().filter((row) => {
    const own = known
      .map(({ at, values }) => ({ values, key: at.map((index) => row[index]) }))
      .filter(({ key }) => !key.includes(null))
      .map(({ values, key }) => ({ values, key: JSON.stringify(key) }));
    if (own.some(({ values, key }) => values.has(key))) return false;
    for (const { values, key } of own) values.add(key);
    return true;
  });
  return latest.reverse();
}

/** Nimmt heraus, was auf etwas zeigt, das es nicht gibt. Das kann nur entstehen, wenn während des Lesens etwas verschwand oder dazukam. */
function withoutLoose(tables) {
  const known = new Map();
  let loose = 0;
  for (const table of tables) {
    const groups = Object.values(Object.groupBy(table.links, (link) => link.id)).filter((group) => group[0].target !== table.name);
    const at = (row, fields) => fields.map((field) => row[table.columns.indexOf(field)]);
    table.rows = table.rows.filter((row) => {
      for (const group of groups) {
        const values = at(
          row,
          group.map((link) => link.field),
        );
        if (values.includes(null)) continue;
        const parent = known.get(group[0].target);
        const keys = group.map((link) => link.key);
        const index = parent.index(keys);
        if (index.has(JSON.stringify(values))) continue;
        loose += 1;
        return false; // auch wenn der Verweis leer sein dürfte: Eine Meldung ohne ihre Person fände beim Löschen niemand mehr
      }
      return true;
    });
    const indexes = new Map();
    known.set(table.name, {
      index(keys) {
        const name = keys.join();
        if (!indexes.has(name)) indexes.set(name, new Set(table.rows.map((row) => JSON.stringify(at(row, keys)))));
        return indexes.get(name);
      },
    });
  }
  return loose;
}

/**
 * Spielt eine der beiden Datenbanken aus einer Kopie in eine leere ein. Zuerst die Tabellen und Zeilen, erst danach Regeln und Sichten, denn die Regeln
 * wachen über Änderungen und nicht über das Einspielen.
 * @param {typeof db} target leere Datenbank @param {{ schema: object[], tables: object[] }} loaded
 * @returns {Promise<{ rows: number, loose: number }>}
 */
export async function loadInto(target, { schema, tables }) {
  if ((await schemaOf(target)).length) throw new Error("Die Datenbank ist nicht leer. Eine Kopie kommt immer in eine neue");
  const sorted = parentsFirst(tables);
  const create = (types) => schema.filter((entry) => types.includes(entry.type)).map((entry) => [entry.sql]);
  const order = new Map(sorted.map((table, index) => [table.name, index]));
  await inSteps(
    target,
    schema
      .filter((entry) => entry.type === "table")
      .sort((a, b) => order.get(a.name) - order.get(b.name))
      .map((entry) => [entry.sql]),
  );
  for (const table of sorted) table.rows = await withoutTwice(target, table);
  const loose = withoutLoose(sorted);
  let rows = 0;
  for (const { name, columns, links, rows: all } of sorted) {
    const insert = ["INSERT INTO", quoted(name), `(${columns.map(quoted).join(", ")})`, "VALUES", `(${columns.map(() => "?").join(", ")})`].join(" ");
    // Zeigt eine Zeile auf eine andere derselben Tabelle, kommt dieser Verweis erst, wenn alle da sind
    const own = links
      .filter((link) => link.target === name)
      .map((link) => ({ ...link, at: columns.indexOf(link.field), keyAt: columns.indexOf(link.key) }));
    await inSteps(
      target,
      all.map((row) => [insert, ...row.map((value, index) => (own.some((link) => link.at === index) ? null : value))]),
    );
    for (const { field, key, at, keyAt } of own) {
      const update = ["UPDATE", quoted(name), "SET", quoted(field), "= ? WHERE", quoted(key), "= ?"].join(" ");
      const there = new Set(all.map((row) => row[keyAt]));
      await inSteps(
        target,
        all.filter((row) => row[at] !== null && there.has(row[at])).map((row) => [update, row[at], row[keyAt]]),
      );
    }
    rows += all.length;
  }
  await inSteps(target, create(["index"]));
  await inSteps(target, create(["view"]));
  await inSteps(target, create(["trigger"]));
  const broken = await target.all("SELECT * FROM pragma_foreign_key_check");
  if (broken.length) throw new Error(`${broken.length} Verweise zeigen ins Leere`);
  return { rows, loose };
}
