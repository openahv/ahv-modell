// Der erste Test des Servers: Die Datenbank selbst verhindert, dass etwas ohne Ja, ohne Bestätigung oder ohne nachgerechnete Zahl öffentlich wird.

import assert from "node:assert/strict";
import { test } from "node:test";
import { openSqlite } from "../../src/plattform/sqlite.js";
import { CASES, play } from "./spielen.js";

const fresh = async () => {
  const raw = openSqlite(":memory:", "main");
  return {
    run: async (sql, ...values) => {
      raw.prepare(sql).run(...values);
    },
    value: async (sql) => {
      const row = raw.prepare(sql).get();
      return row ? Object.values(row)[0] : "keine Zeile";
    },
  };
};

for (const entry of CASES) {
  test(`${entry.allowed ? "geht" : "hält"}: ${entry.name}`, async () => assert.equal(await play(entry, fresh), ""));
}

test("kein Name steht zweimal da", () => assert.equal(new Set(CASES.map((entry) => entry.name)).size, CASES.length));

test("die zweite Datenbank beginnt mit offenem Riegel", () => {
  const raw = openSqlite(":memory:", "second");
  assert.equal(raw.prepare("SELECT is_open FROM gate").get().is_open, 1);
  assert.throws(() => raw.prepare("INSERT INTO gate (id, is_open, changed_at) VALUES (2, 1, '')").run());
});

test("jeder Schalter hat einen Anfangswert, und die KI beginnt aus", () => {
  const raw = openSqlite(":memory:", "main");
  const state = Object.fromEntries(
    raw
      .prepare("SELECT name, is_on FROM switch")
      .all()
      .map((row) => [row.name, row.is_on]),
  );
  assert.deepEqual(state, { platform: 1, sign_in: 1, registration: 1, publishing: 1, chat: 0, tickets: 1 });
});
