// Der Weg vom Browser zum Server, mit einem gespielten Netz. Geprüft wird vor allem, was geschieht, wenn der Server fehlt, schweigt oder Unsinn schickt.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { ApiError, call, stream } from "../../../web/static/js/plattform/api.js";
import { can, forgetSignIn, onSessionChange, rememberSignIn, session } from "../../../web/static/js/plattform/sitzung.js";

const requests = [];
let answers = [];
globalThis.fetch = async (url, options) => {
  requests.push({ url, ...options });
  const next = answers.shift();
  if (!next) throw new Error(`Unerwartete Anfrage an ${url}`);
  return next(options);
};
const memory = () => {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    values,
  };
};
const json = (status, body) => () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });
const failure = (status, code, more = {}) => json(status, { error: { code, field: null, retry_after: null, task: null, ...more } });
const html = () => new Response("<!doctype html><title>Start</title>", { headers: { "Content-Type": "text/html" } });
const silent = ({ signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));

beforeEach(() => {
  globalThis.localStorage = memory();
  globalThis.sessionStorage = memory();
  forgetSignIn();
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

test("ohne Anmeldung auf diesem Gerät fragt niemand den Server", async () => {
  assert.equal(await session(), null);
  assert.equal(await session({ renew: true }), null);
  assert.equal(can("save"), false);
  assert.equal(requests.length, 0);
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

test("auf einem fremden Gerät merkt sich nur dieses Fenster etwas, und nie einen Namen", async () => {
  rememberSignIn(false);
  assert.equal(localStorage.values.size, 0);
  answers = [signedIn()];
  await session();
  assert.deepEqual([...sessionStorage.values], [["openahv.angemeldet", "1"]]);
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
  assert.equal(localStorage.values.size, 1);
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

test("bricht die Verbindung mitten in der Antwort ab, heisst es «offline»", async () => {
  async function* broken() {
    yield new TextEncoder().encode('data: {"type":"sentence","text":"Eins","places":[]}\n\n');
    throw new TypeError("terminated");
  }
  answers = [() => new Response(ReadableStream.from(broken()), { headers: { "Content-Type": "text/event-stream" } })];
  const seen = [];
  const read = async () => {
    for await (const event of stream("/chat", {})) seen.push(event.text);
  };
  assert.equal(await codeOf(read()), "offline");
  assert.deepEqual(seen, ["Eins"]);
});
