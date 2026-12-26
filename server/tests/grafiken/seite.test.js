// drawChart an verschiedenen Orten und die Seite einer Faktengrafik, in einem nachgebauten Browser. Bilder als PNG macht nur ein echter.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/grafiken/beispiel" });
for (const name of ["document", "location", "Node", "CSS", "localStorage"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
Object.assign(document.body.dataset, { root: "/", plattform: "an", stufe: "3" });
let coarse = false;
globalThis.matchMedia = (query) => ({ matches: coarse && query.includes("pointer"), addEventListener() {} });
const copied = [];
Object.defineProperty(globalThis, "navigator", { value: { clipboard: { writeText: async (text) => void copied.push(text) } }, configurable: true });

const TEXTS = new URL("../../../web/texts/de/plattform/", import.meta.url);
const JS = "../../../web/static/js/plattform/grafiken/";
const YEARS = Array.from({ length: 21 }, (_, index) => 2000 + index).filter((year) => year < 2005 || year > 2007);
const FACT = {
  name: "beispiel",
  content: {
    format: 1,
    form: "line",
    title: "Wie viele Beispiele gibt es?",
    statement: "2020 waren es 20,0 Beispiele.", // der Bau hat die Zahlen schon eingesetzt
    x: { from: 2000, to: 2020 },
    series: [{ ref: "fakt:beispiel/beispiele" }, { ref: "fakt:beispiel/andere" }],
    marks: [{ x: 2020 }],
  },
  values: {
    series: Object.fromEntries(
      [
        ["s1", "beispiele", "Beispiele", 10],
        ["s2", "andere", "Andere", 30],
      ].map(([key, id, label, base]) => [
        key,
        {
          id,
          x: YEARS,
          y: YEARS.map((year) => base + (year - 2000) / 2),
          label,
          unit: "Prozent",
          decimals: 1,
          kind: "fact",
          measured_to: 2020,
          sources: ["Beispielamt."],
        },
      ]),
    ),
  },
  about: { measure: "Beispiele in Prozent", reading: "20 heisst: viele.", misreading: "Mehr ist nicht besser.", note: "Ohne Ausnahmen.", breaks: [] },
  sources: ["Beispielamt, Tabelle 1, beispiel.test/1."],
  as_of: "3.12.2026",
  address: "openahv.test/grafiken/beispiel",
};
const asked = [];
globalThis.fetch = async (address) => {
  const path = new URL(address, location.href).pathname;
  const texts = /texte-([a-z-]+)\.json$/.exec(path)?.[1];
  if (texts) return Response.json(parse(readFileSync(new URL(`${texts}.yaml`, TEXTS), "utf8")));
  asked.push(path);
  return path === "/daten/fakten/beispiel.json" ? Response.json(FACT) : new Response("", { status: 404 });
};

const { chartFile, drawChart, drawFact } = await import(`${JS}zeichnen.js`);
const { standOf } = await import(`${JS}saetze.js`);
const pause = (time = 5) => new Promise((resolve) => setTimeout(resolve, time));
async function until(check) {
  for (let step = 0; step < 400 && !check(); step += 1) await pause();
  assert.ok(check(), String(check));
}
const plain = (text) => text.replaceAll("\u00a0", " ");
const host = () => document.querySelector("main");
const texts = (selector) => [...document.querySelectorAll(selector)].map((node) => plain(node.textContent));

beforeEach(() => {
  document.body.innerHTML = "<main></main>";
  copied.length = 0;
  asked.length = 0;
  coarse = false;
});

// ---- drawChart --------------------------------------------------------------------------------------------------------------------------------------------

test("eine ganze Grafik bringt Etikett, Titel, Antwort, Fläche, Quelle und Tabelle mit", async () => {
  await drawFact(host(), "beispiel", { heading: 2 });
  assert.deepEqual(texts("h2"), ["Wie viele Beispiele gibt es?"]);
  assert.deepEqual(texts(".gf-answer"), ["2020 waren es 20,0 Beispiele."]);
  assert.deepEqual(texts(".gf-head"), ["Fakt"]);
  assert.deepEqual(texts(".gf-source"), ["Quelle: Beispielamt, Tabelle 1, beispiel.test/1. Daten abgerufen am 3.12.2026. Ohne Ausnahmen."]);
  assert.ok(!document.querySelector(".gf-foreign"));
  assert.deepEqual(asked, ["/daten/fakten/beispiel.json"]);
  const drawing = document.querySelector(".gf-plot svg");
  assert.match(drawing.getAttribute("aria-label"), /Beispiele in Prozent.*Pfeiltasten/);
  assert.equal(document.querySelectorAll("tr").length, 0, "die Tabelle entsteht erst, wenn sie jemand öffnet");
  const table = document.querySelector("details");
  table.open = true;
  table.dispatchEvent(new window.Event("toggle"));
  assert.equal(document.querySelectorAll("tbody tr").length, YEARS.length);
  for (const [index, head] of ["Jahr", "Beispiele", "Andere"].entries())
    assert.match(texts("thead th")[index], new RegExp(`^${head}${index ? " \\(.+\\)" : ""}$`), "mit Namen und Einheit");
  table.dispatchEvent(new window.Event("toggle"));
  assert.equal(document.querySelectorAll("table").length, 1);
});

test("Marken in einem Satz werden zu Zahlen, und eine, die es nicht gibt, bleibt nie unbemerkt", async () => {
  await drawChart(host(), { ...FACT.content, statement: "{2@2020} gegen {1@2020|0}" }, FACT.values);
  assert.deepEqual(texts(".gf-answer"), ["40,0 gegen 20"]);
  const broken = { ...FACT.content, statement: "{3@2020}" };
  await assert.rejects(drawChart(host(), broken, FACT.values), /\{3@2020\}/);
  await drawChart(host(), broken, FACT.values, { author: "Beispielperson A" });
  assert.deepEqual(
    [texts(".gf-title"), texts(".gf-answer")],
    [["Wie viele Beispiele gibt es?"], []],
    "bei einer fremden Grafik fällt nur der Satz weg",
  );
});

test("von wann die Zahlen sind, steht genau da oder gar nicht, nie das Datum von heute", async () => {
  const withDays = (first, second, more = {}) => ({
    ...more,
    series: { s1: { ...FACT.values.series.s1, as_of: first }, s2: { ...FACT.values.series.s2, as_of: second } },
  });
  const lineOf = async (values, content = FACT.content) => {
    await drawChart(host(), content, values);
    return texts(".gf-source")[0].replace("Quelle: Beispielamt. ", "");
  };
  assert.equal(await lineOf(FACT.values), "Quelle: Beispielamt.", "niemand weiss es");
  assert.equal(await lineOf(withDays("3.12.2026", "3.12.2026")), "Daten abgerufen am 3.12.2026.");
  assert.equal(await lineOf(withDays("24.12.2026", "3.2.2027 und 3.12.2026")), "Daten abgerufen am 3.12.2026, 24.12.2026 und 3.2.2027.");
  const run = { ...FACT.content, series: [FACT.content.series[0], { ref: "lauf:fund_ratio" }] };
  const computed = withDays("3.12.2026", undefined, { computed_at: "2027-01-05T10:00:00.000Z" });
  assert.equal(await lineOf(computed, run), "Daten abgerufen am 3.12.2026. Gerechnet am 5.1.2027.");
  assert.equal(await lineOf(computed), "Daten abgerufen am 3.12.2026.", "wann eine amtliche Reihe eingesetzt wurde, sagt nichts über ihre Zahlen");
});

test("eine Grafik von jemand anderem sagt immer, dass sie nicht von OpenAHV stammt", async () => {
  await drawChart(host(), FACT.content, FACT.values, { author: "Beispielperson A" });
  assert.deepEqual(texts(".gf-foreign"), ["Auswahl und Titel stammen von Beispielperson A, nicht von OpenAHV"]);
  const picture = plain(await (await chartFile(FACT.content, FACT.values, "svg", { author: "Beispielperson A" })).text());
  assert.match(picture.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "), /Auswahl und Titel stammen von Beispielperson A, nicht von OpenAHV/);
});

test("fremder Text bleibt Text, auch im Bild", async () => {
  const evil = '<img src=x onerror="alert(1)">&amp;';
  const content = {
    ...FACT.content,
    title: evil,
    statement: evil,
    marks: [{ x: 2010, text: evil }],
    series: [{ ...FACT.content.series[0], label: evil }],
  };
  await drawChart(host(), content, FACT.values, { author: evil, measure: evil, note: evil, sources: [evil] });
  assert.equal(document.querySelectorAll("img, script").length, 0);
  assert.ok(document.querySelector(".gf-title").textContent === evil);
  const picture = await (await chartFile(content, FACT.values, "svg", { author: evil, sources: [evil] })).text();
  assert.doesNotMatch(picture, /<img|onerror="alert/);
});

test("klein für eine Karte: Titel, Form und Etikett, sonst nichts", async () => {
  await drawChart(host(), FACT.content, FACT.values, { small: true, heading: 4 });
  assert.deepEqual([texts("h4").length, texts(".gf-small .p-badge"), document.querySelectorAll("p, table, details").length], [1, ["Fakt"], 0]);
  assert.equal(document.querySelectorAll("svg").length, 1);
});

test("Jahr für Jahr mit den Tasten ablesen, und eine Lücke heisst Lücke", async () => {
  const spots = [];
  await drawChart(host(), FACT.content, FACT.values, { onSpot: (spot) => spots.push(spot) });
  const drawing = document.querySelector(".gf-plot svg");
  const press = (key) => {
    const event = new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    drawing.dispatchEvent(event);
    return [plain(document.querySelector(".gf-read-off").textContent), event.defaultPrevented];
  };
  assert.deepEqual(texts(".gf-read-off"), ["Zeigen Sie auf ein Jahr, um die Werte zu lesen."]);
  assert.deepEqual(press("ArrowRight"), ["2000 Beispiele: 10,0 % Andere: 30,0 %", true]);
  assert.deepEqual(press("ArrowLeft"), ["2000 Beispiele: 10,0 % Andere: 30,0 %", true], "vor dem Anfang geht es nicht weiter");
  assert.deepEqual(press("End"), ["2020 Beispiele: 20,0 % Andere: 40,0 %", true]);
  press("Home");
  for (let step = 0; step < 4; step += 1) press("ArrowRight");
  assert.match(press("ArrowRight")[0], /^2008 /, "2005 bis 2007 fehlen in den Daten und in der Grafik");
  press("Enter");
  assert.deepEqual(spots, ["fakt:beispiel@2008"]);
  assert.deepEqual(press("Escape"), ["Zeigen Sie auf ein Jahr, um die Werte zu lesen.", false]);
  assert.deepEqual(press("Tab")[1], false, "mit Tab kommt man weiter");
});

test("beim Ablesen steht dabei, was niemand gemessen hat", async () => {
  const read = async (first, second, key) => {
    const series = { s1: { ...FACT.values.series.s1, ...first }, s2: { ...FACT.values.series.s2, ...second } };
    await drawChart(host(), FACT.content, { series });
    document.querySelector(".gf-plot svg").dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    return texts(".gf-read-off")[0].replace(/\s+/g, " ").trim();
  };
  assert.equal(await read({}, {}, "End"), "2020 Beispiele: 20,0 % Andere: 40,0 %");
  const scenario = { measured_to: 2015, kind: "federal" };
  assert.equal(await read(scenario, scenario, "End"), "2020 Beispiele: 20,0 % Andere: 40,0 % Szenario des Bundes");
  assert.equal(await read(scenario, scenario, "Home"), "2000 Beispiele: 10,0 % Andere: 30,0 %");
  assert.equal(await read({}, { measured_to: 2015, kind: "computed" }, "End"), "2020 Beispiele: 20,0 % Andere: 40,0 % (gerechnet)");
  const guessed = { breaks: [{ from: 2000, to: 2004, kind: "estimated", short: "bis 2004 geschätzt" }] };
  assert.equal(await read(guessed, guessed, "Home"), "2000 Beispiele: 10,0 % Andere: 30,0 % geschätzt");
  assert.equal(await read({ ...scenario, kind: "fact" }, scenario, "End"), "2020 Beispiele: 20,0 % (gerechnet) Andere: 40,0 % (Szenario des Bundes)");
});

test("auf dem Handy heisst es tippen", async () => {
  coarse = true;
  await drawChart(host(), FACT.content, FACT.values);
  assert.deepEqual(texts(".gf-read-off"), ["Tippen Sie auf ein Jahr, um die Werte zu lesen."]);
});

test("sehr lange Texte und eine einzige Zahl brechen nichts", async () => {
  const long = "Bundesverwaltungsgerichtspräsidentenwahl ".repeat(12).trim();
  const one = { series: { s1: { ...FACT.values.series.s1, x: [2020], y: [1_234_567.8], label: long } } };
  const content = { ...FACT.content, title: long, statement: long, series: [{ ref: "fakt:beispiel/beispiele" }], marks: [{ x: 2020, text: long }] };
  await drawChart(host(), content, one, { measure: long, note: long, sources: [long, long] });
  assert.ok(texts(".gf-read-off").length);
  for (const form of ["wide", "square"])
    assert.match(await (await chartFile(content, one, "svg", { form, reading: long, misreading: long })).text(), /^<svg /);
});

test("gibt es die Grafik nicht, erfährt es der Ort, der sie zeigen will", async () => {
  await assert.rejects(drawFact(host(), "gibt-es-nicht"), { name: "ApiError", code: "offline" });
});

// ---- Die Seite einer Grafik ------------------------------------------------------------------------------------------------------------------------------

const BUTTONS = ["wide", "square", "cite", "link", "embed"];
const PAGE = `<main><div class="gf-page" data-fakt="beispiel"><figure><div data-bild><svg></svg></div><p data-werkzeuge></p></figure>
  <aside>${BUTTONS.map((what) => `<button type="button" data-nehmen="${what}" hidden>${what}</button>`).join("")}<a download="x.svg" href="/x.svg">Vektorbild</a></aside></div></main>`;
let opened = 0;
async function openPage() {
  document.body.innerHTML = PAGE;
  opened += 1;
  await import(`${JS}seite.js?seite=${opened}`);
  await until(() => document.querySelector("[data-werkzeuge]").childElementCount);
}
const take = (what) => document.querySelector(`[data-nehmen=${what}]`).click();
const said = () => document.querySelector(".p-toast span")?.textContent;

test("die Seite ersetzt das feste Bild, zeigt die Knöpfe und kopiert Satz, Link und Bildadresse", async () => {
  await openPage();
  assert.deepEqual(asked, [], "die Beschreibung ist schon da und lädt kein zweites Mal");
  assert.ok(BUTTONS.every((what) => !document.querySelector(`[data-nehmen=${what}]`).hidden));
  assert.equal(document.querySelectorAll("[data-bild] svg").length, 1);
  assert.equal(document.querySelectorAll(".gf-read-off").length, 1);
  for (const what of ["cite", "link", "embed"]) take(what);
  await until(() => copied.length === 3);
  assert.deepEqual(copied.map(plain), [
    "2020 waren es 20,0 Beispiele. Quelle: Beispielamt, Tabelle 1, beispiel.test/1. Grafik: OpenAHV, https://openahv.test/grafiken/beispiel. Daten abgerufen am 3.12.2026.",
    "https://openahv.test/grafiken/beispiel#stand=3.12.2026",
    "https://openahv.test/grafiken/beispiel.svg",
  ]);
  assert.deepEqual(texts("[data-werkzeuge] button"), ["Merken", "Stimmt etwas nicht?"]);
});

test("ein Link von früher sagt, dass die Zahlen inzwischen neuer sind", async (t) => {
  t.after(() => {
    location.hash = "";
  });
  const noteFor = async (hash) => {
    location.hash = hash;
    await openPage();
    return document.querySelector("p.hinweis")?.textContent ?? null;
  };
  const OLD = "Ihr Link entstand mit Zahlen vom 28.11.2026. Jetzt stehen hier Zahlen vom 3.12.2026. Sie können sich unterscheiden.";
  assert.equal(await noteFor("#stand=28.11.2026"), OLD, "auch wenn der Tag grösser ist als der heutige");
  // Derselbe Stand, ein späterer, gar keiner oder Unsinn: Es gibt nichts zu sagen.
  for (const hash of ["", "#stand=3.12.2026", "#stand=1.1.2027", "#stand=", "#stand=40.13.2020", "#stand=<b>alt</b>", "#x=1"])
    assert.equal(await noteFor(hash), null, hash);
});

test("als Stand zählt der jüngste Tag, an dem Zahlen geholt oder gerechnet wurden", () => {
  assert.equal(standOf({ as_of: "3.12.2026 und 6.12.2026", computed: "" }), "6.12.2026");
  assert.equal(standOf({ as_of: "24.11.2026", computed: "3.12.2026" }), "3.12.2026");
  assert.equal(standOf({ as_of: "", computed: "24.12.2026" }), "24.12.2026");
  assert.equal(standOf({}), "");
});

test("klappt das Bild nicht, sagt es die Seite, und der Knopf geht wieder", async () => {
  await openPage();
  const { error } = console;
  console.error = () => {};
  try {
    globalThis.Image = class {
      decode = async () => {
        throw new Error("kein Bild");
      };
    };
    take("wide");
    await until(() => said());
    assert.equal(said(), "Das Bild liess sich nicht erstellen. Das Vektorbild geht auch ohne.");
    assert.ok(!document.querySelector("[data-nehmen=wide]").hasAttribute("aria-disabled"));
  } finally {
    console.error = error;
  }
});
