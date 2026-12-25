// Der Platz eines Kontos: Die Datenbank zählt mit, sagt bei «voll» Nein, und der Server räumt vorher alte Stände weg. Verloren geht nie etwas.

import assert from "node:assert/strict";
import { test } from "node:test";
import { inOrder, kilobytes } from "../../src/dokumente/platz.js";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { clock, db, random } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { SPACE } from "../../src/rahmen/aufrufe.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";
import { filled } from "./vorschlag-beispiel.js";

async function start({ verified = false } = {}) {
  const server = await newServer({ stage: 2 });
  await addMember("p1", { verified });
  const cookie = await signIn("p1");
  const ask = (method, path, body = null) => server.call(method, path, body, { cookie });
  const revisions = new Map();
  let count = 0;
  const known = (answer, id) => {
    if (answer.body?.revision) revisions.set(id, answer.body.revision);
    return answer;
  };
  return {
    server,
    ask,
    /** Legt einen Vorschlag an. @returns {Promise<{ id: string, status: number, body: object }>} */
    async create(draft, title = "") {
      count += 1;
      const id = `dokument-nummer-${1000 + count}`;
      return { id, ...known(await ask("POST", "/documents", { id, kind: "proposal", title, draft }), id) };
    },
    /** Speichert und merkt sich den neuen Stand. */
    save: async (id, draft, more = {}) => known(await ask("PUT", `/documents/${id}`, { title: "", draft, revision: revisions.get(id), ...more }), id),
    states: async (id) => (await ask("GET", `/documents/${id}/snapshots`)).body.items,
    name: (id, revision, name) => ask("PUT", `/documents/${id}/snapshots/${revision}`, { name }),
    note: (id, body, more = {}) =>
      ask("PUT", `/notes/${id}`, { anchor: "entscheid:C-1.4", body, model: { version: "1", commit: "a".repeat(40) }, revision: 0, ...more }),
    revisionOf: (id) => revisions.get(id),
  };
}
const space = (id = "p1") => db.one("SELECT used, allowed, notes FROM own_space WHERE owner_id = ?", id);
const realSpace = (id = "p1") => db.one("SELECT used, notes FROM counted_space WHERE owner_id = ?", id);
async function agrees(why) {
  const [{ used, notes }, real] = [await space(), await realSpace()];
  assert.deepEqual({ used, notes }, { ...real }, why);
}
const isFull = ({ status, body }, field = "space") => assert.deepEqual([status, body.error?.code, body.error?.field], [413, "too_large", field]);

// ---- Zählen ---------------------------------------------------------------------------------------------------------------------------------

test("die mitgeführte Zahl ist nach jedem Schritt die echte Summe", async () => {
  const { ask, create, save, states, name, note, revisionOf } = await start({ verified: true });
  const { id } = await create(filled(3000, "ä"), "Mit Ümläuten");
  await agrees("angelegt");
  for (let round = 1; round <= 45; round += 1) {
    advanceClock({ minutes: 11 });
    assert.equal((await save(id, filled(round * 200, round % 3 ? "x" : "🙂"))).status, 200);
    if (round % 9 === 0) await agrees(`${round} Mal gespeichert`);
  }
  assert.equal((await states(id)).length, 40, "der Verlauf ist voll und liess schon etwas fallen");
  await save(id, filled(50));
  await agrees("kürzer als vorher");
  assert.equal((await name(id, revisionOf(id), "Benannt")).status, 204);
  await agrees("den jetzigen Stand benannt");
  await save(id, filled(9000), { aside: filled(8000) });
  await agrees("zwei Stände zusammengeführt");
  assert.equal((await note("notiz-eins-beispiel-1", "Kurz")).status, 200);
  assert.equal((await note("notiz-zwei-beispiel-1", "🙂".repeat(1500), { document: id })).status, 200);
  await agrees("zwei Notizen");
  assert.equal((await note("notiz-zwei-beispiel-1", "Doch kurz", { document: id, revision: 1 })).status, 200);
  await agrees("eine gekürzt");
  assert.equal((await ask("DELETE", "/notes/notiz-eins-beispiel-1")).status, 204);
  await agrees("eine gelöscht");
  assert.equal((await space()).notes, 2, "die leere Zeile zählt als Notiz noch mit");
  await ask("DELETE", `/documents/${id}`);
  const { used } = await space();
  assert.ok(used > 100, "der Papierkorb zählt mit");
  await agrees("im Papierkorb");
  await ask("POST", `/documents/${id}/restore`);
  await agrees("wieder da");
  await ask("DELETE", `/documents/${id}`);
  advanceClock({ days: 31 });
  assert.deepEqual(await runTasks("night"), []);
  await agrees("der Papierkorb ist geleert, mit Verlauf und Notiz");
  assert.deepEqual({ ...(await space()) }, { used: 0, allowed: SPACE.confirmed, notes: 0 });
  await db.run("DELETE FROM auth_user WHERE id = 'p1'");
  assert.equal(await db.value("SELECT count(*) FROM space"), 0);
});

test("die Werte in der Datenbank sind jene der Schnittstelle, und einmal bestätigt bleibt der Platz gross", async () => {
  const { server } = await start();
  assert.ok(server);
  assert.equal((await space()).allowed, SPACE.new);
  assert.equal(await db.value("SELECT most_notes FROM own_space"), SPACE.notes);
  const status = (name) =>
    db.batch([
      ["DELETE FROM verification"],
      [
        `INSERT INTO verification (id, member_id, method, strength, status, confirmed_name, public_label, requested_at, decided_at, decided_by, expires_at)
         VALUES ('v', 'p1', 'call', 'strong', ?, 'Beispielperson', 'bestätigt', '', '', 'befehl', '')`,
        name,
      ],
    ]);
  for (const name of ["pending", "rejected"]) {
    await status(name);
    assert.equal((await space()).allowed, SPACE.new, name);
  }
  for (const name of ["confirmed", "expired", "revoked"]) {
    await status(name);
    assert.equal((await space()).allowed, SPACE.confirmed, name);
  }
  assert.ok(SPACE.new >= 800, "das grösste erlaubte Dokument hat immer Platz: 200 000 Zeichen zu 4 Bytes");
});

test("es zählen Bytes und nicht Zeichen", async () => {
  const { create } = await start();
  assert.equal(kilobytes("ä".repeat(512)), 1);
  assert.equal(kilobytes("ä".repeat(512), "x"), 2);
  assert.equal(kilobytes("", null), 0);
  const letters = 100_000;
  assert.equal((await create(filled(letters, "🙂"))).status, 201);
  assert.equal((await create(filled(letters, "🙂"))).status, 201);
  isFull(await create(filled(letters, "🙂")));
  await agrees();
});

// ---- Voll -----------------------------------------------------------------------------------------------------------------------------------

test("viele Anfragen zugleich kommen nicht über die Grenze", async () => {
  const { create } = await start();
  const answers = await Promise.all(Array.from({ length: 12 }, () => create(filled(170_000))));
  const made = answers.filter(({ status }) => status === 201).length;
  assert.ok(made >= 5 && made <= 6, `${made} angelegt`);
  for (const answer of answers) if (answer.status !== 201) isFull(answer);
  const { used, allowed } = await space();
  assert.ok(used <= allowed, `${used} von ${allowed}`);
  await agrees();
});

test("wer auf Vorrat Notizen, Verlauf und Papierkorb füllt, kommt auch zusammen nicht über die Grenze", async () => {
  const { ask, create, save, note } = await start();
  const { id } = await create(filled(150_000));
  await save(id, filled(150_001), { aside: filled(150_002) });
  await ask("DELETE", `/documents/${(await create(filled(150_000))).id}`);
  let refused = null;
  for (let i = 0; refused === null && i < 400; i += 1) {
    const answer = await note(`notiz-nummer-beispiel-${10_000 + i}`, "🙂".repeat(3900));
    if (answer.status !== 200) refused = answer;
  }
  isFull(refused);
  const { used, allowed } = await space();
  assert.ok(used <= allowed && used > allowed - 20, `${used} von ${allowed}`);
  await agrees();
});

test("ist das Konto voll, fallen alte Stände weg und nicht der neue Text: zuerst jene aus dem Papierkorb, nie benannte", async () => {
  const { ask, create, save, states, name, revisionOf } = await start();
  const size = 60_000;
  const gone = await create(filled(size));
  advanceClock({ minutes: 11 });
  await save(gone.id, filled(size + 1));
  advanceClock({ minutes: 11 });
  await save(gone.id, filled(size + 2));
  await ask("DELETE", `/documents/${gone.id}`);
  const { id } = await create(filled(size));
  for (let round = 1; round <= 10; round += 1) {
    advanceClock({ minutes: 11 });
    assert.equal((await save(id, filled(size + round))).status, 200);
    if (round === 1) await name(id, revisionOf(id), "Vor dem Gespräch");
  }
  const before = await states(id);
  assert.equal(await db.value("SELECT count(*) FROM document_snapshot WHERE document_id = ?", gone.id), 2, "noch hat alles Platz");
  // Jetzt reicht es nicht mehr
  for (let round = 11; round <= 16; round += 1) {
    advanceClock({ minutes: 11 });
    assert.equal((await save(id, filled(size + round))).status, 200, `Runde ${round}`);
  }
  assert.equal(await db.value("SELECT count(*) FROM document_snapshot WHERE document_id = ?", gone.id), 0, "zuerst der Verlauf im Papierkorb");
  const after = await states(id);
  assert.ok(
    after.some((state) => state.name === "Vor dem Gespräch"),
    "der benannte ist noch da",
  );
  assert.equal(after[0].revision, revisionOf(id) - 1, "auch der letzte Zwischenstand");
  assert.ok(!after.some(({ revision }) => revision === before.at(-1).revision), "der älteste ist weg");
  assert.equal((await ask("GET", `/documents/${id}`)).body.draft.objections.length, filled(size + 16).objections.length);
  const { used, allowed } = await space();
  assert.ok(used <= allowed);
  await agrees();
});

test("genügt auch das nicht, gibt es ein Nein, und kein einziger Stand ist weg", async () => {
  const { create, save, states } = await start();
  const { id } = await create(filled(100_000));
  advanceClock({ minutes: 11 });
  await save(id, filled(100_001));
  advanceClock({ minutes: 11 });
  await save(id, filled(100_002));
  const kept = await states(id);
  assert.equal(kept.length, 2);
  for (let i = 0; i < 4; i += 1) await create(filled(170_000));
  const { used } = await space();
  isFull(await create(filled(180_000, "ä")));
  assert.deepEqual(await states(id), kept);
  assert.equal((await space()).used, used);
});

test("im vollen Konto geht alles, was nicht grösser wird, und nach dem Löschen geht es weiter", async () => {
  const { ask, create, save, note, states } = await start();
  const ids = [];
  for (let i = 0; i < 5; i += 1) ids.push((await create(filled(180_000))).id);
  const left = SPACE.new - (await space()).used;
  assert.equal((await note("notiz-eins-beispiel-1", "🙂".repeat(3900))).status, 200);
  const rest = await create(filled((left - 20) * 1024));
  assert.equal(rest.status, 201);
  isFull(await save(ids[0], filled(180_000, "ä")));
  advanceClock({ minutes: 11 });
  const other = await save(ids[0], filled(180_000, "y"));
  assert.equal(other.status, 200, "gleich gross");
  assert.deepEqual(await states(ids[0]), [], "für den Zwischenstand war kein Platz. Dann fehlt er, und der Text ist gespeichert");
  assert.equal((await save(ids[1], filled(100_000))).status, 200, "kürzer");
  assert.equal((await save(ids[0], filled(180_000, "ä"))).status, 413);
  assert.equal((await ask("DELETE", "/notes/notiz-eins-beispiel-1")).status, 204);
  assert.equal((await save(ids[0], filled(95_000, "ä"))).status, 200);
  await agrees();
});

test("nach einem Streit gehören beide Stände in den Verlauf. Haben sie keinen Platz, bleibt alles, wie es war", async () => {
  const { ask, create, save, states } = await start();
  const { id } = await create(filled(150_000));
  for (let i = 0; i < 4; i += 1) await create(filled(170_000));
  const before = (await ask("GET", `/documents/${id}`)).body;
  isFull(await save(id, filled(150_001), { aside: filled(150_002) }));
  assert.deepEqual((await ask("GET", `/documents/${id}`)).body, before);
  assert.deepEqual(await states(id), []);
});

test("was der Browser eben festhielt, fällt beim nächsten Speichern nicht weg, auch wenn es eng ist", async () => {
  const { ask, create, save, states, name, revisionOf } = await start();
  const { id } = await create(filled(170_000));
  for (let i = 0; i < 3; i += 1) await create(filled(170_000));
  // So holt der Arbeitsplatz einen früheren Stand: zuerst den jetzigen festhalten, dann ersetzen
  assert.equal((await name(id, revisionOf(id), "")).status, 204);
  const kept = await states(id);
  assert.equal(kept.length, 1);
  isFull(await save(id, filled(175_000, "ä")));
  assert.deepEqual(await states(id), kept);
  assert.equal((await ask("GET", `/documents/${id}/snapshots/${kept[0].revision}`)).status, 200);
});

test("ein Stand lässt sich im vollen Konto nicht festhalten, und die Antwort sagt warum", async () => {
  const { create, name, revisionOf } = await start();
  const { id } = await create(filled(180_000));
  for (let i = 0; i < 4; i += 1) await create(filled(180_000));
  isFull(await name(id, revisionOf(id), "Vor dem Gespräch"));
});

test("die bestätigte Person hat zehnmal so viel Platz", async () => {
  const { create } = await start({ verified: true });
  for (let i = 0; i < 12; i += 1) assert.equal((await create(filled(170_000))).status, 201);
});

// ---- Notizen --------------------------------------------------------------------------------------------------------------------------------

test("mehr als tausend Notizen gehen nicht. Gelöschte machen Platz, sobald es eng wird", async () => {
  const { ask, note } = await start({ verified: true });
  await db.run(
    `WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO note (id, owner_id, anchor, body, model_version, model_commit, created_at, updated_at)
     SELECT 'notiz-nummer-beispiel-' || (10000 + i), 'p1', 'entscheid:C-1.4', 'Text', '1', 'a', ?2, ?2 FROM n`,
    SPACE.notes - 1,
    clock.now(),
  );
  assert.equal((await note("notiz-eins-beispiel-1", "Die tausendste")).status, 200);
  isFull(await note("notiz-zwei-beispiel-1", "Eine zu viel"), "notes");
  assert.equal((await note("notiz-eins-beispiel-1", "Ändern geht", { revision: 1 })).status, 200);
  assert.equal((await ask("DELETE", "/notes/notiz-nummer-beispiel-10001")).status, 204);
  assert.equal((await note("notiz-zwei-beispiel-1", "Jetzt hat sie Platz")).status, 200);
  assert.equal(await db.value("SELECT count(*) FROM note WHERE id = 'notiz-nummer-beispiel-10001'"), 0);
  isFull(await note("notiz-drei-beispiel-1", "Wieder eine zu viel"), "notes");
  await agrees();
});

// ---- Betrieb --------------------------------------------------------------------------------------------------------------------------------

test("speichern fragt nicht nach dem Platz, und beim Tippen schreibt es keine Zeile mehr als vorher", async () => {
  const { server, create, save } = await start();
  const { id } = await create(filled(20_000));
  const asked = [];
  const driver = server.environment.driver;
  const listening = (ask, steps) => {
    asked.push(...steps.map(({ sql }) => sql));
    return ask(steps);
  };
  server.environment.driver = {
    ...driver,
    query: (step) => listening(() => driver.query(step), [step]),
    batch: (steps) => listening(driver.batch, steps),
  };
  await save(id, filled(20_010));
  server.environment.driver = driver;
  assert.ok(!asked.some((sql) => sql.includes("space")), asked.join("\n"));
  await db.run("CREATE TABLE seen (used INTEGER)");
  await db.run("CREATE TRIGGER seen_space AFTER UPDATE ON space BEGIN INSERT INTO seen VALUES (NEW.used); END");
  for (let letters = 20_011; letters < 20_111; letters += 10) assert.equal((await save(id, filled(letters))).status, 200);
  assert.ok((await db.value("SELECT count(*) FROM seen")) <= 1, "zehn kleine Änderungen, höchstens einmal ein Kilobyte mehr");
});

test("stimmt die Zahl nach dem Zurückspielen nicht, stellt die nächste Nacht sie richtig", async () => {
  const { create, note } = await start();
  await addMember("p2");
  await create(filled(30_000));
  await note("notiz-eins-beispiel-1", "Text");
  const right = await space();
  await db.batch([["UPDATE space SET used = 7, notes = 0 WHERE owner_id = 'p1'"], ["DELETE FROM space WHERE owner_id = 'p2'"]]);
  assert.deepEqual(await runTasks("night"), []);
  assert.deepEqual(await space(), right);
  assert.deepEqual({ ...(await space("p2")) }, { used: 0, allowed: SPACE.new, notes: 0 });
  // Mehr als erlaubt, zum Beispiel weil die Grenze später kleiner wird: Die Aufgabe scheitert nicht, und wachsen darf das Konto nicht
  await db.batch([["DROP TRIGGER space_full"], ["UPDATE space SET used = 0"]]);
  for (let i = 0; i < 6; i += 1) await create(filled(180_000));
  assert.deepEqual(await runTasks("night"), []);
  assert.equal((await space()).used, SPACE.new);
});

test("die Reihenfolge gilt je Dokument: Von jedem bleibt der letzte Stand eines Tages am längsten", () => {
  const state = (document_id, day, hour, name = "") => ({ document_id, name, created_at: `2027-03-0${day}T1${hour}:00:00.000Z` });
  const [a1, a2, b1, a3, named] = [state("a", 2, 3), state("a", 2, 1), state("b", 2, 0), state("a", 1, 5), state("b", 1, 0, "Benannt")];
  assert.deepEqual(inOrder([a1, a2, b1, a3, named]), [a2, a3, b1, a1]);
});

test("ein fremdes Konto merkt von alldem nichts", async () => {
  const { server, create } = await start();
  await addMember("p2");
  const cookie = await signIn("p2");
  for (let i = 0; i < 6; i += 1) await create(filled(180_000));
  const body = { id: random.id(), kind: "proposal", title: "", draft: filled(100_000) };
  assert.equal((await server.call("POST", "/documents", body, { cookie })).status, 201);
});
