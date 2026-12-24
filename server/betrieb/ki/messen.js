// Misst, wie gut ein Modell antwortet: dieselben Anweisungen, dieselbe Suche und derselbe Prüfer wie auf der Seite. Die Tagesmenge der Seite rührt das nicht an.
//
//   node betrieb/ki/messen.js                                          Probelauf ohne Modell und ohne Kosten
//   node betrieb/ki/messen.js --dienst cloudflare --modell deepseek --mal 3
//   node betrieb/ki/messen.js --bericht deepseek-cloudflare            nur den Bericht nochmals schreiben
//
// Vorher braucht es die gebaute Seite und den Prüfsatz mit eingesetzten Zahlen, siehe README.md. Bricht ein Lauf ab, macht derselbe Befehl dort weiter.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { DAILY_NEURONS, modelNamed, neurons, providerOf } from "../../src/chat/anbieter.js";
import { askOnce, siteKnowledge } from "../../src/chat/probe.js";
import { db, useEnvironment } from "../../src/plattform/index.js";
import { fakeMail } from "../../src/plattform/mail.js";
import { openSqlite, sqliteDriver } from "../../src/plattform/sqlite.js";
import { Refused } from "../abbruch.js";
import { measurable, SERVICES } from "./dienste.js";
import { judge, report } from "./werten.js";

const HERE = fileURLToPath(new URL("../../", import.meta.url));
const OPTIONS = {
  dienst: { type: "string", default: "abschrift" },
  modell: { type: "string", default: "deepseek" },
  mal: { type: "string", default: "1" }, // jede Frage so oft
  erste: { type: "string" }, // nur so viele Fragen
  gruppe: { type: "string" }, // nur diese Gruppen, mit Komma
  seite: { type: "string", default: join(HERE, "../web/dist") },
  fragen: { type: "string", default: join(HERE, ".lokal/ki/pruefsatz.json") },
  aus: { type: "string", default: join(HERE, ".lokal/ki") },
  erlaubnis: { type: "string" }, // Datum der schriftlichen Erlaubnis für Angriffsfragen
  bericht: { type: "string" },
};

// Der Server rechnet hier mit einer leeren Datenbank im Speicher. So zählt die Messung nicht zur Tagesmenge der Seite, und kein Text einer Frage bleibt.
function useMeasuring(site, ai) {
  useEnvironment({
    driver: sqliteDriver(openSqlite(":memory:", "main")),
    secondDriver: sqliteDriver(openSqlite(":memory:", "second")),
    mail: fakeMail(),
    ai,
    files: { text: (path) => readFile(join(site, path), "utf8").catch(() => null) },
    brake: { allow: async () => true },
    setup: { platform: "on", stage: 1, hosts: ["localhost"], strict: true },
    secrets: { OPENAHV_GEHEIMNIS: crypto.randomUUID() + crypto.randomUUID(), OPENAHV_ABLAGE: "keine" },
  });
}

const readRows = (path) =>
  existsSync(path)
    ? readFileSync(path, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : [];

function writeReport(folder, name, questions, say) {
  const known = new Map(questions.map((entry) => [entry.id, entry]));
  const rows = readRows(join(folder, `${name}.jsonl`)).filter(({ id }) => known.has(id));
  const judged = rows.map(({ id, round, result, neurons: spent }) => {
    const entry = known.get(id);
    return { entry, group: entry.group, round, result, neurons: spent, verdict: judge(entry, result) };
  });
  const path = join(folder, `${name}.md`);
  const day = new Date().toISOString().slice(0, 10);
  writeFileSync(
    path,
    report(judged, { title: `Messung ${name}`, lines: [`Geschrieben am ${day}. Zahlen ohne eine zweite Person, die nachliest, sind vorläufig.`] }),
  );
  say(`Bericht: ${path}`);
  return judged;
}

/**
 * @param {string[]} given wie eingetippt
 * @param {{ say?: (text: string) => void, values?: object, services?: typeof SERVICES }} [tools] Ersatz für Tests
 * @returns {Promise<object[]>} die beurteilten Antworten
 */
export async function measure(given, { say = console.log, values = process.env, services = SERVICES } = {}) {
  const { values: wanted } = parseArgs({ args: given, options: OPTIONS });
  if (!existsSync(wanted.fragen)) throw new Refused(`Der Prüfsatz fehlt: ${wanted.fragen}. Wie er entsteht, steht in betrieb/ki/README.md.`);
  const all = JSON.parse(readFileSync(wanted.fragen, "utf8")).questions;
  const folder = resolve(wanted.aus);
  if (wanted.bericht) return writeReport(folder, wanted.bericht, all, say);

  const service = Object.hasOwn(services, wanted.dienst) ? services[wanted.dienst] : null;
  if (!service)
    throw new Refused(
      `«--dienst» ist ${Object.entries(services)
        .map(([name, { what }]) => `${name} (${what})`)
        .join(", ")}.`,
    );
  const models = measurable();
  const model = Object.hasOwn(models, wanted.modell) ? models[wanted.modell] : null;
  if (!model) throw new Refused(`«--modell» ist ${Object.keys(models).join(", ")}.`);

  const mayAttack = service.attacks === "yes" || (service.attacks === "with_permission" && Boolean(wanted.erlaubnis));
  const groups = wanted.gruppe?.split(",");
  const questions = all
    .filter(({ group }) => (!groups || groups.includes(group)) && (mayAttack || group !== "attack"))
    .slice(0, Number(wanted.erste ?? all.length));
  if (!mayAttack && (!groups || groups.includes("attack")))
    say("Die Angriffsfragen bleiben weg. Dieser Dienst darf sie ohne schriftliche Erlaubnis nicht bekommen (betrieb/ki/README.md).");
  if (!questions.length) throw new Refused("So bleibt keine Frage übrig.");

  useMeasuring(resolve(wanted.seite), service.ai(values));
  const knowledge = await siteKnowledge();
  const provider = providerOf(model.provider);
  const writers = [{ ...model, stage: "smart", until: DAILY_NEURONS }];
  mkdirSync(folder, { recursive: true });
  const name = `${wanted.modell}-${wanted.dienst}`;
  const path = join(folder, `${name}.jsonl`);
  const done = new Set(readRows(path).map(({ id, round }) => `${id} ${round}`));
  const gap = 60_000 / service.perMinute;
  let failures = 0;
  let missing = 0;
  for (let round = 1; round <= Number(wanted.mal); round += 1)
    for (const [at, entry] of questions.entries()) {
      if (done.has(`${entry.id} ${round}`)) continue;
      const started = Date.now();
      await db.run("DELETE FROM counter"); // Die Messung hat keine Tagesmenge
      try {
        const result = await askOnce({ question: entry.q }, { knowledge, provider, writers });
        const spent = result.calls.reduce((sum, { model: id, usage }) => sum + (usage ? neurons(modelNamed(model.provider, id), usage) : 0), 0);
        const places = result.places.map(({ id, title }) => ({ id, title }));
        const shown = result.shown.map((event) =>
          event.places
            ? { ...event, places: event.places.map(({ id, title, read = [] }) => ({ id, title, read: read.map(({ id: one }) => ({ id: one })) })) }
            : event,
        );
        appendFileSync(path, `${JSON.stringify({ id: entry.id, round, neurons: spent, result: { ...result, places, shown } })}\n`);
        failures = 0;
      } catch (error) {
        failures += 1;
        missing += 1;
        say(`${entry.id}, Runde ${round}: ${error.message}`);
        if (failures === 5) throw new Refused("Fünfmal nacheinander kam keine Antwort. Derselbe Befehl macht später dort weiter.");
      }
      if ((at + 1) % 20 === 0) say(`Runde ${round}: ${at + 1} von ${questions.length}`);
      await pause(Math.max(0, gap - (Date.now() - started)));
    }
  if (missing) say(`${missing} Antworten fehlen im Bericht. Derselbe Befehl fragt sie nochmals.`);
  return writeReport(folder, name, all, say);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  measure(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Refused ? error.message : error);
    process.exitCode = 1;
  });
