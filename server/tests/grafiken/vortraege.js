// Zehn erfundene Vorträge für die Tests: leere, kurze, sehr lange, mit allen Vorlagen und Formen. Dazu das Laden von PptxGenJS ausserhalb eines Browsers.

import { readFileSync } from "node:fs";
import vm from "node:vm";
import { chart, FUND, setting } from "./zahlen.js";

export const LIBRARY = new URL("../../../web/static/js/plattform/grafiken/fremd/pptxgen.bundle.js", import.meta.url);
/** Lädt PptxGenJS wie ein Browser: als gewöhnliches Skript, das zwei Namen anlegt. */
let loaded = null;
export async function load() {
  if (loaded) return loaded;
  const { window } = globalThis;
  delete globalThis.window;
  vm.runInThisContext(readFileSync(LIBRARY, "utf8"), { importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER });
  globalThis.window = window;
  loaded = { PptxGenJS: globalThis.PptxGenJS, JSZip: globalThis.JSZip };
  return loaded;
}

export const fact = (ref, id = "r1") => ({ id, ref: `fakt:${ref}` });
export const run = (ref, id, scenario = "base") => ({ id, ref: `lauf:${ref}`, setting: setting(scenario) });
const words = (count) => "Eine Zeile mit Donaudampfschifffahrtsgesellschaftskapitänen und mehr ".repeat(20).slice(0, count);
export const three = { ...FUND, title: "Drei Szenarien", series: [run("fund", "r1"), run("fund", "r2", "low"), run("fund", "r3", "high")] };
const mixed = chart({
  title: "Gemessen und gerechnet",
  x: { from: 1950, to: 2060 },
  index_year: 2026,
  series: [fact("satz/satz"), fact("aussicht/kommt", "r2")],
}); // prettier-ignore
export const DECKS = {
  titel: [{ layout: "title", title: "Was die AHV braucht", text: "Für die Gemeinde\nJanuar 2027", notes: "Alle begrüssen" }],
  leer: ["title", "chart", "two_charts", "number", "text", "sources"].map((layout) => ({ layout })),
  fakten: ["menschen", "satz", "kuchen", "aussicht"].map((name) => ({ layout: "chart", chart: `fakt:${name}`, title: `Zu ${name}` })),
  paare: [
    { layout: "two_charts", title: "Links und rechts", charts: ["fakt:kuchen", "fakt:menschen"] },
    { layout: "two_charts", title: "Halb leer", charts: [FUND, null] },
  ],
  eigene: [
    {
      layout: "chart",
      title: "",
      chart: { ...three, marks: [{ id: "p1", x: 2040, text: "Hier beginnt etwas" }], statement: "2040 sind es {r1@2040} Monate." },
    },
    { layout: "chart", title: "Index", chart: { ...mixed, x: { from: 2000, to: 2026 } } },
    { layout: "chart", title: "Balken", chart: chart({ form: "bar", series: [fact("menschen/alt"), fact("menschen/jung", "r2")] }) },
    {
      layout: "chart",
      title: "Teile",
      chart: chart({ form: "stacked", x: { from: 2005, to: 2020 }, series: [fact("kuchen/a"), fact("kuchen/b", "r2")] }),
    },
  ],
  balken: [
    {
      layout: "chart",
      title: "Erst gemessen, dann nicht",
      chart: chart({ form: "bar", x: { from: 2015, to: 2040 }, series: [fact("aussicht/kommt")] }),
    },
    { layout: "chart", title: "Zwei Szenarien", chart: { ...three, form: "bar", series: [run("fund", "r1", "low"), run("fund", "r2", "high")] } },
  ],
  zahlen: [
    { layout: "number", title: "Gemessen", number: { series: fact("menschen/alt"), x: 2020 }, text: "Ein Satz dazu." },
    { layout: "number", title: "Gerechnet", number: { series: run("fund", "r1", "low"), x: 2040 } },
  ],
  text: [{ layout: "text", title: "Drei Dinge", text: "Zuerst das.", points: ["Eins", "", "Zwei ist länger als eins", "Drei"] }],
  lang: ["title", "chart", "two_charts", "number", "text", "sources"].map((layout) => ({
    layout,
    title: words(160),
    text: words(600),
    points: Array(7).fill(words(160)),
    notes: words(4000),
    chart: { ...three, title: words(160), statement: words(240) },
    charts: [three, { ...mixed, x: { from: 2000, to: 2026 }, title: words(160) }],
    number: { series: run("money", "r1"), x: 2050 },
  })),
  breit: [
    { layout: "text", title: "W".repeat(160), text: "W".repeat(600), points: Array(7).fill("W".repeat(160)) },
    { layout: "title", title: "W".repeat(160), text: "W".repeat(600) },
    {
      layout: "chart",
      title: "W".repeat(160),
      text: "W".repeat(600),
      chart: { ...three, series: Array.from({ length: 6 }, (_, index) => ({ ...run("fund", `r${index + 1}`), label: "W".repeat(60) })) },
    }, // prettier-ignore
  ],
  viele: Array.from({ length: 60 }, (_, index) => ({
    layout: index % 2 ? "text" : "chart",
    title: `Folie ${index + 1}`,
    chart: "fakt:menschen",
    points: ["Punkt"],
  })), // prettier-ignore
};
export const deckOf = (slides) => ({ format: 1, slides: slides.map((slide, index) => ({ id: `f${index + 1}`, ...slide })) });
