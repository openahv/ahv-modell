import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { database } from "../../src/plattform/db.js";
import { openSqlite, sqliteDriver } from "../../src/plattform/sqlite.js";
import { PROMISES, prepare } from "./motoren.js";

for (const [name, check] of PROMISES) {
  test(`SQLite ${name}`, async () => {
    const driver = sqliteDriver(openSqlite(":memory:", "main"));
    const db = database(() => driver);
    await prepare(db);
    await check(db);
  });
}

test("eine lokale Datenbank meldet sich, wenn ihre Tabellen sich seither geändert haben", () => {
  const folder = mkdtempSync(join(tmpdir(), "openahv-tabellen-"));
  const path = join(folder, "lokal.sqlite");
  const first = { name: "0001_a.sql", sql: "CREATE TABLE a (x TEXT); -- erste Tabelle" };
  const second = { name: "0002_b.sql", sql: "CREATE TABLE b (y TEXT);" };
  const open = (...files) => openSqlite(path, "main", files).close();
  try {
    open(first);
    open({ ...first, sql: "CREATE TABLE a (x TEXT);   -- nur der Kommentar ist anders" });
    open(first, second); // eine neue Datei kommt einfach dazu
    open(first, second);
    assert.throws(() => open({ ...first, sql: "CREATE TABLE a (x TEXT, z TEXT);" }, second), /npm run dev -- --neu/);
    assert.throws(() => open(second), /npm run dev -- --neu/, "eine Datei fehlt");
    open(first, second);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
