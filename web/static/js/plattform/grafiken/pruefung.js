// Was das Team braucht, um eine Grafik oder einen Vortrag freizugeben: die Zahlen neu gerechnet, das Bild dazu, jeden Satz der Person als Text und den
// Unterschied zur Fassung davor. Den Ablauf steuert vorschlaege/freigabe.js.

import { formatNumber } from "../../format.js";
import { clear, el } from "../bausteine.js";
import { siteAddress } from "./mitnehmen.js";
import { piecesOf } from "./saetze.js";
import { computeValues, forgetProposals, loadOffers, MissingSeries } from "./stand.js";
import { unfinished } from "./teilen.js";
import { showContent } from "./veroeffentlicht.js";
import { wordsFor } from "./werkbank.js";

const isOwn = (chart) => chart !== null && typeof chart === "object";

/**
 * Alle Werte, die zu sehen sind, frisch aus den Fakten und dem Modell.
 * @returns {Promise<object | null>} Form ChartValues. null: Zu einer Reihe oder einem Jahr gibt es keine Zahl, so lässt sich nichts freigeben
 */
export async function valuesFor(content) {
  forgetProposals();
  if (content.slides && unfinished(content.slides, await loadOffers()).length) return null; // Auf der Folie stünde eine Lücke
  try {
    return await computeValues(content);
  } catch (error) {
    if (error instanceof MissingSeries) return null;
    throw error;
  }
}

// ---- Die Sätze der Person --------------------------------------------------------------------------------------------------------------------------------

const chartTexts = (chart, bild = null) =>
  [
    { field: "titel", texts: [chart.title] },
    { field: "satz", texts: [chart.statement], chart },
    ...chart.marks.map(({ text }, index) => ({ field: "marke", nummer: index + 1, texts: [text] })),
    ...chart.series.map(({ label }, index) => ({ field: "reihe", nummer: index + 1, texts: [label] })),
    { field: "deutung", texts: [chart.opinion] },
  ].map((one) => ({ ...one, bild }));
const slideTexts = (slide) => [
  { field: "ueberschrift", texts: [slide.title] },
  { field: "text", texts: [slide.text] },
  { field: "punkte", texts: slide.points ?? [] },
  { field: "quelle", texts: [slide.source] },
  ...(isOwn(slide.chart) ? chartTexts(slide.chart) : []),
  ...(slide.charts ?? []).flatMap((chart, index) => (isOwn(chart) ? chartTexts(chart, index + 1) : [])),
  { field: "zahl", texts: [slide.number?.series.label] },
];
const given = (entries) => entries.map((one) => ({ ...one, texts: one.texts.filter((text) => text?.trim()) })).filter(({ texts }) => texts.length);

/**
 * Jeder Satz mit seinem Ort. Auch jene, die nach einem Wechsel der Vorlage nur noch im Inhalt liegen, denn der ist öffentlich.
 * @returns {{ folie: number | null, entries: { field: string, nummer?: number, bild?: number | null, texts: string[], chart?: object }[] }[]}
 *   field: was es ist (Sätze unter «worte»). bild: 1 oder 2 bei zwei Grafiken auf einer Folie. chart: nur dieser Satz hat Marken, sie gehören zu dieser Grafik
 */
export function sentencesIn(kind, content) {
  if (kind === "chart") return [{ folie: null, entries: given(chartTexts(content)) }];
  return content.slides.map((slide, index) => ({ folie: index + 1, entries: given(slideTexts(slide)) })).filter(({ entries }) => entries.length);
}

/** Dieselben Sätze in Stücken, ohne die Marken für Zahlen aus einer Reihe. Daran erkennt das Team, was jemand getippt hat. */
export const typedParts = (kind, content) =>
  sentencesIn(kind, content).flatMap(({ entries }) =>
    entries.flatMap(({ texts, chart }) => (chart ? texts.flatMap((text) => piecesOf(text).filter((_, index) => index % 2 === 0)) : texts)),
  );

/** Was eine Marke meint: «[Reihe 1 im Jahr 2040]». Eine, die es nicht gibt, bleibt, wie sie dasteht. */
function markInWords(t, chart, mark) {
  const [, id, jahr] = /^\{([a-z0-9_-]+)@(\d{4})\}$/.exec(mark) ?? [];
  const reihe = chart.series.findIndex((one) => one.id === id) + 1;
  return reihe ? t("pruefen.zahl", { reihe, jahr }) : mark;
}
const inWords = (t, { texts, chart }) =>
  texts.map((text) =>
    chart
      ? piecesOf(text)
          .map((piece, index) => (index % 2 ? markInWords(t, chart, piece) : piece))
          .join("")
      : text,
  );
const sentence = (t, text, chart) =>
  chart ? piecesOf(text).map((piece, index) => (index % 2 ? el("span", { class: "r-number" }, markInWords(t, chart, piece)) : piece)) : [text];

/** Auf Folien stehen die Sätze im Bild. Hier lassen sie sich vorlesen, durchsuchen und auf getippte Zahlen prüfen. */
export function sentenceList(t, kind, content) {
  const found = sentencesIn(kind, content);
  if (!found.some(({ entries }) => entries.length)) return el("p", { class: "p-hint" }, t("pruefen.ohne_text"));
  return el(
    "dl",
    { class: "v-diff gw-sentences" },
    found.flatMap(({ folie, entries }) => [
      el("dt", {}, folie ? t("pruefen.folie", { nummer: folie }) : t("pruefen.texte")),
      el(
        "dd",
        {},
        entries.flatMap(({ texts, chart }) => texts.map((text) => el("p", { class: "r-words" }, sentence(t, text, chart)))),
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

/** Alle Sätze zweier Stände, Ort für Ort verglichen. So fällt auch auf, wenn ein Name von einer Reihe zur andern wandert. */
function textChanges(t, before, after, more = {}) {
  const nameOf = ({ bild, field, nummer = "" }) => [bild ?? "", field, nummer].join(" ");
  const flat = (entries) => new Map(entries.map((one) => [nameOf(one), { ...one, texts: one.texts.filter((text) => text?.trim()) }]));
  const [old, now] = [flat(before), flat(after)];
  const said = (one) => (one ? inWords(t, one).join("\n") : "");
  return [...new Set([...now.keys(), ...old.keys()])]
    .map((name) => ({ ...(now.get(name) ?? old.get(name)), before: said(old.get(name)), after: said(now.get(name)) }))
    .filter((one) => one.before !== one.after)
    .map(({ field, nummer, bild, before: gone, after: fresh }) => ({
      place: "worte",
      is: "text",
      field,
      nummer,
      bild,
      before: gone,
      after: fresh,
      ...more,
    }));
}

/**
 * @param {(key: string, values?: object) => string} t aus checkWords()
 * @param {"chart" | "deck"} kind
 * @param {{ title: string, summary: string, content: object }} before
 * @param {{ title: string, summary: string, content: object }} after
 * @returns {{ place: string, is: "text" | "other" | "new" | "gone", folie?: number, field?: string, nummer?: number, bild?: number | null,
 *   before?: string, after?: string }[]} place: Name eines Satzes unter «pruefen», bei «worte» sagt field, welcher Satz der Person es ist
 */
export function changesBetween(t, kind, before, after) {
  const found = [];
  const other = (place, old, now, more = {}) => {
    if (!same(old, now)) found.push({ place, is: "other", ...more });
  };
  for (const [place, name] of [
    ["titel", "title"],
    ["zusammenfassung", "summary"],
  ]) {
    const [old, now] = [before[name] ?? "", after[name] ?? ""];
    if (old !== now) found.push({ place, is: "text", before: old, after: now });
  }
  const [old, now] = [before.content, after.content];
  if (kind === "chart") {
    found.push(...textChanges(t, chartTexts(old), chartTexts(now)));
    other("bild", drawnOf(old), drawnOf(now));
    return found;
  }
  const known = new Map(old.slides.map((slide) => [slide.id, slide]));
  for (const [index, slide] of now.slides.entries()) {
    const [last, more] = [known.get(slide.id), { folie: index + 1 }];
    known.delete(slide.id);
    if (!last) {
      found.push({ place: "folie", is: "new", ...more });
      continue;
    }
    found.push(...textChanges(t, slideTexts(last), slideTexts(slide), more));
    const drawn = (one) => [
      one.layout,
      isOwn(one.chart) ? drawnOf(one.chart) : (one.chart ?? null),
      (one.charts ?? []).map(drawnOf),
      one.number ? [one.number.series.ref, one.number.series.setting ?? null, one.number.x] : null,
    ];
    other("folie_bild", drawn(last), drawn(slide), more);
  }
  for (const slide of known.values()) found.push({ place: "folie", is: "gone", folie: old.slides.indexOf(slide) + 1 });
  const order = (slides, among) => slides.map(({ id }) => id).filter((id) => among.some((one) => one.id === id));
  other("reihenfolge", order(old.slides, now.slides), order(now.slides, old.slides));
  return found;
}

function placeInWords(t, { place, field, nummer, bild, folie }) {
  if (place !== "worte") return t(`pruefen.${place}`, { nummer: folie });
  const parts = [
    folie ? t("pruefen.folie", { nummer: folie }) : "",
    bild ? t("pruefen.bild_nummer", { nummer: bild }) : "",
    t(`worte_in.${field}`, { nummer }),
  ];
  return parts.filter(Boolean).join(", ");
}

/** @param {(before: string, after: string) => Node} wording zeigt zwei Texte Wort für Wort verglichen (vorschlaege/freigabe.js) */
export function changeList(t, kind, before, after, wording) {
  const list = changesBetween(t, kind, before, after);
  if (!list.length) return el("p", { class: "p-hint" }, t("pruefen.gleich"));
  const says = { other: t("pruefen.anders"), new: t("pruefen.neu"), gone: t("pruefen.weg") };
  return el(
    "dl",
    { class: "v-diff" },
    list.flatMap((one) => [el("dt", {}, placeInWords(t, one)), el("dd", {}, one.is === "text" ? wording(one.before, one.after) : says[one.is])]),
  );
}

// ---- Der Vergleich der Zahlen ----------------------------------------------------------------------------------------------------------------------------

// Die Reihenfolge der Felder ändert nichts am Inhalt, dieselbe Regel hat der Server (sorted in server/src/oeffentlich/grundlage.js).
const sorted = (value) => {
  if (Array.isArray(value)) return value.map(sorted);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, sorted(value[key])]),
  );
};
/** Ist das derselbe Inhalt? Dann gehört dasselbe Ergebnis dazu, auch bei einer anderen Fassung. */
export const isSameContent = (one, other) => same(sorted(one), sorted(other));

const TOLERANCE = 1e-9; // dieselbe Schwelle hat der Server (server/src/ergebnisse/eichung.js)
const isNear = (one, other) =>
  one === other || (typeof one === "number" && typeof other === "number" && Math.abs(one - other) <= TOLERANCE * Math.max(1, Math.abs(other)));

/** Was hinter jedem Namen in ChartValues steckt: «f2.a.s1» -> Quelle, Einstellung und Jahr des Index. Der Name, den die Person gibt, gehört nicht dazu. */
function originsOf(kind, content) {
  const found = new Map();
  const add = (place, chart) => {
    if (typeof chart === "string")
      found.set(place, chart); // eine Faktengrafik, alle ihre Reihen
    else if (chart)
      for (const [index, { ref, setting }] of chart.series.entries())
        found.set(`${place}s${index + 1}`, JSON.stringify(sorted([ref, setting ?? null, chart.index_year ?? null])));
  };
  if (kind === "chart") add("", content);
  else
    for (const { id, chart, charts, number } of content.slides) {
      add(`${id}.`, chart);
      for (const [index, one] of (charts ?? []).entries()) add(`${id}.${"ab"[index]}.`, one);
      if (number) found.set(`${id}.s1`, JSON.stringify(sorted([number.series.ref, number.series.setting ?? null, number.x])));
    }
  return (key) => found.get(key) ?? found.get(key.replace(/s\d+$/, "")) ?? null;
}

/**
 * Welche gezeigten Zahlen in zwei Ergebnissen verschieden sind.
 * @param {object} before Form ChartValues
 * @param {object} after Form ChartValues
 * @param {(key: string) => boolean} [isOther] Misst die Reihe hier etwas anderes? Ohne Angabe gehören beide Ergebnisse zum selben Inhalt, dann zählen auch
 *   Name und Einheit
 * @returns {{ key: string, series: object, years: { x: number, before: number | null, after: number | null }[] }[]} Eine Reihe, die etwas anderes misst,
 *   steht mit leeren «years» da, denn ein Vergleich Zahl für Zahl sagte dort nichts
 */
export function numberChanges(before, after, isOther = null) {
  const keys = new Set([...Object.keys(after.series), ...Object.keys(before.series)]);
  return [...keys].flatMap((key) => {
    const [old, now] = [before.series[key], after.series[key]];
    if (!old || !now || old.unit !== now.unit || (isOther ? isOther(key) : old.label !== now.label)) return [{ key, series: now ?? old, years: [] }];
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

/**
 * Eine Zeile je Reihe: wie viele Jahre anders sind, und wo der Unterschied am grössten ist.
 * @param {object | null} [previous] der Inhalt, zu dem «before» gehört, falls es nicht derselbe ist
 */
export function numberTable(t, { kind, content }, before, after, previous = null) {
  const [old, now] = previous ? [originsOf(kind, previous), originsOf(kind, content)] : [];
  const changes = numberChanges(before, after, previous && ((key) => old(key) !== now(key)));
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
    { class: "v-numbers" },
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

/**
 * So sieht es aus, wenn es erscheint, mit genau den Zahlen, die danach abgelegt werden.
 * @returns {Promise<boolean>} Fehlt im Bild nichts?
 */
export async function showResult(host, item, result, t) {
  const { details, ref } = item;
  const page = details.kind === "chart" ? "grafik" : "folien";
  clear(host);
  return showContent(host, { ...details, code: ref.split("/")[0], result }, { t, address: siteAddress(`/${page}/${ref.split("/")[0]}`) });
}
