// Notizen: nur eigene, zwei Geräte, Löschen mit Löschliste, abgleichen mit «since».

import assert from "node:assert/strict";
import { test } from "node:test";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { db, random, secondDb } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { exportFor } from "../../src/notizen/index.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

const ID = "notiz-eins-beispiel-1";
const note = (more = {}) => ({
  anchor: "entscheid:C-1.4",
  body: "Nochmals prüfen.",
  model: { version: "1.1.0", commit: "a".repeat(40) },
  revision: 0,
  ...more,
});

/** Ein Server mit zwei Personen. `p1("PUT", "/notes/…", inhalt)` fragt als die erste. */
async function start() {
  const server = await newServer({ stage: 2 });
  const as = async (id) => {
    await addMember(id);
    const cookie = await signIn(id);
    return (method, path, body = null) => server.call(method, path, body, { cookie });
  };
  return { server, p1: await as("p1"), p2: await as("p2") };
}
const addDocument = (id, owner, code) =>
  db.run(
    "INSERT INTO document (id, code, kind, owner_id, title, draft, created_at, updated_at) VALUES (?, ?, 'proposal', ?, 'Titel', '{\"format\":1}', '2027', '2027')",
    id,
    code,
    owner,
  );
const idsOf = (answer) => answer.body.items.map((entry) => entry.id);

test("anlegen, ändern, lesen: Was die Anfrage nicht nennt, bleibt, wie es war", async () => {
  const { p1 } = await start();
  await addDocument("dokument-eins-beispiel", "p1", "K7M2QX");
  const first = await p1("PUT", `/notes/${ID}`, note({ document: "dokument-eins-beispiel", anchor_detail: { text: "Stelle" }, seen: { wert: 1 } }));
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, {
    ...note({ document: "dokument-eins-beispiel", anchor_detail: { text: "Stelle" }, seen: { wert: 1 } }),
    id: ID,
    anchor_label: "",
    revision: 1,
    updated_at: "2027-03-01T10:00:00.000Z",
  });
  advanceClock({ minutes: 1 });
  const second = await p1("PUT", `/notes/${ID}`, note({ body: "Geprüft 👍", anchor_label: "Entscheid C-1.4", revision: 1 }));
  assert.deepEqual(second.body, {
    ...first.body,
    body: "Geprüft 👍",
    anchor_label: "Entscheid C-1.4",
    revision: 2,
    updated_at: "2027-03-01T10:01:00.000Z",
  });
  assert.deepEqual((await p1("GET", "/notes")).body, { items: [second.body], next: null, as_of: "2027-03-01T10:00:30.000Z" });
});

test("die Antwort ging verloren: Dasselbe nochmals senden ist kein Streit, etwas anderes schon", async () => {
  const { p1 } = await start();
  const full = note({ anchor_detail: { text: "Stelle" }, anchor_label: "Entscheid C-1.4", seen: { wert: 1 } });
  const first = await p1("PUT", `/notes/${ID}`, full);
  advanceClock({ minutes: 1 });
  for (const body of [full, note()]) {
    const again = await p1("PUT", `/notes/${ID}`, body);
    assert.equal(again.status, 200);
    assert.deepEqual(again.body, first.body, "nichts ist neu, auch nicht die Zeit");
  }
  for (const more of [{ body: "Anders" }, { seen: { wert: 2 } }, { anchor_detail: null }])
    assert.equal((await p1("PUT", `/notes/${ID}`, { ...full, ...more })).status, 409, JSON.stringify(more));
});

test("nur eigene: Eine fremde Notiz sieht aus wie eine, die es nicht gibt", async () => {
  const { p1, p2 } = await start();
  await p1("PUT", `/notes/${ID}`, note({ body: "Privat" }));
  const mine = (await p2("GET", "/notes?since=2027-01-01T00:00:00.000Z")).body;
  assert.deepEqual([mine.items, mine.deleted], [[], []]);
  for (const [method, revision] of [
    ["PUT", 0],
    ["PUT", 1],
    ["DELETE", null],
  ]) {
    const body = revision === null ? null : note({ body: "Fremd", revision });
    const foreign = await p2(method, `/notes/${ID}`, body);
    assert.equal(foreign.status, 404, `${method} ${revision}`);
    if (revision !== 0) assert.equal(foreign.text, (await p2(method, "/notes/gibt-es-nicht-gibt-es", body)).text);
  }
  assert.equal(await secondDb.value("SELECT count(*) FROM stop_list"), 0);
  assert.equal((await p1("GET", "/notes")).body.items[0].body, "Privat");
});

test("zwei Geräte: Wer mit altem Stand speichert, bekommt den neuen und überschreibt nichts", async () => {
  const { p1 } = await start();
  await p1("PUT", `/notes/${ID}`, note());
  const phone = await p1("PUT", `/notes/${ID}`, note({ body: "Handy", revision: 1 }));
  for (const revision of [0, 1, 3]) {
    const laptop = await p1("PUT", `/notes/${ID}`, note({ body: "Laptop", revision }));
    assert.equal(laptop.status, 409);
    assert.deepEqual(laptop.body, phone.body);
  }
  assert.equal((await p1("PUT", `/notes/${ID}`, note({ body: "Laptop", revision: 2 }))).body.revision, 3);
});

test("zwei Geräte im selben Augenblick: Genau eines gewinnt", async () => {
  const { p1 } = await start();
  for (const revision of [0, 1]) {
    const answers = await Promise.all(["Handy", "Laptop"].map((body) => p1("PUT", `/notes/${ID}`, note({ body, revision }))));
    assert.deepEqual(answers.map((answer) => answer.status).sort(), [200, 409]);
    const [won, lost] = answers.sort((a, b) => a.status - b.status);
    assert.deepEqual(lost.body, won.body);
  }
});

test("löschen: steht zuerst in der Löschliste, danach bleibt nur die Kennung", async () => {
  const { server, p1 } = await start();
  await p1("PUT", `/notes/${ID}`, note({ body: "Geheim", anchor_label: "Geheim", anchor_detail: { text: "Geheim" }, seen: { text: "Geheim" } }));
  const second = server.environment.secondDriver;
  server.environment.secondDriver = {
    ...second,
    query: (step) => (step.sql.startsWith("INSERT") ? Promise.reject(new Error("weg")) : second.query(step)),
  };
  await assert.rejects(p1("DELETE", `/notes/${ID}`));
  assert.equal((await p1("GET", "/notes")).body.items.length, 1, "ohne Löschliste kein Löschen");
  server.environment.secondDriver = second;

  assert.equal((await p1("DELETE", `/notes/${ID}`)).status, 204);
  assert.deepEqual(await secondDb.all("SELECT subject, what FROM stop_list"), [{ subject: ID, what: "erased" }]);
  assert.doesNotMatch(JSON.stringify(await db.all("SELECT * FROM note")), /Geheim|C-1\.4/);
  assert.deepEqual((await p1("GET", "/notes")).body.items, []);
  assert.deepEqual(await exportFor("p1"), { notes: [] });
});

test("löschen mit altem Stand: Was ein anderes Gerät inzwischen schrieb, bleibt, auch wenn es genau dazwischen kommt", async () => {
  const { server, p1 } = await start();
  await p1("PUT", `/notes/${ID}`, note());
  const phone = await p1("PUT", `/notes/${ID}`, note({ body: "Vom Handy", revision: 1 }));
  const late = await p1("DELETE", `/notes/${ID}?revision=1`);
  assert.deepEqual([late.status, late.body], [409, phone.body]);
  // Das andere Gerät schreibt, während die Löschliste schon einen Eintrag bekommt
  const second = server.environment.secondDriver;
  server.environment.secondDriver = {
    ...second,
    async query(step) {
      if (!step.sql.startsWith("INSERT")) return second.query(step);
      server.environment.secondDriver = second;
      await p1("PUT", `/notes/${ID}`, note({ body: "Genau dazwischen", revision: 2 }));
      return second.query(step);
    },
  };
  const between = await p1("DELETE", `/notes/${ID}?revision=2`);
  assert.deepEqual([between.status, between.body.body], [409, "Genau dazwischen"]);
  assert.deepEqual(await secondDb.all("SELECT subject FROM stop_list"), [], "was noch lebt, gehört nicht auf die Löschliste");
  assert.equal((await p1("GET", "/notes")).body.items[0].body, "Genau dazwischen");
  assert.equal((await p1("DELETE", `/notes/${ID}?revision=3`)).status, 204);
});

test("gelöscht bleibt gelöscht, auch wenn ein anderes Gerät noch speichert", async () => {
  const { p1 } = await start();
  await p1("PUT", `/notes/${ID}`, note());
  await p1("DELETE", `/notes/${ID}`);
  assert.equal((await p1("DELETE", `/notes/${ID}`)).status, 404);
  for (const revision of [0, 1]) assert.equal((await p1("PUT", `/notes/${ID}`, note({ revision }))).status, 404, String(revision));
  assert.deepEqual((await p1("GET", "/notes")).body.items, []);
});

test("since: nur, was sich seither geändert hat, und die Kennungen der gelöschten", async () => {
  const { p1, p2 } = await start();
  await addDocument("dokument-eins-beispiel", "p1", "K7M2QX");
  const ids = ["a", "b", "c", "d"].map((letter) => letter.repeat(20));
  for (const [index, id] of ids.entries()) await p1("PUT", `/notes/${id}`, note({ document: index < 2 ? "dokument-eins-beispiel" : null }));
  await p2("PUT", `/notes/${"e".repeat(20)}`, note());
  assert.equal("deleted" in (await p1("GET", "/notes")).body, false);

  advanceClock({ minutes: 1 });
  const path = `/notes?since=${encodeURIComponent((await p1("GET", "/notes")).body.as_of)}`;
  const nothing = (await p1("GET", path)).body;
  assert.deepEqual([nothing.items, nothing.deleted], [[], []]);
  await p1("PUT", `/notes/${ids[1]}`, note({ body: "Neu", revision: 1 }));
  await p1("DELETE", `/notes/${ids[0]}`);
  await p1("DELETE", `/notes/${ids[2]}`);
  await p2("DELETE", `/notes/${"e".repeat(20)}`);
  const changed = await p1("GET", path);
  assert.deepEqual(idsOf(changed), [ids[1]]);
  assert.deepEqual(changed.body.deleted, [ids[0], ids[2]]);
  const ofDocument = await p1("GET", `${path}&document=dokument-eins-beispiel`);
  assert.deepEqual([idsOf(ofDocument), ofDocument.body.deleted], [[ids[1]], [ids[0]]]);
  assert.deepEqual(idsOf(await p1("GET", "/notes?document=dokument-eins-beispiel")), [ids[1]]);
});

test("was beim Abgleich noch unterwegs in die Datenbank ist, geht beim nächsten Mal nicht verloren", async () => {
  const { server, p1 } = await start();
  const driver = server.environment.driver;
  let arrive;
  const late = new Promise((resolve) => {
    arrive = resolve;
  });
  server.environment.driver = {
    ...driver,
    async batch(steps) {
      if (steps.some(({ sql }) => sql.startsWith("INSERT INTO note"))) await late;
      return driver.batch(steps);
    },
  };
  const saving = p1("PUT", `/notes/${ID}`, note()); // die Zeit der Notiz entsteht jetzt
  await new Promise((resolve) => setTimeout(resolve, 50));
  advanceClock({ seconds: 5 });
  const { items, as_of } = (await p1("GET", "/notes")).body;
  assert.deepEqual(items, []);
  arrive();
  assert.equal((await saving).status, 200);
  assert.deepEqual(idsOf(await p1("GET", `/notes?since=${encodeURIComponent(as_of)}`)), [ID]);
});

test("nach dreissig Tagen verschwindet auch die leere Zeile einer gelöschten Notiz", async () => {
  const { p1 } = await start();
  await p1("PUT", `/notes/${ID}`, note());
  await p1("PUT", `/notes/${"b".repeat(20)}`, note());
  await p1("DELETE", `/notes/${ID}`);
  const count = () => db.value("SELECT count(*) FROM note");
  advanceClock({ days: 29 });
  await runTasks("night");
  assert.equal(await count(), 2);
  advanceClock({ days: 2 });
  assert.deepEqual(await runTasks("night"), []);
  assert.equal(await count(), 1);
});

test("mehr als fünfzig: Beim Blättern kommt jede Notiz genau einmal, auch wenn sich eine ändert", async () => {
  const { p1 } = await start();
  const ids = Array.from({ length: 120 }, () => random.id());
  for (const id of ids) await p1("PUT", `/notes/${id}`, note());
  const seen = [];
  let next = "";
  let pages = 0;
  do {
    const answer = await p1("GET", next ? `/notes?cursor=${encodeURIComponent(next)}` : "/notes");
    seen.push(...idsOf(answer));
    next = answer.body.next;
    pages += 1;
    advanceClock({ seconds: 1 });
    if (pages === 1) await p1("PUT", `/notes/${seen[0]}`, note({ body: "Unterwegs geändert", revision: 1 }));
  } while (next);
  assert.equal(pages, 3);
  assert.deepEqual([...new Set(seen)].sort(), [...ids].sort());
  assert.equal(seen.filter((id) => id === seen[0]).length, 2, "die geänderte kommt am Ende nochmals");
  for (const search of ["cursor=unsinn", "cursor=2027-03-01T10:00:00.000Z", "since=gestern", "since=2027-03-01"]) {
    const answer = await p1("GET", `/notes?${search}`);
    assert.deepEqual([answer.status, answer.body.error.field], [422, search.split("=")[0]], search);
  }
});

test("ein fremder Vorschlag ist nicht zu unterscheiden von einem, den es nicht gibt", async () => {
  const { p1 } = await start();
  await addDocument("dokument-fremd-beispiel", "p2", "K7M2QX");
  const foreign = await p1("PUT", `/notes/${ID}`, note({ document: "dokument-fremd-beispiel" }));
  assert.deepEqual([foreign.status, foreign.body.error.field], [422, "document"]);
  assert.equal((await p1("PUT", `/notes/${ID}`, note({ document: "gibt-es-nicht" }))).text, foreign.text);
});

test("was zu lang ist, lehnt der Server ab, bevor es die Datenbank tut", async () => {
  const { p1 } = await start();
  const long = await p1("PUT", `/notes/${ID}`, note({ seen: { text: "x".repeat(400) } }));
  assert.deepEqual([long.status, long.body.error.field], [422, "seen"]);
  assert.equal((await p1("PUT", `/notes/${ID}`, note({ seen: { text: "👍".repeat(380) } }))).status, 200);
  for (const id of ["zu-kurz", "x".repeat(41)]) assert.equal((await p1("PUT", `/notes/${id}`, note())).status, 404, id);
});
