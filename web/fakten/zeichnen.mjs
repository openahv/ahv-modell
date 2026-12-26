// Zeichnet beim Bau der Seite jede Faktengrafik und setzt die Zahlen in ihre Sätze ein. Aufgerufen von bauen.py: Beschreibung und Werte kommen als JSON
// herein, Bilder und fertige Sätze gehen als JSON hinaus. Der Zeichner ist derselbe wie im Browser. So gibt es ihn nur einmal.

import { readFileSync } from "node:fs";
import { cardPlot, pagePlot } from "../static/js/plattform/grafiken/flaeche.js";
import { toFile, toMarkup } from "../static/js/plattform/grafiken/knoten.js";
import { fillNumbers, lookupIn } from "../static/js/plattform/grafiken/saetze.js";
import { seriesOf, undrawable } from "../static/js/plattform/grafiken/reihen.js";
import { headingsOf, rowsOf, tableFile } from "../static/js/plattform/grafiken/tabelle.js";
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

function draw(fact) {
  const lookup = lookupFor(fact);
  const { content, about } = filled({ content: fact.content, about: fact.about }, lookup);
  if (undrawable(seriesOf(content, fact.values), content.form)) throw new Error("diese Zahlen lassen sich nicht zeichnen");
  const card = { content, values: fact.values, ...about, sources: fact.source_texts, as_of: fact.as_of, computed: fact.computed, address: fact.address };
  const pictures = Object.fromEntries(
    ["wide", "square"].map((form) => {
      const { svg, height, plotHeight, lost } = buildPicture(card, t, form);
      if (plotHeight < height * LEAST_PLOT) throw new Error(`Bild «${form}»: die Texte sind zu lang, der Grafik bleiben nur ${Math.round(plotHeight)} Pixel`);
      if (lost.length) throw new Error(`Bild «${form}»: kein Platz für die Marke ${lost.join(" und ")}`);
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
    headings: headingsOf(content, fact.values, t, fact.columns),
    rows: rowsOf(content, fact.values, fact.columns),
    table: tableFile(card, t, { columns: fact.columns, inputs: fact.inputs }),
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
