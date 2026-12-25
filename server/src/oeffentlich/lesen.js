// Was alle lesen dürfen: die Liste, einen Vorschlag, ein Profil und einen Entwurf hinter einem geheimen Link. Diese Datei fragt nur die Sichten aus
// migrations/0302_sichten.sql und «gelöscht am» aus tombstone. So kann ein Fehler hier nichts Privates zeigen.

import { sameNumbers, siteModel } from "../ergebnisse/staende.js";
import { forOthers } from "../grafiken/oeffentlich.js";
import { handleOfLink } from "../konten/personen.js";
import { clock, db, files, hash, random } from "../plattform/index.js";
import { reply } from "../rahmen/antwort.js";
import { ApiError } from "../rahmen/fehler.js";
import { marksIn, shownContent } from "./grundlage.js";
import { draftBehind } from "./link.js";

const PAGE = 20;
const LOTS = 9999;

// ---- Person ------------------------------------------------------------------------------------------------------------------------------------------

/** Welche dieser Profile sieht man? Auf ein verborgenes oder privates führt kein Link. */
async function openHandles(handles) {
  const wanted = JSON.stringify([...new Set(handles.filter(Boolean))]);
  return new Set(
    (await db.all("SELECT handle FROM visible_profile WHERE handle IN (SELECT value FROM json_each(?))", wanted)).map(({ handle }) => handle),
  );
}

const isOver = ({ verification, expires_at }) => verification === "expired" || expires_at <= clock.now();

const authorView = (row, open) => ({
  name: row.author_name,
  handle: open.has(row.handle) ? row.handle : "",
  headline: row.author_headline,
  speaks_for: row.author_speaks_for,
  verification: row.public_label,
  verified_until: isOver(row) ? row.expires_at : null,
});

// ---- Karten -------------------------------------------------------------------------------------------------------------------------------------------

const CARD = `SELECT v.*, r.card, CASE WHEN instr(v.summary, '[[') THEN json_extract(r.result, '$.placeholders') END AS placeholders
  FROM visible_edition v LEFT JOIN visible_result r ON r.code = v.code AND r.number = v.number AND r.model_fingerprint = (
    SELECT x.model_fingerprint FROM visible_result x WHERE x.code = v.code AND x.number = v.number ORDER BY x.computed_at DESC LIMIT 1)
  WHERE v.is_current = 1`;

const cardView = (row, open, more = []) => {
  const known = JSON.parse(row.placeholders ?? "null");
  const marks = marksIn(row.summary).map((mark) => mark.slice(2, -2));
  return {
    code: row.code,
    kind: row.kind,
    title: row.title,
    summary: row.summary,
    edition: row.number,
    published_at: row.published_at,
    author: authorView(row, open),
    card: JSON.parse(row.card ?? "null"),
    ...(marks.length ? { placeholders: Object.fromEntries(marks.map((mark) => [mark, known?.[mark] ?? null])) } : {}),
    more,
  };
};

// ---- Liste --------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Ein Platz je Person, und alle, die für dieselbe Organisation sprechen, teilen sich einen (W-9). Wer beides tut, gehört zum Platz der Organisation. Sonst
 * hätte eine Person mit zwei Hüten zwei Plätze.
 * @param {{ handle: string | null, author_name: string, author_speaks_for: string }[]} rows
 * @returns {Map<string, object[]>} Name des Platzes -> was dazugehört. Der Name hängt nie davon ab, was jemand wann veröffentlicht
 */
export function placesOf(rows) {
  const parent = new Map();
  const root = (name) => {
    let top = name;
    while (parent.get(top) !== top) top = parent.get(top);
    return top;
  };
  const add = (name) => {
    if (!parent.has(name)) parent.set(name, name);
    return root(name);
  };
  const personOf = (row) => `person:${row.handle ?? row.author_name}`;
  for (const row of rows) {
    const person = add(personOf(row));
    if (!row.author_speaks_for) continue;
    const organisation = add(`organisation:${row.author_speaks_for.trim().toLowerCase()}`);
    const [first, second] = [person, organisation].sort();
    parent.set(second, first);
  }
  const places = new Map();
  for (const row of rows) {
    const name = root(personOf(row));
    places.set(name, [...(places.get(name) ?? []), row]);
  }
  return places;
}

/** Die Reihenfolge eines Loses: nach SHA-256 aus Losnummer und Name. Die Formel steht auf /regeln, jede Person kann sie nachrechnen. */
export async function drawn(lot, names) {
  const drawnNames = await Promise.all(names.map(async (name) => [await hash(`${lot}:${name}`), name]));
  return drawnNames.sort(([a], [b]) => (a < b ? -1 : 1)).map(([, name]) => name);
}

const plain = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function fits(row, { search = "", speaks_for = null, since = null, lever = null, path = null }) {
  const text = plain(`${row.title} ${row.summary} ${row.author_name}`);
  return (
    plain(search)
      .split(/\s+/)
      .every((word) => text.includes(word)) &&
    (speaks_for === null || (speaks_for === "organisation") === (row.author_speaks_for !== "")) &&
    (since === null || row.first_published_at >= since) &&
    (lever === null || JSON.parse(row.measures ?? "[]").includes(lever)) &&
    (path === null || JSON.parse(row.legal_path ?? "[]").includes(path))
  );
}

/** Was mit geltendem Recht gilt, in der Form Card. So steht über der Liste, womit sich alles vergleicht. */
async function reference() {
  const [known, model] = await Promise.all([files.json("daten/recht/referenz.json"), siteModel()]);
  if (known === null) throw new Error("daten/recht/referenz.json fehlt. Die Datei schreibt web/recht/bauen.py");
  return { ...known.card, model };
}

export async function listPublished({ query }) {
  const { kind, cursor } = query;
  const start = cursor === undefined ? 0 : Number(/^\d{1,6}$/.exec(cursor)?.[0] ?? Number.NaN);
  if (Number.isNaN(start) || (start > 0 && !query.lot)) throw new ApiError("invalid", { field: "cursor" });
  const lot = query.lot ?? random.int(1, LOTS);
  // Zuerst nur, was es zum Ordnen und Suchen braucht. Die Zahlen kommen danach für eine Seite.
  // first_published_at: Zählte die neuste Fassung, bliebe mit einem neuen Komma im Monat jeder Vorschlag «neu».
  const rows = await db.all(
    query.lever || query.path
      ? `SELECT v.code, v.handle, v.author_name, v.author_speaks_for, v.title, v.summary,
           (SELECT min(x.published_at) FROM visible_edition x WHERE x.code = v.code) AS first_published_at, json_extract(r.card, '$.measures') AS measures,
           json_extract(r.card, '$.legal_path') AS legal_path
         FROM visible_edition v LEFT JOIN visible_result r ON r.code = v.code AND r.number = v.number AND r.model_fingerprint = (
           SELECT x.model_fingerprint FROM visible_result x WHERE x.code = v.code AND x.number = v.number ORDER BY x.computed_at DESC LIMIT 1)
         WHERE v.is_current = 1 AND v.kind = ? ORDER BY v.code`
      : `SELECT v.code, v.handle, v.author_name, v.author_speaks_for, v.title, v.summary,
           (SELECT min(x.published_at) FROM visible_edition x WHERE x.code = v.code) AS first_published_at FROM visible_edition v WHERE v.is_current = 1 AND v.kind = ? ORDER BY v.code`,
    kind,
  );
  const places = placesOf(rows);
  const order = await drawn(lot, [...places.keys()]);
  // Welcher Vorschlag auf dem Platz steht, entscheidet dasselbe Los. Die andern stehen als Zeile daneben.
  const found = [];
  for (const name of order) {
    const all = places.get(name);
    const matching = all.filter((row) => fits(row, query));
    if (!matching.length) continue;
    const [first] = await drawn(
      lot,
      matching.map(({ code }) => code),
    );
    found.push({ code: first, more: all.filter(({ code }) => code !== first).map(({ code, title }) => ({ code, title })) });
  }
  const page = found.slice(start, start + PAGE);
  const cards = await db.all([CARD, "AND v.code IN (SELECT value FROM json_each(?))"].join(" "), JSON.stringify(page.map(({ code }) => code)));
  const open = await openHandles(cards.map(({ handle }) => handle));
  return {
    // Verschwindet einer genau jetzt, fehlt nur er
    items: page.flatMap(({ code, more }) => cards.filter((row) => row.code === code).map((row) => cardView(row, open, more))),
    next: found.length > start + PAGE ? String(start + PAGE) : null,
    lot,
    ...(kind === "proposal" ? { reference: await reference() } : {}),
  };
}

// ---- Ein Vorschlag ------------------------------------------------------------------------------------------------------------------------------------

/**
 * Was steht unter dieser Adresse? Die Tabelle dazu steht in server/README.md, «Lebenslauf eines Vorschlags».
 * @returns {Promise<{ state: "public" | "withdrawn" | "hidden" | "gone" | "none", row?: object, rows?: object[], rule?: string | null, gone?: object }>}
 *   row: die Fassung, die man lesen darf. Fehlt sie bei «withdrawn», gibt es unter dieser Adresse nur einen Hinweis
 */
export async function stateAt(code, number = null) {
  const [rows, hidden, gone] = await Promise.all([
    db.all("SELECT * FROM visible_edition WHERE code = ? ORDER BY number DESC", code),
    db.all("SELECT * FROM hidden_edition WHERE code = ? ORDER BY number DESC", code),
    db.all("SELECT * FROM tombstone WHERE code = ? ORDER BY number DESC", code),
  ]);
  const isHere = (one) => number === null || one.number === number;
  if (number === null) {
    const current = rows.find(({ is_current }) => is_current === 1);
    if (current) return { state: "public", row: current, rows };
  } else {
    const row = rows.find(isHere);
    if (row) return { state: row.withdrawn_at === null ? "public" : "withdrawn", row, rows };
  }
  const closed = hidden.find(isHere);
  if (closed) return { state: "hidden", kind: closed.kind, rule: closed.rule };
  if (number === null && rows.length) return { state: "withdrawn", kind: rows[0].kind, since: rows[0].withdrawn_at };
  const erased = gone.find(isHere);
  return erased ? { state: "gone", gone: { code, kind: erased.kind, gone_on: erased.gone_on } } : { state: "none" };
}

/** Das Ergebnis von der Freigabe, und das heutige, wenn das Modell inzwischen etwas anderes ergibt. */
async function resultsOf({ code, kind, number, published_at }) {
  const model = await siteModel(kind);
  const rows = await db.all("SELECT * FROM visible_result WHERE code = ? AND number = ? ORDER BY computed_at DESC", code, number);
  const first = rows.find(({ computed_at }) => computed_at <= published_at) ?? rows.at(-1);
  const now = rows.find(({ model_fingerprint }) => model_fingerprint === model.fingerprint);
  const [result, today] = [first, now].map((row) => (row ? JSON.parse(row.result) : null));
  const isOther = result !== null && today !== null && !sameNumbers(result, today);
  const corrected = [first, isOther ? now : null].map((row) => row?.corrected_at).filter(Boolean);
  return {
    result,
    result_now: isOther ? today : null,
    same_with: result !== null && today !== null && !isOther ? model : null,
    card: JSON.parse(first?.card ?? "null"),
    card_now: isOther ? JSON.parse(now.card ?? "null") : null,
    corrected_at: corrected.sort().at(-1) ?? null,
  };
}

export async function getPublished({ path, query }) {
  const found = await stateAt(path.code, query.edition ?? null);
  if (found.state === "none") throw new ApiError("not_found");
  if (found.state === "gone") return reply(410, found.gone);
  const base = { code: path.code, kind: found.row?.kind ?? found.kind, state: found.state };
  if (!found.row) return { ...base, state_since: found.since ?? null, ...(found.state === "hidden" ? { rule: found.rule } : {}) };
  const { row, rows } = found;
  const newest = rows.find(({ is_current }) => is_current === 1);
  return {
    ...base,
    state_since: row.withdrawn_at ?? row.published_at,
    rule: null,
    edition: row.number,
    newest: newest && newest.number !== row.number ? newest.number : null,
    title: row.title,
    summary: row.summary,
    author: authorView(row, await openHandles([row.handle])),
    interests: JSON.parse(row.author_interests),
    content: shownContent(row),
    ...(await resultsOf(row)),
    statement: row.statement === null ? null : { text: row.statement, by: row.statement_by },
    license: row.license,
    published_at: row.published_at,
    editions: rows.map(({ number, withdrawn_at, published_at, change_note }) => ({
      number,
      state: withdrawn_at === null ? "public" : "withdrawn",
      published_at,
      change_note,
    })),
  };
}

/** Der Entwurf hinter einem geheimen Link. Der Schlüssel steht nie in einer Adresse und nie in einer Meldung. */
export async function getShared({ body }) {
  const row = await draftBehind(body.token);
  if (!row) throw new ApiError("not_found");
  const content = forOthers(row.kind, JSON.parse(row.draft));
  return {
    code: row.code,
    kind: row.kind,
    state: "shared_draft",
    state_since: row.updated_at,
    rule: null,
    edition: null,
    newest: null,
    title: row.title,
    summary: content.summary ?? "",
    author: {
      name: row.author_name,
      handle: "",
      headline: row.author_headline,
      speaks_for: "",
      verification: row.public_label,
      verified_until: null,
    },
    interests: JSON.parse(row.author_interests ?? "null"),
    content,
    result: null,
    result_now: null,
    same_with: null,
    card: null,
    card_now: null,
    corrected_at: null,
    statement: null,
    license: "CC-BY-4.0",
    published_at: null,
    editions: [],
  };
}

// ---- Profil ------------------------------------------------------------------------------------------------------------------------------------------

const LINK_CODE = /^[2-9A-Z]{6}$/;

/** Das Profil unter seiner Adresse oder unter der Kennung aus dem «Link zurück». Null, wenn man es nicht sieht. */
export async function profileAt(name) {
  const handle = LINK_CODE.test(name) ? await handleOfLink(name) : name;
  if (handle === null) return null;
  const row = await db.one("SELECT * FROM visible_profile WHERE handle = ?", handle);
  if (row) return row;
  return (await db.value("SELECT 1 FROM hidden_profile WHERE handle = ?", handle)) === 1 ? "hidden" : null;
}

export async function getPerson({ path }) {
  const row = await profileAt(path.handle);
  if (row === null) throw new ApiError("not_found");
  if (row === "hidden") return { state: "hidden" };
  const cards = await db.all([CARD, "AND v.handle = ? ORDER BY v.published_at DESC, v.code"].join(" "), row.handle);
  const open = new Set([row.handle]);
  return {
    state: "public",
    author: {
      name: row.display_name,
      handle: row.handle,
      headline: row.headline,
      speaks_for: row.speaks_for,
      verification: row.public_label,
      verified_until: isOver(row) ? row.expires_at : null,
    },
    about: row.about,
    website: row.website,
    interests: JSON.parse(row.interests ?? "null"),
    documents: cards.map((card) => cardView(card, open)),
  };
}
