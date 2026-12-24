// Befehle für den Betrieb. Ausführen kann sie nur, wer Zugang zum Server hat.
//
//   npm run befehl                                          zeigt alle Befehle
//   npm run befehl -- stand                                 auf diesem Laptop
//   npm run befehl -- team-einladen person@beispiel.ch --wo echt
//
// Ohne «--wo» gilt alles nur für diesen Laptop. Was wann hilft, steht in README.md in diesem Ordner.

import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { useEnvironment } from "../src/plattform/index.js";
import { commands as storage } from "./ablage.js";
import { Refused } from "./abbruch.js";
import { commands as accounts } from "./konten.js";
import { commands as measuring } from "./messen.js";
import { commands as backup } from "./sicherung.js";
import { connect, settingsOf } from "./verbinden.js";

export const COMMANDS = { ...accounts, ...backup, ...storage, ...measuring };
const PLACES = ["lokal", "test", "echt"];
const LABELS = {
  OPENAHV_ABLAGE: "Adresse des Speichers",
  OPENAHV_ABLAGE_KENNUNG: "Kennung für den Speicher",
  OPENAHV_ABLAGE_SCHLUESSEL: "Schlüssel für den Speicher",
  OPENAHV_GEHEIMNIS: "Geheimnis des Servers",
};

let lines = null;
/** Fragt im Fenster. Geheimes erscheint beim Einfügen nicht. Kommt die Eingabe nicht von einer Tastatur, gilt je Frage eine Zeile. */
function question(text, { hidden = false } = {}) {
  if (!process.stdin.isTTY) {
    try {
      lines ??= readFileSync(0, "utf8").split(/\r?\n/);
    } catch {
      lines = []; // keine Eingabe
    }
    process.stdout.write(`${text}\n`);
    return Promise.resolve(lines.shift() ?? "");
  }
  return new Promise((resolve) => {
    const line = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    line.question(text, (answer) => {
      line.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
    if (hidden) line._writeToOutput = () => {};
  });
}

const help = () => {
  const width = Math.max(...Object.entries(COMMANDS).map(([name, { args = "" }]) => `${name} ${args}`.length));
  const lines = Object.entries(COMMANDS).map(([name, { args = "", what }]) => `  ${`${name} ${args}`.padEnd(width)}  ${what}`);
  return `Befehle, mit «npm run befehl -- <befehl>». Mit «--wo test» oder «--wo echt» gelten sie nicht für diesen Laptop.\n\n${lines.join("\n")}`;
};

/**
 * Führt einen Befehl aus.
 * @param {string[]} given wie eingetippt @param {{ say?: Function, ask?: Function, askSecret?: Function, open?: Function, values?: object }} [tools] Ersatz für Tests
 * @returns {Promise<number>} 0, wenn alles gut ging
 */
export async function run(
  given,
  { say = console.log, ask = question, askSecret = (text) => question(text, { hidden: true }), open = connect, values = process.env } = {},
) {
  const { values: options, positionals } = parseArgs({ args: given, allowPositionals: true, options: { wo: { type: "string", default: "lokal" } } });
  const [name, ...args] = positionals;
  const command = Object.hasOwn(COMMANDS, name ?? "") ? COMMANDS[name] : null;
  if (!command || !PLACES.includes(options.wo)) {
    say(command ? `«--wo» ist ${PLACES.join(", ")}.` : help());
    return name === undefined ? 0 : 1;
  }
  const where = options.wo;
  let connection = null;
  try {
    connection = command.offline
      ? { environment: { secrets: { ...(where === "lokal" ? {} : settingsOf(where).vars) } }, close: async () => {} }
      : await open(where);
    const { environment } = connection;
    environment.secrets = { ...environment.secrets };
    for (const key of command.needs ?? []) {
      if (where === "lokal" && environment.secrets.OPENAHV_ABLAGE?.startsWith("file:")) break; // geübt wird mit einem Ordner
      environment.secrets[key] ||= values[key] || (await askSecret(`${LABELS[key]}: `)).trim();
    }
    useEnvironment(environment);
    await command.run({ args, say, ask, askSecret, where, environment, folder: connection.folder });
    return 0;
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    say(error.message);
    return 1;
  } finally {
    await connection?.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await run(process.argv.slice(2));
