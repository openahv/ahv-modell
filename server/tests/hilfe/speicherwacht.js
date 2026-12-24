// Beendet diesen Prozess, sobald er zu viel Speicher braucht. Läuft in einem eigenen Faden, denn wer endlos rechnet, lässt keine Uhr im selben mehr zu.
//
//   node --import ./tests/hilfe/speicherwacht.js --test …
//
// Sie hängt nicht am Befehl: hilfe/server.js und hilfe/happy-dom/ holen sie selbst. Damit hat sie jeder Test, der einen Server oder eine Seite braucht.
//
// Anlass: Am 24.12.2026 schrieb ein scheiternder Vergleich mit einem Knoten der Seite den ganzen Seitenbaum aus. Node brauchte 97 GB, und der Laptop
// stürzte ab.

import { Worker } from "node:worker_threads";

export const MOST_MB = Number(process.env.SPEICHER_MB ?? 2000);

const watch = new Worker(
  `const { workerData, parentPort } = require("node:worker_threads");
   const { writeSync } = require("node:fs");
   setInterval(() => {
     const used = Math.round(process.memoryUsage.rss() / 1048576);
     if (used < workerData) return;
     writeSync(2, "Speicherwacht: " + used + " MB sind zu viel, der Prozess endet hier\\n");
     process.kill(process.pid, "SIGKILL");
   }, 100);`,
  { eval: true, workerData: MOST_MB, execArgv: [], stdin: false },
);
watch.unref();
