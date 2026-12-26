// Die Kopie liest über Sekunden oder Minuten. Unterdessen schreiben und löschen Menschen weiter, das Netz fällt aus, oder jemand mit unserem Zugang zum
// Speicher legt Müll hinein. Einspielen lässt sie sich trotzdem, und Gelöschtes bleibt weg.

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { rememberGone } from "../../src/kern/loeschliste.js";
import { listCopies, loadInto, newestList, newKeyPair, readCopy, secretKey, writeCopy } from "../../src/kern/sicherung.js";
import { eraseAccount } from "../../src/konten/eigenes.js";
import { applyList } from "../../src/konten/wiederherstellen.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { clock, db } from "../../src/plattform/index.js";
import { sqliteDriver } from "../../src/plattform/sqlite.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";
import { fakeS3 } from "../hilfe/speicher.js";
import { everywhere, interrupted } from "../hilfe/stoeren.js";

const person = await newKeyPair("person-1");
const key = await secretKey(person.secret);

async function start(t) {
  const server = await newServer({ pause: false });
  const place = fakeS3({ now: () => clock.now() });
  Object.assign(server.secrets, place.secrets, { OPENAHV_KOPIE_FUER: person.open });
  setOutside(place.answer);
  t.after(() => setOutside());
  return { server, place };
}

/** Macht eine Kopie, und vor dem k-ten Stück geschieht `happens`. Danach kommt sie in eine leere Datenbank, wie im Ernstfall. */
async function copyWhile(t, k, prepare, happens, tables = [""]) {
  const { server } = await start(t);
  await prepare();
  const readsRows = (sql) => sql.startsWith('SELECT rowid AS "#"') && tables.some((name) => sql.includes(`FROM "${name}`));
  const { answer, hit } = await interrupted(server, k, () => writeCopy(), happens, readsRows);
  advanceClock({ hours: 2 });
  const { main } = await readCopy(answer.folder, key);
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  server.environment.driver = sqliteDriver(raw);
  await loadInto(db, main);
  await applyList();
  return hit;
}

/** In welchen Tabellen einer der Texte steht. */
async function traces(...texts) {
  const found = [];
  for (const { name } of await db.all("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")) {
    const rows = JSON.stringify(await db.all(["SELECT * FROM", name].join(" ")));
    if (texts.some((text) => rows.includes(text))) found.push(name);
  }
  return found;
}

test("löscht jemand das Konto, während die Kopie entsteht, steht nach dem Zurückspielen nirgends mehr etwas davon", async (t) => {
  const prepare = async () => {
    await addMember("bleibt", { verified: true });
    await addMember("geht", { verified: true });
    const now = clock.now();
    await db.run(
      `INSERT INTO ticket (id, code, secret_hash, client_key, kind, body, member_id, reporter_name, reply_email, due_at, created_at, updated_at)
       VALUES ('t1', 'AAAAAA', 'x', 'k', 'feedback', 'GEHEIM 1', 'geht', 'Beispielperson geht', 'geht@beispiel.test', ?1, ?1, ?1)`,
      now,
    );
    await db.run("INSERT INTO ticket_message (id, ticket_id, author, body, created_at) VALUES ('m1', 't1', 'sender', 'GEHEIM 2', ?)", now);
    await db.run(
      "INSERT INTO document (id, code, kind, owner_id, title, draft, created_at, updated_at) VALUES ('dokument-nummer-eins-01', 'BBBBBB', 'proposal', 'geht', 'GEHEIM 3', '{}', ?1, ?1)",
      now,
    );
    await db.run(
      `INSERT INTO note (id, owner_id, document_id, anchor, body, model_version, model_commit, created_at, updated_at)
       VALUES ('notiz-nummer-eins-0001', 'geht', 'dokument-nummer-eins-01', 'x', 'GEHEIM 4', '2.0.0', 'x', ?1, ?1)`,
      now,
    );
  };
  await everywhere(async (k) => {
    const tables = ["auth_user", "consent", "document", "member", "note", "profile", "ticket", "verification"]; // Meldungen haben zwei Tabellen
    const hit = await copyWhile(t, k, prepare, () => eraseAccount("geht", "auf Wunsch der Person"), tables);
    const left = await traces("GEHEIM", "Beispielperson geht", "geht@beispiel.test");
    if (hit) assert.deepEqual(left, [], `Stelle ${k}`);
    else assert.ok(left.length >= 6, `Ohne Löschen ist alles da, sonst taugt der Test nichts: ${left}`);
    assert.equal(await db.value("SELECT count(*) FROM profile WHERE member_id = 'bleibt'"), 1);
    return hit;
  });
});

test("kommt während der Kopie etwas dazu oder wird ersetzt, lässt sie sich trotzdem einspielen, und niemand ist halb da", async (t) => {
  const codes = (round) =>
    Array.from({ length: 10 }, (_, index) => [
      "INSERT INTO recovery_code (member_id, number, code_hash, created_at) VALUES ('alt', ?, ?, ?)",
      index + 1,
      `$argon2id$${round}`,
      clock.now(),
    ]);
  const prepare = async () => {
    // Ein Stück fasst höchstens 1000 Zeilen. Erst bei mehr liest die Kopie in zweien, und die ersten sind dann schon weg
    await addMember("alt", { verified: true });
    await db.batch(codes("erste"));
    for (let i = 0; i < 100; i += 1) await addMember(`voll${i}`, { factor: "none" });
    for (let i = 0; i < 100; i += 1)
      await db.batch(
        Array.from({ length: 10 }, (_, index) => [
          "INSERT INTO recovery_code (member_id, number, code_hash, created_at) VALUES (?, ?, '$argon2id$x', '')",
          `voll${i}`,
          index + 1,
        ]),
      );
  };
  await everywhere(async (k) => {
    const happens = async () => {
      await db.batch([["DELETE FROM recovery_code WHERE member_id = 'alt'"], ...codes("zweite")]);
      await addMember("neu", { verified: true });
    };
    const hit = await copyWhile(t, k, prepare, happens, ["auth_user", "member", "profile", "recovery_code"]);
    const rounds = await db.all("SELECT code_hash, count(*) AS n FROM recovery_code WHERE member_id = 'alt' GROUP BY code_hash");
    assert.deepEqual(
      rounds.map(({ n }) => n),
      [10],
      `Stelle ${k}: zehn Codes, alle aus derselben Runde, ${JSON.stringify(rounds)}`,
    );
    const { address, member } = await db.one(
      "SELECT (SELECT count(*) FROM auth_user WHERE id = 'neu') AS address, (SELECT count(*) FROM member WHERE id = 'neu') AS member",
    );
    assert.equal(address, member, `Stelle ${k}: Wer eben erst dazukam, ist ganz da oder gar nicht`);
    return hit;
  });
});

test("ohne Netz nimmt niemand still eine ältere Löschliste, und Müll im Speicher stört nicht", async (t) => {
  const { place } = await start(t);
  await rememberGone("alt", "erased");
  await writeCopy({ listOnly: true });
  advanceClock({ hours: 1 });
  await rememberGone("neu", "erased");
  const { folder } = await writeCopy({ listOnly: true });
  const known = async () => (await newestList(key)).second.tables.find(({ name }) => name === "stop_list").rows.map(([subject]) => subject);
  assert.deepEqual(await known(), ["alt", "neu"]);
  setOutside(async (url, init) => {
    if (decodeURIComponent(url).includes(`${folder}/`)) throw new Error("Verbindung weg");
    return place.answer(url, init);
  });
  await assert.rejects(newestList(key), /Verbindung weg/);
  setOutside(place.answer);

  // Jemand mit unserem Zugang zum Speicher legt ab, was wie eine Kopie aussieht
  await writeCopy();
  const junk = ["kein JSON", "{}", '{"pieces":[],"rows":{"main.member":1,"second.stop_list":1},"finished_at":"9999"}'];
  for (const [index, body] of junk.entries())
    for (const within of ["", "liste/"])
      place.versions.push({
        key: `${within}9999-01-0${index + 1}/inhalt.json`,
        id: `x${index}`,
        at: clock.now(),
        body: Buffer.from(body),
        lockedUntil: "",
      });
  const copies = await listCopies({ check: true });
  assert.deepEqual(
    copies.map((entry) => entry.ours),
    [false, true],
  );
  assert.deepEqual(await known(), ["alt", "neu"]);
});

test("niemand kann eine Kopie im Voraus verderben, und war doch jemand schneller, sagt es der Server", async (t) => {
  const { place } = await start(t);
  const names = async () => {
    const { folder } = await writeCopy();
    return [...new Set(place.versions.map((entry) => entry.key).filter((name) => name.startsWith(folder)))].sort();
  };
  const [first, second] = [await names(), await names()]; // dieselbe Sekunde, denn die Uhr steht still
  assert.equal(first.length, second.length);
  assert.ok(
    first.every((name) => !second.includes(name)),
    "kein Name lässt sich erraten",
  );
  for (const name of first.filter((entry) => !entry.endsWith("inhalt.json"))) assert.match(name, /\/\d{4}-[0-9a-z]{8}\.jwe$/);
  setOutside(async (url, init) => {
    const name = decodeURIComponent(new URL(url).pathname).split("/").slice(2).join("/");
    if (init?.method === "PUT" && name.endsWith("inhalt.json"))
      place.versions.push({ key: name, id: "schneller", at: "2000-01-01T00:00:00.000Z", body: Buffer.from("{}"), lockedUntil: "" });
    return place.answer(url, init);
  });
  await assert.rejects(writeCopy(), /liegt nicht, was der Server abgelegt hat/);
});
