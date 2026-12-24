// Einstieg in Node: liefert die gebaute Seite und die Schnittstelle unter einer Adresse aus, wie es Cloudflare tut.
//
//   npm run dev                          http://localhost:8140, Stufe 3, mit Beispielen
//   npm run dev -- --port 8129           eigener Port, wenn mehrere Sitzungen arbeiten
//   npm run dev -- --stufe 2             nur, was in Stufe 2 offen ist
//   npm run dev -- --neu                 Datenbank leeren und Beispiele neu einspielen, mit --leer ohne Beispiele
//   npm run vorschau                     dieselbe Seite, aber es antwortet der nachgestellte Server im Browser
//
// http://localhost:8140/lokal zeigt, wer man sein kann, die versandten Mails und die Aufgaben, die sonst von selbst laufen. Diese Seite gibt es nur hier.

import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { pipeline, Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ACCOUNTS } from "../../web/static/js/plattform/beispiele.js";
import { seed } from "../werkzeuge/beispiele.js";
import { answer, runSchedule } from "./app.js";
import { COOKIE, signed } from "./kern/index.js";
import { SCHEDULE } from "./plattform/aufgaben.js";
import { clock, db, random, useEnvironment } from "./plattform/index.js";
import { findFile, nodeEnvironment, TYPES, typeOf } from "./plattform/node.js";
import { PAGE_POLICY } from "./rahmen/kopfzeilen.js";

const { values: options } = parseArgs({
  options: {
    port: { type: "string", default: process.env.PORT ?? "8140" },
    stufe: { type: "string", default: process.env.OPENAHV_STUFE ?? "3" },
    seite: { type: "string", default: fileURLToPath(new URL("../../web/dist", import.meta.url)) },
    neu: { type: "boolean", default: false },
    leer: { type: "boolean", default: false },
    speicher: { type: "boolean", default: false },
  },
});
const port = Number(options.port);
const host = `localhost:${port}`;
const environment = nodeEnvironment({
  site: options.seite,
  stage: Number(options.stufe),
  platform: process.env.OPENAHV_PLATTFORM === "aus" ? "off" : "on",
  host,
  fresh: options.neu,
  memory: options.speicher,
});
useEnvironment(environment);
if (!options.leer && (await db.value("SELECT count(*) FROM member")) === 0) await seed();

const DYNAMIC = /^\/(?:api|vorschlag|person|grafik|folien)(?:\/|$)/;
const HEADERS = {
  "Content-Security-Policy": PAGE_POLICY,
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "no-cache",
};

// ---- Nur auf dem Laptop: jemand sein, Mails lesen, Aufgaben starten -----------------------------------------------------------------------------
const safe = (text) => String(text).replace(/[&<>"]/g, (sign) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[sign]);

const localHtml = (body, headers = {}) =>
  new Response(`<!doctype html><html lang="de-CH"><meta charset="utf-8"><title>Nur auf diesem Laptop</title>${body}`, {
    headers: { ...HEADERS, "Content-Type": TYPES[".html"], ...headers },
  });

// Eine angemeldete Person braucht zwei Dinge: das Cookie vom Server und die Marke im Browser, ohne die sitzung.js den Server gar nicht fragt.
const LOCAL_SCRIPT = `import { forgetSignIn, rememberSignIn } from "/js/plattform/sitzung.js";
if (document.querySelector("[data-angemeldet]")) rememberSignIn(true); else forgetSignIn({ signedOut: true });
location.replace(document.querySelector("a").href);`;

async function becomePerson(id, url) {
  const wanted = new URL(url.searchParams.get("weiter") ?? "/lokal", `http://${host}`);
  const target = wanted.host === host ? wanted : new URL("/lokal", `http://${host}`);
  const cookie = (value) => ({ "Set-Cookie": `${COOKIE}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax` });
  const go = `<p><a href="${safe(target)}">Weiter</a></p><script type="module" src="/lokal.js"></script>`;
  if (id === "") return localHtml(go, cookie("; Max-Age=0"));
  const token = random.token();
  const now = clock.now();
  const factorAt = url.searchParams.has("erster-schritt") ? null : now;
  await db.run(
    "INSERT INTO auth_session (id, expiresAt, token, createdAt, updatedAt, userId, factorAt, ownDevice) VALUES (?, ?, ?, ?, ?, ?, ?, 1)",
    random.id(),
    clock.plus({ days: 7 }),
    token,
    now,
    now,
    id,
    factorAt,
  );
  return localHtml(`<div data-angemeldet></div>${go}`, cookie(await signed(token)));
}

async function localPage(url) {
  const id = url.searchParams.get("person");
  if (id !== null) return becomePerson(id, url);
  let ran = "";
  if (url.searchParams.has("aufgabe")) {
    const failed = await runSchedule(SCHEDULE[url.searchParams.get("aufgabe")]);
    ran = failed.length ? `<p><strong>Gescheitert:</strong> ${safe(failed.join(", "))}</p>` : "<p>Gelaufen.</p>";
  }
  const people = ACCOUNTS.map((entry) => `<li><a href="/lokal?person=${entry.id}">${safe(entry.name)}</a> ${safe(entry.what)}</li>`).join("");
  const mails = environment.mail.box
    .toReversed()
    .map((entry) => `<li><code>${safe(JSON.stringify(entry))}</code></li>`)
    .join("");
  const tasks = Object.keys(SCHEDULE)
    .map((name) => `<li><a href="/lokal?aufgabe=${name}">${name}</a></li>`)
    .join("");
  return localHtml(`<h1>Nur auf diesem Laptop</h1>${ran}
<h2>Angemeldet sein als</h2><ul>${people}<li><a href="/lokal?person=">Abmelden</a></li></ul>
<h2>Mails, die hinausgegangen wären</h2><ul>${mails || "<li>keine</li>"}</ul><h2>Was sonst von selbst läuft</h2><ul>${tasks}</ul>`);
}

// Mit «vorschau» zeigt der Webserver selbst für jede Kennung denselben Rahmen, zum Beispiel für /vorschlag/K7M2QX (_redirects aus web/plattform.py).
const rewrites = () =>
  (findFile(options.seite, "/_redirects") ? readFileSync(findFile(options.seite, "/_redirects"), "utf8") : "")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split(" "))
    .map(([from, to]) => [from.replace("*", ""), to]);

// Die echte Seite trägt keine erfundenen Vorschläge. Was noch «VORLÄUFIG» ist, braucht sie auf dem Laptop trotzdem.
const SAMPLES = "/js/plattform/beispiele.js";

async function staticFile(path) {
  const file = findFile(options.seite, path) ?? (path === SAMPLES ? fileURLToPath(new URL(`../../web/static${SAMPLES}`, import.meta.url)) : null);
  const found = file ?? findFile(options.seite, "/404.html");
  if (found === null) return new Response("Nicht gefunden. Ist die Seite gebaut? uv run python web/build.py", { status: 404 });
  return new Response(await readFile(found), { status: file ? 200 : 404, headers: { ...HEADERS, "Content-Type": typeOf(found) } });
}

async function handle(incoming) {
  // Nur diese eine Adresse, damit keine fremde Webseite den Server über einen eigenen Namen erreicht.
  if (incoming.headers.host !== host) return new Response("Falsche Adresse", { status: 421 });
  const url = new URL(incoming.url, `http://${host}`);
  if (url.pathname === "/lokal") return localPage(url);
  if (url.pathname === "/lokal.js") return new Response(LOCAL_SCRIPT, { headers: { ...HEADERS, "Content-Type": TYPES[".js"] } });
  const same = rewrites().find(([from]) => url.pathname.startsWith(from));
  if (same) return staticFile(same[1]);
  if (!DYNAMIC.test(url.pathname)) return staticFile(decodeURIComponent(url.pathname));
  const hasBody = !["GET", "HEAD"].includes(incoming.method);
  const headers = new Headers(Object.entries(incoming.headers).flatMap(([name, value]) => (value === undefined ? [] : [[name, String(value)]])));
  const request = new Request(url, { method: incoming.method, headers, ...(hasBody ? { body: Readable.toWeb(incoming), duplex: "half" } : {}) });
  return answer(request, { address: incoming.socket.remoteAddress ?? "", later: (promise) => promise.catch((error) => console.error(error)) });
}

createServer(async (incoming, outgoing) => {
  try {
    const response = await handle(incoming);
    const headers = Object.fromEntries(response.headers);
    const cookies = response.headers.getSetCookie();
    outgoing.writeHead(response.status, cookies.length ? { ...headers, "set-cookie": cookies } : headers);
    // pipeline() sagt es der Quelle, wenn die Person das Fenster schliesst. Sonst schriebe die KI ins Leere weiter.
    if (response.body) pipeline(Readable.fromWeb(response.body), outgoing, () => {});
    else outgoing.end();
  } catch (error) {
    // Auf dem Laptop soll ein Fehler auffallen. Im Betrieb steht hier nie eine Einzelheit.
    console.error(error);
    if (!outgoing.headersSent) outgoing.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    outgoing.end(String(error?.stack ?? error));
  }
}).listen(port, "127.0.0.1", () => {
  const start = findFile(options.seite, "/");
  const mode = start === null ? "fehlt" : (/ data-plattform="(\w+)"/.exec(readFileSync(start, "utf8"))?.[1] ?? "aus");
  const hints = {
    an: `Jemand sein, Mails lesen, Aufgaben starten: http://${host}/lokal`,
    vorschau: "Hier antwortet der nachgestellte Server im Browser. Wer man ist, wählt man in der Leiste ganz oben.",
    aus: "Die Seite ist ohne Plattform gebaut. Mit «npm run dev» kommt sie hinein.",
    fehlt: "Es gibt noch keine gebaute Seite. Zuerst im Hauptordner: uv run python web/build.py",
  };
  console.log(`OpenAHV, Stufe ${options.stufe}: http://${host}/\n${hints[mode]}`);
});
