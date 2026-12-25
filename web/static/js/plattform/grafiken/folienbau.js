// Baut eine Folie: 1280 mal 720 Punkte, immer gleich. Dieselben Teile zeichnet die Seite, die Vorführung, der Druck und die Datei für PowerPoint. Hier
// steht nur, was wohin kommt und wie gross. Was nicht passt, wird kleiner, bis es passt, nie abgeschnitten.
//
//   const pages = await composeDeck(content, { author, address });
//   host.append(toNode(drawPage(pages[0], t)));

import { textsOf } from "../texte.js";
import { cleanAll } from "../zeichen.js";
import { buildPlot, INK, label } from "./aufbau.js";
import { shape } from "./knoten.js";
import { aroundOwn } from "./rand.js";
import { axesOf, blockedBy, isProposal, isRun, typedOn } from "./regeln.js";
import { isGuessed, isMeasured, kindAfter, seriesOf, valueText, yearText } from "./reihen.js";
import { allDays, dateLine, originLine, shownDay } from "./saetze.js";
import { FONTS, textWidth, wrapText } from "./schrift.js";
import { completed, factNamed, loadOffers, MissingSeries, present, resolve, resolveNumber } from "./stand.js";
import { badgesOf, drawBadges, drawLegend, plotTexts } from "./tafel.js";
import { aroundOf } from "./zeichnen.js";

export const PAGE = { width: 1280, height: 720 };
const EDGE = 64;
const INNER = PAGE.width - 2 * EDGE;
const ROW = 1.28;
const FOOT = 13; // Schriftgrösse von Quelle und Absender
const PLOT = 17; // Schriftgrösse in der Grafik

/**
 * @typedef {object} TextBox ein Stück Text, fertig umgebrochen
 * @property {"text"} kind
 * @property {number} x
 * @property {number} y obere Kante
 * @property {number} width
 * @property {number} height
 * @property {number} size
 * @property {string[]} lines
 * @property {string} [text] derselbe Text ohne Umbrüche der Seite, für PowerPoint
 * @property {"text" | "strong" | "title"} face
 * @property {string} colour
 * @property {boolean} [isPoint] ein Punkt einer Aufzählung
 * @typedef {object} ChartBox eine Grafik
 * @property {"chart"} kind
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {object} content für den Zeichner, Sätze mit eingesetzten Zahlen
 * @property {object} values Form ChartValues
 * @property {string} author
 * @typedef {object} BadgeBox Etiketten ohne Grafik, zum Beispiel bei einer grossen Zahl
 * @property {"badges"} kind
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 * @property {number} size
 * @property {[string, string][]} badges
 * @typedef {{ id: string, title: string, boxes: (TextBox | ChartBox | BadgeBox)[], notes: string, hints: string[], scenario: string | null,
 *   sources: string[], isIncomplete: boolean, isEmpty: boolean }} Page hints: Lesehilfe zu den Grafiken, für die Person, die spricht.
 *   isIncomplete: Eine Grafik oder Zahl fehlt. isEmpty: Es steht gar nichts von der Person darauf
 */

/** Ein Wort, das breiter ist als die Zeile, bekommt Bruchstellen. Sonst ragte es hinaus. */
function breakable(text, width, size, face) {
  return String(text)
    .split(/(\s+)/)
    .map((word) => {
      if (textWidth(word, size, face) <= width) return word;
      const parts = [""];
      for (const sign of word) {
        if (textWidth(parts.at(-1) + sign, size, face) > width) parts.push("");
        parts[parts.length - 1] += sign;
      }
      return parts.join(" ");
    })
    .join("");
}
const linesOf = (text, width, size, face) =>
  String(text)
    .split("\n")
    .flatMap((part) => (part.trim() ? wrapText(breakable(part, width, size, face), width, size, face) : []));

/** Der Text in der grössten Schrift, in der er Platz hat. */
function fitted(text, { x = EDGE, y, width = INNER, height, sizes, face = "text", colour = INK.ink }) {
  for (const size of sizes) {
    const lines = linesOf(text, width, size, face);
    const tall = lines.length * size * ROW;
    if (tall <= height || size === sizes.at(-1)) return { kind: "text", x, y, width, height: tall, size, lines, face, colour, text: String(text) };
  }
  throw new TypeError("Ohne Schriftgrössen geht es nicht");
}

// ---- Was auf einer Folie liegt -----------------------------------------------------------------------------------------------------------------------

const isOwn = (chart) => chart !== null && typeof chart === "object";

/** Eine Grafik mit allem, was daneben steht. null: noch keine gewählt, oder so lässt sie sich nicht zeichnen. */
async function chartOf(chart, place, { author, address, scenario, stored, offers }) {
  if (!chart) return null;
  if (!isOwn(chart)) {
    const fact = await factNamed(chart.slice("fakt:".length));
    return stored
      ? asStored(fact, seriesAt(stored, place), stored)
      : { content: fact.content, values: fact.values, around: aroundOf(fact), author: "" };
  }
  if (blockedBy(chart, offers)) return null;
  const content = scenario ? { ...chart, series: chart.series.map((one) => withScenario(one, scenario)) } : chart;
  const resolved = stored ? present(content, await completed(content, stored, place), place) : await resolve(content);
  const around = await aroundOwn(content, resolved, { axis: axesOf(content, offers)[0], author, address });
  return { content: { ...resolved.content, title: content.title ?? "" }, values: resolved.values, around, author };
}
/**
 * Eine Faktengrafik in einer veröffentlichten Fassung. Haben sich ihre Zahlen seither geändert, gelten die alten. Sätze mit neuen Zahlen fehlen dann, denn
 * sie passten nicht mehr dazu.
 */
function asStored(fact, series, stored) {
  const isSame = Object.entries(series).every(([key, { x, y }]) => {
    const now = fact.values.series[key];
    return now && JSON.stringify([now.x, now.y]) === JSON.stringify([x, y]);
  });
  const values = { ...stored, series };
  if (isSame) return { content: fact.content, values, around: aroundOf(fact), author: "" };
  const content = { ...fact.content, statement: "" };
  return { content, values, around: { measure: fact.about.measure, sources: null, as_of: null, computed: null }, author: "" };
}
const seriesAt = ({ series }, place) =>
  Object.fromEntries(Object.entries(series).flatMap(([key, one]) => (key.startsWith(place) ? [[key.slice(place.length), one]] : [])));
const withScenario = (one, scenario) =>
  isRun(one) ? { ...one, setting: { ...one.setting, scenario } } : isProposal(one) ? { ...one, scenario } : one;

const chartsIn = (slide) => (slide.layout === "chart" ? [slide.chart ?? null] : slide.layout === "two_charts" ? (slide.charts ?? [null, null]) : []);
/**
 * Das Szenario, mit dem das Modell auf dieser Folie rechnet. Beim Vorführen lässt es sich wechseln. null: Hier rechnet nichts, oder die Folie zeigt schon
 * mehrere Szenarien nebeneinander.
 */
export function scenarioOf(slide) {
  const number = slide.layout === "number" && slide.number ? [slide.number.series] : [];
  const runs = [
    ...chartsIn(slide)
      .filter(isOwn)
      .flatMap((chart) => chart.series),
    ...number,
  ].filter((one) => isRun(one) || isProposal(one));
  const names = new Set(runs.map(({ setting }) => setting?.scenario ?? "base")); // ein Vorschlag zeigt immer die Referenz, bis jemand wechselt
  return names.size === 1 ? [...names][0] : null;
}

const sourcesIn = ({ values, around }) => around.sources ?? [...new Set(Object.values(values.series).flatMap((one) => one.sources ?? []))];
const daysIn = ({ values, around }) => around.as_of ?? allDays(Object.values(values.series).map((one) => one.as_of));
const computedIn = ({ content, values, around }) =>
  around.computed || (content.series.some(isRun) && values.computed_at ? shownDay(values.computed_at) : null);

/** Quelle, Tag und Hinweise zu den Grafiken einer Folie, ein Absatz je Grafik. */
const originOf = (charts, t) =>
  [
    ...new Set(
      charts.map((chart) =>
        [originLine(sourcesIn(chart), t), dateLine({ as_of: daysIn(chart), computed: computedIn(chart) }, t), chart.around.note]
          .filter(Boolean)
          .join(" "),
      ),
    ),
  ].join("\n"); // prettier-ignore

/** Der Fuss: Quelle links, Adresse rechts, darunter wer das sagt. Gibt zurück, wo er beginnt. */
function footOf(origin, { author, address, t }) {
  const boxes = [];
  const maker = author ? t("folienbild.von", { name: author }) : t("folienbild.ohne_name");
  let y = PAGE.height - 26 - FOOT * ROW;
  boxes.push({
    kind: "text",
    x: EDGE,
    y,
    width: INNER,
    height: FOOT * ROW,
    size: FOOT,
    lines: linesOf(maker, INNER - 420, FOOT, "text"),
    face: "text",
    colour: INK.soft,
  }); // prettier-ignore
  const extra = boxes[0].lines.length - 1;
  y -= extra * FOOT * ROW;
  Object.assign(boxes[0], { y, height: (extra + 1) * FOOT * ROW });
  boxes.push({
    kind: "text",
    x: EDGE,
    y: PAGE.height - 26 - FOOT * ROW,
    width: INNER,
    height: FOOT * ROW,
    size: FOOT,
    lines: [address],
    face: "strong",
    colour: INK.ink,
    isRight: true,
  }); // prettier-ignore
  if (origin) {
    const text = fitted(origin, { y: 0, height: FOOT * ROW * 4, sizes: [FOOT, 12, 11, 10], colour: INK.soft });
    y -= text.height + 2;
    boxes.push({ ...text, y });
  }
  y -= 10;
  boxes.push({ kind: "line", x: EDGE, y, width: INNER });
  return { boxes, top: y - 10 };
}

// Die ganze Grafik in einem Rechteck: Etiketten, Mass, Legende, Fläche. Titel und Satz sind Sache der Folie.
const chartBox = (chart, box) => ({ kind: "chart", ...box, content: chart.content, values: chart.values, author: chart.author });

const LAYOUTS = {
  title(slide, { foot, author, isUnnamed, deckTitle, t }) {
    const title = fitted(slide.title || deckTitle || t("folienbild.ohne_titel"), {
      y: 0,
      height: 230,
      sizes: [60, 52, 44, 38, 32, 26, 22],
      face: "title",
    });
    title.y = 300 - title.height;
    const text = fitted(slide.text ?? "", { y: 330, height: foot.top - 410, sizes: [28, 24, 20, 17], colour: INK.soft });
    // Ohne Namen sagt es der Fuss jeder Folie («Vortrag von einer bestätigten Person»), allein stehend ergäbe das keinen Satz
    return [title, text, ...(isUnnamed ? [] : [fitted(author, { y: foot.top - 60, height: 40, sizes: [24, 18], face: "strong" })])];
  },
  chart(slide, { charts: [chart], foot, missing, t }) {
    if (!chart) return empty(slide, missing, t);
    const title = fitted(slide.title || chart.content.title || t("folienbild.ohne_titel"), {
      y: 34,
      height: 92,
      sizes: [36, 32, 28, 24],
      face: "title",
    });
    let y = title.y + title.height + 4;
    const parts = [title];
    const sentence = slide.text || chart.content.statement;
    if (sentence) {
      parts.push(fitted(sentence, { y, height: 56, sizes: [21, 18, 16, 14] }));
      y += parts.at(-1).height + 4;
    }
    parts.push(fitted(chart.around.measure ?? "", { y, height: 40, sizes: [15, 14, 13, 12], colour: INK.soft }));
    y += parts.at(-1).height + 8;
    return [...parts, chartBox(chart, { x: EDGE, y, width: INNER, height: foot.top - y })];
  },
  two_charts(slide, { charts, foot, missing, t }) {
    const title = fitted(slide.title || t("folienbild.ohne_titel"), { y: 34, height: 84, sizes: [34, 30, 26, 22], face: "title" });
    const top = title.y + title.height + 10;
    const width = (INNER - 48) / 2;
    const parts = [title];
    for (const [index, chart] of charts.entries()) {
      const x = EDGE + index * (width + 48);
      if (!chart) {
        parts.push(fitted(missing, { x, y: top + 120, width, height: 60, sizes: [20], colour: INK.soft }));
        continue;
      }
      const name = fitted(chart.content.title || t("folienbild.ohne_titel"), { x, y: top, width, height: 56, sizes: [21, 18, 16], face: "strong" });
      const measure = fitted(chart.around.measure ?? "", {
        x,
        y: name.y + name.height + 2,
        width,
        height: 56,
        sizes: [14, 13, 12, 11],
        colour: INK.soft,
      });
      const y = measure.y + measure.height + 6;
      parts.push(name, measure, chartBox(chart, { x, y, width, height: foot.top - y }));
    }
    return parts;
  },
  number(slide, { number, missing, t }) {
    const title = fitted(slide.title || t("folienbild.ohne_titel"), { y: 60, height: 130, sizes: [40, 34, 28], face: "title" });
    if (!number) return [title, fitted(missing, { y: 320, height: 60, sizes: [24], colour: INK.soft })];
    const { series, value, year } = number;
    const words = fitted(valueText(series, value, { words: true }), { y: 0, height: 150, sizes: [130, 104, 84, 64], face: "title" });
    words.y = 220;
    const about = fitted(t("folienbild.zahl", { name: series.label, jahr: yearText(year) }), {
      y: words.y + words.height + 8,
      height: 70,
      sizes: [26, 22, 18],
      colour: INK.soft,
    }); // prettier-ignore
    const kind = isMeasured(series, year) && !isGuessed(series, year) ? "fact" : kindAfter(series); // dieselben Wörter wie in einer Grafik
    const badges = {
      kind: "badges",
      x: EDGE,
      y: about.y + about.height + 10,
      width: INNER,
      height: 26,
      size: 15,
      badges: [[kind, t(`etikett.${kind}`)]],
    };
    const text = fitted(slide.text ?? "", { y: badges.y + badges.height + 16, height: 100, sizes: [22, 18, 16] });
    return [title, words, about, badges, text];
  },
  text(slide, { foot, t }) {
    const title = fitted(slide.title || t("folienbild.ohne_titel"), { y: 60, height: 130, sizes: [40, 34, 28], face: "title" });
    const top = title.y + title.height + 26;
    const points = (slide.points ?? []).filter((point) => point.trim());
    // Text und Punkte werden zusammen kleiner, bis beides Platz hat.
    for (const size of [27, 24, 21, 18, 16, 14, 12, 11]) {
      const parts = [];
      let y = top;
      const add = (text, box, gap) => {
        const one = fitted(text, { x: EDGE, height: Infinity, ...box, y, sizes: [size] });
        parts.push({ ...one, isPoint: box.isPoint });
        y += one.height + gap;
      };
      if (slide.text) add(slide.text, {}, size * 0.8);
      for (const point of points) add(point, { x: EDGE + 34, width: INNER - 34, isPoint: true }, size * 0.5);
      if (y <= foot.top || size === 11) return [title, ...parts];
    }
    return [title];
  },
};
const empty = (slide, missing, t) => [
  fitted(slide.title || t("folienbild.ohne_titel"), { y: 34, height: 92, sizes: [36, 32, 28, 24], face: "title" }),
  fitted(missing, { y: 320, height: 60, sizes: [24], colour: INK.soft }),
];

const PLACES = { chart: ["chart"], two_charts: ["a", "b"] };

async function pageOf(slide, about) {
  const { t, author, isUnnamed, deckTitle, address, scenario, stored, offers } = about;
  const wanted = chartsIn(slide);
  const places = (PLACES[slide.layout] ?? []).map((name) => `${slide.id}.${name === "chart" ? "" : `${name}.`}`);
  let why = null; // warum hier nichts steht
  // Gibt es eine Reihe nicht mehr, fehlt nur diese Grafik und nicht der ganze Vortrag.
  const whenGone = (error) => {
    if (!(error instanceof MissingSeries)) throw error;
    why = error.reason;
    return null;
  };
  const charts = await Promise.all(
    wanted.map((chart, index) => chartOf(chart, places[index], { author, address, scenario, stored, offers }).catch(whenGone)),
  );
  let number = null;
  if (slide.layout === "number" && slide.number) {
    const asked = { ...slide.number, series: scenario ? withScenario(slide.number.series, scenario) : slide.number.series };
    const known = stored?.series[`${slide.id}.s1`];
    if (known) number = { series: known, value: known.y[0] };
    // Neben abgelegten Zahlen steht nie eine von heute. Nur jene aus einem Vorschlag kommt immer von dort
    else if (!stored || isProposal(slide.number.series)) number = await resolveNumber(asked, stored).catch(whenGone);
    if (number) number.year = slide.number.x;
  }
  const there = charts.filter(Boolean);
  const own = ownSource(slide, about);
  const found = number
    ? [
        originLine(number.series.sources ?? [], t),
        dateLine({ as_of: number.series.as_of, computed: isRun(slide.number.series) ? shownDay(about.now) : null }, t),
      ]
        .filter(Boolean)
        .join(" ") // prettier-ignore
    : there.length
      ? originOf(there, t)
      : "";
  const foot = footOf([found, own ?? unsourced(slide, about)].filter(Boolean).join("\n"), { author, address, t });
  const missing = why ? t(`folie_fehlt.${why}`) : slide.layout === "number" ? t("folienbild.zahl_fehlt") : t("folienbild.grafik_fehlt");
  const boxes = LAYOUTS[slide.layout](slide, { charts, number, foot, author, isUnnamed, deckTitle, missing, t }).filter(
    (box) => box.kind !== "text" || box.lines.length,
  );
  const isIncomplete = there.length < wanted.length || (slide.layout === "number" && number === null);
  const words = [slide.title, slide.text, ...(slide.layout === "text" ? (slide.points ?? []) : [deckTitle])];
  return {
    id: slide.id,
    title: slide.title || there[0]?.content.title || (slide.layout === "title" ? deckTitle : ""),
    boxes: [...boxes, ...foot.boxes],
    notes: slide.notes ?? "",
    isIncomplete,
    isEmpty: ["title", "text"].includes(slide.layout) && !words.some((text) => text?.trim()),
    hints: there.flatMap(({ around }) => [around.reading, around.misreading].filter(Boolean)),
    scenario: stored ? null : scenarioOf(slide), // in einer veröffentlichten Fassung gelten die Zahlen von damals, und die gibt es nur für ein Szenario
    sources: [...there.flatMap(sourcesIn), ...(number?.series.sources ?? []), ...(own ? [own] : [])],
  };
}

/** Woher getippte Zahlen stammen, sagt nur die Person selbst. Darum steht ihr Name dabei. */
const ownSource = ({ source }, { author, t }) => (source?.trim() ? t("folienbild.eigene_quelle", { name: author, quelle: source.trim() }) : null);
/** Fehlt diese Angabe, steht es auf der Folie. Niemand soll eine getippte Zahl für eine geprüfte halten. */
function unsourced(slide, { t, deckTitle }) {
  const numbers = typedOn(slide, deckTitle);
  return numbers.length ? t("folienbild.ohne_quelle", { zahlen: numbers.join(" · ") }) : "";
}

/** Alle Quellen des Vortrags. Haben sie auf einer Folie nicht Platz, werden es mehrere. */
function sourcePages(slide, sources, about) {
  const { t, author, address } = about;
  const foot = footOf(ownSource(slide, about) ?? unsourced(slide, about), { author, address, t });
  const pages = [];
  const start = () => {
    const title = fitted(slide.title || t("folienbild.quellen"), { y: 60, height: 90, sizes: [36, 30, 26], face: "title" });
    pages.push({
      id: slide.id,
      title: slide.title || t("folienbild.quellen"),
      boxes: [title],
      notes: slide.notes ?? "",
      hints: [],
      scenario: null,
      sources: [],
    });
    return title.y + title.height + 20;
  };
  let y = start();
  for (const source of sources.length ? sources : [t("folienbild.keine_quellen")]) {
    const one = fitted(source, { y, height: Infinity, sizes: [17] });
    if (y + one.height > foot.top) y = start();
    pages.at(-1).boxes.push({ ...one, y });
    y += one.height + 10;
  }
  for (const page of pages) page.boxes.push(...foot.boxes);
  return pages;
}

/**
 * Baut einen ganzen Vortrag. Eine Folie mit Quellen kann mehrere Seiten geben.
 * @param {object} content Form DeckContent
 * @param {{ author: string, isUnnamed?: boolean, title?: string, address: string, stored?: object | null, scenarios?: Record<string, string> }} about
 *   isUnnamed: author ist kein Name, sondern steht nur für jemanden ohne Namen. title: Titel des Vortrags, er steht auf einer Titelfolie ohne eigenen.
 *   stored: Werte einer veröffentlichten Fassung (ChartValues). scenarios: beim Vorführen gewechseltes Szenario je Folie
 * @returns {Promise<Page[]>}
 */
export async function composeDeck(given, { isUnnamed = false, address, stored = null, scenarios = {}, ...rest }) {
  const { content, author, deckTitle } = cleanAll({ content: given, author: rest.author, deckTitle: rest.title ?? "" }); // ältere Entwürfe: Aus U+000B wird ein Umbruch, bevor jemand die Breite misst
  const [t, offers] = await Promise.all([textsOf("grafiken"), loadOffers()]);
  const about = { t, author, isUnnamed, deckTitle, address, offers, now: stored?.computed_at ?? new Date().toISOString() };
  const single = await Promise.all(
    content.slides.map((slide) =>
      slide.layout === "sources"
        ? null
        : pageOf(slide, { ...about, scenario: scenarios[slide.id] ?? null, stored: scenarios[slide.id] ? null : stored }),
    ),
  );
  const sources = [...new Set(single.flatMap((page) => page?.sources ?? []))];
  return single.flatMap((page, index) => page ?? sourcePages(content.slides[index], sources, about));
}

/** Eine einzelne Folie, für die Vorschau beim Bearbeiten. Eine Folie mit Quellen braucht den ganzen Vortrag. */
export async function composeSlide(content, id, about) {
  const slide = content.slides.find((one) => one.id === id);
  const pages = await composeDeck(slide.layout === "sources" ? content : { ...content, slides: [slide] }, about);
  return pages.filter((page) => page.id === id);
}

// ---- Zeichnen ------------------------------------------------------------------------------------------------------------------------------------------

function drawText({ x, y, width, size, lines, face, colour, isPoint, isRight }) {
  const look = { colour, face, strong: face === "strong", anchor: isRight ? "end" : "start" };
  const texts = lines.map((line, index) => label(isRight ? x + width : x, y + size * (0.98 + index * ROW), line, size, look));
  return isPoint ? [shape("circle", { cx: x - 20, cy: y + size * 0.64, r: size * 0.17, fill: INK.ink }), texts] : texts;
}

/** Etiketten, Legende und Fläche einer Grafik, mit dem Platz, den jedes bekommt. PowerPoint zeichnet daraus eine eigene Grafik. */
export function partsOf({ x, y, width, height, content, values, author }, t) {
  const size = width < INNER * 0.7 ? 14 : PLOT;
  const badges = drawBadges(badgesOf(content, values, t, author), x, y, size * 0.85, width);
  let top = y + badges.height + size * 0.85 * 1.75 + 8;
  const box = { width, size, texts: plotTexts(t), notes: width >= INNER * 0.7 };
  let plot = buildPlot(content, values, { ...box, height: y + height - top });
  const legend = drawLegend(plot.legend, plot.left, x, top + size, width, size * 0.95);
  if (legend.height) {
    top += legend.height;
    plot = buildPlot(content, values, { ...box, height: y + height - top });
  }
  return { badges, legend, plot, top, size };
}

function drawChartBox(box, t) {
  const { badges, legend, plot, top } = partsOf(box, t);
  return [badges.shapes, legend.shapes, shape("g", { transform: `translate(${box.x} ${top.toFixed(1)})` }, plot.shapes)];
}

/** Eine Grafik in Worten: je Reihe der erste und der letzte gezeigte Wert. */
function chartInWords({ content, values }, t) {
  return seriesOf(content, values).flatMap((one) => {
    const [first, last] = [one.points[0], one.points.at(-1)];
    if (!first) return [];
    const words = ([year, value]) => [yearText(year), valueText(one, value, { words: true })];
    const [[from, start], [to, end]] = [words(first), words(last)];
    return [t(from === to ? "folienbild.werte_eines" : "folienbild.werte", { name: one.label, von: from, anfang: start, bis: to, ende: end })];
  });
}

/** Alles, was auf einer Seite steht, in einem Stück, für Vorleseprogramme. */
export const spokenText = (page, t) =>
  page.boxes
    .flatMap((box) => {
      if (box.kind === "text") return [box.lines.join(" ")];
      if (box.kind === "badges") return box.badges.map(([, text]) => text);
      return box.kind === "chart" ? chartInWords(box, t) : [];
    })
    .join(". ")
    .replace(/([.?!])\. /g, "$1 ");

/** Eine Seite als Zeichnung. */
export function drawPage(page, t) {
  return shape(
    "svg",
    { viewBox: `0 0 ${PAGE.width} ${PAGE.height}`, role: "img", "aria-label": spokenText(page, t), lang: "de-CH", "font-family": FONTS.text },
    shape("rect", { width: PAGE.width, height: PAGE.height, fill: INK.ground }),
    page.boxes.map((box) => {
      if (box.kind === "text") return drawText(box);
      if (box.kind === "badges") return drawBadges(box.badges, box.x, box.y, box.size, box.width).shapes;
      if (box.kind === "line")
        return shape("line", { x1: box.x, x2: box.x + box.width, y1: box.y, y2: box.y, stroke: INK.grid, "stroke-width": 1.5 });
      return drawChartBox(box, t);
    }),
  );
}
