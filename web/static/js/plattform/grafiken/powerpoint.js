// Ein Vortrag als Datei für PowerPoint. Texte und Grafiken lassen sich dort weiter bearbeiten, die Zahlen stehen als Tabelle hinter jeder Grafik.
//
// Die Datei schreibt PptxGenJS (fremd/). Vier Dinge stimmen damit nicht von selbst, darum bessert patch() die fertige Datei nach:
//   · Fehlende Jahre verbände es mit einer Geraden, und eine leere Zelle hielte PowerPoint für einen Fehler.
//   · Eine Null stünde in der Tabelle als leere Zelle.
//   · Gemessen und gerechnet hätten denselben Strich und dieselbe Fläche.
//   · Ein einzelnes Jahr ohne Nachbarn bliebe unsichtbar.

import { cleanAll } from "../zeichen.js";
import { INK, ticksFor } from "./aufbau.js";
import { PAGE, partsOf, spokenText } from "./folienbau.js";
import { isGuessed, isMeasured, kindAfter, seriesOf } from "./reihen.js";
import { drawBadges } from "./tafel.js";

const INCH = 96; // Punkte der Folie je Zoll: 1280 sind 13,33 Zoll, das ist 16:9 in PowerPoint
const POINT = 0.75; // eine Einheit der Folie in Punkten der Schrift
const TEXT = "Arial"; // die Breiten in schrift.js gelten für Arial und Georgia, und beide gibt es in PowerPoint
const TITLE = "Georgia";
const inch = (value) => Math.round((value / INCH) * 1000) / 1000;
const plain = (colour) => colour.replace("#", "").toUpperCase();

let library = null;
/** Lädt PptxGenJS beim ersten Mal. Es ist ein gewöhnliches Skript und legt zwei Namen an: PptxGenJS und JSZip. */
function loadLibrary() {
  library ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL("./fremd/pptxgen.bundle.js", import.meta.url).href;
    script.addEventListener("load", () => resolve({ PptxGenJS: globalThis.PptxGenJS, JSZip: globalThis.JSZip }));
    script.addEventListener("error", () => {
      library = null;
      reject(new Error("PptxGenJS lädt nicht"));
    });
    document.head.append(script);
  });
  return library;
}

// ---- Eine Grafik in Zahlen --------------------------------------------------------------------------------------------------------------------------------

/** Der Wert, der am Ende eines Jahres gilt. PowerPoint kennt keine Stufen, darum bekommt jedes Jahr seinen Wert. */
function yearly(series, form, years) {
  const points = new Map(series.points.map(([year, value]) => [Math.floor(year), value]));
  if (form !== "step") return years.map((year) => points.get(year) ?? null);
  const last = Math.max(series.until ?? 0, series.points.at(-1)?.[0] ?? 0);
  return years.map((year) => (year > last ? null : (series.points.filter(([start]) => start < year + 1).at(-1)?.[1] ?? null)));
}

/** Teilt eine Reihe in Gemessenes und alles andere. Der Strich dazwischen ist gestrichelt, wie auf der Seite. */
function split(series, values, years) {
  const isSolid = years.map((year, index) => values[index] !== null && isMeasured(series, year) && !isGuessed(series, year));
  const isThere = (index) => index >= 0 && index < years.length && values[index] !== null;
  const later = years.map(
    (_, index) => isThere(index) && (!isSolid[index] || [index - 1, index + 1].some((near) => isThere(near) && !isSolid[near])),
  );
  return {
    measured: values.map((value, index) => (isSolid[index] ? value : null)),
    later: values.map((value, index) => (later[index] ? value : null)),
  };
}
const isAny = (values) => values.some((value) => value !== null);
const NONE = "none"; // so heisst es bei PptxGenJS, wenn es keine Hilfslinien gibt

/** Hat eine Reihe ein Jahr ohne Nachbarn, braucht sie Punkte. Eine Linie aus einem Punkt sieht man nicht. */
const isLonely = (values) =>
  values.some((value, index) => value !== null && (values[index - 1] ?? null) === null && (values[index + 1] ?? null) === null);

/**
 * Was PowerPoint für eine Grafik braucht.
 * @param {object} content für den Zeichner
 * @param {object} values Form ChartValues
 * @param {(key: string, values?: object) => string} t Sätze aus grafiken.yaml
 * @returns {{ type: "line" | "bar", isStacked: boolean, years: number[], series: { name: string, values: (number | null)[], colour: string,
 *   isDashed: boolean, hasDots: boolean, isHatched: boolean, isLater: boolean[] | null }[], isShared: boolean, low: number, high: number, step: number, unit: string }}
 */
export function chartData(content, values, t) {
  const { form, x } = content;
  const list = seriesOf(content, values);
  const shown = list.flatMap(({ points }) => points.map(([year]) => Math.floor(year)));
  const from = Math.max(x.from, Math.min(...shown));
  const to = Math.min(x.to, Math.max(...shown, ...list.map(({ until }) => until ?? 0)));
  const years = Array.from({ length: to - from + 1 }, (_, index) => from + index);
  const isLine = form !== "bar" && form !== "stacked";
  const word = (one) =>
    t(
      `danach.${(one.breaks ?? []).some(({ kind, short }) => kind === "estimated" && short) && (one.measured_to ?? 0) >= to ? "estimated" : kindAfter(one)}`,
    ); // prettier-ignore
  const isShared = form === "bar" && list.length === 1; // Gemessenes und Gerechnetes einer einzigen Reihe teilen sich den Platz
  const series = list.flatMap((one) => {
    const all = yearly(one, form, years);
    const isLater = years.map((year, index) => all[index] !== null && !(isMeasured(one, year) && !isGuessed(one, year)));
    const name = one.short || one.label; // der ganze Name steht unter dem Titel
    const look = { colour: one.colour, hasDots: isLine && isLonely(all), isDashed: false, isHatched: false, isLater: null };
    if (!isLine) {
      const only = (wanted) => all.map((value, index) => (isLater[index] === wanted ? value : null));
      const [fixed, rest] = [only(false), only(true)];
      const parts = [
        ...(isAny(fixed) ? [{ ...look, name, values: fixed }] : []),
        ...(isAny(rest) ? [{ ...look, name: `${name}, ${word(one)}`, values: rest, isHatched: true }] : []),
      ];
      if (parts.length < 2 || isShared) return parts;
      // Mehrere Reihen stehen nebeneinander, und jede halbe hätte ihren eigenen Platz. Darum bleibt es eine, und ihr Name sagt, ab wann gerechnet ist.
      const ends = Math.floor(one.measured_to ?? from);
      const since = ends < to ? t("bild.ab", { art: word(one), jahr: ends + 1 }) : t("folienbild.teils", { art: word(one) });
      return [{ ...look, name: `${name}, ${since}`, values: all, isLater }];
    }
    const { measured, later } = split(one, all, years);
    // Ist jedes gemessene Jahr auch der Anfang einer gestrichelten Linie, bliebe von der durchgezogenen nur ein unsichtbarer Punkt.
    const isCovered = measured.every((value, index) => value === null || later[index] !== null);
    if (!isAny(later)) return [{ ...look, name, values: measured, isDashed: false }];
    if (!isAny(measured) || isCovered) return [{ ...look, name: `${name}, ${word(one)}`, values: later, isDashed: true }];
    return [
      { ...look, name, values: measured, isDashed: false },
      { ...look, name: `${name}, ${word(one)}`, values: later, isDashed: true },
    ];
  });
  const numbers =
    form === "stacked"
      ? years.map((_, index) => series.reduce((sum, one) => sum + (one.values[index] ?? 0), 0))
      : series.flatMap((one) => one.values.filter((value) => value !== null));
  const { step, values: ticks } = ticksFor(Math.min(0, ...numbers), Number(Math.max(0, ...numbers).toPrecision(6)), 5, list[0].unit);
  return {
    type: isLine ? "line" : "bar",
    isStacked: form === "stacked",
    isShared,
    years,
    series,
    low: ticks[0],
    high: ticks.at(-1),
    step,
    unit: list[0].unit ?? "",
  };
}

// ---- Die Folien ---------------------------------------------------------------------------------------------------------------------------------------------

function addText(slide, box) {
  const { x, y, width, height, size, lines, text = lines.join(" "), face, colour, isPoint, isRight } = box;
  slide.addText(text, {
    x: inch(x),
    y: inch(y),
    w: inch(width),
    h: inch(height + size * 0.3),
    margin: 0,
    fontFace: face === "title" ? TITLE : TEXT,
    fontSize: size * POINT,
    bold: face !== "text",
    color: plain(colour),
    align: isRight ? "right" : "left",
    valign: "top",
    lineSpacingMultiple: 1,
    fit: "none",
    lang: "de-CH",
  });
  if (isPoint)
    slide.addShape("ellipse", {
      x: inch(x - 23),
      y: inch(y + size * 0.44),
      w: inch(size * 0.34),
      h: inch(size * 0.34),
      fill: { color: plain(INK.ink) },
    }); // prettier-ignore
}

/** Die Etiketten. Sie sind als Rechtecke mit Text gezeichnet, und genau so kommen sie auf die Folie. */
function addBadges(slide, badges) {
  for (const [ground, texts] of badges.shapes) {
    const { x, y, width, height, fill, stroke } = ground.attributes;
    const text = texts.find(Boolean);
    slide.addText(text.children[0], {
      shape: "roundRect",
      rectRadius: inch(height / 2),
      x: inch(x),
      y: inch(y),
      w: inch(width),
      h: inch(height),
      margin: 0,
      fill: { color: plain(fill) },
      line: { color: plain(stroke), width: 0.75 },
      fontFace: TEXT,
      fontSize: text.attributes["font-size"] * POINT,
      bold: true,
      color: plain(text.attributes.fill),
      align: "center",
      valign: "middle",
    });
  }
}

function addChart(slide, box, t, name) {
  const { badges, size } = partsOf(box, t);
  addBadges(slide, badges);
  let y = box.y + badges.height + size * 0.85 * 1.75 + 8;
  const said = (box.content.marks ?? []).filter(({ text }) => text).map(({ x, text }) => `${x}: ${text}`);
  if (said.length) {
    const lines = [said.join(" · ")];
    addText(slide, { x: box.x, y, width: box.width, height: size * 2, size: size * 0.75, lines, face: "text", colour: INK.soft });
    y += size * 2.2;
  }
  const data = chartData(box.content, box.values, t);
  const decimals = Math.max(0, -Math.floor(Math.log10(data.step) + 1e-9));
  const format = `#,##0${decimals ? `.${"0".repeat(decimals)}` : ""}${data.unit === "Prozent" ? '" %"' : ""}`;
  const labels = data.years.map(String);
  slide.addChart(
    data.type,
    data.series.map((one) => ({ name: one.name, labels, values: one.values })),
    {
      x: inch(box.x),
      y: inch(y),
      w: inch(box.width),
      h: inch(box.y + box.height - y),
      objectName: name,
      altText: box.alt,
      chartColors: data.series.map(({ colour }) => plain(colour)),
      displayBlanksAs: "gap",
      barDir: "col",
      barGrouping: data.isStacked || data.isShared ? "stacked" : "clustered",
      barGapWidthPct: data.isStacked ? 8 : 40,
      lineSize: size * 0.16,
      lineDataSymbol: "none",
      lineDataSymbolSize: 6,
      showLegend: true,
      legendPos: "t",
      legendFontFace: TEXT,
      legendFontSize: size * POINT * 0.95,
      legendColor: plain(INK.ink),
      catAxisLabelFontFace: TEXT,
      catAxisLabelFontSize: size * POINT * 0.9,
      catAxisLabelColor: plain(INK.soft),
      catAxisLabelFrequency: String(Math.max(1, Math.ceil(labels.length / (box.width / (size * 4))))),
      catAxisLabelPos: "low",
      catGridLine: { style: NONE },
      valAxisLabelFontFace: TEXT,
      valAxisLabelFontSize: size * POINT * 0.9,
      valAxisLabelColor: plain(INK.soft),
      valAxisLabelFormatCode: format,
      valAxisMinVal: data.low,
      valAxisMaxVal: data.high,
      valAxisMajorUnit: data.step,
      valGridLine: { color: plain(INK.grid), size: 0.75 },
      valAxisLineShow: false,
    },
  );
  return data;
}

// ---- Nachbessern --------------------------------------------------------------------------------------------------------------------------------------------

const columnName = (index) => (index < 26 ? "" : String.fromCharCode(64 + Math.floor(index / 26))) + String.fromCharCode(65 + (index % 26));

const hatch = (colour) =>
  `<a:pattFill prst="wdUpDiag"><a:fgClr><a:srgbClr val="${plain(colour)}"/></a:fgClr><a:bgClr><a:srgbClr val="FFFFFF"/></a:bgClr></a:pattFill>` +
  `<a:ln w="9525"><a:solidFill><a:srgbClr val="${plain(colour)}"/></a:solidFill></a:ln>`;
const hatchedBar = (index, colour) =>
  `<c:dPt><c:idx val="${index}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr>${hatch(colour)}</c:spPr></c:dPt>`;

/** Strich, Schraffur, Punkte und Lücken einer Grafik. */
export function patchChart(xml, series) {
  let place = -1;
  return xml.replace(/<c:ser>.*?<\/c:ser>/gs, (part) => {
    place += 1;
    const { isDashed, hasDots, isHatched, isLater, colour } = series[place];
    let next = part.replace(/<c:pt idx="\d+"><c:v><\/c:v><\/c:pt>/g, "");
    // Balken haben keinen Strich. Was nicht gemessen ist, ist schraffiert statt voll.
    if (isHatched) next = next.replace(/<a:solidFill>.*?<\/a:solidFill>/s, hatch(colour));
    if (isLater) {
      const later = isLater.flatMap((is, index) => (is ? [hatchedBar(index, colour)] : [])).join("");
      next = next.replace('<c:invertIfNegative val="0"/>', `<c:invertIfNegative val="0"/>${later}`);
    }
    if (isDashed) next = next.replace('<a:prstDash val="solid"/><a:round/></a:ln>', '<a:prstDash val="dash"/><a:round/></a:ln>');
    if (hasDots) next = next.replace('<c:symbol val="none"/>', '<c:symbol val="circle"/>');
    return next;
  });
}

/** Die Tabelle hinter einer Grafik: Eine Null ist eine Null, und wo es keine Zahl gibt, steht keine Zelle. */
export function patchSheet(xml, series) {
  let next = xml;
  for (const [index, { values }] of series.entries())
    for (const [row, value] of values.entries()) {
      const cell = `<c r="${columnName(index + 1)}${row + 2}"><v></v></c>`;
      next = next.replace(cell, value === null ? "" : cell.replace("<v></v>", `<v>${value}</v>`));
    }
  return next;
}

async function patch(file, charts, JSZip) {
  const zip = await JSZip.loadAsync(file);
  const names = Object.keys(zip.files);
  const numbered = (pattern) =>
    names.filter((name) => pattern.test(name)).sort((a, b) => Number(a.match(/(\d+)\.\w+$/)[1]) - Number(b.match(/(\d+)\.\w+$/)[1]));
  const drawings = numbered(/^ppt\/charts\/chart\d+\.xml$/);
  const books = numbered(/^ppt\/embeddings\/[^/]+\d+\.xlsx$/);
  if (drawings.length !== charts.length || books.length !== charts.length) throw new Error("In der Datei fehlt eine Grafik");
  for (const [index, { series }] of charts.entries()) {
    zip.file(drawings[index], patchChart(await zip.file(drawings[index]).async("string"), series));
    const book = await JSZip.loadAsync(await zip.file(books[index]).async("uint8array"));
    const sheet = "xl/worksheets/sheet1.xml";
    book.file(sheet, patchSheet(await book.file(sheet).async("string"), series));
    zip.file(books[index], await book.generateAsync({ type: "uint8array", compression: "DEFLATE" }));
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

/**
 * Schreibt die Datei.
 * @param {object[]} given Seiten aus composeDeck()
 * @param {{ t: (key: string, values?: object) => string, title: string, author: string, withNotes?: boolean, load?: () => Promise<object> }} about
 *   t: Sätze aus grafiken.yaml. withNotes: Notizen mitnehmen, nur wenn die Person das ausdrücklich wählt. load: nur für Tests
 * @returns {Promise<Blob>}
 */
export async function deckFile(given, { t, withNotes = false, load = loadLibrary, ...about }) {
  // Ein einziges Zeichen, das XML nicht kennt, und PowerPoint öffnet die ganze Datei nicht
  const { pages, title, author } = cleanAll({ pages: given, title: about.title, author: about.author });
  const { PptxGenJS, JSZip } = await load();
  const deck = new PptxGenJS();
  deck.defineLayout({ name: "FOLIE", width: PAGE.width / INCH, height: PAGE.height / INCH });
  deck.layout = "FOLIE";
  Object.assign(deck, { title, author, company: "", subject: t("folienbild.von", { name: author }) });
  deck.theme = { headFontFace: TITLE, bodyFontFace: TEXT };
  const charts = [];
  for (const [index, page] of pages.entries()) {
    const slide = deck.addSlide();
    slide.background = { color: plain(INK.ground) };
    for (const box of page.boxes) {
      if (box.kind === "text") addText(slide, box);
      else if (box.kind === "badges") addBadges(slide, drawBadges(box.badges, box.x, box.y, box.size, box.width));
      else if (box.kind === "line")
        slide.addShape("line", { x: inch(box.x), y: inch(box.y), w: inch(box.width), h: 0, line: { color: plain(INK.grid), width: 1 } }); // prettier-ignore
      else charts.push(addChart(slide, { ...box, alt: spokenText(page, t) }, t, `${t("folienbild.grafik")} ${index + 1}`));
    }
    if (withNotes && page.notes) slide.addNotes(page.notes);
  }
  const file = await patch(await deck.write({ outputType: "uint8array", compression: true }), charts, JSZip);
  return new Blob([file], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}
