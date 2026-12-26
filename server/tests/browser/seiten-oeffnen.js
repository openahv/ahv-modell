// Öffnet jede Seite der Plattform mit dem nachgestellten Server: als Besuch, als vier verschiedene Personen, ohne Server und in einer Pause.
// Findet abgestürzte Skripte, fehlende Sätze, ewiges Warten, leere Platzhalter und Felder ohne Beschriftung. Ersetzt nie das Ansehen im Browser.
//
//   npm run test:seiten                  alle Seiten
//   npm run test:seiten -- anmelden      nur diese, --text zeigt dazu, was darauf steht
//   npm run test:seiten -- grafiken      nur, was unter dieser Adresse liegt
//
// Die Grafiken baut ein Baustein selbst. Sie öffnet es, wenn web/dist sie enthält.

import { globSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Worker } from "node:worker_threads";
import "../hilfe/speicherwacht.js";

const { values: options, positionals } = parseArgs({ allowPositionals: true, options: { text: { type: "boolean", default: false } } });
const web = fileURLToPath(new URL("../../../web/", import.meta.url));
const folder = `${web}/texts/de/plattform/seiten`;
const written = globSync("*.md", { cwd: folder })
  .filter((name) => /^script: /m.test(readFileSync(`${folder}/${name}`, "utf8")))
  .map((name) => basename(name, ".md"));
const built = globSync("grafiken{,/*}.html", { cwd: `${web}/dist` }).map((name) => name.replaceAll("\\", "/").replace(/\.html$/, ""));
const PAGES = [...written, ...built].filter((name) => !positionals.length || positionals.some((start) => `${name}/`.startsWith(`${start}/`)));
const PEOPLE = { Besuch: "", "nicht bestätigt": "beispiel-i", bestätigt: "beispiel-g", Team: "beispiel-team", gesperrt: "beispiel-j" };
const CASES = [
  ...Object.entries(PEOPLE).map(([name, who]) => [name, who, ""]),
  ["Besuch, kein Server", "", "offline"],
  ["bestätigt, kein Server", "beispiel-g", "offline"],
  ["bestätigt, Pause", "beispiel-g", "paused"],
];

const open = (workerData) =>
  new Promise((resolve) => {
    const worker = new Worker(new URL("eine-seite.js", import.meta.url), { workerData, stderr: true, stdout: true });
    let result = { problems: ["Der Browser startete nicht"], text: "" };
    worker.on("message", (message) => {
      result = message;
    });
    worker.on("error", (error) => result.problems.push(String(error?.stack ?? error)));
    worker.on("exit", () => resolve(result));
  });

// Eine Grafik zeigt allen dasselbe. Drei Fälle genügen: ohne Konto, mit Konto und ohne Server
const SHORT = new Set(["Besuch", "bestätigt", "Besuch, kein Server"]);
const casesFor = (page) => (built.includes(page) ? CASES.filter(([name]) => SHORT.has(name)) : CASES);
const waiting = PAGES.flatMap((page) => casesFor(page).map(([name, who, trouble]) => ({ name, data: { page, who, trouble, stage: 3 } })));
const total = waiting.length;
let failed = 0;
await Promise.all(
  Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const { problems, text } = await open(next.data);
      const title = `/${next.data.page} als «${next.name}»`;
      if (problems.length) {
        failed += 1;
        console.log(`FEHLER  ${title}\n        ${problems.join("\n").split("\n").slice(0, 12).join("\n        ")}`);
      } else if (options.text) console.log(`gut     ${title}\n        ${text}`);
    }
  }),
);
console.log(failed ? `${failed} von ${total} Fällen mit Fehlern` : `${PAGES.length} Seiten in ${total} Fällen geöffnet. Alles gut.`);
process.exit(failed || !total ? 1 : 0);
