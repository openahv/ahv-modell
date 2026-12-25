// Ein ganzer Server im Speicher, für Tests. Jede Antwort wird gegen die Schnittstelle geprüft. Passt sie nicht, scheitert der Test von selbst.
//
//   const server = await newServer({ stage: 2 });
//   await addMember("p1", { verified: true });
//   const answer = await server.call("GET", "/profile", null, { cookie: await signIn("p1") });
//   assert.equal(answer.status, 200);
//
// Es gibt je Test nur einen Server. Ein zweiter ersetzt den ersten. Die Uhr steht still, bis der Test advanceClock() aus src/plattform/uhr.js ruft.

import { answer, PARTS } from "../../src/app.js";
import { useEnvironment } from "../../src/plattform/index.js";
import { fakeAi } from "../../src/plattform/ki.js";
import { fakeMail } from "../../src/plattform/mail.js";
import { openSqlite, sqliteDriver } from "../../src/plattform/sqlite.js";
import { setClock } from "../../src/plattform/uhr.js";
import { useParts } from "../../src/rahmen/bausteine.js";
import "./speicherwacht.js";

export const HOST = "openahv.test";
export const ORIGIN = `https://${HOST}`;

const FRAME =
  '<!doctype html><html lang="de-CH"><head><title>Rahmen · OpenAHV</title>\n<meta name="description" content="Rahmen">\n</head><body></body></html>';
const SITE = {
  "404.html": "<!doctype html><title>Nicht gefunden · OpenAHV</title>",
  "vorschlag.html": FRAME,
  "person.html": FRAME,
  "grafik.html": FRAME,
  "folien.html": FRAME,
  "daten/plattform/modell.json": JSON.stringify({ version: "2.0.0", commit: "a".repeat(40), fingerprint: "a".repeat(64), data_as_of: "2025-12-31" }),
  "daten/plattform/modell-grafiken.json": JSON.stringify({
    version: "2.0.0",
    commit: "a".repeat(40),
    fingerprint: "c".repeat(64),
    data_as_of: "2025-12-31",
  }),
};

// SQLite im Speicher antwortet sofort, D1 über das Netz. Ohne diese Pause käme nie eine andere Anfrage dazwischen, und zwei Geräte zur selben Zeit
// sähen in jedem Test richtig aus.
function withPause(driver) {
  const turn = () => new Promise((resolve) => setImmediate(resolve));
  return {
    query: (step) => turn().then(() => driver.query(step)),
    batch: (steps) => turn().then(() => driver.batch(steps)),
  };
}

/**
 * @param {{ stage?: 1 | 2 | 3, platform?: "on" | "off", parts?: object, hosts?: string[], files?: Record<string, string>, brake?: (key: string) => boolean, strict?: boolean, now?: string, pause?: boolean }} [options]
 *   pause: vor jeder Frage an die Datenbank kurz warten, wie über das Netz. parts: eigene Bausteine statt der echten. files: gebaute Dateien, zusätzlich zu den üblichen
 */
export async function newServer({
  stage = 3,
  platform = "on",
  parts = PARTS,
  hosts = [HOST],
  files = {},
  brake = () => true,
  strict = true,
  now = "2027-03-01T10:00:00.000Z",
  pause = true,
} = {}) {
  setClock(now);
  const slow = pause ? withPause : (driver) => driver;
  const site = { ...SITE, ...files };
  const environment = {
    driver: slow(sqliteDriver(openSqlite(":memory:", "main"))),
    secondDriver: slow(sqliteDriver(openSqlite(":memory:", "second"))),
    mail: fakeMail(),
    ai: fakeAi(),
    files: { text: async (path) => site[path] ?? null },
    brake: { allow: async (key) => brake(key) },
    setup: { platform, stage, hosts, strict },
    // Jeder Test erzeugt seine eigenen geheimen Werte. So steht nie einer in einer Datei.
    secrets: { OPENAHV_GEHEIMNIS: crypto.randomUUID() + crypto.randomUUID(), OPENAHV_ABLAGE: "keine" },
  };
  useEnvironment(environment);
  useParts(parts);
  const pending = [];
  const surroundings = { address: "203.0.113.7", later: (promise) => pending.push(promise), parts };

  async function send(method, path, { body = null, cookie = null, headers = {}, origin = ORIGIN, address = surroundings.address } = {}) {
    const request = new Request(new URL(path, origin), {
      method,
      headers: {
        ...(method === "GET" || method === "HEAD" ? {} : { "X-OpenAHV": "1", Origin: origin }),
        ...(body === null ? {} : { "Content-Type": "application/json" }),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      body: body === null ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    return answer(request, { ...surroundings, address });
  }

  return {
    environment,
    mail: environment.mail,
    ai: environment.ai,
    secrets: environment.secrets,
    /** Ein Aufruf der Schnittstelle. Gibt `{ status, body, headers }`, body ist gelesenes JSON oder null. */
    async call(method, path, body = null, options = {}) {
      const response = await send(method, `/api/v1${path}`, { body, ...options });
      const text = await response.text();
      const type = response.headers.get("Content-Type") ?? "";
      return {
        status: response.status,
        headers: response.headers,
        text,
        body: text && type.startsWith("application/json") ? JSON.parse(text) : null,
      };
    },
    /** Eine Seite oder irgendeine andere Adresse. */
    async page(path, options = {}) {
      const response = await send(options.method ?? "GET", path, options);
      return { status: response.status, headers: response.headers, text: await response.text() };
    },
    /** Wartet, bis fertig ist, was nach der Antwort weiterlief. */
    async settle() {
      while (pending.length) await pending.shift();
    },
  };
}
