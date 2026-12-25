// Dokumente: nur eigene, zwei Geräte, verlorene Antworten, Papierkorb mit Löschliste, Grenzen.

import assert from "node:assert/strict";
import { test } from "node:test";
import { draftOf } from "../../src/dokumente/arbeitsfassung.js";
import { exportFor, MOST_DOCUMENTS, TRASH_DAYS } from "../../src/dokumente/index.js";
import { compareLists } from "../../src/kern/loeschliste.js";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { clock, db, random, secondDb } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";
import { proposal } from "./vorschlag-beispiel.js";

const ID = "dokument-eins-beispiel";
const URL_ONE = `/documents/${ID}`;
const fresh = (more = {}) => ({ id: ID, kind: "proposal", title: "Beispiel", draft: proposal(), ...more });
const text = (summary, revision, title = "Beispiel") => ({ title, draft: proposal({ summary }), revision });

/** Ein Server mit zwei Personen. `p1("PUT", "/documents/…", inhalt)` fragt als die erste. */
async function start() {
  const server = await newServer({ stage: 2 });
  const as = async (id) => {
    await addMember(id, { verified: true });
    const cookie = await signIn(id);
    return (method, path, body = null) => server.call(method, path, body, { cookie });
  };
  return { server, p1: await as("p1"), p2: await as("p2") };
}

/** Reicht die Arbeitsfassung ein, wie es «oeffentlich» tut: mit Einwilligung und eingefrorenem Inhalt. */
async function submit(number) {
  const consent = random.id();
  const { title, content } = await draftOf(ID);
  await db.batch([
    [
      "INSERT INTO consent (id, member_id, purpose, object, text_version, given_at) VALUES (?, 'p1', 'publish', ?, '2027-01', ?)",
      consent,
      ID,
      clock.now(),
    ],
    [
      `INSERT INTO edition (document_id, number, state, title, summary, content, basis, author_name, author_interests, consent_id, submitted_at)
       VALUES (?, ?, 'waiting', ?, '', ?, ?, 'Beispielperson p1', '[]', ?, ?)`,
      ID,
      number,
      title,
      JSON.stringify(content),
      "1".repeat(64),
      consent,
      clock.now(),
    ],
  ]);
}

test("anlegen, lesen, speichern: Es beginnt privat, und jedes Speichern gibt den nächsten Stand", async () => {
  const { p1 } = await start();
  const made = await p1("POST", "/documents", fresh());
  assert.equal(made.status, 201);
  assert.match(made.body.code, /^[2-9A-HJKMNP-Z]{6}$/);
  assert.deepEqual(made.body, {
    id: ID,
    code: made.body.code,
    kind: "proposal",
    title: "Beispiel",
    status: "private",
    public_edition: null,
    changed_since_edition: false,
    updated_at: "2027-03-01T10:00:00.000Z",
    deleted_at: null,
    draft: proposal(),
    revision: 1,
    share_token: null,
    link: { state: "off", named: true, rule: null, reason: null },
    editions: [],
    next_edition: { waits: true, because: ["new"], answer_by: "2027-03-05T10:00:00.000Z" },
  });
  advanceClock({ minutes: 1 });
  const saved = await p1("PUT", URL_ONE, text("Neu", 1, "Neuer Titel"));
  assert.deepEqual([saved.status, saved.body], [200, { revision: 2, updated_at: "2027-03-01T10:01:00.000Z" }]);
  const read = (await p1("GET", URL_ONE)).body;
  assert.deepEqual([read.title, read.draft.summary, read.revision], ["Neuer Titel", "Neu", 2]);
});

test("nur eigene: Ein fremdes Dokument sieht aus wie eines, das es nicht gibt", async () => {
  const { p1, p2 } = await start();
  await p1("POST", "/documents", fresh());
  await p1("PUT", URL_ONE, text("Privat", 1));
  await p1("PUT", `${URL_ONE}/snapshots/1`, { name: "Privat" });
  const calls = [
    ["GET", ""],
    ["PUT", "", text("Fremd", 2)],
    ["DELETE", ""],
    ["POST", "/restore"],
    ["GET", "/snapshots"],
    ["GET", "/snapshots/1"],
    ["PUT", "/snapshots/1", { name: "Fremd" }],
    ["PUT", "/snapshots/2", { name: "Fremd" }],
  ];
  for (const [method, path, body = null] of calls) {
    const foreign = await p2(method, URL_ONE + path, body);
    assert.equal(foreign.status, 404, `${method} ${path}`);
    assert.equal(foreign.text, (await p2(method, `/documents/gibt-es-nicht-gibt-es${path}`, body)).text);
  }
  assert.deepEqual((await p2("GET", "/documents")).body.items, []);
  await p1("DELETE", URL_ONE);
  assert.equal((await p2("POST", `${URL_ONE}/restore`)).status, 404);
  assert.equal((await p1("GET", "/documents?trash=1")).body.items.length, 1, "niemand sonst holt es zurück");
  await p1("POST", `${URL_ONE}/restore`);
  await secondDb.run("DELETE FROM stop_list");
  const taken = await p2("POST", "/documents", fresh());
  assert.deepEqual([taken.status, taken.body.error.code], [409, "conflict"]);
  assert.equal(await secondDb.value("SELECT count(*) FROM stop_list"), 0);
  assert.equal((await p1("GET", URL_ONE)).body.draft.summary, "Privat");
  assert.deepEqual(
    (await p1("GET", `${URL_ONE}/snapshots`)).body.items.map(({ name }) => name),
    ["Privat"],
  );
});

test("die Antwort ging verloren: Dasselbe nochmals senden ist kein Streit und kein neuer Stand", async () => {
  const { p1 } = await start();
  const made = await p1("POST", "/documents", fresh());
  const again = await p1("POST", "/documents", fresh({ title: "Inzwischen weitergeschrieben" }));
  assert.deepEqual([again.status, again.body], [201, made.body], "es gilt, was der Server schon hat");
  const saved = await p1("PUT", URL_ONE, text("Neu", 1));
  advanceClock({ minutes: 1 });
  for (const revision of [1, 2]) assert.deepEqual((await p1("PUT", URL_ONE, text("Neu", revision))).body, saved.body);
  assert.equal(await db.value("SELECT count(*) FROM document"), 1);
});

test("zwei Geräte: Wer mit altem Stand speichert, bekommt den neuen und überschreibt nichts", async () => {
  const { p1 } = await start();
  await p1("POST", "/documents", fresh());
  await p1("PUT", URL_ONE, text("Handy", 1));
  for (const revision of [0, 1, 3]) {
    const laptop = await p1("PUT", URL_ONE, text("Laptop", revision));
    assert.equal(laptop.status, 409);
    assert.deepEqual([laptop.body.revision, laptop.body.draft.summary], [2, "Handy"]);
  }
  assert.equal((await p1("PUT", URL_ONE, text("Beide", 2))).body.revision, 3);
});

test("zwei Geräte im selben Augenblick: Genau eines gewinnt, 20-mal", async () => {
  const { p1 } = await start();
  const both = await Promise.all([p1("POST", "/documents", fresh()), p1("POST", "/documents", fresh())]);
  assert.deepEqual(both[0].body, both[1].body);
  for (let revision = 1; revision <= 20; revision += 1) {
    const answers = await Promise.all(["Handy", "Laptop"].map((name) => p1("PUT", URL_ONE, text(`${name} ${revision}`, revision))));
    const [won, lost] = answers.sort((a, b) => a.status - b.status);
    assert.deepEqual([won.status, lost.status], [200, 409]);
    assert.equal(lost.body.revision, revision + 1);
    assert.equal((await p1("GET", URL_ONE)).body.draft.summary, lost.body.draft.summary);
  }
});

test("was nicht stimmt, kommt nicht hinein, und der Fehler nennt das Feld", async () => {
  const { p1 } = await start();
  const wrong = proposal({ steps: [{ ...proposal().steps[0], effect: 84 }] });
  for (const [method, path, body] of [
    ["POST", "/documents", fresh({ draft: wrong })],
    ["PUT", URL_ONE, { title: "", draft: wrong, revision: 1 }],
  ]) {
    if (method === "PUT") await p1("POST", "/documents", fresh());
    const refused = await p1(method, path, body);
    assert.deepEqual([refused.status, refused.body.error.field], [422, "draft.steps.0.effect"]);
  }
  assert.equal((await p1("GET", URL_ONE)).body.revision, 1);
});

const EMPTY_CHART = { format: 1, form: "line", x: { from: 1990, to: 2025 }, series: [], marks: [] };

test("Liste: die zuletzt geänderten zuerst, je Art, der Papierkorb für sich", async () => {
  const { p1, p2 } = await start();
  const ids = ["a", "b", "c", "d"].map((letter) => letter.repeat(20));
  for (const [index, id] of ids.entries()) {
    await p1("POST", "/documents", index === 3 ? { id, kind: "chart", title: "Grafik", draft: EMPTY_CHART } : fresh({ id }));
    advanceClock({ minutes: 1 });
  }
  await p2("POST", "/documents", fresh({ id: "e".repeat(20) }));
  await p1("PUT", `/documents/${ids[0]}`, text("Neu", 1));
  advanceClock({ minutes: 1 });
  await p1("DELETE", `/documents/${ids[2]}`);
  const list = async (search = "") => (await p1("GET", `/documents${search}`)).body.items;
  assert.deepEqual(
    (await list()).map(({ id }) => id),
    [ids[0], ids[3], ids[1]],
  ); // prettier-ignore
  assert.deepEqual(
    (await list("?kind=chart")).map(({ id }) => id),
    [ids[3]],
  ); // prettier-ignore
  assert.deepEqual(
    (await list("?trash=1")).map(({ id, deleted_at }) => [id, deleted_at]),
    [[ids[2], "2027-03-01T10:05:00.000Z"]],
  ); // prettier-ignore
  assert.equal("draft" in (await list())[0], false);
});

test("mehr als fünfzig: Beim Blättern kommt jedes Dokument genau einmal", async () => {
  const { p1 } = await start();
  const ids = Array.from({ length: 120 }, () => random.id());
  for (const id of ids) await p1("POST", "/documents", { id, kind: "chart", title: "", draft: EMPTY_CHART });
  const seen = [];
  let next = null;
  do {
    const answer = await p1("GET", next ? `/documents?cursor=${encodeURIComponent(next)}` : "/documents");
    seen.push(...answer.body.items.map(({ id }) => id));
    next = answer.body.next;
  } while (next);
  assert.deepEqual([seen.length, seen.toSorted()], [120, ids.toSorted()]);
  for (const cursor of ["unsinn", "2027-03-01T10:00:00.000Z"])
    assert.equal((await p1("GET", `/documents?cursor=${cursor}`)).body.error.field, "cursor");
});

test("Papierkorb: Öffentliches und der Link sind sofort weg, die Arbeitsfassung lässt sich zurückholen", async () => {
  const { server, p1 } = await start();
  await p1("POST", "/documents", fresh());
  await submit(1);
  await db.run("UPDATE document SET share_token = 'geheim' WHERE id = ?", ID);
  assert.equal((await p1("GET", URL_ONE)).body.status, "waiting");

  const second = server.environment.secondDriver;
  server.environment.secondDriver = {
    ...second,
    query: (step) => (step.sql.startsWith("INSERT") ? Promise.reject(new Error("weg")) : second.query(step)),
  };
  await assert.rejects(p1("DELETE", URL_ONE));
  assert.equal((await p1("GET", URL_ONE)).body.status, "waiting", "ohne Löschliste kein Löschen");
  server.environment.secondDriver = second;

  assert.equal((await p1("DELETE", URL_ONE)).status, 204);
  assert.deepEqual(await secondDb.all("SELECT subject, what FROM stop_list"), [{ subject: ID, what: "editions_erased" }]);
  assert.equal(await db.value("SELECT count(*) FROM edition"), 0);
  for (const [method, path, body] of [
    ["GET", "", null],
    ["PUT", "", text("Handy", 1)],
    ["DELETE", "", null],
    ["GET", "/snapshots", null],
  ])
    assert.equal((await p1(method, URL_ONE + path, body)).status, 404, `${method} ${path}`);
  const late = await p1("POST", "/documents", fresh());
  assert.deepEqual([late.status, late.body.deleted_at], [201, "2027-03-01T10:00:00.000Z"], "das Handy erfährt, dass es im Papierkorb liegt");

  for (const _ of [1, 2]) {
    const back = await p1("POST", `${URL_ONE}/restore`);
    assert.deepEqual([back.status, back.body.status, back.body.share_token, back.body.editions], [200, "private", null, []]);
  }
  await compareLists();
});

test("seit der letzten Fassung geändert: erst, wenn wirklich etwas anders ist", async () => {
  const { p1 } = await start();
  await p1("POST", "/documents", fresh());
  await submit(1);
  const changed = async () => (await p1("GET", "/documents")).body.items[0].changed_since_edition;
  assert.equal(await changed(), false);
  await p1("PUT", URL_ONE, text("Neu", 1));
  assert.equal(await changed(), true);
  await p1("PUT", URL_ONE, { title: "Beispiel", draft: proposal(), revision: 2 });
  assert.equal(await changed(), false, "zurück auf den alten Wortlaut");
});

test("nach dreissig Tagen ist der Papierkorb leer, und ein altes Gerät bringt nichts zurück", async () => {
  const { server, p1 } = await start();
  await p1("POST", "/documents", fresh());
  await p1("POST", "/documents", fresh({ id: "b".repeat(20) }));
  await p1("DELETE", URL_ONE);
  const ids = async () => (await db.all("SELECT id FROM document ORDER BY id")).map(({ id }) => id);
  advanceClock({ days: TRASH_DAYS - 1 });
  await runTasks("night");
  assert.deepEqual(await ids(), ["b".repeat(20), ID]);
  advanceClock({ days: 2 });
  assert.deepEqual(await runTasks("night"), []);
  assert.deepEqual(await ids(), ["b".repeat(20)]);
  assert.deepEqual(
    (await secondDb.all("SELECT what FROM stop_list WHERE subject = ? ORDER BY what", ID)).map(({ what }) => what),
    ["editions_erased", "erased"],
  );
  const late = await server.call("POST", "/documents", fresh(), { cookie: await signIn("p1") });
  assert.deepEqual([late.status, late.body.error.code], [409, "conflict"]);
  await compareLists();
});

test("holt jemand etwas zurück, während sich der Papierkorb leert, bleibt es und steht nicht auf der Löschliste", async () => {
  const { server, p1 } = await start();
  await p1("POST", "/documents", fresh());
  await p1("DELETE", URL_ONE);
  advanceClock({ days: TRASH_DAYS + 1 });
  const { driver } = server.environment;
  server.environment.driver = {
    ...driver,
    async query(step) {
      if (step.sql.startsWith("DELETE FROM document WHERE")) await driver.query({ sql: "UPDATE document SET deleted_at = NULL", values: [] });
      return driver.query(step);
    },
  };
  assert.deepEqual(await runTasks("night"), []);
  assert.equal(await db.value("SELECT count(*) FROM document"), 1);
  assert.equal(await secondDb.value("SELECT count(*) FROM stop_list WHERE what = 'erased'"), 0);
});

test("endgültig löschen: nur eigene, nur aus dem Papierkorb, mit Verlauf und Notizen, und es steht auf der Löschliste", async () => {
  const { server, p1, p2 } = await start();
  await p1("POST", "/documents", fresh());
  await p1("PUT", URL_ONE, text("Zwei", 1));
  await p1("PUT", "/notes/notiz-eins-beispiel-1", {
    document: ID,
    anchor: "x",
    body: "Dazu",
    model: { version: "1", commit: "a".repeat(40) },
    revision: 0,
  });
  const erase = (who = p1) => who("POST", `${URL_ONE}/erase`);
  assert.equal((await erase()).status, 404, "was noch in der Liste steht, geht so nicht verloren");
  await p1("DELETE", URL_ONE);
  assert.equal((await erase(p2)).status, 404);
  assert.equal(await db.value("SELECT count(*) FROM document"), 1);
  // Genau dazwischen holt es ein anderes Gerät zurück
  const { driver } = server.environment;
  server.environment.driver = {
    ...driver,
    async query(step) {
      if (step.sql.startsWith("DELETE FROM document WHERE")) await driver.query({ sql: "UPDATE document SET deleted_at = NULL", values: [] });
      return driver.query(step);
    },
  };
  const listed = () => secondDb.value("SELECT count(*) FROM stop_list WHERE subject = ? AND what = 'erased'", ID);
  assert.deepEqual([(await erase()).status, (await p1("GET", URL_ONE)).status, await listed()], [404, 200, 0]);
  server.environment.driver = driver;
  await p1("DELETE", URL_ONE);
  assert.equal((await erase()).status, 204);
  for (const table of ["document", "document_snapshot", "note"]) assert.equal(await db.value(`SELECT count(*) FROM ${table}`), 0, table);
  assert.equal(await db.value("SELECT used FROM space WHERE owner_id = 'p1'"), 0);
  assert.equal(await listed(), 1);
  assert.equal((await erase()).status, 404, "nochmals senden schadet nicht");
  assert.equal(await listed(), 1);
  assert.equal((await p1("POST", `${URL_ONE}/restore`)).status, 404);
  assert.equal((await p1("POST", "/documents", fresh())).status, 409, "unter derselben Kennung kommt nichts zurück");
});

test("ein Code kommt nie zweimal vor, auch nicht der eines gelöschten Vorschlags", async () => {
  const { p1 } = await start();
  await p1("POST", "/documents", fresh());
  await db.run("UPDATE document SET code = 'AAAAAA'");
  await db.run("INSERT INTO tombstone (code, number, kind, gone_on) VALUES ('BBBBBB', 1, 'proposal', '2027-01-01')");
  const real = random.code;
  const drawn = ["AAAAAA", "BBBBBB", "CCCCCC"];
  random.code = () => drawn.shift();
  try {
    assert.equal((await p1("POST", "/documents", fresh({ id: "b".repeat(20) }))).body.code, "CCCCCC");
  } finally {
    random.code = real;
  }
});

test("ein einziges Konto füllt die Datenbank nicht, auch nicht über den Papierkorb", async () => {
  const { p1, p2 } = await start();
  await db.run(
    `WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ?)
     INSERT INTO document (id, code, kind, owner_id, draft, created_at, updated_at, deleted_at)
     SELECT 'dokument-beispiel-' || printf('%06d', i), printf('%06d', i), 'chart', 'p1', '{"format":1}', '2027', '2027', CASE WHEN i % 2 THEN '2027' END FROM n`,
    MOST_DOCUMENTS - 1,
  );
  assert.equal((await p1("POST", "/documents", fresh())).status, 201);
  const more = await p1("POST", "/documents", fresh({ id: "b".repeat(20) }));
  assert.deepEqual([more.status, more.body.error], [413, { code: "too_large", field: "documents", retry_after: null, task: null }]);
  assert.equal((await p1("POST", "/documents", fresh())).status, 201, "nochmals dasselbe ist kein neues");
  assert.equal((await p2("POST", "/documents", fresh({ id: "b".repeat(20) }))).status, 201);
});

test("«Meine Daten»: alle eigenen Dokumente mit Verlauf, auch aus dem Papierkorb, und nichts von anderen", async () => {
  const { p1, p2 } = await start();
  await p1("POST", "/documents", fresh());
  await p1("PUT", URL_ONE, text("Zweiter Stand", 1));
  await p1("DELETE", URL_ONE);
  await p2("POST", "/documents", fresh({ id: "b".repeat(20), title: "Fremd" }));
  const { documents, note } = await exportFor("p1");
  assert.equal(note, undefined);
  assert.deepEqual(
    documents.map(({ id, draft, deleted_at, history }) => [
      id,
      draft.summary,
      deleted_at,
      history.map(({ revision, content }) => [revision, content.summary]),
    ]),
    [[ID, "Zweiter Stand", "2027-03-01T10:00:00.000Z", [[1, proposal().summary]]]],
  );
  const long = JSON.stringify({ format: 1, text: "x".repeat(190_000) });
  await db.run(
    `WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 30)
     INSERT INTO document_snapshot (document_id, revision, content, created_at) SELECT ?, 100 + i, ?, printf('2026-01-%02d', i) FROM n`,
    ID,
    long,
  );
  const much = await exportFor("p1");
  assert.match(much.note, /nur das Datum/);
  const [{ history }] = much.documents;
  assert.equal(history.length, 31);
  assert.ok(history[0].content && history.at(-1).content === null, "die neusten Stände ganz, die ältesten nur mit Datum");
});
