// Seite «Vorstellen»: macht aus den gespeicherten Varianten eine Datengeschichte. Jede Aussage ist ein Abschnitt mit einer Grafik; im
// Vortrag wird jeder Abschnitt eine Folie. Die Varianten kommen aus dem Speicher des Browsers oder aus einem Link; die Zahlen rechnet
// das Modell (gespeicherte Läufe zuerst, was fehlt, im Browser). Diese Datei ordnet, zeichnet und schreibt Sätze aus den Zahlen
// der Läufe; sie rechnet keine AHV-Grösse und wertet nicht: Reihenfolgen folgen dem Jahr, bis zu dem das Geld reicht.

import { axisTitle, usedUpMarks, zones } from "./abbildungen.js";
import { saveImage } from "./bild.js";
import { cardOf, describeSettings, idOfSetting, settingGroups, settingName } from "./beschreibung.js";
import { isAssumption, stagesOf, unfitting, writeSettings } from "./einstellung.js";
import { CSV_MARK, formatDate, formatNumber, formatQuantity, formatSigned, today } from "./format.js";
import { compareKey, reachKey, whoKey } from "./folientitel.js";
import { lineChart, ownImageSource } from "./grafik.js";
import { clear, el, laeufe, loadJson, root, stand, start, t, texts, valueAt } from "./kern.js";
import { colourClass } from "./varianten.js";
import { createForecast } from "./prognose.js";
import { Rechenkern } from "./rechenkern.js";
import { calm } from "./ruhe.js";
import { overlapNotes, switchedOn } from "./unsicher.js";
import { COLOURS, changeSolution, changeTalk, onSolutions, readResult, readShare, resultKey, shareHash, solutions, takeSolutions, talk, writeResult } from "./speicher.js";
import { createPrepared } from "./vorab.js";
import { fundYears } from "./zeitreihen.js";

const ENDS = [2040, 2050, 2070, 2130]; // Endjahre zur Wahl
const NAME = 26; // Zeichen eines Namens am Linienende
const MANY = 14; // ab so vielen Linien steht am Ende nur noch der Name der farbigen
const SMALL = 5; // Mio. Franken: Kleinere Änderungen stehen nicht als eigener Balken da
// Abschnitte, die man weglassen kann. Titel, Varianten und «So ist gerechnet» bleiben immer.
const PARTS = ["lage", "vergleich", "reichweite", "annahmen", "wirkung", "spanne", "tabelle"];
const SVG_NS = "http://www.w3.org/2000/svg";

const state = { until: 2070, foreign: null, hidden: new Set(), without: new Set(), presenting: false };
const results = new Map(); // Schlüssel -> Ergebnis eines Laufs
const effects = new Map(); // Schlüssel -> Wirkung je Einstellung
const failed = new Set();
const nodes = {};
let annahmen = null;
let levers = {};
let kern = null;
let sections = []; // [{ node, draw }]
let filling = false;

const short = (name) => (name.length > NAME ? `${name.slice(0, NAME - 1).trimEnd()}…` : name);
const all = () => state.foreign?.varianten ?? solutions();
// Die gewählten Varianten. Auf dieser Seite gehen die Farben an sie: Eine graue bekommt eine, die keine andere gewählte trägt.
function chosen() {
  const list = all().filter((one) => !state.hidden.has(one.id));
  const free = Array.from({ length: COLOURS }, (_, colour) => colour).filter((colour) => !list.some((one) => one.colour === colour));
  return list.map((one) => (one.colour === null && free.length ? { ...one, colour: free.shift() } : one));
}
const base = () => laeufe.model.base_year;
const place = () => state.until - base();
const keyOf = (one, scenario = one.scenario) => resultKey(stand, scenario, one.values);
const resultOf = (one, scenario = one.scenario) => (Object.keys(one.values).length ? (results.get(keyOf(one, scenario)) ?? null) : laeufe.runs[scenario]);
const plainOf = (one) => laeufe.runs[one.scenario];
const ratio = (value) => formatQuantity(value, "percent_of_expenditure", texts);
const ready = () => chosen().filter((one) => resultOf(one));
// Reicht das Geld im Fonds bis zum Ende des gezeigten Zeitraums? Nur, wenn bis dahin auch immer Geld angelegt ist (Entscheid D-2.1).
const lasts = (run) => (fundYears(run).gone ?? Infinity) > state.until;

function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) if (value !== null && value !== undefined) node.setAttribute(name, value);
  node.append(...children.flat().filter((child) => child !== null && child !== undefined).map((child) => (child instanceof Node ? child : document.createTextNode(String(child)))));
  return node;
}

// --- Sätze aus den Zahlen ------------------------------------------------------------------------------------------

// Was eine Variante mit dem Fonds macht, als Titel ihres Kapitels.
function headline(one) {
  const [own, plain] = [fundYears(resultOf(one)), fundYears(plainOf(one))];
  const never = t(plain.gone === null ? "rechner.kachel_nie" : "rechner.kachel_nie_ganz");
  const words = { name: one.name, jahr: own.empty, ab: own.idle, nie: never, ende: laeufe.model.last_year, dauer: Math.abs(own.empty - plain.empty) };
  if (own.gone === null) return t(plain.gone === null ? "vortrag.titel_beide_nie" : "vortrag.titel_nie", words);
  if (own.empty === null) return t("vortrag.titel_nie_ganz", words);
  if (plain.empty === null) return t("vortrag.titel_neu", words);
  if (own.empty === plain.empty) return t("vortrag.titel_gleich", words);
  return t(own.empty > plain.empty ? (words.dauer === 1 ? "vortrag.titel_spaeter_eins" : "vortrag.titel_spaeter") : words.dauer === 1 ? "vortrag.titel_frueher_eins" : "vortrag.titel_frueher", words);
}

// Gleich nach dem Titel: ab wann schon nichts mehr angelegt ist, dann der Stand am Ende des Zeitraums und der tiefste Stand.
function standText(one) {
  const own = resultOf(one).yearly.fund_ratio;
  const plain = plainOf(one).yearly.fund_ratio;
  const span = own.slice(1, place() + 1);
  const lowest = span.reduce((best, value, i) => (value < span[best] ? i : best), 0);
  const words = { jahr: state.until, wert: ratio(own[place()]), basis: ratio(plain[place()]), tief_jahr: base() + 1 + lowest, tief: ratio(span[lowest]) };
  const { empty, idle } = fundYears(resultOf(one));
  const early = empty !== null && idle !== null ? `${t("vortrag.schon_ab", { ab: idle })} ` : "";
  return `${early}${t("vortrag.stand", words)}${span[lowest] >= 0 && lowest < span.length - 1 ? ` ${t("vortrag.tiefster", words)}` : ""}`;
}

// Kleine Zahlen stehen im Titel als Wort («Zwei von vier Varianten»), am Anfang gross geschrieben.
const word = (number) => t("vortrag.zahlwoerter").split(",")[number] ?? String(number);
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const listed = (names) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${t("vortrag.und")} ${names.at(-1)}`);
const quoted = (list) => listed(list.map((one) => `«${one.name}»`));
const holds = (one) => lasts(resultOf(one));

function overviewTitle(list) {
  const good = list.filter(holds).length;
  return t(compareKey(list.length, good), { zahl: word(list.length), gut: word(good), jahr: state.until });
}

// Titel und Einleitung, wenn die Person nichts eigenes geschrieben hat.
const suggestedTitle = (list) => (list.length === 1 ? list[0].name : capital(t("vortrag.titel_mehrere", { zahl: word(list.length) })));
function suggestedLead(list) {
  const done = list.filter((one) => resultOf(one));
  const good = done.filter(holds);
  const end = (one) => fundYears(resultOf(one));
  const bad = done.filter((one) => !holds(one)).sort((a, b) => end(b).gone - end(a).gone);
  const plain = fundYears(laeufe.runs.base);
  return [
    plain.empty === null ? "" : t(plain.idle === null ? "vortrag.lead_ohne" : "vortrag.lead_ohne_ab", { jahr: plain.empty, ab: plain.idle }),
    good.length ? t("vortrag.lead_gut", { namen: quoted(good), jahr: state.until }) : "",
    ...bad.slice(0, 3).map((one) => t(end(one).empty === null ? "vortrag.lead_ab" : "vortrag.lead_aufgebraucht", { name: one.name, jahr: end(one).empty, ab: end(one).idle })),
  ].filter(Boolean).join(" ");
}

// --- Bausteine ---------------------------------------------------------------------------------------------------------

// Ein Abschnitt; im Vortrag eine Folie.
function section(cls, ...children) {
  return el("section", { class: `folie ${cls}` }, el("div", { class: "folie-inhalt" }, ...children));
}

// Text, den die Person selbst schreiben kann. Leer oder unverändert gilt der Vorschlag.
function editable(tag, cls, label, value, suggestion, onChange) {
  const node = el(tag, { class: `${cls} schreibbar`, role: "textbox", "aria-label": label, "aria-multiline": tag === "p" ? "true" : "false", spellcheck: "true", dataset: { leer: label } }, value || suggestion);
  if (state.foreign) {
    for (const name of ["role", "aria-label", "aria-multiline", "spellcheck", "data-leer"]) node.removeAttribute(name);
    node.classList.remove("schreibbar");
    return node;
  }
  node.contentEditable = "plaintext-only";
  if (node.contentEditable !== "plaintext-only") node.contentEditable = "true";
  node.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && tag !== "p") {
      event.preventDefault();
      node.blur();
    }
    event.stopPropagation(); // Pfeiltasten im Text blättern keine Folien
  });
  // Schon beim Schreiben speichern: Wer den Tab schliesst, verliert nichts.
  let waiting = 0;
  let kept = value || "";
  const save = () => {
    clearTimeout(waiting);
    const text = node.innerText.trim();
    const next = text === suggestion ? "" : text;
    if (next !== kept) onChange(next || null);
    kept = next;
  };
  node.addEventListener("input", () => {
    clearTimeout(waiting);
    waiting = setTimeout(save, 300);
  });
  node.addEventListener("blur", () => {
    save();
    if (!node.innerText.trim()) node.textContent = suggestion;
  });
  return node;
}

function imageButton(host, title) {
  const name = () => title().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  return el("button", { type: "button", class: "link-knopf nur-bildschirm", onclick: () => saveImage(host.querySelector("svg"), { title: title(), source: ownImageSource(), name: `openahv-${name()}` }) }, t("grafik.bild"));
}

// Eine Grafik mit dem Weg zum Bild darunter; draw() zeichnet neu, wenn sich Auswahl oder Zeitraum ändern.
function chartBox(getConfig, title) {
  const host = el("div", { class: "vortrag-grafik" });
  let chart = null;
  return {
    node: el("figure", { class: "vortrag-abbildung" }, host, el("p", { class: "vortrag-werkzeug" }, imageButton(host, title))),
    draw() {
      if (!chart) chart = lineChart(host, getConfig);
      else chart.redraw();
    },
    remove: () => chart?.remove(),
  };
}

// Im Vortrag füllt die Grafik die Folie, und ihre Schrift wächst mit dem Bildschirm mit.
const zoom = () => (state.presenting ? Math.min(2.2, Math.max(1, innerWidth / 1120)) : 1);
const chartHeight = (normal) => (state.presenting ? Math.max(260, Math.round((innerHeight * 0.56) / zoom())) : normal);

// Die Linie ohne Änderung; stehen Varianten auf verschiedenen Szenarien des BFS, eine je Szenario.
function plainSeries(list, extra = {}) {
  const used = [...new Set(list.map((one) => one.scenario))];
  return used.map((scenario) => {
    const label = used.length > 1 || scenario !== "base" ? t("vortrag.ohne_szenario", { szenario: t(`lauf.${scenario}`) }) : t("vortrag.ohne");
    return { id: `ohne-${scenario}`, label, short: label, values: laeufe.runs[scenario].yearly.fund_ratio, first: base(), cls: scenario === "base" ? "referenz" : "tief", ...extra };
  });
}
const ownSeries = (one, extra = {}) => ({ id: one.id, label: one.name, short: short(one.name), tip: one.name, values: resultOf(one).yearly.fund_ratio, first: base(), cls: colourClass(one), ...extra });

const fundConfig = (series, height, extra = {}) => ({
  from: base(),
  to: state.until,
  height: chartHeight(height),
  scale: zoom(),
  char: 8.3, // die Namen am Linienende stehen hier grösser als in den übrigen Grafiken
  unit: "percent_of_expenditure",
  yTitle: axisTitle("fund_ratio"),
  series,
  marks: [{ value: 100, label: t("grafik.marke_jahresausgabe") }],
  zones: zones(base(), state.until),
  summary: t("vortrag.zusammenfassung", { von: base(), bis: state.until, namen: listed(series.map((one) => one.label)) }),
  ...extra,
});

// Waagrechte Balken: nach rechts mehr im Fonds, nach links weniger. rows: [{ label, value, cls }], in Mio. Franken.
function bars(rows) {
  const largest = Math.max(...rows.map((row) => Math.abs(row.value)), 1);
  const low = Math.min(0, ...rows.map((row) => row.value));
  const high = Math.max(0, ...rows.map((row) => row.value));
  const span = high - low || largest;
  const digits = largest < 10000 ? 2 : 1;
  return el(
    "ul",
    { class: `balken${rows.length > 6 ? " viele" : ""}` },
    rows.map((row) => {
      const bar = el("span", { class: `balken-stab ${row.cls ?? ""}${row.value < 0 ? " minus" : ""}` });
      bar.style.left = `${((Math.min(0, row.value) - low) / span) * 100}%`;
      bar.style.width = `${(Math.abs(row.value) / span) * 100}%`;
      const zero = el("span", { class: "balken-null" });
      zero.style.left = `${((0 - low) / span) * 100}%`;
      return el("li", { class: row.total ? "summe" : "" }, el("span", { class: "balken-name" }, row.label), el("span", { class: "balken-bahn", "aria-hidden": "true" }, bar, zero), el("span", { class: "balken-zahl" }, t("einheit.chf_million", { zahl: formatSigned(row.value / 1000, digits) })));
    }),
  );
}

// --- Abschnitte ---------------------------------------------------------------------------------------------------------

function headSection(list) {
  const words = state.foreign ?? talk();
  const auto = suggestedTitle(list);
  const lead = suggestedLead(list);
  const title = editable("h2", "vortrag-titel", t("vortrag.titel_feld"), words.title, auto, (text) => changeTalk({ title: text }));
  const intro = editable("p", "vortrag-lead", t("vortrag.lead_feld"), words.lead, lead, (text) => changeTalk({ lead: text }));
  const author = state.foreign && !words.author ? null : editable("p", "vortrag-autor", t("vortrag.autor_feld"), words.author, "", (text) => changeTalk({ author: text }));
  const chips = el("ul", { class: "vortrag-namen" }, list.map((one) => el("li", { class: colourClass(one) }, el("span", { class: "vortrag-farbe", "aria-hidden": "true" }), one.name)));
  const node = section("auftakt-folie", el("p", { class: "vortrag-vorzeile" }, t("vortrag.vorzeile", { datum: formatDate(today()) })), title, intro, author, list.length > 1 ? chips : null, el("p", { class: "vortrag-pflicht" }, t("vortrag.pflicht")));
  return { node, draw() {} };
}

// Die Ausgangslage: was ohne Änderung geschieht, mit den drei Szenarien des BFS.
function startSection() {
  const run = laeufe.runs.base;
  const names = { base: "referenz", low: "tief", high: "hoch" };
  const ageing = run.yearly.old_age_dependency_ratio;
  const { empty, idle, gone } = fundYears(run);
  const words = { jahr: empty, ab: idle, ende: laeufe.model.last_year, heute: base(), bis: state.until, alt: formatNumber(ageing[0], 0), alt_bis: formatNumber(ageing[place()], 0), defizit: run.landmarks.pay_as_you_go_negative_first };
  const title = () => t(empty !== null ? "vortrag.lage_titel" : gone === null ? "vortrag.lage_nie" : "vortrag.lage_nie_ganz", words);
  const chart = chartBox(
    () => fundConfig(["high", "base", "low"].map((scenario) => ({ id: scenario, label: t(`lauf.${scenario}`), short: t(`lauf.${scenario}`), values: laeufe.runs[scenario].yearly.fund_ratio, first: base(), cls: names[scenario] })), 400, { yearMarks: usedUpMarks("fund_ratio", run) }),
    title,
  );
  const node = section(
    "",
    el("p", { class: "vortrag-vorzeile" }, t("vortrag.lage")),
    el("h2", {}, title()),
    el("div", { class: "vortrag-spalten" }, el("div", {}, idle === null ? null : el("p", { class: "vortrag-text" }, t("vortrag.lage_ab", words)), el("p", { class: "vortrag-text" }, t("vortrag.lage_alter", words)), words.defizit === null ? null : el("p", { class: "vortrag-text" }, t("vortrag.lage_defizit", words)), el("p", { class: "vortrag-text" }, t("vortrag.lage_szenarien"))), chart.node),
  );
  return { ...chart, node };
}

function overviewSection(list) {
  const done = list.filter((one) => resultOf(one));
  if (done.length < 2) return null; // eine einzige Variante zeigt ihr Kapitel
  const title = () => overviewTitle(done);
  const many = done.length > MANY;
  const chart = chartBox(
    () => fundConfig([...plainSeries(done), ...done.map((one) => ownSeries(one, { unnamed: many && one.colour === null }))], 460),
    title,
  );
  const node = section("", el("h2", {}, title()), el("p", { class: "vortrag-text" }, t("vortrag.lesen")), chart.node);
  return { ...chart, node };
}

// Wie lange das Geld reicht: ein Balken je Variante vom Basisjahr bis zum Jahr, in dem es aufgebraucht ist, höchstens bis zum Ende des
// gewählten Zeitraums. So nennt der Titel dasselbe Jahr wie jener der Folie davor. Das genaue Jahr steht neben dem Balken, auch wenn es
// später liegt. Der helle Teil beginnt, wo schon nichts mehr angelegt ist.
const REACH_TICKS = { 2040: [2030, 2035], 2050: [2030, 2040], 2070: [2040, 2055], 2130: [2050, 2075, 2100] };
function reachTitle(done, rows) {
  const good = done.filter(holds);
  const longest = rows.find((row) => row.cls !== "ohne");
  const scenarios = [...new Set(done.map((one) => one.scenario))];
  const plain = fundYears(laeufe.runs[scenarios.length === 1 ? scenarios[0] : "base"]);
  const key = reachKey({ good: good.length, plain, longest, until: state.until });
  // Die Folie «Die Ausgangslage» nennt das Referenzszenario. Rechnen alle Varianten mit «tief» oder «hoch», sagt es der Titel.
  const named = (title) => (scenarios.length === 1 && scenarios[0] !== "base" ? t("vortrag.reichweite_szenario", { szenario: t(`lauf.${scenarios[0]}`), titel: title }) : title);
  if (!good.length) return named(t(key, { name: longest.name, jahr: longest.empty, ab: longest.idle, ende: state.until }));
  const who = t(whoKey(done.length, good.length), { name: good[0].name, zahl: word(good.length) });
  return named(t(key, { jahr: plain.empty, ab: plain.gone, wer: who, bis: state.until }));
}
function reachSection(list) {
  const done = list.filter((one) => resultOf(one));
  if (done.length < 2) return null;
  const to = state.until;
  const rows = [...[...new Set(done.map((one) => one.scenario))].map((scenario) => ({ name: scenario === "base" ? t("vortrag.ohne") : t("vortrag.ohne_szenario", { szenario: t(`lauf.${scenario}`) }), ...fundYears(laeufe.runs[scenario]), cls: "ohne" })), ...done.map((one) => ({ name: one.name, ...fundYears(resultOf(one)), cls: colourClass(one) }))].sort((a, b) => (b.empty ?? Infinity) - (a.empty ?? Infinity) || (b.gone ?? Infinity) - (a.gone ?? Infinity));
  const at = (year) => ((Math.min(year, to) - base()) / (to - base())) * 100;
  const isPale = (row) => row.idle !== null && row.idle < to;
  const bar = (row) => {
    const stick = el("span", { class: `reich-stab ${row.cls}` });
    const end = at(row.empty ?? to);
    stick.style.width = `${end}%`;
    if (isPale(row)) {
      const pale = el("span", { class: "reich-hell" });
      pale.style.width = `${(1 - at(row.idle) / end) * 100}%`;
      stick.append(pale);
    }
    const label = row.empty !== null ? String(row.empty) : t(row.gone === null ? "rechner.kachel_nie" : "rechner.kachel_nie_ganz");
    return el("li", {}, el("span", { class: "reich-name" }, row.name), el("span", { class: "reich-bahn" }, stick, el("span", { class: "reich-jahr" }, label)));
  };
  const marks = (cls, text) => el("div", { class: cls, "aria-hidden": "true" }, [base(), ...REACH_TICKS[to], to].map((year) => {
    const mark = el("span", {}, text ? year : "");
    mark.style.left = `${at(year)}%`;
    return mark;
  }));
  return { node: section("", el("h2", {}, reachTitle(done, rows)), el("p", { class: "vortrag-text" }, t("vortrag.reichweite_text", { von: base(), bis: to }), rows.some(isPale) ? ` ${t("vortrag.reichweite_hell")}` : ""), el("div", { class: "reich" }, marks("reich-gitter", false), el("ol", { class: "reichweite" }, rows.map(bar))), marks("reich-achse", true)), draw() {} };
}

// Das Kapitel einer Variante: die Aussage, die Kurve gegen den Weg ohne Änderung, was eingestellt ist und die Erklärung der Person.
function solutionSection(one, number, count) {
  if (!resultOf(one)) {
    return { node: section(colourClass(one), el("p", { class: "vortrag-vorzeile" }, one.name), el("p", { class: "vortrag-text" }, t(failed.has(keyOf(one)) ? "variante.geht_nicht" : "vortrag.wird_gerechnet"))), draw() {} };
  }
  const reforms = [...new Set(Object.entries(one.values).filter(([id]) => annahmen.parameters[id]?.slider?.reform).flatMap(([, setting]) => stagesOf(setting, laeufe.model.first_projection_year).map((stage) => stage.start)))].sort((a, b) => a - b);
  const chart = chartBox(
    () => fundConfig([...plainSeries([one], { band: true }), ownSeries(one, { band: true })], 400, { yearMarks: [...reforms.slice(0, 1).map((year) => ({ year, label: t("vortrag.ab", { jahr: year }) })), ...usedUpMarks("fund_ratio", resultOf(one)).map((mark) => ({ ...mark, row: reforms.length ? 1 : 0 }))] }),
    () => headline(one),
  );
  const settings = describeSettings(annahmen, one.values, one.scenario).filter((line) => !line.start);
  const note = editable("p", "vortrag-notiz", t("vortrag.notiz_feld"), one.note, "", (text) => changeSolution(one.id, { note: text ?? "" }));
  const node = section(
    `variante-folie ${colourClass(one)}`,
    el("p", { class: "vortrag-vorzeile" }, el("span", { class: "vortrag-farbe", "aria-hidden": "true" }), t("vortrag.nummer", { nummer: number, zahl: count })),
    el("h2", {}, headline(one)),
    el(
      "div",
      { class: "vortrag-spalten" },
      el("div", {}, el("p", { class: "vortrag-text" }, standText(one)), state.foreign && !one.note ? null : note, el("h3", {}, t("vortrag.eingestellt")), el("ul", { class: `vortrag-liste${settings.length > 5 ? " viele" : ""}` }, settings.map((line) => el("li", {}, line.short ?? line.text)), one.scenario === "base" ? null : el("li", {}, t("vortrag.szenario", { szenario: t(`lauf.${one.scenario}`) }))), el("p", { class: "nur-bildschirm" }, el("a", { href: `${root}rechner.html#${writeSettings(annahmen, one.scenario, one.values, stand.version)}` }, t("vortrag.oeffnen")))),
      chart.node,
    ),
  );
  return { ...chart, node };
}

// Die Prognosen der Person: je Variable, was gemessen wurde, womit BFS oder BSV rechnen und ihre eigene Linie.
function forecastSection(one) {
  const result = resultOf(one);
  if (!result?.values) return null;
  const cards = [...new Set(Object.keys(one.values).map((id) => cardOf(annahmen, levers, id)))].filter((id) => !isAssumption(id)).filter((id) => annahmen.parameters[id].slider.support_year || annahmen.parameters[id].slider.reform);
  if (!cards.length) return null;
  const view = { scenario: one.scenario, values: one.values, result };
  const plain = (id) => valueAt(annahmen.parameters[id].values[one.scenario] ?? annahmen.parameters[id].values.base, laeufe.model.last_year);
  const isLaw = (id) => Boolean(annahmen.parameters[id].slider.reform);
  const laws = cards.filter(isLaw).length;
  const [single, several] = laws === cards.length ? ["vortrag.reform_eine", "vortrag.reformen"] : laws ? ["vortrag.annahme_eine", "vortrag.einstellungen"] : ["vortrag.annahme_eine", "vortrag.annahmen"];
  const parts = cards.map((id) => ({ id, forecast: createForecast({ annahmen, state: view, change() {}, scenarioValue: plain, readonly: true, ownName: t(isLaw(id) ? "vortrag.diese_reform" : "vortrag.eigene_annahme") }, id) }));
  const lines = describeSettings(annahmen, one.values, one.scenario);
  const said = (id) => (lines.find((line) => line.id === id && !line.start)?.text ?? "").replace(`${annahmen.parameters[id].label}: `, "");
  const node = section(
    `variante-folie ${colourClass(one)}`,
    el("p", { class: "vortrag-vorzeile" }, el("span", { class: "vortrag-farbe", "aria-hidden": "true" }), one.name),
    el("h2", {}, cards.length === 1 ? t(single) : capital(t(several, { zahl: word(cards.length) }))),
    el("p", { class: "vortrag-text" }, t(laws === cards.length ? "vortrag.reformen_text" : laws ? "vortrag.einstellungen_text" : "vortrag.annahmen_text")),
    // Eine einzelne hat Platz für die Zahlen der andern daneben.
    el("div", { class: "vortrag-prognosen" }, parts.map(({ id, forecast }) => el("div", { class: "vortrag-prognose" }, el("h3", {}, annahmen.parameters[id].label), el("p", {}, said(id)), forecast.chart)), parts.length === 1 ? parts[0].forecast.views : null),
  );
  return { node, draw: () => parts.forEach(({ forecast }) => forecast.draw()) };
}

// Die anderen Annahmen, mit denen eine Variante rechnet (Entscheid L-3.6): die Frage und beide Werte, bei höchstens zweien auch, warum
// das unsicher ist und wer es klären könnte.
function assumptionSection(one) {
  const on = switchedOn(annahmen, one.values);
  if (!resultOf(one) || !on.length) return null;
  const pair = (key, text) => [el("dt", {}, t(key)), el("dd", {}, text)];
  const full = ({ assumption, alternative }) =>
    el("div", { class: "vortrag-annahme" }, el("h3", {}, assumption.question), el("dl", {}, pair("unsicher.modell", assumption.base_text), pair("vortrag.andere_hier", alternative.text), pair("unsicher.warum", assumption.why), pair("unsicher.wer", `${assumption.who}.`)));
  const table = () =>
    el(
      "table",
      { class: "vortrag-tabelle vortrag-annahmen-tabelle" },
      el("thead", {}, el("tr", {}, ["vortrag.andere_frage", "unsicher.modell", "vortrag.andere_hier"].map((key) => el("th", { scope: "col" }, t(key))))),
      el("tbody", {}, on.map(({ assumption, alternative }) => el("tr", {}, el("th", { scope: "row" }, assumption.question), el("td", {}, assumption.base_text), el("td", {}, alternative.text)))),
    );
  const node = section(
    `variante-folie ${colourClass(one)}`,
    el("p", { class: "vortrag-vorzeile" }, el("span", { class: "vortrag-farbe", "aria-hidden": "true" }), one.name),
    el("h2", {}, on.length === 1 ? t("vortrag.andere_eine", { titel: on[0].assumption.title }) : capital(t("vortrag.andere_titel", { zahl: word(on.length) }))),
    el("p", { class: "vortrag-text" }, t("vortrag.andere_text")),
    on.length > 2 ? el("div", { class: "tabellenrahmen" }, table()) : el("div", { class: "vortrag-annahmen" }, on.map(full)),
    overlapNotes(annahmen, one.values).map((text) => el("p", { class: "klein" }, text)),
  );
  return { node, draw() {} };
}

// Was jede Einstellung zum Fonds beiträgt und woher das Geld kommt, im Endjahr des Zeitraums.
function effectSection(one) {
  const result = resultOf(one);
  if (!result?.values) return null;
  const effect = effects.get(keyOf(one));
  const at = place();
  const priced = (run, name) => run.yearly[`${name}_2025_prices`][at];
  const change = (name) => priced(result, name) - priced(plainOf(one), name);
  const spending = change("expenditure");
  const interest = effect?.total.effect.interest_2025_prices[at] ?? null;
  const revenue = [["vortrag.beitraege", "contributions"], ["vortrag.mwst", "vat_revenue"], ["vortrag.bund", "federal_contribution"]].map(([key, column]) => ({ label: t(key), value: change(column) }));
  const sources = [
    ...revenue,
    { label: t("vortrag.uebrige"), value: change("revenue_excl_capital_income") - revenue.reduce((sum, row) => sum + row.value, 0) },
    { label: t(spending < 0 ? "vortrag.weniger_ausgaben" : "vortrag.mehr_ausgaben"), value: -spending },
    ...(interest === null ? [] : [{ label: t("vortrag.zinsen"), value: interest }]),
  ].filter((row) => Math.abs(row.value) >= SMALL).map((row) => ({ ...row, cls: colourClass(one) }));
  const parts = effect?.levers.filter((lever) => lever.effect && Math.abs(lever.effect.sum_result_2025_prices[at]) >= SMALL) ?? [];
  const added = parts.map((lever) => ({ label: leverName(lever), value: lever.effect.sum_result_2025_prices[at], cls: colourClass(one) })).sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
  const together = effect?.together?.sum_result_2025_prices[at] ?? 0;
  const total = effect?.total.effect.sum_result_2025_prices[at] ?? null;
  const money = (value, digits) => t("einheit.chf_million", { zahl: formatSigned(value / 1000, digits) });
  const largest = [...sources].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];
  const title = parts.length > 1 ? t("vortrag.staerkste", { name: added[0].label, wert: money(added[0].value, 0), jahr: state.until }) : largest ? t("vortrag.groesste", { name: largest.label, wert: money(largest.value, 1), jahr: state.until }) : t("vortrag.woher_nichts");
  const node = section(
    `variante-folie ${colourClass(one)}`,
    el("p", { class: "vortrag-vorzeile" }, el("span", { class: "vortrag-farbe", "aria-hidden": "true" }), one.name),
    el("h2", {}, title),
    el(
      "div",
      { class: "vortrag-spalten gleich" },
      parts.length > 1
        ? el("div", {}, el("h3", {}, t("vortrag.beitrag_titel", { jahr: state.until })), el("p", { class: "klein" }, t("vortrag.beitrag_text")), bars([...added, ...(Math.abs(together) >= SMALL ? [{ label: t("wirkung.zusammenwirken"), value: together, cls: "ohne" }] : []), { label: t("wirkung.gesamt"), value: total, cls: colourClass(one), total: true }]))
        : effect
          ? el("div", {}, el("h3", {}, t("vortrag.beitrag_titel", { jahr: state.until })), el("p", { class: "vortrag-gross" }, money(total ?? 0, 0)), el("p", { class: "klein" }, t("vortrag.beitrag_eine")))
          : el("p", { class: "vortrag-text" }, t("vortrag.wird_gerechnet")),
      el("div", {}, el("h3", {}, t("vortrag.woher", { jahr: state.until })), el("p", { class: "klein" }, t("vortrag.woher_text")), sources.length ? bars(sources) : el("p", {}, t("vortrag.woher_nichts"))),
    ),
  );
  return { node, draw() {} };
}

function leverName(lever) {
  if (isAssumption(lever.id)) return settingName(annahmen, lever.id);
  const id = lever.id.replace(/:measured_start$/, "");
  const name = annahmen.parameters[id].label.replace(/ \(.*\)$/, "");
  return id === lever.id ? name : t("rechner.chip_start_name", { name });
}

// Und wenn es anders kommt: jede Variante mit der Bevölkerung nach BFS tief, Referenz und hoch.
function rangeSection(list) {
  const own = list.filter((one) => resultOf(one));
  const scenarios = laeufe.model.official;
  const complete = own.filter((one) => scenarios.every((scenario) => resultOf(one, scenario)));
  // Eine Annahme, die nur zum mittleren Szenario passt, lässt sich mit «tief» und «hoch» nicht rechnen.
  const without = own.filter((one) => scenarios.some((scenario) => unfitting(annahmen, scenario, one.values).length));
  if (own.length === without.length) return null;
  if (!complete.length) return { node: section("", el("h2", {}, t("vortrag.anders_titel")), el("p", { class: "vortrag-text" }, t("vortrag.wird_gerechnet"))), draw() {} };
  const host = el("div", { class: "vortrag-grafik" });
  const rows = [{ name: t("vortrag.ohne"), cls: "ohne", run: (scenario) => laeufe.runs[scenario] }, ...complete.map((one) => ({ name: one.name, cls: colourClass(one), run: (scenario) => resultOf(one, scenario) }))].map((row) => ({ ...row, values: Object.fromEntries(scenarios.map((scenario) => [scenario, row.run(scenario).yearly.fund_ratio[place()]])) }));
  const robust = rows.slice(1).filter((row) => lasts(row.run("low")));
  const title = () => capital(t(robust.length === rows.length - 1 ? "vortrag.anders_alle" : robust.length === 0 ? "vortrag.anders_keine" : robust.length === 1 ? "vortrag.anders_eine" : "vortrag.anders_einige", { zahl: word(robust.length), jahr: state.until, name: robust[0]?.name }));
  function draw() {
    const width = Math.max(300, Math.round(host.clientWidth / zoom()));
    const wide = width > 640;
    // Neben jedem Ende steht seine Zahl: Der Platz dafür richtet sich nach der längsten.
    const room = Math.max(...rows.flatMap((row) => Object.values(row.values)).map((value) => formatNumber(value, 0).length)) * 8.5 + 34;
    const [left, right] = [(wide ? Math.min(210, width * 0.24) : -14) + room, room];
    const names = wide ? left - room : 0;
    const line = wide ? (state.presenting ? 54 : 44) : 58;
    const top = 34;
    const every = rows.flatMap((row) => Object.values(row.values));
    const [low, high] = [Math.min(0, ...every), Math.max(100, ...every)];
    const x = (value) => left + ((value - low) / (high - low)) * (width - left - right);
    const height = top + rows.length * line + 26;
    const drawing = svg("svg", { viewBox: `0 0 ${width} ${height}`, width: width * zoom(), height: height * zoom(), role: "img", "aria-label": rows.map((row) => `${row.name}: ${scenarios.map((scenario) => `${t(`lauf.${scenario}`)} ${ratio(row.values[scenario])}`).join(", ")}`).join("; ") });
    // «null» steht links seiner Linie, «eine Jahresausgabe» rechts: So stossen die beiden nie zusammen.
    for (const [value, label, side] of [[0, t("vortrag.null"), -1], [100, t(wide ? "vortrag.jahresausgabe" : "vortrag.jahresausgabe_kurz"), 1]]) drawing.append(svg("line", { class: value ? "g-marke" : "g-null", x1: x(value), x2: x(value), y1: 4, y2: height - 22 }), svg("text", { class: "g-text", x: x(value) + side * 5, y: 14, "text-anchor": side < 0 ? "end" : "start" }, label));
    rows.forEach((row, i) => {
      const y = top + i * line + (wide ? line / 2 : line / 2 + 10);
      const cls = row.cls === "ohne" ? "referenz" : row.cls;
      if (wide) drawing.append(svg("text", { class: "g-text-stark", x: names, y: y + 5, "text-anchor": "end" }, short(row.name)));
      else drawing.append(svg("text", { class: "g-text-stark", x: names, y: y - 20 }, short(row.name)));
      drawing.append(svg("line", { class: `g-linie spanne-linie f-${cls}`, x1: x(row.values.low), x2: x(row.values.high), y1: y, y2: y }));
      for (const scenario of ["low", "high", "base"]) drawing.append(svg("circle", { class: `${scenario === "base" ? `g-punkt p-${cls}` : `spanne-ende f-${cls}`}`, cx: x(row.values[scenario]), cy: y, r: scenario === "base" ? 8 : 5 }));
      const [a, b] = [row.values.low, row.values.high].sort((one, two) => one - two);
      drawing.append(svg("text", { class: "g-text spanne-zahl", x: x(a) - 10, y: y + 5, "text-anchor": "end" }, formatNumber(a, 0)), svg("text", { class: "g-text spanne-zahl", x: x(b) + 10, y: y + 5 }, `${formatNumber(b, 0)} %`));
    });
    drawing.append(svg("text", { class: "g-achsentitel", x: wide ? (left + width - right) / 2 : width / 2, y: height - 4, "text-anchor": "middle" }, t(wide ? "vortrag.anders_achse" : "vortrag.anders_achse_kurz", { jahr: state.until })));
    host.replaceChildren(drawing);
  }
  let seen = 0;
  new ResizeObserver(() => {
    if (Math.round(host.clientWidth) !== seen) {
      seen = Math.round(host.clientWidth);
      draw();
    }
  }).observe(host);
  const legend = el("p", { class: "vortrag-text" }, t("vortrag.anders_text"), without.length ? ` ${t("vortrag.anders_ohne", { namen: quoted(without) })}` : "");
  return { node: section("", el("h2", {}, title()), legend, el("figure", { class: "vortrag-abbildung" }, host, el("p", { class: "vortrag-werkzeug" }, imageButton(host, title)))), draw };
}

function tableSection(list) {
  const done = list.filter((one) => resultOf(one));
  if (!done.length) return null;
  const years = ENDS;
  const last = laeufe.model.last_year;
  const row = (name, run, cls = "") => {
    const level = run.yearly.fund_ratio;
    const span = level.slice(1);
    const lowest = span.reduce((best, value, i) => (value < span[best] ? i : best), 0);
    const at = (column, year) => run.yearly[column][year - base()];
    const { empty, gone } = fundYears(run);
    // Die Spalte «nichts mehr angelegt ab» nennt das Jahr auch, wenn das Geld im selben Jahr aufgebraucht ist: Ein Strich hiesse, es sei noch angelegt.
    return el("tr", { class: cls }, el("th", { scope: "row" }, el("span", { class: "vortrag-farbe", "aria-hidden": "true" }), name), el("td", {}, empty !== null ? String(empty) : gone === null ? t("zahl.nie", { jahr: last }) : t("rechner.kachel_nie_ganz")), el("td", {}, String(run.landmarks.fund_debt_interest_first ?? "–")), ...years.map((year) => el("td", {}, ratio(at("fund_ratio", year)))), el("td", {}, `${ratio(span[lowest])} (${base() + 1 + lowest})`), el("td", {}, formatQuantity(at("fund_2025_prices", state.until), "chf_million_2025_prices", texts)), el("td", {}, formatQuantity(at("pay_as_you_go_result_2025_prices", state.until), "chf_million_2025_prices", texts, true)));
  };
  const head = [t("vortrag.spalte_variante"), t("kachel.fund_used_up_first"), t("vortrag.spalte_angelegt"), ...years.map((year) => t("vortrag.spalte_fonds", { jahr: year })), t("vortrag.spalte_tief"), t("vortrag.spalte_franken", { jahr: state.until }), t("vortrag.spalte_ergebnis", { jahr: state.until })];
  const table = el(
    "table",
    { class: "vortrag-tabelle" },
    el("caption", { class: "nur-vorlesen" }, t("vortrag.tabelle_titel")),
    el("thead", {}, el("tr", {}, head.map((text) => el("th", { scope: "col" }, text)))),
    el("tbody", {}, [...new Set(done.map((one) => one.scenario))].map((scenario) => row(scenario === "base" ? t("vortrag.ohne") : t("vortrag.ohne_szenario", { szenario: t(`lauf.${scenario}`) }), laeufe.runs[scenario], "ohne")), done.map((one) => row(one.name, resultOf(one), colourClass(one)))),
  );
  return { node: section("", el("h2", {}, t("vortrag.tabelle_titel")), el("p", { class: "vortrag-text" }, t("vortrag.tabelle_text")), el("div", { class: "tabellenrahmen" }, table), el("p", { class: "nur-bildschirm" }, el("button", { type: "button", class: "link-knopf", onclick: saveNumbers }, t("vortrag.csv")))), draw() {} };
}

function methodSection(list) {
  return {
    node: section(
      "",
      el("h2", {}, t("vortrag.methode_titel")),
      el("p", { class: "vortrag-text" }, t("vortrag.methode_text", { version: stand.version, stand: stand.commit_short, quellen_bis: stand.sources_until })),
      el("ul", { class: "vortrag-liste" }, [t("vortrag.methode_pruefung"), t("vortrag.methode_keine_prognose"), t("grafik.hinweis_unter_null"), t("vortrag.methode_rueckwirkung"), laeufe.model.note_after_bsv_short].map((text) => el("li", {}, text))),
      el("details", { class: "vortrag-alles" }, el("summary", {}, t("vortrag.alle_einstellungen")), list.map((one) => el("div", {}, el("h3", {}, one.name), el("ul", { class: "vortrag-liste" }, describeSettings(annahmen, one.values, one.scenario).map((line) => el("li", {}, line.text)))))),
      el("p", { class: "nur-bildschirm" }, el("a", { href: `${root}annahmen.html` }, t("nav.annahmen")), " · ", el("a", { href: `${root}grenzen.html` }, t("nav.grenzen")), " · ", el("a", { href: `${root}fragen.html` }, t("nav.fragen"))),
    ),
    draw() {},
  };
}

// --- Zahlen als Datei ----------------------------------------------------------------------------------------------------

function saveNumbers() {
  const columns = Object.keys(laeufe.quantities);
  const quote = (text) => `"${String(text).replace(/"/g, '""')}"`;
  const runs = [...laeufe.model.official.map((scenario) => [t("vortrag.ohne_szenario", { szenario: t(`lauf.${scenario}`) }), laeufe.runs[scenario]]), ...ready().map((one) => [one.name, resultOf(one)])];
  const lines = [[quote(t("vortrag.spalte_variante")), quote(t("grafik.jahr")), ...columns].join(",")];
  for (const [name, run] of runs) laeufe.model.years.forEach((year, i) => lines.push([quote(name), year, ...columns.map((column) => run.yearly[column][i] ?? "")].join(",")));
  const link = el("a", { href: URL.createObjectURL(new Blob([CSV_MARK, `${lines.join("\n")}\n`], { type: "text/csv;charset=utf-8" })), download: t("vortrag.csv_name") });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// --- Rechnen, was fehlt ----------------------------------------------------------------------------------------------------

async function model() {
  if (kern) return kern;
  if (!stand.runtime_available) return null;
  nodes.status.hidden = false;
  nodes.status.textContent = t("vortrag.laedt");
  const next = new Rechenkern(() => {}, stand.bytecode);
  try {
    await next.start();
    kern = next;
  } catch (error) {
    nodes.status.textContent = t("rechner.status_fehler", { grund: error.message });
    return null;
  }
  return kern;
}

// Nach jedem Ergebnis neu zu zeichnen wäre bei vielen Varianten zäh: höchstens zweimal pro Sekunde.
let waiting = 0;
function renderSoon() {
  waiting ||= setTimeout(() => {
    waiting = 0;
    render();
  }, 500);
}

// Was für die gewählten Varianten noch fehlt, der Reihe nach: zuerst die Läufe selbst, dann die Wirkung je Einstellung, dann die Läufe mit
// der Bevölkerung nach BFS tief und hoch.
function nextTask() {
  const list = chosen().filter((one) => Object.keys(one.values).length);
  const open = (key) => !failed.has(key);
  for (const one of list) if (!results.has(keyOf(one)) && open(keyOf(one))) return { one, scenario: one.scenario };
  for (const one of list) if (results.has(keyOf(one)) && !effects.has(keyOf(one)) && open(`w${keyOf(one)}`)) return { one, effect: true };
  for (const one of list) for (const scenario of laeufe.model.official) if (!results.has(keyOf(one, scenario)) && open(keyOf(one, scenario)) && !unfitting(annahmen, scenario, one.values).length) return { one, scenario };
  return null;
}

async function effectOf(one) {
  const request = { based_on: one.scenario, values: one.values, groups: settingGroups(annahmen, levers, one.values), quantity: "fund_ratio" };
  let steps = 1;
  for (let step = 0; step < steps; step += 1) {
    const answer = await kern.wirkung({ ...request, step });
    if (!answer.ok) return null;
    steps = answer.steps;
  }
  const answer = await kern.wirkung(request);
  return answer.ok ? answer.effects : null;
}

let preparedResult = async () => null; // das vorgerechnete Ergebnis zu einer Einstellung (vorab.js)

// Gibt zurück, wenn nichts mehr fehlt; wer drucken will, wartet darauf.
let filled = Promise.resolve();
function fill() {
  if (!filling) filled = compute();
  return filled;
}

// Solange noch etwas fehlt, wartet das Vorführen: Sonst begänne es mit einem Teil der Folien.
function holdShow(on) {
  nodes.show.disabled = on;
  nodes.show.textContent = t(on ? "vortrag.vorfuehren_wartet" : "vortrag.vorfuehren");
}

async function compute() {
  filling = true;
  if (!state.presenting && nextTask()) holdShow(true);
  for (let task = nextTask(); task; task = nextTask()) {
    const { one, scenario, effect } = task;
    const key = effect ? resultKey(stand, one.scenario, one.values, "wirkung") : keyOf(one, scenario);
    let answer = await readResult(key);
    if (!answer && !effect) answer = await preparedResult(scenario, one.values);
    if (!answer) {
      const running = await model();
      if (!running) break;
      nodes.status.textContent = t("vortrag.rechnet", { name: one.name });
      if (effect) answer = await effectOf(one);
      else {
        const run = await running.nebenbei(scenario, one.values);
        answer = run.ok ? run.result : null;
      }
      if (answer) writeResult(key, answer);
    }
    if (!answer) failed.add(effect ? `w${keyOf(one)}` : key);
    else if (effect) effects.set(keyOf(one), answer);
    else results.set(key, answer);
    renderSoon();
  }
  if (kern) nodes.status.hidden = true;
  holdShow(false);
  filling = false;
}

// --- Zusammenbau ------------------------------------------------------------------------------------------------------------

let postponed = false; // während des Schreibens bleibt der Text stehen; danach zeichnet sich die Seite neu
const render = calm(() => {
  const list = chosen();
  const active = document.activeElement;
  postponed = Boolean(active?.isContentEditable && nodes.article.contains(active));
  if (postponed) return;
  const scroll = scrollY;
  for (const one of sections) one.remove?.();
  const part = (name, build) => (state.without.has(name) ? null : build());
  sections = list.length
    ? [
        headSection(list),
        part("lage", startSection),
        part("vergleich", () => overviewSection(list)),
        part("reichweite", () => reachSection(list)),
        ...list.flatMap((one, i) => [solutionSection(one, i + 1, list.length), part("annahmen", () => forecastSection(one)), part("annahmen", () => assumptionSection(one)), part("wirkung", () => effectSection(one))]),
        part("spanne", () => rangeSection(list)),
        part("tabelle", () => tableSection(list)),
        methodSection(list),
      ].filter(Boolean)
    : [];
  clear(nodes.article).append(...(list.length ? sections.map((one) => one.node) : [emptyNote()]));
  for (const one of sections) one.draw();
  nodes.pages.textContent = "";
  if (!state.presenting) scrollTo({ top: scroll, behavior: "instant" });
  else showPage(page);
  drawBar();
});

const emptyNote = () => el("div", { class: "hinweis" }, el("p", {}, t(all().length ? "vortrag.nichts_gewaehlt" : "vortrag.keine_varianten")), el("p", {}, el("a", { class: "knopf", href: `${root}rechner.html` }, t("vortrag.zum_rechner"))));

function drawBar() {
  const list = all();
  const coloured = new Map(chosen().map((one) => [one.id, one]));
  nodes.bar.hidden = !list.length; // ohne Varianten gibt es nichts zu wählen und nichts vorzuführen
  clear(nodes.partList).append(
    ...PARTS.map((name) => {
      const box = el("input", { type: "checkbox", checked: !state.without.has(name) });
      box.addEventListener("change", () => {
        if (box.checked) state.without.delete(name);
        else state.without.add(name);
        if (!state.foreign) changeTalk({ without: [...state.without] });
        render();
      });
      return el("li", {}, el("label", { class: "haken" }, box, el("span", {}, t(`vortrag.teil.${name}`))));
    }),
  );
  clear(nodes.choices).append(
    ...list.map((one) => {
      const box = el("input", { type: "checkbox", checked: !state.hidden.has(one.id) });
      box.addEventListener("change", () => {
        if (box.checked) state.hidden.delete(one.id);
        else state.hidden.add(one.id);
        if (!state.foreign) changeTalk({ hidden: [...state.hidden] });
        render();
        fill();
      });
      return el("li", { class: colourClass(coloured.get(one.id) ?? { colour: null }) }, el("label", { class: "haken" }, box, el("span", {}, one.name)));
    }),
  );
  nodes.choiceTitle.textContent = t("vortrag.auswahl", { zahl: chosen().length, alle: list.length });
  for (const button of nodes.ends.querySelectorAll("button")) button.setAttribute("aria-pressed", String(Number(button.value) === state.until));
}

async function copyLink() {
  const words = state.foreign ?? talk();
  const address = `${location.origin}${location.pathname}#${await shareHash(chosen(), { title: words.title ?? undefined, lead: words.lead ?? undefined, author: words.author ?? undefined })}`;
  try {
    await navigator.clipboard.writeText(address);
    nodes.message.textContent = t("vortrag.link_kopiert");
  } catch {
    nodes.message.textContent = t("rechner.link_manuell", { link: address });
  }
}

// --- Vorführen: jeder Abschnitt eine Folie ------------------------------------------------------------------------------------

let page = 0;
function showPage(next) {
  const slides = [...nodes.article.querySelectorAll(".folie")];
  page = Math.min(Math.max(next, 0), slides.length - 1);
  slides.forEach((slide, i) => slide.classList.toggle("sichtbar", i === page));
  nodes.pages.textContent = t("vortrag.folie", { nummer: page + 1, zahl: slides.length });
  sections[page]?.draw();
  slides[page]?.scrollTo?.(0, 0);
}

function present(on) {
  if (state.presenting === on) return;
  state.presenting = on;
  document.body.classList.toggle("vorfuehren", on);
  nodes.pager.hidden = !on;
  if (on) {
    page = 0;
    document.documentElement.requestFullscreen?.().catch(() => {});
    render();
    nodes.article.focus({ preventScroll: true });
  } else {
    if (document.fullscreenElement) document.exitFullscreen?.();
    render();
    scrollTo({ top: 0, behavior: "instant" });
  }
}

function pageKeys(event) {
  if (!state.presenting || event.target.isContentEditable) return;
  const next = { ArrowRight: page + 1, PageDown: page + 1, " ": page + 1, ArrowLeft: page - 1, PageUp: page - 1, Home: 0, End: Infinity }[event.key];
  if (event.key === "Escape") present(false);
  else if (next !== undefined) {
    event.preventDefault();
    showPage(next === Infinity ? sections.length - 1 : next);
  }
}

async function build() {
  await start();
  const [loaded, regler, uncertain] = await Promise.all([loadJson("annahmen"), loadJson("regler"), loadJson("unsicher")]);
  annahmen = { ...loaded, uncertain };
  levers = regler.settings ?? {};
  preparedResult = createPrepared({ annahmen, scenarios: laeufe.model.official, listed: regler.prepared, idOf: (scenario, values) => idOfSetting(annahmen, scenario, values), load: loadJson });
  state.foreign = await readShare(location.hash, annahmen);
  if (!state.foreign) {
    state.hidden = new Set(talk().hidden ?? []);
    state.without = new Set((talk().without ?? []).filter((name) => PARTS.includes(name)));
  }
  state.until = talk().until && ENDS.includes(talk().until) ? talk().until : 2070;

  const button = (text, onclick, cls = "knopf-leise") => el("button", { type: "button", class: cls, onclick }, text);
  nodes.choices = el("ul", {});
  nodes.partList = el("ul", {});
  nodes.choiceTitle = el("summary", {});
  nodes.ends = el("div", { class: "schnellwahl", role: "group", "aria-label": t("vortrag.zeitraum") }, ENDS.map((year) => {
    const node = button(t("zeitraum.bis_jahr", { bis: year }), () => {
      state.until = year;
      if (!state.foreign) changeTalk({ until: year });
      render();
    }, "wahl");
    node.value = year;
    return node;
  }));
  nodes.message = el("p", { class: "klein vortrag-meldung", role: "status" });
  nodes.status = el("p", { class: "klein vortrag-meldung", role: "status", hidden: true });
  nodes.article = el("article", { class: "vortrag", tabindex: -1 });
  nodes.show = button(t("vortrag.vorfuehren"), () => present(true), "knopf");
  nodes.pages = el("span", { class: "vortrag-seite", "aria-live": "polite" });
  nodes.pager = el("div", { class: "vortrag-blaettern", hidden: true }, button(t("vortrag.zurueck"), () => showPage(page - 1)), nodes.pages, button(t("vortrag.weiter"), () => showPage(page + 1)), button(t("vortrag.beenden"), () => present(false)));
  const shared = state.foreign
    ? el("div", { class: "hinweis nur-bildschirm" }, el("p", {}, t("vortrag.fremd"), state.foreign.dropped ? ` ${t("variante.weggelassen", { zahl: state.foreign.dropped })}` : ""), el("p", {}, button(t("vortrag.uebernehmen"), (event) => {
        const count = takeSolutions(state.foreign.varianten);
        event.target.replaceWith(el("span", {}, t("vortrag.uebernommen", { zahl: count }), " ", el("a", { href: `${root}rechner.html` }, t("vortrag.zum_rechner"))));
      }, "knopf")))
    : null;
  nodes.bar = el(
    "div",
    { class: "vortrag-leiste nur-bildschirm" },
    el("details", { class: "vortrag-auswahl" }, nodes.choiceTitle, el("div", { class: "vortrag-wahl" }, el("p", { class: "vortrag-wahl-titel" }, t("vortrag.wahl_varianten")), nodes.choices, el("p", { class: "vortrag-wahl-titel" }, t("vortrag.wahl_teile")), nodes.partList)),
    nodes.ends,
    nodes.show,
    button(t("rechner.link_kopieren"), copyLink),
    button(t("vortrag.drucken"), async () => {
      await fill();
      render();
      print();
    }),
    el("a", { class: "knopf-leise", href: `${root}rechner.html` }, t("vortrag.zum_rechner")),
  );
  clear(document.getElementById("vorstellen")).append(...[shared, nodes.bar, nodes.message, nodes.status, nodes.article, nodes.pager].filter(Boolean));
  render();
  addEventListener("keydown", pageKeys);
  addEventListener("hashchange", () => location.reload()); // ein anderer Link im selben Tab
  document.addEventListener("fullscreenchange", () => !document.fullscreenElement && present(false));
  nodes.article.addEventListener("focusout", () => setTimeout(() => postponed && render(), 0));
  addEventListener("resize", () => state.presenting && sections[page]?.draw());
  if (!state.foreign) {
    // Änderungen im Rechner (anderer Tab) erscheinen hier von selbst; eigene Texte lösen kein neues Zeichnen aus.
    let seen = JSON.stringify(solutions().map(({ note, changed, ...rest }) => rest));
    onSolutions(() => {
      const now = JSON.stringify(solutions().map(({ note, changed, ...rest }) => rest));
      if (now === seen) return;
      seen = now;
      render();
      fill();
    });
  }
  fill();
}

build().catch((error) => {
  console.error(error);
  document.getElementById("vorstellen").append(el("p", { class: "meldung" }, String(error.message)));
});
