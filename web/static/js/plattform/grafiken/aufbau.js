// Baut die Fläche einer Grafik: Achsen, Linien, Balken, Flächen und Beschriftungen. Ohne Seite und ohne Browser, darum gilt dieselbe Zeichnung auf
// der Seite, auf einer Karte, auf einer Folie und im Bild zum Herunterladen.
//
// Regeln gegen Täuschung, fest eingebaut und nicht abschaltbar:
//   · Es gibt eine y-Achse, und sie beginnt bei null.
//   · Jahre haben gleiche Abstände.
//   · Fehlt ein Jahr, bleibt eine Lücke. Ein einzelnes Jahr ist ein offener Punkt.
//   · Gemessenes ist durchgezogen, alles andere gestrichelt. Das gilt auch für Jahre, die ein Amt selbst nur geschätzt hat.

import { around, boardFor, spread } from "./platz.js";
import {
  boundaryOf,
  guessesOf,
  isGuessed,
  isMeasured,
  kindsOf,
  piecesOf,
  seriesOf,
  tickText,
  undrawable,
  valueAt,
  valueText,
  yearText,
} from "./reihen.js";
import { FONTS, textWidth, wrapText } from "./schrift.js";
import { shape } from "./knoten.js";

export const INK = { ink: "#1d2430", soft: "#4b5563", grid: "#e4e7eb", axis: "#8b93a1", ground: "#ffffff", later: "#f6f7f9" };
const LESS = "#c2410c"; // Balken unter null
const ROW = 1.28; // Zeilenhöhe im Verhältnis zur Schrift

/** Text mit hellem Rand, damit er auch auf einer Linie lesbar bleibt. Der Rand ist ein zweiter Text, weil PowerPoint «paint-order» nicht kennt. */
export function label(x, y, text, size, { strong = false, colour = INK.soft, anchor = "start", halo = false, face = "text" } = {}) {
  const look = { x, y, "font-size": size, "font-weight": strong || face === "title" ? (face === "title" ? 700 : 600) : null, "text-anchor": anchor };
  if (face === "title") look["font-family"] = FONTS.title;
  const ground = halo
    ? shape(
        "text",
        { ...look, fill: INK.ground, stroke: INK.ground, "stroke-width": size * 0.3, "stroke-linejoin": "round", "aria-hidden": "true" },
        text,
      )
    : null;
  return [ground, shape("text", { ...look, fill: colour }, text)];
}

// ---- Achsen -----------------------------------------------------------------------------------------------------------------------------------------

const DECIMAL_STEPS = [1, 2, 5, 10];
const QUARTERS = [1, 2, 2.5, 5, 10]; // 25 oder 250 liest sich gut, 2,5 nicht
const MONTH_STEPS = [1, 2, 3, 6, 12];
const monthStep = (raw) => MONTH_STEPS.find((one) => one >= raw) ?? 12 * 2 ** Math.ceil(Math.log2(raw / 12)); // 24, 48, 96, …

/** Runde Werte an der Achse, die den ganzen Bereich abdecken. Monate zählen in Zwölfern. */
export function ticksFor(low, most, wanted, unit = "") {
  const high = most === low ? low + 1 : most; // ist alles null, hat die Achse trotzdem eine Höhe
  const raw = ((high - low) / wanted) * 0.8; // lieber eine Linie mehr als eine halb leere Fläche
  const power = 10 ** Math.floor(Math.log10(raw));
  const steps = power >= 10 ? QUARTERS : DECIMAL_STEPS;
  const step = unit === "Monate" ? monthStep(raw) : steps.map((one) => one * power).find((one) => one >= raw - 1e-12);
  const values = [];
  for (let count = Math.floor(low / step + 1e-9); count * step < high + step * (1 - 1e-9); count += 1)
    values.push(Number((count * step).toPrecision(12)));
  return { step, values };
}

/** Jahre an der Achse: runde Jahre in gleichen Schritten, so viele, wie nebeneinander Platz haben. Dazu immer das letzte, denn dort steht der neuste Wert. */
export function yearsFor(from, to, width, size) {
  const word = textWidth("2000", size);
  const step = [1, 2, 5, 10, 20, 25, 50].find((one) => ((to - from) / one) * (word + size * 1.5) <= width) ?? 100;
  const years = [];
  for (let year = Math.ceil(from / step) * step; year <= to; year += step) years.push(year);
  if (years.at(-1) !== to && ((to - years.at(-1)) / (to - from)) * width < word + size * 0.7) years.pop();
  if (years.at(-1) !== to) years.push(to);
  return years;
}

function extentOf(series, form) {
  const main = series.flatMap((one) => one.points.map(([, value]) => value));
  const guides = series.flatMap((one) => (one.guide ? [one.guide.y] : []));
  if (form === "stacked") {
    const sums = new Map();
    for (const one of series) for (const [year, value] of one.points) sums.set(year, (sums.get(year) ?? 0) + value);
    return [0, Number(Math.max(...sums.values(), ...guides).toPrecision(6))]; // gerundete Teile ergeben zusammen 100,00004, und das ist 100
  }
  return [Math.min(0, ...main, ...guides), Math.max(0, ...main, ...guides)];
}

// ---- Linien und Flächen -----------------------------------------------------------------------------------------------------------------------------

const pathOf = (points) => points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");

const isSolid = (series, year) => isMeasured(series, year) && !isGuessed(series, year);
const dashes = (size) => `${(size * 0.5).toFixed(1)} ${(size * 0.36).toFixed(1)}`;

/** Teilt ein Stück dort, wo das Gemessene beginnt oder aufhört. Durchgezogen ist nur, was zwischen zwei gemessenen Jahren liegt. */
function byOrigin(piece, series) {
  if (piece.length === 1) return [[piece, isSolid(series, piece[0][0])]];
  const parts = [];
  piece.slice(1).forEach((point, index) => {
    const solid = isSolid(series, piece[index][0]) && isSolid(series, point[0]);
    if (parts.at(-1)?.[1] === solid) parts.at(-1)[0].push(point);
    else parts.push([[piece[index], point], solid]);
  });
  return parts;
}

/** Eckpunkte in Pixel. Bei Stufen kommt vor jedem neuen Wert eine Ecke dazu. */
const cornersOf = (points, form, scale) =>
  points.flatMap(([year, value], index) => {
    const here = [scale.x(year), scale.y(value)];
    return form === "step" && index ? [[here[0], scale.y(points[index - 1][1])], here] : [here];
  });

// Bestehen mehrere Reihen nur aus einzelnen Punkten, hat jede ihre Form. Sonst sagte ohne Farbe nichts, welcher Punkt zu wem gehört.
const SIGNS = [
  null, // ein Kreis
  (x, y, r) => `M${x - r},${y - r}H${x + r}V${y + r}H${x - r}Z`,
  (x, y, r) => `M${x},${y - r * 1.25}L${x + r * 1.2},${y + r * 0.9}H${x - r * 1.2}Z`,
  (x, y, r) => `M${x},${y - r * 1.35}L${x + r * 1.35},${y}L${x},${y + r * 1.35}L${x - r * 1.35},${y}Z`,
];
function dotOf(series, [x, y], r, look) {
  const outline = SIGNS[(series.sign ?? 0) % SIGNS.length];
  return outline ? shape("path", { d: outline(x, y, r), ...look }) : shape("circle", { cx: x, cy: y, r, ...look });
}

function drawLine(series, form, scale, size, board) {
  const width = Math.max(1.6, size / (series.role === "main" ? 5.6 : 9));
  const marks = [];
  for (const piece of series.pieces) {
    if (piece.length === 1 && form !== "step") {
      const [x, y] = [scale.x(piece[0][0]), scale.y(piece[0][1])];
      marks.push(
        dotOf(series, [x, y], size * 0.32, {
          fill: INK.ground,
          stroke: series.colour,
          "stroke-width": width,
          "stroke-dasharray": isSolid(series, piece[0][0]) ? null : `${(size * 0.2).toFixed(1)} ${(size * 0.16).toFixed(1)}`,
        }),
      );
      board.track([[x, y]]);
      continue;
    }
    for (const [points, measured] of byOrigin(piece, series)) {
      const corners = cornersOf(points, form, scale);
      board.track(corners);
      if (form === "area")
        marks.push(
          shape("path", {
            d: `${pathOf(corners)}L${corners.at(-1)[0].toFixed(1)},${scale.y(0).toFixed(1)}L${corners[0][0].toFixed(1)},${scale.y(0).toFixed(1)}Z`,
            fill: series.colour,
            opacity: measured ? 0.13 : 0.07,
          }),
        );
      marks.push(
        shape("path", {
          d: pathOf(corners),
          fill: "none",
          stroke: series.colour,
          "stroke-width": width,
          "stroke-linejoin": "round",
          "stroke-linecap": measured ? "round" : "butt",
          "stroke-dasharray": measured ? null : dashes(size),
        }),
      );
    }
  }
  return marks;
}

/** Das Band zwischen zwei Reihen mit der Rolle «range», zum Beispiel zwischen dem tiefen und dem hohen Szenario. Fehlt ein Jahr, hat es dort eine Lücke. */
function drawRange(series, form, scale) {
  const [a, b] = series.filter((one) => one.role === "range");
  if (!a || !b) return null;
  const shared = a.points.filter(([year]) => b.points.some(([other]) => other === year));
  return piecesOf(shared, form).map((piece) => {
    const side = (one) =>
      cornersOf(
        piece.map(([year]) => [year, valueAt(one, year)]),
        form,
        scale,
      );
    const [upper, lower] =
      piece.length > 1
        ? [side(a), side(b)]
        : [side(a), side(b)].map(([[x, y]]) => [
            [x - 2, y],
            [x + 2, y],
          ]);
    return shape("path", { d: `${pathOf([...upper, ...lower.reverse()])}Z`, fill: "#dfe3e8" });
  });
}

// ---- Balken ------------------------------------------------------------------------------------------------------------------------------------------

function drawBars(series, scale, board) {
  const wide = (scale.band * 0.8) / series.length;
  return series.flatMap((one, place) =>
    one.points.map(([year, value]) => {
      const x = scale.x(year) - scale.band * 0.4 + place * wide;
      const [top, bottom] = [Math.min(scale.y(value), scale.y(0)), Math.max(scale.y(value), scale.y(0))];
      board.block({ x, y: top, w: wide, h: bottom - top });
      const colour = value < 0 && series.length === 1 ? LESS : one.colour;
      const measured = isSolid(one, year);
      return shape("rect", {
        x,
        y: top,
        width: Math.max(1, wide - (series.length > 1 ? 1 : 0)),
        height: Math.max(0.6, bottom - top),
        fill: colour,
        opacity: measured ? null : 0.45,
        stroke: measured ? null : colour,
        "stroke-dasharray": measured ? null : "3 2",
      });
    }),
  );
}

// ---- Gestapelte Flächen ------------------------------------------------------------------------------------------------------------------------------

/**
 * Flächen aufeinander, dazwischen ein heller Spalt. Unten die erste Reihe. Fehlt in einem Jahr eine Zahl, weiss niemand, wie hoch der Stapel ist. Dort hat er
 * eine Lücke. Was nicht gemessen ist, ist durchscheinend und oben gestrichelt.
 */
function drawStack(series, scale, size) {
  const years = [...new Set(series.flatMap((one) => one.points.map(([year]) => year)))].sort((a, b) => a - b);
  const lasts = (one, year) => year >= one.points[0][0] && year <= one.points.at(-1)[0];
  const whole = years.filter((year) => series.every((one) => !lasts(one, year) || valueAt(one, year) !== null));
  const runs = piecesOf(
    whole.map((year) => [year]),
    "stacked",
  );
  const floor = new Map(years.map((year) => [year, 0]));
  return series.map((one) => {
    const pieces = runs
      .map((run) =>
        run
          .filter(([year]) => lasts(one, year))
          .map(([year]) => {
            const [low, value] = [floor.get(year), valueAt(one, year)];
            floor.set(year, low + value);
            return [year, low, value];
          }),
      )
      .filter((piece) => piece.length);
    const node = pieces
      .flatMap((piece) => byOrigin(piece, one))
      .map(([points, measured]) => {
        const side = (level) => {
          const corners = points.map((point) => [scale.x(point[0]), scale.y(level(point))]);
          const [x, y] = corners[0];
          return corners.length > 1
            ? corners
            : [
                [x - 2, y],
                [x + 2, y],
              ];
        };
        const top = side(([, low, value]) => low + value);
        const area = shape("path", {
          d: `${pathOf([...top, ...side(([, low]) => low).reverse()])}Z`,
          fill: one.colour,
          opacity: measured ? null : 0.45,
          stroke: INK.ground,
          "stroke-width": 1.5,
          "stroke-linejoin": "round",
        });
        const edge = { d: pathOf(top), fill: "none", stroke: one.colour, "stroke-width": Math.max(1.4, size / 8), "stroke-dasharray": dashes(size) };
        return measured ? area : [area, shape("path", edge)];
      });
    return { one, node, middle: pieces.flat().map(([year, low, value]) => ({ year, low, value })) };
  });
}

// ---- Beschriftungen ----------------------------------------------------------------------------------------------------------------------------------

/** Im Bild steht 63 und nicht 63,00. In der Tabelle bleiben die Stellen, damit die Zahlen untereinander passen. */
const shownValue = (one, value) => valueText(one, value, one.decimals > 1 && Number.isInteger(value) ? { decimals: 0 } : {});

/** Eine Beschriftung aus einer fetten Zeile und kleineren Zeilen darunter. */
function block(lines, size) {
  const sizes = lines.map(([, strong]) => (strong ? size : size * 0.9));
  const w = Math.max(...lines.map(([text, strong], index) => textWidth(text, sizes[index], strong ? "strong" : "text")));
  const h = sizes.reduce((sum, one, index) => sum + one * (index ? ROW : 1), 0); // die erste Zeile braucht nur ihre Buchstaben, keinen Abstand
  const draw = (spot) => {
    const x = spot.anchor === "middle" ? spot.x + w / 2 : spot.anchor === "end" ? spot.x + w : spot.x;
    let y = spot.y + sizes[0] * 0.8;
    return lines.map(([text, strong], index) => {
      if (index) y += sizes[index] * ROW;
      return label(x, y, text, sizes[index], { strong, colour: strong ? INK.ink : INK.soft, anchor: spot.anchor, halo: true });
    });
  };
  return { w, h, draw };
}

/** Gehört eine Marke zu dieser Reihe? Nennt sie keine, gehört sie zu allen. */
const isFor = (mark, series) => !mark.series || series.id === `s${mark.series}`;

/**
 * Wohin eine Beschriftung darf, damit sie nie bei der falschen Linie steht: Der höchste Wert eines Jahres steht über seinem Punkt, der tiefste darunter,
 * jeder andere daneben.
 */
function sideOf(one, year, value, series, form) {
  const others = series.filter((entry) => entry !== one && entry.role !== "range").map((entry) => valueAt(entry, year, form));
  const near = others.filter((other) => other !== null);
  if (form === "bar" || !near.length) return () => true;
  if (near.every((other) => other <= value)) return ({ y, h }, at) => y + h <= at;
  if (near.every((other) => other >= value)) return ({ y }, at) => y >= at;
  return ({ y, h }, at) => y < at && y + h > at;
}

/** Punkte mit Jahr und Wert, die im Satz der Grafik vorkommen, dazu auf Wunsch eine Erklärung. */
function drawMarks(content, series, scale, size, board, { notes, told, lost }) {
  const marks = [];
  const said = new Set(); // liegen zwei Reihen in einem Punkt aufeinander, steht ihr Wert nur einmal da
  for (const mark of content.marks ?? [])
    for (const one of series.filter((entry) => entry.role !== "range" && isFor(mark, entry))) {
      const value = valueAt(one, mark.x, content.form);
      if (value === null) continue;
      const spot = [scale.x(mark.x), scale.y(value)];
      const dot =
        content.form === "bar" ? null : dotOf(one, spot, size * 0.36, { fill: one.colour, stroke: INK.ground, "stroke-width": size * 0.13 });
      board.block({ x: spot[0] - size * 0.4, y: spot[1] - size * 0.4, w: size * 0.8, h: size * 0.8 });
      const head = `${yearText(mark.x)}: ${shownValue(one, value)}`;
      const key = `${head} ${Math.round(spot[1])}`;
      if (said.has(key) || (told.has(one.id) && mark.x === one.points.at(-1)[0])) {
        marks.push(dot); // sein Wert steht schon da, beim anderen Punkt oder am Ende der Linie
        continue;
      }
      const more = notes && mark.text ? wrapText(mark.text, Math.min(size * 19, scale.area.w * 0.36), size * 0.9).map((text) => [text, false]) : [];
      const spotsFor = ({ w, h }) => around(spot, w, h, size * 0.7, scale.area);
      let text = block([[head, true], ...more], size);
      const right = sideOf(one, mark.x, value, series, content.form);
      let place = board.place(
        spotsFor(text).filter((option) => right(option, spot[1])),
        { limit: series.length > 1 ? 90 : Infinity },
      );
      if (!place && series.length > 1) {
        // Am richtigen Ort ist kein Platz. Woanders darf sie nur stehen, wenn sie sagt, zu welcher Linie sie gehört.
        text = block([[`${yearText(mark.x)}: ${one.short} ${shownValue(one, value)}`, true]], size);
        place = board.place(spotsFor(text), { limit: 90 });
      }
      if (!place) {
        lost.push(head); // ein Punkt ohne Wert verwirrt nur, darum fehlt er dann auch
        continue;
      }
      said.add(key);
      if (place.far) {
        const toward = [Math.min(Math.max(spot[0], place.x), place.x + place.w), place.y > spot[1] ? place.y : place.y + place.h];
        marks.push(shape("line", { x1: spot[0], y1: spot[1], x2: toward[0], y2: toward[1], stroke: INK.axis, "stroke-width": 1 }));
      }
      marks.push(dot, text.draw(place));
    }
  return marks;
}

/** Kurze Hinweise an der Stelle, wo die Daten brechen, zum Beispiel «1970 bis 1974 fehlen Zahlen». */
function drawBreaks(content, series, scale, size, board) {
  const marks = [];
  for (const one of series)
    for (const entry of one.breaks ?? []) {
      if (!entry.short || entry.kind === "estimated" || entry.from < content.x.from || entry.to > content.x.to) continue;
      const middle = (entry.from + entry.to) / 2;
      const before = one.points.filter(([year]) => year <= middle).at(-1);
      const after = one.points.find(([year]) => year >= middle);
      if (!before || !after) continue;
      const text = block([[entry.short, false]], size);
      const level = (before[1] + after[1]) / 2;
      const place = board.place(around([scale.x(middle), scale.y(level)], text.w, text.h, size * 0.7, scale.area), { limit: 40 });
      if (place) marks.push(text.draw(place));
    }
  return marks;
}

/** Richtwerte sind durchgezogen und dünn, denn gestrichelt heisst hier gerechnet. Was keinen Platz hat, gibt die Funktion als Satz zurück. */
function drawGuides(series, scale, size, board) {
  const [marks, left] = [[], []];
  for (const one of series) {
    if (!one.guide) continue;
    const y = scale.y(one.guide.y);
    marks.push(shape("line", { x1: scale.left, x2: scale.right, y1: y, y2: y, stroke: INK.soft, "stroke-width": Math.max(1, size / 13) }));
    const w = textWidth(one.guide.text, size);
    const options = [];
    for (let part = 0; part <= 10; part += 1)
      for (const [side, top] of [y - size * 1.35, y + size * 0.2].entries())
        options.push({
          x: scale.left + size * 0.4 + (part / 10) * (scale.right - scale.left - w - size * 0.8),
          y: top,
          w,
          h: size * 1.1,
          rank: side * 2 + Math.min(part, 10 - part),
        });
    const place = board.place(options, { gap: 2, limit: 30 });
    if (place) marks.push(label(place.x, place.y + size * 0.86, one.guide.text, size, { halo: true }));
    else left.push(one.guide.text);
  }
  return { marks, left };
}

// ---- Die ganze Fläche --------------------------------------------------------------------------------------------------------------------------------

/**
 * Zeichnet die Fläche einer Grafik.
 * @param {object} content Form Content, Art «chart»
 * @param {object} values Form ChartValues
 * @param {{ width: number, height: number, size: number, texts: Words, notes?: boolean }} box
 *   size: Schriftgrösse in Pixel. notes: mit den Erklärungen an einzelnen Punkten
 * @typedef {{ boundary: (year: number, kind: string) => [string, string], nothing: (why: "leer" | "minus") => string }} Words
 * @returns {{ shapes: object[], scale: object, series: object[], legend: { label: string, colour: string }[], left: string[] }}
 *   legend: Namen, die am Rand keinen Platz haben. left: Richtwerte ohne Platz. Beides schreibt der Aufrufer neben das Bild. Lässt sich nichts zeichnen, steht
 *   ein Satz da, und scale ist null
 */
export function buildPlot(content, values, { width, height, size, texts, notes = true }) {
  const form = content.form;
  const series = seriesOf(content, values);
  const shown = series.filter((one) => one.points.length);
  const why = undrawable(shown, form);
  if (why) {
    const words = wrapText(texts.nothing(why), width - size * 2, size);
    const shapes = words.map((text, index) => label(width / 2, height / 2 + index * size * ROW, text, size, { anchor: "middle" }));
    return { shapes: shapes.flat().filter(Boolean), scale: null, series, legend: [], left: [], lost: [] };
  }
  const { from, to } = content.x;
  const main = shown.filter((one) => one.role !== "range" || form === "stacked");
  if (form === "line" && main.length > 1 && main.every((one) => one.pieces.every((piece) => piece.length === 1)))
    for (const [index, one] of main.entries()) one.sign = index;
  const boundary = boundaryOf(shown);
  const guesses = shown.flatMap(guessesOf).filter((entry) => entry.to >= from && entry.from <= to);
  // Eine Fläche, die vor dem rechten Rand aufhört oder auf null fällt, hat dort keinen Platz für ihren Namen. Er steht über ihr.
  const reaches = (one) => one.points.at(-1)[0] >= to - (to - from) * 0.02;
  const over = form === "stacked" ? main.filter((one) => !one.points.at(-1)[1] || !reaches(one)) : [];

  const [low, high] = extentOf(shown, form);
  const top = boundary === null && !guesses.length && !over.length ? size * 0.7 : size * 1.9;
  const bottom = size * 2.1;
  const unit = main[0]?.unit ?? "";
  const { step, values: ticks } = ticksFor(low, high, Math.max(3, Math.min(5, Math.round((height - top - bottom) / (size * 4)))), unit);
  const tickTexts = ticks.map((value) => tickText(main[0] ?? { unit }, value, step));
  const left = Math.max(...tickTexts.map((text) => textWidth(text, size))) + size * 0.75;

  // Namen am Ende der Linien, mit dem letzten Wert, wenn der Satz der Grafik ihn nennt. Auf schmalen Bildern kürzer, zuletzt als Legende.
  // Auch die Ränder eines Bands tragen ihren Namen. Sonst weiss niemand, was die Spanne bedeutet und welcher Rand welcher Fall ist.
  const several = shown.length > 1 && form !== "bar";
  const lastMarked = (one) => (content.marks ?? []).some((mark) => mark.x === one.points.at(-1)[0] && isFor(mark, one));
  const endText = (one, name) => {
    const value = one.points.at(-1)[1];
    return (form === "stacked" && value !== 0) || lastMarked(one) ? `${name} ${shownValue(one, value)}` : name;
  };
  const ending = several ? shown.filter((one) => reaches(one) && !over.includes(one)) : [];
  // Neben gestapelten Flächen steht vor jedem Namen noch ein Farbfeld, mit einer Linie von der Fläche dorthin.
  const room = (names) => Math.max(0, ...names.map((text) => textWidth(text, size, "strong"))) + size * (form === "stacked" ? 2.2 : 1.1);
  // Ist es für Namen zu schmal, steht am Rand der Wert oder eine Nummer, und in der Legende beim Namen dasselbe. So erkennt man jede Reihe auch ohne Farbe.
  const lastValues = ending.map((one) => shownValue(one, one.points.at(-1)[1]));
  const numbers = ending.map((_, index) => String(index + 1));
  let keys = ending.map((one, index) => (lastMarked(one) ? lastValues[index] : numbers[index]));
  if (new Set(keys).size < keys.length) keys = numbers;
  const inLegend = (one) => {
    const index = ending.indexOf(one);
    if (index < 0) return one.label;
    return keys[index] === lastValues[index] ? `${one.label} ${keys[index]}` : `${keys[index]} ${one.label}`;
  };
  const options = [ending.map((one) => endText(one, one.label)), ending.map((one) => endText(one, one.short))];
  // Nur der Name genügt, wenn kein Wert dadurch wegfällt. Neben Flächen ist er auf jeden Fall besser als eine Nummer.
  if (form === "stacked" || !ending.some(lastMarked)) options.push(ending.map((one) => one.short));
  const names = options.find((list) => room(list) <= width * 0.27) ?? keys;
  let right = size * 0.8;
  if (several) right = room(names);
  else if (main.length === 1 && lastMarked(main[0]) && width >= size * 38) {
    const w = textWidth(`${main[0].points.at(-1)[0]}: ${shownValue(main[0], main[0].points.at(-1)[1])}`, size, "strong");
    right = form === "bar" ? w + size * 0.8 : w / 2 + size * 0.5; // neben dem letzten Balken, denn darüber stünde der Wert auch über dem Balken davor
  }

  const band = form === "bar" ? (width - left - right) / (to - from + 1) : 0;
  // Steht ganz links ein Punkt, rückt die Linie etwas hinein. Sonst läge er auf den Zahlen der Achse.
  const dotted = shown.some((one) => one.pieces[0].length === 1 || (content.marks ?? []).some((mark) => mark.x === from && isFor(mark, one)));
  const inset = band / 2 || (dotted && form !== "stacked" ? size * 0.5 : 0);
  const plot = { left: left + inset, right: width - right - band / 2, top, bottom: height - bottom };
  const [floor, ceiling] = [ticks[0], ticks.at(-1)];
  const area = { x: left + size * 0.2, y: Math.max(0, top - size * 0.4), w: width - left - size * 0.4, h: height - bottom - top + size * 0.2 };
  const scale = {
    ...plot,
    area,
    band,
    from,
    to,
    x: (year) => plot.left + ((year - from) / (to - from || 1)) * (plot.right - plot.left),
    y: (value) => plot.top + ((ceiling - value) / (ceiling - floor)) * (plot.bottom - plot.top),
  };
  scale.left = left;
  scale.right = width - right;
  const board = boardFor(area);

  const shapes = [];
  if (boundary !== null && boundary < to) {
    const at = boundary < from ? left : scale.x(boundary); // beginnt das Bild erst nach dem letzten gemessenen Jahr, liegt alles auf hellem Grund
    shapes.push(shape("rect", { x: at, y: top, width: scale.right - at, height: plot.bottom - top, fill: INK.later }));
  }
  for (const guess of guesses) {
    shapes.push(drawGuess(guess, scale, size));
    const { start, end } = guessBox(guess, scale, size); // keine Beschriftung soll halb im hellen Grund stehen
    for (const at of [start, end])
      board.track([
        [at, top],
        [at, plot.bottom],
      ]);
  }
  ticks.forEach((value, index) => {
    const y = scale.y(value);
    shapes.push(
      shape("line", {
        x1: left,
        x2: scale.right,
        y1: y,
        y2: y,
        stroke: value === 0 ? INK.axis : INK.grid,
        "stroke-width": Math.max(1, size / (value === 0 ? 12 : 18)),
      }),
      label(left - size * 0.55, y + size * 0.35, tickTexts[index], size, { anchor: "end" }),
    );
  });
  for (const year of yearsFor(from, to, scale.right - left, size)) {
    const at = scale.x(year);
    const half = textWidth(String(year), size) / 2;
    const anchor = at + half > width ? "end" : "middle";
    shapes.push(
      shape("line", { x1: at, x2: at, y1: plot.bottom, y2: plot.bottom + size * 0.35, stroke: INK.axis, "stroke-width": 1 }),
      label(anchor === "end" ? width : at, plot.bottom + size * 1.6, year, size, { anchor }),
    );
  }
  const border = [];
  if (boundary !== null && boundary >= from && boundary < to) {
    const taken = guesses.map((guess) => guessBox(guess, scale, size)).reduce((end, { x, w }) => Math.max(end, x + w), 0);
    border.push(drawBoundary(boundary, kindsOf(content, values), scale, size, texts, taken));
    board.track([
      [scale.x(boundary), top],
      [scale.x(boundary), plot.bottom],
    ]);
  }

  // Zuerst die Linien aller Reihen, dann die Beschriftungen. So weiss jede Beschriftung, wo schon etwas steht.
  const told = new Set(); // Reihen, deren letzter Wert schon am Rand steht
  const legend = [];
  const marks = [];
  if (form === "stacked") {
    const layers = drawStack(shown, scale, size);
    shapes.push(
      layers.map((layer) => layer.node),
      border, // über den Flächen, sonst deckten sie die Linie zu
    );
    const isTaken = boundary !== null || guesses.length > 0;
    marks.push(nameLayers(layers, ending, names, scale, size), nameOver(layers, over, scale, size, legend, isTaken));
    if (names === keys) legend.push(...ending.map((one) => ({ label: inLegend(one), colour: one.colour })));
  } else if (form === "bar") {
    shapes.push(border, drawBars(shown, scale, board));
    if (shown.length > 1) legend.push(...shown.map(({ label: name, colour }) => ({ label: name, colour })));
  } else {
    shapes.push(border, drawRange(shown, form, scale));
    for (const one of [...shown].reverse()) shapes.push(drawLine(form === "step" ? held(one, to) : one, form, scale, size, board));
    if (several) {
      const wanted = ending.map((one) => scale.y(one.points.at(-1)[1]));
      const spots = spread(wanted, size * ROW, plot.top + size * 0.3, plot.bottom);
      ending.forEach((one, index) => {
        if (names[index].includes(lastValues[index])) told.add(one.id);
        const x = scale.right;
        board.block({ x: x + size * 0.9, y: spots[index] - size * 0.6, w: textWidth(names[index], size, "strong"), h: size * 1.2 });
        if (Math.abs(spots[index] - wanted[index]) > size * 0.45)
          marks.push(
            shape("line", { x1: x + size * 0.35, y1: wanted[index], x2: x + size * 0.95, y2: spots[index], stroke: INK.axis, "stroke-width": 1 }),
          );
        const quiet = one.role === "range" && names !== keys;
        marks.push(label(x + size * 1, spots[index] + size * 0.35, names[index], size, { strong: !quiet, colour: quiet ? INK.soft : INK.ink }));
      });
      const unnamed = names === keys ? shown : shown.filter((one) => !ending.includes(one));
      legend.push(...unnamed.map((one) => ({ label: inLegend(one), colour: one.colour })));
    }
  }
  const lost = []; // Marken, für deren Wert kein Platz ist
  const pointed = form === "stacked" ? [] : drawMarks(content, shown, scale, size, board, { notes, told, lost });
  const guides = drawGuides(shown, scale, size, board);
  shapes.push(guides.marks, marks, pointed);
  if (notes && form !== "stacked") shapes.push(drawBreaks(content, shown, scale, size, board));
  return { shapes: shapes.flat(Infinity).filter(Boolean), scale, series, legend, left: guides.left, lost };
}

/** Eine Stufe gilt weiter, so lange die Quelle es sagt. */
const held = (one, to) => {
  const until = Math.min(one.until ?? one.points.at(-1)[0], to);
  const last = one.points.at(-1);
  return until > last[0] ? { ...one, pieces: [[...one.points, [until, last[1]]]] } : one;
};

/** Die Grenze zwischen Gemessenem und allem danach, mit Worten auf beiden Seiten. */
function drawBoundary(year, kinds, scale, size, texts, taken) {
  const later = kinds.find(({ kind }) => kind !== "fact")?.kind ?? "computed";
  const at = scale.x(year);
  const [before, after] = texts.boundary(year, later);
  const y = scale.top - size * 0.75;
  const fits = (text, space) => textWidth(text, size * 0.92) <= space;
  return [
    shape("line", { x1: at, x2: at, y1: scale.top - size * 1.6, y2: scale.bottom, stroke: INK.axis, "stroke-width": 1 }),
    fits(before, at - Math.max(scale.left, taken) - size) ? label(at - size * 0.5, y, before, size * 0.92, { anchor: "end" }) : null,
    fits(after, scale.right - at + size * 4) ? label(at + size * 0.5, y, after, size * 0.92) : null,
  ];
}

/** Wo die Worte zu geschätzten Jahren stehen: über der Mitte dieser Jahre, aber nie über den Rand hinaus. */
function guessBox({ from, to, short }, scale, size) {
  const [start, end] = [from <= scale.from ? scale.left : scale.x(from), scale.x(Math.min(to, scale.to))];
  const w = textWidth(short, size * 0.92);
  return { start, end, w, x: Math.max(scale.left, Math.min((start + end - w) / 2, scale.right - w)) };
}

/** Jahre, die das Amt selbst nur geschätzt hat: heller Grund wie bei einem Szenario, und darüber die Worte dazu. */
function drawGuess(guess, scale, size) {
  const { start, end, x } = guessBox(guess, scale, size);
  const edge = (at) => shape("line", { x1: at, x2: at, y1: scale.top, y2: scale.bottom, stroke: INK.axis, "stroke-width": 1 });
  return [
    shape("rect", { x: start, y: scale.top, width: end - start, height: scale.bottom - scale.top, fill: INK.later }),
    start > scale.left ? edge(start) : null,
    edge(end),
    label(x, scale.top - size * 0.75, guess.short, size * 0.92),
  ];
}

/** Namen der gestapelten Flächen rechts daneben. Von jeder Fläche führt eine feine Linie zu ihrem Namen, damit man ihn auch ohne Farbe findet. */
function nameLayers(layers, ending, names, scale, size) {
  const marks = [];
  const wanted = ending.map((one) => {
    const { low, value } = layers.find((layer) => layer.one.id === one.id).middle.at(-1) ?? { low: 0, value: 0 };
    return scale.y(low + value / 2);
  });
  const spots = spread(wanted, size * ROW, scale.top + size * 0.4, scale.bottom);
  ending.forEach((one, index) => {
    const x = scale.right + size * 1.05;
    marks.push(
      shape("line", {
        x1: scale.right,
        x2: x - size * 0.15,
        y1: wanted[index],
        y2: spots[index],
        stroke: INK.axis,
        "stroke-width": Math.max(1, size / 15),
      }),
      shape("rect", { x, y: spots[index] - size * 0.36, width: size * 0.7, height: size * 0.7, rx: 2, fill: one.colour }),
      label(x + size * 1.05, spots[index] + size * 0.35, names[index], size, { strong: true, colour: INK.ink }),
    );
  });
  return marks;
}

/** Namen der Flächen, die vor dem rechten Rand enden: über dem Stapel, mit einer Linie bis in die Fläche. Haben sie keinen Platz, in der Legende. */
function nameOver(layers, over, scale, size, legend, isTaken) {
  const marks = [];
  let free = scale.left;
  for (const one of over) {
    const { middle } = layers.find((layer) => layer.one.id === one.id);
    const most = Math.max(...middle.map(({ value }) => value));
    const thick = middle.filter(({ value }) => value > most * 0.8);
    const { year, low, value } = thick[Math.floor(thick.length / 2)] ?? { year: scale.from, low: 0, value: 0 };
    const [w, at] = [textWidth(one.label, size, "strong"), scale.x(year)];
    const x = Math.max(free, Math.min(at - w / 2, scale.right - w));
    if (isTaken || !thick.length || x + w > scale.right + 0.5 || at < x || at > x + w) {
      legend.push({ label: one.label, colour: one.colour });
      continue;
    }
    marks.push(
      label(x, scale.top - size * 0.75, one.label, size, { strong: true, colour: INK.ink }),
      shape("line", {
        x1: at,
        x2: at,
        y1: scale.top - size * 0.5,
        y2: scale.y(low + value / 2),
        stroke: INK.ink,
        "stroke-width": Math.max(1, size / 15),
      }),
      shape("circle", { cx: at, cy: scale.y(low + value / 2), r: size * 0.14, fill: INK.ink }),
    );
    free = x + w + size;
  }
  return marks;
}

/** Die kleine Fassung für eine Karte: nur die Form, ohne Zahlen. Der Titel der Karte sagt, worum es geht. */
export function buildMini(content, values, { width = 280, height = 84 } = {}) {
  const form = content.form;
  const series = seriesOf(content, values).filter((one) => one.points.length);
  if (undrawable(series, form)) return { shapes: [], width, height };
  const [low, high] = extentOf(series, form);
  const [gap, from, to] = [5, content.x.from, content.x.to];
  const band = form === "bar" ? (width - 2 * gap) / (to - from + 1) : 0;
  const scale = {
    band,
    x: (year) => gap + band / 2 + ((year - from) / (to - from || 1)) * (width - 2 * gap - band),
    y: (value) => gap + ((high - value) / (high - low || 1)) * (height - 2 * gap),
  };
  const size = 11;
  const still = boardFor({ x: 0, y: 0, w: width, h: height });
  const shapes = [shape("line", { x1: 0, x2: width, y1: scale.y(0), y2: scale.y(0), stroke: INK.axis, "stroke-width": 1 })];
  for (const one of series)
    if (one.guide)
      shapes.push(shape("line", { x1: 0, x2: width, y1: scale.y(one.guide.y), y2: scale.y(one.guide.y), stroke: INK.axis, "stroke-width": 1 }));
  if (form === "stacked") shapes.push(drawStack(series, scale, size).map((layer) => layer.node));
  else if (form === "bar") shapes.push(drawBars(series, scale, still));
  else {
    shapes.push(drawRange(series, form, scale));
    const alone = series.filter((one) => one.role === "main").length === 1;
    for (const one of [...series].reverse())
      shapes.push(drawLine(form === "step" ? held(one, to) : one, alone && form === "line" ? "area" : form, scale, size, still));
  }
  return { shapes: shapes.flat(Infinity).filter(Boolean), width, height };
}

/** Was die Grafik zeigt, in einem Satz für Vorleseprogramme. */
export const describe = (content, measure = "") =>
  [content.title, content.statement, measure]
    .filter(Boolean)
    .join(" ")
    .replace(/\?\s*\./g, "?");
