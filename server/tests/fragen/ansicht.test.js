// Fragen stellen und Antworten lesen in einem nachgebauten Browser, mit einer Wissensbasis aus vier Stellen. Ob die Suche die richtigen Stellen findet, prüft
// tests/test_plattform_fragen_suche.py, ob ihre Texte stimmen, tests/test_plattform_fragen_wissen.py.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/methode/einfach.html" });
for (const name of ["document", "location", "Node", "CSS", "HTMLElement", "KeyboardEvent", "Event"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
Object.assign(document.body.dataset, { root: "../", page: "methode", plattform: "an", stufe: "2" });

const texts = (name) => parse(readFileSync(new URL(`../../../web/texts/de/plattform/${name}.yaml`, import.meta.url), "utf8"));
const place = (id, kind, title, more = {}) => ({ id, kind, title, link: `fragen.html#${id}`, page: "Fragen", text: `Zeile zu ${title}`, ...more });
const answer = (id, title, more = {}) => ({
  id,
  title,
  parts: ["Im Jahr ", ["2045", "m|fund_used_up_first|base"], "."],
  read: [{ id: "d-2.1", title: "D-2.1 Fonds", page: "Entscheide", link: "entscheide/d-2.html#d-2-1" }],
  ...more,
});
const FILES = {
  "daten/plattform/texte-gemeinsam.json": texts("gemeinsam"),
  "daten/plattform/texte-fragen.json": texts("fragen"),
  "daten/stand.json": { commit_short: "abc1234" },
  "daten/wissen/index-abc1234.json": {
    commit: "abc1234",
    rules: { stop: ["wann", "ist", "der"], endings: [[], []], kept: [], stem: 4, compound: 10, part: 0.5, unknown: 100 },
    words: {},
    samples: { default: ["antwort.leer"], methode: ["antwort.rente"] },
    cases: {},
    places: [
      place("antwort.leer", "answer", "Wann ist der Fonds leer?"),
      place("antwort.rente", "answer", "Wie hoch ist die Rente?"),
      place("grenzen.alt", "page", "Alte Zahl", { earlier: true }),
      place("d-2.1", "decision", "D-2.1 Fonds"),
    ],
    terms: { fonds: [0, 100, 3, 40], leer: [0, 100], rente: [1, 100], alt: [2, 100] },
    asking: { wann: [0, 5] },
  },
  "daten/wissen/abc1234/antwort.leer.json": answer("antwort.leer", "Wann ist der Fonds leer?", { calculator: "rechner.html#x=1" }),
  "daten/wissen/abc1234/antwort.rente.json": answer("antwort.rente", "Wie hoch ist die Rente?"),
};

let asked = [];
let broken = null; // Muster der Dateien, die gerade nicht laden
const waits = {}; // Datei -> Millisekunden
globalThis.fetch = async (address) => {
  const path = address.replace("../", "");
  asked.push(path);
  if (waits[path]) await new Promise((resolve) => setTimeout(resolve, waits[path]));
  if (broken?.test(path)) throw new TypeError("offline");
  return path in FILES ? Response.json(FILES[path]) : new Response("", { status: 404 });
};

const { showQuestions } = await import("../../../web/static/js/plattform/fragen/ansicht.js");
const { showHits } = await import("../../../web/static/js/plattform/fragen/suche.js");
const { el } = await import("../../../web/static/js/plattform/bausteine.js");

await new Promise((resolve) => setTimeout(resolve, 20));
const askedByLoading = [...asked];

beforeEach(() => {
  document.body.replaceChildren();
  asked = [];
});
const open = async (options) => {
  const host = el("div", {});
  document.body.append(host);
  return { host, view: await showQuestions(host, options) };
};
// Ein Knoten im Vergleich liesse den Bericht über einen Fehler minutenlang wachsen, darum zählt der Test nur.
const missing = (host, selector) => assert.equal(host.querySelectorAll(selector).length, 0, `«${selector}» steht da`);
const until = async (holds) => {
  for (let i = 0; i < 200 && !holds(); i += 1) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(holds(), "ist nicht eingetreten");
};

test("ohne Netz sagt die Ansicht es, und danach geht es ohne Neuladen weiter", async () => {
  assert.deepEqual(askedByLoading, [], "die Skripte allein laden nichts");
  broken = /./;
  await assert.rejects(open(), TypeError, "auch die Sätze fehlen, das zeigt die Hilfe");
  broken = /stand/;
  const { host, view } = await open();
  assert.match(host.querySelector("[role=alert]").textContent, /Verbindung/);
  broken = null;
  await view.ask("Fonds leer");
  missing(host, "[role=alert]");
  assert.equal(host.querySelector(".q-answer h3").textContent, "Wann ist der Fonds leer?");
});

test("Sätze und Index laden nur einmal", async () => {
  const { host } = await open();
  await open();
  assert.deepEqual(asked, []);
  assert.deepEqual(
    [...host.querySelectorAll(".q-samples button")].map((button) => button.textContent),
    ["Wann ist der Fonds leer?"],
  );
});

test("die beste Antwort steht offen da, mit Herkunft, Rechner und Stellen zum Nachlesen", async () => {
  const { host, view } = await open();
  await view.ask("Fonds leer");
  const card = host.querySelector(".q-answer");
  assert.equal(card.querySelector("h3").textContent, "Wann ist der Fonds leer?");
  assert.match(card.textContent, /Im Jahr 2045\./);
  assert.equal(card.querySelector("button.zahl").dataset.woher, "m|fund_used_up_first|base");
  const links = [...card.querySelectorAll("a")].map((link) => link.getAttribute("href"));
  assert.deepEqual(links, ["../rechner.html#x=1", "../entscheide/d-2.html#d-2-1"]);
  assert.match(card.querySelector("li").textContent, /Entscheide/);
  assert.equal(host.querySelector("[role=status]").textContent, "2 Treffer");
  assert.equal(host.querySelector(".suche-treffer a").getAttribute("href"), "../fragen.html#d-2.1");
});

test("ein Klick auf eine andere Antwort öffnet sie und nimmt den Fokus mit", async () => {
  const { host, view } = await open({ page: "methode" });
  await view.ask("Fonds Rente");
  const other = host.querySelector(".suche-treffer button");
  const title = other.querySelector(".suche-titel").textContent;
  other.click();
  await until(() => host.querySelector(".q-answer h3")?.textContent === title);
  assert.ok(document.activeElement === host.querySelector(".q-answer h3"));
});

test("eine langsame alte Suche überschreibt nie eine neue", async () => {
  const { host, view } = await open();
  waits["daten/wissen/abc1234/antwort.leer.json"] = 60;
  const old = view.ask("Fonds leer");
  await view.ask("Rente");
  await old;
  delete waits["daten/wissen/abc1234/antwort.leer.json"];
  assert.equal(host.querySelector(".q-answer h3").textContent, "Wie hoch ist die Rente?");
});

test("fehlt nur die eine Antwort, stehen die Treffer trotzdem da", async () => {
  const { host, view } = await open();
  broken = /antwort/;
  await view.ask("Fonds leer");
  missing(host, ".q-answer");
  assert.equal(host.querySelectorAll(".suche-treffer li").length, 2);
  host.querySelector(".suche-treffer button").click();
  await until(() => host.querySelector("[role=alert]"));
  broken = null;
});

test("passt nichts genau, sagt es die Ansicht und bietet das Team an", async () => {
  const { host, view } = await open();
  await view.ask("Pizza");
  assert.match(host.querySelector("[role=status]").textContent, /nichts gefunden/);
  missing(host, ".suche-treffer");
  assert.match(host.querySelector(".q-found button").textContent, /Team/);
  await view.ask("Pizza Kuchen Torte Rente");
  assert.match(host.querySelector("[role=status]").textContent, /Vielleicht/);
  missing(host, ".q-answer"); // eine entfernte Antwort steht nie offen da
  assert.equal(host.querySelectorAll(".suche-treffer li").length, 1);
  await view.ask("  ");
  assert.equal(host.querySelector(".q-found").textContent, "");
});

test("was nicht mehr gilt, trägt einen Vermerk", async () => {
  const { host, view } = await open();
  await view.ask("alt");
  assert.match(host.querySelector(".q-earlier").textContent, /Früherer Stand/);
});

test("eine Frage wird nie zu HTML", async () => {
  const { host, view } = await open();
  const attack = '<img src=x onerror="alert(1)"> Fonds';
  await view.ask(attack);
  missing(host, "img");
  const [hits, status] = [el("div", {}), el("p", {})];
  document.body.dataset.stufe = "3";
  await showHits(hits, status, attack);
  missing(hits, "img");
  assert.match(hits.lastElementChild.textContent, /«<img src=x/);
  assert.equal(new URLSearchParams(hits.querySelector(".q-more a").getAttribute("href").split("#")[1]).get("suche"), attack);
  document.body.dataset.stufe = "2";
});

test("die Suche im Kopf führt eine Antwort auf die Seite «Fragen» und nennt Vorschläge erst ab Stufe 3", async () => {
  const [hits, status] = [el("div", {}), el("p", {})];
  await showHits(hits, status, "Fonds leer");
  assert.equal(status.textContent, "2 Treffer");
  const [first, second] = [...hits.querySelectorAll("a")].map((link) => link.getAttribute("href"));
  assert.equal(first, "../fragen.html#frage=Wann+ist+der+Fonds+leer%3F");
  assert.equal(second, "../fragen.html#d-2.1");
  missing(hits, ".q-more");
  await showHits(hits, status, "");
  assert.equal(hits.childElementCount, 0);
  assert.match(status.textContent, /in eigenen Worten/);
});
