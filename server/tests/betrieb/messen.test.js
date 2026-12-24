// Der Befehl, der auf dem echten Konto misst. Hier misst er den Server im Speicher und merkt, wenn etwas nicht stimmt.

import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../../betrieb/befehl.js";
import { eventReader, measure } from "../../betrieb/messen.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { db } from "../../src/plattform/index.js";
import { addMember } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

const ORIGIN = "https://openahv.test";

/** Ein Server, den der Befehl über das Netz erreicht. `change` verändert Antworten, wie es Cloudflare oder ein Fehler täte. */
async function start(t, change = (answer) => answer) {
  const server = await newServer({ pause: false });
  setOutside(async (url, { method, headers, body = null }) => {
    const { pathname } = new URL(url);
    if (!pathname.startsWith("/api/")) return change(new Response("<!doctype html>"), { method, pathname, body });
    const { status, text, headers: got } = await server.call(method, pathname.replace("/api/v1", ""), body, { headers, address: "203.0.113.50" });
    return change(new Response(status === 204 ? null : text, { status, headers: got }), { method, pathname, body });
  });
  t.after(() => setOutside());
  const lines = [];
  const say = (text) => lines.push(text);
  return { server, say, text: () => lines.join("\n") };
}
/** Eine Uhr, auf der jede Anfrage genau fünf Millisekunden dauert. */
function steadyClock() {
  let time = 0;
  return () => (time += 5);
}
const left = () =>
  db.value(
    "SELECT (SELECT count(*) FROM auth_user) + (SELECT count(*) FROM auth_session) + (SELECT count(*) FROM security_event) + (SELECT count(*) FROM counter)",
  );

test("messen: alles passt, es geht keine Mail hinaus, und das Konto ist nachher weg", async (t) => {
  const { server, say, text } = await start(t);
  const watch = { times: new Map([["POST /session 401", [98, 120, 101]]]) };
  assert.deepEqual(await measure({ origin: ORIGIN, times: 9, say, watch, most: 5000, wait: 0, now: steadyClock() }), []);
  assert.match(text(), /Je 9 Versuche: mit Konto 5 ms, ohne 5 ms/);
  assert.match(text(), /20 falsche gehen durch, danach ist Schluss \(Antworten: 401, 429\)/);
  assert.match(text(), /POST \/session 401: 101 ms, höchstens 120 ms von 5000 \(3-mal\)/);
  assert.equal(server.mail.box.length, 0);
  assert.equal(await db.value("SELECT count(*) FROM mail_queue"), 0);
  await server.settle();
  assert.equal(await left(), 0, "es bleibt nichts zurück");
});

test("messen merkt ein fremdes Cookie, eine zu lange Rechnung und eine Antwort, die ein Konto verrät", async (t) => {
  const { say } = await start(t, async (answer, { method, pathname, body }) => {
    if (pathname === "/") return new Response("x", { headers: { "Set-Cookie": "__cf_bm=abc; Path=/; Secure" } });
    if (method === "POST" && pathname.endsWith("/session") && body.includes("niemand-")) return new Response("{}", { status: 404 });
    return answer;
  });
  const watch = { times: new Map([["POST /session 401", [4000]]]) };
  const failed = await measure({ origin: ORIGIN, times: 2, say, watch, most: 5000, wait: 0, now: steadyClock() });
  assert.equal(failed.length, 3, failed.join("\n"));
  assert.match(failed[0], /__cf_bm/);
  assert.match(failed[1], /immer dieselbe, es gab: 404 \{\} \/ 401/);
  assert.match(failed[2], /höchstens 4000 ms von 5000/);
});

test("messen merkt, wenn die Zeit ein Konto verrät", async (t) => {
  let time = 0;
  const { say } = await start(t, (answer, { body }) => {
    time += body?.includes('"messen-') ? 80 : 20; // mit Konto dauert es länger
    return answer;
  });
  const failed = await measure({ origin: ORIGIN, times: 2, say, now: () => time });
  assert.deepEqual(failed, ["Je 2 Versuche: mit Konto 80 ms, ohne 20 ms. Der Unterschied muss unter 50 ms liegen"]);
});

test("messen wartet, wenn die Bremse vor dem Server greift, und räumt auch nach einem Abbruch auf", async (t) => {
  let request = 0;
  const { say } = await start(t, (answer) => {
    request += 1;
    if (request === 8) return new Response("Too many", { status: 429, headers: { "Retry-After": "0.01" } });
    if (request === 20) throw new TypeError("fetch failed");
    return answer;
  });
  await assert.rejects(measure({ origin: ORIGIN, times: 50, say }), /fetch failed/);
  assert.equal(await db.value("SELECT count(*) FROM auth_user"), 0);
});

test("der Befehl: nie auf der echten Seite, und ohne laufenden Server sagt er, was fehlt", async (t) => {
  const { server } = await start(t);
  await addMember("person");
  const enter = async (line) => {
    const lines = [];
    const status = await run(line.split(" "), {
      say: (text) => lines.push(text),
      open: async () => ({ environment: server.environment, folder: null, close: async () => {} }),
    });
    return { status, text: lines.join("\n") };
  };
  assert.match((await enter("messen --wo echt")).text, /gehört nicht auf die echte Seite/);
  assert.match((await enter("messen viele")).text, /Zahl von 1 bis 500/);
  setOutside(async () => {
    throw new TypeError("fetch failed");
  });
  const { status, text } = await enter("messen 3");
  assert.equal(status, 1);
  assert.match(text, /Unter http:\/\/openahv\.test antwortet der Server nicht \(keine Verbindung\)\. Zuerst in einem zweiten Fenster: npm run dev/);
  assert.equal(await db.value("SELECT count(*) FROM auth_user"), 1, "die Person von vorher bleibt");
});

test("die Meldungen von Cloudflare: eingerückt oder auf einer Zeile, in Stücken, mit Zwischenrufen", () => {
  const found = [];
  const read = eventReader((event) => found.push(event.cpuTime));
  const event = (cpuTime) => ({
    cpuTime,
    wallTime: 5,
    event: { request: { url: "https://test.openahv.ch/api/v1/session", method: "GET" }, response: { status: 200 } },
    logs: [{ message: ["}"] }],
  });
  const all = `Connected to openahv-test\n${JSON.stringify(event(1), null, 2)}\n${JSON.stringify(event(2))}\n{ kaputt }\n${JSON.stringify(event(3), null, 4)}\n`;
  for (let i = 0; i < all.length; i += 7) read(all.slice(i, i + 7));
  assert.deepEqual(found, [1, 2, 3]);
});
