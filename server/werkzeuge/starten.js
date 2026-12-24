// Bringt die Plattform in die gebaute Seite und startet den Server auf dem Laptop. So passt immer zusammen, was man sieht und wer antwortet.
//
//   npm run dev -- --port 8129 --stufe 2      die Seite fragt den echten Server
//   npm run vorschau -- --port 8129           der nachgestellte Server im Browser antwortet
//
// Alle Angaben nach «--» gehen an src/node.js. Die ganze Webseite baut vorher einmal «uv run python web/build.py».

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import "../tests/hilfe/speicherwacht.js";

const [mode] = process.argv.splice(2, 1);
const place = process.argv.indexOf("--stufe");
const stage = place > 0 ? process.argv[place + 1] : (process.env.OPENAHV_STUFE ?? "3");
const built = spawnSync("uv", ["run", "python", "web/plattform.py"], {
  cwd: fileURLToPath(new URL("../../", import.meta.url)),
  env: { ...process.env, OPENAHV_PLATTFORM: mode, OPENAHV_STUFE: stage },
  stdio: "inherit",
});
if (built.error) console.error(`uv fehlt oder startet nicht: ${built.error.message}`);
if (built.status !== 0) process.exit(1);
// In der Vorschau fragt niemand diesen Server. Seine Datenbank auf der Platte, vielleicht mit alten Tabellen, soll sie nicht aufhalten
if (mode === "vorschau") process.argv.push("--speicher");
await import("../src/node.js");
