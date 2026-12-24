// Der Zeichner der Grafiken: Regeln gegen Täuschung, Platz für Beschriftungen, Bild, Tabelle und Zahlen in Sätzen. Läuft ohne Browser, denn die Zeichnung
// ist eine Liste von Formen. Mit erfundenen Reihen, die echten prüft tests/test_plattform_grafiken.py im Hauptordner.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";
import { buildMini, buildPlot, ticksFor, yearsFor } from "../../../web/static/js/plattform/grafiken/aufbau.js";
import { toFile, toMarkup } from "../../../web/static/js/plattform/grafiken/knoten.js";
import {
  AREAS,
  COLOURS,
  QUIET,
  boundaryOf,
  isMeasured,
  kindsOf,
  piecesOf,
  seriesOf,
  tickText,
  valueAt,
  valueText,
  yearText,
} from "../../../web/static/js/plattform/grafiken/reihen.js";
import { fillNumbers, lookupIn, originLine } from "../../../web/static/js/plattform/grafiken/saetze.js";
import { evenText, textWidth, wrapText } from "../../../web/static/js/plattform/grafiken/schrift.js";
import { headingsOf, rowsOf, tableFile } from "../../../web/static/js/plattform/grafiken/tabelle.js";
import { badgesOf, buildPicture, plotTexts, SHAPES } from "../../../web/static/js/plattform/grafiken/tafel.js";
import { fill } from "../../../web/static/js/plattform/texte.js";

const web = new URL("../../../web/", import.meta.url);
const texts = Object.assign(
  {},
  ...["gemeinsam", "grafiken"].map((name) => parse(readFileSync(new URL(`texts/de/plattform/${name}.yaml`, web), "utf8"))),
);
const t = (key, values) => {
  assert.ok(key in texts, `Der Text ${key} fehlt`);
  return fill(texts[key], values);
};

// ---- Erfundene Grafiken --------------------------------------------------------------------------------------------------------------------------------

/** Zufall, der bei jedem Lauf gleich ist. */
function dice(seed) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}
const span = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const invented = (x, y, more = {}) => ({
  x,
  y,
  label: "Beispielreihe",
  unit: "Beispiele",
  decimals: 1,
  kind: "computed",
  measured_to: x.at(-1),
  sources: ["Beispielamt, Beispieltabelle, beispiel.test/1."],
  as_of: "3.12.2026",
  ...more,
});
const chart = (form, from, to, series, more = {}) => ({
  content: {
    format: 1,
    form,
    title: "Wie viele Beispiele gibt es?",
    statement: "Es gibt Beispiele.",
    x: { from, to },
    series: series.map((one) => ({ ref: "fakt:beispiel/reihe", ...one.entry })),
    marks: [],
    ...more,
  },
  values: { series: Object.fromEntries(series.map(({ entry: _, ...one }, index) => [`s${index + 1}`, one])) },
});
const box = { width: 760, height: 400, size: 13.5, texts: plotTexts(t) };
const cardOf = ({ content, values }, more = {}) => ({
  content,
  values,
  measure: "Beispiele, Schweiz, 1950 bis 2025",
  reading: "Zwei heisst: Es gibt zwei Beispiele.",
  misreading: "Mehr Beispiele sind nicht besser.",
  sources: ["Beispielamt, Beispieltabelle, beispiel.test/1."],
  as_of: "3.12.2026",
  address: "openahv.test/grafiken/beispiel",
  ...more,
});

/** Alle Formen eines Baums, auch die verschachtelten. */
const flat = (items) => items.flatMap((item) => (typeof item === "object" ? [item, ...flat(item.children)] : []));
const all = (items, tag) => flat(items).filter((item) => item.tag === tag);
const lines = (plot) => all(plot.shapes, "path").filter((path) => path.attributes.fill === "none");
const points = (d) => [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);

/** Kasten eines Textes, so breit, wie ihn der Zeichner rechnet. */
function boxOf(text) {
  const { x, y, "font-size": size, "font-weight": weight, "font-family": family, "text-anchor": anchor } = text.attributes;
  const w = textWidth(text.children.join(""), size, family ? "title" : weight ? "strong" : "text");
  return { x: anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x, y: y - size * 0.75, w, h: size * 0.95, text: text.children.join("") };
}
const shownTexts = (shapes) => all(shapes, "text").filter((text) => !text.attributes["aria-hidden"]);
const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
function overlaps(shapes) {
  const boxes = shownTexts(shapes).map(boxOf);
  return boxes.flatMap((a, index) =>
    boxes
      .slice(index + 1)
      .filter((b) => hits(a, b))
      .map((b) => `«${a.text}» und «${b.text}»`),
  );
}

/** Zufällige Grafiken in jeder Form, mit Lücken, Minuswerten und Szenarien. */
function* random(count, seed = 7) {
  const roll = dice(seed);
  const pick = (list) => list[Math.floor(roll() * list.length)];
  for (let round = 0; round < count; round += 1) {
    const form = pick(["line", "line", "area", "bar", "step", "stacked", "range"]);
    const from = 1948 + Math.floor(roll() * 60);
    const to = from + 6 + Math.floor(roll() * 80);
    const size = 10 ** Math.floor(roll() * 7 - 1);
    const unit = pick(["Prozent", "Franken", "Monate", "Personen"]);
    const negative = !["stacked", "area"].includes(form) && roll() < 0.4;
    const count_ = form === "stacked" ? 2 + Math.floor(roll() * 4) : form === "range" ? 3 : form === "bar" ? 1 : 1 + Math.floor(roll() * 4);
    const boundary = roll() < 0.4 ? from + Math.floor((to - from) / 2) : to;
    const series = Array.from({ length: count_ }, (_, index) => {
      let level = size * (0.5 + roll() * 4);
      const y = span(from, to).map(() => {
        level += size * (roll() - 0.5) * 0.7;
        const value = negative ? level - size * 2 : Math.abs(level);
        return form !== "stacked" && form !== "range" && roll() < 0.05 ? null : value;
      });
      return invented(span(from, to), y, {
        label: `Beispielreihe ${"ABCDEF"[index]}`,
        short: "ABCDEF"[index],
        unit,
        measured_to: boundary,
        kind: pick(["federal", "computed"]),
        entry: form === "range" ? { role: index ? "range" : "main" } : {},
        ...(form === "step" ? { steps: true, until: to } : {}),
      });
    });
    const marks = [from, Math.round((from + to) / 2), to].slice(0, 1 + Math.floor(roll() * 3)).map((x) => ({ x }));
    yield { form, ...chart(form, from, to, series, { marks }) };
  }
}

// ---- Regeln gegen Täuschung ------------------------------------------------------------------------------------------------------------------------------

test("jede Achse enthält die Null, auch wenn alle Werte weit darüber liegen", () => {
  for (const { content, values, form } of random(300)) {
    const { scale } = buildPlot(content, values, box);
    const zero = scale.y(0);
    assert.ok(zero <= scale.bottom + 0.01 && zero >= scale.top - 0.01, `${form}: die Null liegt nicht im Bild`);
    const least = Math.min(...Object.values(values.series).flatMap((one) => one.y.filter((value) => value !== null)));
    if (least >= 0) assert.ok(Math.abs(zero - scale.bottom) < 0.01, `${form}: ohne Minuswerte liegt die Null unten`);
  }
  const high = chart("line", 2000, 2010, [invented(span(2000, 2010), span(990, 1000))]);
  assert.ok(Math.abs(buildPlot(high.content, high.values, box).scale.y(0) - (400 - 13.5 * 2.1)) < 0.01);
});

test("Balken und Flächen beginnen bei null", () => {
  for (const { content, values, form } of random(200, 11)) {
    const plot = buildPlot(content, values, box);
    const zero = plot.scale.y(0);
    if (form === "bar")
      for (const bar of all(plot.shapes, "rect").filter((rect) => rect.attributes.fill !== "#f6f7f9")) {
        const { y, height } = bar.attributes;
        assert.ok(Math.min(Math.abs(y - zero), Math.abs(y + height - zero)) < 0.7, "ein Balken schwebt");
      }
    if (form === "area")
      for (const path of all(plot.shapes, "path").filter((item) => item.attributes.opacity)) {
        const ends = points(path.attributes.d).slice(-2);
        for (const [, y] of ends) assert.ok(Math.abs(y - zero) < 0.11, "eine Fläche beginnt nicht bei null");
      }
  }
});

test("Jahre haben gleiche Abstände, und es gibt nur eine Achse", () => {
  for (const { content, values } of random(100, 3)) {
    const { scale } = buildPlot(content, values, box);
    const step = scale.x(content.x.from + 1) - scale.x(content.x.from);
    for (let year = content.x.from; year < content.x.to; year += 1) assert.ok(Math.abs(scale.x(year + 1) - scale.x(year) - step) < 1e-6);
  }
});

test("fehlt ein Jahr, bleibt eine Lücke, und ein einzelnes Jahr ist ein offener Punkt", () => {
  const x = [1948, 1950, 1955, 1960, 1961, 1962, 1975, 1976];
  const { content, values } = chart("line", 1948, 1976, [invented(x, [9, 8, 6, 4, 5, 4, 3, 3])]);
  const plot = buildPlot(content, values, box);
  assert.deepEqual(
    lines(plot).map((path) => points(path.attributes.d).length),
    [3, 2],
    "zwei Stücke: 1960 bis 1962 und 1975 bis 1976",
  );
  const open = all(plot.shapes, "circle").filter((circle) => circle.attributes.fill === "#ffffff");
  assert.equal(open.length, 3, "1948, 1950 und 1955 stehen allein");
  const year = plot.scale.x(1949) - plot.scale.x(1948);
  for (const path of lines(plot)) {
    const at = points(path.attributes.d).map(([left]) => left);
    at.slice(1).forEach((right, index) => {
      assert.ok(right - at[index] < year * 1.05, "eine Linie überspringt ein Jahr");
    });
  }
  const gone = chart("line", 2000, 2004, [invented([2000, 2001, 2002, 2003, 2004], [1, 2, null, 3, 4])]);
  assert.equal(lines(buildPlot(gone.content, gone.values, box)).length, 2, "null ist eine Lücke");
});

test("Gemessenes ist durchgezogen, alles andere gestrichelt", () => {
  const years = span(2020, 2030);
  const mixed = chart("line", 2020, 2030, [
    invented(
      years,
      years.map((year) => year - 2000),
      { measured_to: 2025, kind: "federal" },
    ),
  ]);
  const [measured, later] = lines(buildPlot(mixed.content, mixed.values, box));
  assert.equal(measured.attributes["stroke-dasharray"], undefined);
  assert.ok(later.attributes["stroke-dasharray"]);
  assert.deepEqual(points(measured.attributes.d).at(-1), points(later.attributes.d)[0], "am letzten gemessenen Jahr schliessen sie an");
  // Fehlt die Angabe, gilt nichts als gemessen. Lieber einmal zu viel gestrichelt als eine Rechnung, die wie eine Messung aussieht.
  const unknown = chart("line", 2020, 2030, [invented(years, years, { measured_to: undefined, kind: undefined })]);
  assert.ok(lines(buildPlot(unknown.content, unknown.values, box)).every((path) => path.attributes["stroke-dasharray"]));
  assert.deepEqual(
    kindsOf(unknown.content, unknown.values).map(({ kind }) => kind),
    ["computed"],
  );
});

/** Zwei Flächen aufeinander, dazu die durchgezogenen, die durchscheinenden und die gestrichelten Ränder. */
function stackOf(from, to, ys, more = {}) {
  const series = ys.map((y, index) => invented(span(from, to), y, { label: `Reihe ${"AB"[index]}`, short: "AB"[index], ...more }));
  const { content, values } = chart("stacked", from, to, series);
  const plot = buildPlot(content, values, box);
  const paths = all(plot.shapes, "path");
  return { plot, areas: paths.filter((path) => path.attributes.fill !== "none"), edges: paths.filter((path) => path.attributes.fill === "none") };
}

test("auch gestapelte Flächen zeigen, was nicht gemessen ist: durchscheinend, oben gestrichelt, mit der Grenze darüber", () => {
  const y = span(2020, 2025).map(() => 5);
  const { plot, areas, edges } = stackOf(2020, 2025, [y, y], { measured_to: 2022 });
  assert.deepEqual(
    areas.map((path) => path.attributes.opacity ?? 1),
    [1, 0.45, 1, 0.45],
  );
  assert.ok(edges.length === 2 && edges.every((path) => path.attributes["stroke-dasharray"]));
  const at = plot.scale.x(2022);
  const border = plot.shapes.findLastIndex((item) => item.tag === "line" && Math.abs(item.attributes.x1 - at) < 0.1);
  assert.ok(border > plot.shapes.findLastIndex((item) => item.tag === "path"), "die Grenze liegt unter den Flächen");
  assert.equal(stackOf(2020, 2025, [y, y]).edges.length, 0, "alles gemessen");
});

test("lauter einzelne Punkte: Jede Reihe hat ihre Form, auch ohne Farbe", () => {
  const x = [1990, 2000, 2010];
  const rows = [1, 2, 3, 4].map((step) =>
    invented(
      x,
      x.map((_, index) => step * 10 + index),
    ),
  );
  const { content, values } = chart("line", 1990, 2010, rows, { marks: [{ x: 2000 }] });
  const { shapes } = buildPlot(content, values, box);
  const outlines = all(shapes, "path").filter((path) => path.attributes.d.endsWith("Z"));
  const formOf = (path) => path.attributes.d.replace(/[^A-Z]/g, "");
  const byColour = Map.groupBy(
    outlines.filter((path) => path.attributes.fill === "#ffffff"),
    (path) => path.attributes.stroke,
  );
  assert.equal(byColour.size, 3, "drei Reihen haben eine eigene Form, die erste den Kreis");
  assert.deepEqual(
    [...byColour.values()].map((some) => new Set(some.map(formOf)).size),
    [1, 1, 1],
    "eine Reihe, eine Form",
  );
  assert.equal(new Set([...byColour.values()].map(([one]) => formOf(one))).size, 3, "keine Form zweimal");
  const filled = outlines.filter((path) => path.attributes.fill !== "#ffffff");
  assert.equal(filled.length, 3, "auch die markierten Punkte behalten ihre Form");
  const joined = chart("line", 1990, 1992, [invented([1990, 1991, 1992], [1, 2, 3]), invented([1990, 1992], [5, 6])]);
  assert.equal(
    all(buildPlot(joined.content, joined.values, box).shapes, "path").filter((path) => path.attributes.d.endsWith("Z")).length,
    0,
    "eine Linie sagt schon, wer wer ist",
  );
});

test("gerundete Teile ergeben 100 Prozent: Die Achse hört bei 100 auf", () => {
  const x = [2000, 2001];
  const { content, values } = chart("stacked", 2000, 2001, [invented(x, [60, 60.00004]), invented(x, [40, 40])]);
  const plot = buildPlot(content, values, box);
  assert.ok(Math.abs(plot.scale.y(100) - plot.scale.top) < 0.01, "sonst sähe es aus, als fehlte etwas");
});

test("fehlt in einem Stapel ein Jahr, hat er dort eine Lücke", () => {
  for (const [ys, name] of [
    [[[5, 5, null, null, 5, 5], span(1, 6)], "bei einer Reihe"],
    [
      [
        [5, 5, null, null, 5, 5],
        [2, 2, null, null, 2, 2],
      ],
      "bei allen",
    ],
  ]) {
    const { plot, areas } = stackOf(2020, 2025, ys);
    assert.equal(areas.length, 4, name);
    for (const area of areas)
      for (const [x] of points(area.attributes.d)) assert.ok(x < plot.scale.x(2021) + 0.1 || x > plot.scale.x(2024) - 0.1, `${name}: gefüllt`);
  }
});

test("eine gestapelte Reihe, die früher endet, behält ihren Namen", () => {
  const { plot } = stackOf(2000, 2025, [span(2000, 2025).map(() => 9), span(2000, 2025).map((year) => (year > 2010 ? null : 5))]);
  const named = [...shownTexts(plot.shapes).map((text) => text.children.join("")), ...plot.legend.map((entry) => entry.label)];
  assert.ok(named.some((text) => text.includes("Reihe B")));
});

test("ein einzelnes Jahr, das niemand gemessen hat, ist ein gestrichelter Punkt, und ein geschätzter Balken ist gestrichelt", () => {
  const alone = chart("line", 2020, 2040, [invented([2020, 2030, 2040], [1, 2, 3], { measured_to: 2020, kind: "federal" })]);
  const dots = all(buildPlot(alone.content, alone.values, box).shapes, "circle");
  assert.deepEqual(
    dots.map((dot) => Boolean(dot.attributes["stroke-dasharray"])),
    [false, true, true],
  );
  const guess = { from: 2020, to: 2021, kind: "estimated", short: "geschätzt" };
  const bars = chart("bar", 2020, 2023, [invented(span(2020, 2023), [1, 2, 3, 4], { breaks: [guess] })]);
  const drawn = all(buildPlot(bars.content, bars.values, box).shapes, "rect").filter((rect) => rect.attributes.fill === COLOURS[0]);
  assert.deepEqual(
    drawn.map((bar) => Boolean(bar.attributes["stroke-dasharray"])),
    [true, true, false, false],
  );
});

test("beginnt das Bild erst nach dem letzten gemessenen Jahr, liegt alles auf hellem Grund und nichts ragt hinaus", () => {
  const { content, values } = chart("line", 2030, 2040, [invented(span(2030, 2040), span(1, 11), { measured_to: 2025, kind: "federal" })]);
  const { shapes, scale } = buildPlot(content, values, box);
  const [ground] = all(shapes, "rect").filter((rect) => rect.attributes.fill === "#f6f7f9");
  assert.ok(Math.abs(ground.attributes.x - scale.left) < 0.01 && Math.abs(ground.attributes.x + ground.attributes.width - scale.right) < 0.01);
  for (const line of all(shapes, "line")) assert.ok(line.attributes.x1 >= 0 && line.attributes.x2 >= 0, "eine Linie liegt links vom Bild");
});

test("das Band zwischen zwei Reihen hat eine Lücke, wo Zahlen fehlen", () => {
  const y = [5, 5, null, null, 5, 5];
  const range = { entry: { role: "range" } };
  const { content, values } = chart("line", 2020, 2025, [
    invented(span(2020, 2025), span(3, 8)),
    invented(span(2020, 2025), y, range),
    invented(
      span(2020, 2025),
      y.map((value) => value && value + 3),
      range,
    ),
  ]);
  const plot = buildPlot(content, values, box);
  const bands = all(plot.shapes, "path").filter((path) => path.attributes.fill === "#dfe3e8");
  assert.equal(bands.length, 2);
});

test("beide Ränder eines Bands tragen ihren Namen, breit am Rand und schmal in der Legende", () => {
  const years = span(2020, 2025);
  const edge = (label, more) =>
    invented(
      years,
      years.map((year) => year - 2018 + more),
      { label, short: label, entry: { role: "range" } },
    );
  const middle = invented(
    years,
    years.map((year) => year - 2018),
    { label: "Mitte", short: "Mitte" },
  );
  const { content, values } = chart("line", 2020, 2025, [middle, edge("tief", -1), edge("hoch", 3)]);
  const wide = all(buildPlot(content, values, box).shapes, "text").map((text) => text.children.join(""));
  assert.ok(
    ["Mitte", "tief", "hoch"].every((name) => wide.some((text) => text.startsWith(name))),
    wide.join(" | "),
  );
  const long = structuredClone(values);
  for (const one of Object.values(long.series)) one.label = one.short = `${one.label}, ein sehr langer Name für ein schmales Bild`;
  const narrow = buildPlot(content, long, { ...box, width: 300 });
  assert.equal(narrow.legend.length, 3);
});

test("im Bild steht 63 und nicht 63,00", () => {
  const ages = invented(span(2020, 2025), [63, 63, 64, 64.25, 64.5, 65], { decimals: 2 });
  const { content, values } = chart("line", 2020, 2025, [ages], { marks: [{ x: 2020 }, { x: 2023 }, { x: 2025 }] });
  const said = all(buildPlot(content, values, box).shapes, "text").map((text) => text.children.join(""));
  assert.ok(
    ["2020: 63", "2023: 64,25", "2025: 65"].every((one) => said.includes(one)),
    said.join(" | "),
  );
});

test("ohne Zahlen oder mit lauter Nullen gibt es nie ein kaputtes Bild", () => {
  const years = span(2020, 2025);
  const same = (value) => years.map(() => value);
  for (const form of ["line", "area", "bar", "step", "stacked"])
    for (const [value, said] of [
      [0, null],
      [null, texts["grafik.leer"]],
      [-3, form === "stacked" ? texts["grafik.minus"] : null],
    ]) {
      const { content, values } = chart(form, 2020, 2025, [invented(years, same(value)), invented(years, same(value), { label: "B", short: "B" })]);
      const picture = buildPicture(cardOf({ content, values }), t);
      const file = toFile(picture.svg) + buildMini(content, values).shapes.map(toMarkup).join("");
      assert.ok(!/NaN|undefined|Infinity/.test(file), `${form}, ${value}: kaputte Masse`);
      const words = shownTexts(buildPlot(content, values, box).shapes).map((text) => text.children.join(""));
      if (said) assert.equal(words.join(" "), said, `${form}, ${value}`);
      else assert.ok(words.length > 4, `${form}, ${value}: keine Achse`);
    }
});

test("sehr kleine Werte bekommen verschiedene Zahlen an der Achse", () => {
  for (const most of [0.002, 4e-7, 0.03, 0.7]) {
    const { step, values } = ticksFor(0, most, 5);
    const shown = values.map((value) => tickText({ unit: "" }, value, step));
    assert.equal(new Set(shown).size, shown.length, shown.join(" "));
  }
});

test("ein sehr langer Name in der Legende bleibt im Bild", () => {
  const long = "Ausgaben der Alters- und Hinterlassenenversicherung nach geltendem Recht ".repeat(3).trim();
  const { content, values } = chart(
    "bar",
    2020,
    2025,
    ["A", "B"].map((letter) => invented(span(2020, 2025), span(1, 6), { label: `${long} ${letter}`, short: letter })),
  );
  for (const form of ["wide", "square"]) {
    const { svg, width } = buildPicture(cardOf({ content, values }), t, form);
    for (const text of shownTexts([svg]).map(boxOf)) assert.ok(text.x >= 0 && text.x + text.w <= width, `${form}: «${text.text}» ragt hinaus`);
    assert.deepEqual(overlaps(svg.children.filter((item) => item.tag !== "g")), [], form);
  }
});

test("was ein Amt selbst nur geschätzt hat, ist gestrichelt, liegt auf hellem Grund und trägt die Worte dazu", () => {
  const guess = { from: 1960, to: 1980, kind: "estimated", short: "1960 bis 1980 geschätzt" };
  const of = (breaks, more = {}) => chart("line", 1950, 2025, [invented(span(1950, 2025), span(0, 75), { breaks, ...more })]);
  const pathsOf = ({ content, values }) => {
    const { shapes, scale } = buildPlot(content, values, box);
    const lines = all(shapes, "path").map(({ attributes }) => ({
      dashed: Boolean(attributes["stroke-dasharray"]),
      years: attributes.d.match(/[\d.]+(?=,)/g).map((x) => Math.round(1950 + ((Number(x) - scale.x(1950)) / (scale.x(2025) - scale.x(1950))) * 75)),
    }));
    return { lines, shapes, scale };
  };
  const { lines, shapes, scale } = pathsOf(of([guess]));
  // Auch das Stück zwischen dem letzten geschätzten und dem ersten gezählten Jahr ist gestrichelt.
  assert.deepEqual(
    lines.map(({ dashed, years }) => [dashed, years[0], years.at(-1)]),
    [
      [false, 1950, 1959],
      [true, 1959, 1981],
      [false, 1981, 2025],
    ],
  );
  const ground = all(shapes, "rect").find(({ attributes }) => Math.abs(attributes.x - scale.x(1960)) < 1);
  assert.ok(Math.abs(ground.attributes.x + ground.attributes.width - scale.x(1980)) < 1, "der helle Grund reicht genau über diese Jahre");
  assert.ok(shownTexts(shapes).some((text) => text.children.join("") === "1960 bis 1980 geschätzt"));
  // Ohne ein paar Worte dafür sagt es nur die Seite, und die Linie bleibt, wie sie ist.
  assert.deepEqual(
    pathsOf(of([{ ...guess, short: "" }])).lines.map(({ dashed }) => dashed),
    [false],
  );
  // Schätzung links und Szenario rechts: beide Köpfe haben Platz, oder einer fehlt. Sie überdecken sich nie.
  for (const width of [300, 420, 760]) {
    const both = of([guess], { measured_to: 1990 });
    assert.deepEqual(overlaps(buildPlot(both.content, both.values, { ...box, width }).shapes), [], `${width}`);
  }
});

test("jede gestapelte Fläche führt mit einer Linie zu ihrem Namen, auch eine, die vor dem rechten Rand endet", () => {
  const years = span(1950, 2025);
  const of = (label, value) => invented(years, years.map(value), { label, unit: "Prozent" });
  const { content, values } = chart("stacked", 1950, 2025, [
    of("Gross", () => 70),
    of("Klein", () => 2),
    of("Winzig", () => 1),
    of("Früher", (year) => (year < 2008 ? 12 : 0)),
  ]);
  const { shapes, scale, legend } = buildPlot(content, values, { ...box, width: 900, height: 320 });
  const at = (text) => shownTexts(shapes).find((one) => one.children.join("").startsWith(text))?.attributes;
  const lines = all(shapes, "line").map(({ attributes }) => attributes);
  let floor = 0;
  for (const [name, value] of [
    ["Gross", 70],
    ["Klein", 2],
    ["Winzig", 1],
  ]) {
    const middle = scale.y(floor + value / 2);
    const line = lines.find(({ x1, y1 }) => Math.abs(x1 - scale.right) < 0.5 && Math.abs(y1 - middle) < 0.5);
    assert.ok(line, `${name}: keine Linie von der Mitte der Fläche`);
    assert.ok(Math.abs(line.y2 - at(name).y) < 8 && line.x2 < at(name).x, `${name}: die Linie endet nicht beim Namen`);
    floor += value;
  }
  // «Früher» liegt am rechten Rand bei null. Der Name steht darum über der Fläche, die Linie reicht in sie hinein.
  assert.ok(at("Früher").y < scale.top && !at("Früher 0"), "der Name steht über dem Stapel, ohne Wert");
  const down = lines.find(({ x1, x2, y1 }) => x1 === x2 && y1 < scale.top && x1 > at("Früher").x);
  assert.ok(down.y2 > scale.y(85) && down.y2 < scale.y(73), "die Linie endet in der Fläche");
  assert.deepEqual(legend, []);
});

test("der Wert des letzten Balkens steht rechts neben ihm und nie über dem Balken davor", () => {
  const { content, values } = chart(
    "bar",
    1964,
    2025,
    [
      invented(
        span(1964, 2025),
        span(1964, 2025).map((year) => (year === 2025 ? 3 : 6)),
        { unit: "Prozent" },
      ),
    ],
    {
      marks: [{ x: 2025 }],
    },
  );
  const { shapes, scale, lost } = buildPlot(content, values, { ...box, width: 760 });
  const text = shownTexts(shapes).find((one) => one.children.join("").startsWith("2025: "));
  assert.deepEqual(lost, []);
  assert.ok(boxOf(text).x > scale.x(2025) + scale.band * 0.4, "der Wert steht neben dem Balken");
  assert.ok(Math.abs(text.attributes.y - scale.y(3)) < 12, "auf der Höhe des Balkens");
});

test("was nach dem letzten gemessenen Jahr kommt, ist nie ein Fakt, auch wenn die Reihe es behauptet", () => {
  const { content, values } = chart("line", 2000, 2020, [invented(span(2000, 2020), span(0, 20), { measured_to: 2010, kind: "fact" })]);
  assert.deepEqual(
    badgesOf(content, values, t).map(([, text]) => text),
    ["Fakt bis 2010", "Rechnung ab 2011"],
  );
});

test("das Etikett entsteht aus den Daten und sagt, ab wann etwas Szenario oder Rechnung ist", () => {
  const years = span(2020, 2030);
  const both = chart("line", 2020, 2030, [invented(years, years, { measured_to: 2025, kind: "federal" })]);
  assert.deepEqual(badgesOf(both.content, both.values, t), [
    ["fact", "Fakt bis 2025"],
    ["federal", "Szenario des Bundes ab 2026"],
  ]);
  const past = chart("line", 2020, 2025, [invented(years, years, { measured_to: 2025, kind: "federal" })]);
  assert.deepEqual(badgesOf(past.content, past.values, t), [["fact", "Fakt"]], "gezeigt wird nur Gemessenes");
  assert.deepEqual(badgesOf(past.content, past.values, t, "Beispielperson A")[0], ["opinion", "Deutung von Beispielperson A"]);
});

// ---- Achsen, Farben, Platz ---------------------------------------------------------------------------------------------------------------------------------

test("die Achse hat runde Werte, Monate zählen in Zwölfern", () => {
  assert.deepEqual(ticksFor(0, 6.05, 4).values, [0, 2, 4, 6, 8]);
  assert.deepEqual(ticksFor(0, 100, 5).values, [0, 20, 40, 60, 80, 100]);
  assert.deepEqual(ticksFor(-8.8, 5, 5).values, [-10, -5, 0, 5]);
  assert.deepEqual(ticksFor(0, 92, 5, "Monate").values, [0, 24, 48, 72, 96]);
  assert.deepEqual(ticksFor(0, 0.7, 4).values, [0, 0.2, 0.4, 0.6, 0.8]);
  for (const { content, values } of random(200, 5)) {
    const { scale } = buildPlot(content, values, box);
    for (const one of Object.values(values.series))
      for (const value of one.y)
        if (value !== null && content.form !== "stacked") assert.ok(scale.y(value) >= scale.top - 0.01, "ein Wert liegt über dem Bild");
  }
});

test("an der Achse stehen runde Jahre und immer das letzte, und sie berühren sich nie", () => {
  assert.deepEqual(yearsFor(1948, 2025, 700, 13.5), [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020, 2025]);
  assert.deepEqual(yearsFor(1948, 2025, 255, 12.5), [1960, 1980, 2000, 2025], "2020 weicht, sonst stiesse es an 2025");
  assert.deepEqual(yearsFor(1950, 2020, 700, 13.5), [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]);
  const roll = dice(11);
  for (let round = 0; round < 500; round += 1) {
    const from = 1900 + Math.floor(roll() * 100);
    const to = from + 3 + Math.floor(roll() * 120);
    const [width, size] = [180 + roll() * 1200, 11 + roll() * 11];
    const years = yearsFor(from, to, width, size);
    assert.equal(years.at(-1), to);
    for (const [index, year] of years.slice(1).entries())
      assert.ok(
        ((year - years[index]) / (to - from)) * width > textWidth("2000", size),
        `${from} bis ${to}, ${Math.round(width)}: ${years.join(" ")}`,
      );
  }
});

test("eine Vergleichslinie ist grau und dünner, und sie trägt ihren Namen und ihren Wert wie die anderen", () => {
  const { content, values } = chart(
    "line",
    2000,
    2020,
    [invented(span(2000, 2020), span(0, 20)), invented(span(2000, 2020), span(20, 40), { label: "Zum Vergleich", entry: { role: "quiet" } })],
    { marks: [{ x: 2020 }] },
  );
  const { shapes, scale, series } = buildPlot(content, values, box);
  assert.deepEqual(
    series.map((one) => one.colour),
    [COLOURS[0], QUIET],
  );
  const widths = Object.fromEntries(all(shapes, "path").map(({ attributes }) => [attributes.stroke, attributes["stroke-width"]]));
  assert.ok(widths[QUIET] < widths[COLOURS[0]]);
  const beside = shownTexts(shapes)
    .filter((text) => text.attributes.x > scale.right)
    .map((text) => text.children.join(""));
  assert.deepEqual(beside.sort(), ["Beispielreihe 20,0", "Zum Vergleich 40,0"]);
});

test("eine Reihe behält ihre Farbe, wenn eine andere wegfällt", () => {
  const { content, values } = chart("line", 2000, 2010, [
    invented(span(2000, 2010), span(0, 10)),
    invented([1990], [1]),
    invented(span(2000, 2010), span(5, 15)),
  ]);
  assert.deepEqual(
    seriesOf(content, values).map((one) => one.colour),
    COLOURS.slice(0, 3),
  );
});

test("Beschriftungen überdecken sich nicht und laufen nicht hinaus, in keiner Form und keiner Breite", () => {
  for (const width of [300, 420, 760, 1100])
    for (const { content, values, form } of random(120, width)) {
      const size = width < 520 ? 12.5 : 13.5;
      const plot = buildPlot(content, values, { ...box, width, height: Math.max(230, width / 2), size, notes: width >= 520 });
      const name = `${form}, ${width} Pixel, ${content.x.from} bis ${content.x.to}`;
      assert.deepEqual(overlaps(plot.shapes), [], name);
      for (const one of shownTexts(plot.shapes).map(boxOf)) assert.ok(one.x > -1 && one.x + one.w < width + 1, `${name}: «${one.text}» läuft hinaus`);
    }
});

test("ein Text wird nie breiter als gerechnet, und der Umbruch hält sich daran", () => {
  assert.ok(textWidth("mmm", 10) > textWidth("iii", 10));
  const text = "Der stabile Anteil seit 1995 sagt nichts über die Zukunft, denn die Babyboomer gehen erst jetzt in Rente.";
  const list = wrapText(text, 300, 16);
  assert.ok(list.length > 1 && list.every((line) => textWidth(line, 16) <= 300));
  assert.equal(list.join(" "), text);
  assert.equal(wrapText("1,8\u00a0Milliarden", 10, 16).length, 1, "ein geschützter Abstand trennt nicht");
  const title = "Wie viele Personen im Erwerbsalter kommen auf eine Person ab 65?";
  const even = evenText(title, textWidth(title, 30, "title") - 20, 30, "title", { always: true });
  assert.equal(even.join(" "), title);
  assert.equal(even.length, 2);
  assert.ok(textWidth(even[1], 30, "title") > textWidth(even[0], 30, "title") * 0.6, "auf der letzten Zeile steht nicht nur ein Wort");
});

test("links der Grenze «gemessen bis» liegt nie etwas Gerechnetes, auch wenn die Reihen verschieden weit gemessen sind", () => {
  const two = chart("line", 2000, 2020, [
    invented(span(2000, 2020), span(0, 20), { measured_to: 2015 }),
    invented(span(2000, 2020), span(10, 30), { measured_to: 2010, label: "Andere" }),
  ]);
  const found = shownTexts(buildPlot(two.content, two.values, box).shapes).map((text) => text.children.join(""));
  assert.ok(found.includes("gemessen bis 2010"), found.join(" | "));
  assert.deepEqual(
    badgesOf(two.content, two.values, t).map(([, text]) => text),
    ["Fakt bis 2015", "Rechnung ab 2011"],
  );
  const roll = dice(5);
  for (const { content, values } of random(120, 31)) {
    for (const one of Object.values(values.series)) if (roll() < 0.5) one.measured_to -= 1 + Math.floor(roll() * 9);
    const series = seriesOf(content, values);
    const boundary = boundaryOf(series);
    for (const one of series)
      for (const [year] of one.points)
        assert.ok(isMeasured(one, year) || (boundary !== null && year > boundary), `${year} ist gerechnet und liegt links von ${boundary}`);
  }
});

// ---- Bild -------------------------------------------------------------------------------------------------------------------------------------------------

test("die Angaben in der Bilddatei nennen Quelle, Tag und Recht, und bei einer fremden Grafik nie OpenAHV", () => {
  const invention = chart("line", 2000, 2010, [invented(span(2000, 2010), span(0, 10))]);
  const own = toFile(buildPicture(cardOf(invention, { as_of: "24.12.2026 und 3.12.2026" }), t).svg);
  assert.match(own, /<dc:creator>OpenAHV<\/dc:creator>/);
  assert.match(own, /<dc:date>2026-12-24<\/dc:date>/);
  assert.match(own, /<dc:rights>Grafik von OpenAHV, einem unabhängigen Projekt und keiner Stelle des Bundes\. Frei verwendbar/);
  assert.match(own, /cc:license rdf:resource="https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/"/);
  const foreign = toFile(buildPicture(cardOf(invention, { author: "Beispielperson A", as_of: null }), t).svg);
  assert.match(foreign, /<dc:creator>Beispielperson A<\/dc:creator>/);
  assert.match(foreign, /<dc:rights>Auswahl und Titel stammen von Beispielperson A, nicht von OpenAHV<\/dc:rights>/);
  assert.doesNotMatch(foreign, /cc:license|dc:date|CC BY|[Ff]rei verwendbar|abgerufen/);
});

test("ein Amt steht beim ersten Mal mit ganzem Namen da, danach mit der Abkürzung", () => {
  assert.equal(originLine(["BFS, Tabelle A, statistik.test/1."], t), "Quelle: Bundesamt für Statistik (BFS), Tabelle A, statistik.test/1.");
  assert.equal(
    originLine(["BFS, Tabelle A, Daten vom BSV, a.test/1.", "BFS, Tabelle B, b.test/2.", "BSV, Tabelle C, bsv.test/3."], t),
    "Quellen: Bundesamt für Statistik (BFS), Tabelle A, Daten vom Bundesamt für Sozialversicherungen (BSV), a.test/1. BFS, Tabelle B, b.test/2. BSV, Tabelle C, bsv.test/3.",
  );
});

test("in jedem Bild stehen Etikett, Titel, Satz, Lesehilfe, Quelle, Stand, Erlaubnis und Adresse", () => {
  for (const form of Object.keys(SHAPES))
    for (const invention of random(60, 21)) {
      const { svg, width, height } = buildPicture(cardOf(invention), t, form);
      const found = shownTexts(svg.children).map((item) => item.children.join(""));
      const text = found.join(" ").replaceAll("\u00a0", " ");
      for (const part of [
        "Wie viele Beispiele gibt es?",
        "Es gibt Beispiele.",
        "Zwei heisst",
        "nicht besser",
        "beispiel.test/1",
        "3.12.2026",
        "CC BY 4.0",
        "ein unabhängiges Projekt, keine Stelle des Bundes",
        "openahv.test/grafiken/beispiel",
      ])
        assert.ok(text.includes(part), `${form}: «${part}» fehlt im Bild`);
      assert.ok(
        badgesOf(invention.content, invention.values, t).every(([, name]) => found.includes(name)),
        `${form}: das Etikett fehlt`,
      );
      const plot = all(svg.children, "g").at(-1);
      assert.deepEqual(overlaps(svg.children.filter((item) => item !== plot)), [], form);
      for (const one of shownTexts(svg.children.filter((item) => item !== plot)).map(boxOf))
        assert.ok(one.x >= 0 && one.x + one.w <= width && one.y >= 0 && one.y + one.h <= height, `${form}: «${one.text}» läuft hinaus`);
    }
});

test("eine Grafik von jemand anderem sagt das im Bild und trägt das Zeichen von OpenAHV nicht", () => {
  const [invention] = random(1);
  const markup = toMarkup(buildPicture(cardOf(invention, { author: "Beispielperson A" }), t).svg);
  assert.ok(markup.includes("Auswahl und Titel stammen von Beispielperson A, nicht von OpenAHV"));
  assert.ok(markup.includes("Deutung von Beispielperson A"));
  const shown = shownTexts(buildPicture(cardOf(invention, { author: "Beispielperson A" }), t).svg.children).map((item) => item.children.join(""));
  assert.ok(!shown.includes("OpenAHV"), "das Zeichen steht sonst oben rechts");
});

test("auch ein sehr langer Name überdeckt unten im Bild nichts", () => {
  const author = "Beispielperson mit einem sehr langen Namen, der kaum auf eine Zeile passt, und Doppelname-Zusatz";
  for (const form of Object.keys(SHAPES)) {
    const { svg, width } = buildPicture(cardOf(chart("line", 2000, 2010, [invented(span(2000, 2010), span(0, 10))]), { author }), t, form);
    const outside = svg.children.filter((item) => item !== all(svg.children, "g").at(-1));
    const found = shownTexts(outside);
    assert.deepEqual(overlaps(outside), [], form);
    assert.ok(
      found
        .map((text) => text.children.join(""))
        .join(" ")
        .includes(`Auswahl und Titel stammen von ${author}, nicht von OpenAHV`),
      form,
    );
    for (const one of found.map(boxOf)) assert.ok(one.x + one.w <= width, `${form}: «${one.text}» läuft hinaus`);
  }
});

test("fremder Text bleibt Text, auch in der Datei", () => {
  const [invention] = random(1);
  const evil = "<script>alert(1)</script> \"&'";
  const file = toFile(buildPicture(cardOf({ content: { ...invention.content, title: evil }, values: invention.values }, { author: evil }), t).svg);
  assert.ok(!file.includes("<script"));
  assert.ok(file.includes("&lt;script&gt;"));
  assert.ok(!/ (?:style|on\w+|href)=/.test(file), "keine Attribute, die die Seite sperrt oder die etwas laden");
  assert.match(file, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
});

test("die kleine Fassung hat keine Zahlen und ragt nicht hinaus", () => {
  for (const { content, values } of random(80, 9)) {
    const { shapes, width, height } = buildMini(content, values);
    assert.equal(all(shapes, "text").length, 0);
    for (const path of all(shapes, "path"))
      for (const [x, y] of points(path.attributes.d)) assert.ok(x >= -0.1 && x <= width + 0.1 && y >= -0.1 && y <= height + 0.1);
  }
});

// ---- Zahlen in Sätzen und Tabelle ----------------------------------------------------------------------------------------------------------------------------

test("Marken in Sätzen werden zu Zahlen, und eine unbekannte ist ein Fehler", () => {
  const { content, values } = chart("line", 1948, 2025, [
    invented([1948, 2025], [9.6998, 2.339]),
    invented([1998, 2025], [-8.8, 107593.4], { decimals: 0 }),
  ]);
  const lookup = lookupIn(content, values, { names: { zahlende: "s1", ergebnis: "s2" }, numbers: { jahre: 26 } });
  assert.equal(fillNumbers("{zahlende@1948} und {1@2025}", lookup), "9,7 und 2,3");
  assert.equal(fillNumbers("Auf zehn kommen {zahlende@2025*10|0}.", lookup), "Auf zehn kommen 23.");
  assert.equal(fillNumbers("{ergebnis@1998|1|abs}, {ergebnis@2025}, {ergebnis@2025/1000|1}", lookup), "8,8, 107’593, 107,6");
  assert.equal(fillNumbers("{ergebnis@1998|1}", lookup), "−8,8", "ein echtes Minuszeichen");
  assert.equal(fillNumbers("In {jahre} Jahren", lookup), "In 26\u00a0Jahren", "Zahl und Einheit bleiben auf einer Zeile");
  for (const wrong of ["{zahlende@1949}", "{unbekannt@2025}", "{3@2025}", "{wort}"])
    assert.throws(() => fillNumbers(wrong, lookup), /keine Zahl/, wrong);
});

test("bei Stufen gilt ein Wert, bis der nächste kommt", () => {
  const { content, values } = chart("step", 1948, 2026, [invented([1948, 1969, 1975.5, 2020], [4, 5.2, 8.4, 8.7], { steps: true, until: 2026 })]);
  const [series] = seriesOf(content, values);
  assert.deepEqual(
    [1968, 1969, 1975, 1976, 2026].map((year) => valueAt(series, year, "step")),
    [4, 5.2, 5.2, 8.4, 8.7],
  );
  const [path] = lines(buildPlot(content, values, box));
  const corners = points(path.attributes.d);
  corners.slice(1).forEach(([x, y], index) => {
    assert.ok(Math.abs(x - corners[index][0]) < 0.11 || Math.abs(y - corners[index][1]) < 0.11, "eine Stufe ist nie schräg");
  });
  // Beginnt das Bild mitten in einer Stufe, steht ihr Wert schon am linken Rand.
  const late = chart("step", 2000, 2026, [invented([1948, 1975.5, 2020], [4, 8.4, 8.7], { steps: true, until: 2026 })]);
  const plot = buildPlot(late.content, late.values, box);
  assert.ok(Math.abs(points(lines(plot)[0].attributes.d)[0][0] - plot.scale.x(2000)) < 0.11);
  assert.equal(yearText(1975.5), "Juli 1975");
  assert.deepEqual(piecesOf([], "step"), []);
});

test("in der Tabelle heissen die Reihen wie im Bild, und eine leere Einheit lässt keine Klammer zurück", () => {
  const { content, values } = chart("line", 2020, 2021, [invented([2020, 2021], [1, 2], { unit: "", entry: { label: "Eigener Name" } })]);
  assert.deepEqual(headingsOf(content, values, t), ["Jahr", "Eigener Name"]);
  assert.match(tableFile(cardOf({ content, values }), t), /^\ufeffJahr;Eigener Name\r\n/);
});

test("die Tabelle öffnet in Excel richtig: Zeichen für Umlaute, Strichpunkte, Dezimalpunkte, keine Formeln", () => {
  const { content, values } = chart(
    "line",
    1950,
    1952,
    [invented([1950, 1952], [1.23456789012345, -2], { label: "Müller; «Übriges»", unit: "Franken" })],
    {
      title: "=1+1",
    },
  );
  const file = tableFile(cardOf({ content, values }), t, { inputs: [{ label: "Eingabe (Personen)", x: [1950, 1951], y: [1000000, 0.1 + 0.2] }] });
  assert.equal(file.charCodeAt(0), 0xfeff, "ohne dieses Zeichen liest Excel die Umlaute falsch");
  const rows = file.slice(1).split("\r\n");
  assert.equal(rows[0], 'Jahr;"Müller; «Übriges» (Franken)";Eingabe (Personen)');
  assert.deepEqual(rows.slice(1, 5), ["1950;1.23456789;1000000", "1951;;0.3", "1952;-2;", ""]);
  assert.ok(!/(?:^|;)"?[=+@]/m.test(file), "nichts beginnt wie eine Formel");
  assert.ok(file.includes("Frage; =1+1\r\n"), "und es geht kein Zeichen verloren");
  for (const [title, cell] of [
    ["-5 Prozent", "−5 Prozent"],
    ["+5; oder mehr", '" +5; oder mehr"'],
    ["@alle", " @alle"],
    ["\t=1+1", " =1+1"],
  ])
    assert.ok(tableFile(cardOf({ content: { ...content, title }, values }), t).includes(`Frage;${cell}\r\n`), title);
  const steps = chart("step", 1970, 1980, [invented([1973, 1975.5], [7.8, 8.4], { steps: true, until: 1980 })]);
  assert.match(tableFile(cardOf(steps), t), /\r\n1973;7\.8\r\n1975 \(Juli\);8\.4\r\n/, "«Juli 1975» hielte Excel für ein Datum");
  assert.ok(file.includes("Quelle;Beispielamt") && file.includes("Adresse;https://openahv.test/grafiken/beispiel"));
  assert.deepEqual(rowsOf(content, values), [
    ["1952", "−2,0"],
    ["1950", "1,2"],
  ]);
  assert.deepEqual(headingsOf(content, values, t), ["Jahr", "Müller; «Übriges» (Franken)"]);
  assert.equal(valueText({ unit: "Prozent", decimals: 1 }, 6.05, { words: true }), "6,0\u00a0%");
});

test("liegen zwei Reihen in einem Punkt aufeinander, steht ihr Wert nur einmal da", () => {
  const same = chart("line", 2000, 2010, [invented(span(2000, 2010), span(0, 10)), invented([2010], [10], { label: "Andere" })], {
    marks: [{ x: 2010 }],
  });
  const other = chart("line", 2000, 2010, [invented(span(2000, 2010), span(0, 10)), invented([2010], [4], { label: "Andere" })], {
    marks: [{ x: 2010 }],
  });
  for (const width of [320, 760]) {
    const told = ({ content, values }) => shownTexts(buildPlot(content, values, { ...box, width }).shapes).map((text) => text.children.join(""));
    const ending = (texts_, value) => texts_.filter((text) => text.endsWith(value)).length;
    assert.equal(told(same).filter((text) => text.startsWith("2010:")).length <= 1, true, told(same).join(" | "));
    assert.ok(ending(told(same), "10,0") >= 1, `${width}: ${told(same).join(" | ")}`);
    assert.ok(ending(told(other), "10,0") >= 1 && ending(told(other), "4,0") >= 1, `${width}: ${told(other).join(" | ")}`);
  }
});

test("ein Wert steht nie bei der falschen Linie", () => {
  let seen = 0;
  for (const width of [300, 420, 760])
    for (const { content, values, form } of random(200, width + 1)) {
      if (!["line", "area", "step"].includes(form)) continue;
      const { shapes, scale, series } = buildPlot(content, values, { ...box, width, height: Math.max(230, width / 2), size: 12.5, notes: false });
      const main = series.filter((one) => one.points.length);
      if (main.length < 2) continue;
      for (const text of shownTexts(shapes)) {
        const [, year, rest] = text.children.join("").match(/^(\d{4}): (.+)$/) ?? [];
        if (!year) continue;
        const there = main.map((one) => [one, valueAt(one, Number(year), form)]).filter(([, value]) => value !== null);
        const own = there.filter(([one, value]) => rest.endsWith(valueText(one, value)));
        if (there.length < 2 || own.length !== 1 || /^[A-F] /.test(rest)) continue; // nennt sie den Namen, ist sie immer eindeutig
        const { y, h } = boxOf(text);
        const at = scale.y(own[0][1]);
        const all = there.map(([, value]) => value);
        if (own[0][1] === Math.max(...all))
          assert.ok(y + h * 0.5 < at, `${form}, ${width}: «${year}: ${rest}» gehört zur obersten Linie und steht darunter`);
        if (own[0][1] === Math.min(...all))
          assert.ok(y + h * 0.5 > at, `${form}, ${width}: «${year}: ${rest}» gehört zur untersten Linie und steht darüber`);
        seen += 1;
      }
    }
  assert.ok(seen > 200, `nur ${seen} Beschriftungen geprüft`);
});

/** Relative Helligkeit einer Farbe nach WCAG, dazu das Verhältnis zweier Farben. */
function lightness(colour) {
  const [r, g, b] = [1, 3, 5]
    .map((at) => Number.parseInt(colour.slice(at, at + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [low, high] = [lightness(a), lightness(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

test("Farben: auf Weiss gut sichtbar, gestapelte Nachbarn auch in Grau verschieden, jede auf der Seite bekannt", () => {
  const css = readFileSync(new URL("static/css/plattform/grafiken.css", web), "utf8");
  for (const colour of [...COLOURS, ...AREAS, QUIET]) {
    assert.ok(contrast(colour, "#ffffff") >= 3, `${colour} ist auf Weiss zu blass`);
    assert.ok(css.includes(`.gf-c-${colour.slice(1)} { background: ${colour}; }`), `${colour} fehlt in grafiken.css`);
  }
  // Fehlt eine Fläche in einem Jahr, liegt auch die übernächste daneben.
  for (const [index, colour] of AREAS.entries())
    for (const next of AREAS.slice(index + 1, index + 3)) assert.ok(contrast(colour, next) >= 1.45, `${colour} und ${next} sind in Grau fast gleich`);
});

test("jede Reihe ist auch ohne Farbe erkennbar: am Rand ihr Name, oder am Rand und in der Legende dasselbe Zeichen", () => {
  let keyed = 0;
  for (const width of [300, 340, 420, 620, 900])
    for (const { content, values, form } of random(150, width)) {
      if (["bar", "range"].includes(form)) continue;
      if (width < 400)
        for (const [index, one] of Object.values(values.series).entries()) one.short = `Beispielreihe mit langem Namen ${"ABCDEF"[index]}`;
      const { shapes, scale, series, legend } = buildPlot(content, values, {
        ...box,
        width,
        height: Math.max(230, width / 2),
        size: 12.5,
        notes: false,
      });
      if (series.length < 2) continue;
      const nearEnd = content.x.to - (content.x.to - content.x.from) * 0.02;
      const beside = shownTexts(shapes).filter(
        (text) => text.attributes.x > scale.right && text.attributes["font-weight"] && text.attributes["text-anchor"] !== "middle",
      );
      const words = beside.map((text) => text.children.join(""));
      for (const one of series.filter(({ points: own }) => own.length && own.at(-1)[0] >= nearEnd)) {
        const named = words.some((word) => word.startsWith(one.label) || word.startsWith(one.short));
        const entry = legend.find(({ label: text }) => text.includes(one.label))?.label;
        const key = words.find((word) => entry === `${one.label} ${word}` || entry === `${word} ${one.label}`);
        if (!named) keyed += 1;
        const seen = `Rand: ${words.join(" | ")}. Legende: ${legend.map((item) => item.label).join(" | ")}`;
        assert.ok(named || key, `${form}, ${width}: «${one.label}» erkennt man nur an der Farbe. ${seen}`);
      }
      assert.equal(new Set(words).size, words.length, `${form}, ${width}: am Rand steht zweimal dasselbe: ${words.join(" | ")}`);
    }
  assert.ok(keyed > 50, `nur ${keyed} Fälle ohne Platz für Namen`);
});

test("steht am Rand nur ein Name oder eine Nummer, steht der markierte letzte Wert beim Punkt", () => {
  const long = (letter, y) => invented(span(2000, 2010), y, { label: `Beispielreihe mit sehr langem Namen ${letter}`, unit: "Prozent" });
  const { content, values } = chart("line", 2000, 2010, [long("A", span(10, 20)), long("B", span(0, 10))], { marks: [{ x: 2010, series: 1 }] });
  for (const width of [320, 700]) {
    const words = shownTexts(buildPlot(content, values, { ...box, width }).shapes).map((text) => text.children.join(""));
    assert.ok(
      words.some((word) => word.endsWith("20,0\u00a0%")),
      `${width}: ${words.join(" | ")}`,
    );
  }
});

test("ein markierter Punkt steht nur da, wo auch sein Wert Platz hat, und der Zeichner nennt die Werte ohne Platz", () => {
  const { content, values } = chart("line", 1960, 2025, [invented(span(1960, 2025), span(0, 65))], { marks: span(1960, 2025).map((x) => ({ x })) });
  for (const width of [320, 700]) {
    const { shapes, lost } = buildPlot(content, values, { ...box, width });
    const dots = shapes.filter((entry) => entry.tag === "circle").length;
    const told = shownTexts(shapes).filter((text) => /^\d{4}: /.test(text.children.join(""))).length;
    assert.ok(lost.length > 0 && told > 3, `${width}: ${told} Werte, ${lost.length} ohne Platz`);
    assert.equal(dots, told, `${width}: Punkte und Werte`);
    assert.equal(told + lost.length, 66);
  }
});

test("am schmalen Rand stehen die Werte, und die Namen stehen in der Legende", () => {
  const long = (label, y) => invented(span(2000, 2010), y, { label, unit: "Prozent" });
  const { content, values } = chart(
    "line",
    2000,
    2010,
    [long("Löhne in der ganzen Schweiz", span(10, 20)), long("Mindestrente der Versicherung", span(0, 10))],
    { marks: [{ x: 2010 }] },
  );
  const plot = buildPlot(content, values, { ...box, width: 320 });
  assert.deepEqual(
    plot.legend.map((entry) => entry.label),
    ["Löhne in der ganzen Schweiz 20,0\u00a0%", "Mindestrente der Versicherung 10,0\u00a0%"],
  );
  const texts_ = shownTexts(plot.shapes).map((text) => text.children.join(""));
  assert.ok(texts_.includes("20,0\u00a0%") && texts_.includes("10,0\u00a0%"));
});
