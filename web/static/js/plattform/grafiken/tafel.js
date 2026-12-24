// Das Bild zum Mitnehmen: Etikett, Titel, Antwort, Grafik, Lesehilfe, Quelle, Stand und Adresse in einem. Bilder wandern ohne ihre Seite weiter.
// Darum steht alles, was man zum Verstehen braucht, im Bild. Weglassen geht nicht.

import { buildPlot, describe, INK, label } from "./aufbau.js";
import { shape } from "./knoten.js";
import { kindsOf } from "./reihen.js";
import { dateLine, isoDay, originLine } from "./saetze.js";
import { evenText, FONTS, textWidth, wrapText } from "./schrift.js";

/** Zwei Formen: quer für Folien und Artikel, quadratisch für das Handy. Masse in Pixel des Bildes. */
export const SHAPES = {
  wide: { width: 1600, height: 900, margin: 70, title: 43, statement: 26, text: 19, small: 17, plot: 21, columns: 2 },
  square: { width: 1080, height: 1080, margin: 50, title: 36, statement: 23, text: 17.5, small: 15.5, plot: 18.5, columns: 1 },
};

/** Farben der vier Etiketten, dieselben wie in plattform.css (Entscheid W-17). */
const BADGES = {
  fact: ["#eef0f3", "#d5d9df", "#1d2430"],
  federal: ["#e8eef7", "#b9cbe6", "#17407a"],
  computed: ["#fbeee0", "#e6c9a0", "#6b3d05"],
  opinion: ["#fbf6ec", "#c9a45c", "#5a430f"],
};
const ROW = 1.3;

/** Etiketten einer Grafik als [Art, Text]. Zeigt sie Gemessenes und Gerechnetes, sagt jedes Etikett, ab wann es gilt. */
export function badgesOf(content, values, t, author = "") {
  const kinds = kindsOf(content, values);
  const texts = kinds.map(({ kind, from, to }) => {
    const name = t(`etikett.${kind}`);
    if (kinds.length === 1) return [kind, name];
    return [kind, kind === "fact" ? t("bild.bis", { art: name, jahr: to }) : t("bild.ab", { art: name, jahr: from })];
  });
  return author ? [["opinion", t("etikett.opinion", { name: author })], ...texts] : texts;
}

const lines = (list, x, y, size, look = {}) => list.map((text, index) => label(x, y + index * size * ROW, text, size, look));

/** Kürzt einen Text, bis er passt. Nur für das Etikett mit einem sehr langen Namen. Ganz steht der Name unten im Bild. */
function shortened(text, size, width) {
  let cut = text;
  while (textWidth(cut, size, "strong") > width) cut = `${cut.replace(/…$/, "").slice(0, -1).trimEnd()}…`;
  return cut;
}

/** Die Etiketten nebeneinander, und was nicht passt, auf der nächsten Zeile. */
export function drawBadges(badges, x, y, size, width) {
  let [at, top] = [x, y];
  const shapes = badges.map(([kind, whole]) => {
    const [ground, edge, ink] = BADGES[kind];
    const text = shortened(whole, size, width - size * 1.5);
    const w = textWidth(text, size, "strong") + size * 1.5;
    if (at > x && at + w > x + width) [at, top] = [x, top + size * 2.2];
    const node = [
      shape("rect", { x: at, y: top, width: w, height: size * 1.75, rx: size * 0.87, fill: ground, stroke: edge }),
      label(at + w / 2, top + size * 1.23, text, size, { strong: true, colour: ink, anchor: "middle" }),
    ];
    at += w + size * 0.6;
    return node;
  });
  return { shapes, height: top - y };
}

/** Das Zeichen von OpenAHV mit Namen, rechtsbündig. */
function drawMark(right, y, size) {
  const w = textWidth("OpenAHV", size, "title");
  const [box, x] = [size * 1.35, right - w - size * 1.8];
  return [
    shape("rect", { x, y: y - size * 1.05, width: box, height: box, rx: box * 0.16, fill: INK.ink }),
    shape("path", {
      d: `M${(x + box * 0.18).toFixed(1)},${(y - size * 0.72).toFixed(1)}q${(box * 0.32).toFixed(1)},${(box * 0.04).toFixed(1)} ${(box * 0.64).toFixed(1)},${(box * 0.46).toFixed(1)}`,
      fill: "none",
      stroke: "#ffffff",
      "stroke-width": size * 0.14,
      "stroke-linecap": "round",
    }),
    label(right, y, "OpenAHV", size, { face: "title", colour: INK.ink, anchor: "end" }),
  ];
}

export function drawLegend(legend, left, x, y, width, size) {
  const shapes = [];
  let [at, row] = [x, y];
  const entries = [...legend, ...left.map((text) => ({ label: text }))].map((entry) => {
    const rows = wrapText(entry.label, width - size * 1.6, size); // ein sehr langer Name bekommt mehrere Zeilen
    return { ...entry, rows, w: Math.max(...rows.map((text) => textWidth(text, size))) };
  });
  for (const { rows, colour, w } of entries) {
    if (at > x && (rows.length > 1 || at + w + size * 1.6 > x + width)) [at, row] = [x, row + size * 1.5];
    shapes.push(
      colour
        ? shape("rect", { x: at, y: row - size * 0.62, width: size * 0.7, height: size * 0.7, rx: 2, fill: colour })
        : shape("line", { x1: at, x2: at + size * 0.8, y1: row - size * 0.3, y2: row - size * 0.3, stroke: INK.soft, "stroke-width": 1.5 }),
      lines(rows, at + size * 1.1, row, size),
    );
    at += w + size * 2.4;
    if (rows.length > 1) [at, row] = [x + width, row + (rows.length - 1) * size * ROW];
  }
  return { shapes, height: entries.length ? row - y + size * 1.7 : 0 };
}

/** Angaben für Programme, die Bilder verwalten: Titel, Absender, Quelle, Erlaubnis. */
function metadata(card, t) {
  const entry = (name, text) => shape(name, {}, text);
  return shape(
    "metadata",
    {},
    shape(
      "rdf:RDF",
      {
        "xmlns:rdf": "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
        "xmlns:dc": "http://purl.org/dc/elements/1.1/",
        "xmlns:cc": "http://creativecommons.org/ns#",
      },
      shape(
        "cc:Work",
        { "rdf:about": card.address ? `https://${card.address}` : "" },
        entry("dc:title", card.content.title),
        entry("dc:creator", card.author || "OpenAHV"),
        entry("dc:source", card.sources.join(" ")),
        card.as_of ? entry("dc:date", isoDay(card.as_of)) : null,
        entry("dc:rights", card.author ? t("bild.nicht_von_uns", { name: card.author }) : t("bild.erlaubnis_lang")),
        entry("dc:language", "de-CH"),
        // Die Grafik einer Person hat erst eine Lizenz, wenn sie veröffentlicht ist.
        card.author ? null : shape("cc:license", { "rdf:resource": "https://creativecommons.org/licenses/by/4.0/" }),
      ),
    ),
  );
}

/**
 * @typedef {object} Card
 * @property {object} content Form Content, Art «chart», Sätze mit eingesetzten Zahlen
 * @property {object} values Form ChartValues
 * @property {string} measure was gemessen wird, für wen und in welcher Einheit
 * @property {string} [reading] Lesehilfe
 * @property {string} [misreading] was man leicht falsch versteht
 * @property {string[]} sources Quellen, jede mit Herausgeber, Titel und Adresse
 * @property {string} [note] ein Satz zu den Daten, zum Beispiel «Bis 1980 geschätzt.»
 * @property {string | null} as_of wann die Zahlen abgerufen wurden, «3.12.2026»
 * @property {string | null} [computed] wann das Modell gerechnet hat
 * @property {string} address Adresse der Seite dazu, ohne https://
 * @property {string} [author] Name der Person, wenn die Grafik nicht von OpenAHV stammt
 */

/**
 * Baut das ganze Bild.
 * @param {Card} card
 * @param {(key: string, values?: object) => string} t Sätze aus grafiken.yaml
 * @param {"wide" | "square"} [form]
 * @returns {{ svg: object, width: number, height: number, plotHeight: number, lost: string[] }} lost: markierte Werte, für die kein Platz war
 */
export function buildPicture(card, t, form = "wide") {
  const look = SHAPES[form];
  const { width, height, margin } = look;
  const inner = width - 2 * margin;
  const shapes = [shape("rect", { width, height, fill: INK.ground })];

  // Kopf, von oben nach unten
  let y = margin * 0.62;
  const badges = drawBadges(badgesOf(card.content, card.values, t, card.author), margin, y, look.text, inner);
  shapes.push(badges.shapes);
  if (!card.author) shapes.push(drawMark(width - margin, y + look.text * 1.3, look.text * 1.25));
  y += badges.height + look.text * 1.75 + look.title * 1.15;
  const title = evenText(card.content.title, inner, look.title, "title", { always: true });
  shapes.push(title.map((text, index) => label(margin, y + index * look.title * 1.18, text, look.title, { face: "title", colour: INK.ink })));
  y += (title.length - 1) * look.title * 1.18 + look.statement * 1.75;
  const statement = evenText(card.content.statement ?? "", inner, look.statement);
  shapes.push(lines(statement, margin, y, look.statement, { colour: INK.ink }));
  y += (statement.length - 1) * look.statement * ROW + look.text * 1.85;
  const measure = wrapText(card.measure ?? "", inner, look.text);
  shapes.push(lines(measure, margin, y, look.text));
  y += (measure.length - 1) * look.text * ROW + look.text * 1.15;

  // Fuss, von unten nach oben
  let foot = height - margin * 0.5;
  shapes.push(label(width - margin, foot, card.address, look.small, { anchor: "end", strong: true, colour: INK.ink }));
  const maker = wrapText(
    card.author ? t("bild.nicht_von_uns", { name: card.author }) : t("bild.erlaubnis"),
    inner - textWidth(card.address, look.small, "strong") - look.small * 2,
    look.small,
  );
  foot -= (maker.length - 1) * look.small * ROW;
  shapes.push(lines(maker, margin, foot, look.small));
  const origin = wrapText([originLine(card.sources, t), dateLine(card, t), card.note].filter(Boolean).join(" "), inner, look.small);
  foot -= origin.length * look.small * ROW;
  shapes.push(lines(origin, margin, foot, look.small));
  foot -= look.small * 1.6;
  shapes.push(shape("line", { x1: margin, x2: width - margin, y1: foot, y2: foot, stroke: INK.grid, "stroke-width": 1.5 }));
  foot -= look.text * 0.8;

  const texts = [
    [t("bild.lesen"), card.reading],
    [t("bild.wissen"), card.misreading],
  ].filter(([, text]) => text);
  const gutter = look.text * 2.2;
  const wide = look.columns === 2 ? (inner - gutter * (texts.length - 1)) / Math.max(1, texts.length) : inner;
  const wrapped = texts.map(([heading, text]) => [heading, evenText(text, wide, look.text)]);
  const column = (list) => (list.length + 1) * look.text * ROW;
  const tall =
    look.columns === 2
      ? Math.max(0, ...wrapped.map(([, list]) => column(list)))
      : wrapped.reduce((sum, [, list]) => sum + column(list) + look.text * 0.5, 0);
  let [readX, readY] = [margin, foot - tall + look.text * ROW * 0.75];
  for (const [heading, list] of wrapped) {
    shapes.push(
      label(readX, readY, heading, look.text, { strong: true, colour: INK.ink }),
      lines(list, readX, readY + look.text * ROW, look.text, { colour: INK.ink }),
    );
    if (look.columns === 2) readX += wide + gutter;
    else readY += column(list) + look.text * 0.5;
  }
  foot -= tall + look.text * 1.1;

  // Die Grafik bekommt, was dazwischen bleibt. Braucht sie eine Legende, steht diese darüber.
  const box = { width: inner, size: look.plot, texts: plotTexts(t) };
  let plot = buildPlot(card.content, card.values, { ...box, height: foot - y });
  const legend = drawLegend(plot.legend, plot.left, margin, y + look.plot * 1.1, inner, look.plot * 0.95);
  if (legend.height) {
    shapes.push(legend.shapes);
    y += legend.height;
    plot = buildPlot(card.content, card.values, { ...box, height: foot - y });
  }
  shapes.push(shape("g", { transform: `translate(${margin} ${y.toFixed(1)})` }, plot.shapes));

  const about = [describe(card.content, card.measure), card.reading, card.misreading].filter(Boolean).join(" ");
  const svg = shape(
    "svg",
    {
      viewBox: `0 0 ${width} ${height}`,
      width,
      height,
      role: "img",
      "aria-labelledby": "bild-titel bild-text",
      lang: "de-CH",
      "font-family": FONTS.text,
    },
    shape("title", { id: "bild-titel" }, card.content.title),
    shape("desc", { id: "bild-text" }, about),
    metadata(card, t),
    shapes,
  );
  return { svg, width, height, plotHeight: foot - y, lost: plot.lost };
}

/** Die Worte links und rechts der Grenze zwischen Gemessenem und allem danach. */
const boundaryTexts = (year, kind, t) => [t("grafik.gemessen_bis", { jahr: year }), t(`danach.${kind}`)];

/** Alle Worte, die der Zeichner in die Fläche schreibt. */
export const plotTexts = (t) => ({ boundary: (year, kind) => boundaryTexts(year, kind, t), nothing: (why) => t(`grafik.${why}`) });
