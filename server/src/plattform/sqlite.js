// SQLite in Node, für Tests und für den Laptop. Verhält sich wie D1: Fremdschlüssel gelten, ein Bündel gelingt ganz oder gar nicht.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const MIGRATIONS = { main: new URL("../../migrations/", import.meta.url), second: new URL("../../migrations-loeschliste/", import.meta.url) };

/** Die Dateien einer Datenbank in ihrer Reihenfolge: `[{ name, sql }]`. */
export const migrationsOf = (which) =>
  readdirSync(MIGRATIONS[which])
    .filter((name) => /^\d{4}_[a-z0-9_-]+\.sql$/.test(name))
    .sort()
    .map((name) => ({ name, sql: readFileSync(new URL(name, MIGRATIONS[which]), "utf8") }));

// Fingerabdruck der eingespielten Dateien ohne ihre Kommentare. Er steht in «user_version». Solange es keine echte Datenbank gibt, ändern wir die
// Dateien selbst. Ohne ihn passte eine ältere lokale Datenbank still nicht mehr zum Code, und wer sich anmeldet, sähe nur einen Fehler 500.
function printOf(files) {
  const text = files.map(({ name, sql }) => `${name} ${sql.replace(/--.*$/gm, "").replace(/\s+/g, " ")}`).join("\n");
  return createHash("sha256").update(text).digest().readInt32BE(0);
}

/**
 * Öffnet eine Datenbank und spielt fehlende Dateien ein. Merkt sich wie das Werkzeug von Cloudflare, welche schon drin sind.
 * @param {string} path Datei oder «:memory:»
 * @param {"main" | "second"} which
 */
export function openSqlite(path, which, files = migrationsOf(which)) {
  const raw = new DatabaseSync(path);
  raw.exec("PRAGMA foreign_keys = ON");
  if (path !== ":memory:") raw.exec("PRAGMA journal_mode = WAL");
  raw.exec(
    "CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
  );
  const done = new Set(
    raw
      .prepare("SELECT name FROM d1_migrations")
      .all()
      .map((row) => row.name),
  );
  const known = files.filter(({ name }) => done.has(name));
  if (done.size && raw.prepare("PRAGMA user_version").get().user_version !== printOf(known)) {
    raw.close();
    throw new Error("Die Tabellen haben sich geändert, seit diese lokale Datenbank entstand. Einmal neu anlegen mit: npm run dev -- --neu");
  }
  for (const { name, sql } of files) {
    if (done.has(name)) continue;
    raw.exec(`BEGIN;\n${sql}\nCOMMIT;`);
    raw.prepare("INSERT INTO d1_migrations (name) VALUES (?)").run(name);
  }
  raw.exec(`PRAGMA user_version = ${printOf(files)}`);
  return raw;
}

/** Der Motor für db.js. */
export function sqliteDriver(raw) {
  const prepared = new Map();
  function statement(sql) {
    let found = prepared.get(sql);
    if (!found) {
      found = raw.prepare(sql);
      prepared.set(sql, found);
    }
    return found;
  }
  function execute({ sql, values }) {
    const ready = statement(sql);
    if (ready.columns().length) {
      const rows = ready.all(...values).map((row) => ({ ...row }));
      return { rows, changed: rows.length > 0 };
    }
    return { rows: [], changed: Number(ready.run(...values).changes) > 0 };
  }
  return {
    raw,
    query: async (step) => execute(step),
    async batch(steps) {
      raw.exec("BEGIN IMMEDIATE");
      try {
        const results = steps.map(execute);
        raw.exec("COMMIT");
        return results;
      } catch (error) {
        raw.exec("ROLLBACK");
        throw error;
      }
    },
  };
}
