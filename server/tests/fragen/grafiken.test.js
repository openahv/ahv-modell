// Die Suche nur unter den Grafiken (rankedCharts), an fünf erfundenen Grafiken. Wie gut sie trifft, sagt dieser Test nicht, das zeigen nur neue Fragen.

import assert from "node:assert/strict";
import { test } from "node:test";
import { INDEX } from "./beispielwissen.js";

const { askingWordsOf, rankedCharts, stem, wordsOf } = await import("../../../web/static/js/plattform/fragen/suchlogik.js");

const RULES = { ...INDEX.rules, stop: [...INDEX.rules.stop, "beim", "gehen", "hoch", "kommen", "viele"] };
const CHARTS = {
  wirtschaft: "Wie viel kostet die AHV im Verhältnis zur Wirtschaft?",
  bestand: "Wie viele Menschen leben hier?",
  wanderung: "Wie viele Menschen wandern ein und aus? Wie viele kommen und wie viele gehen?",
  beitrag: "Wie hoch ist der Beitrag vom Lohn?",
  fonds: "Wann ist der Fonds leer?",
};
const places = [
  ...Object.entries(CHARTS).map(([name, title]) => ({ id: `grafiken.${name}`, kind: "chart", title, link: `grafiken/${name}.html`, text: "" })),
  { id: "antwort.frei", kind: "answer", title: "Was heisst Freizügigkeit?", link: "ueber.html", text: "Wer will, darf wandern." },
];

// Wort -> Paare: Abstand zur letzten Stelle (distance) oder ihre Nummer, dann das Gewicht
function termsOf(texts, cut, weight, distance) {
  const terms = {};
  const last = {};
  for (const [number, text] of texts.entries())
    for (const word of new Set(cut(text).map((one) => stem(one, RULES)))) {
      terms[word] ??= [];
      terms[word].push(distance ? number - (last[word] ?? 0) : number, weight);
      last[word] = number;
    }
  return terms;
}
const index = {
  rules: RULES,
  words: {},
  places,
  terms: termsOf(
    places.map(({ title, text }) => `${title} ${text}`),
    (text) => wordsOf(text, RULES),
    60,
    true,
  ),
  asking: {},
  charts: {
    at: places.flatMap(({ kind }, number) => (kind === "chart" ? [number] : [])),
    terms: termsOf(Object.values(CHARTS), (text) => [...wordsOf(text, RULES), ...askingWordsOf(text, RULES)], 60, false),
  },
};
const found = (text) => rankedCharts(index, text).map(({ place }) => place.id.replace("grafiken.", ""));

test("zu einer Frage, zu der es keine Grafik gibt, steht keine da, auch wenn ein Wort nach etwas klingt", () => {
  for (const text of [
    "Fussballmeisterschaft",
    "Fussbalmeistershaft",
    "Wie viele spielen in der Fussballmeisterschaft?",
    "Wann beginnt die Landwirtschaftsmesse?",
    "Die Botschafterin von Schweden",
    "Lohengrin",
    "Rezept für Apfelkuchen",
    "???",
    "",
  ])
    assert.deepEqual(found(text), [], text);
});

test("ein ganzes Wort bringt eine Grafik, auch mit einem Tippfehler", () => {
  assert.deepEqual(found("Wirtschaft"), ["wirtschaft"]);
  assert.deepEqual(found("Wirtschaff"), ["wirtschaft"]);
  assert.deepEqual(found("Lohn"), ["beitrag"]);
});

test("besteht eine Frage nur aus kleinen Wörtern, zählen diese", () => {
  assert.equal(found("Wie viele kommen und wie viele gehen?")[0], "wanderung");
});

test("Wortstücke und die passende Antwort ordnen, was die Suche der Seite findet", () => {
  assert.deepEqual(found("Menschen"), ["bestand", "wanderung"]);
  assert.deepEqual(found("Menschen beim Wandertag"), ["wanderung", "bestand"]);
  assert.deepEqual(found("Menschen, Freizügigkeit"), ["wanderung", "bestand"]);
});
