// Verrät der Server, ob es zu einer Adresse ein Konto gibt? Nicht im Text, nicht in den Kopfzeilen und nicht in der Zeit. Misst je 100 Versuche, abwechselnd
// mit einer bekannten und einer unbekannten Adresse, und vergleicht die Mediane. Ziel: unter 50 Millisekunden Unterschied.
//
//   node tests/messen/verrat.js                 Datenbank im Speicher, antwortet sofort
//   node tests/messen/verrat.js --netz          jede Frage an die Datenbank dauert so lange wie über ein Netz. Zeigt, wenn ein Weg mehr Fragen stellt
//   node tests/messen/verrat.js --versuche 20   schneller, ungenauer

import { parseArgs } from "node:util";
import { WORDING } from "../../src/konten/einwilligung.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { newAccount } from "../hilfe/konto.js";
import { newServer } from "../hilfe/server.js";

const { values } = parseArgs({ options: { netz: { type: "boolean", default: false }, versuche: { type: "string", default: "100" } } });
const TIMES = Number(values.versuche);
const MOST = 50; // Millisekunden

const server = await newServer({ stage: 3, pause: false });
setOutside(async () => new Response(""));
await newAccount(server, "app@beispiel.test", { passkey: false, app: true });
await newAccount(server, "passkey@beispiel.test");
if (values.netz) {
  const wait = () => new Promise((resolve) => setTimeout(resolve, 5)); // unter Windows werden daraus rund 15
  for (const name of ["driver", "secondDriver"]) {
    const { query, batch } = server.environment[name];
    server.environment[name] = {
      query: (step) => wait().then(() => query(step)),
      batch: (steps) => wait().then(() => batch(steps)),
    };
  }
}

const consent = { text_version: WORDING.account };
const wrong = { password: "ein falsches Passwort", own_device: false };
/** Name, Aufruf, Adresse mit Konto. */
const WAYS = [
  ["anmelden, Konto mit Passwort", (email) => ["/session", { email, ...wrong }], "app@beispiel.test"],
  ["anmelden, Konto nur mit Passkey", (email) => ["/session", { email, ...wrong }], "passkey@beispiel.test"],
  ["Passwort vergessen", (email) => ["/password/forgot", { email }], "app@beispiel.test"],
  ["Passwort vergessen, nur Passkey", (email) => ["/password/forgot", { email }], "passkey@beispiel.test"],
  ["Gerät verloren", (email) => ["/session/code", { email, purpose: "recovery" }], "app@beispiel.test"],
  ["Code nach zu vielen Versuchen", (email) => ["/session/code", { email, purpose: "unlock" }], "app@beispiel.test"],
  ["Konto eröffnen", (email) => ["/account", { email, consent }], "app@beispiel.test"],
];
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
/** Was eine Antwort zeigt, ohne das Zufällige. */
const face = ({ status, body, headers }) =>
  JSON.stringify([status, body, [...headers].filter(([name]) => name !== "date").sort()]).replace(/"registration":"[^"]+"/, '"registration":"…"');

let bad = 0;
console.log(`Je ${TIMES} Versuche${values.netz ? ", Datenbank wie über ein Netz" : ""}. Millisekunden, Median.`);
console.log(`${"".padEnd(36)}${"bekannt".padStart(9)}${"unbekannt".padStart(11)}${"Unterschied".padStart(13)}`);
for (const [name, make, known] of WAYS) {
  const took = { known: [], unknown: [] };
  const faces = { known: new Set(), unknown: new Set() };
  for (let round = 0; round < TIMES; round += 1)
    // Wer zuerst kommt, wechselt. Sonst hätte immer derselbe Weg den warmen Speicher
    for (const kind of round % 2 ? ["known", "unknown"] : ["unknown", "known"]) {
      advanceClock({ minutes: 61 }); // keine Grenze greift
      const [path, body] = make(kind === "known" ? known : `niemand-${round}@beispiel.test`);
      const started = performance.now();
      const answer = await server.call("POST", path, body, { address: `203.0.113.${round % 250}` });
      took[kind].push(performance.now() - started);
      faces[kind].add(face(answer));
      await server.settle();
    }
  const [a, b] = [median(took.known), median(took.unknown)];
  const same = faces.known.size === 1 && faces.unknown.size === 1 && [...faces.known][0] === [...faces.unknown][0];
  const good = Math.abs(a - b) < MOST && same;
  if (!good) bad += 1;
  console.log(
    `${name.padEnd(36)}${a.toFixed(1).padStart(9)}${b.toFixed(1).padStart(11)}${(a - b).toFixed(1).padStart(13)}  ${same ? "" : "ANTWORT VERSCHIEDEN "}${good ? "gut" : "VERRÄT ETWAS"}`,
  );
  if (!same) console.log([...faces.known, ...faces.unknown].join("\n"));
}
process.exit(bad ? 1 : 0);
