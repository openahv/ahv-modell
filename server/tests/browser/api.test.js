// Der Weg vom Browser zum Server, mit einem gespielten Netz. Geprüft wird vor allem, was geschieht, wenn der Server fehlt, schweigt oder Unsinn schickt.

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";
import { Browser } from "happy-dom";
import { ApiError, call, standFor, stream } from "../../../web/static/js/plattform/api.js";
import { can, forgetSignIn, isRemembered, onSessionChange, rememberSignIn, session } from "../../../web/static/js/plattform/sitzung.js";

const browser = new Browser().newPage();
browser.url = "https://openahv.test/rechner";
const { window } = browser.mainFrame;
// Der nachgebaute Browser vergisst ein gelöschtes Cookie erst nach der laufenden Millisekunde. Bis dahin ist es leer.
const kept = () => browser.context.cookieContainer.getCookies().filter((cookie) => cookie.value !== "");
// Skripte, die sich gerade nicht laden lassen, weil das Netz weg ist.
const lost = new Set();
registerHooks({
  resolve(name, context, next) {
    if (lost.has(name)) throw new TypeError(`Failed to fetch dynamically imported module: ${name}`);
    return next(name, context);
  },
});

const requests = [];
let answers = [];
globalThis.fetch = async (url, options) => {
  requests.push({ url, ...options });
  const next = answers.shift();
  if (!next) throw new Error(`Unerwartete Anfrage an ${url}`);
  return next(options);
};
const json = (status, body) => () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });
const failure = (status, code, more = {}) => json(status, { error: { code, field: null, retry_after: null, task: null, ...more } });
const html = () => new Response("<!doctype html><title>Start</title>", { headers: { "Content-Type": "text/html" } });
const silent = ({ signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));

beforeEach(() => {
  globalThis.document = window.document;
  forgetSignIn();
  lost.clear();
  requests.length = 0;
  answers = [];
});
const codeOf = async (promise) => {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, String(error));
    return error.code;
  }
  return "kein Fehler";
};

test("eine Antwort kommt als gelesenes JSON, eine ohne Inhalt als null", async () => {
  answers = [json(200, { items: [] }), () => new Response(null, { status: 204 })];
  assert.deepEqual(await call("GET", "/public/outcomes"), { items: [] });
  assert.equal(await call("DELETE", "/notes/x"), null);
  assert.equal(requests[0].url, "/api/v1/public/outcomes");
  assert.equal(requests[0].headers["X-OpenAHV"], undefined);
  assert.equal(requests[1].headers["X-OpenAHV"], "1");
  assert.ok(requests.every((request) => request.credentials === "same-origin" && request.cache === "no-store"));
});

test("steht die Seite für eine Person, trägt jede Anfrage deren Kennung", async () => {
  answers = [json(200, {}), json(200, {}), json(200, {})];
  standFor("p1");
  await call("GET", "/documents");
  await call("PUT", "/documents/x", {});
  standFor(null);
  await call("GET", "/public/outcomes");
  assert.deepEqual(
    requests.map(({ headers }) => headers["X-Person"]),
    ["p1", "p1", undefined],
  ); // prettier-ignore
});

test("fehlt der Server, schweigt er oder schickt er die Startseite, heisst es «offline»", async () => {
  answers = [
    () => {
      throw new TypeError("Failed to fetch");
    },
    silent,
    html,
    () => new Response("kaputt", { headers: { "Content-Type": "application/json" } }),
    () => new Response("Bad gateway", { status: 502 }),
  ];
  for (let index = 0; index < 5; index += 1)
    assert.equal(await codeOf(call("GET", "/public/outcomes", null, { patience: 30 })), "offline", String(index));
});

test("wer selbst abbricht, bekommt keinen Fehler des Servers", async () => {
  const controller = new AbortController();
  answers = [silent];
  const waiting = call("GET", "/public/outcomes", null, { signal: controller.signal });
  controller.abort();
  await assert.rejects(waiting, { name: "AbortError" });
});

test("ein Fehler trägt Wort, Feld und Wartezeit", async () => {
  answers = [failure(429, "too_many", { retry_after: 90 }), failure(422, "invalid", { field: "email" })];
  await assert.rejects(call("POST", "/account", {}), { name: "ApiError", code: "too_many", retryAfter: 90, status: 429 });
  await assert.rejects(call("POST", "/account", {}), { code: "invalid", field: "email" });
});

test("bei zwei Geräten kommt der Stand mit, der gerade gilt", async () => {
  answers = [json(409, { title: "Handy", revision: 7 })];
  await assert.rejects(call("PUT", "/documents/x", {}), { code: "conflict", current: { title: "Handy", revision: 7 } });
});

test("ohne Anmeldung auf diesem Gerät fragt niemand den Server, und es gibt kein Cookie", async () => {
  assert.equal(await session(), null);
  assert.equal(await session({ renew: true }), null);
  assert.equal(can("save"), false);
  assert.equal(requests.length, 0);
  assert.deepEqual(kept(), []);
});

const signedIn = (member = {}) =>
  json(200, {
    signed_in: true,
    stage: "full",
    needs: [],
    ends_at: null,
    member: { id: "p1", name: "Beispielperson P", role: "member", verified: true, can: ["save", "publish"], notices: [], ...member },
  });

test("angemeldet fragt die Seite genau einmal, und die Rechte kommen vom Server", async () => {
  const seen = [];
  const stop = onSessionChange((member) => seen.push(member?.name ?? null));
  rememberSignIn(true);
  answers = [signedIn()];
  const [one, two] = await Promise.all([session(), session()]);
  assert.equal(one, two);
  assert.equal(requests.length, 1);
  assert.deepEqual([can("save"), can("publish"), can("moderate")], [true, true, false]);
  answers = [failure(401, "not_signed_in")];
  assert.equal(await codeOf(call("GET", "/profile")), "not_signed_in");
  assert.equal(can("save"), false);
  assert.equal(await session(), null);
  assert.equal(requests.length, 2);
  assert.deepEqual(seen, ["Beispielperson P", null]);
  stop();
});

test("gemerkt wird nie ein Name: auf dem eigenen Gerät einen Monat, auf einem fremden, bis der Browser schliesst", async () => {
  for (const [own, value] of [
    [true, "eigen"],
    [false, "fremd"],
  ]) {
    rememberSignIn(own);
    answers = [signedIn()];
    await session();
    const [mark, ...more] = kept();
    const days = mark.expires === null ? null : Math.round((mark.expires.getTime() - Date.now()) / 86_400_000);
    assert.deepEqual([mark.key, days, mark.secure, mark.path], ["__Host-openahv-da", own ? 30 : null, true, "/"]);
    assert.match(mark.value, new RegExp(`^${value}\\.[0-9a-z]{8}$`));
    assert.deepEqual(more, []);
    answers = [signedIn()];
    await session({ renew: true });
    assert.equal(kept()[0].value, mark.value, "bei derselben Anmeldung bleibt es dasselbe");
    if (own) {
      // Kurz vor Ablauf kommt die Person wieder. Danach gilt das Merkzeichen von Neuem dreissig Tage.
      // biome-ignore lint/suspicious/noDocumentCookie: So sieht es aus, wenn der Browser es fast vergessen hat.
      document.cookie = `__Host-openahv-da=${mark.value}; Path=/; Secure; Max-Age=60`;
      answers = [signedIn()];
      await session({ renew: true });
      assert.ok(kept()[0].expires.getTime() - Date.now() > 29 * 86_400_000);
    }
    rememberSignIn(own);
    assert.notEqual(kept()[0].value, mark.value, "jedes Anmelden bekommt eine neue Zufallszahl");
    forgetSignIn();
    assert.deepEqual(kept(), []);
  }
});

test("in der Vorschau bleibt nichts zurück", () => {
  document.body.dataset.plattform = "vorschau";
  try {
    rememberSignIn(true);
    assert.deepEqual(kept(), []);
    assert.equal(isRemembered(), true);
  } finally {
    delete document.body.dataset.plattform;
  }
});

test("steht der Server, bleibt die Marke, und der nächste Versuch fragt nochmals", async () => {
  rememberSignIn(true);
  answers = [html, signedIn()];
  assert.equal(await codeOf(session()), "offline");
  assert.equal((await session()).name, "Beispielperson P");
});

test("eine halbe Anmeldung zählt nicht als angemeldet", async () => {
  rememberSignIn(true);
  answers = [json(200, { signed_in: true, stage: "first_step", needs: ["second_factor"], ends_at: null })];
  assert.equal(await session(), null);
  assert.equal(isRemembered(), true, "der zweite Schritt kommt gleich");
});

test("das Netz bricht ab, während die Seite ein Skript nachlädt: Auch das heisst «offline»", async () => {
  lost.add("./konten/frisch.js").add("./raetsel.js");
  answers = [failure(403, "fresh_factor_needed"), failure(429, "task_needed", { task: "aufgabe" })];
  assert.equal(await codeOf(call("DELETE", "/account")), "offline");
  assert.equal(await codeOf(call("POST", "/tickets", { body: "Text" })), "offline");
});

test("löst der Browser die Rechenaufgabe nicht, sagt es der Satz dazu, und nichts geht nochmals hinaus", async () => {
  answers = [failure(429, "task_needed", { task: "unlesbar" })];
  assert.equal(await codeOf(call("POST", "/tickets", { body: "Text" })), "task_needed");
  assert.equal(requests.length, 1);
});

test("die KI schreibt Stück für Stück, auch wenn das Netz mitten im Zeichen trennt", async () => {
  const bytes = new TextEncoder().encode(
    'data: {"type":"sentence","text":"Für alle","places":[0]}\n\ndata: {"type":"done","provider":"x","model":"y"}\n\n',
  );
  const pieces = [bytes.slice(0, 35), bytes.slice(35, 36), bytes.slice(36)];
  const body = () => new Response(ReadableStream.from(pieces), { headers: { "Content-Type": "text/event-stream; charset=utf-8" } });
  answers = [body, failure(503, "paused", { retry_after: 60 }), html];
  const events = [];
  for await (const event of stream("/chat", {})) events.push(event);
  assert.deepEqual(
    events.map((event) => event.type),
    ["sentence", "done"],
  );
  assert.equal(events[0].text, "Für alle");
  assert.equal(await codeOf(stream("/chat", {}).next()), "paused");
  assert.equal(await codeOf(stream("/chat", {}).next()), "offline");
});

test("bricht die Leitung mitten in der Begründung ab, warum die KI nicht antwortet, heisst es «offline»", async () => {
  answers = [() => new Response('{"error":{"co', { status: 503, headers: { "Content-Type": "application/json" } })];
  assert.equal(await codeOf(stream("/chat", {}).next()), "offline");
});

test("auch ein Browser ohne die neusten Funktionen liest mit, zum Beispiel Safari", async () => {
  const { any } = AbortSignal;
  const iterate = Object.getOwnPropertyDescriptor(ReadableStream.prototype, Symbol.asyncIterator);
  AbortSignal.any = undefined;
  delete ReadableStream.prototype[Symbol.asyncIterator];
  try {
    const text = 'data: {"type":"unknown"}\n\n';
    answers = [() => new Response(text, { headers: { "Content-Type": "text/event-stream" } }), json(200, {})];
    const { signal } = new AbortController();
    assert.deepEqual((await stream("/chat", {}, { signal }).next()).value, { type: "unknown" });
    assert.deepEqual(await call("GET", "/public/outcomes", null, { signal }), {});
  } finally {
    AbortSignal.any = any;
    Object.defineProperty(ReadableStream.prototype, Symbol.asyncIterator, iterate);
  }
});

test("hört die Seite früher auf zu lesen, bricht die Antwort ab", async () => {
  let stopped = false;
  const endless = new ReadableStream({
    pull: (controller) => controller.enqueue(new TextEncoder().encode('data: {"type":"unknown"}\n\n')),
    cancel: () => {
      stopped = true;
    },
  });
  answers = [() => new Response(endless, { headers: { "Content-Type": "text/event-stream" } })];
  for await (const event of stream("/chat", {})) {
    assert.equal(event.type, "unknown");
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(stopped, true);
});

for (const [name, end] of [
  ["bricht die Verbindung mitten in der Antwort ab", () => Promise.reject(new TypeError("terminated"))],
  ["hört die Antwort auf, ohne dass die KI fertig ist", async () => {}],
])
  test(`${name}, heisst es «offline», und was schon da ist, bleibt`, async () => {
    async function* half() {
      yield new TextEncoder().encode('data: {"type":"sentence","text":"Eins","places":[]}\n\n');
      await end();
    }
    answers = [() => new Response(ReadableStream.from(half()), { headers: { "Content-Type": "text/event-stream" } })];
    const seen = [];
    const read = async () => {
      for await (const event of stream("/chat", {})) seen.push(event.text);
    };
    assert.equal(await codeOf(read()), "offline");
    assert.deepEqual(seen, ["Eins"]);
  });
