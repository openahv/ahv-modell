// Rechner gegen Arbeitsplatz: Was sich im öffentlichen Rechner stellen lässt, lässt sich auch am Arbeitsplatz finden und stellen, und umgekehrt. Beide echten
// Seiten gehen im nachgebauten Browser auf, mit allen Reglern des Modells (alle-regler.yaml). Welche der Rechner hat, sagt keine Liste, sondern er selbst: Der
// Test bewegt dort jeden Griff und liest, was er einstellt. Dann sucht er jeden am Arbeitsplatz. Fehlt einer, auch ein künftiger, steht sein Name da.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";
import { bodyWith } from "../browser/rahmen.js";
import { FILES, SAMPLE } from "./rechner.js";

const read = (name) => parse(readFileSync(new URL(name, import.meta.url), "utf8"));
const WEB = "../../../web/";
const { annahmen, regler, unsicher, laeufe } = SAMPLE;

// ---- Die Daten beider Seiten: alle Regler, die Ordnung des Rechners, alle unsicheren Annahmen und die Alltagswörter der Suche ---------------------------

const PLAIN = { horizon: null, continues: null, continued_by: null, sources: [], decisions: [] };
const parameters = Object.fromEntries(Object.entries(read("alle-regler.yaml")).map(([id, one]) => [id, { ...PLAIN, ...one }]));
Object.assign(annahmen, { parameters, cards: {} });
Object.assign(regler, read(`${WEB}sliders.yaml`));
const [pattern] = unsicher.assumptions;
unsicher.assumptions = Object.entries(read(`${WEB}texts/de/unsicher.yaml`).annahmen).map(([id, { titel, frage, andere }]) => ({
  ...pattern,
  id,
  title: titel,
  question: frage,
  alternatives: Object.entries(andere).map(([name, text]) => ({ ...pattern.alternatives[0], id: name, text, parameters: [] })),
}));
// Was der Rechner nur für seine Grafik braucht, ist leer
for (const name of ["bsv", "bandwidth", "stochastic", "back_calculation"])
  laeufe[name] = { years: [], yearly: {}, quantities: {}, scenarios: { base: {} } };
laeufe.observed.quantities = {};
for (const run of Object.values(laeufe.runs)) run.periods = { fastest_ageing: { from: 2030, to: 2040 } };

const { call, column, FIRST, hit, inHead, MODEL, N, open, screen, T, type, until } = await import("./werkbank.js");
document.body.dataset.root = "/"; // die Seiten lesen es beim Laden
const { readSettings } = await import(`${WEB}static/js/einstellung.js`);
const { fold } = await import(`${WEB}static/js/suchlogik.js`);
const platform = `${WEB}static/js/plattform/`;
const { emptyProposal } = await import(`${platform}arbeitsplatz/inhalt.js`);
const { loadLevers } = await import(`${platform}arbeitsplatz/hebel.js`);
const { openSetting } = await import(`${platform}arbeitsplatz/einstellen.js`);
const { showLevers } = await import(`${platform}arbeitsplatz/stellen.js`);
const { fitting, proposalFrom } = await import(`${platform}arbeitsplatz/uebernehmen.js`);
const { calculatorAddress } = await import(`${platform}vorschlaege/weiteradresse.js`);
const { textsOf } = await import(`${platform}texte.js`);

const everyday = Object.entries(read(`${WEB}texts/de/suchwoerter.yaml`).words).map(([word, terms]) => [fold(word), terms.map(fold)]);
const fetchSample = globalThis.fetch;
globalThis.fetch = (address, ...more) =>
  String(address).endsWith("/daten/suche.json")
    ? Promise.resolve(Response.json({ kinds: {}, words: Object.fromEntries(everyday), entries: [] }))
    : fetchSample(address, ...more);

const known = { ...annahmen, uncertain: unsicher };
/** Was der Rechner aus einer Adresse liest. */
const settingsIn = (address) => readSettings(known, laeufe.model.official, address);
const names = new Map([
  ...Object.entries(parameters).map(([id, { label }]) => [id, label]),
  ...unsicher.assumptions.map(({ id, title }) => [`assumption.${id}`, title]),
]);

// ---- Griffe ------------------------------------------------------------------------------------------------------------------------------------------------

const SHORTCUTS = FILES["/daten/texte.json"]["karte.schnellwahl"]; // «BFS tief», «Wie das Gesetz»: stellt nur, was daneben auch der Schieber stellt
/** Alles in einem Teil der Seite, womit jemand einen Wert stellt: jeder Schieber und jede Gruppe von Knöpfen. */
const handlesIn = (node) =>
  [...node.querySelectorAll('input[type="range"], .schnellwahl, .annahme-wahlen')].filter(
    (one) => !one.disabled && one.closest("[hidden]") === null && one.getAttribute("aria-label") !== SHORTCUTS,
  );
const say = (node, name) => node.dispatchEvent(new Event(name, { bubbles: true }));
/** Schiebt ans Ende, oder an den Anfang, wenn er schon am Ende steht. Bei Knöpfen der erste, der noch nicht gewählt ist. */
function move(handle) {
  if (handle.type !== "range") return [...handle.querySelectorAll("button")].find((one) => one.getAttribute("aria-pressed") === "false")?.click();
  handle.value = handle.value === handle.max ? handle.min : handle.max;
  say(handle, "input");
  return say(handle, "change");
}
/** Der Griff, zu dem die Seite führt: wo der Fokus steht, oder der erste der Karte, wenn sie deren Kopf zeigt. */
function handleHere() {
  const { activeElement: spot } = document;
  if (spot.type === "range") return spot;
  if (!spot.matches("summary")) return spot.closest(".schnellwahl");
  return handlesIn(spot.parentElement).toSorted((one, other) => (other.type === "range") - (one.type === "range"))[0];
}
const settled = () => new Promise((resolve) => setImmediate(resolve));

/** Die Annahmen im Kasten «Womit das Modell weiterrechnet», den beide Seiten unter der Grafik haben. */
const inBox = () => [...document.querySelectorAll(".weiterrechnen li")].map((one) => one.querySelector("button").textContent);

/**
 * Öffnet den echten Rechner und bewegt jeden Griff auf jeder Karte.
 * @returns {Promise<{ values: object, scenarios: string[], later: string[] }>} was sich dort stellen lässt, und was im Kasten steht
 */
async function movedInCalculator() {
  FILES["/daten/stand.json"].runtime_available = false; // das Modell braucht es dafür nicht
  document.body.innerHTML = bodyWith('<div id="rechner"></div>');
  await import(`${WEB}static/js/rechner.js`);
  await until(() => document.querySelector(".alle-annahmen .reglergruppe"), "Der Rechner öffnet sich nicht");
  const unfold = (node) => {
    node.open = true;
    say(node, "toggle");
  };
  for (const group of document.querySelectorAll(".reglergruppe")) unfold(group);
  const values = {};
  for (const card of document.querySelectorAll("details.karte")) {
    unfold(card);
    for (const handle of handlesIn(card)) {
      move(handle);
      Object.assign(values, settingsIn(location.hash).values);
    }
  }
  const scenarios = [...document.querySelectorAll('.filter input[type="radio"]')].map((one) => one.closest("label").textContent.trim());
  return { values, scenarios, later: inBox() };
}
let moved = null;
/** Einmal für alle Prüfungen hier, denn es dauert einige Sekunden. */
function calculator() {
  moved ??= movedInCalculator();
  return moved;
}

/** Die Regler des Arbeitsplatzes mit einem leeren Vorschlag, ohne Grafik, Begründung und Konto. */
async function openLevers() {
  const [levers, t] = await Promise.all([loadLevers(), textsOf("arbeitsplatz")]);
  const draft = { content: emptyProposal(MODEL), change: (edit) => edit({ draft: draft.content }) };
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  let left = null;
  const setting = openSetting({ draft, levers, model: MODEL, isWritable: () => true, onDraw: () => left?.draw() });
  const none = () => {};
  left = showLevers(host, { t, draft, setting, levers, notesAt: () => 0, onNote: none, onSelect: none, onWhy: none });
  left.draw();
  return {
    host,
    levers,
    /** Was jetzt eingestellt ist. Danach ist der Vorschlag wieder leer. */
    take() {
      const { values } = draft.content.settings;
      draft.content = emptyProposal(MODEL);
      setting.sync();
      return Object.keys(values);
    },
  };
}
/** Tippt in das Suchfeld über den Reglern. @returns {HTMLElement[]} die Treffer */
function look(words, host = document.querySelector(".w-left")) {
  const search = host.querySelector('input[type="search"]');
  search.value = words;
  say(search, "input");
  return [...host.querySelectorAll(".w-found .w-row")];
}
const titleOf = (row) => row.firstElementChild.textContent;

// ---- Beide Seiten -----------------------------------------------------------------------------------------------------------------------------------------

test("der Rechner stellt auf dieser Prüfseite alles, was das Modell ihm gibt", async () => {
  const { values } = await calculator();
  assert.deepEqual(Object.keys(values).sort(), [...names.keys()].sort());
});

test("jeden Regler und jedes Szenario des Rechners hat auch der Arbeitsplatz, unter demselben Namen", async () => {
  const { values, scenarios } = await calculator();
  const { host, levers, take } = await openLevers();
  const lost = [];
  for (const id of Object.keys(values)) {
    const name = names.get(id);
    if (id in parameters) {
      const rows = look(name, host);
      (rows.find((row) => name.startsWith(titleOf(row))) ?? rows[0])?.click();
      await settled();
      if (rows.length) move(handleHere());
    } else {
      const card = [...host.querySelectorAll("details.annahme")].find((one) => one.querySelector(".karte-name").textContent === name);
      if (card) move(handlesIn(card)[0]);
    }
    if (!take().includes(id)) lost.push(name);
  }
  assert.deepEqual(lost, [], "Das lässt sich im Rechner stellen, am Arbeitsplatz unter diesem Namen aber nicht");
  assert.deepEqual(
    [...levers.cards, ...levers.inside].filter((id) => !(id in values)),
    [],
    "Das kennt nur der Arbeitsplatz",
  );
  const [switcher] = host.querySelectorAll(".w-box .p-switcher");
  assert.deepEqual(
    [...switcher.querySelectorAll("button")].map((one) => one.textContent),
    scenarios,
  );
});

test("was niemand beschliessen kann, ist am Arbeitsplatz eine Annahme und keine Massnahme, so wie im Modell", async () => {
  const { isMeasure } = await loadLevers();
  const wrong = Object.keys(parameters).filter((id) => isMeasure(id) !== parameters[id].measure);
  assert.deepEqual(
    wrong.map((id) => names.get(id)),
    [],
  );
});

test("eine Variante mit allem, was der Rechner stellen kann, kommt ganz am Arbeitsplatz an und mit «Selbst weiterrechnen» ganz zurück", async () => {
  const { values } = await calculator();
  const levers = await loadLevers();
  const { dropped, ...settings } = fitting(levers, { scenario: "base", values });
  assert.equal(dropped, 0);
  const content = proposalFrom(levers, MODEL, settings);
  assert.deepEqual(content.settings, { scenario: "base", values });
  const back = settingsIn(new URL(calculatorAddress({ levers: {} }, content), location.href).hash);
  assert.deepEqual([back.values, back.dropped], [values, []]);
});

// ---- Am ganzen Arbeitsplatz, wie eine Person ------------------------------------------------------------------------------------------------------------

const LATER = "immigration_after_2055";
const inAccount = async () => (await call("GET", `/documents/${FIRST}`)).draft;
const isSaved = () => until(() => document.querySelector(".a-saved").textContent === T["stand.gespeichert"], "Es wird nicht gespeichert");
async function openDesk() {
  document.body.replaceChildren();
  screen.isWide = true;
  await open(`#${FIRST}`);
  await until(() => document.querySelector(".w-desk"), "Die Regler laden nicht");
  look("Zuwanderung"); // das erste Suchen lädt die Alltagswörter
  await until(() => look("Zuwanderung").length, "Das Alltagswort findet nichts");
}
/** Zeigt die Seite genau diesen Regler, auf der Karte eines anderen? Dann steht der Fokus in seiner Zeile, und sie ist umrandet. */
function isAt(id) {
  const row = document.activeElement.closest(".w-here");
  const { support_year: year } = parameters[id].slider;
  return row !== null && (year ? row.querySelector(".regler-jahr").value === String(year) : row.dataset.einstellung === id);
}
/** Sucht über den Reglern und nimmt den ersten Treffer. */
async function goTo(words) {
  look(words)[0].click();
  await settled();
  say(document.activeElement.closest("details.karte"), "toggle"); // Chrome meldet erst jetzt, dass die Karte aufging
}

test("«Zuwanderung nach 2055» suchen und stellen: eine eigene Annahme, auf der Karte der amtlichen Reihe, und eine Notiz dort merkt es", async () => {
  await openDesk();
  assert.deepEqual(look("Zuwanderung").map(titleOf), ["Einwanderungen pro Jahr", "Einwanderungen pro Jahr nach 2055"]);
  await goTo("Zuwanderung nach 2055");
  const card = document.querySelector('.w-used .w-lever[data-lever="immigration"]');
  assert.ok(card.contains(document.activeElement) && isAt(LATER));
  card.querySelector(".r-note").click();
  type(document.activeElement, "Vielleicht zu hoch.");
  document.activeElement.blur();

  await goTo("Zuwanderung nach 2055");
  move(handleHere());
  await isSaved();
  const { settings, steps } = await inAccount();
  assert.deepEqual([Object.keys(settings.values), steps], [[LATER], []], "daraus wird keine Massnahme");
  assert.equal(card.previousElementSibling.textContent, T["gruppe.annahmen"]);
  assert.equal(column().querySelector("h2").textContent, T["spalte.eigene"]);
  assert.match(column().textContent, /Einwanderungen pro Jahr nach 2055[^.]*: 300’000 statt 165’000/);
  const news = await until(() => document.querySelector(".w-papers .n-news")?.textContent, "Die Notiz merkt nichts davon");
  assert.ok(news.startsWith(N["seither.wert"].replace("{damals}", "165’000").replace("{heute}", "300’000 (2130)")), news);
  const isMarked = (row) => row.classList.contains("w-in");
  assert.deepEqual(look("Zuwanderung").map(isMarked), [true, true]);
  assert.deepEqual(look("Teuerung nach 2040").map(isMarked), [false]);
});

test("der Kasten «Womit das Modell weiterrechnet» hat dieselben Annahmen wie im Rechner, und jeder Knopf führt zu ihrem Griff", async () => {
  const { later } = await calculator();
  SAMPLE.result.runs.own = SAMPLE.result.runs.base;
  await openDesk();
  assert.ok(later.length > 0);
  assert.deepEqual(inBox(), later);
  const ids = laeufe.model.continuation.groups.flatMap(({ items }) => items.map(({ id }) => id));
  const buttons = [...document.querySelectorAll(".w-middle .weiterrechnen li button:last-child")];
  assert.deepEqual(
    buttons.map((one) => one.getAttribute("aria-label")),
    ids.map((id) => T["sehen.aendern_name"].replace("{name}", names.get(id))),
  );
  for (const [place, id] of ids.entries()) {
    buttons[place].click();
    await settled();
    assert.ok(parameters[id].continues === null || isAt(id), names.get(id));
    move(handleHere());
  }
  await isSaved();
  const { settings, steps } = await inAccount();
  assert.deepEqual([Object.keys(settings.values).sort(), steps], [ids.toSorted(), []]);
  inHead(T["darstellung.bild"]).click();
  const shown = () => document.querySelector(".a-desk").textContent;
  await until(() => shown().includes("Mit den eigenen Annahmen von"), "Die Begründung nennt die eigenen Annahmen nicht");
  assert.deepEqual(
    ids.filter((id) => !shown().includes(names.get(id))),
    [],
  );
});

test("Strg K führt zur selben Zeile", async () => {
  await openDesk();
  hit("k", { ctrlKey: true, target: document.body });
  const input = document.querySelector(".f-dialog input");
  input.value = "Einwanderungen nach 2055";
  say(input, "input");
  assert.equal(document.querySelector(".f-hit .f-title").textContent, names.get(LATER));
  hit("Enter", { target: input });
  await settled();
  assert.ok(isAt(LATER));
});

test("gilt eine Einstellung eines Topfs gerade nicht, führt die Suche dorthin, wo man sie einschaltet", async () => {
  await openDesk();
  const [payer, share] = ["birth_capital_financed_by_ahv", "birth_capital_in_federal_base"];
  await goTo(names.get(share));
  assert.ok(isAt(share));
  await goTo(names.get(payer));
  assert.ok(isAt(payer));
  move(handleHere()); // jetzt zahlt der Bund die Einlagen, und seinen Beitrag darauf gibt es nicht mehr
  await goTo(names.get(share));
  assert.ok(isAt(payer));
});
