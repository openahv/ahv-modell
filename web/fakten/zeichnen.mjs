// Zeichnet beim Bau der Seite jede Faktengrafik und setzt die Zahlen in ihre Sätze ein. Aufgerufen von bauen.py: Beschreibung und Werte kommen als JSON
// herein, Bilder und fertige Sätze gehen als JSON hinaus. Der Zeichner ist derselbe wie im Browser. So gibt es ihn nur einmal.

import { readFileSync } from "node:fs";
import { cardPlot, pagePlot } from "../static/js/plattform/grafiken/flaeche.js";
import { toFile, toMarkup } from "../static/js/plattform/grafiken/knoten.js";
import { seriesOf, valueAt, valueText } from "../static/js/plattform/grafiken/reihen.js";
import { fillNumbers, lookupIn } from "../static/js/plattform/grafiken/saetze.js";
import { badgesOf, buildPicture } from "../static/js/plattform/grafiken/tafel.js";
import { fill } from "../static/js/plattform/texte.js";

const LEAST_PLOT = 0.3; // So viel der Höhe eines Bildes braucht die Grafik mindestens. Sonst sind die Texte zu lang

const { facts, texts } = JSON.parse(readFileSync(0, "utf8"));
const t = (key, values) => {
  if (!(key in texts)) throw new Error(`Der Text «${key}» fehlt in grafiken.yaml`);
  return fill(texts[key], values);
};

const lookups = new Map(facts.map((fact) => [fact.name, lookupIn(fact.content, fact.values, fact)]));

/** Eine Marke meint eine Reihe dieser Grafik oder, mit «andere-grafik/reihe», die einer anderen. */
const lookupFor = (fact) => (name, year) => {
  const [other, series] = name.includes("/") ? name.split("/") : [fact.name, name];
  return lookups.get(other)?.(series, year) ?? null;
};

/** Setzt die Zahlen in alle Sätze ein, auch in Listen und Angaben darin. */
function filled(part, lookup) {
  if (typeof part === "string") return fillNumbers(part, lookup);
  if (Array.isArray(part)) return part.map((entry) => filled(entry, lookup));
  if (part && typeof part === "object") return Object.fromEntries(Object.entries(part).map(([key, entry]) => [key, filled(entry, lookup)]));
  return part;
}

/** Die Zeilen der Tabelle, das neuste Jahr zuerst. */
function rowsOf(content, values, columns) {
  const series = seriesOf({ ...content, series: columns.map(() => ({})) }, { series: Object.fromEntries(columns.map((key, index) => [`s${index + 1}`, values.series[key]])) });
  const years = [...new Set(series.flatMap((one) => one.points.map(([year]) => year)))].sort((a, b) => b - a);
  return years.map((year) => [year, ...series.map((one) => {
    const value = one.points.find(([x]) => x === year)?.[1] ?? valueAt(one, year, one.steps ? "step" : "line");
    return value === null || value === undefined ? null : valueText({ ...one, unit: one.unit === "Prozent" ? "Prozent" : "" }, value);
  })]);
}

function draw(fact) {
  const lookup = lookupFor(fact);
  const { content, about } = filled({ content: fact.content, about: fact.about }, lookup);
  const card = { content, values: fact.values, ...about, sources: fact.source_texts, as_of: fact.as_of, address: fact.address };
  const pictures = Object.fromEntries(
    ["wide", "square"].map((form) => {
      const { svg, height, plotHeight } = buildPicture(card, t, form);
      if (plotHeight < height * LEAST_PLOT) throw new Error(`Bild «${form}»: die Texte sind zu lang, der Grafik bleiben nur ${Math.round(plotHeight)} Pixel`);
      return [form, toFile(svg)];
    }),
  );
  const plots = Object.fromEntries(
    [["wide", 760], ["narrow", 330]].map(([name, width]) => {
      const { svg, plot } = pagePlot(content, fact.values, width, t, { measure: about.measure });
      return [name, { svg: toMarkup(svg), legend: plot.legend, left: plot.left }];
    }),
  );
  return {
    content,
    about,
    badges: badgesOf(content, fact.values, t),
    pictures,
    plots,
    card: toMarkup(cardPlot(content, fact.values)),
    rows: rowsOf(content, fact.values, fact.columns),
  };
}

const result = {};
for (const fact of facts) {
  try {
    result[fact.name] = draw(fact);
  } catch (error) {
    console.error(`${fact.name}.yaml: ${error.message}`);
    process.exitCode = 1;
  }
}
if (!process.exitCode) process.stdout.write(JSON.stringify(result));
