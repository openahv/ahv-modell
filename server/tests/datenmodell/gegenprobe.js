// Lässt jede Regel der Datenbank einmal weg und spielt alle Fälle. Merkt es kein Fall, ist die Regel ungeprüft. Dauert rund eine Minute.
//
//   npm run test:gegenprobe

import { DatabaseSync } from "node:sqlite";
import { migrationsOf } from "../../src/plattform/sqlite.js";
import { CASES, play } from "./spielen.js";
import "../hilfe/speicherwacht.js";

const schema = migrationsOf("main")
  .map(({ sql }) => sql)
  .join("\n");
const rules = [...schema.matchAll(/^CREATE TRIGGER (\w+)[\s\S]*?\bEND;$/gm)].map((match) => ({ name: match[1], sql: match[0] }));

const openWith = (sql) => async () => {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON");
  raw.exec(sql);
  return {
    run: async (step, ...values) => {
      raw.prepare(step).run(...values);
    },
    value: async (step) => {
      const row = raw.prepare(step).get();
      return row ? Object.values(row)[0] : "keine Zeile";
    },
  };
};

const count = new DatabaseSync(":memory:");
count.exec(schema);
const inDatabase = count
  .prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' ORDER BY name")
  .all()
  .map((row) => row.name);
if (
  inDatabase.join() !==
  rules
    .map(({ name }) => name)
    .sort()
    .join()
)
  throw new Error("Die Zerlegung der Regeln stimmt nicht");

for (const entry of CASES) {
  const problem = await play(entry, openWith(schema));
  if (problem) throw new Error(`Schon mit allen Regeln falsch: ${entry.name}: ${problem}`);
}

const blind = [];
for (const { name, sql } of rules) {
  let noticed = false;
  for (const entry of CASES) {
    if (await play(entry, openWith(schema.replace(sql, "")))) {
      noticed = true;
      break;
    }
  }
  if (!noticed) blind.push(name);
}
console.log(
  `${rules.length} Regeln einzeln weggelassen. ${blind.length ? `Niemand merkt das Fehlen von ${blind.join(", ")}` : "Jedes Fehlen fällt auf."}`,
);
process.exitCode = blind.length ? 1 : 0;
