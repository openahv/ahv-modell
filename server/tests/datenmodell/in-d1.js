// Dieselben Fälle im echten Motor von D1, lokal und ohne Konto. Unser Schutz beruht auf Regeln in der Datenbank, und die Anleitung von Cloudflare
// sagt nirgends, ob D1 sie trägt. Dazu alles, was db.js verspricht. Dauert rund zwei Minuten.
//
//   npm run test:d1

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getPlatformProxy } from "wrangler";
import { d1Driver } from "../../src/plattform/cloudflare.js";
import { database } from "../../src/plattform/db.js";
import { migrationsOf } from "../../src/plattform/sqlite.js";
import { PROMISES, prepare } from "../plattform/motoren.js";
import { CASES, play } from "./spielen.js";
import "../hilfe/speicherwacht.js";

process.env.WRANGLER_SEND_METRICS = "false";
const folder = mkdtempSync(join(tmpdir(), "openahv-d1-"));
const configPath = join(folder, "wrangler.json");
const names = [...CASES.keys(), ...PROMISES.map((_, index) => CASES.length + index)].map((index) => `DB${index}`);
writeFileSync(
  configPath,
  JSON.stringify({
    name: "probe",
    compatibility_date: "2026-12-01",
    d1_databases: names.map((binding, index) => ({
      binding,
      database_name: binding.toLowerCase(),
      database_id: `00000000-0000-0000-0000-${String(index).padStart(12, "0")}`,
    })),
  }),
);
const { env, dispose } = await getPlatformProxy({ configPath, persist: false });

// D1 nimmt eine Anweisung nach der anderen. Zerlegt wird wie bei «wrangler d1 migrations apply»: am Strichpunkt am Ende einer Zeile, Regeln bleiben ganz.
const statements = (sql) => {
  const result = [];
  let part = "";
  for (const line of sql.split("\n")) {
    if (!part && (!line.trim() || line.startsWith("--"))) continue;
    part += `${line}\n`;
    const complete = /;\s*(?:--.*)?$/.test(line) && (!/^CREATE TRIGGER/.test(part) || /\bEND;\s*$/.test(line));
    if (!complete) continue;
    result.push(part);
    part = "";
  }
  if (part.trim()) throw new Error(`Rest ohne Schluss: ${part.slice(0, 80)}`);
  return result;
};
const schema = migrationsOf("main").flatMap(({ sql }) => statements(sql));

let next = 0;
async function fresh() {
  const binding = env[names[next]];
  next += 1;
  await binding.batch(schema.map((sql) => binding.prepare(sql)));
  const db = database(() => d1Driver(binding));
  return { db, run: db.run, value: async (sql) => ((await db.one(sql)) === null ? "keine Zeile" : db.value(sql)) };
}

let problems = 0;
const note = (name, problem) => {
  problems += 1;
  console.log(`FEHLER ${name}: ${problem}`);
};
for (const entry of CASES) {
  const problem = await play(entry, fresh);
  if (problem) note(entry.name, problem);
}
for (const [name, check] of PROMISES) {
  const { db } = await fresh();
  await prepare(db);
  await check(db).catch((error) => note(`D1 ${name}`, error.message));
}
console.log(`${CASES.length} Fälle und ${PROMISES.length} Versprechen im Motor von D1. ${problems ? `${problems} Fehler` : "Alles gut."}`);
await dispose();
rmSync(folder, { recursive: true, force: true });
process.exit(problems ? 1 : 0);
