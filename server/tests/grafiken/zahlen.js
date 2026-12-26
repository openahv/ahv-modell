// Erfundene Zahlen für die Tests der eigenen Grafiken und Folien, in der Form, in der sie der Bau nach daten/ schreibt.

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const SOURCE = ["Beispielamt, Tabelle 1, beispiel.test/1."];
const series = (id, x, y, more = {}) => ({
  id,
  x,
  y,
  label: more.label ?? id,
  unit: "Millionen",
  decimals: 1,
  kind: "fact",
  measured_to: x.at(-1),
  sources: SOURCE,
  as_of: "3.12.2026",
  alone: `Menschen, ${id}`,
  alone_short: id,
  axis: "Millionen",
  ...more,
});

const gap = range(1950, 2020).filter((year) => year < 1960 || year > 1962);
const FACTS = {
  // Sinkt bis 1980 und steigt danach: Der Beginn entscheidet über die Richtung. 1960 bis 1962 fehlen
  menschen: {
    form: "line",
    series: [
      series(
        "alt",
        gap,
        gap.map((year) => 40 + Math.abs(year - 1980) * (year < 1980 ? 2 : 0.5)),
      ), // prettier-ignore
      series(
        "jung",
        gap,
        gap.map((year) => (year === 1950 ? 0 : (year - 1950) / 100)),
      ), // prettier-ignore
    ],
  },
  satz: {
    form: "step",
    series: [
      series("satz", [1948, 1975.5, 2020], [4, 8.4, 8.7], {
        unit: "Prozent",
        axis: "Prozent",
        alone: "Beitrag, in Prozent des Lohns",
        alone_short: "Beitrag",
        steps: true,
        until: 2026,
        measured_to: 2026,
      }),
    ],
  },
  kuchen: {
    form: "stacked",
    series: ["a", "b", "c"].map(
      (id, index) =>
        series(
          id,
          range(2000, 2020),
          range(2000, 2020).map((year) => [50, 30, 20][index] + (index - 1) * (year - 2000) * 0.5),
          { unit: "Prozent", axis: "Prozent" },
        ), // prettier-ignore
    ),
  },
  aussicht: {
    form: "line",
    series: [
      series(
        "kommt",
        range(2000, 2050),
        range(2000, 2050).map((year) => 5 + (year - 2000) / 10),
        { kind: "federal", measured_to: 2025 },
      ),
    ], // prettier-ignore
  },
};

const facts = Object.fromEntries(
  Object.entries(FACTS).map(([name, { form, series: list }]) => [
    `fakten/${name}`,
    {
      name,
      group: "thema",
      content: {
        format: 1,
        form,
        title: `Wie viele ${name}?`,
        statement: `So steht es um ${name}.`,
        x: { from: 1950, to: 2020 },
        series: list.map(({ id }) => ({ ref: `fakt:${name}/${id}` })),
        marks: [],
      },
      values: { series: Object.fromEntries(list.map((one, index) => [`s${index + 1}`, one])) },
      about: { measure: `${name} in ${list[0].unit}`, reading: `Lesehilfe zu ${name}.`, misreading: "Mehr ist nicht besser.", note: "", breaks: [] },
      sources: SOURCE,
      as_of: "3.12.2026",
      computed: "",
      address: `openahv.test/grafiken/${name}`,
    },
  ]),
);

const YEARS = range(2025, 2060);
const run = (slope) => ({
  yearly: { fund_ratio: YEARS.map((year) => 100 - (year - 2025) * slope), money: YEARS.map((_, index) => (index ? 1000 * index : null)) },
});

/** Alles aus daten/, was die Werkstatt lädt. */
export const FILES = {
  ...facts,
  "plattform/modell": { version: "9.9.9", commit: "a".repeat(40), data_as_of: "2026-12-03" },
  "plattform/modell-grafiken": { version: "9.9.9", commit: "a".repeat(40), fingerprint: "c".repeat(64), data_as_of: "2026-12-03" },
  stand: { version: "9.9.9", commit: "a".repeat(40), commit_short: "aaaaaaaaaa", sources_until: "3.12.2026", bytecode: false },
  laeufe: {
    model: { years: YEARS, base_year: 2025, last_year: 2060, last_year_of_bsv_comparison: 2040 },
    runs: { base: run(4), low: run(8), high: run(-1) },
  },
  "fakten/reihen": {
    facts: Object.entries(FACTS).map(([name, { form, series: list }]) => ({
      name,
      title: `Wie viele ${name}?`,
      group: "Beispiele",
      form,
      series: list.map(({ id, alone, alone_short, axis, x, until, measured_to }) => ({
        id,
        alone,
        alone_short,
        axis,
        from: Math.ceil(x[0]),
        to: until ?? x.at(-1),
        measured_to,
      })), // prettier-ignore
    })),
    model: [
      { id: "fund", column: "fund_ratio", times: 0.12, alone: "Fonds in Monaten", alone_short: "Fonds", axis: "Monate", unit: "Monate", decimals: 1 },
      {
        id: "money",
        column: "money",
        times: 0.001,
        alone: "Geld im Jahr",
        alone_short: "Geld",
        axis: "Milliarden",
        unit: "Milliarden Franken",
        decimals: 1,
      },
    ],
  },
  "fakten/verzeichnis": {
    facts: Object.keys(FACTS).map((name) => ({
      name,
      title: `Wie viele ${name}?`,
      statement: `So steht es um ${name}.`,
      measure: name,
      group: "thema",
    })),
  },
};

export const setting = (scenario = "base", values = {}) => ({ scenario, values });
/** Eine gültige Grafik. */
export const chart = (more = {}) => ({
  format: 1,
  form: "line",
  x: { from: 1990, to: 2020 },
  series: [{ id: "r1", ref: "fakt:menschen/alt" }],
  marks: [],
  ...more,
});
export const FUND = chart({
  x: { from: 2025, to: 2060 },
  title: "Der Fonds",
  series: [{ id: "r1", ref: "lauf:fund", setting: setting() }],
});
