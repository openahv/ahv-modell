// Baut einen Fehler nach dem andern ein und schaut, ob ein Test ihn merkt. Eine Prüfung, die nie scheitert, beweist nichts.
//
//   npm run test:fehler                 alle
//   npm run test:fehler -- cookie       nur die mit «cookie» im Namen, auch mehrere: "cookie|beleg"
//
// Die Dateien selbst bleiben, wie sie sind: laden.js ändert die Stelle erst beim Laden.

import "../hilfe/speicherwacht.js";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MISTAKES } from "./fehler.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const wanted = new RegExp(process.argv[2] ?? "", "i");
function run(tests, number, only = null) {
  const pattern = only === null ? [] : [`--test-name-pattern=${only}`];
  return spawnSync(
    process.execPath,
    [
      "--disable-warning=ExperimentalWarning",
      "--import",
      new URL("./laden.js", import.meta.url).href,
      "--test",
      "--test-reporter=dot",
      "--test-timeout=120000", // Manche Fehler lassen einen Test nie enden. Auch das heisst gemerkt
      "--test-force-exit",
      ...pattern,
      ...tests,
    ],
    { cwd: root, encoding: "utf8", env: { ...process.env, GEGENPROBE: String(number) } },
  );
}

const chosen = MISTAKES.map((mistake, number) => ({ ...mistake, number })).filter(({ name }) => wanted.test(name));
// Steht die Stelle nicht mehr so da, scheitert jeder Test schon beim Laden, und das sähe aus wie «gemerkt»
for (const { name, file, from } of chosen)
  if (readFileSync(new URL(`../../${file}`, import.meta.url), "utf8").split(from).length !== 2)
    throw new Error(`Gegenprobe «${name}»: Die Stelle kommt nicht genau einmal vor`);
const files = [...new Set(chosen.flatMap(({ tests }) => tests))];
const healthy = run(files, -1);
if (healthy.status !== 0) throw new Error(`Schon ohne Fehler scheitert ein Test:\n${healthy.stdout.slice(-2000)}`);

const blind = [];
for (const { name, tests, only, number } of chosen) {
  const { status, stdout, stderr } = run(tests, number, only);
  if (/Gegenprobe «/.test(stdout + stderr)) throw new Error(/Gegenprobe «[^\n]*/.exec(stdout + stderr)[0]);
  console.log(`${status === 0 ? "NIEMAND MERKT ES" : "gemerkt         "}  ${name}`);
  if (status === 0) blind.push(name);
}
console.log(`${chosen.length} Fehler eingebaut, ${chosen.length - blind.length} gemerkt.`);
process.exitCode = blind.length ? 1 : 0;
