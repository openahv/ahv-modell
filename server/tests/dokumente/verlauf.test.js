// Verlauf: ein Stand alle zehn Minuten, höchstens 40, benannte bleiben.

import assert from "node:assert/strict";
import { test } from "node:test";
import { MOST, surplus } from "../../src/dokumente/verlauf.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";
import { proposal } from "./vorschlag-beispiel.js";

const ID = "dokument-eins-beispiel";
const PATH = `/documents/${ID}`;

async function start() {
  const server = await newServer({ stage: 2 });
  await addMember("p1");
  const cookie = await signIn("p1");
  const ask = (method, path, body = null) => server.call(method, path, body, { cookie });
  await ask("POST", "/documents", { id: ID, kind: "proposal", title: "", draft: proposal({ summary: "1" }) });
  let revision = 1;
  return {
    server,
    ask,
    /** Speichert den nächsten Stand. In der Zusammenfassung steht seine Nummer. */
    async save(more = {}) {
      const saved = await ask("PUT", PATH, { title: "", draft: proposal({ summary: String(revision + 1), ...more }), revision });
      assert.equal(saved.status, 200);
      revision = saved.body.revision;
    },
    list: async () => (await ask("GET", `${PATH}/snapshots`)).body.items,
    name: (number, name) => ask("PUT", `${PATH}/snapshots/${number}`, { name }),
    now: () => revision,
  };
}
const numbers = (items) => items.map(({ revision }) => revision);

test("eine Stunde schreiben gibt einen Stand alle zehn Minuten, und der Schluss einer Sitzung bleibt immer", async () => {
  const { ask, save, list, now } = await start();
  for (let index = 0; index < 360; index += 1) {
    advanceClock({ seconds: 10 });
    await save();
  }
  const during = await list();
  assert.equal(during.length, 7, "der erste und dann sechs");
  for (const [index, { created_at }] of during.slice(1).entries())
    assert.ok(Date.parse(during[index].created_at) - Date.parse(created_at) >= 590_000, created_at);
  const end = now();
  advanceClock({ hours: 5 });
  await save();
  assert.equal((await list())[0].revision, end);
  assert.equal((await ask("GET", `${PATH}/snapshots/${end}`)).body.summary, String(end), "mit dem Inhalt von damals");
});

test("benennen: einen früheren Stand, den jetzigen, und den Namen wieder wegnehmen", async () => {
  const { ask, save, list, name } = await start();
  await save();
  assert.equal((await name(1, "  Vor der Sitzung ")).status, 204);
  assert.equal((await name(2, "Für den Vortrag")).status, 204);
  assert.deepEqual(await list(), [
    { revision: 2, name: "Für den Vortrag", created_at: "2027-03-01T10:00:00.000Z" },
    { revision: 1, name: "Vor der Sitzung", created_at: "2027-03-01T10:00:00.000Z" },
  ]);
  advanceClock({ minutes: 20 });
  await save();
  assert.equal((await list())[0].name, "Für den Vortrag", "das Speichern danach nimmt den Namen nicht weg");
  assert.equal((await name(1, "")).status, 204);
  assert.deepEqual(numbers((await list()).filter((state) => state.name)), [2]);
  for (const missing of [0, 4, 99]) {
    assert.equal((await name(missing, "x")).status, 404);
    assert.equal((await ask("GET", `${PATH}/snapshots/${missing}`)).status, 404);
  }
});

test("den jetzigen Stand ohne Namen festhalten: So geht beim Wiederherstellen nichts verloren", async () => {
  const { save, list, name } = await start();
  await save();
  await save();
  for (const _ of [1, 2]) assert.equal((await name(3, "")).status, 204);
  assert.deepEqual(numbers(await list()), [3, 1]);
});

test("höchstens 40: Von jedem Tag bleibt der letzte, benannte bleiben immer", async () => {
  const { save, list, name } = await start();
  for (let day = 0; day < 12; day += 1) {
    for (let index = 0; index < 8; index += 1) {
      advanceClock({ minutes: 15 });
      await save();
      if (day === 0 && index === 2) await name(3, "Benannt");
    }
    advanceClock({ hours: 22 });
  }
  const items = await list();
  assert.equal(items.length, MOST.states);
  assert.ok(items.some((state) => state.name === "Benannt"));
  const perDay = Map.groupBy(items, ({ created_at }) => created_at.slice(0, 10));
  assert.equal(perDay.size, 12, "jeder Tag ist noch da");
  assert.equal(perDay.get([...perDay.keys()][0]).length, 7, "der letzte Tag ganz, ohne den jetzigen Stand");
});

test("was wegfällt: zuerst Zwischenstände der ältesten Tage, dann ganze Tage, nie ein benannter", () => {
  const state = (revision, day, more = {}) => ({
    revision,
    name: "",
    created_at: `2027-03-${String(day).padStart(2, "0")}T10:00:00.000Z`,
    size: 10,
    ...more,
  });
  const full = Array.from({ length: MOST.states - 3 }, (_, index) => state(100 - index, 28 - (index % 20))).sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  assert.deepEqual(surplus([...full, state(3, 2), state(2, 2), state(1, 1)]), []);
  assert.deepEqual(surplus([state(200, 28), ...full, state(3, 2), state(2, 2), state(1, 1)]), [2]);
  assert.deepEqual(
    surplus([state(3, 3, { size: 400_000 }), state(2, 2, { size: 400_000 }), state(1, 1, { size: 400_000 })]),
    [1],
    "auch wenn es zu viel Text ist",
  );
  assert.deepEqual(surplus([state(3, 3, { size: 600_000 }), state(2, 2, { size: 1 }), state(1, 1, { size: 600_000, name: "x" })]), [2, 3]);
});

test("mehr Namen als erlaubt gehen nicht, sonst fände kein neuer Stand mehr Platz", async () => {
  const { save, name, now } = await start();
  for (let index = 0; index < MOST.named; index += 1) {
    assert.equal((await name(now(), `Name ${index}`)).status, 204);
    await save();
  }
  for (const number of [now(), 1]) {
    const more = await name(number, "Noch einer");
    if (number === 1) assert.equal(more.status, 204, "einen anderen Namen geben geht weiter");
    else assert.deepEqual([more.status, more.body.error.field], [422, "name"]);
  }
  await name(1, "");
  assert.equal((await name(now(), "Jetzt geht es")).status, 204);
});

test("speichern zwei Geräte zugleich, kommt der ersetzte Stand einmal in den Verlauf, und keiner fällt umsonst weg", async () => {
  const { ask, list } = await start();
  advanceClock({ hours: 1 });
  const save = (summary) => ask("PUT", PATH, { title: "", draft: proposal({ summary }), revision: 1 });
  const answers = await Promise.all([save("Handy"), save("Laptop")]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409]);
  assert.deepEqual(numbers(await list()), [1]);
  assert.equal(await db.value("SELECT content ->> 'summary' FROM document_snapshot"), "1");
});

test("zwei Stände zusammengeführt: Beide liegen danach im Verlauf, mit einem einzigen Aufruf", async () => {
  const { ask, list, save } = await start();
  await save({ summary: "Handy" });
  await ask("PUT", `${PATH}/snapshots/1`, { name: "Benannt" });
  const merged = { title: "", draft: proposal({ summary: "beide" }), revision: 2, aside: proposal({ summary: "Laptop" }) };
  const saved = await ask("PUT", PATH, merged);
  assert.deepEqual([saved.status, saved.body.revision], [200, 4]);
  assert.deepEqual(numbers(await list()), [3, 2, 1]);
  const texts = await Promise.all([3, 2].map(async (number) => (await ask("GET", `${PATH}/snapshots/${number}`)).body.summary));
  assert.deepEqual(texts, ["Laptop", "Handy"]);
  assert.deepEqual((await ask("PUT", PATH, merged)).body, saved.body, "die Antwort ging verloren: nichts kommt doppelt");
  assert.deepEqual(numbers(await list()), [3, 2, 1]);
  const other = { ...merged, revision: 4, aside: proposal({ summary: "Tablet" }) };
  assert.equal((await ask("PUT", PATH, other)).body.revision, 6, "gilt der andere Stand ganz, kommt der eigene trotzdem in den Verlauf");
  assert.deepEqual(numbers(await list()), [5, 4, 3, 2, 1]);
  const wrong = await ask("PUT", PATH, { ...merged, revision: 6, draft: proposal(), aside: { format: 1 } });
  assert.deepEqual([wrong.status, wrong.body.error.field], [422, "draft.settings"]);
  const stale = await ask("PUT", PATH, { ...merged, draft: proposal({ summary: "zu spät" }) });
  assert.equal(stale.status, 409);
  assert.deepEqual(numbers(await list()), [5, 4, 3, 2, 1], "ein Streit legt nichts ab");
});

test("ist der Verlauf voll, nimmt ein Streit nichts weg", async () => {
  const { server, ask, save, list, now } = await start();
  for (let index = 0; index < MOST.states + 2; index += 1) {
    advanceClock({ minutes: 11 });
    await save();
  }
  advanceClock({ minutes: 11 });
  const put = (summary, more = {}) => ask("PUT", PATH, { title: "", draft: proposal({ summary }), revision: now(), ...more });
  // Das Handy speichert genau dann, wenn der Laptop schon ausgerechnet hat, was für ihn wegfallen soll.
  const { driver } = server.environment;
  let before = [];
  server.environment.driver = {
    ...driver,
    async batch(steps) {
      server.environment.driver = driver;
      assert.equal((await put("Handy")).status, 200);
      before = numbers(await list());
      return driver.batch(steps);
    },
  };
  assert.equal((await put("Laptop", { aside: proposal() })).status, 409);
  assert.equal(before.length, MOST.states);
  assert.deepEqual(numbers(await list()), before);
});
