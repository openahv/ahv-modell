// Was db.js verspricht. Beide Motoren müssen es gleich halten: SQLite in Node (motoren.test.js) und D1 (tests/datenmodell/in-d1.js).

import assert from "node:assert/strict";
import { DbError } from "../../src/plattform/db.js";
import { START } from "../datenmodell/faelle.js";

const fails = (promise, kind, detail) =>
  assert.rejects(promise, (error) => {
    assert.ok(error instanceof DbError, `kein DbError: ${error}`);
    assert.equal(error.kind, kind, error.message);
    if (detail) assert.match(error.detail, detail);
    return true;
  });

/** @type {[string, (db: import("../../src/plattform/db.js").database) => Promise<void>][]} */
export const PROMISES = [
  [
    "liest eine Zeile, alle Zeilen und einen Wert",
    async (db) => {
      assert.deepEqual(await db.one("SELECT id, role FROM member WHERE id = ?", "t1"), { id: "t1", role: "team" });
      assert.equal(await db.one("SELECT id FROM member WHERE id = ?", "niemand"), null);
      assert.deepEqual(await db.all("SELECT id FROM member WHERE role = ? ORDER BY id", "team"), [{ id: "t1" }, { id: "t2" }]);
      assert.equal(await db.value("SELECT count(*) FROM member"), 4);
      assert.equal(await db.value("SELECT id FROM member WHERE id = 'niemand'"), null);
    },
  ],
  [
    "sagt, ob sich etwas geändert hat, auch wenn Regeln der Datenbank mitlaufen",
    async (db) => {
      assert.equal(await db.run("UPDATE document SET title = 'Neu', revision = 2 WHERE owner_id = ? AND revision = ?", "p1", 1), true);
      assert.equal(await db.run("UPDATE document SET title = 'Neuer', revision = 3 WHERE owner_id = ? AND revision = ?", "p1", 1), false);
      assert.equal(await db.run("UPDATE document SET deleted_at = '2027-03-01' WHERE owner_id = 'niemand'"), false);
      assert.equal(await db.run("UPDATE document SET deleted_at = '2027-03-01' WHERE owner_id = 'p1'"), true);
    },
  ],
  [
    "gibt Zeilen aus RETURNING zurück und zählt in einem Schritt",
    async (db) => {
      const sql =
        "INSERT INTO counter (name, period, value) VALUES (?, ?, 1) ON CONFLICT (name, period) DO UPDATE SET value = value + 1 RETURNING value";
      assert.equal(await db.value(sql, "probe", "2027-03-01"), 1);
      assert.equal(await db.value(sql, "probe", "2027-03-01"), 2);
    },
  ],
  [
    "nennt den Grund, wenn die Datenbank Nein sagt",
    async (db) => {
      await fails(db.run("UPDATE document SET public_edition = 1"), "rule", /^document: public_edition setzt nur die Datenbank$/);
      await fails(
        db.run("INSERT INTO auth_user (id, email, createdAt, updatedAt) VALUES ('x', 'P1@Beispiel.test', '', '')"),
        "unique",
        /auth_user\.email/,
      );
      await fails(db.run("UPDATE member SET role = 'chef' WHERE id = 'p1'"), "form");
      await fails(db.run("UPDATE member SET created_at = NULL WHERE id = 'p1'"), "form", /member\.created_at/);
      await fails(db.run("INSERT INTO shelf (member_id, ref, position, added_at) VALUES ('niemand', 'fakt:a', 1, '')"), "reference");
      await fails(db.run("INSERT INTO switch (name, is_on, changed_at) VALUES ('platform', 'ja', '')"), "form");
      await fails(db.run("SELECT 1 FROM gibt_es_nicht"), "other", /no such table/);
    },
  ],
  [
    "nimmt ein Bündel ganz oder gar nicht",
    async (db) => {
      const add = (name) => ["INSERT INTO counter (name, period) VALUES (?, 'x')", name];
      await db.batch([add("a"), false, null, add("b")]);
      assert.equal(await db.value("SELECT count(*) FROM counter WHERE period = 'x'"), 2);
      await fails(db.batch([add("c"), ["UPDATE document SET public_edition = 7"], add("d")]), "rule");
      assert.equal(await db.value("SELECT count(*) FROM counter WHERE period = 'x'"), 2);
      const [first, second] = await db.batch([["SELECT 1 AS eins"], ["UPDATE counter SET value = 5 WHERE name = 'a'"]]);
      assert.deepEqual(first.rows, [{ eins: 1 }]);
      assert.equal(second.changed, true);
      assert.deepEqual(await db.batch([]), []);
    },
  ],
  [
    "nimmt Ja und Nein, aber nichts Unbestimmtes",
    async (db) => {
      await db.run("UPDATE profile SET visible = ? WHERE member_id = 'p1'", true);
      assert.equal(await db.value("SELECT visible FROM profile WHERE member_id = 'p1'"), 1);
      await assert.rejects(db.run("UPDATE profile SET about = ? WHERE member_id = 'p1'", undefined), TypeError);
      await assert.rejects(db.run("UPDATE profile SET about = ? WHERE member_id = 'p1'", { a: 1 }), TypeError);
      await assert.rejects(db.all(`SELECT ${Array(101).fill("?").join(", ")}`, ...Array(101).fill(1)), TypeError);
    },
  ],
  [
    "behält Umlaute, Bildzeichen und grosse Zahlen",
    async (db) => {
      const text = "Grüsse, «Zürich» 👋🏽 ’ −";
      await db.run("UPDATE profile SET about = ? WHERE member_id = 'p1'", text);
      assert.equal(await db.value("SELECT about FROM profile WHERE member_id = 'p1'"), text);
      assert.equal(await db.value("SELECT length(about) FROM profile WHERE member_id = 'p1'"), [...text].length);
      assert.equal(await db.value("SELECT ?", Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER);
      assert.equal(await db.value("SELECT ?", 0.1), 0.1);
    },
  ],
];

export const prepare = (db) => db.batch(START);
