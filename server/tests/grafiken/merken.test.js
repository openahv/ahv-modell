// Die Merkliste im Browser: ohne Konto auf diesem Gerät, mit Konto auf dem Server, und nie beides durcheinander.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/grafiken" });
for (const name of ["document", "location", "Node", "CSS", "localStorage"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
Object.assign(document.body.dataset, { root: "/", plattform: "an", stufe: "3" });

const PLACE = "openahv.merkliste";
const TEXTS = new URL("../../../web/texts/de/plattform/", import.meta.url);
const JS = "../../../web/static/js/plattform/";
const MEMBER = { id: "p1", name: "Beispielperson P", handle: null, role: "member", verified: true, can: ["save"], notices: [] };

// Ein gespielter Server mit einer Merkliste. hold() hält Antworten zurück, `down` lässt ihn schweigen, `blocked` sperrt das Konto.
const server = { shelf: [], calls: [], down: false, blocked: false, slow: null };
globalThis.fetch = async (address, { method = "GET", body } = {}) => {
  const path = new URL(address, location.href).pathname;
  const texts = /texte-([a-z-]+)\.json$/.exec(path)?.[1];
  if (texts) return Response.json(parse(readFileSync(new URL(`${texts}.yaml`, TEXTS), "utf8")));
  const request = `${method} ${path.replace("/api/v1", "")}`;
  server.calls.push(request);
  const list = [...server.shelf]; // was der Server bei der Anfrage wusste, auch wenn die Antwort lange braucht
  if (server.slow?.on.test(request)) await server.slow.answer;
  if (server.down) throw new TypeError("Failed to fetch");
  if (path.endsWith("/session")) return Response.json({ signed_in: true, stage: "full", needs: [], ends_at: null, member: MEMBER });
  if (server.blocked) return Response.json({ error: { code: "blocked", field: null, retry_after: null, task: null } }, { status: 403 });
  if (method === "GET") return Response.json({ items: list });
  server.shelf = JSON.parse(body).items;
  return new Response(null, { status: 204 });
};
/** Hält Antworten zurück, bis jemand die zurückgegebene Funktion ruft. on: nur zu diesen Anfragen, zum Beispiel /^GET .shelf/. */
const hold = (on = /./) => {
  let go;
  const answer = new Promise((resolve) => {
    go = resolve;
  });
  server.slow = { on, answer };
  return go;
};

// Jedes Fenster führt alle Skripte für sich aus: eigenes Gedächtnis, eigene Zuhörer, derselbe Speicher und dasselbe Cookie.
registerHooks({
  resolve(name, context, next) {
    const found = next(name, context);
    const number = /\?fenster=\d+$/.exec(context.parentURL ?? "")?.[0];
    return number && found.url.includes("/js/plattform/") ? { ...found, url: found.url + number } : found;
  },
});
const channels = [];
const { BroadcastChannel } = globalThis;
globalThis.BroadcastChannel = class extends BroadcastChannel {
  constructor(name) {
    super(name);
    channels.push(this);
  }
};
let opened = 0;
/** Eine frisch geöffnete Seite. `tell("storage", { key })` meldet ihr, was der Browser melden würde. */
async function open() {
  opened += 1;
  const listeners = [];
  globalThis.addEventListener = (type, listener) => listeners.push([type, listener]);
  const load = (name) => import(`${JS}${name}.js?fenster=${opened}`);
  const [shelf, session, { ready }, { textsOf }] = [
    await load("grafiken/merkliste"),
    await load("sitzung"),
    await load("bausteine"),
    await load("texte"),
  ];
  await ready();
  const tell = (type, event) => listeners.filter(([name]) => name === type).forEach(([, listener]) => void listener(event));
  return { ...shelf, ...session, t: await textsOf("grafiken"), tell };
}
async function openSignedIn() {
  (await open()).rememberSignIn(true); // die Seite zum Anmelden. Danach öffnet sich eine neue
  return open();
}

const settled = async (check) => {
  for (let step = 0; step < 400 && !check(); step += 1) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(check(), String(check));
};
const inBrowser = () => JSON.parse(localStorage.getItem(PLACE) ?? "[]");
const said = () => document.querySelector(".p-toast span")?.textContent;
const add = (ref) => (list) => [...list, ref];

beforeEach(() => {
  // biome-ignore lint/suspicious/noDocumentCookie: Jeder Test beginnt ohne Konto.
  document.cookie = "__Host-openahv-da=; Path=/; Secure; Max-Age=0";
  Object.assign(server, { shelf: [], calls: [], down: false, blocked: false, slow: null });
  localStorage.clear();
  document.body.replaceChildren();
});
afterEach(() => {
  for (const channel of channels.splice(0)) channel.close();
});

test("ohne Konto bleibt die Liste in diesem Browser, und keine Anfrage geht hinaus", async () => {
  const page = await open();
  const button = page.shelfButton("fakt:babyboomer", "Wann gehen die Babyboomer in Rente?", page.t);
  assert.equal(button.getAttribute("aria-label"), "Merken: Wann gehen die Babyboomer in Rente?");
  assert.equal(button.getAttribute("aria-pressed"), "false");
  button.click();
  await settled(() => button.getAttribute("aria-pressed") === "true");
  await settled(() => said() === "Auf Ihrer Merkliste");
  assert.equal(button.getAttribute("aria-label"), "Gemerkt: Wann gehen die Babyboomer in Rente?");
  assert.deepEqual(inBrowser(), ["fakt:babyboomer"]);
  assert.deepEqual((await open()).shelfItems(), ["fakt:babyboomer"], "nach dem Neuladen");
  button.click();
  await settled(() => said() === "Von der Merkliste genommen");
  assert.equal(localStorage.getItem(PLACE), null, "eine leere Liste hinterlässt nichts");
  assert.deepEqual(server.calls, []);
});

test("was kein Verweis ist, kommt nie auf die Liste, auch nicht aus einem kaputten Speicher", async () => {
  const good = ["fakt:babyboomer", "grafik:K7M2QX", "vorschlag:K7M2QX/2"];
  const bad = ["", "fakt:", "fakt:A", "fakt:a b", "grafik:abc", "vorschlag:K7M2QX/0", "https://beispiel.test", "<img>", "fakt:a\n", 7, null, {}];
  const { cleaned } = await open();
  assert.deepEqual(cleaned([...bad, ...good, ...good]), good);
  assert.equal(cleaned(Array.from({ length: 300 }, (_, index) => `fakt:a${index}`)).length, 200);
  for (const text of ["{", "null", '"fakt:a"', JSON.stringify(bad)]) {
    localStorage.setItem(PLACE, text);
    assert.deepEqual((await open()).shelfItems(), [], text);
  }
});

test("die Form ist dieselbe wie in der Schnittstelle", async () => {
  const { components } = parse(readFileSync(new URL("../../schnittstelle.yaml", import.meta.url), "utf8"));
  const source = readFileSync(new URL(`${JS}grafiken/merkliste.js`, import.meta.url), "utf8");
  assert.equal(source.match(/const REF = \/(.+)\/;/)[1].replaceAll("\\/", "/"), components.schemas.ShelfRef.pattern);
});

test("ist der Speicher des Browsers gesperrt, geht Merken in diesem Fenster trotzdem", async () => {
  const usual = globalThis.localStorage;
  const refuse = () => {
    throw new Error("gesperrt");
  };
  globalThis.localStorage = { getItem: refuse, setItem: refuse, removeItem: refuse };
  try {
    const page = await open();
    await page.changeShelf(add("fakt:a"));
    await page.changeShelf(add("fakt:b"));
    assert.deepEqual(page.shelfItems(), ["fakt:a", "fakt:b"]);
  } finally {
    globalThis.localStorage = usual;
  }
});

test("beim Anmelden zieht die Liste ins Konto um, nach dem Abmelden bleibt auf dem Gerät nichts", async () => {
  localStorage.setItem(PLACE, '["fakt:b","fakt:c"]');
  server.shelf = ["fakt:a", "fakt:b"];
  const page = await openSignedIn();
  await page.startShelf();
  assert.deepEqual(page.shelfItems(), ["fakt:a", "fakt:b", "fakt:c"]);
  assert.deepEqual(server.shelf, ["fakt:a", "fakt:b", "fakt:c"]);
  assert.equal(localStorage.getItem(PLACE), null);
  await page.changeShelf(add("fakt:d"));
  assert.equal(localStorage.getItem(PLACE), null, "auch danach steht nichts im Browser");
  page.forgetSignIn({ signedOut: true });
  assert.deepEqual(page.shelfItems(), []);
  await page.changeShelf(add("fakt:e"));
  assert.deepEqual([inBrowser(), server.shelf], [["fakt:e"], ["fakt:a", "fakt:b", "fakt:c", "fakt:d"]]);
});

test("steht im Konto schon alles, wird nichts nochmals gespeichert", async () => {
  server.shelf = ["fakt:a"];
  const page = await openSignedIn();
  await page.startShelf();
  assert.deepEqual(server.calls, ["GET /session", "GET /shelf"]);
});

test("zwei Fenster: Was das andere gemerkt hat, bleibt", async () => {
  const [first, second] = [await openSignedIn(), await open()];
  await Promise.all([first.startShelf(), second.startShelf()]);
  await first.changeShelf(add("fakt:a"));
  await second.changeShelf(add("fakt:b"));
  assert.deepEqual(server.shelf, ["fakt:a", "fakt:b"]);
  assert.deepEqual(second.shelfItems(), ["fakt:a", "fakt:b"]);
  first.tell("pageshow", { persisted: true });
  await settled(() => first.shelfItems().length === 2);
});

test("zwei Fenster ohne Konto: Auch dort bleibt beides, und das andere erfährt davon", async () => {
  const [first, second] = [await open(), await open()];
  await first.changeShelf(add("fakt:a"));
  await second.changeShelf(add("fakt:b"));
  assert.deepEqual(inBrowser(), ["fakt:a", "fakt:b"]);
  assert.deepEqual(first.shelfItems(), ["fakt:a"]);
  first.tell("storage", { key: PLACE });
  await settled(() => first.shelfItems().length === 2);
});

test("viele schnelle Klicks kommen alle an, und nichts springt dazwischen zurück", async () => {
  const page = await openSignedIn();
  await page.startShelf();
  const lengths = [];
  page.onShelfChange((list) => lengths.push(list.length));
  await Promise.all(["a", "b", "c", "d"].map((name) => page.changeShelf(add(`fakt:${name}`))));
  assert.deepEqual(server.shelf, ["fakt:a", "fakt:b", "fakt:c", "fakt:d"]);
  assert.deepEqual(lengths, [1, 2, 3, 4]);
});

test("speichert der Server es nicht, springt der Knopf zurück und sagt, warum", async () => {
  server.shelf = ["fakt:a"];
  const page = await openSignedIn();
  const button = page.shelfButton("fakt:b", "Titel", page.t);
  await page.startShelf();
  server.down = true;
  button.click();
  await settled(() => said());
  assert.match(said(), /Server antwortet/);
  assert.equal(button.getAttribute("aria-pressed"), "false");
  server.down = false;
  button.click();
  await settled(() => server.shelf.length === 2);
  await settled(() => button.getAttribute("aria-pressed") === "true");
});

test("schweigt der Server beim Öffnen, sagt es der Knopf, und die nächste Änderung versucht es nochmals", async () => {
  localStorage.setItem(PLACE, '["fakt:a"]');
  const page = await openSignedIn();
  server.down = true;
  await assert.rejects(page.changeShelf(add("fakt:b")), { code: "offline" });
  assert.deepEqual([page.shelfItems(), inBrowser()], [["fakt:a"], ["fakt:a"]], "nach dem Abmelden bliebe es sonst auf dem Gerät liegen");
  server.down = false;
  await page.changeShelf(add("fakt:b"));
  assert.deepEqual([server.shelf, page.shelfItems(), inBrowser()], [["fakt:a", "fakt:b"], ["fakt:a", "fakt:b"], []]);
});

test("ist das Konto gesperrt, sagt es der Knopf, und nichts landet im Browser", async () => {
  server.blocked = true;
  const page = await openSignedIn();
  await assert.rejects(page.changeShelf(add("fakt:a")), { code: "blocked" });
  assert.deepEqual([page.shelfItems(), inBrowser(), server.shelf], [[], [], []]);
});

test("meldet sich in einem anderen Fenster jemand an, kommt Gemerktes auch hier ins Konto", async () => {
  const page = await open(); // noch ohne Konto
  await page.startShelf();
  (await open()).rememberSignIn(true);
  await page.changeShelf(add("fakt:a"));
  assert.deepEqual([server.shelf, page.shelfItems(), inBrowser()], [["fakt:a"], ["fakt:a"], []]);
});

test("zwei Fenster merken im selben Augenblick, und beides bleibt", async () => {
  const [first, second] = [await openSignedIn(), await open()];
  await Promise.all([first.startShelf(), second.startShelf()]);
  await Promise.all([first.changeShelf(add("fakt:a")), second.changeShelf(add("fakt:b"))]);
  assert.deepEqual(server.shelf.toSorted(), ["fakt:a", "fakt:b"]);
});

test("eine alte Antwort überschreibt nie, was jemand inzwischen gemerkt hat", async () => {
  const page = await openSignedIn();
  await page.startShelf();
  const go = hold(/^GET .shelf/);
  server.calls = [];
  page.tell("pageshow", { persisted: true });
  await settled(() => server.calls.includes("GET /shelf"));
  server.slow = null;
  await page.changeShelf(add("fakt:neu"));
  go();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.deepEqual(page.shelfItems(), ["fakt:neu"]);
});

test("hatte der Speicher einmal keinen Platz, gilt danach wieder, was darin steht", async () => {
  const page = await open();
  const usual = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (key) => usual.getItem(key),
    removeItem: (key) => usual.removeItem(key),
    setItem() {
      throw new Error("voll");
    },
  };
  try {
    await page.changeShelf(add("fakt:a"));
    await page.changeShelf(() => []);
    await page.changeShelf(add("fakt:b"));
    assert.deepEqual(page.shelfItems(), ["fakt:b"]);
  } finally {
    globalThis.localStorage = usual;
  }
});

test("ist die Liste voll, sagt es der Knopf, statt den Eintrag still wegzulassen", async () => {
  const full = Array.from({ length: 200 }, (_, index) => `fakt:a${index}`);
  localStorage.setItem(PLACE, JSON.stringify(full));
  const page = await open();
  const button = page.shelfButton("fakt:neu", "Titel", page.t);
  button.click();
  await settled(() => /voll/.test(said() ?? ""));
  assert.ok(button.getAttribute("aria-pressed") === "false" && inBrowser().length === 200);
});

test("wer klickt, bevor der Server geantwortet hat, verliert den Klick nicht", async () => {
  const page = await openSignedIn();
  const go = hold();
  const change = page.changeShelf(add("fakt:b"));
  assert.deepEqual(inBrowser(), []);
  go();
  await change;
  assert.deepEqual([server.shelf, page.shelfItems(), inBrowser()], [["fakt:b"], ["fakt:b"], []]);
});

// Jeder Fall ist ein eigener Test. Sonst wären die Fenster des vorigen noch offen und zögen die Liste ihrerseits um.
for (const what of ["lädt", "geändert wird"])
  test(`wechselt die Person, während die Liste ${what}, landet nie etwas im falschen Konto`, async () => {
    server.shelf = ["fakt:von-a"];
    localStorage.setItem(PLACE, '["fakt:im-browser"]');
    const page = await openSignedIn();
    if (what !== "lädt") await page.startShelf();
    server.calls = [];
    const go = hold(/^GET .shelf/);
    const running = what === "lädt" ? page.startShelf() : page.changeShelf(add("fakt:neu"));
    await settled(() => server.calls.includes("GET /shelf"));
    page.forgetSignIn({ signedOut: true });
    server.shelf = ["fakt:von-b"]; // im selben Browser ist jetzt jemand anderes angemeldet
    go();
    await running;
    assert.deepEqual([server.shelf, server.calls.includes("PUT /shelf")], [["fakt:von-b"], false]);
  });

for (const request of ["GET /shelf", "PUT /shelf"])
  test(`meldet sich jemand während «${request}» ab, erscheint die Liste des Kontos nicht mehr`, async () => {
    server.shelf = ["fakt:geheim"];
    localStorage.setItem(PLACE, '["fakt:im-browser"]');
    const page = await openSignedIn();
    const go = hold(new RegExp(`^${request}`));
    const loading = page.startShelf();
    await settled(() => server.calls.includes(request));
    page.forgetSignIn({ signedOut: true });
    go();
    await loading;
    assert.deepEqual([page.shelfItems(), inBrowser()], [["fakt:im-browser"], ["fakt:im-browser"]]);
  });
