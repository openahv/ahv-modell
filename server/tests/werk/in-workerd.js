// Der ganze Server in der echten Laufzeit von Cloudflare (workerd), lokal und ohne Konto. Findet, was in Node geht und dort nicht: fehlende Teile
// der Laufzeit, falsche Namen in wrangler.jsonc, Eigenheiten von D1. Dauert rund zwanzig Sekunden.
//
//   npm run test:workerd

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { solveChallenge } from "altcha-lib";
import { deriveKey } from "altcha-lib/algorithms/web/pbkdf2";
import { createTestHarness } from "wrangler";
import { d1Driver } from "../../src/plattform/cloudflare.js";
import { db, useEnvironment } from "../../src/plattform/index.js";
import { SCHEDULE } from "../../src/plattform/aufgaben.js";
import { newKeyPair } from "../../src/kern/sicherung.js";
import { CALLS } from "../../src/rahmen/aufrufe.js";
import { seed } from "../../werkzeuge/beispiele.js";
import { signIn } from "../hilfe/anmeldung.js";
import { exampleOf } from "../hilfe/beispielwerte.js";
import { startMailServer } from "../hilfe/postfach.js";
import { startStorage } from "../hilfe/speicher.js";
import { accountChecks } from "../konten/in-workerd.js";
import { readConfig } from "./einstellungen.js";
import { REFERENCE } from "../../../web/static/js/plattform/beispiele.js";
import "../hilfe/speicherwacht.js";

process.env.WRANGLER_SEND_METRICS = "false";
const server = fileURLToPath(new URL("../../", import.meta.url));
const folder = mkdtempSync(join(tmpdir(), "openahv-workerd-"));
const site = join(folder, "dist");
mkdirSync(join(site, "daten", "plattform"), { recursive: true });
mkdirSync(join(site, "daten", "recht"), { recursive: true });
for (const [name, letter] of [
  ["modell.json", "a"],
  ["modell-grafiken.json", "c"],
])
  writeFileSync(
    join(site, "daten", "plattform", name),
    JSON.stringify({ version: "2.0.0", commit: "a".repeat(40), fingerprint: letter.repeat(64), data_as_of: "2025-12-31" }),
  );
writeFileSync(join(site, "daten", "recht", "referenz.json"), JSON.stringify({ card: REFERENCE.card }));
writeFileSync(join(site, "index.html"), "<!doctype html><title>Start</title>");
writeFileSync(join(site, "404.html"), "<!doctype html><title>Nicht gefunden</title>");
writeFileSync(
  join(site, "vorschlag.html"),
  '<!doctype html><html><head><title>Rahmen</title>\n<meta name="description" content="Rahmen">\n</head></html>',
);

const config = readConfig();
config.main = join(server, config.main);
config.assets.directory = site;
for (const entry of config.d1_databases) entry.migrations_dir = join(server, entry.migrations_dir);
delete config.previews;
delete config.env;
delete config.ai; // Die KI läuft nur bei Cloudflare selbst. Wrangler verlangte dafür ein Konto, und dieser Test kommt ohne aus
delete config.$schema;
const configPath = join(folder, "wrangler.json");
writeFileSync(configPath, JSON.stringify(config));

// Mails gehen an einen Mailserver auf diesem Rechner. So läuft auch der echte Versand mit.
const postbox = await startMailServer();
// Auch die nächtliche Kopie geht an einen Speicher auf diesem Rechner.
const storage = await startStorage();
const reader = await newKeyPair("person-1");
// Der Test meldet Personen an wie der Server selbst. Dafür kennen beide dasselbe Geheimnis.
const { OPENAHV_ABLAGE, ...access } = storage.secrets;
const open = { OPENAHV_ABLAGE, OPENAHV_KOPIE_FUER: reader.open }; // steht in wrangler.jsonc für alle lesbar
const secrets = { OPENAHV_GEHEIMNIS: crypto.randomUUID() + crypto.randomUUID(), OPENAHV_POSTFACH_KENNWORT: postbox.password, ...access };
const HOST = config.vars.OPENAHV_ADRESSEN;
const ORIGIN = `https://${HOST}`;
const harness = createTestHarness({
  root: folder,
  workers: [
    {
      configPath,
      vars: {
        ...config.vars,
        OPENAHV_PLATTFORM: "an",
        OPENAHV_STUFE: "3",
        OPENAHV_MAILSERVER: `localhost:${postbox.port}`,
        OPENAHV_POSTFACH: postbox.account,
        ...open,
      },
      secrets,
    },
  ],
});

const checks = [];
const check = (name, run) => checks.push([name, run]);
const send = (path, { method = "GET", body = null, headers = {}, origin = ORIGIN } = {}) =>
  harness.fetch(`${origin}${path}`, {
    method,
    redirect: "manual",
    headers: { ...(method === "GET" ? {} : { Origin: origin, "X-OpenAHV": "1", "Content-Type": "application/json" }), ...headers },
    body: body === null ? undefined : JSON.stringify(body),
  });

check("gebaute Seiten kommen ohne den Server, Unbekanntes mit Status 404", async () => {
  const start = await send("/");
  assert.equal(start.status, 200);
  assert.match(await start.text(), /Start/);
  const missing = await send("/gibt-es-nicht");
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /Nicht gefunden/);
});
check("jeder Aufruf ohne Konto antwortet, und keiner stürzt ab", async () => {
  for (const call of CALLS.filter((entry) => entry.method === "GET" && !entry.path.includes("{"))) {
    const query = Object.entries(call.query).filter(([, entry]) => entry.required);
    const answer = await send(
      `/api/v1${call.path}${query.length ? `?${query.map(([name, entry]) => `${name}=${exampleOf(entry.form)}`).join("&")}` : ""}`,
    );
    const { error } = await answer.json();
    assert.ok(error === undefined || error.code !== "unavailable" || answer.headers.get("X-Kommt-Noch"), `${call.id}: ${JSON.stringify(error)}`);
  }
});
check("unter einer fremden Adresse gibt es nichts", async () => {
  assert.equal((await send("/api/v1/session", { origin: "https://alt.openahv.workers.dev" })).status, 404);
});
check("ohne eigene Herkunft ändert niemand etwas", async () => {
  const answer = await send("/api/v1/tickets", { method: "POST", body: {}, headers: { Origin: "https://evil.example" } });
  assert.equal((await answer.json()).error.code, "wrong_origin");
});
check("eine Sitzung aus D1 gilt, und das Recht dazu", async () => {
  const cookie = await signIn("beispiel-g");
  const own = await send("/api/v1/profile", { headers: { Cookie: cookie } });
  assert.notEqual(own.status, 401);
  assert.equal((await (await send("/api/v1/admin/inbox", { headers: { Cookie: cookie } })).json()).error.code, "not_allowed");
  assert.equal((await (await send("/api/v1/profile")).json()).error.code, "not_signed_in");
});
const runTasksOf = async (cron) => assert.equal((await harness.getWorker().scheduled({ cron, scheduledTime: new Date() })).outcome, "ok", cron);
for (const [name, run] of accountChecks({ send, origin: ORIGIN, postbox, runCopy: () => runTasksOf(SCHEDULE.copy), reader: reader.secret }))
  check(name, run);
check("zu Grosses bricht ab", async () => {
  const answer = await send("/api/v1/tickets/states", { method: "POST", body: { items: "x".repeat(2_000_000) } });
  assert.equal(answer.status, 413);
});
check("die Rechenaufgabe entsteht und gilt in dieser Laufzeit", async () => {
  const ticket = exampleOf(CALLS.find((call) => call.id === "createTicket").body);
  let task = null;
  for (let i = 0; i < 6 && !task; i += 1)
    task = (await (await send("/api/v1/tickets", { method: "POST", body: { ...ticket, client_key: `beispiel-${i}-xxxxxxxxxxxx` } })).json()).error
      ?.task;
  assert.ok(task, "nach fünf Meldungen kommt eine Aufgabe");
  const challenge = JSON.parse(task);
  const solution = await solveChallenge({ challenge, deriveKey });
  const solved = await send("/api/v1/tickets", { method: "POST", body: { ...ticket, task: JSON.stringify({ challenge, solution }) } });
  assert.notEqual(solved.status, 429);
});
check("jeder Zeitplan läuft durch und steht danach in der Verwaltung", async () => {
  for (const cron of Object.values(SCHEDULE)) await runTasksOf(cron);
  const failed = await db.all("SELECT name, last_error FROM job_run WHERE last_error_at IS NOT NULL");
  assert.deepEqual(failed, []);
  assert.ok((await db.value("SELECT count(*) FROM job_run")) >= 2);
});
check("in den Protokollen steht nichts Persönliches", async () => {
  const text = JSON.stringify(harness.getLogs());
  assert.doesNotMatch(text, /beispiel\.test|Beispielperson|__Host-openahv=/);
});

await harness.listen();
const worker = harness.getWorker();
await worker.applyD1Migrations("DB");
await worker.applyD1Migrations("STOP_LIST");
const env = await worker.getEnv();
useEnvironment({
  driver: d1Driver(env.DB),
  secondDriver: d1Driver(env.STOP_LIST),
  setup: { strict: true, stage: 3, platform: "on", hosts: [HOST] },
  secrets: { ...secrets, ...open },
});
await seed();

let problems = 0;
for (const [name, run] of checks) {
  try {
    await run();
    console.log(`gut     ${name}`);
  } catch (error) {
    problems += 1;
    console.log(`FEHLER  ${name}\n        ${error.message.split("\n").slice(0, 6).join("\n        ")}`);
  }
}
if (problems) harness.debug();
await harness.close();
await postbox.close();
await storage.close();
rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
console.log(problems ? `${problems} Fehler` : `${checks.length} Prüfungen in der Laufzeit von Cloudflare. Alles gut.`);
process.exit(problems ? 1 : 0);
