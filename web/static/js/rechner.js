// Seite «Selbst rechnen»: Grafik, Kennzahlen und Einstellungen stehen links (auf dem Handy oben) fest, rechts die
// Annahmen-Karten (karten.js). Der Rechner lädt beim Öffnen im Hintergrund; jede Bewegung eines Reglers rechnet das
// Modell neu. Diese Datei rechnet keine AHV-Grösse: Sie sammelt Einstellungen, gibt sie dem Rechenkern und zeigt,
// was das Modell zurückgibt (Zahlen je Jahr und die Jahre, die es daraus abliest).

import {
  backSeries,
  bsvLines,
  bsvNotes,
  bsvSummary,
  axisTitle,
  belowZeroNote,
  usedUpMarks,
  contentChoices,
  continuationBox,
  fixedNotes,
  hasBsv,
  modelLine,
  observedSeries,
  isGap,
  openWoherAt,
  overlayToggle,
  pastNotes,
  pastSummary,
  pointAt,
  readingText,
  sourceLine,
  zones,
} from "./abbildungen.js";
import { assumptionShort, describeSettings, idOfSetting, isOfficial, scenarioNumber, settingGroups, settingName, settingText, startsAtMeasured, startText } from "./beschreibung.js";
import { assumptionOf, hasValue, isAssumption, isTarget, readSettings, settingNumber, unfitting, writeSettings } from "./einstellung.js";
import { formatNumber, formatQuantity } from "./format.js";
import { bandNote, bandToggle, hasBand, withBand } from "./bandbreite.js";
import { fanFacts, fanNote, fanToggle, hasFan, ownFanControl, withFan, withOwnFan } from "./faecher.js";
import { figure, ownImageSource, toggle } from "./grafik.js";
import { createCards, PARTNERS } from "./karten.js";
import { clear, el, formatParameter, hundertProzent, laeufe, loadJson, numberButton, root, scrollToPart, stand, start, startInfo, t, texts, valueAt } from "./kern.js";
import { createNeedBox } from "./bedarf.js";
import { createRuns } from "./lauf.js";
import { colourClass, createSolutions } from "./varianten.js";
import { Rechenkern } from "./rechenkern.js";
import { fold, matches } from "./suchlogik.js";
import { createPots, paidByAhv, paidInYear, showPot } from "./toepfe.js";
import { assumptionBehind, createUncertain, droppedTitles, overlapNotes } from "./unsicher.js";
import { createPrepared } from "./vorab.js";
import { choiceSelect, describe, effectTable, LEVEL } from "./wirkung.js";
import { currentRange, firstYear, flag, initRange, lastYear, onRange, rangeControl, rangeQuery, setRange, SHORT_RANGE } from "./zeitraum.js";
import { enoughSentence, gapSentence } from "./reicht.js";
import { tableYears } from "./zeitreihen.js";

const SELF_TEST_LIMIT = 1e-9; // grösste erlaubte relative Abweichung von den veröffentlichten Zahlen
// result ist der letzte Lauf auf dem Bildschirm, resultOf seine Einstellung (settingId); needResult der Finanzierungsbedarf dazu.
const state = { scenario: "base", values: {}, column: "fund_ratio", result: null, resultOf: null, needResult: null, ready: false, effects: null, effectsFailed: false, effectChoice: LEVEL, effectReal: true, effectsOpen: null };
let preparedResult = async () => null; // das vorgerechnete Ergebnis zu einer Einstellung (vorab.js)
const cards = new Map(); // Parameter -> Karte { node, draw }
let annahmen = null;
let withoutEffect = new Set(); // Regler, die allein verstellt keine Zahl der Seite ändern
let kern = null;
let frame = null;
let timer = null;
let starting = false;
let effectsTimer = null;
let effectsToken = 0;
let levers = {}; // Hebel mit eigenen Einstellungen (regler.json): Betrag -> { suggestion, parameters }
const nodes = {};

const scenarioValue = (id, scenario = state.scenario) => scenarioNumber(annahmen, id, scenario);

// --- Adresse (Einstellung teilen) -------------------------------------------------------------

function readAddress() {
  const read = readSettings(annahmen, laeufe.model.official, location.hash);
  state.scenario = read.scenario;
  // Eine Zahl, mit der das Szenario in jedem Jahr rechnet, ist keine Einstellung (sonst stünde da «66 % statt 66 %»).
  state.values = Object.fromEntries(Object.entries(read.values).filter(([id, setting]) => !isOfficial(annahmen, id, state.scenario, setting)));
  state.linkVersion = read.version;
  state.linkDropped = read.dropped;
  state.linkScenario = read.unknownScenario;
}

// Die Einstellung, für die ein Fächer der Monte-Carlo-Simulation gilt (faecher.js): Ausgangsszenario und Reglerwerte.
const currentSetting = () => ({ based_on: state.scenario, values: { ...state.values } });
// Eine Einstellung als Text zum Vergleichen; ein Wert, der dem Szenario gleicht, zählt nicht (readAddress lässt ihn auch weg).
const settingId = (scenario, values) => idOfSetting(annahmen, scenario, values);
const hasSettings = () => Object.keys(state.values).length > 0;
// Welche Antwort des Modells noch gilt, und die letzte Einstellung, mit der es rechnen konnte (lauf.js).
const runs = createRuns({ core: () => kern, now: () => ({ scenario: state.scenario, values: state.values, need: nodes.need.choice() }), idOf: settingId });

function writeAddress() {
  const hash = writeSettings(annahmen, state.scenario, state.values, stand.version, rangeQuery);
  history.replaceState(null, "", hash ? `#${hash}` : location.pathname + location.search);
}

// --- Karten --------------------------------------------------------------------------------------

function cardFor(id) {
  if (!cards.has(id)) cards.set(id, cardApi.build(id));
  return cards.get(id);
}

// Zeigt die Karte eines Parameters: öffnet ihre Gruppe, klappt sie auf, rollt hin und setzt den Fokus darauf. Gibt die Karte zurück.
function showCard(id) {
  const target = annahmen.parameters[id]?.slider?.offered ? mergedInto(id) : null;
  if (!target) return null;
  document.querySelector(".alle-annahmen")?.setAttribute("open", "");
  const group = document.querySelector(`[data-gruppe-hat~="${target}"]`);
  if (group) {
    group.open = true;
    group.dispatchEvent(new Event("toggle"));
  }
  const node = document.getElementById(`r-${target}`) ?? nodes.openAll?.(target);
  if (!node) return null;
  node.open = true;
  node.hidden = false;
  scrollToPart(node);
  node.querySelector("summary").focus({ preventScroll: true });
  return node;
}

// Zeigt ein Link auf eine Karte, kommt oberhalb danach noch sein Ergebnis dazu, bei einem Topf samt Grafik. Auf dem Handy steht alles
// untereinander, die Karte rutschte dort aus dem Bild. Zeigt er auf die Grafik eines Topfs, gibt es sie erst mit dem Ergebnis. Darum zeigt die
// Seite ihr Ziel nach jeder Änderung der Höhe wieder, bis jemand sie bedient.
const stacked = matchMedia("(max-width: 63.99rem)"); // Ergebnis und Regler untereinander (site.css)
function keepInView(show) {
  const watch = new ResizeObserver(show);
  const hands = ["pointerdown", "touchstart", "wheel", "keydown"];
  const stop = () => {
    watch.disconnect();
    for (const name of hands) removeEventListener(name, stop, true);
  };
  for (const name of hands) addEventListener(name, stop, true);
  // Der Kasten der Töpfe zählt für sich: Ist die andere Spalte länger, ändert ihre Grafik die Höhe des Ganzen nicht.
  for (const part of document.querySelectorAll("#rechner, #rechner .toepfe")) watch.observe(part);
}
// Was ein Link nennt: die Karte eines Reglers («regler=») und die Grafik eines Topfs («topf=»).
function askedFor(hash) {
  const query = new URLSearchParams(hash.slice(1));
  return { named: query.get("regler"), pot: query.get("topf") };
}

// Eine Fortsetzung (Wert nach dem Horizont) hat keine eigene Karte, sondern steht in der Karte der amtlichen Reihe.
function mergedInto(id) {
  const parent = Object.keys(annahmen.parameters).find((key) => annahmen.parameters[key].continued_by === id && annahmen.parameters[key].slider?.offered);
  return parent ?? id;
}

// Die reale Rendite eines Topfs rechnet das Modell (vor dem ersten Lauf: der Wert des Basisfalls aus dem Bau); null, solange es
// eine neue Einstellung noch nicht gerechnet hat.
function realReturn(pot, defaults) {
  if (state.result) return state.result.pots.real_return[pot];
  const changed = ["nominal_return", "inflation", "cost_rate"].some((part) => `${pot}_${part}` in state.values);
  return changed ? null : defaults[pot];
}

let cardApi = null;
let saved = null; // «Meine Varianten» (varianten.js)

// --- Gruppen der Karten ---------------------------------------------------------------------------

function cardGroup(id, parameterIds, open) {
  const years = {
    jahr: laeufe.model.reform_start,
    letztes_jahr: laeufe.model.last_year,
    horizont_bfs: annahmen.parameters.total_fertility_rate.horizon,
    horizont_bsv: annahmen.parameters.inflation.horizon,
  };
  const body = el("div", {});
  const group = el(
    "details",
    { class: `reglergruppe${id === "wichtig" ? " wichtig" : ""}`, open, id: `gruppe-${id}`, dataset: { gruppeHat: parameterIds.join(" ") } },
    el("summary", {}, t(`rechner.gruppe.${id}`)),
    el("p", { class: "gruppen-text" }, t(`rechner.gruppe.${id}.text`, years)),
    body,
  );
  let built = false;
  const fill = () => {
    if (built) return;
    built = true;
    body.append(...parameterIds.map((key) => cardFor(key).node));
    parameterIds.forEach((key) => cardFor(key).draw(true));
  };
  group.addEventListener("toggle", () => group.open && fill());
  if (open) fill();
  return group;
}

// Alle übrigen Regler des Modells; die Karten entstehen erst beim Öffnen.
function allCardsGroup(featured) {
  const continued = new Set(Object.values(annahmen.parameters).filter((p) => p.slider?.offered && p.continued_by).map((p) => p.continued_by));
  const others = Object.keys(annahmen.parameters).filter((id) => annahmen.parameters[id].slider?.offered && !featured.has(id) && !continued.has(id));
  const list = el("div", {});
  const search = el("input", { type: "search", "aria-label": t("rechner.suche"), placeholder: t("rechner.suche") });
  const elsewhere = el("p", { class: "gruppen-text", role: "status" });
  const group = el(
    "details",
    { class: "reglergruppe", id: "alle", dataset: { gruppeHat: others.join(" ") } },
    el("summary", {}, `${t("rechner.gruppe.alle")} (${others.length})`),
    el("p", { class: "gruppen-text" }, t("rechner.gruppe.alle.text")),
    el("p", { class: "gruppen-text" }, search),
    elsewhere,
    list,
  );
  let built = false;
  const fill = () => {
    if (built) return;
    built = true;
    list.append(...others.map((key) => cardFor(key).node));
    others.forEach((key) => cardFor(key).draw(true));
  };
  group.addEventListener("toggle", () => group.open && fill());
  nodes.openAll = (id) => {
    group.open = true;
    fill();
    return document.getElementById(`r-${id}`);
  };
  // «Rentenalter» findet «Referenzalter»: dieselben Alltagswörter wie in der Suche der ganzen Seite, geladen, sobald jemand hier sucht.
  let everyday = null;
  search.addEventListener("focus", async () => {
    everyday ??= (await loadJson("gruppen").catch(() => null))?.everyday_words ?? null;
    if (search.value) filter();
  });
  search.addEventListener("input", () => filter());
  function filter() {
    const wanted = search.value.trim();
    const found = (id) => matches(fold(`${annahmen.parameters[id].label} ${id}`), wanted, everyday ?? {});
    for (const id of others) {
      const node = document.getElementById(`r-${id}`);
      if (node) node.hidden = Boolean(wanted) && !found(id);
    }
    // Die Regler der Gruppen oben stehen nicht in dieser Liste: Ein Klick führt hin.
    const above = wanted ? [...featured].filter(found) : [];
    clear(elsewhere).append(
      ...(above.length ? [`${t("rechner.suche_oben")} `, ...above.flatMap((id, i) => [i ? ", " : "", el("button", { type: "button", class: "link-knopf", onclick: () => showCard(id) }, annahmen.parameters[id].label)])] : []),
      wanted && !above.length && !others.some(found) ? t("rechner.suche_nichts") : "",
    );
  }
  nodes.showChangedSliders = () => {
    if (location.hash === "#alle" || others.some((id) => id in state.values)) {
      group.open = true;
      fill();
    }
  };
  return group;
}

// --- Kennzahlen -------------------------------------------------------------------------------------

// Eine Kennzahl: ohne Einstellung der Wert des Szenarios; mit Einstellung ihr Wert und darunter der ohne. Solange es das
// Ergebnis einer Einstellung noch nicht gibt, steht «…» da und nie der Wert des Szenarios als wäre er das Ergebnis.
function tile(title, own, official, note = null) {
  const waiting = own === null && hasSettings();
  return el(
    "li",
    { class: "kachel gross" },
    el("p", { class: "kachel-titel" }, title),
    waiting ? el("p", { class: "kachel-wert wartet" }, el("span", { "aria-hidden": "true" }, "…"), el("span", { class: "nur-vorlesen" }, t("rechner.kachel_wartet"))) : el("p", { class: "kachel-wert" }, own ?? official),
    note && !waiting ? el("p", { class: "kachel-zusatz" }, note) : null,
    own || waiting ? el("p", { class: "kachel-zusatz" }, `${t("rechner.ausgangslage")}: `, official) : null,
  );
}

function landmarkTile(name) {
  const text = (year) => (year === null ? t("zahl.nie", { jahr: laeufe.model.last_year }) : String(year));
  // Gross steht nur «nie»; bis wann das gilt, steht darunter (auf dem Handy ist die Kachel schmal).
  const shown = (state.result ?? laeufe.runs[state.scenario]).landmarks[name];
  const never = shown === null && (state.result || !hasSettings());
  // «Nie» gilt nur, solange auch Geld angelegt ist (Entscheid D-2.1). Sonst steht das Jahr, ab dem nichts mehr angelegt ist.
  const borrowing = name === "fund_used_up_first" ? (state.result ?? laeufe.runs[state.scenario]).landmarks.fund_debt_interest_first : null;
  const big = never ? t(borrowing === null ? "rechner.kachel_nie" : "rechner.kachel_nie_ganz") : text(shown);
  const own = state.result ? numberButton(big, `m|${name}|eigen`, { run: state.result }) : null;
  const plain = numberButton(hasSettings() ? text(laeufe.runs[state.scenario].landmarks[name]) : big, `m|${name}|${state.scenario}`);
  const note = borrowing !== null ? t("rechner.kachel_nichts_angelegt", { jahr: borrowing }) : never ? t("rechner.kachel_nie_bis", { jahr: laeufe.model.last_year }) : null;
  return tile(t(`kachel.${name}`), own, plain, note);
}

function quantityPoints(column, year) {
  const point = pointAt(column, year, state.scenario);
  const own = state.result && !point.observed ? pointAt(column, year, "eigen", state.result) : null;
  return { point, own };
}

function quantityTile(column, year) {
  const unit = laeufe.quantities[column].unit;
  const show = (point) => {
    const shown = formatQuantity(point.value, unit, texts);
    return point.spec && point.value !== null ? numberButton(shown, point.spec, point.extra) : shown;
  };
  const { point, own } = quantityPoints(column, year);
  const { value } = own ?? point;
  // Eine Jahresausgabe ist der Richtwert im Gesetz (Art. 107 Abs. 3 AHVG). Ohne ihn sagt eine Zahl wie 332 % nicht, ob das viel ist.
  // Die Linie zählt das Darlehen an die IV mit. Darum kann hier noch etwas stehen, obwohl ohne das Darlehen nichts mehr da ist (Entscheid
  // D-2.1). Entscheidend ist dieses Jahr: Ein Fonds, der sich nach einer Reform erholt, hat wieder Geld.
  const run = own ? state.result : laeufe.runs[state.scenario];
  const onlyLoan = value >= 0 && valueAt(run.yearly.fund_excl_iv_debt, year) <= 0;
  const note = t(onlyLoan ? "rechner.kachel_nur_darlehen" : value < 0 ? "rechner.kachel_unter_null" : value > 100 ? "rechner.kachel_ueber_richtwert" : "rechner.kachel_einheit");
  return tile(t(`kachel.${column}`, { jahr: year }), own ? show(own) : null, show(point), note);
}

function renderTiles() {
  // Die zweite Kachel folgt dem Ende des Zeitraums; endet er schon 2040, bleibt es bei 2070 statt zweimal 2040.
  const first = laeufe.model.last_year_of_bsv_comparison;
  const end = currentRange().bis;
  clear(nodes.tiles).append(landmarkTile("fund_used_up_first"), quantityTile("fund_ratio", first), quantityTile("fund_ratio", end === first ? SHORT_RANGE : end));
}

// --- Ihre Einstellungen -------------------------------------------------------------------------------

// Die Sätze eines Schilds stehen in beschreibung.js: Name, Werte und wovon sie abweichen; dazu der Schalter «Start beim Messwert»
// einer Entwicklung (Entscheid Q-2.12, Punkt 6), wo er etwas sagt.
const chipText = (id) => (isAssumption(id) ? assumptionShort(annahmen, id) : settingText(annahmen, id, state.values[id], state.scenario));
const startChip = (id) => startText(annahmen, id, state.values[id], state.scenario);

// Der Schalter ist eine eigene Einstellung: Das Kreuz am Chip stellt ihn zurück, ohne den Wert des Reglers anzufassen.
function resetStart(id) {
  const setting = state.values[id];
  if (!hasValue(setting)) return change(id, null, true);
  const next = { ...setting };
  if (startsAtMeasured(setting)) next.from_measured = false;
  else delete next.from_measured;
  change(id, next, true);
}

// Hebel, deren Wirkung auf die AHV erst nach 2070 beginnt (Auszahlung in der Vorgabe ab dem Referenzalter des ersten Jahrgangs, 2095).
const LATE_LEVERS = ["birth_capital_amount", "solidarity_fund_amount"];
const LATE_HINTS = { ahv: "rechner.spaet_hinweis_ahv", bund: "rechner.spaet_hinweis_bund", el: "rechner.spaet_hinweis_el", beide: "rechner.spaet_hinweis_beide" };

// Hebel auf die Ausgaben der AHV: Der Bund zahlt einen festen Anteil der Ausgaben, spart oder zahlt also mit.
const SPENDING_LEVERS = ["full_pension_contribution_years", "credit_effect_factor", "couple_pension_cap_factor", "pension_index_wage_weight", "thirteenth_pension_twelfths", "reference_age_men", "reference_age_women", "reference_age_pass_through", "early_withdrawal_minimum_age_shift"];

// Zahlt die AHV die Einlagen in einen Topf und zählt das Gesetz sie zu ihren Ausgaben, trägt der Bund auch davon seinen Anteil.
const federalPaysPots = () => {
  const value = (id) => (id in state.values ? settingNumber(state.values[id]) : scenarioValue(id));
  return LATE_LEVERS.some((id) => value(id) > 0 && value(id.replace(/_amount$/, "_financed_by_ahv")) === 1 && value(id.replace(/_amount$/, "_in_federal_base")) === 1);
};

function federalHint() {
  const share = formatParameter(annahmen.parameters.federal_contribution_rate, scenarioValue("federal_contribution_rate"));
  return el("p", { class: "klein hinweis-bund" }, t("rechner.bund_hinweis", { anteil: share }));
}

// Wer die Einlagen in die eingeschalteten Töpfe zahlt, steht in der Einstellung selbst, auch bevor das Modell gerechnet hat.
function lateHint() {
  const levers = LATE_LEVERS.filter((id) => settingNumber(state.values[id] ?? 0) > 0);
  if (!levers.length) return [];
  const value = (id) => (id in state.values ? settingNumber(state.values[id]) : scenarioValue(id));
  const payers = levers.map((id) => value(id.replace(/_amount$/, "_financed_by_ahv"))); // 1 AHV, 0 Bund, 2 Bund und Kantone
  const paidByAhv = payers.filter((payer) => payer === 1).length;
  const payer = paidByAhv === levers.length ? "ahv" : paidByAhv ? "beide" : payers.includes(2) ? "el" : "bund";
  const show = el("button", { type: "button", class: "link-knopf", onclick: () => setRange(firstYear(), lastYear()) }, t("rechner.spaet_zeigen"));
  return el("p", { class: "klein hinweis-spaet" }, t(LATE_HINTS[payer]), " ", currentRange().bis < lastYear() ? show : "");
}

// Über den Kennzahlen: was eingestellt ist, je Einstellung ein Schild mit Kreuz.
function renderChips() {
  const ids = Object.keys(state.values);
  const scenario = t(`lauf.${state.scenario}`);
  nodes.heading.textContent = t(ids.length ? "rechner.titel_mit" : "rechner.titel_ohne");
  clear(nodes.chips);
  if (!ids.length) {
    nodes.chips.append(el("p", { class: "klein" }, t("rechner.keine_abweichung", { szenario: scenario })));
    return;
  }
  // Eine Einstellung auf dem Wert des Szenarios (sie steht in manchen Links) ändert nichts und bekommt kein Schild.
  const chips = describeSettings(annahmen, state.values, state.scenario).map(({ id, ids: parts, text, short, start: isStart }) => ({
    text: short ?? text,
    full: short ? text : null,
    name: isStart ? t("rechner.chip_start_name", { name: annahmen.parameters[id].label }) : settingName(annahmen, id),
    reset: isStart ? () => resetStart(id) : () => parts.forEach((part) => change(part, null, true)),
  }));
  nodes.chips.append(
    el(
      "ul",
      { class: "chips" },
      chips.map((chip) =>
        el(
          "li",
          { class: "chip" },
          el("span", { title: chip.full }, chip.text),
          el("button", { type: "button", class: "chip-kreuz", "aria-label": t("rechner.chip_zurueck", { name: chip.name }), title: t("rechner.regler_zurueck"), onclick: chip.reset }, "×"),
        ),
      ),
    ),
  );
}

// Unter der Grafik: was man mit der Einstellung tun kann und was man zu ihr wissen muss.
function renderSettings() {
  renderChips();
  markExample();
  clear(nodes.settings);
  if (!hasSettings()) return;
  nodes.settings.append(
    el(
      "div",
      { class: "einstellungen-knoepfe" },
      el("button", { type: "button", class: "knopf-leise", onclick: resetAll }, t("rechner.zuruecksetzen")),
      el("button", { type: "button", class: "knopf-leise", onclick: copyLink }, t("rechner.link_kopieren")),
      state.ready ? el("button", { type: "button", class: "knopf-leise", title: t("rechner.szenariodatei_text"), onclick: saveScenarioFile }, t("rechner.szenariodatei")) : null,
    ),
    lateHint(),
    ...overlapNotes(annahmen, state.values).map((text) => el("p", { class: "klein hinweis-ueberschneidung" }, text)),
    ...((SPENDING_LEVERS.some((id) => id in state.values) || federalPaysPots()) && !("federal_contribution_rate" in state.values) ? [federalHint()] : []),
  );
}

// Der Knopf des Beispiels, dessen Werte gerade eingestellt sind, ist hervorgehoben.
function markExample() {
  const now = settingId(state.scenario, state.values);
  for (const link of document.querySelectorAll(".fragen-knoepfe a")) {
    const read = readSettings(annahmen, laeufe.model.official, link.hash);
    if (settingId(read.scenario, read.values) === now) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
}

async function copyLink() {
  writeAddress();
  try {
    await navigator.clipboard.writeText(location.href);
    nodes.linkNote.textContent = t("rechner.link_kopiert");
  } catch {
    nodes.linkNote.textContent = t("rechner.link_manuell", { link: location.href });
  }
}

function showVersionNote() {
  const dropped = state.linkDropped ?? [];
  const misfits = unfitting(annahmen, state.scenario, Object.fromEntries(dropped.map((id) => [id, null])));
  const names = (ids) => ids.map((id) => `«${settingName(annahmen, id)}»`).join(", ");
  const unknown = dropped.filter((id) => !misfits.includes(id));
  const notes = [
    state.linkScenario ? t("rechner.link_szenario", { szenario: t("lauf.base") }) : null,
    unknown.length ? t("rechner.link_weggelassen", { namen: names(unknown) }) : null,
    misfits.length ? t("unsicher.weggefallen", { namen: names(misfits) }) : null,
    state.linkVersion && state.linkVersion !== stand.version ? t("rechner.link_version", { alt: state.linkVersion, neu: stand.version }) : null,
    state.fallen ? t("unsicher.weggefallen", { namen: state.fallen }) : null,
  ].filter(Boolean);
  nodes.versionNote.hidden = !notes.length;
  nodes.versionNote.textContent = notes.join(" ");
}

function showProblem(answer) {
  clear(nodes.problem);
  if (!answer) return;
  const lines = answer.problems
    ? answer.problems.map((problem) => t(`problem.${problem.code}`, { ...problem, parameter: settingName(annahmen, problem.parameter) }))
    : [answer.message];
  nodes.problem.append(
    el(
      "div",
      { class: "meldung", role: "alert" },
      el("p", {}, t("rechner.abbruch")),
      el("details", {}, el("summary", {}, t("rechner.abbruch_details")), el("p", {}, t("rechner.modell_stoppt")), el("ul", {}, lines.map((line) => el("li", {}, line)))),
    ),
  );
}

async function saveScenarioFile() {
  const answer = await kern.szenariodatei(state.scenario, { ...state.values });
  if (!answer.ok) {
    showProblem(answer);
    return;
  }
  const address = URL.createObjectURL(new Blob([answer.file], { type: "application/yaml" }));
  const link = el("a", { href: address, download: answer.name });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(address);
}

function renderNeed() {
  nodes.need.update(hasSettings() || !nodes.need.isDefault() ? state.needResult : laeufe.runs[state.scenario].financing_need);
  renderSentences();
}

// «Reicht das?» und die Finanzierungslücke, beide aus dem Lauf selbst.
function renderSentences() {
  const { start: from, year: to } = nodes.need.choice();
  // Solange das Modell eine eigene Einstellung noch nicht gerechnet hat, steht hier nichts statt der Zahlen des Szenarios.
  const run = state.result ?? (hasSettings() ? null : laeufe.runs[state.scenario]);
  clear(nodes.gap).append(run ? (gapSentence(run.yearly, [from, to], state.column, nodes.showColumn) ?? "") : "");
  clear(nodes.enough).append(enoughSentence(state.result, state.values) ?? "");
}

// Blass steht, was noch zur vorigen Einstellung gehört.
function fade(...pale) {
  for (const part of [nodes.column, nodes.deeper, nodes.need.node]) part.classList.toggle("rechnet", pale.includes(part));
}

// Was der Lauf selbst zeigt. Beim Ziehen geht es mit.
function renderRun() {
  nodes.refreshFigure();
  nodes.pots.update(state.result);
  clear(nodes.potPayments).append(paidByAhv(state.result, currentRange().bis) ?? "");
  renderTiles();
  renderStartNotes();
  renderSentences();
  for (const card of cards.values()) card.draw();
}

function render() {
  fade();
  renderRun();
  renderNeed();
  renderSettings();
  showVersionNote();
}

// --- Wirkung je Einstellung (Entscheid L-3.5) ----------------------------------------------------------------

// Eine Einstellung hat sich geändert: Die Zahlen der Wirkung gelten nicht mehr und laufen nicht mehr ein.
function invalidateEffects() {
  effectsToken += 1;
  clearTimeout(effectsTimer);
  state.effects = null;
  state.effectsFailed = false;
  renderEffects();
}

// Nach dem Lauf der Einstellung: kurz warten, dann rechnet das Modell jeden Hebel allein (ein Lauf je Schritt, damit
// der Rechner dazwischen frei bleibt) und liefert die Tabelle.
function scheduleEffects() {
  invalidateEffects();
  if (!state.ready || !Object.keys(state.values).length) return;
  const token = effectsToken;
  effectsTimer = setTimeout(() => runEffects(token), 400);
}

// Die Grafik zeigt eine andere Grösse: Der Stand «ohne» und «mit» wechselt mit; die Läufe hat das Modell schon.
function followFigure() {
  if (!state.effects || state.effects.quantity === state.column) return;
  effectsToken += 1;
  runEffects(effectsToken);
}

// Die Jahre der Wirkungstabellen: der Zeitraum der Grafik, vorn das erste Jahr mit einer Wirkung (zeitreihen.js).
// Auf dem Handy eine Spalte weniger, damit die Tabelle ohne Schieben passt.
const phone = matchMedia("(max-width: 40rem)");
const effectYears = (since) => tableYears(currentRange(), since, { first: laeufe.model.first_projection_year, standard: { von: laeufe.model.base_year, bis: SHORT_RANGE } }, phone.matches ? 4 : 5);

async function runEffects(token) {
  const request = { based_on: state.scenario, values: { ...state.values }, groups: settingGroups(annahmen, levers, state.values), quantity: state.column };
  let steps = 1;
  for (let step = 0; step < steps; step += 1) {
    const answer = await kern.wirkung({ ...request, step });
    if (token !== effectsToken) return;
    if (!answer.ok) return effectsDone(null);
    steps = answer.steps;
  }
  const answer = await kern.wirkung(request);
  if (token !== effectsToken) return;
  effectsDone(answer.ok ? answer.effects : null);
}

function effectsDone(effects) {
  state.effects = effects;
  state.effectsFailed = effects === null;
  const place = lastCard?.getBoundingClientRect();
  inPlace(
    () => {
      renderEffects();
      for (const card of cards.values()) card.draw();
    },
    place && place.bottom > 0 && place.top < innerHeight ? lastCard : null,
  );
}

// Unter den Kennzahlen: wie viel vom Start beim Messwert kommt (Entscheid Q-2.12, Punkt 6). Wer weniger Zuwanderung stellt und einen höheren Fonds
// sieht, zieht sonst den falschen Schluss. Was der Start allein ergibt, hat der Bau schon gerechnet (regler.json). Der Satz steht darum
// zugleich mit dem Ergebnis da. Was der eigene Wert allein ergibt, kommt mit der Wirkung je Einstellung; bis dahin steht das dort.
const START_POINTS = 1; // Punkte einer Jahresausgabe, ab denen der Start allein erwähnt wird
let measuredStart = {}; // Entwicklung -> Szenario -> Fonds im Vergleichsjahr mit dem Start allein
function startNotes() {
  const { effects } = state;
  const year = laeufe.model.last_year_of_bsv_comparison;
  const plain = valueAt(laeufe.runs[state.scenario].yearly.fund_ratio, year);
  const show = (value) => formatQuantity(value, laeufe.quantities.fund_ratio.unit, texts);
  // null: Die Wirkung liess sich nicht rechnen, oder sie gilt für eine andere Grösse der Grafik.
  const ownAlone = (id) => {
    if (!effects) return state.effectsFailed ? null : t("rechner.start_eigen_wartet");
    const level = effects.quantity === "fund_ratio" ? effects.levers.find((lever) => lever.id === id)?.level : null;
    return level ? t("rechner.start_eigen", { wert: show(level[effects.years.indexOf(year)]) }) : null;
  };
  return Object.entries(state.values).flatMap(([id, setting]) => {
    const begin = measuredStart[id]?.[state.scenario];
    const info = startInfo(id, annahmen, state.scenario);
    if (!info || begin === undefined || !hasValue(setting) || !startsAtMeasured(setting) || Math.abs(begin - plain) < START_POINTS) return [];
    const words = { jahr: year, name: info.name, basisjahr: info.year, gemessen: info.measured, szenario: info.official, start: show(begin), ohne: show(plain) };
    const own = ownAlone(id);
    return [el("p", {}, t("rechner.start_anteil", words), own === null ? "" : ` ${own}`)];
  });
}

function renderStartNotes() {
  const parts = startNotes();
  if (parts.map((part) => part.textContent).join("") === nodes.startNotes.textContent) return; // sonst läse ein Bildschirmleser ihn immer wieder vor
  clear(nodes.startNotes).append(...parts);
}

// Der Hebel «Start beim Messwert» einer Karte heisst «<Parameter>:measured_start» (web_export, effects).
function leverLabel(lever) {
  if (lever.id.endsWith(":measured_start")) return el("span", {}, startChip(lever.parameters[0]) ?? lever.id);
  return el("span", {}, lever.parameters.filter((id) => hasValue(state.values[id])).map((id) => chipText(id)).join("; "));
}

function renderEffects() {
  const box = nodes.effects;
  if (!box) return;
  renderStartNotes();
  clear(box);
  box.hidden = !Object.keys(state.values).length;
  if (box.hidden) return;
  const body = el("div", { class: "wirkung-inhalt" });
  if (!state.effects) {
    body.append(el("p", { class: "klein", role: "status" }, t(state.effectsFailed ? "wirkung.fehler" : "wirkung.gerechnet")));
  } else {
    const stock = state.effectChoice === LEVEL;
    const choice = choiceSelect(state.effectChoice, (name) => {
      state.effectChoice = name;
      renderEffects();
    });
    const prices = el(
      "select",
      { "aria-label": t("wirkung.preise") },
      el("option", { value: "real", selected: state.effectReal }, t("wirkung.preise_real")),
      el("option", { value: "nominal", selected: !state.effectReal }, t("wirkung.preise_nominal")),
    );
    prices.addEventListener("change", () => {
      state.effectReal = prices.value === "real";
      renderEffects();
      for (const card of cards.values()) card.draw();
    });
    const several = state.effects.levers.length > 1;
    body.append(
      el("div", { class: "wirkung-wahl" }, choice, stock ? null : prices),
      el("p", { class: "klein" }, describe(state.effects, state.effectChoice, state.effectReal), " ", t(stock ? "wirkung.einleitung_stand" : "wirkung.einleitung", { szenario: t(`lauf.${state.scenario}`) })),
      el("div", { class: "wirkung-tabellenfeld" }, effectTable(state.effects, state.effectChoice, state.effectReal, effectYears(state.effects.total.since), leverLabel, t(`lauf.${state.scenario}`))),
      several && !stock && !state.effects.together ? el("p", { class: "klein" }, t("wirkung.ohne_einzel")) : "",
      el("p", { class: "klein" }, several && !stock ? `${t("wirkung.zusammenwirken_text")} ` : "", el("a", { href: `${root}methode/f-unsicherheit.html#sec-wirkung-je-einstellung` }, t("wirkung.methode_link"))),
    );
  }
  const details = el("details", { class: "wirkung", open: state.effectsOpen ?? matchMedia("(min-width: 64rem)").matches }, el("summary", {}, t("wirkung.titel")), body);
  details.addEventListener("toggle", () => {
    state.effectsOpen = details.open;
  });
  box.append(details);
}

// --- Rechnen ----------------------------------------------------------------------------------

function setStatus(kind, text) {
  nodes.status.className = `rechner-status status-${kind}`;
  nodes.statusText.textContent = text;
}
// Vom ersten Augenblick einer Änderung an: «bereit» steht nie neben einem Ergebnis, das nicht zur Einstellung gehört.
function setBusy() {
  if (state.ready) setStatus("rechnet", t("rechner.status_rechnet"));
}

// Bevor das Modell geladen ist: das vorgerechnete Ergebnis, wenn es eines gibt, sonst keines (die Kennzahlen zeigen «…»).
async function showPrepared() {
  const wanted = settingId(state.scenario, state.values);
  const result = hasSettings() ? await preparedResult(state.scenario, state.values) : null;
  if (state.ready || wanted !== settingId(state.scenario, state.values)) return;
  state.result = result;
  state.resultOf = wanted;
  state.needResult = nodes.need.isDefault() ? (result?.financing_need ?? null) : null;
  render();
}

// Das Diagramm, an dem gerade gezogen wird, bleibt auf dem Bildschirm stehen. Oberhalb kommen Schilder und Sätze dazu oder fallen weg. Nicht
// jeder Browser gleicht das aus: Das Diagramm rutschte sonst unter dem Finger weg, und der Wert spränge mit.
let pulled = null;
let lastCard = null; // die zuletzt verstellte Karte; auch sie bleibt an ihrem Ort, wenn darüber ein Satz dazukommt
function inPlace(work, held = pulled) {
  const before = held?.getBoundingClientRect().top;
  work();
  const slipped = held ? held.getBoundingClientRect().top - before : 0;
  if (slipped) scrollBy({ top: slipped, behavior: "instant" });
}

// Ein Regler oder ein Punkt ist noch in Bewegung: Das Modell rechnet nur den Lauf selbst, so schnell es kann, und das Ergebnis geht mit.
// Finanzierungsbedarf und Wirkung je Einstellung folgen beim Loslassen (settle).
async function follow() {
  if (!state.ready) return;
  const answer = hasSettings() ? await runs.live() : { result: null, id: settingId(state.scenario, {}) };
  if (!answer) return;
  state.result = answer.result;
  state.resultOf = answer.id;
  inPlace(() => {
    fade(nodes.need.node);
    renderRun();
  });
}

// Der volle Lauf der Einstellung, die gerade dasteht.
async function calculate() {
  if (!state.ready) return showPrepared();
  if (!hasSettings()) {
    // Die Zahlen des Szenarios sind schon da. Nur ein eigenes Start- oder Zieljahr beim Finanzierungsbedarf braucht noch einen Lauf.
    runs.clear();
    state.result = null;
    state.resultOf = settingId(state.scenario, {});
    state.needResult = null;
    showProblem(null);
    invalidateEffects();
    render();
    saved.remember();
    if (nodes.need.isDefault()) return setStatus("bereit", t("rechner.status_bereit"));
  }
  setBusy();
  const answer = await runs.full();
  if (!answer) return; // Inzwischen steht etwas anderes da. Dessen Lauf folgt, bis dahin bleibt «rechnet» stehen.
  if (answer.ok) {
    state.result = hasSettings() ? answer.result : null;
    state.needResult = answer.result.financing_need;
    showProblem(null);
  } else {
    // Die letzte gültige Grafik bleibt stehen, und die Karten springen auf die letzten gültigen Werte zurück.
    const last = runs.lastValid();
    const same = last.scenario === state.scenario;
    state.values = same ? { ...last.values } : {};
    state.result = same ? last.result : null;
    state.needResult = same ? last.need : null;
    writeAddress();
    showProblem(answer);
  }
  state.resultOf = settingId(state.scenario, state.values);
  setStatus("bereit", t("rechner.status_bereit"));
  nodes.duration.textContent = t("rechner.dauer", { ms: formatNumber(answer.ms) });
  render();
  saved.remember();
  scheduleEffects();
}

// Ein anderes Szenario oder ein anderer Link: Das alte Ergebnis passt nicht mehr dazu, darum steht «…», bis das neue da ist.
function showOutdated() {
  state.result = null;
  state.resultOf = null;
  state.needResult = null;
  render();
  fade(nodes.column, nodes.deeper);
}

// Der volle Lauf kommt gleich. Was noch rechnet, gehört zu dem, was vorher dastand, und kommt nicht mehr auf den Bildschirm.
function schedule(delay = 0) {
  setBusy();
  runs.rest();
  clearTimeout(timer);
  timer = setTimeout(calculate, delay);
}

// Jede fertige Änderung der Einstellung geht hier durch.
function settled(delay = 0) {
  writeAddress();
  saved.moved();
  invalidateEffects();
  schedule(delay);
}

// Setzt oder löscht die Einstellung eines Parameters: Anzeige sofort, Lauf des Modells kurz danach (unter 0,1 s).
// live: Der Regler ist noch in Bewegung; dann läuft das Modell mit, und settle() rechnet beim Loslassen alles fertig.
function change(id, setting, redraw = false, live = false) {
  lastCard = cards.get(mergedInto(id))?.node ?? null;
  if (setting === null) delete state.values[id];
  else state.values[id] = setting;
  if (live) {
    const card = cards.get(mergedInto(id))?.node;
    pulled = card?.querySelector(".prognose-bild") ?? card ?? null;
    inPlace(() => {
      if (!runs.moving()) setBusy();
      runs.move();
      clearTimeout(timer);
      // Solange das Modell lädt, geht noch nichts mit: Dann gehört das ganze Ergebnis zur vorigen Einstellung.
      fade(nodes.need.node, ...(state.ready ? [] : [nodes.column, nodes.deeper]));
      for (const [key, card] of cards) if (key === id || key === mergedInto(id) || key === PARTNERS[id]) card.draw();
      renderChips();
      if (state.effects) invalidateEffects();
    });
    return follow();
  }
  apply((key) => redraw || key === id || key === mergedInto(id) || key === PARTNERS[id] || key === "unsicher", redraw);
}

// Alle anderen Annahmen auf einmal stellen (Entscheid L-3.6); die Regler bleiben, wie sie sind.
function setAssumptions(values) {
  for (const id of Object.keys(state.values)) if (isAssumption(id)) delete state.values[id];
  Object.assign(state.values, values);
  apply(() => true, true);
}

// Nach einer fertigen Änderung: Anzeige sofort, Lauf des Modells kurz danach. touched(key): Welche Karten sich ändern.
function apply(touched, redraw) {
  state.fallen = "";
  settled(120);
  fade(nodes.column, nodes.deeper);
  renderSettings();
  saved.draw();
  showVersionNote();
  for (const [key, card] of cards) if (touched(key)) card.draw(redraw);
  nodes.refreshChart?.();
}

// Der Regler steht still: Adresse schreiben, Finanzierungsbedarf und Wirkung nachrechnen.
function settle() {
  if (!runs.moving()) return;
  inPlace(() => {
    settled();
    // Zeigt das Ergebnis noch einen früheren Punkt der Bewegung, ist es blass, bis der volle Lauf da ist.
    if (state.resultOf !== settingId(state.scenario, state.values)) fade(nodes.column, nodes.deeper);
    renderSettings();
    saved.draw();
    showVersionNote();
  });
  pulled = null;
}

// Holt eine gespeicherte Variante oder den letzten Stand in den Rechner.
function loadSetting(scenario, values) {
  state.scenario = scenario;
  state.values = structuredClone(values);
  nodes.scenario.querySelector(`input[value="${scenario}"]`).checked = true;
  state.linkVersion = null;
  state.linkDropped = [];
  state.linkScenario = false;
  state.fallen = "";
  settled();
  for (const card of cards.values()) card.draw(true);
  nodes.showUncertain();
  showOutdated();
  saved.draw();
}

function resetAll() {
  state.values = {};
  state.fallen = "";
  saved.leave();
  settled();
  for (const card of cards.values()) card.draw(true);
}

async function selfTest() {
  const answer = await kern.rechnen("base", {});
  if (!answer.ok) throw new Error(answer.message ?? "Selbsttest");
  const published = laeufe.runs.base.yearly;
  let worst = 0;
  let count = 0;
  for (const [column, values] of Object.entries(answer.result.yearly)) {
    values.forEach((value, position) => {
      const expected = published[column][position];
      count += 1;
      if (value === null || expected === null) {
        if (value !== expected) worst = Infinity;
        return;
      }
      worst = Math.max(worst, Math.abs(value - expected) / Math.max(Math.abs(expected), 1e-9));
    });
  }
  return { count, worst };
}

// Der Rechner lädt beim Öffnen der Seite im Hintergrund; ein Balken zeigt den Stand. Was bis dahin eingestellt ist,
// steht in state.values und wird nach dem Start gerechnet. Die Zahl je Schritt ist der gemessene Anteil an der Ladezeit bis zu
// seinem Beginn; dazwischen läuft der Balken langsam weiter, damit man sieht, dass etwas geschieht.
const STEPS = { laufzeit: 0, pakete: 0.5, modell: 0.62, prueft: 0.69, selbsttest: 0.77 };
const PATIENCE = 60000; // so lange darf ein Schritt dauern, bevor die Seite einen neuen Versuch anbietet
let slow = null;

// Unter dem Balken steht, was beim ersten Besuch geschieht. Hängt ein Schritt oder startet das Modell nicht, steht dort der Knopf.
const reloadButton = () => el("button", { type: "button", class: "knopf-leise", onclick: () => location.reload() }, t("seite.neu_laden"));
function loadNote(...content) {
  nodes.loadNote.hidden = !content.length;
  clear(nodes.loadNote).append(...content);
}

function showStep(step) {
  const begin = STEPS[step];
  const end = Math.min(...Object.values(STEPS).filter((value) => value > begin), 1);
  clearInterval(nodes.progress.timer);
  nodes.progress.value = begin;
  nodes.progress.timer = setInterval(() => {
    nodes.progress.value += (end - nodes.progress.value) * 0.04;
  }, 200);
  setStatus("laedt", t(`rechner.status_${step}`));
  clearTimeout(slow);
  loadNote(...(step === "laufzeit" ? [t("rechner.laden_hinweis")] : []));
  slow = setTimeout(() => loadNote(`${t("rechner.laden_lange")} `, reloadButton()), PATIENCE);
}

async function startCalculator() {
  if (starting || state.ready) return;
  starting = true;
  nodes.progress.hidden = false;
  showStep("laufzeit");
  kern = new Rechenkern(showStep, stand.bytecode);
  try {
    await kern.start();
    showStep("selbsttest");
    const test = await selfTest();
    const digits = test.worst === 0 ? 15 : Math.min(15, Math.floor(-Math.log10(test.worst)));
    const passed = test.worst < SELF_TEST_LIMIT;
    nodes.selfTest.textContent = t(passed ? "rechner.selbsttest_gut" : "rechner.selbsttest_schlecht", { zahl: formatNumber(test.count), stellen: digits });
    if (!passed) throw new Error(nodes.selfTest.textContent);
    state.ready = true;
    clearTimeout(slow);
    loadNote();
    setStatus("bereit", t("rechner.status_bereit"));
    await calculate();
    saved.fill();
  } catch (error) {
    console.error(error);
    setStatus("fehler", t("rechner.status_fehler", { grund: error.message }));
    loadNote(reloadButton());
    starting = false;
  } finally {
    clearTimeout(slow);
    clearInterval(nodes.progress.timer);
    nodes.progress.hidden = true;
  }
}

// --- Aufbau der Seite -------------------------------------------------------------------------

// Der Name einer Grösse in der Auswahl, ohne den Zusatz in Klammern. Bei der Finanzierungslücke bleibt er: Dort steht die
// Einheit, und ohne sie hiessen drei Einträge gleich.
const choiceName = (column) => (isGap(column) ? t(`groesse.${column}`) : t(`groesse.${column}`).replace(/ \(.*\)$/, ""));

function columnSelect(refresh) {
  const keys = Object.keys(laeufe.quantities);
  const gaps = keys.filter(isGap);
  const ordered = [...keys.filter((column) => !isGap(column)).flatMap((column) => (column === "pay_as_you_go_share" ? [column, ...gaps] : [column])), ...(keys.includes("pay_as_you_go_share") ? [] : gaps)];
  const select = el("select", { "aria-label": t("rechner.grafik") }, ordered.map((column) => el("option", { value: column, selected: column === state.column }, choiceName(column))));
  select.addEventListener("change", () => {
    state.column = select.value;
    refresh();
    renderNeed();
  });
  // Von aussen umstellen, zum Beispiel auf die Finanzierungslücke (reicht.js).
  nodes.showColumn = (column) => {
    select.value = column;
    select.dispatchEvent(new Event("change"));
  };
  return select;
}

const narrow = matchMedia("(max-width: 63.99rem)");
const HEIGHT = { narrow: 170, wide: 240 };

function buildFigure(host) {
  const first = laeufe.model.base_year;
  const past = () => currentRange().von < first;
  const words = () => ({ ...currentRange(), szenario: t(`lauf.${state.scenario}`), groesse: t(`groesse.${state.column}`) });
  const range = rangeControl(() => (state.result ? contentChoices(state.result, t("lauf.eigen")) : contentChoices(laeufe.runs[state.scenario], t(`lauf.${state.scenario}`))));
  const sync = () => {
    bsv.show(hasBsv(state.column));
    back.show(past() && backSeries(state.column) !== null);
    band.show(hasBand(state.column));
    fan.show(hasFan(state.column));
    ownFan.show(Boolean(state.result) && hasFan(state.column));
    range.update();
  };
  const refreshFigure = () => {
    sync();
    frame.refresh();
  };
  const refresh = () => {
    refreshFigure();
    renderTiles();
    clear(nodes.potPayments).append(paidByAhv(state.result, currentRange().bis) ?? "");
    followFigure();
    renderEffects();
    for (const card of cards.values()) card.draw();
  };
  const bsv = overlayToggle("bsv", t("grafik.bsv_zeigen"));
  const back = overlayToggle("rueck", t("grafik.rueckrechnung_zeigen"));
  const band = bandToggle(() => refreshFigure());
  const fan = fanToggle(() => refreshFigure());
  // Fächer der eigenen Einstellung: rechnet das Modell im Browser auf Knopfdruck (Entscheid L-4.6).
  const settingKey = () => JSON.stringify(currentSetting());
  const ownFan = ownFanControl(() => kern, currentSetting, settingKey, () => refreshFigure());
  const showsBack = () => past() && flag("rueck") && backSeries(state.column) !== null;
  nodes.refreshFigure = refreshFigure;
  nodes.refreshChart = () => frame?.refresh();
  sync();
  frame = figure(host, {
    id: "eigen",
    compact: true,
    title: () => t(`groesse.${state.column}`),
    subtitle: () => t(state.result ? "abb.eigen.untertitel" : "abb.eigen.untertitel_ohne", words()),
    controls: [columnSelect(refresh), bsv.node, back.node, band.node, fan.node, ownFan.node],
    range: range.node,
    build: () => {
      const { von, bis } = currentRange();
      // Die Legende nennt den Wert am Ende der Linie: Auf dem Handy steht beim Einstellen nur die Grafik im Bild.
      const ending = (key, run, name = null) => t(key, { name, jahr: bis, wert: formatQuantity(valueAt(run.yearly[state.column], bis), laeufe.quantities[state.column].unit, texts) });
      return {
        from: von,
        to: bis,
        height: narrow.matches ? HEIGHT.narrow : HEIGHT.wide,
        unit: laeufe.quantities[state.column].unit,
        yTitle: axisTitle(state.column),
        series: [
          past() ? observedSeries(state.column) : null,
          withFan(withBand(modelLine(state.scenario, { id: state.scenario, values: laeufe.runs[state.scenario].yearly[state.column], first, legend: state.result ? t("rechner.linie_ohne", { szenario: t(`lauf.${state.scenario}`) }) : undefined, legendText: state.result ? ending("rechner.linie_ohne_ende", laeufe.runs[state.scenario]) : undefined, cls: state.result ? "referenz blass" : "referenz", bars: isGap(state.column) }), state.column, laeufe.runs[state.scenario].yearly), state.column, ownFan.own() ? null : state.scenario),
          state.result ? withOwnFan(withBand({ id: "eigen", label: t("linie.eigen"), legend: t("rechner.linie_mit"), legendText: saved.openName() ? ending("variante.linie", state.result, saved.openName()) : ending("rechner.linie_mit_ende", state.result), short: saved.openName() ?? t("lauf.eigen"), tip: saved.openName() ?? t("lauf.eigen"), values: state.result.yearly[state.column], first, cls: "eigen", diffTo: state.scenario }, state.column, state.result.yearly, "eigen"), state.column, settingKey()) : null,
          ...bsvLines(state.column),
          showsBack() ? backSeries(state.column) : null,
          ...saved.compared().map(({ solution, result }) => ({ id: solution.id, label: solution.name, legendText: solution.name, legendValue: t("variante.linie_wert", { jahr: bis, wert: formatQuantity(valueAt(result.yearly[state.column], bis), laeufe.quantities[state.column].unit, texts) }), short: solution.name, tip: solution.name, values: result.yearly[state.column], first, cls: colourClass(solution), thin: true })),
        ].filter(Boolean),
        marks: state.column === "fund_ratio" ? [{ value: 100, label: t("grafik.marke_jahresausgabe") }] : [],
        addendum: (year) => {
          const run = state.result ?? laeufe.runs[state.scenario];
          const parts = [state.column === "fund_ratio" ? hundertProzent(year, run.yearly, run.growth) : null, ["fund_ratio", "expenditure", "expenditure_2025_prices"].includes(state.column) ? paidInYear(state.result, year, state.column === "expenditure_2025_prices") : null];
          return parts.filter(Boolean).join(" · ") || null;
        },
        yearMarks: usedUpMarks(state.column, state.result ?? laeufe.runs[state.scenario]),
        zones: zones(von, bis),
        reading: readingText(bis),
        summary: t("abb.eigen.zusammenfassung", words()) + pastSummary([state.column]) + bsvSummary([state.column]),
      };
    },
    box: continuationBox((id) => el("button", { type: "button", class: "link-knopf", onclick: () => showCard(id) }, t("weiterrechnen.regler"))),
    keyFigures: () => fanFacts(state.scenario, ownFan.own()),
    notes: () =>
      [
        ...pastNotes([state.column], { priced: state.column.endsWith("_2025_prices"), back: showsBack() }),
        ...bsvNotes([state.column], state.scenario, { priced: state.column.endsWith("_2025_prices") }),
        currentRange().bis > first ? bandNote(state.column) : "",
        currentRange().bis > first ? fanNote(state.column) : "",
        belowZeroNote(state.column, laeufe.runs[state.scenario], state.result),
        state.result && !ownFan.own() && hasFan(state.column) ? t("faecher.nur_szenario") : "",
        fixedNotes(currentRange().bis),
        state.result ? t("grafik.quelle_eigen", { version: stand.version }) : sourceLine(),
      ].filter(Boolean),
    woher: () => (state.result ? openWoherAt(state.column, "eigen", state.result) : openWoherAt(state.column, state.scenario)),
    imageSource: () => (state.result ? ownImageSource() : null),
  });
  onRange(refresh);
  narrow.addEventListener("change", () => frame.refresh());
}

// Ein Link auf den Rechner mit einer Einstellung («rechner.html#…», auf einem Beispiel oder im Feld «Woher?») öffnete sonst die
// Seite neu, weil der Server sie unter einer anderen Adresse zeigt («/rechner»), und das Modell lüde noch einmal.
function stayOnPage(event) {
  const link = event.target.closest?.('a[href^="rechner.html#"]');
  if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  link.closest("dialog")?.close();
  const card = new URLSearchParams(link.hash.slice(1)).get("regler");
  if (card) return showCard(card);
  location.hash = link.hash;
  document.getElementById("rechner").scrollIntoView({ block: "start" });
}

async function build() {
  const wanted = askedFor(location.hash);
  await start();
  const [loaded, regler, uncertain] = await Promise.all([loadJson("annahmen"), loadJson("regler"), loadJson("unsicher")]);
  annahmen = { ...loaded, uncertain };
  withoutEffect = new Set(regler.without_effect);
  levers = regler.settings ?? {};
  measuredStart = regler.measured_start ?? {};
  preparedResult = createPrepared({ annahmen, scenarios: laeufe.model.official, listed: regler.prepared, idOf: settingId, load: loadJson });
  initRange();
  readAddress();

  cardApi = createCards({
    annahmen,
    state,
    withoutEffect,
    settings: regler.settings ?? {},
    scenarioValue,
    change: (id, setting, live = false) => change(id, setting, false, live),
    settle,
    ready: () => state.ready,
    effectOf: (id) => state.effects?.levers.find((lever) => lever.id === id) ?? null,
    effects: () => state.effects,
    effectsPending: () => !state.effects && !state.effectsFailed,
    effectReal: () => state.effectReal,
    realReturn: (pot) => realReturn(pot, regler.real_returns),
    behind: (id) => assumptionBehind(annahmen, state.values, id)?.title ?? null,
    effectYears,
    paceSupport: async (card, perYear, setting) => {
      const answer = await kern.tempo(state.scenario, card, perYear, setting);
      return answer.ok ? answer.support : null;
    },
  });

  nodes.status = el("div", { class: "rechner-status status-aus" }, el("span", { class: "status-punkt", "aria-hidden": "true" }));
  nodes.statusText = el("span", { role: "status" }, stand.runtime_available ? t("rechner.status_laufzeit") : t("rechner.fehlt"));
  nodes.status.append(nodes.statusText);
  nodes.progress = el("progress", { class: "fortschritt", max: 1, value: 0, "aria-label": t("seite.laedt") });
  nodes.loadNote = el("p", { class: "klein rechner-laden", hidden: true });
  nodes.selfTest = el("p", { class: "klein" });
  nodes.duration = el("p", { class: "klein" });
  nodes.heading = el("h2", { class: "ergebnis-titel" });
  nodes.chips = el("div", { class: "einstellungen", "aria-live": "polite" });
  nodes.tiles = el("ul", { class: "kacheln gross" });
  nodes.startNotes = el("div", { class: "start-anteil", role: "status" });
  nodes.enough = el("div", { "aria-live": "polite" });
  nodes.gap = el("div", {});
  nodes.need = createNeedBox(() => {
    state.needResult = null;
    nodes.need.update(null);
    schedule();
  });
  nodes.settings = el("div", { class: "einstellungen-unten" });
  nodes.effects = el("div", { class: "wirkung-feld", hidden: true });
  nodes.linkNote = el("p", { class: "klein", role: "status" });
  nodes.versionNote = el("p", { class: "klein hinweis-version", hidden: true });
  nodes.problem = el("div", {});
  nodes.pots = createPots();
  nodes.potPayments = el("div", { class: "toepfe-ausgabe" });
  const figureHost = el("div", { class: "rechner-grafik" });

  saved = createSolutions({
    annahmen,
    state,
    kern: () => (state.ready ? kern : null),
    prepared: (scenario, values) => preparedResult(scenario, values),
    read: (hash) => readSettings(annahmen, laeufe.model.official, hash),
    load: loadSetting,
    clear: resetAll,
    changed: () => nodes.refreshFigure?.(),
  });
  saved.recognise(true);
  const featured = new Set(regler.groups.flatMap((group) => group.parameters));
  const scenario = toggle(
    t("rechner.ausgang"),
    laeufe.model.official.map((id) => ({ value: id, label: t(`lauf.${id}`) })),
    state.scenario,
    (value) => {
      state.scenario = value;
      state.linkScenario = false;
      state.fallen = droppedTitles(annahmen, value, state.values);
      for (const id of unfitting(annahmen, value, state.values)) delete state.values[id];
      settled(120);
      showOutdated();
    },
  );
  nodes.scenario = scenario;
  const uncertainty = createUncertain({ annahmen, state, set: (id, alternative) => change(id, alternative, true), setAll: setAssumptions, showCard });
  cards.set("unsicher", uncertainty);
  // Der Abschnitt ist offen, wenn eine andere Annahme eingeschaltet ist oder ein Link hierher zeigt.
  nodes.showUncertain = () => {
    if (/^#(unsicher$|u-)/.test(location.hash)) uncertainty.open(location.hash.slice(1));
    else if (Object.keys(state.values).some(isAssumption)) uncertainty.node.open = true;
  };
  // Was ein Link zeigen will: die Grafik des Topfs, die er mit «topf=» nennt, oder die Karte, die er mit «regler=» nennt. Stellt er nur
  // Annahmen um, ist es die Karte seiner Annahme, bei mehreren ihr Abschnitt. Sonst beginnt die Seite oben.
  const showWanted = ({ named, pot }) => {
    if (pot) return keepInView(() => showPot(pot));
    const ids = Object.keys(state.values);
    const part = named ? showCard(named) : ids.length && ids.every(isAssumption) ? uncertainty.open(ids.length > 1 ? "unsicher" : `u-${assumptionOf(annahmen, ids[0]).id}`) : null;
    if (part) keepInView(() => stacked.matches && scrollToPart(part));
  };
  // Links das Ergebnis: Titel mit dem Stand des Modells, Einstellungen, Kennzahlen, Grafik. Was darunter genauer erklärt
  // (Lücke, Wirkung je Einstellung), steht am Laptop in derselben Spalte, auf dem Handy unter den Karten.
  nodes.column = el(
    "div",
    { class: "rechner-ergebnis" },
    el("div", { class: "rechner-leiste" }, nodes.heading, nodes.status, nodes.progress, nodes.loadNote),
    saved.bar,
    nodes.chips,
    nodes.problem,
    nodes.versionNote,
    nodes.tiles,
    nodes.startNotes,
    figureHost,
    nodes.pots.node, // die Töpfe direkt unter dem AHV-Fonds, wenn einer eingeschaltet ist
    nodes.enough,
    nodes.potPayments,
    nodes.settings,
    nodes.linkNote,
  );
  nodes.deeper = el("div", { class: "rechner-genauer" }, nodes.effects, nodes.need.node, nodes.gap);
  const sliders = el(
    "details",
    { class: "regler-spalte alle-annahmen", open: true },
    el("summary", {}, el("h2", {}, t("rechner.alle_annahmen"))),
    el("div", { class: "filter" }, scenario, el("p", { class: "klein" }, t("rechner.ausgang_text"))),
    ...regler.groups.flatMap((group) => [cardGroup(group.id, group.parameters, group.id === "wichtig"), group.id === "wichtig" ? uncertainty.node : null]),
    allCardsGroup(featured),
    el("details", { class: "fachleute" }, el("summary", {}, t("rechner.fuer_fachleute")), nodes.selfTest, nodes.duration, el("p", { class: "klein" }, t("rechner.technik"))),
  );
  const grid = el("div", { class: "rechner-raster" }, nodes.column, sliders);
  const place = () => (narrow.matches ? grid.after(nodes.deeper) : nodes.column.append(nodes.deeper));
  clear(document.getElementById("rechner")).append(saved.strip, grid);
  place();
  narrow.addEventListener("change", place);
  buildFigure(figureHost);
  saved.draw();
  saved.fill();
  nodes.showChangedSliders();
  uncertainty.draw();
  nodes.showUncertain();
  renderTiles();
  renderNeed();
  renderSettings();
  showVersionNote();
  if (hasSettings()) calculate();
  showWanted(wanted);
  document.addEventListener("click", stayOnPage);
  // Eine Bewegung endet mit dem Loslassen. Steht der Regler dann wieder genau dort, wo er war, meldet der Browser kein «change».
  for (const end of ["pointerup", "pointercancel", "touchend"]) addEventListener(end, () => setTimeout(settle));
  addEventListener("hashchange", () => {
    const asked = askedFor(location.hash); // steht nachher nicht mehr in der Adresse
    // Ein Ziel auf der Seite (Sprungmarke oder Karte) ändert keine Einstellung; die Adresse nennt sie danach wieder.
    if (isTarget(location.hash)) {
      nodes.showUncertain();
      writeAddress();
      if (asked.named) showCard(asked.named);
      if (asked.pot) showPot(asked.pot);
      return;
    }
    readAddress();
    scenario.querySelector(`input[value="${state.scenario}"]`).checked = true;
    nodes.showChangedSliders();
    nodes.showUncertain();
    for (const card of cards.values()) card.draw(true);
    settled();
    saved.recognise();
    saved.draw();
    showOutdated();
    showWanted(asked);
  });
  if (stand.runtime_available) startCalculator();
}

build().catch((error) => {
  console.error(error);
  document.getElementById("rechner").append(el("p", { class: "meldung" }, String(error.message)));
});
