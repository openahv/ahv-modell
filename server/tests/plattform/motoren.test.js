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
