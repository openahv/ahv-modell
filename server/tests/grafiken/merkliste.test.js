// Die Merkliste auf dem Server: nur eigene, in der gewünschten Reihenfolge, nichts als Verweise.

import assert from "node:assert/strict";
import { test } from "node:test";
import { exportFor } from "../../src/grafiken/index.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

/** Ein Server mit zwei Personen. `p1.save([…])` und `p1.read()` handeln als die erste. */
async function start(stage = 2) {
  const server = await newServer({ stage });
  const as = async (id) => {
    await addMember(id);
    const cookie = await signIn(id);
    return {
      save: async (items) => (await server.call("PUT", "/shelf", { items }, { cookie })).status,
      read: async () => (await server.call("GET", "/shelf", null, { cookie })).body.items,
      status: async () => (await server.call("GET", "/shelf", null, { cookie })).status,
    };
  };
  return { server, p1: await as("p1"), p2: await as("p2") };
}

test("die Liste kommt so zurück, wie sie gespeichert wurde, jeder Eintrag einmal", async () => {
  const { p1 } = await start();
  assert.deepEqual(await p1.read(), []);
  for (const items of [
    ["fakt:babyboomer", "vorschlag:K7M2QX/2", "grafik:B3HN8W"],
    ["grafik:B3HN8W", "fakt:beitragssatz", "fakt:babyboomer"],
    ["fakt:b"],
    [],
  ]) {
    assert.equal(await p1.save(items), 204);
    assert.deepEqual(await p1.read(), items);
  }
  assert.equal(await p1.save(["fakt:c", "fakt:a", "fakt:c"]), 204);
  assert.deepEqual(await p1.read(), ["fakt:c", "fakt:a"]);
});

test("zweihundert Einträge haben Platz, einer mehr nicht, und dann bleibt alles, wie es war", async () => {
  const { p1 } = await start();
  const many = Array.from({ length: 201 }, (_, index) => `fakt:grafik-${index}`);
  assert.equal(await p1.save(many.slice(1)), 204);
  assert.deepEqual(await p1.read(), many.slice(1));
  assert.equal(await p1.save(many), 422);
  assert.deepEqual(await p1.read(), many.slice(1));
});

test("umordnen ändert nicht, seit wann etwas auf der Liste steht", async () => {
  const { p1 } = await start();
  await p1.save(["fakt:a", "fakt:b"]);
  advanceClock({ minutes: 5 });
  await p1.save(["fakt:c", "fakt:b", "fakt:a"]);
  assert.deepEqual(await exportFor("p1"), {
    shelf: [
      { ref: "fakt:c", added_at: "2027-03-01T10:05:00.000Z" },
      { ref: "fakt:b", added_at: "2027-03-01T10:00:00.000Z" },
      { ref: "fakt:a", added_at: "2027-03-01T10:00:00.000Z" },
    ],
  });
});

test("niemand sieht oder ändert die Liste einer anderen Person", async () => {
  const { server, p1, p2 } = await start();
  await p1.save(["fakt:a", "fakt:b"]);
  await p2.save(["fakt:b", "fakt:c"]);
  await p2.save([]);
  assert.deepEqual([await p1.read(), await p2.read()], [["fakt:a", "fakt:b"], []]);
  assert.deepEqual(await exportFor("p2"), { shelf: [] });
  for (const [method, body] of [
    ["GET", null],
    ["PUT", { items: [] }],
  ])
    assert.equal((await server.call(method, "/shelf", body)).status, 401);
});

test("nur Verweise kommen auf die Liste, kein freier Text", async () => {
  const { p1 } = await start();
  await p1.save(["fakt:a"]);
  for (const ref of [
    "",
    "fakt:",
    "fakt:A",
    "fakt:a b",
    "fakt:a/2",
    "fakt:a--b",
    "grafik:abc",
    "grafik:K7M2Q0",
    "vorschlag:K7M2QX/0",
    "https://beispiel.test",
    "fakt:a\n",
    7,
    null,
  ])
    assert.equal(await p1.save(["fakt:b", ref]), 422, JSON.stringify(ref));
  assert.deepEqual(await p1.read(), ["fakt:a"]);
});

test("mit dem Konto verschwindet die Liste, und vor Stufe 2 gibt es sie nicht", async () => {
  const { p1 } = await start();
  await p1.save(["fakt:a"]);
  await db.run("DELETE FROM member WHERE id = 'p1'");
  assert.equal(await db.value("SELECT count(*) FROM shelf"), 0);
  assert.equal(await (await start(1)).p1.status(), 404);
});
