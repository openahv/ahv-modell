// Fragen stellen und Antworten lesen in einem nachgebauten Browser, mit einer Wissensbasis aus vier Stellen. Ob die Suche die richtigen Stellen findet, prüft
// tests/test_plattform_fragen_suche.py, ob ihre Texte stimmen, tests/test_plattform_fragen_wissen.py.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/methode/einfach.html" });
for (const name of ["document", "location", "history", "Node", "CSS", "HTMLElement", "KeyboardEvent", "Event", "addEventListener"])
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
const line = (from, first, ...labels) => ({ from, first, labels });
const LAW = "https://www.fedlex.admin.ch/eli/cc/63/837_843_843/de#art_34";
const FILES = {
  "daten/plattform/texte-gemeinsam.json": texts("gemeinsam"),
  "daten/plattform/texte-fragen.json": texts("fragen"),
  "daten/stand.json": { commit_short: "abc1234" },
  "daten/wissen/index-abc1234.json": {
    commit: "abc1234",
    rules: { years: [2015, 2130], stop: ["wann", "ist", "der"], endings: [[], []], kept: [], stem: 4, compound: 10, part: 0.5, unknown: 100 },
    words: {},
    samples: { default: ["antwort.leer"], methode: ["antwort.rente"] },
    cases: {},
    places: [
      place("antwort.leer", "answer", "Wann ist der Fonds leer?"),
      place("antwort.rente", "answer", "Wie hoch ist die Rente?"),
      place("grenzen.alt", "page", "Alte Zahl", { earlier: true }),
      place("d-2.1", "decision", "D-2.1 Fonds"),
      place("zahl.ausgaben", "number", "Ausgaben der AHV"),
      place("gesetz.ahvg-34", "law", "Art. 34 AHVG", { link: LAW }),
      place("antwort.verloren", "answer", "Eine Antwort, deren Datei fehlt"),
      place("antwort.termin", "answer", "Wann stimmt die Schweiz ab?", { until: "2027-02-27" }),
      place("antwort.langsam", "answer", "Eine Antwort, die lange braucht"),
    ],
    terms: {
      fonds: [0, 100, 3, 40],
      leer: [0, 100],
      rente: [1, 100],
      alt: [2, 100],
      ausgaben: [3, 10, 1, 100],
      artikel: [5, 100],
      verloren: [0, 40, 6, 100],
      schweiz: [0, 40, 7, 100],
      langsam: [8, 100],
    },
    asking: { wann: [0, 5] },
  },
  "daten/wissen/abc1234/antwort.leer.json": answer("antwort.leer", "Wann ist der Fonds leer?", { calculator: "rechner.html#x=1" }),
  "daten/wissen/abc1234/antwort.rente.json": answer("antwort.rente", "Wie hoch ist die Rente?", {
    read: [{ id: "gesetz.ahvg-34", title: "Art. 34 AHVG", page: "Gesetz", link: LAW }],
    chart: { title: "Wie hoch sind Mindestrente und Höchstrente?", link: "grafiken/rente.html", picture: "grafiken/rente.svg" },
  }),
  "daten/wissen/abc1234/antwort.termin.json": answer("antwort.termin", "Wann stimmt die Schweiz ab?"),
  "daten/wissen/abc1234/antwort.langsam.json": answer("antwort.langsam", "Eine Antwort, die lange braucht"),
  "daten/wissen/abc1234/zahl.ausgaben.json": {
    id: "zahl.ausgaben",
    kind: "number",
    title: "Ausgaben der AHV",
    link: "index.html#bild=fluesse",
    pieces: [{ text: "Alles, was die AHV ausgibt." }],
    years: [2025, 2027],
    series: [
      {
        title: "Zu Preisen von 2025",
        basis: "zu Preisen von 2025",
        lines: [line("q|real|base", 2025, "50", "51", "52"), line("q|real|low", 2025, "50", "49", "48"), line("q|real|high", 2025, "50", "55", "60")],
      },
      {
        title: "Laufende Preise",
        basis: "laufende Preise",
        lines: [
          line("q|x|base", 2025, "50", "53", "56"),
          line("q|x|low", 2025, "50", "52", "54"),
          line("q|x|high", 2025, "50", "58", "64"),
          line("b|x|beobachtet", 2018, "44", null, "46"),
        ],
      },
    ],
  },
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
const { placeOf } = await import("../../../web/static/js/plattform/fragen/suchlogik.js");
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
  await assert.rejects(open(), { name: "ApiError", code: "offline" }, "auch die Sätze fehlen, das zeigt die Hilfe");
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
  const files = asked.filter((path) => !path.startsWith("/api/")); // ob die KI bereit ist, fragt jede Ansicht
  assert.deepEqual(files, []);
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

test("zeigt eine Grafik dasselbe, steht sie klein unter der Antwort und führt auf ihre Seite", async () => {
  const { host, view } = await open();
  await view.ask("Rente");
  const link = host.querySelector(".q-answer .q-chart");
  assert.equal(link.getAttribute("href"), "../grafiken/rente.html");
  assert.equal(link.textContent, "Grafik dazu: Wie hoch sind Mindestrente und Höchstrente?");
  const picture = link.querySelector("img");
  assert.deepEqual([picture.getAttribute("src"), picture.getAttribute("alt")], ["../grafiken/rente.svg", ""]);
  assert.ok(picture.getAttribute("width") && picture.getAttribute("height"), "sonst springt die Seite beim Laden");
  await view.ask("Fonds leer");
  missing(host, ".q-chart");
});

test("ein Klick auf eine andere Antwort öffnet sie und nimmt den Fokus mit", async () => {
  const { host, view } = await open({ page: "methode" });
  await view.ask("Fonds Rente");
  const other = host.querySelector(".suche-treffer button");
  const title = other.querySelector(".suche-titel").textContent;
  other.click();
  await until(() => host.querySelector(".q-answer h3")?.textContent === title);
  assert.ok(document.activeElement === host.querySelector(".q-answer h3"));
  assert.equal(host.querySelectorAll(".suche-treffer li").length, 2, "die übrigen Treffer bleiben stehen");
});

test("nennt ein Link etwas, das es hier nicht gibt, sucht die Ansicht einfach und holt keine fremde Adresse", async () => {
  const { host, view } = await open();
  for (const strange of ["antwort.gibt_es_nicht", "d-2.1", "../../../../api/v1/session?x="]) {
    asked = [];
    await view.ask("Fonds Rente", strange);
    missing(host, "[role=alert]");
    assert.equal(host.querySelectorAll(".q-answer").length, 1, strange);
    assert.deepEqual(asked, []);
    if (strange !== "d-2.1") await assert.rejects(placeOf(strange), /gibt es nicht/, "auch wer die Stelle direkt holt");
  }
  assert.deepEqual(asked, []);
});

test("eine Antwort mit Ablaufdatum gilt bis zum Ende des Tages in der Schweiz, danach öffnet sie auch kein Link", async (context) => {
  const { host, view } = await open();
  const title = () => host.querySelector(".q-answer h3").textContent;
  context.mock.timers.enable({ apis: ["Date"], now: new Date("2027-02-27T22:59:00Z") });
  await view.ask("Schweiz", "antwort.termin");
  assert.equal(title(), "Wann stimmt die Schweiz ab?");
  context.mock.timers.setTime(Date.parse("2027-02-27T23:01:00Z"));
  await view.ask("Schweiz", "antwort.termin");
  assert.equal(title(), "Wann ist der Fonds leer?");
});

test("eine Karte mit Zahlen zeigt das Jahr aus der Frage, jede Zahl mit ihrer Herkunft", async () => {
  const { host, view } = await open();
  const shown = () =>
    [...host.querySelectorAll(".q-values > div")].map(
      (entry) => `${entry.querySelector("dt").textContent}: ${entry.querySelector("dd").textContent}`,
    );
  const origins = () => [...host.querySelectorAll("button.zahl")].map((button) => button.dataset.woher);
  await view.ask("Ausgaben 2026");
  assert.deepEqual(shown(), ["2026: 51", "2026: 53"]);
  // Die Spanne steht gleich unter den Werten ihrer Reihe, denn zu anderen Preisen ist sie eine andere.
  const both = ["base", "low", "high"];
  assert.deepEqual(origins(), [...both.map((run) => `q|real|${run}|2026`), ...both.map((run) => `q|x|${run}|2026`)]);
  assert.match(
    host.querySelector(".q-answer").textContent,
    /Zu Preisen von 2025.*weniger wächst.* 49, .*mehr wächst.* 55Laufende Preise.* 52, .* 58Rechnung OpenAHV/,
  );
  await view.ask("Ausgaben");
  assert.deepEqual(shown(), ["2025: 50", "2027: 52"]);
  assert.match(host.querySelector(".q-answer").textContent, /Ein anderes Jahr/);
  await view.ask("Ausgaben 2018");
  assert.deepEqual(shown(), ["2018: 44"]);
  assert.deepEqual(origins(), ["b|x|beobachtet|2018"]);
  assert.match(host.querySelector(".q-answer").textContent, /Laufende Preise201844/);
  const origin = () => [...host.querySelectorAll(".q-answer > .klein")].map((line) => line.textContent);
  assert.deepEqual(origin(), [texts("fragen")["fragen.amtlich"]]);
  await view.ask("Ausgaben 2018 und 2027");
  assert.deepEqual(shown(), ["2027: 52", "2018: 44", "2027: 56"]);
  assert.match(host.querySelector(".q-answer").textContent, /2018: Amtliche Zahlen\. 2027: Rechnung OpenAHV/);
  await view.ask("Ausgaben 2019");
  assert.deepEqual(shown(), ["2025: 50", "2027: 52"], "für 2019 fehlt der Wert");
});

test("auch in der Trefferliste steht die Zahl des Jahres, und zu welchen Preisen", async () => {
  const [hits, status] = [el("div", {}), el("p", {})];
  await showHits(hits, status, "Ausgaben 2027");
  const line = () => hits.querySelector("a .suche-zeile").textContent;
  assert.equal(line(), "2027: 52, zu Preisen von 2025");
  assert.equal(hits.querySelector("a").getAttribute("href"), "../fragen.html#frage=Ausgaben+2027&stelle=zahl.ausgaben");
  await showHits(hits, status, "Ausgaben 2018 und 2027");
  assert.equal(line(), "2018: 44, 2027: 56, laufende Preise", "die Reihe, die beide Jahre kennt");
});

test("eine langsame alte Suche überschreibt nie eine neue", async () => {
  const { host, view } = await open();
  waits["daten/wissen/abc1234/antwort.langsam.json"] = 60; // Kein anderer Test holt sie, sonst läge sie schon bereit
  const old = view.ask("langsam");
  await view.ask("Rente");
  await old;
  assert.ok(asked.includes("daten/wissen/abc1234/antwort.langsam.json"));
  assert.equal(host.querySelector(".q-answer h3").textContent, "Wie hoch ist die Rente?");
});

test("fehlt nur die eine Antwort, stehen die Treffer trotzdem da", async () => {
  const { host, view } = await open();
  await view.ask("verloren");
  missing(host, ".q-answer");
  assert.equal(host.querySelectorAll(".suche-treffer li").length, 2);
  host.querySelector(".suche-treffer button").click();
  await until(() => host.querySelector("[role=alert]"));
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

test("ein Gesetz führt auf die Seite des Bundes, überall wo es vorkommt", async () => {
  const { host, view } = await open();
  await view.ask("Rente");
  assert.equal(host.querySelector(".q-answer li a").getAttribute("href"), LAW);
  await view.ask("Artikel");
  assert.equal(host.querySelector(".suche-treffer a").getAttribute("href"), LAW);
  const [hits, status] = [el("div", {}), el("p", {})];
  await showHits(hits, status, "Artikel");
  assert.equal(hits.querySelector("a").getAttribute("href"), LAW);
});

test("was nicht mehr gilt, trägt einen Vermerk", async () => {
  const { host, view } = await open();
  await view.ask("alt");
  assert.match(host.querySelector(".q-earlier").textContent, /Früherer Stand/);
});

test("Wörter, die jedes Objekt in JavaScript kennt, und endlose Texte bringen die Suche nicht durcheinander", async () => {
  const { host, view } = await open();
  await view.ask("Fonds leer constructor");
  assert.equal(host.querySelector(".q-answer h3").textContent, "Wann ist der Fonds leer?");
  const [hits, status] = [el("div", {}), el("p", {})];
  const long = `Fonds leer ${"x".repeat(10_000)}`;
  await showHits(hits, status, long);
  const link = hits.querySelector("a").getAttribute("href");
  assert.equal(new URLSearchParams(link.split("#")[1]).get("frage"), long.slice(0, 500));
  await view.ask(long);
  assert.equal(host.querySelector("input").value.length, 500);
});

test("ging die Herkunft einer Zahl ohne Netz nicht auf, hilft ein zweiter Klick", async (context) => {
  context.mock.method(console, "error", () => {});
  const { host, view } = await open();
  await view.ask("Fonds leer");
  for (const lost of [/./, null]) {
    [broken, asked] = [lost, []];
    host.querySelector("button.zahl").click();
    await until(() => asked.includes("daten/laeufe.json"));
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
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
  assert.equal(first, "../fragen.html#frage=Fonds+leer&stelle=antwort.leer");
  assert.equal(second, "../fragen.html#d-2.1");
  missing(hits, ".q-more");
  await showHits(hits, status, "");
  assert.equal(hits.childElementCount, 0);
  assert.match(status.textContent, /in eigenen Worten/);
});

test("die Seite «Fragen»: das Feld steht über den häufigen Fragen, und eine Adresse öffnet genau ihren Treffer", async () => {
  const [page, often] = [el("main", { id: "inhalt" }), el("h2", {}, "Wann ist der Fonds leer?")];
  page.append(el("p", {}, "Kurze Antworten"), el("div", { id: "q-page" }), often);
  document.body.append(page);
  document.body.dataset.stufe = "1";
  location.hash = "#frage=Fonds+Rente&stelle=antwort.rente";
  await import("../../../web/static/js/plattform/fragen/seite.js");
  const input = page.querySelector("input[type=search]");
  assert.equal(input.value, "Fonds Rente");
  assert.equal(page.querySelector(".q-answer h3").textContent, "Wie hoch ist die Rente?");
  const order = [...page.querySelectorAll("main > p, input, h2")];
  assert.deepEqual(
    order.map((node) => node.tagName),
    ["P", "INPUT", "H2", "H2", "H2"],
  );
  assert.ok(order[3] === often, "die häufigen Fragen folgen auf ihre Überschrift");
  assert.equal(page.querySelectorAll(".q-ways li").length, 2, "«Was wurde daraus?» gibt es nur, wenn auch der Fuss auf die Meldungen zeigt");
  location.hash = "#frage=Fonds+Rente&stelle=antwort.leer";
  window.dispatchEvent(new window.Event("hashchange"));
  await until(() => page.querySelector(".q-answer h3").textContent === "Wann ist der Fonds leer?");
  // Fragt jemand hier weiter, verschwindet die alte Frage aus der Adresse. Sonst täte derselbe Treffer im Fenster «Suchen» nichts mehr.
  page.querySelector(".q-answer a").dispatchEvent(new window.Event("click", { bubbles: true, cancelable: true }));
  assert.match(location.hash, /antwort\.leer/, "nach einem Link führt «Zurück» wieder zu dieser Antwort");
  page.querySelector(".suche-treffer button").click();
  assert.equal(location.hash, "");
  location.hash = "#frage=Fonds+Rente";
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.equal(location.hash, "");
  document.body.dataset.stufe = "2";
});
