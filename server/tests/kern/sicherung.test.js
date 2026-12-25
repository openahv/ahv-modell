// Die nächtliche Kopie: Sie enthält alles, niemand Fremdes kann sie lesen, ersetzen oder unterschieben, und sie lässt sich wieder einspielen.

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { LOCKED_DAYS, listCopies, loadInto, newestList, newKeyPair, readCopy, secretKey, writeCopy } from "../../src/kern/sicherung.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { database } from "../../src/plattform/db.js";
import { clock, db, secondDb } from "../../src/plattform/index.js";
import { sqliteDriver } from "../../src/plattform/sqlite.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { seed } from "../../werkzeuge/beispiele.js";
import { newServer } from "../hilfe/server.js";
import { fakeS3 } from "../hilfe/speicher.js";

const people = await Promise.all(["person-1", "person-2"].map(newKeyPair));
const publicKeys = people.map((entry) => entry.open).join(", ");
const [anna, beat] = await Promise.all(people.map((entry) => secretKey(entry.secret)));
const emptyDatabase = () => {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  return database(() => sqliteDriver(raw));
};

async function start(t, { filled = true } = {}) {
  const server = await newServer();
  if (filled) await seed();
  const place = fakeS3({ now: () => clock.now() });
  Object.assign(server.secrets, place.secrets, { OPENAHV_KOPIE_FUER: publicKeys });
  setOutside(place.answer);
  t.after(() => setOutside());
  return { server, place };
}
const everything = async (target) => {
  const result = {};
  for (const { type, name, sql } of await target.all(
    "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name <> 'sqlite_sequence' ORDER BY type, name",
  ))
    result[`${type} ${name}`] = [sql, type === "table" ? (await target.all(["SELECT * FROM", name].join(" "))).map((row) => ({ ...row })) : null];
  return result;
};
const EMPTY = ["auth_session", "auth_token", "mail_code", "mail_queue", "counter"];

test("hin und zurück ist alles gleich, in beiden Datenbanken, mit allen Regeln", async (t) => {
  await start(t);
  await secondDb.run("INSERT INTO stop_list (subject, what, at) VALUES ('x', 'erased', ?)", clock.now());
  const { folder, rows } = await writeCopy();
  assert.ok(rows["main.edition"] > 5 && rows["main.auth_passkey"] > 5, JSON.stringify(rows));
  for (const key of [anna, beat]) {
    const copy = await readCopy(folder, key);
    for (const [name, source] of [
      ["main", db],
      ["second", secondDb],
    ]) {
      const target = emptyDatabase();
      const { loose } = await loadInto(target, copy[name]);
      assert.equal(loose, 0);
      const [before, after] = [await everything(source), await everything(target)];
      for (const table of EMPTY) if (before[`table ${table}`]) before[`table ${table}`][1] = [];
      assert.deepEqual(after, before);
    }
  }
});

test("grosse Tabellen kommen in mehreren Stücken, und keine Zeile fehlt oder kommt doppelt", async (t) => {
  const { place } = await start(t, { filled: false });
  // In ein Konto passen drei davon, mehr lässt die Datenbank nicht zu
  await db.batch(
    Array.from({ length: 20 }, (_, index) => [
      ["INSERT INTO auth_user (id, email, createdAt, updatedAt) VALUES (?, ?, 'x', 'x')", `p${index}`, `p${index}@beispiel.test`],
      ["INSERT INTO member (id, created_at) VALUES (?, 'x')", `p${index}`],
    ]).flat(),
  );
  const text = (index) => JSON.stringify("ä".repeat(150_000) + index);
  for (let i = 0; i < 60; i += 1)
    await db.batch([
      [
        "INSERT INTO document (id, code, kind, owner_id, draft, created_at, updated_at) VALUES (?, ?, 'proposal', ?, ?, 'x', 'x')",
        `dokument-nummer-${1000 + i}-xx`,
        `C${10000 + i}`,
        `p${i % 20}`,
        text(i),
      ],
    ]);
  for (let i = 0; i < 1500; i += 500)
    await db.batch(
      Array.from({ length: 500 }, (_, index) => [
        "INSERT INTO audit_log (at, actor_id, action, object, reason) VALUES ('x', 'y', ?, 'z', 'Probe')",
        String(i + index),
      ]),
    );
  const { folder } = await writeCopy();
  const copy = await readCopy(folder, anna);
  const rowsOf = (name) => copy.main.tables.find((table) => table.name === name).rows;
  assert.deepEqual(
    rowsOf("document").map((row) => row[5]),
    Array.from({ length: 60 }, (_, index) => text(index)),
  );
  assert.equal(new Set(rowsOf("audit_log").map((row) => row[0])).size, 1500);
  const pieces = JSON.parse(place.versions.at(-1).body).pieces.filter((piece) => piece.table === "document");
  assert.ok(pieces.length >= 3, `${pieces.length} Stücke`);
});

test("im Speicher steht nichts Lesbares, und Sitzungen kommen gar nicht hinein", async (t) => {
  const { place, server } = await start(t);
  await db.run(
    "INSERT INTO auth_session (id, expiresAt, token, createdAt, updatedAt, userId) VALUES ('s', 'x', 'geheimer-token', 'x', 'x', 'beispiel-a')",
  );
  const { folder } = await writeCopy();
  const all = place.versions.map((entry) => entry.body.toString()).join("\n");
  assert.doesNotMatch(all, /Beispielperson|beispiel\.test|geheimer-token/);
  assert.ok(!all.includes(server.secrets.OPENAHV_GEHEIMNIS));
  assert.doesNotMatch(JSON.stringify(await readCopy(folder, anna)), /geheimer-token/);
  const stranger = await secretKey((await newKeyPair("fremd")).secret);
  await assert.rejects(readCopy(folder, stranger), /decryption/);
});

test("vier Wochen lang lässt sich nichts löschen, und verdecken nützt nichts", async (t) => {
  const { place, server } = await start(t);
  const { folder } = await writeCopy();
  const { s3Storage } = await import("../../src/plattform/ablage.js");
  const access = s3Storage({
    address: server.secrets.OPENAHV_ABLAGE,
    id: server.secrets.OPENAHV_ABLAGE_KENNUNG,
    key: server.secrets.OPENAHV_ABLAGE_SCHLUESSEL,
  });
  const originals = place.versions.map(({ key, id }) => ({ key, id }));
  for (const { key, id } of originals) {
    await assert.rejects(access.send("DELETE", `/${key}?versionId=${id}`), /403 AccessDenied/);
    advanceClock({ seconds: 1 });
    await access.put(key, new TextEncoder().encode("{}"), { lockedUntil: clock.plus({ days: 1 }) });
    await access.send("DELETE", `/${key}`); // markiert nur
  }
  assert.deepEqual(
    (await listCopies()).map((copy) => copy.folder),
    [folder],
  );
  for (const oldestFirst of [false, true]) {
    place.settings.oldestFirst = oldestFirst;
    assert.ok((await readCopy(folder, anna)).main.tables.length > 20, "es gilt immer die erste Fassung");
  }
  advanceClock({ days: LOCKED_DAYS - 1 });
  await assert.rejects(access.send("DELETE", `/${originals[0].key}?versionId=${originals[0].id}`), /403/);
  advanceClock({ days: 1 });
  await access.send("DELETE", `/${originals[0].key}?versionId=${originals[0].id}`);
});

test("eine untergeschobene, veränderte oder halbe Kopie fällt auf", async (t) => {
  const { place, server } = await start(t);
  const { folder } = await writeCopy();
  const contents = place.versions.at(-1);
  const good = contents.body;
  const change = async (edit, expected) => {
    contents.body = Buffer.from(JSON.stringify(edit(JSON.parse(good))));
    await assert.rejects(readCopy(folder, anna), expected);
    contents.body = good;
  };
  await change((text) => ({ ...text, finished_at: "2030-01-01T00:00:00.000Z" }), /nicht unser Server/);
  await change((text) => ({ ...text, pieces: text.pieces.slice(1) }), /nicht unser Server/);
  await change((text) => ({ ...text, signature: "0".repeat(64) }), /nicht unser Server/);
  const piece = place.versions[3];
  const [body, other] = [piece.body, place.versions[2].body];
  piece.body = other;
  await assert.rejects(readCopy(folder, anna), /fehlt oder ist beschädigt/);
  piece.body = body;
  await readCopy(folder, anna);
  // Bricht der Lauf ab, fehlt das Verzeichnis, und die Kopie zählt nicht
  advanceClock({ days: 1 });
  let left = 5;
  setOutside(async (...request) => {
    left -= 1;
    return left < 0 ? new Response("", { status: 503 }) : place.answer(...request);
  });
  await assert.rejects(writeCopy(), /Speicher sagt Nein: PUT 503/);
  setOutside(place.answer);
  assert.deepEqual(
    (await listCopies()).map((copy) => copy.folder),
    [folder],
  );
  assert.ok(server);
});

test("die Löschliste liegt auch allein im Speicher, und es zählt die neuste echte", async (t) => {
  const { place } = await start(t);
  assert.equal(await newestList(anna), null);
  const subjects = async () => (await newestList(anna)).second.tables.find((table) => table.name === "stop_list").rows.map((row) => row[0]);
  const add = async (subject) => {
    await secondDb.run("INSERT INTO stop_list (subject, what, at) VALUES (?, 'erased', ?)", subject, clock.now());
    advanceClock({ minutes: 5 });
    return writeCopy({ listOnly: true });
  };
  const { folder, rows } = await add("eins");
  assert.ok(Object.keys(rows).includes("second.stop_list") && !Object.keys(rows).some((name) => name.startsWith("main.")));
  await add("zwei");
  assert.deepEqual(await subjects(), ["eins", "zwei"]);
  assert.deepEqual(await listCopies(), [], "als ganze Kopie zählt sie nicht");
  // Wer den Schlüssel des Speichers hat, legt die alte Liste unter ein neues Datum, damit Gelöschtes wiederkommt
  const old = place.versions.find((entry) => entry.key === `${folder}/inhalt.json`);
  place.versions.push({ ...old, key: "liste/2029-01-01T00-00-00/inhalt.json" });
  await assert.rejects(readCopy("liste/2029-01-01T00-00-00", anna), /nicht unser Server/);
  place.versions.push({ ...old, key: "liste/2029-01-02T00-00-00/inhalt.json", body: Buffer.from("{}") });
  assert.deepEqual(await subjects(), ["eins", "zwei"]);
});

test("ein kurzer Aussetzer des Speichers stört nicht", async (t) => {
  const { place } = await start(t);
  let request = 0;
  setOutside(async (...given) => {
    request += 1;
    if (request % 3 === 1) return new Response("", { status: 503 });
    if (request % 3 === 2) throw new TypeError("fetch failed");
    return place.answer(...given);
  });
  const { folder } = await writeCopy();
  setOutside(place.answer);
  assert.ok((await readCopy(folder, anna)).main.tables.length > 20);
});

test("löscht jemand während des Lesens, bleibt beim Einspielen nichts ohne Halt zurück", async (t) => {
  const { place } = await start(t);
  await db.run(
    "INSERT INTO ticket (id, code, secret_hash, client_key, kind, body, member_id, about_id, due_at, created_at, updated_at) VALUES ('t1', 'T2TTTT', 'x', 'k', 'feedback', 'x', 'beispiel-a', 'beispiel-b', 'x', 'x', 'x')",
  );
  await writeCopy();
  const { pieces } = JSON.parse(place.versions.at(-1).body);
  const [before, afterProfiles] = [place.versions.length, pieces.findIndex((piece) => piece.table === "profile") + 1];
  advanceClock({ days: 1 });
  let gone = false;
  setOutside(async (...request) => {
    const answer = await place.answer(...request);
    // Sobald die Profile gelesen sind, verschwindet das Konto
    if (!gone && place.versions.length === before + afterProfiles) {
      gone = true;
      await db.run("DELETE FROM auth_user WHERE id = 'beispiel-a'");
    }
    return answer;
  });
  const { folder } = await writeCopy();
  assert.ok(gone);
  const { main } = await readCopy(folder, anna);
  const target = emptyDatabase();
  const { loose } = await loadInto(target, main);
  assert.ok(loose > 0, "der Test taugt nur, wenn wirklich etwas in der Luft hing");
  assert.equal(await target.value("SELECT count(*) FROM member WHERE id = 'beispiel-a'"), 0);
  assert.equal(await target.value("SELECT count(*) FROM profile WHERE member_id = 'beispiel-a'"), 0);
});

test("eingespielt wird nur in eine leere Datenbank", async (t) => {
  await start(t);
  const { folder } = await writeCopy();
  await assert.rejects(loadInto(db, (await readCopy(folder, anna)).main), /nicht leer/);
});

test("ohne öffentliche Schlüssel oder mit einem geheimen darin gibt es keine Kopie", async (t) => {
  const { server, place } = await start(t);
  for (const wrong of [" ", people[0].secret, "person-1=kurz"]) {
    server.secrets.OPENAHV_KOPIE_FUER = wrong;
    await assert.rejects(writeCopy(), /OPENAHV_KOPIE_FUER/);
  }
  assert.equal(place.versions.length, 0);
});
