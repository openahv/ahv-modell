// Die Abbildungen der Seite: welche Grösse, welche Läufe, welche Hinweise. Alle Zahlen stammen aus
// daten/laeufe.json (Export des Modells und amtliche Ist-Werte) oder aus einem Lauf des Modells im Browser.

import { formatQuantity } from "./format.js";
import { figure, toggle } from "./grafik.js";
import { el, laeufe, numberButton, openWoher, stand, t, texts } from "./kern.js";
import { SHORT_RANGE, currentRange, firstYear, flag, initRange, onRange, rangeControl, setFlag } from "./zeitraum.js";

export { SHORT_RANGE };

const baseYear = () => laeufe.model.base_year;

// Zeitzonen der Grafiken: beobachtete Jahre, dann die amtlichen Horizonte der Parameter (BSV, BFS).
export function zones(from = baseYear()) {
  const [economy, population] = laeufe.model.horizons;
  const past = from < baseYear();
  return [
    past ? { from: firstYear(), label: t("grafik.zone_beobachtet", { jahr: baseYear() }), short: t("grafik.zone_beobachtet_kurz") } : null,
    { from: past ? baseYear() + 1 : baseYear(), label: t("grafik.zone_amtlich", { jahr: economy }), short: t("grafik.zone_amtlich_kurz", { jahr: economy }) },
    { from: economy + 1, label: t("grafik.zone_gemischt", { jahr: population }), short: t("grafik.zone_gemischt_kurz", { jahr: population }) },
    { from: population + 1, label: t("grafik.zone_projekt", { jahr: population + 1 }), short: t("grafik.zone_projekt_kurz", { jahr: population + 1 }), tinted: true },
  ].filter(Boolean);
}

// Die drei amtlichen Szenarien als Linien: Referenz kräftig, tief und hoch als Ränder der Spannweite.
export function scenarioSeries(column) {
  const runs = laeufe.runs;
  return [
    { id: "base", label: t("lauf.base"), values: runs.base.yearly[column], first: baseYear(), cls: "referenz", band: true },
    { id: "high", label: t("lauf.high"), values: runs.high.yearly[column], first: baseYear(), cls: "hoch", thin: true, band: true },
    { id: "low", label: t("lauf.low"), values: runs.low.yearly[column], first: baseYear(), cls: "tief", thin: true, band: true },
  ];
}

// Die amtlichen Ist-Werte einer Grösse bis zum Basisjahr; null, wenn es zu ihr keine gibt
// (etwa zu Beträgen in Preisen von 2025: die amtlichen Zahlen stehen zu laufenden Preisen).
export function observedSeries(column, { cls = "referenz", label = t("lauf.beobachtet") } = {}) {
  const entry = laeufe.observed.quantities[column];
  return entry ? { id: `beobachtet-${column}`, label, short: t("grafik.zone_beobachtet_kurz"), values: entry.values, first: firstYear(), cls, observed: true } : null;
}

// Die Rückrechnung des Modells für eine Grösse; null, wenn die Seite sie zu ihr nicht zeigt.
export function backSeries(column, { cls = "referenz", label = t("lauf.rueckrechnung") } = {}) {
  const back = laeufe.back_calculation;
  return column in back.yearly ? { id: `rueck-${column}`, label, short: t("grafik.kurz_rueckrechnung"), values: back.yearly[column], first: back.years[0], cls, back: true } : null;
}

// Die Seite zeigt vom BSV nur das Referenzszenario: «tief» und «hoch» des BSV sind anders gebaut als
// Tief und Hoch des Modells und dürfen nicht daneben stehen (Entscheid Q-3.1).
const BSV_SCENARIO = "base";

// Name der geltenden Finanzperspektiven des BSV: «BSV Referenzszenario».
export const bsvLabel = () => t("lauf.bsv");

// Die Reihen des BSV zu einer Grösse, wenn der Schalter «bsv» ein ist: das Referenzszenario der
// geltenden Finanzperspektiven und, mit Jahren vor dem Basisjahr im Zeitraum, die früheren Fassungen,
// die das BSV zu laufenden Preisen veröffentlicht hat. reihe: Name der Grösse, wenn die Abbildung
// mehrere Grössen zeigt.
export function bsvLines(column, { cls = "referenz", reihe = null } = {}) {
  if (!flag("bsv")) return [];
  const bsv = laeufe.bsv;
  const named = (text) => (reihe ? t("grafik.reihe_von", { reihe, von: text }) : text);
  const lines = [];
  const current = bsv.scenarios[BSV_SCENARIO][column];
  if (current) lines.push({ id: `bsv-${column}`, label: named(bsvLabel()), short: t("grafik.kurz_bsv"), values: current.values, first: bsv.years[0], cls, bsv: true });
  if (currentRange().von < baseYear()) {
    for (const [vintage, entry] of Object.entries(bsv.earlier)) {
      if (!(column in entry.quantities)) continue;
      lines.push({ id: `bsv-${vintage}-${column}`, label: named(t("lauf.bsv_frueher", { jahr: vintage })), short: t("grafik.kurz_bsv_frueher", { jahr: vintage }), values: entry.quantities[column].values, first: entry.years[0], cls, earlier: true });
    }
  }
  return lines;
}

// Ob das BSV zu einer Grösse Werte ausweist (dann gibt es den Schalter an der Abbildung).
export const hasBsv = (column) => column in laeufe.bsv.scenarios[BSV_SCENARIO];

// Kennzahl der Finanzperspektiven: ihr Wert im ersten und im letzten Jahr, das der Zeitraum und die
// Finanzperspektiven gemeinsam haben; null, wenn der Schalter aus ist oder es kein solches Jahr gibt.
export function bsvFigure(column, label = bsvLabel()) {
  const entry = flag("bsv") ? laeufe.bsv.scenarios[BSV_SCENARIO][column] : null;
  if (!entry) return null;
  const years = laeufe.bsv.years;
  const { von, bis } = currentRange();
  const start = Math.max(von, years[0]);
  const end = Math.min(bis, years[years.length - 1]);
  if (start >= end) return null;
  const point = (year) => ({ year, value: entry.values[year - years[0]], spec: `v|${column}|${BSV_SCENARIO}|${year}` });
  return { label, column, points: [point(start), point(end)] };
}

// Hinweise zu den Reihen des BSV, wenn der Schalter ein ist: was sie zeigen und was fehlt.
// scenario: das Szenario des Modells, das die Abbildung zeigt; priced: sie zeigt Beträge zu Preisen von 2025.
export function bsvNotes(columns, scenario, { priced = false } = {}) {
  if (!flag("bsv")) return [];
  const bsv = laeufe.bsv;
  if (!columns.some(hasBsv)) return [t("grafik.hinweis_bsv_fehlt")];
  const notes = [t("grafik.hinweis_bsv", { bis: bsv.years[bsv.years.length - 1] })];
  if (scenario !== BSV_SCENARIO) notes.push(t("grafik.hinweis_bsv_szenario"));
  if (currentRange().von < baseYear()) {
    const shown = Object.keys(bsv.earlier).filter((vintage) => columns.some((column) => column in bsv.earlier[vintage].quantities));
    // Fassungen mit Datum (2024-05-22) erscheinen als Jahr, jedes Jahr einmal.
    const missing = [...new Set(bsv.not_comparable.map((vintage) => vintage.slice(0, 4)))];
    if (shown.length) notes.push(t("grafik.hinweis_bsv_frueher", { gezeigt: shown.join(", "), fehlen: missing.join(", ") }));
    else if (priced) notes.push(t("grafik.hinweis_bsv_frueher_preise"));
  }
  return notes;
}

// Zusatz zur Zusammenfassung einer Grafik (für Bildschirmleser), wenn sie die Reihen des BSV zeigt.
export function bsvSummary(columns) {
  return flag("bsv") && columns.some(hasBsv) ? ` ${t("grafik.zusammenfassung_bsv")}` : "";
}

// Wert einer Grösse in einem Jahr mit dem Ziel ihres «Woher?»: vor dem Basisjahr der amtliche
// Ist-Wert, sonst der Wert des Laufs. run: ein Lauf, der nicht in den Dateien steht (eigene Rechnung).
// official: auch im Basisjahr den amtlichen Wert nehmen (Zeiträume, die im Basisjahr enden).
export function pointAt(column, year, runId, run = null, official = false) {
  const seen = laeufe.observed.quantities[column];
  if (year < baseYear() || (official && year === baseYear() && seen)) {
    const place = laeufe.observed.years.indexOf(year);
    return seen && place >= 0 ? { year, value: seen.values[place], spec: `b|${column}|beobachtet|${year}`, observed: true } : { year, value: null, spec: null };
  }
  const value = (run ?? laeufe.runs[runId]).yearly[column][year - baseYear()] ?? null;
  return { year, value, spec: `q|${column}|${runId}|${year}`, extra: run ? { run, value } : undefined };
}

// Erster und letzter Wert einer Reihe im Zeitraum. Gibt es zu den Jahren vor dem Basisjahr keinen
// amtlichen Wert, beginnt die Reihe im Basisjahr; endet der Zeitraum dort, ist auch das Ende amtlich.
function ends(entry) {
  const { von, bis } = currentRange();
  const seen = entry.column in laeufe.observed.quantities;
  if (bis <= baseYear() && !seen) return null;
  const start = pointAt(entry.column, von < baseYear() && !seen ? baseYear() : von, entry.runId, entry.run);
  return [start, pointAt(entry.column, bis, entry.runId, entry.run, Boolean(start.observed))];
}

function pointNodes(column, point, mark) {
  const shown = formatQuantity(point.value, laeufe.quantities[column].unit, texts);
  return [`${point.year} `, point.spec && point.value !== null ? numberButton(shown, point.spec, point.extra) : shown, mark ? ` (${t("grafik.zone_beobachtet_kurz")})` : ""];
}

// Kennzahlen unter einer Abbildung: je Reihe der Wert im ersten und im letzten Jahr des Zeitraums.
// entries: [{ label, column, runId, run }] oder [{ label, column, points: [Anfang, Ende] }]; Jahre vor
// dem Basisjahr zeigen den amtlichen Wert. Leere Einträge (null) fallen weg.
export function keyFigures(list) {
  const entries = list.filter(Boolean);
  const { von, bis } = currentRange();
  return [
    el("p", { class: "kennzahlen-titel" }, t("grafik.kennzahlen", { von, bis })),
    el(
      "ul",
      {},
      entries.map((entry) => {
        const points = entry.points ?? ends(entry);
        if (!points) return el("li", {}, el("span", { class: "kennzahlen-name" }, `${entry.label}: `), t("zahl.kein_wert"));
        const [start, end] = points;
        // Sind beide Werte amtlich, heisst die Zeile so; sonst ist nur der amtliche Wert bezeichnet.
        const both = Boolean(start.observed && end.observed);
        const label = both ? (entry.observedLabel ?? t("lauf.beobachtet")) : entry.label;
        return el(
          "li",
          {},
          el("span", { class: "kennzahlen-name" }, `${label}: `),
          pointNodes(entry.column, start, start.observed && !both),
          " → ",
          pointNodes(entry.column, end, end.observed && !both),
        );
      }),
    ),
  ];
}

// «Woher?» einer Abbildung: die Grösse im letzten Jahr des Zeitraums.
export function openWoherAt(column, runId, run = null) {
  const { bis } = currentRange();
  const point = pointAt(column, bis, runId, run, bis <= baseYear());
  if (point.spec) openWoher(point.spec, point.extra);
  else openWoher(`q|${column}|${runId}|${baseYear()}`, run ? { run, value: run.yearly[column][0] } : undefined);
}

export function fixedNotes(to) {
  if (to <= baseYear()) return "";
  const notes = [laeufe.model.note_credits, t("grafik.hinweis_ohne_reformen")];
  if (to > laeufe.model.last_year_of_bsv_comparison) notes.push(laeufe.model.note_after_bsv_short);
  return notes.join(" ");
}

// Hinweis zu den Jahren vor dem Basisjahr: was die Linie dort zeigt oder warum sie fehlt.
// columns: die Grössen der Abbildung; priced: die Abbildung zeigt Beträge zu Preisen von 2025.
export function pastNotes(columns, { priced = false, back = false } = {}) {
  if (currentRange().von >= baseYear()) return [];
  const seen = columns.some((column) => column in laeufe.observed.quantities);
  const notes = [t(seen ? "grafik.hinweis_beobachtet" : priced ? "grafik.hinweis_beobachtet_preise" : "grafik.hinweis_ohne_beobachtet", { jahr: baseYear() })];
  if (back) {
    // Der Hinweis führt zum «Woher?» der Rückrechnung: ihr Wert im letzten beobachteten Jahr des Zeitraums.
    const column = columns.find((one) => one in laeufe.back_calculation.yearly);
    const year = Math.min(currentRange().bis, baseYear());
    notes.push([
      t("grafik.hinweis_rueckrechnung", { jahr: laeufe.back_calculation.years[0] }),
      " ",
      el("button", { type: "button", class: "link-knopf", onclick: () => openWoher(`r|${column}|rueckrechnung|${year}`) }, t("grafik.woher_rueckrechnung")),
    ]);
  }
  return notes;
}

// Zusatz zur Zusammenfassung einer Grafik (für Bildschirmleser), wenn sie beobachtete Jahre zeigt.
export function pastSummary(columns) {
  const seen = currentRange().von < baseYear() && columns.some((column) => column in laeufe.observed.quantities);
  return seen ? ` ${t("grafik.zusammenfassung_beobachtet", { jahr: baseYear() })}` : "";
}

export function sourceLine() {
  return t("grafik.quelle", { version: stand.version, stand: stand.commit_short, quellen_bis: stand.sources_until });
}

// Schnellwahl mit Inhalt: Zeiträume, die das Modell selbst liefert (Jahre aus dem Lauf «run»).
export function contentChoices(run, runName) {
  const model = laeufe.model;
  const choices = [
    { id: "rueckblick", label: t("zeitraum.rueckblick", { von: firstYear() }), name: t("zeitraum.rueckblick_name", { von: firstYear(), bis: baseYear() }), von: firstYear(), bis: baseYear() },
    {
      id: "amtlich",
      label: t("zeitraum.amtlich", { bis: model.last_year_of_bsv_comparison }),
      name: t("zeitraum.amtlich_name", { von: baseYear(), bis: model.last_year_of_bsv_comparison }),
      von: baseYear(),
      bis: model.last_year_of_bsv_comparison,
    },
  ];
  const until = run.periods.until_fund_negative;
  if (until) {
    choices.push({ id: "fonds-leer", label: t("zeitraum.fonds_leer", { bis: until.to }), name: t("zeitraum.fonds_leer_name", { von: until.from, bis: until.to, lauf: runName }), von: until.from, bis: until.to });
  }
  const ageing = run.periods.fastest_ageing;
  choices.push({ id: "alterung", label: t("zeitraum.alterung", { von: ageing.from, bis: ageing.to }), name: t("zeitraum.alterung_name", { von: ageing.from, bis: ageing.to, lauf: runName }), von: ageing.from, bis: ageing.to });
  return choices;
}

// Kästchen einer Vergleichsreihe: «bsv» (Finanzperspektiven des BSV) oder «rueck» (Rückrechnung des
// Modells). Der Schalter gilt für alle Abbildungen der Seite und steht in der Adresse.
// show(visible): das Kästchen zeigen oder verbergen und an den Schalter angleichen.
export function overlayToggle(name, label) {
  const box = el("input", { type: "checkbox", checked: flag(name) });
  box.addEventListener("change", () => setFlag(name, box.checked));
  const node = el("label", { class: "haken" }, box, el("span", {}, label));
  return {
    node,
    show(visible) {
      node.hidden = !visible;
      box.checked = flag(name);
    },
  };
}

export function priceToggle(state, refresh) {
  return toggle(
    t("grafik.preise"),
    [
      { value: "2025", label: t("grafik.preise_2025") },
      { value: "laufend", label: t("grafik.preise_laufend") },
    ],
    state.prices,
    (value) => {
      state.prices = value;
      refresh();
    },
  );
}

export function scenarioToggle(state, refresh) {
  return toggle(
    t("grafik.szenario"),
    laeufe.model.official.map((id) => ({ value: id, label: t(`lauf.${id}`) })),
    state.scenario,
    (value) => {
      state.scenario = value;
      refresh();
    },
  );
}

const priced = (column, state) => (state.prices === "2025" ? `${column}_2025_prices` : column);
const priceText = (state) => t(state.prices === "2025" ? "achse.chf_million_2025_prices" : "achse.chf_million");

// Eine Grösse in den drei Szenarien mit Spannweite, davor die amtlichen Ist-Werte.
function scenarioFigure(host, { id, number, column, marks, withPrices }) {
  const state = { prices: "2025" };
  const columnNow = () => (withPrices ? priced(column, state) : column);
  const words = () => ({ ...currentRange(), preise: withPrices ? priceText(state) : "" });
  const past = () => currentRange().von < baseYear();
  let frame = null;
  // Vor jedem Zeichnen: Schnellwahl und Kästchen der Vergleichsreihen an Zeitraum und Grösse anpassen.
  const sync = () => {
    bsv.show(hasBsv(columnNow()));
    back.show(past() && backSeries(columnNow()) !== null);
    range.update();
  };
  const refresh = () => {
    sync();
    frame.refresh();
  };
  const bsv = overlayToggle("bsv", t("grafik.bsv_zeigen"));
  const back = overlayToggle("rueck", t("grafik.rueckrechnung_zeigen"));
  const range = rangeControl(() => contentChoices(laeufe.runs.base, t("lauf.base")));
  const showsBack = () => past() && flag("rueck") && backSeries(columnNow()) !== null;
  sync();
  frame = figure(host, {
    id,
    number,
    title: () => t(`abb.${id}.titel`),
    subtitle: () => t(`abb.${id}.untertitel`, words()),
    controls: [withPrices ? priceToggle(state, refresh) : null, bsv.node, back.node],
    range: range.node,
    build: () => {
      const { von, bis } = currentRange();
      return {
        from: von,
        to: bis,
        unit: laeufe.quantities[columnNow()].unit,
        series: [past() ? observedSeries(columnNow()) : null, ...scenarioSeries(columnNow()), ...bsvLines(columnNow()), showsBack() ? backSeries(columnNow()) : null].filter(Boolean),
        marks: marks ?? [],
        zones: zones(von),
        summary: t(`abb.${id}.zusammenfassung`, words()) + pastSummary([columnNow()]) + bsvSummary([columnNow()]),
      };
    },
    keyFigures: () => keyFigures([{ label: t("lauf.base"), column: columnNow(), runId: "base" }, bsvFigure(columnNow())]),
    notes: () =>
      [
        ...pastNotes([columnNow()], { priced: withPrices && state.prices === "2025", back: showsBack() }),
        ...bsvNotes([columnNow()], "base", { priced: withPrices && state.prices === "2025" }),
        currentRange().bis > baseYear() ? t("grafik.hinweis_spanne") : "",
        fixedNotes(currentRange().bis),
        sourceLine(),
      ].filter(Boolean),
    woher: () => openWoherAt(columnNow(), "base"),
  });
  onRange(refresh);
  return frame;
}

// Einnahmen und Ausgaben eines Szenarios, davor die amtlichen Ist-Werte.
function flowFigure(host, number) {
  const state = { prices: "2025", scenario: "base" };
  const words = () => ({ ...currentRange(), preise: priceText(state), szenario: t(`lauf.${state.scenario}`) });
  const past = () => currentRange().von < baseYear();
  const lines = () => [
    { column: priced("expenditure", state), label: t("kurz.expenditure"), cls: "ausgaben" },
    { column: priced("revenue_excl_capital_income", state), label: t("kurz.revenue_excl_capital_income"), cls: "einnahmen" },
  ];
  let frame = null;
  const hasBack = () => lines().some((line) => backSeries(line.column) !== null);
  const sync = () => {
    bsv.show(lines().some((line) => hasBsv(line.column)));
    back.show(past() && hasBack());
    range.update();
  };
  const refresh = () => {
    sync();
    frame.refresh();
  };
  const bsv = overlayToggle("bsv", t("grafik.bsv_zeigen"));
  const back = overlayToggle("rueck", t("grafik.rueckrechnung_zeigen"));
  const range = rangeControl(() => contentChoices(laeufe.runs[state.scenario], t(`lauf.${state.scenario}`)));
  const showsBack = () => past() && flag("rueck") && hasBack();
  sync();
  const series = () => {
    const yearly = laeufe.runs[state.scenario].yearly;
    return lines().flatMap((line) => [
      past() ? observedSeries(line.column, { cls: line.cls, label: t("grafik.reihe_beobachtet", { reihe: line.label }) }) : null,
      { id: line.column, label: line.label, values: yearly[line.column], first: baseYear(), cls: line.cls },
      ...bsvLines(line.column, { cls: line.cls, reihe: line.label }),
      showsBack() ? backSeries(line.column, { cls: line.cls, label: t("grafik.reihe_rueckrechnung", { reihe: line.label }) }) : null,
    ]);
  };
  frame = figure(host, {
    id: "fluesse",
    number,
    title: () => t("abb.fluesse.titel"),
    subtitle: () => t("abb.fluesse.untertitel", words()),
    controls: [scenarioToggle(state, refresh), priceToggle(state, refresh), bsv.node, back.node],
    range: range.node,
    build: () => {
      const { von, bis } = currentRange();
      return {
        from: von,
        to: bis,
        unit: laeufe.quantities[priced("expenditure", state)].unit,
        series: series().filter(Boolean),
        zones: zones(von),
        summary: t("abb.fluesse.zusammenfassung", words()) + pastSummary(lines().map((line) => line.column)) + bsvSummary(lines().map((line) => line.column)),
      };
    },
    keyFigures: () =>
      keyFigures(
        lines().flatMap((line) => [
          { label: line.label, observedLabel: t("grafik.reihe_beobachtet", { reihe: line.label }), column: line.column, runId: state.scenario },
          bsvFigure(line.column, t("grafik.reihe_von", { reihe: line.label, von: bsvLabel() })),
        ]),
      ),
    notes: () =>
      [
        ...pastNotes(lines().map((line) => line.column), { priced: state.prices === "2025", back: showsBack() }),
        ...bsvNotes(lines().map((line) => line.column), state.scenario, { priced: state.prices === "2025" }),
        fixedNotes(currentRange().bis),
        sourceLine(),
      ].filter(Boolean),
    woher: () => openWoherAt(priced("expenditure", state), state.scenario),
  });
  onRange(refresh);
  return frame;
}

const BUILDERS = {
  fonds: (host, number) =>
    scenarioFigure(host, {
      id: "fonds",
      number,
      column: "fund_ratio",
      marks: [{ value: 100, label: t("grafik.marke_jahresausgabe") }],
    }),
  umlage: (host, number) => scenarioFigure(host, { id: "umlage", number, column: "pay_as_you_go_share" }),
  fluesse: flowFigure,
  franken: (host, number) => scenarioFigure(host, { id: "franken", number, column: "fund", withPrices: true }),
};

// Füllt jedes <div data-abbildung="…"> der Seite, nummeriert in der Reihenfolge im Text.
// Nennt die Adresse eine Abbildung («#von=2015&bis=2025&rueck=1&bild=fluesse»), zeigt die Seite diese:
// Ein Hash mit «=» ist kein Sprungziel, darum springt die Seite selbst dorthin.
export function buildFigures() {
  initRange();
  document.querySelectorAll("[data-abbildung]").forEach((host, position) => {
    BUILDERS[host.dataset.abbildung](host, position + 1);
  });
  showNamedFigure();
  addEventListener("hashchange", showNamedFigure);
}

function showNamedFigure() {
  const named = new URLSearchParams(location.hash.slice(1)).get("bild");
  if (named) document.querySelector(`[data-abbildung="${CSS.escape(named)}"]`)?.scrollIntoView();
}
