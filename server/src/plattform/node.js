// Die Umgebung in Node: SQLite in einer Datei, Mails im Speicher, die gebaute Seite aus web/dist. Für den Laptop und als Beweis, dass der Server ohne
// Cloudflare läuft.

import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { pipeline, Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { fakeAi } from "./ki.js";
import { fakeMail } from "./mail.js";
import { openSqlite, sqliteDriver } from "./sqlite.js";

const LOCAL = fileURLToPath(new URL("../../.lokal/", import.meta.url));

/** Zählt im Speicher, was die eingebaute Bremse von Cloudflare zählt: höchstens `limit` je Schlüssel und Minute. */
export function memoryBrake(limit = 300) {
  let minute = 0;
  let counts = new Map();
  return {
    allow: async (key) => {
      const now = Math.floor(Date.now() / 60_000);
      if (now !== minute) {
        minute = now;
        counts = new Map();
      }
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return counts.get(key) <= limit;
    },
  };
}

// Geheime Werte entstehen beim ersten Start und bleiben auf diesem Gerät. Der Ordner .lokal/ steht nie im Repo.
function localSecrets() {
  const path = join(LOCAL, "geheim.json");
  if (!existsSync(path))
    writeFileSync(path, JSON.stringify({ OPENAHV_GEHEIMNIS: crypto.randomUUID() + crypto.randomUUID(), OPENAHV_SICHERUNG: crypto.randomUUID() }), {
      mode: 0o600,
    });
  return JSON.parse(readFileSync(path, "utf8"));
}

/**
 * Verbindet node:http mit einer Funktion, die eine Request nimmt und eine Response gibt, wie bei Cloudflare. Schliesst die Person das Fenster, bricht
 * `request.signal` ab, auch wenn noch nichts geantwortet ist, und ein Strom hört auf. Sonst schriebe die KI ins Leere weiter.
 * @param {string} host nur diese eine Adresse, damit keine fremde Webseite den Server über einen eigenen Namen erreicht
 * @param {(request: Request, address: string) => Promise<Response>} handle
 */
export const listener = (host, handle) => async (incoming, outgoing) => {
  const gone = new AbortController();
  outgoing.once("close", () => outgoing.writableFinished || gone.abort());
  try {
    const response =
      incoming.headers.host === host
        ? await handle(requestOf(incoming, host, gone.signal), incoming.socket.remoteAddress ?? "")
        : new Response("Falsche Adresse", { status: 421 });
    if (gone.signal.aborted) return void response.body?.cancel().catch(() => {});
    const cookies = response.headers.getSetCookie();
    outgoing.writeHead(response.status, { ...Object.fromEntries(response.headers), ...(cookies.length ? { "set-cookie": cookies } : {}) });
    if (response.body) pipeline(Readable.fromWeb(response.body), outgoing, () => {});
    else outgoing.end();
  } catch (error) {
    // Auf dem Laptop soll ein Fehler auffallen. Im Betrieb steht hier nie eine Einzelheit.
    console.error(error);
    if (!outgoing.headersSent) outgoing.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    outgoing.end(String(error?.stack ?? error));
  }
};

function requestOf(incoming, host, signal) {
  const headers = new Headers(Object.entries(incoming.headers).flatMap(([name, value]) => (value === undefined ? [] : [[name, String(value)]])));
  const body = ["GET", "HEAD"].includes(incoming.method) ? {} : { body: Readable.toWeb(incoming), duplex: "half" };
  return new Request(new URL(incoming.url, `http://${host}`), { method: incoming.method, headers, signal, ...body });
}

/** Sucht eine Datei der gebauten Seite, wie Cloudflare es tut: genauer Name, dann mit .html, dann index.html im Ordner. */
export function findFile(root, path) {
  const wanted = normalize(join(root, path));
  if (wanted !== resolve(root) && !wanted.startsWith(resolve(root) + sep)) return null;
  for (const candidate of [wanted, `${wanted}.html`, join(wanted, "index.html")])
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  return null;
}

export const TYPES = {
  ".css": "text/css; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".whl": "application/zip",
  ".zip": "application/zip",
};
export const typeOf = (path) => TYPES[extname(path)] ?? "application/octet-stream";

/** @param {{ site: string, stage: number, platform: "on" | "off", host: string, fresh: boolean, memory: boolean }} options */
export function nodeEnvironment({ site, stage, platform, host, fresh, memory }) {
  mkdirSync(LOCAL, { recursive: true });
  const place = (name) => (memory ? ":memory:" : join(LOCAL, name));
  if (fresh && !memory)
    for (const name of ["openahv.sqlite", "loeschliste.sqlite"])
      for (const end of ["", "-wal", "-shm"]) rmSync(join(LOCAL, name + end), { force: true });
  return {
    driver: sqliteDriver(openSqlite(place("openahv.sqlite"), "main")),
    secondDriver: sqliteDriver(openSqlite(place("loeschliste.sqlite"), "second")),
    mail: fakeMail(),
    ai: fakeAi(),
    files: {
      async text(path) {
        const file = findFile(site, path);
        return file === null ? null : readFileSync(file, "utf8");
      },
    },
    brake: memoryBrake(),
    setup: { platform, stage, hosts: [host], strict: true },
    secrets: { OPENAHV_ABLAGE: "keine", ...localSecrets() }, // einen Speicher zum Üben richtet «npm run befehl -- ueben-einrichten» ein
  };
}
