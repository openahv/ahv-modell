// Die Werte zu einer eigenen Grafik oder zu Folien. Im Inhalt stehen nur Verweise, hier werden daraus Zahlen: aus den Faktengrafiken der Seite und aus dem
// Modell. Gerechnet wird nichts ausser dem Index, und den sagt das Bild.

import { loadData } from "../daten.js";
import { currentModel } from "../modell.js";
import { textsOf } from "../texte.js";
import { blockedBy, isRun, offersOf } from "./regeln.js";
import { fillNumbers, lookupIn, onlyPlainMarks } from "./saetze.js";

/**
 * So lässt sich nichts zeichnen. reason: «gone», diese Reihe gibt es nicht (mehr). «year», zu diesem Jahr gibt es keine Zahl. «base», im Jahr des Index
 * ist die Reihe null oder kleiner. «blocked», diese Grafik darf es so nicht geben (blockedBy in regeln.js)
 */
export class MissingSeries extends Error {
  constructor(ref, reason = "gone") {
    super(`Zu ${ref} gibt es keine Zahlen (${reason})`);
    Object.assign(this, { ref, reason });
  }
}

const loadOffer = () => loadData("fakten/reihen");
/** Alle Reihen, die jemand wählen kann. @returns {Promise<Map<string, import("./regeln.js").Offer>>} */
export async function loadOffers() {
  const [offer, { model }] = await Promise.all([loadOffer(), loadData("laeufe")]);
  return offersOf(offer, { from: model.base_year, to: model.last_year });
}
const hasValues = ({ values }) => Object.keys(values).length > 0;

// ---- Läufe des Modells --------------------------------------------------------------------------------------------------------------------------------

let kernelOf = async () => (await import("../arbeitsplatz/rechenwerk.js")).startKernel();
/** Nur für Tests: ein anderer Rechner. */
export const useKernel = (start) => {
  kernelOf = start;
  runs.clear();
};

const runs = new Map(); // Einstellung -> Versprechen der Werte je Jahr
async function calculate({ scenario, values }) {
  if (!hasValues({ values })) return (await loadData("laeufe")).runs[scenario].yearly;
  const kernel = await kernelOf();
  for (;;) {
    const answer = await kernel.nebenbei(scenario, values);
    if (answer.superseded) continue;
    if (!answer.ok) throw new MissingSeries("lauf");
    return answer.result.yearly;
  }
}
/** Ein Lauf je Einstellung, auch wenn ihn mehrere Reihen und Folien brauchen. Ohne eigene Einstellung liegt er fertig auf der Seite. */
export function runOf(setting) {
  const key = JSON.stringify([setting.scenario, Object.entries(setting.values).sort()]);
  if (!runs.has(key)) {
    const run = calculate(setting);
    run.catch(() => runs.delete(key)); // der nächste Aufruf versucht es nochmals
    runs.set(key, run);
  }
  return runs.get(key);
}

// ---- Reihen ---------------------------------------------------------------------------------------------------------------------------------------------

async function runSeries({ ref, label, setting }, { model }) {
  const size = model.find(({ id }) => `lauf:${id}` === ref);
  if (!size) throw new MissingSeries(ref);
  const [yearly, { model: about }, stand, t] = await Promise.all([runOf(setting), loadData("laeufe"), loadData("stand"), textsOf("grafiken")]);
  const values = yearly[size.column];
  // Der eigene Name kommt dazu und ersetzt nie, was die Linie misst. Sonst hiesse sie «Reform X», und niemand wüsste, ob das Ausgaben sind.
  const name = label || t(hasValues(setting) ? "eigen.reihe_eigene" : `bfs.${setting.scenario}`);
  return {
    x: about.years,
    y: values.map((value) => (value === null ? null : value * size.times)),
    label: `${size.alone}, ${name}`,
    short: `${size.alone_short}, ${name}`,
    unit: size.unit,
    decimals: size.decimals,
    kind: "computed",
    measured_to: about.base_year,
    // Dieselbe Quelle wie bei den Rechnungen unter den Fakten. Welche Einstellung es war, steht daneben (rand.js).
    sources: [`OpenAHV, offenes Rechenmodell der AHV, Version ${stand.version}, Stand ${stand.commit_short}.`],
  };
}

/** Eine Faktengrafik. Gibt es sie nicht mehr, ist das keine fehlende Leitung. */
export async function factNamed(name) {
  try {
    return await loadData(`fakten/${name}`);
  } catch (error) {
    throw error?.status === 404 ? new MissingSeries(`fakt:${name}`) : error;
  }
}

async function factSeries({ ref }) {
  const [name, id] = ref.slice("fakt:".length).split("/");
  const fact = await factNamed(name);
  const found = Object.values(fact.values.series).find((one) => one.id === id && one.alone);
  if (!found) throw new MissingSeries(ref);
  const { id: _id, alone: own, alone_short: short, axis: _axis, ...series } = found;
  return { ...series, label: own, short: short || own };
}

/**
 * Eine Stufe gilt, bis die nächste kommt. Neben einer gewöhnlichen Reihe bekommt darum jedes Jahr seinen Wert, sonst zöge die Linie eine Schräge.
 * Ändert sich etwas mitten im Jahr, zählt der Wert am Ende. So halten es auch die Grafik zu allen Lohnbeiträgen und die Datei für PowerPoint.
 */
function everyYear({ steps, until, ...series }) {
  if (!steps) return series;
  const last = until ?? series.x.at(-1);
  const x = Array.from({ length: Math.floor(last) - Math.ceil(series.x[0]) + 1 }, (_, index) => Math.ceil(series.x[0]) + index);
  const y = x.map((year) => series.y[series.x.findLastIndex((start) => start < year + 1)]);
  return { ...series, x, y, ...(series.x.every(Number.isInteger) ? {} : { year_end: true }) };
}

function asIndex(series, year, ref) {
  const base = series.y[series.x.indexOf(year)];
  if (typeof base !== "number") throw new MissingSeries(`${ref}@${year}`, "year");
  if (base <= 0) throw new MissingSeries(`${ref}@${year}`, "base");
  return { ...series, y: series.y.map((value) => (value === null ? null : (100 * value) / base)), unit: "", decimals: 0, guide: undefined };
}

/** Alle Jahre jeder Reihe in der Form ChartValues. Das legt die Freigabe ab, und daraus zeichnet present(). */
async function valuesOf(content) {
  const [offer, offers, model] = await Promise.all([loadOffer(), loadOffers(), currentModel("chart")]);
  const reason = blockedBy(content, offers);
  if (reason) throw new MissingSeries(reason, "blocked"); // auch bei der Freigabe: So kommt keine Grafik mit zwei Einheiten auf einer Achse heraus
  const loaded = await Promise.all(content.series.map((one) => (isRun(one) ? runSeries(one, offer) : factSeries(one))));
  // Haben alle Reihen Stufen, zeichnet das Bild Stufen. Das wählt niemand, es folgt aus den Daten.
  const isStepped = content.form === "line" && content.index_year === undefined && loaded.every(({ steps }) => steps);
  const list = loaded.map((one, index) => {
    const whole = isStepped ? one : everyYear(one);
    return content.index_year === undefined ? whole : asIndex(whole, content.index_year, content.series[index].ref);
  });
  return { model, series: Object.fromEntries(list.map((one, index) => [`s${index + 1}`, one])), computed_at: new Date().toISOString() };
}

const cut = ({ x, y, ...series }, { from, to }) => {
  const kept = x.flatMap((year, index) => (year >= from && year <= to ? [index] : []));
  return { ...series, x: kept.map((index) => x[index]), y: kept.map((index) => y[index]) };
};

/** Der Wert steht bei jeder Reihe, die Worte der Person nur bei der ersten. */
const marksAt = (x, text, count) =>
  text ? Array.from({ length: count }, (_, index) => ({ x, series: index + 1, ...(index ? {} : { text }) })) : [{ x }];

/**
 * Macht aus Inhalt und Werten, was der Zeichner braucht. Mit den Werten einer veröffentlichten Fassung bleibt das Bild, wie es damals war.
 * @param {object} content Form ChartContent
 * @param {object} values Form ChartValues, alle Jahre
 * @param {string} [place] auf Folien steht die Folie vor dem Namen jeder Reihe: «f48213.»
 * @returns {{ content: object, values: object, whole: object, isIncomplete: boolean }} values: nur der gewählte Ausschnitt. whole: alle Jahre.
 *   isIncomplete: Zu einer Marke im Satz gibt es keine Zahl, darum fehlt der Satz
 */
export function present(content, values, place = "") {
  const own = content.series.map((_, index) => values.series[`${place}s${index + 1}`]);
  const missing = own.findIndex((one) => !one);
  if (missing >= 0) throw new MissingSeries(content.series[missing].ref);
  const isStepped = own.length > 0 && own.every(({ steps }) => steps);
  const byNumber = (list) => Object.fromEntries(list.map((one, index) => [`s${index + 1}`, one]));
  const whole = { ...values, series: byNumber(own) };
  const drawn = {
    ...content,
    form: isStepped ? "step" : content.form,
    series: content.series.map(({ ref }) => ({ ref })),
    marks: content.marks.filter(({ x }) => x >= content.x.from && x <= content.x.to).flatMap(({ x, text }) => marksAt(x, text, own.length)),
  };
  let isIncomplete = false;
  try {
    const names = Object.fromEntries(content.series.map(({ id }, index) => [id, `s${index + 1}`]));
    const lookup = lookupIn(drawn, whole, { names });
    if (!onlyPlainMarks(content.statement ?? "")) throw new Error("Mit einer Marke lässt sich nicht rechnen");
    drawn.statement = fillNumbers(content.statement ?? "", (name, year) => (name in names ? lookup(name, year) : null));
  } catch {
    drawn.statement = "";
    isIncomplete = true;
  }
  return { content: drawn, values: { ...values, series: byNumber(isStepped ? own : own.map((one) => cut(one, content.x))) }, whole, isIncomplete };
}

/**
 * Inhalt und Werte einer eigenen Grafik mit den Zahlen von heute.
 * @throws {MissingSeries} wenn es so kein Bild gibt. ApiError «offline», wenn etwas nicht lädt
 */
export const resolve = async (content) => present(content, await valuesOf(content));

/** Der Wert für eine grosse Zahl auf einer Folie. @returns {Promise<{ value: number, series: object }>} */
export async function resolveNumber({ series: one, x }) {
  const offer = await loadOffer();
  const series = everyYear(await (isRun(one) ? runSeries(one, offer) : factSeries(one)));
  const value = series.y[series.x.indexOf(x)];
  if (typeof value !== "number") throw new MissingSeries(`${one.ref}@${x}`, "year");
  return { value, series };
}

// ---- Was eine Freigabe ablegt ---------------------------------------------------------------------------------------------------------------------------

const isOwn = (chart) => chart !== null && typeof chart === "object";
const placesOf = (slide) =>
  ({
    chart: [["", slide.chart]],
    two_charts: (slide.charts ?? []).map((chart, index) => [`${"ab"[index]}.`, chart]),
  })[slide.layout] ?? [];

async function valuesOfChart(chart) {
  if (chart === null || chart === undefined) return {};
  if (isOwn(chart)) return blockedBy(chart, await loadOffers()) ? {} : (await valuesOf(chart)).series; // eine unfertige fehlt auch auf der Folie
  const fact = await factNamed(chart.slice("fakt:".length));
  return Object.fromEntries(Object.entries(fact.values.series).filter(([key]) => key.startsWith("s")));
}

function checkSentence(chart, series) {
  if (present(chart, { series }).isIncomplete) throw new MissingSeries(chart.statement, "mark");
}

/**
 * Die gezeigten Werte einer Grafik oder von Folien, je Reihe. Die Freigabe legt sie ab, damit eine Fassung bleibt, wie sie war.
 * Bei einer Grafik heissen die Reihen «s1», «s2», …, bei Folien steht die Kennung der Folie davor: «f48213.s1», bei zwei Grafiken «f48213.a.s1».
 * Eine grosse Zahl ist eine Reihe mit einem einzigen Jahr.
 * @param {object} content Form ChartContent oder DeckContent
 * @returns {Promise<object>} Form ChartValues
 * @throws {MissingSeries} auch wenn nur im Satz unter dem Titel eine Zahl fehlt («mark»). Im Bild fehlte sonst der ganze Satz, und niemand merkte es
 */
export async function computeValues(content) {
  if (!content.slides) {
    const found = await valuesOf(content);
    checkSentence(content, found.series);
    return found;
  }
  const series = {};
  for (const slide of content.slides) {
    for (const [place, chart] of placesOf(slide)) {
      const found = await valuesOfChart(chart);
      if (isOwn(chart) && Object.keys(found).length) checkSentence(chart, found);
      for (const [key, one] of Object.entries(found)) series[`${slide.id}.${place}${key}`] = one;
    }
    if (slide.layout === "number" && slide.number) {
      const { value, series: one } = await resolveNumber(slide.number);
      series[`${slide.id}.s1`] = { ...one, x: [slide.number.x], y: [value], breaks: undefined };
    }
  }
  return { model: await currentModel("chart"), series, computed_at: new Date().toISOString() };
}
