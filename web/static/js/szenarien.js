// Seite «Szenarien»: worin sich die drei Szenarien des BFS unterscheiden, und die zusätzlichen
// Parametersätze des Modells (Dateien in parameters/scenarios/), je mit Quelle, Entscheid und Ergebnis.

import {
  SHORT_RANGE,
  belowZeroNote,
  usedUpMarks,
  bsvFigure,
  bsvLines,
  bsvNotes,
  bsvSummary,
  buildFigures,
  contentChoices,
  continuationBox,
  fixedNotes,
  hasBsv,
  keyFigures,
  modelLine,
  observedSeries,
  openWoherAt,
  overlayToggle,
  pastNotes,
  pastSummary,
  readingText,
  sourceLine,
  zones,
} from "./abbildungen.js";
import { formatQuantity } from "./format.js";
import { bandNote, bandToggle, hasBand, withBand } from "./bandbreite.js";
import { fanFacts, fanNote, fanToggle, hasFan, withFan } from "./faecher.js";
import { figure, toggle } from "./grafik.js";
import {
  artBadge,
  clear,
  decisionLink,
  el,
  formatParameter,
  laeufe,
  loadJson,
  numberButton,
  openWoher,
  repoFile,
  root,
  sourceList,
  start,
  t,
  texts,
  valueAt,
} from "./kern.js";
import { currentRange, onRange, rangeControl } from "./zeitraum.js";

let annahmen = null;
let dateien = null;
let config = null;
let gruppen = null;
const state = { run: null, column: "fund_ratio" };
// Abstand der Fondsquote eines Laufs vom Ausgangsszenario im Jahr, das seine Zeile zeigt. Nur zum Ordnen
// («nach Wirkung»); angezeigt wird er nie, die Zeile zeigt die beiden Werte des Modells.
const distances = new Map();
let frame = null;
const nodes = {};

// Parameter, deren Wert sich zwischen den drei Szenarien unterscheidet, mit dem Wert am Ende der Reihe.
function buildDifferences(host) {
  const model = laeufe.model;
  const rows = Object.entries(annahmen.parameters)
    .filter(([, entry]) => "low" in entry.values || "high" in entry.values)
    .map(([id, entry]) => {
      const year = entry.horizon ?? model.last_year;
      const cell = (scenario) => el("td", { class: "z" }, formatParameter(entry, valueAt(entry.values[scenario] ?? entry.values.base, year)));
      return el(
        "tr",
        {},
        el("th", { scope: "row" }, el("button", { type: "button", class: "link-knopf", onclick: () => openWoher(`p|${id}`) }, entry.label)),
        el("td", { class: "z" }, String(year)),
        cell("low"),
        cell("base"),
        cell("high"),
      );
    });
  clear(host).append(
    el(
      "div",
      { class: "tabellenrahmen" },
      el(
        "table",
        { class: "tabelle-daten" },
        el("caption", {}, t("szenario.unterschied_titel")),
        el("thead", {}, el("tr", {}, [t("szenario.spalte_annahme"), t("grafik.jahr"), t("lauf.low"), t("lauf.base"), t("lauf.high")].map((head, position) => el("th", { scope: "col", class: position ? "z" : null }, head)))),
        el("tbody", {}, rows),
      ),
    ),
  );
}

function overrideLine(id, override) {
  const entry = annahmen.parameters[id];
  const value =
    override.value !== null
      ? t("szenario.wert", { wert: formatParameter(entry, override.value) })
      : t("szenario.pfad", {
          pfad: Object.entries(override.path)
            .map(([year, number]) => `${year}: ${formatParameter(entry, number)}`)
            .join(", "),
        });
  return el(
    "li",
    {},
    el("a", { href: `${root}annahmen.html#p-${id}` }, entry.label),
    `: ${value} `,
    artBadge(override.kind ?? entry.kind),
    el("p", { class: "klein" }, override.rationale, " ", override.decisions.map((code) => [decisionLink(code, annahmen, true), " "])),
    sourceList(override.sources, annahmen),
  );
}

function runRow(id, run) {
  const years = [laeufe.model.last_year_of_bsv_comparison, SHORT_RANGE, laeufe.model.last_year];
  const unit = laeufe.quantities.fund_ratio.unit;
  const value = (source, year) => formatQuantity(valueAt(source.yearly.fund_ratio, year), unit, texts);
  const base = laeufe.runs[run.based_on];
  // Kopfzeile: das Jahr der kurzen Sicht; weicht der Lauf dort noch nicht vom Ausgangsszenario ab
  // (seine Annahme wirkt erst später), das letzte Jahr, damit er nicht wirkungslos aussieht.
  const headYear = value(run, years[1]) === value(base, years[1]) ? years[2] : years[1];
  const fundAt = (source) => valueAt(source.yearly.fund_ratio, headYear);
  distances.set(id, Math.abs((fundAt(run) ?? 0) - (fundAt(base) ?? 0)));
  const show = el("button", { type: "button", class: "knopf-leise" }, t("szenario.zeigen"));
  show.addEventListener("click", () => {
    state.run = id;
    nodes.refreshFigure();
    document.getElementById("parametersatz-grafik").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  const body = el("div", { class: "eintrag-inhalt" });
  const row = el(
    "details",
    { class: "eintrag", id: `lauf-${id}` },
    el(
      "summary",
      {},
      el("span", { class: "eintrag-name" }, run.label),
      el("span", { class: "eintrag-wert" }, `${headYear}: ${value(run, headYear)}`),
      el("span", { class: "eintrag-zeile2" }, `${t("szenario.kennzahl")}; ${t(`lauf.${run.based_on}`)} ${headYear}: ${value(base, headYear)}`),
    ),
    body,
  );
  row.addEventListener("toggle", () => {
    if (!row.open || body.firstChild) return;
    body.append(
      el("p", {}, run.description),
      el("p", {}, show),
      el("h3", {}, t("szenario.ausgang", { szenario: t(`lauf.${run.based_on}`) })),
      el("ul", {}, Object.entries(run.overrides).map(([parameter, override]) => overrideLine(parameter, override))),
      el("h3", {}, t("szenario.kennzahl")),
      el(
        "div",
        { class: "tabellenrahmen" },
        el(
          "table",
          {},
          el("thead", {}, el("tr", {}, el("th", { scope: "col" }, t("szenario.spalte_lauf")), years.map((year) => el("th", { scope: "col", class: "z" }, String(year))))),
          el(
            "tbody",
            {},
            el("tr", {}, el("th", { scope: "row" }, run.label), years.map((year) => el("td", { class: "z" }, numberButton(value(run, year), `q|fund_ratio|${id}|${year}`)))),
            el("tr", {}, el("th", { scope: "row" }, t(`lauf.${run.based_on}`)), years.map((year) => el("td", { class: "z" }, numberButton(value(base, year), `q|fund_ratio|${run.based_on}|${year}`)))),
          ),
        ),
      ),
      el("p", { class: "klein" }, t("szenario.datei"), " ", repoFile(config, run.file), " · ", el("a", { href: `${root}daten/lauf-${id}.csv` }, t("woher.csv"))),
    );
  });
  return row;
}

function buildRunFigure(host) {
  const first = laeufe.model.base_year;
  const run = () => dateien.runs[state.run];
  const words = () => ({ ...currentRange(), szenario: t(`lauf.${run().based_on}`), groesse: t(`groesse.${state.column}`) });
  // Schnellwahl mit Inhalt: Jahre aus dem gewählten Parametersatz.
  const range = rangeControl(() => contentChoices(run(), run().label));
  const bsv = overlayToggle("bsv", t("grafik.bsv_zeigen"));
  const band = bandToggle(() => nodes.refreshFigure());
  const fan = fanToggle(() => nodes.refreshFigure());
  nodes.refreshFigure = () => {
    bsv.show(hasBsv(state.column));
    band.show(hasBand(state.column));
    fan.show(hasFan(state.column));
    range.update();
    frame.refresh();
  };
  frame = figure(host, {
    id: "parametersatz",
    title: () => `${t(`groesse.${state.column}`)}: ${run().label}`,
    subtitle: () => t("abb.parametersatz.untertitel", words()),
    controls: [bsv.node, band.node, fan.node],
    range: range.node,
    build: () => {
      const { von, bis } = currentRange();
      return {
        from: von,
        to: bis,
        unit: laeufe.quantities[state.column].unit,
        series: [
          von < first ? observedSeries(state.column) : null,
          withFan(withBand(modelLine(run().based_on, { id: "base", values: laeufe.runs[run().based_on].yearly[state.column], first, cls: "referenz" }), state.column, laeufe.runs[run().based_on].yearly), state.column, run().based_on),
          withBand({ id: "run", label: t("linie.parametersatz"), short: t("szenario.gewaehlt"), tip: t("szenario.gewaehlt"), values: run().yearly[state.column], first, cls: "eigen" }, state.column, run().yearly, "eigen"),
          ...bsvLines(state.column),
        ].filter(Boolean),
        marks: [{ value: 100, label: t("grafik.marke_jahresausgabe") }],
        yearMarks: usedUpMarks(state.column, run()),
        zones: zones(von, bis),
        reading: readingText(bis),
        summary: t("abb.eigen.zusammenfassung", words()) + pastSummary([state.column]) + bsvSummary([state.column]),
      };
    },
    box: continuationBox(),
    keyFigures: () =>
      keyFigures([
        { label: t(`linie.${run().based_on}`), column: state.column, runId: run().based_on },
        { label: t("linie.parametersatz"), column: state.column, runId: state.run, run: run() },
        bsvFigure(state.column),
      ]).concat(fanFacts(run().based_on)),
    notes: () => [...pastNotes([state.column]), ...bsvNotes([state.column], run().based_on), currentRange().bis > first ? bandNote(state.column) : "", currentRange().bis > first ? fanNote(state.column) : "", belowZeroNote(state.column, run()), fixedNotes(currentRange().bis), sourceLine()].filter(Boolean),
    woher: () => openWoherAt(state.column, state.run, run()),
  });
  onRange(nodes.refreshFigure);
}

// Der Abschnitt der Parameterdatei, zu dem ein Lauf gehört: der seines ersten abweichenden Parameters
// (Abschnitte wie auf der Seite «Annahmen»). Eine Stelle hinter allen Abschnitten nimmt, was in keinem steht.
function sectionOf(run) {
  const first = Object.keys(run.overrides)[0];
  const position = gruppen.parameter_sections.findIndex((section) => section.parameters.includes(first));
  return position >= 0 ? position : gruppen.parameter_sections.length;
}

// Die Parametersätze nach Thema (Abschnitte der Parameterdatei, mit Sprungleiste) oder nach Wirkung
// (grösster Abstand zum Ausgangsszenario zuerst). Die Zeilen sind dieselben; beim Umschalten ziehen sie um.
function buildRunList(host, ids) {
  const rows = new Map(ids.map((id) => [id, runRow(id, dateien.runs[id])]));
  const titles = [...gruppen.parameter_sections.map((section) => section.title), t("szenario.weitere")];
  const sections = titles.map((title, position) => ({ title, anchor: `thema-${position + 1}`, rows: ids.filter((id) => sectionOf(dateien.runs[id]) === position).map((id) => rows.get(id)) }));
  const used = sections.filter((section) => section.rows.length);
  for (const section of used) {
    section.node = el("section", { class: "annahmen-gruppe", id: section.anchor }, el("h3", {}, section.title, " ", el("span", { class: "klein" }, `(${section.rows.length})`)));
  }
  const jumps = el(
    "nav",
    { class: "sprungliste", "aria-label": t("szenario.themen") },
    el("p", { class: "klein" }, t("szenario.themen")),
    el("ul", {}, used.map((section) => el("li", {}, el("a", { href: `#${section.anchor}` }, section.title)))),
  );
  const note = el("p", { class: "klein" }, t("szenario.wirkung_hinweis"));
  const byEffect = [...ids].sort((a, b) => distances.get(b) - distances.get(a)).map((id) => rows.get(id));
  const list = el("div", {});
  const show = (order) => {
    if (order === "wirkung") {
      clear(list).append(note, ...byEffect);
      return;
    }
    for (const section of used) section.node.append(...section.rows);
    clear(list).append(jumps, ...used.map((section) => section.node));
  };
  const order = toggle(
    t("szenario.ordnung"),
    [
      { value: "thema", label: t("szenario.nach_thema") },
      { value: "wirkung", label: t("szenario.nach_wirkung") },
    ],
    "thema",
    show,
  );
  show("thema");
  clear(host).append(el("div", { class: "filter" }, order), list);
}

// Öffnet den Parametersatz, den die Adresse nennt (szenarien.html#lauf-<Name>), und zeigt ihn.
function openTarget() {
  const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  if (target && target.tagName === "DETAILS") {
    target.open = true;
    target.scrollIntoView();
  }
}

async function build() {
  await start();
  buildFigures();
  [annahmen, dateien, config, gruppen] = await Promise.all([loadJson("annahmen"), loadJson("szenariodateien"), loadJson("seite"), loadJson("gruppen")]);
  buildDifferences(document.getElementById("szenario-unterschiede"));
  const ids = Object.keys(dateien.runs);
  state.run = ids[0];
  buildRunFigure(document.getElementById("parametersatz-grafik"));
  buildRunList(document.getElementById("parametersaetze"), ids);
  openTarget();
  addEventListener("hashchange", openTarget);
}

build().catch((error) => {
  console.error(error);
  document.getElementById("parametersaetze").append(el("p", { class: "meldung" }, String(error.message)));
});
