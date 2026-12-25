// Was das Team braucht, um eine Grafik oder einen Vortrag freizugeben: die Zahlen neu gerechnet, das Bild dazu, jeden Satz der Person als Text und den
// Unterschied zur Fassung davor. Den Ablauf steuert vorschlaege/freigabe.js.

import { formatNumber } from "../../format.js";
import { clear, el } from "../bausteine.js";
import { siteAddress } from "./mitnehmen.js";
import { computeValues, MissingSeries } from "./stand.js";
import { showContent } from "./veroeffentlicht.js";
import { wordsFor } from "./werkbank.js";

const MARK = /\{[^{}]+\}/; // {r1@2040}, eine Zahl aus einer Reihe (saetze.js)
const isOwn = (chart) => chart !== null && typeof chart === "object";

/**
 * Alle Werte, die zu sehen sind, frisch aus den Fakten und dem Modell.
 * @returns {Promise<object | null>} Form ChartValues. null: Zu einer Reihe oder einem Jahr gibt es keine Zahl, so lässt sich nichts freigeben
 */
export async function valuesFor(content) {
  try {
    return await computeValues(content);
  } catch (error) {
    if (error instanceof MissingSeries) return null;
    throw error;
  }
}

// ---- Die Sätze der Person --------------------------------------------------------------------------------------------------------------------------------

const chartTexts = (chart) => [
  chart.title,
  chart.statement,
  ...chart.marks.map(({ text }) => text),
  ...chart.series.map(({ label }) => label),
  chart.opinion,
];
const chartsOf = (slide) => [slide.chart, ...(slide.charts ?? [])].filter((chart) => chart !== undefined);
const slideTexts = (slide) => [
  slide.title,
  slide.text,
  ...(slide.points ?? []),
  ...chartsOf(slide).filter(isOwn).flatMap(chartTexts),
  slide.number?.series.label,
];
const given = (texts) => texts.filter((text) => text?.trim());

/** Jeder Satz mit seinem Ort: [{ place, texts }]. place ist die Nummer der Folie, null bei einer Grafik. */
export function sentencesIn(kind, content) {
  if (kind === "chart") return [{ place: null, texts: given(chartTexts(content)) }];
  return content.slides.map((slide, index) => ({ place: index + 1, texts: given(slideTexts(slide)) })).filter(({ texts }) => texts.length);
}

/** Dieselben Sätze in Stücken, ohne die Marken für Zahlen aus einer Reihe. Daran erkennt das Team, was jemand getippt hat. */
export const typedParts = (kind, content) => sentencesIn(kind, content).flatMap(({ texts }) => texts.flatMap((text) => text.split(MARK)));

function sentence(t, text) {
  const pieces = text.split(MARK);
  return pieces.flatMap((piece, index) => (index ? [el("span", { class: "r-number" }, t("pruefen.zahl")), piece] : [piece]));
}

/** Auf Folien stehen die Sätze im Bild. Hier lassen sie sich vorlesen, durchsuchen und auf getippte Zahlen prüfen. */
export function sentenceList(t, kind, content) {
  const found = sentencesIn(kind, content);
  if (!found.some(({ texts }) => texts.length)) return el("p", { class: "p-hint" }, t("pruefen.ohne_text"));
  return el(
    "dl",
    { class: "v-diff gw-sentences" },
    found.flatMap(({ place, texts }) => [
      el("dt", {}, place ? t("pruefen.folie", { nummer: place }) : t("pruefen.texte")),
      el(
        "dd",
        {},
        texts.map((text) => el("p", { class: "r-words" }, sentence(t, text))),
      ),
    ]),
  );
}

// ---- Der Unterschied zur Fassung davor ---------------------------------------------------------------------------------------------------------------------

/** Was eine Grafik ausser ihren Sätzen ausmacht. Eine andere Reihe unter derselben Kennung fällt so auch auf. */
const drawnOf = (chart) =>
  isOwn(chart)
    ? {
        form: chart.form,
        x: chart.x,
        index_year: chart.index_year ?? null,
        series: chart.series.map(({ ref, setting }) => [ref, setting ?? null]),
        marks: chart.marks.map(({ x }) => x),
      }
    : chart;
const same = (one, other) => JSON.stringify(one ?? null) === JSON.stringify(other ?? null);

/**
 * @param {"chart" | "deck"} kind
 * @param {{ title: string, summary: string, content: object }} before
 * @param {{ title: string, summary: string, content: object }} after
 * @returns {{ place: string, nummer?: number, before?: string, after?: string, is: "text" | "other" | "new" | "gone" }[]} place: Name eines Satzes unter «pruefen»
 */
export function changesBetween(kind, before, after) {
  const found = [];
  const text = (place, old, now, more = {}) => {
    if ((old ?? "") !== (now ?? "")) found.push({ place, is: "text", before: old ?? "", after: now ?? "", ...more });
  };
  const other = (place, old, now, more = {}) => {
    if (!same(old, now)) found.push({ place, is: "other", ...more });
  };
  text("titel", before.title, after.title);
  text("zusammenfassung", before.summary, after.summary);
  const [old, now] = [before.content, after.content];
  if (kind === "chart") {
    text("texte", given(chartTexts(old)).join("\n"), given(chartTexts(now)).join("\n"));
    other("bild", drawnOf(old), drawnOf(now));
    return found;
  }
  const known = new Map(old.slides.map((slide) => [slide.id, slide]));
  for (const [index, slide] of now.slides.entries()) {
    const [last, more] = [known.get(slide.id), { nummer: index + 1 }];
    known.delete(slide.id);
    if (!last) {
      found.push({ place: "folie", is: "new", ...more });
      continue;
    }
    text("folie", given(slideTexts(last)).join("\n"), given(slideTexts(slide)).join("\n"), more);
    const drawn = (one) => [
      one.layout,
      chartsOf(one).map(drawnOf),
      one.number ? [one.number.series.ref, one.number.series.setting ?? null, one.number.x] : null,
    ];
    other("folie_bild", drawn(last), drawn(slide), more);
  }
  for (const slide of known.values()) found.push({ place: "folie", is: "gone", nummer: old.slides.indexOf(slide) + 1 });
  const order = (slides, among) => slides.map(({ id }) => id).filter((id) => among.some((one) => one.id === id));
  other("reihenfolge", order(old.slides, now.slides), order(now.slides, old.slides));
  return found;
}

/** @param {(before: string, after: string) => Node} wording zeigt zwei Texte Wort für Wort verglichen (vorschlaege/freigabe.js) */
export function changeList(t, kind, before, after, wording) {
  const list = changesBetween(kind, before, after);
  if (!list.length) return el("p", { class: "p-hint" }, t("pruefen.gleich"));
  const says = { other: t("pruefen.anders"), new: t("pruefen.neu"), gone: t("pruefen.weg") };
  return el(
    "dl",
    { class: "v-diff" },
    list.flatMap((one) => [
      el("dt", {}, t(`pruefen.${one.place}`, { nummer: one.nummer })),
      el("dd", {}, one.is === "text" ? wording(one.before, one.after) : says[one.is]),
    ]),
  );
}

// ---- Der Vergleich der Zahlen ----------------------------------------------------------------------------------------------------------------------------

const TOLERANCE = 1e-9; // dieselbe Schwelle hat der Server (server/src/ergebnisse/eichung.js)
const isNear = (one, other) =>
  one === other || (typeof one === "number" && typeof other === "number" && Math.abs(one - other) <= TOLERANCE * Math.max(1, Math.abs(other)));

/**
 * Welche gezeigten Zahlen in zwei Ergebnissen verschieden sind.
 * @param {object} before Form ChartValues
 * @param {object} after Form ChartValues
 * @returns {{ key: string, series: object, years: { x: number, before: number | null, after: number | null }[] }[]} Eine Reihe mit anderem Namen oder anderer
 *   Einheit misst etwas anderes. Sie steht mit leeren «years» da, denn ein Vergleich Zahl für Zahl sagte dort nichts.
 */
export function numberChanges(before, after) {
  const keys = new Set([...Object.keys(after.series), ...Object.keys(before.series)]);
  return [...keys].flatMap((key) => {
    const [old, now] = [before.series[key], after.series[key]];
    if (!old || !now || old.label !== now.label || old.unit !== now.unit) return [{ key, series: now ?? old, years: [] }];
    const valueIn = ({ x, y }, year) => (x.includes(year) ? y[x.indexOf(year)] : null);
    const years = [...new Set([...old.x, ...now.x])]
      .map((x) => ({ x, before: valueIn(old, x), after: valueIn(now, x) }))
      .filter((one) => !isNear(one.before, one.after));
    return years.length ? [{ key, series: now, years }] : [];
  });
}

/** Zwei Zahlen so genau, dass man den Unterschied sieht. Sonst stünde «24,1 statt 24,1» da. */
function pairInWords(t, { before, after }, decimals = 0) {
  const both = (places) => [after, before].map((value) => (value === null ? t("pruefen.keine_zahl") : formatNumber(value, places)));
  let places = decimals;
  while (places < 9 && both(places)[0] === both(places)[1]) places += 1;
  const [neu, alt] = both(places);
  return t("pruefen.statt", { neu, alt });
}
const gapOf = ({ before, after }) => (before === null || after === null ? Number.POSITIVE_INFINITY : Math.abs(after - before));

/** Eine Zeile je Reihe: wie viele Jahre anders sind, und wo der Unterschied am grössten ist. */
export function numberTable(t, { kind, content }, before, after) {
  const changes = numberChanges(before, after);
  if (!changes.length) return el("p", { class: "p-hint" }, t("pruefen.zahlen_gleich"));
  const nameOf = ({ key, series }) => {
    const index = kind === "deck" ? content.slides.findIndex(({ id }) => id === key.split(".")[0]) : -1;
    return index < 0 ? series.label : `${t("pruefen.folie", { nummer: index + 1 })}, ${series.label}`;
  };
  const cells = ({ series, years }) => {
    if (!years.length) return [el("td", { colspan: 2 }, t("pruefen.andere_reihe"))];
    const most = years.reduce((one, other) => (gapOf(other) > gapOf(one) ? other : one));
    return [el("td", {}, years.length), el("td", {}, `${Math.floor(most.x)}: ${pairInWords(t, most, series.decimals)}`)];
  };
  return el(
    "div",
    { class: "v-numbers", role: "region", tabindex: 0, "aria-label": t("pruefen.zahlen_anders") },
    el(
      "table",
      {},
      el("caption", {}, t("pruefen.zahlen_anders")),
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          el("th", { scope: "col" }, t("pruefen.reihe")),
          el("th", { scope: "col" }, t("pruefen.jahre")),
          el("th", { scope: "col" }, t("pruefen.groesster")),
        ),
      ),
      el(
        "tbody",
        {},
        changes.map((one) => el("tr", {}, el("th", { scope: "row" }, nameOf(one)), cells(one))),
      ),
    ),
  );
}

// ---- Das Bild -------------------------------------------------------------------------------------------------------------------------------------------------

/** Die Sätze dieses Teils, passend zur Art. */
export const checkWords = wordsFor;

/** So sieht es aus, wenn es erscheint, mit genau den Zahlen, die danach abgelegt werden. */
export async function showResult(host, item, result, t) {
  const { details, ref } = item;
  const page = details.kind === "chart" ? "grafik" : "folien";
  clear(host);
  await showContent(host, { ...details, code: ref.split("/")[0], result }, { t, address: siteAddress(`/${page}/${ref.split("/")[0]}`) });
}
