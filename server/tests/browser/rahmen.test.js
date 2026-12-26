// Der Kopf jeder Seite, wenn die Plattform eingeschaltet ist. Er läuft auch auf allen bisherigen Seiten und darf dort nie etwas aufhalten.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { parse } from "yaml";
import { fakeIndexedDb } from "../hilfe/browserdatenbank.js";
import { bodyWith } from "./rahmen.js";

const window = new Window({ url: "https://openahv.test/rechner" });
for (const name of ["document", "location", "Node", "CSS", "KeyboardEvent", "MouseEvent", "FocusEvent", "MutationObserver"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
globalThis.addEventListener = window.addEventListener.bind(window);
// Ohne Bildschirm hat nichts eine Grösse. Darum sagt der Test, wann sich die Masse ändern: sizes.changed()
let sizes = null;
globalThis.ResizeObserver = class {
  constructor(run) {
    Object.assign(this, { run, seen: new Set() });
    sizes = this;
  }
  observe(node) {
    this.seen.add(node);
  }
  changed() {
    this.run([...this.seen].map((target) => ({ target })));
  }
};
// Ohne «page» lädt der Rahmen keine Notizen. Sonst fragte er in jeder Prüfung noch nach anderem.
Object.assign(document.body.dataset, { root: "/", plattform: "an", stufe: "3" });

const { forgetSignIn, onSessionChange, rememberSignIn, session } = await import("../../../web/static/js/plattform/sitzung.js");
const { openDevice } = await import("../../../web/static/js/plattform/arbeitsplatz/geraet.js");
const byId = (id) => document.getElementById(id);
const pause = (time) => new Promise((resolve) => setTimeout(resolve, time));
// Wartet, bis es stimmt, höchstens fünf Sekunden. Auf einem ausgelasteten Gerät dauert alles länger.
async function until(check) {
  for (let round = 0; round < 500 && !check(); round += 1) await pause(10);
}

let asked = [];
let answer = null;
globalThis.fetch = (address, options = {}) => {
  const path = new URL(address, location.href).pathname;
  asked.push(`${options.method ?? "GET"} ${path}`);
  return answer(path, options);
};
const PERSON = { id: "p1", name: "Beispielperson G", handle: "beispielperson-g", role: "member", verified: true, can: ["save"], notices: [] };
const signedIn = (member) => async () => Response.json({ signed_in: true, stage: "full", needs: [], ends_at: null, member });

beforeEach(() => {
  forgetSignIn();
  asked = [];
  answer = async (path) => assert.fail(`niemand fragt nach ${path}`);
  document.body.innerHTML = bodyWith("<h1>Selbst rechnen</h1>");
});

// Jede Seite führt das Skript einmal aus. Mit einer neuen Nummer läuft es hier nochmals.
let run = 0;
async function openPage() {
  run += 1;
  await import(`../../../web/static/js/plattform/rahmen.js?lauf=${run}`);
  await pause(20);
}

test("ohne Konto: keine einzige Anfrage, «Anmelden» und «Hilfe» stehen da", async () => {
  await openPage();
  assert.deepEqual(asked, []);
  assert.equal(byId("p-sign-in").hidden, false);
  assert.equal(byId("p-account").hidden, true);
  assert.equal(byId("p-help").hidden, false);
});

test("was jemand vor langer Zeit auf diesem Gerät liegen liess, verschwindet auch ohne Anmeldung", async () => {
  globalThis.indexedDB = fakeIndexedDb();
  globalThis.localStorage = window.localStorage;
  localStorage.setItem("openahv.andere", String(Date.now() + 60_000));
  await openPage();
  assert.notEqual(localStorage.getItem("openahv.andere"), null, "noch nicht an der Reihe");
  localStorage.setItem("openahv.andere", String(Date.now() - 1));
  await openPage();
  await until(() => localStorage.getItem("openahv.andere") === null);
  assert.equal(localStorage.getItem("openahv.andere"), null);
  assert.deepEqual(asked, []);
});

test("angemeldet: der Name und nur, was diese Person angeht", async () => {
  rememberSignIn(true);
  answer = signedIn(PERSON);
  await openPage();
  assert.deepEqual(asked, ["GET /api/v1/session"]);
  assert.equal(byId("p-sign-in").hidden, true);
  assert.equal(byId("p-account").hidden, false);
  assert.equal(byId("p-account-name").textContent, "Beispielperson G");
  assert.equal(byId("p-profile").getAttribute("href"), "/person/beispielperson-g");
  const hidden = [...document.querySelectorAll("[data-p-only]")].filter((entry) => entry.hidden).map((entry) => entry.dataset.pOnly);
  assert.deepEqual(hidden, ["team"]);
  assert.ok([...document.querySelectorAll(".p-dot")].every((dot) => dot.hidden));
});

test("etwas Neues: ein Punkt beim Namen und einer beim Eintrag, der dorthin führt", async () => {
  rememberSignIn(true);
  answer = signedIn({ ...PERSON, notices: [{ kind: "ticket_answered", code: "K7M2QX" }] });
  await openPage();
  assert.equal(byId("p-news").hidden, false);
  assert.match(byId("p-news").textContent, /Neues/);
  const marked = [...document.querySelectorAll("#p-account li .p-dot")]
    .filter((dot) => !dot.hidden)
    .map((dot) => dot.closest("a").getAttribute("href"));
  assert.deepEqual(marked, ["/meldung"]);
});

test("führt noch kein Eintrag zu dem, was neu ist, gibt es keinen Punkt, der niemandem etwas sagt", async () => {
  rememberSignIn(true);
  document.querySelector("[data-p-news=ticket_answered]").remove();
  answer = signedIn({ ...PERSON, notices: [{ kind: "ticket_answered", code: "K7M2QX" }] });
  await openPage();
  assert.equal(byId("p-news").hidden, true);
});

test("Team: die Verwaltung steht da, ein öffentliches Profil nicht", async () => {
  rememberSignIn(false);
  answer = signedIn({ ...PERSON, role: "team", verified: false, handle: null });
  await openPage();
  const shown = [...document.querySelectorAll("[data-p-only]")].filter((entry) => !entry.hidden).map((entry) => entry.dataset.pOnly);
  assert.deepEqual(shown, ["team"]);
});

test("der Server schweigt: Nichts wartet auf ihn, und nichts Falsches steht da", async () => {
  rememberSignIn(true);
  answer = () => new Promise(() => {});
  const outcome = await Promise.race([openPage().then(() => "fertig"), pause(500).then(() => "wartet")]);
  assert.equal(outcome, "fertig", "die Seite wartet auf den Server");
  assert.equal(byId("p-sign-in").hidden, true, "vielleicht ist jemand angemeldet, darum noch kein «Anmelden»");
  assert.equal(byId("p-account").hidden, true);
  assert.equal(byId("p-help").hidden, false);
});

for (const [name, reply] of [
  ["fehlt", async () => Promise.reject(new TypeError("Failed to fetch"))],
  [
    "schickt die Startseite mit Status 200",
    async () => new Response("<!doctype html><title>Start</title>", { headers: { "Content-Type": "text/html" } }),
  ],
  ["macht Pause", async () => Response.json({ error: { code: "paused", field: null, retry_after: null, task: null } }, { status: 503 })],
])
  test(`der Server ${name}: «Anmelden» steht da, ohne Fehler`, async () => {
    rememberSignIn(true);
    answer = reply;
    await openPage();
    assert.equal(byId("p-sign-in").hidden, false);
    assert.equal(byId("p-account").hidden, true);
  });

test("die Sitzung ist abgelaufen: Dieses Gerät vergisst sie und fragt nie wieder", async () => {
  rememberSignIn(true);
  answer = async () => Response.json({ signed_in: false, stage: "none", needs: [], ends_at: null, member: null });
  await openPage();
  assert.equal(byId("p-sign-in").hidden, false);
  await openPage();
  assert.equal(asked.length, 1);
});

test("das Menü des Kontos schliesst mit Escape und mit einem Klick daneben", async () => {
  rememberSignIn(true);
  answer = signedIn(PERSON);
  await openPage();
  const account = byId("p-account");
  account.open = true;
  account.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.equal(account.open, false);
  assert.ok(document.activeElement === account.querySelector("summary"), "der Fokus steht am falschen Ort");
  account.open = true;
  account.querySelector("ul").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  assert.equal(account.open, true);
  document.querySelector("main").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  assert.equal(account.open, false);
});

test("wer mit der Tabulatortaste aus dem Menü des Kontos hinausgeht, schliesst es", async () => {
  rememberSignIn(true);
  answer = signedIn(PERSON);
  await openPage();
  const account = byId("p-account");
  account.open = true;
  const [first, second] = account.querySelectorAll("li > *");
  first.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: second }));
  assert.equal(account.open, true);
  second.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: byId("p-help") }));
  assert.equal(account.open, false);
});

test("abmelden: Der Server vergisst die Sitzung, dann dieses Gerät", async () => {
  rememberSignIn(true);
  answer = signedIn(PERSON);
  await openPage();
  answer = async () => new Response(null, { status: 204 });
  byId("p-sign-out").click();
  await pause(20);
  assert.equal(asked.at(-1), "DELETE /api/v1/session");
  assert.equal(document.cookie, "");
  assert.equal(byId("p-account").hidden, true);
});

test("abmelden, während der Server schweigt: Das Menü sagt es, und niemand hält sich für abgemeldet", async () => {
  rememberSignIn(true);
  answer = signedIn(PERSON);
  await openPage();
  const [account, problem] = [byId("p-account"), byId("p-sign-out-problem")];
  account.open = true;
  assert.equal(problem.hidden, true);
  answer = async () => Promise.reject(new TypeError("Failed to fetch"));
  byId("p-sign-out").click();
  await pause(20);
  assert.deepEqual([problem.hidden, account.open, account.hidden], [false, true, false]);
  assert.match(document.cookie, /^__Host-openahv-da=eigen/);
  assert.equal(problem.getAttribute("role"), "alert");
  let finish;
  answer = () => new Promise((resolve) => (finish = resolve));
  byId("p-sign-out").click();
  assert.equal(problem.hidden, true, "der zweite Versuch läuft, der alte Satz ist weg");
  await until(() => finish);
  finish(new Response(null, { status: 204 }));
  await pause(20);
  assert.deepEqual([document.cookie, account.hidden], ["", true]);
});

test("abmelden, obwohl etwas noch nicht im Konto ist: Die Seite fragt zuerst nach", async () => {
  globalThis.indexedDB = fakeIndexedDb();
  const device = await openDevice("p1", { own: true });
  await device.write("document", "a", { text: "Privat" });
  rememberSignIn(true);
  const texts = parse(readFileSync(new URL("../../../web/texts/de/plattform/arbeitsplatz.yaml", import.meta.url), "utf8"));
  const shared = parse(readFileSync(new URL("../../../web/texts/de/plattform/gemeinsam.yaml", import.meta.url), "utf8"));
  const pages = { "/daten/plattform/texte-arbeitsplatz.json": texts, "/daten/plattform/texte-gemeinsam.json": shared };
  answer = async (path, options) => {
    if (pages[path]) return Response.json(pages[path]);
    return options.method === "DELETE" ? new Response(null, { status: 204 }) : signedIn(PERSON)();
  };
  await openPage();
  const button = (name) => [...document.querySelectorAll("dialog button")].find((entry) => entry.textContent === name);
  byId("p-sign-out").click();
  await until(() => button("Abbrechen"));
  assert.match(document.querySelector("dialog[open]").textContent, /nicht in Ihrem Konto/);
  button("Abbrechen").click();
  await pause(20);
  assert.ok(!asked.includes("DELETE /api/v1/session"));
  assert.deepEqual(await device.list("document"), ["a"]);
  byId("p-sign-out").click();
  await until(() => button(texts["abmelden.trotzdem"]));
  button(texts["abmelden.trotzdem"]).click();
  await until(() => asked.includes("DELETE /api/v1/session") && document.cookie === "");
  await pause(20);
  assert.deepEqual(await indexedDB.databases(), [], "danach liegt nichts mehr auf dem Gerät");
  delete globalThis.indexedDB;
});

// Ein zweites Fenster desselben Browsers: dasselbe Cookie, aber ein eigenes Gedächtnis.
let opened = 0;
const otherWindow = () => import(`../../../web/static/js/plattform/sitzung.js?fenster=${++opened}`);
async function watching() {
  rememberSignIn(true);
  answer = signedIn(PERSON);
  await session();
  const seen = [];
  const stop = onSessionChange((member, { elsewhere }) => seen.push([member?.id ?? null, elsewhere]));
  return { seen, stop };
}

test("im einen Fenster abgemeldet: Das andere erfährt es sofort", async () => {
  const other = await otherWindow();
  const { seen, stop } = await watching();
  other.forgetSignIn({ signedOut: true });
  await until(() => seen.length);
  stop();
  assert.deepEqual(seen, [[null, true]]);
});

test("im einen Fenster nur abgelaufen: Im anderen bleibt alles stehen, was jemand gerade schreibt", async () => {
  const other = await otherWindow();
  const { seen, stop } = await watching();
  await other.session(); // auch dort war dieselbe Person da
  other.forgetSignIn();
  await pause(50);
  stop();
  assert.deepEqual(seen, []);
});

test("im einen Fenster meldet sich jemand anderes an: Das andere fragt nach und weiss, wer es ist", async () => {
  const other = await otherWindow();
  const { seen, stop } = await watching();
  answer = signedIn({ ...PERSON, id: "p2" });
  other.rememberSignIn(false);
  await until(() => seen.length);
  stop();
  assert.deepEqual(seen, [["p2", true]]);
});

test("mit «Zurück» aus dem Speicher geholt: Die Seite schaut nochmals nach", async () => {
  const back = () => window.dispatchEvent(Object.assign(new window.Event("pageshow"), { persisted: true }));
  const { seen, stop } = await watching();
  // biome-ignore lint/suspicious/noDocumentCookie: So sieht es aus, wenn sich jemand inzwischen abgemeldet hat.
  document.cookie = "__Host-openahv-da=; Path=/; Secure; Max-Age=0";
  back();
  assert.deepEqual(seen, [[null, true]]);
  asked = [];
  back();
  await pause(20);
  stop();
  assert.deepEqual(asked, [], "ohne Konto fragt niemand den Server");
});

test("eine Formel oder Tabelle, die breiter ist als ihr Platz, ist mit der Tastatur erreichbar, die anderen nicht", async () => {
  document.body.innerHTML = bodyWith(
    '<h1>Methode</h1><p><span class="gleichung"><math></math></span><span class="gleichung"><math></math></span></p><div class="tabellenrahmen"><table></table></div>',
  );
  const [wide, narrow] = document.querySelectorAll(".gleichung math");
  const table = document.querySelector(".tabellenrahmen");
  let width = 900;
  for (const [node, needs] of [
    [wide, 700],
    [narrow, 200],
    [table, 600],
  ]) {
    Object.defineProperty(node, "scrollWidth", { get: () => Math.max(needs, width) });
    Object.defineProperty(node, "clientWidth", { get: () => width });
  }
  await openPage();
  sizes.changed();
  assert.deepEqual(
    [wide, narrow, table].map((node) => node.getAttribute("tabindex")),
    [null, null, null],
  );
  width = 320; // das Fenster wird schmal
  sizes.changed();
  assert.deepEqual(
    [wide, narrow, table].map((node) => node.getAttribute("tabindex")),
    ["0", null, "0"],
  );
  assert.equal(wide.getAttribute("role"), null, "eine Formel bleibt eine Formel");
  width = 900;
  sizes.changed();
  assert.equal(wide.getAttribute("tabindex") ?? table.getAttribute("tabindex"), null);
});

test("was erst später erscheint, ist auch erreichbar, sobald es zu breit ist, und heisst wie seine Tabelle", async () => {
  await openPage();
  const later = document.createElement("section");
  later.innerHTML = '<div class="v-slide"><table><caption>Wer zahlt? <span>Milliarden Franken</span></caption></table></div>';
  const field = later.firstElementChild;
  let needs = 600;
  Object.defineProperty(field, "scrollWidth", { get: () => Math.max(needs, 288) });
  Object.defineProperty(field, "clientWidth", { get: () => 288 });
  const state = () => ["tabindex", "role", "aria-label"].map((name) => field.getAttribute(name));
  document.body.append(later);
  await until(() => sizes.seen.has(field));
  sizes.changed();
  assert.deepEqual(state(), ["0", "region", "Wer zahlt? Milliarden Franken"]);
  needs = 200; // das Handy liegt quer
  field.focus();
  sizes.changed();
  assert.equal(state()[0], "0", "wer gerade darin ist, bleibt darin");
  field.blur();
  sizes.changed();
  assert.deepEqual(state(), [null, null, null]);
  const other = document.createElement("table"); // im selben Feld steht etwas Neues
  field.replaceChildren(other);
  await until(() => sizes.seen.has(other));
  needs = 700;
  sizes.changed();
  assert.deepEqual(state(), ["0", null, null]);
  other.innerHTML = "<thead><tr><th></th><th>Jahr</th><th> Fonds </th></tr></thead>";
  sizes.changed();
  assert.deepEqual(state(), ["0", "region", "Jahr, Fonds"], "ohne Überschrift heisst sie wie ihre Spalten");
});

test("ein Feld, das schon selbst einen Namen hat, bleibt unberührt", async () => {
  await openPage();
  const named = document.createElement("div");
  for (const [name, value] of Object.entries({ class: "tabellenrahmen", tabindex: "0", role: "group", "aria-labelledby": "t1" }))
    named.setAttribute(name, value);
  const plain = document.createElement("div");
  plain.className = "tabellenrahmen";
  document.body.append(named, plain);
  await until(() => sizes.seen.has(plain));
  sizes.changed();
  assert.deepEqual([named.getAttribute("tabindex"), named.getAttribute("role"), sizes.seen.has(named)], ["0", "group", false]);
});
