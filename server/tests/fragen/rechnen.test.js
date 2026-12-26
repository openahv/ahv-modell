// Die Karte zu einer Einstellung aus der Frage, in einem nachgebauten Browser. Alle Zahlen sind erfunden, das Modell ist ein Ersatz, der zählt, was es rechnen
// soll. Sätze und Namen sind jene der Seite (web/texts/de/ui.yaml). Ob das echte Modell die Einstellung annimmt, prüft tests/test_plattform_fragen_wissen.py.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/rechner.html" });
for (const name of ["document", "location", "history", "localStorage", "Node", "CSS", "HTMLElement", "Event", "addEventListener", "navigator"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
let isPhone = false;
globalThis.matchMedia = () => ({ matches: isPhone, addEventListener() {} });
Object.assign(document.body.dataset, { root: "/", plattform: "an", stufe: "2" });

const BASE_YEAR = 2025;
const series = (valueIn) => Array.from({ length: 106 }, (_, i) => valueIn(BASE_YEAR + i));
const run = (ratioIn, usedUp, borrowing = usedUp) => ({
  yearly: { fund_ratio: series(ratioIn) },
  landmarks: { fund_used_up_first: usedUp, fund_debt_interest_first: borrowing },
});
const law = (label, now, min, max, step) => ({
  label,
  unit: "Jahre",
  values: { base: now },
  horizon: null,
  continues: null,
  continued_by: null,
  slider: { min, max, step, offered: true, support_year: null, reform: true },
});
const share = (label) => ({ ...law(label, 1, 0, 1, 0.05), unit: "Anteil", slider: { ...law(label, 1, 0, 1, 0.05).slider, reform: false } });
const PREPARED = { reform: { value: 66, start: 2030, per_year: 0.25 } };
const address = (values) => new URLSearchParams(Object.entries(values).map(([id, one]) => [id, JSON.stringify(one)])).toString();
const FILES = {
  texte: parse(readFileSync(new URL("../../../web/texts/de/ui.yaml", import.meta.url), "utf8")),
  stand: { commit_short: "abcdef1", version: "9.9.9", runtime_available: true, bytecode: false },
  laeufe: {
    model: {
      base_year: BASE_YEAR,
      last_year: 2130,
      official: ["base", "low", "high"],
      last_year_of_bsv_comparison: 2040,
      first_projection_year: 2026,
      reform_start: 2030,
      horizons: [2040, 2055],
    },
    quantities: { fund_ratio: { unit: "percent_of_expenditure" } },
    observed: { years: [], quantities: {} },
    runs: { base: run((year) => 2045 - year, 2045), low: run((year) => 2039 - year, 2039), high: run(() => 120, null, null) },
  },
  annahmen: {
    parameters: {
      reference_age_men: law("Referenzalter der Männer", 65, 60, 70, 0.25),
      reference_age_women: law("Referenzalter der Frauen", 65, 60, 70, 0.25),
      reference_age_pass_through: share("Weitergabe Bezug"),
      reference_age_pass_through_labour: share("Weitergabe Erwerb"),
      vat_ahv_standard_rate_points: { ...law("Mehrwertsteuer für die AHV", 1.4, 0, 3, 0.1), unit: "Prozentpunkte" },
      immigration: {
        ...law("Einwanderungen pro Jahr", 165_000, 0, 300_000, 2500),
        unit: "Personen pro Jahr",
        slider: { min: 0, max: 300_000, step: 2500, offered: true, support_year: 2055, reform: false },
      },
    },
  },
  regler: { prepared: [{ address: address({ reference_age_men: PREPARED, reference_age_women: PREPARED }), file: "beispiel-66" }] },
  unsicher: { assumptions: [] },
  "beispiel-66": { based_on: "base", values: {}, ...run((year) => 2090 - year, null, null) },
};
globalThis.fetch = async (path) => {
  const file = /^\/daten\/(.+)\.json$/.exec(String(path))?.[1];
  return file in FILES ? Response.json(FILES[file]) : new Response("", { status: 404 });
};

// Der Ersatz für rechen-worker.js: Er nimmt dieselben Nachrichten an und merkt sich, was er rechnen sollte.
const model = { asked: [], answer: null, holds: false, breaks: false, silent: false, ended: 0 };
globalThis.Worker = class {
  postMessage(message) {
    const reply = (data) => setTimeout(() => this.onmessage({ data }));
    if (message.type === "start") {
      if (model.breaks) return reply({ type: "fehler", message: "kaputt" });
      for (const step of ["laufzeit", "pakete", "modell", "prueft"]) reply({ type: "status", step });
      if (!model.holds) reply({ type: "bereit" });
      return;
    }
    model.asked.push(message.request);
    if (model.silent) return;
    reply({ type: message.type, id: message.id, answer: model.answer });
  }
  terminate() {
    model.ended += 1;
  }
};

const { textsOf } = await import("../../../web/static/js/plattform/texte.js");
FILES["plattform/texte-gemeinsam"] = parse(readFileSync(new URL("../../../web/texts/de/plattform/gemeinsam.yaml", import.meta.url), "utf8"));
FILES["plattform/texte-fragen"] = parse(readFileSync(new URL("../../../web/texts/de/plattform/fragen.yaml", import.meta.url), "utf8"));
const { el } = await import("../../../web/static/js/plattform/bausteine.js");
const { merged, runCard, undone } = await import("../../../web/static/js/plattform/fragen/rechnen.js");
const t = await textsOf("fragen");

const until = async (holds, what = "ist nicht eingetreten") => {
  for (let i = 0; i < 2500 && !holds(); i += 1) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(holds(), what);
};
const button = (host, label) => [...host.querySelectorAll("button")].find((one) => one.textContent.trim() === label);
const AGE_66 = { reference_age_men: { value: 66, from: 2030 }, reference_age_women: { value: 66, from: 2030 } };
const VAT = { vat_ahv_standard_rate_points: { value: 2.4, from: 2035 } };
const LESS_VAT = { vat_ahv_standard_rate_points: { value: 2.1, from: 2035 } }; // was einmal gerechnet ist, weiss der Browser noch. Darum ein anderer Wert
const cells = (card) =>
  [...card.querySelectorAll(".q-table tbody tr")].map((row) => [...row.children].map((cell) => cell.textContent.replace(/\u00a0/g, " ")));

async function open(values, more = {}) {
  const host = el("div", {});
  document.body.replaceChildren(
    el("dialog", { id: "woher" }, el("div", { id: "woher-inhalt" }), el("button", { type: "button", id: "woher-zu" })),
    host,
  );
  const { node: card } = await runCard(t, { scenario: "base", values }, { page: "fragen", megabytes: 33, ...more });
  host.append(card);
  return card;
}

beforeEach(() => {
  Object.assign(model, {
    asked: [],
    answer: { ok: true, result: run((year) => 2060 - year, 2060) },
    holds: false,
    breaks: false,
    silent: false,
    ended: 0,
  });
  isPhone = false;
  location.hash = "";
});

test("was der Bau schon gerechnet hat, steht sofort da, ohne das Modell zu laden", async () => {
  const card = await open(AGE_66);
  assert.deepEqual(cells(card), [
    ["AHV-Fonds Ende 2040", "5,0 %", "50,0 %"],
    ["AHV-Fonds Ende 2070", "−25,0 %", "20,0 %"],
    ["Geld im AHV-Fonds aufgebraucht ab", "2045", "bis 2130 nie"],
  ]);
  assert.equal(model.asked.length, 0);
  assert.ok(card.textContent.includes("Referenzalter der Männer: 66 (schrittweise ab 2030) statt 65"));
  assert.ok(card.textContent.includes("in Schritten von 3 Monaten pro Jahr"));
  const link = card.querySelector('a[href^="/rechner.html#"]');
  const set = new URLSearchParams(link.getAttribute("href").split("#")[1]);
  assert.deepEqual(JSON.parse(set.get("reference_age_men")), PREPARED);
  assert.equal(set.get("v"), "9.9.9");
});

test("alles andere rechnet das Modell im Browser, und erst danach steht eine Zahl da", async () => {
  model.holds = true;
  const waiting = await open(VAT);
  await until(() => waiting.textContent.includes("Das Modell lädt, Schritt 4 von 4."));
  assert.equal(waiting.querySelectorAll(".q-table").length, 0);
  button(waiting, "Abbrechen").click();
  await until(() => button(waiting, "Laden und rechnen"));
  assert.equal(model.ended, 1);
  model.holds = false;
  button(waiting, "Laden und rechnen").click();
  await until(() => waiting.querySelector(".q-table"));
  assert.deepEqual(model.asked, [
    { based_on: "base", values: { vat_ahv_standard_rate_points: { reform: { value: 2.4, start: 2035, per_year: null } } } },
  ]);
  assert.deepEqual(cells(waiting)[0], ["AHV-Fonds Ende 2040", "5,0 %", "20,0 %"]);
});

test("auf dem Telefon fragt die Seite, bevor sie das Modell lädt, und nennt die Grösse", async () => {
  // Das Modell der vorigen Prüfung ist noch geladen. Wer mitten im Rechnen abbricht, hat danach keines mehr.
  model.silent = true;
  const stopped = await open(LESS_VAT);
  await until(() => model.asked.length === 1);
  button(stopped, "Abbrechen").click();
  await until(() => button(stopped, "Laden und rechnen"));
  Object.assign(model, { silent: false, breaks: true });
  isPhone = true;
  const card = await open(LESS_VAT);
  assert.ok(card.textContent.includes("höchstens 33 MB"));
  assert.equal(card.querySelectorAll(".q-table").length, 0);
  button(card, "Laden und rechnen").click();
  await until(() => card.textContent.includes("liess sich in diesem Browser nicht starten"));
  model.breaks = false;
  button(card, "Nochmals versuchen").click();
  await until(() => card.querySelector(".q-table"));
});

test("kann das Modell etwas nicht rechnen, steht der Grund da und keine Zahl", async () => {
  model.answer = { ok: false, message: "Der Fonds wird zu gross." };
  const card = await open({ immigration: { value: 0, until: 2055 } });
  await until(() => card.textContent.includes("Das kann das Modell nicht rechnen. Der Fonds wird zu gross."));
  assert.equal(card.querySelectorAll(".q-table").length, 0);
  assert.deepEqual(model.asked[0].values, { immigration: { support: 0 } });
});

test("auf der Seite des Rechners: «Übernehmen» stellt genau diese Regler, «Rückgängig» alles wie vorher", async () => {
  location.hash = "#s=low&immigration=120000&von=2030&bis=2060";
  const before = location.hash;
  const card = await open(VAT, { page: "rechner" });
  assert.equal(location.hash, before, "ohne Klick ändert sich nichts");
  assert.equal(model.asked.length, 0, "hier rechnet der Rechner, nicht ein zweites Modell");
  button(card, "Übernehmen").click();
  const set = new URLSearchParams(location.hash.slice(1));
  assert.deepEqual(JSON.parse(set.get("vat_ahv_standard_rate_points")).reform.value, 2.4);
  for (const [name, text] of [
    ["s", "low"],
    ["immigration", "120000"],
    ["von", "2030"],
    ["bis", "2060"],
  ])
    assert.equal(set.get(name), text, name);
  button(card, "Rückgängig").click();
  assert.equal(location.hash, before);
  assert.ok(button(card, "Übernehmen"));
});

test("«Rückgängig» nimmt nur zurück, was die Karte verstellt hat", async () => {
  const card = await open(VAT, { page: "rechner" });
  button(card, "Übernehmen").click();
  // Danach stellt die Person selbst noch etwas ein.
  location.hash = `${location.hash.slice(1)}&immigration=90000`;
  button(card, "Rückgängig").click();
  const set = new URLSearchParams(location.hash.slice(1));
  assert.equal(set.get("immigration"), "90000");
  assert.equal(set.has("vat_ahv_standard_rate_points"), false);
  // Hat sie den Regler der Karte selbst weitergeschoben, gilt ihr Wert.
  assert.equal(undone("#x=3&y=1", "x=2&v=9", "#y=1"), "x=3&y=1");
  assert.equal(undone("#x=2&y=5&v=9", "x=2&v=9", "#x=1&y=1"), "x=1&y=5&v=9");
  // Stellt die Karte einen Regler auf den Wert von heute, fehlt er danach in der Adresse. Der eigene Wert kommt trotzdem zurück.
  assert.equal(undone("", "x=0&v=9", "#x=500&v=9"), "x=500&v=9");
  assert.equal(undone("#y=5&v=9", "x=0&v=9", "#x=500&v=9"), "y=5&v=9&x=500");
});

test("steht der Rechner auf einem anderen Szenario, rechnet die Karte mit demselben", async () => {
  location.hash = "#s=low";
  const card = await open(AGE_66, { page: "rechner" });
  assert.ok(card.querySelector(".q-table") === null, "für «tief» hat der Bau nichts gerechnet, also steht hier auch nichts aus der Referenz");
  button(card, "Übernehmen").click();
  assert.equal(new URLSearchParams(location.hash.slice(1)).get("s"), "low");
});

test("der Fokus geht nicht verloren, und ein Vorleseprogramm hört vom Ergebnis", async () => {
  // Ist das Modell schon da, fragt die Seite nicht mehr. Darum bricht zuerst jemand eine andere Rechnung ab.
  model.silent = true;
  button(await open({ vat_ahv_standard_rate_points: { value: 2.8, from: 2036 } }), "Abbrechen").click();
  model.silent = false;
  isPhone = true;
  model.holds = true;
  const card = await open({ vat_ahv_standard_rate_points: { value: 2.7, from: 2036 } });
  const load = button(card, "Laden und rechnen");
  load.focus();
  load.click();
  assert.ok(document.activeElement === button(card, "Abbrechen"));
  button(card, "Abbrechen").click();
  await until(() => button(card, "Laden und rechnen"));
  assert.ok(document.activeElement === button(card, "Laden und rechnen"));
  model.holds = false;
  button(card, "Laden und rechnen").click();
  await until(() => card.querySelector(".q-table"));
  assert.ok(document.activeElement === card.querySelector(".q-result"));
  assert.match(card.querySelector("[role=status].nur-vorlesen").textContent, /hat gerechnet/);
});

test("die Wirkung in Franken rechnet das Modell erst, wenn jemand sie aufklappt", async () => {
  const card = await open(AGE_66);
  const more = card.querySelector("details");
  assert.equal(model.asked.length, 0);
  const effect = Object.fromEntries(
    ["expenditure", "revenue_excl_capital_income", "interest", "result", "sum_result"].map((name, i) => [
      `${name}_2025_prices`,
      [100 * i, 1000 * i, 2000 * i],
    ]),
  );
  model.answer = { ok: true, steps: 2, effects: { years: [2030, 2040, 2070], total: { since: 2030, effect } } };
  more.open = true;
  more.dispatchEvent(new window.Event("toggle"));
  await until(() => more.querySelector("table"));
  const rows = [...more.querySelectorAll("tbody tr")].map((row) => [...row.children].map((cell) => cell.textContent));
  assert.deepEqual(rows[3], ["Ergebnis des Jahres", "+0,3", "+3,0", "+6,0"]);
  assert.deepEqual(rows[4], ["Fonds, seit 2030 zusammengezählt", "+0,4", "+4,0", "+8,0"]);
  // Zwei Regler, eine Änderung: Das Modell rechnet sie zusammen.
  assert.deepEqual(model.asked[0].groups, { reference_age_men: ["reference_age_men", "reference_age_women"] });
  assert.deepEqual(
    model.asked.map(({ step }) => step),
    [0, 1, undefined],
  );
});

test("eine Sprungmarke in der Adresse ist keine Einstellung", () => {
  assert.equal(merged("#inhalt", "x=1&v=9"), "x=1&v=9");
  assert.equal(merged("", "x=1"), "x=1");
  assert.equal(merged("#x=2&y=3", "x=1"), "x=1&y=3");
});

test("ein Jahr aus der Frage bekommt eine eigene Zeile, das Startjahr der Änderung nicht", async () => {
  const card = await open(AGE_66, { years: [2030, 2055, 2200] });
  assert.deepEqual(
    cells(card).map(([name]) => name),
    ["AHV-Fonds Ende 2040", "AHV-Fonds Ende 2055", "AHV-Fonds Ende 2070", "Geld im AHV-Fonds aufgebraucht ab"],
  );
});
