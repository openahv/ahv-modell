// Was eine Grafik zeigt, ohne Bild: Reihen, Einheiten, Lücken, gemessen oder gerechnet. Hier wird nichts geschätzt und nichts ergänzt.
//
//   content (Schnittstelle, Form Content, Art «chart»):
//     { format: 1, form: "line", title, statement, x: { from: 1960, to: 2025 }, series: [{ ref: "fakt:zahlende-je-rente/ratio" }], marks: [{ x: 1960 }] }
//   values (Schnittstelle, Form ChartValues): je Reihe «s1», «s2», … in der Reihenfolge von content.series
//     { x, y, label, unit, decimals, kind, measured_to, guide, breaks, source }

import { formatNumber, NBSP } from "../../format.js";

/** Farben in fester Reihenfolge, geprüft auf Kontrast und für Farbenblinde. Eine Reihe behält ihre Farbe, auch wenn andere wegfallen. */
export const COLOURS = ["#1b64be", "#c2410c", "#0a8f78", "#8a4fbf", "#b8860b", "#1d2430"];
/** Dieselben Farben für gestapelte Flächen, in drei Helligkeiten. So unterscheiden sich Nachbarn auch in einer schwarzweissen Zeitung. */
export const AREAS = ["#3075cf", "#de7527", "#006540", "#9352cc", "#bb8a12", "#1d2430"];
export const QUIET = "#6b7685";

const isNumber = (value) => typeof value === "number" && Number.isFinite(value);

/**
 * Die Reihen einer Grafik mit allem, was der Zeichner braucht, nur im gezeigten Zeitraum.
 * @param {object} content
 * @param {object} values
 */
export function seriesOf(content, values) {
  const palette = content.form === "stacked" ? AREAS : COLOURS;
  let slot = 0;
  return content.series.map((entry, index) => {
    const own = values.series[`s${index + 1}`];
    if (!own) throw new Error(`Zur Reihe s${index + 1} fehlen die Werte`);
    const role = entry.role ?? "main";
    const points = shownOf(
      own.x.map((year, place) => [year, own.y[place]]).filter(([, value]) => isNumber(value)),
      content,
    );
    return {
      ...own,
      id: `s${index + 1}`,
      role,
      label: entry.label ?? own.label ?? "",
      short: entry.short ?? own.short ?? entry.label ?? own.label ?? "",
      colour: role === "main" ? palette[slot++ % palette.length] : QUIET,
      points,
      pieces: piecesOf(points, content.form),
    };
  });
}

/** Die Punkte im gezeigten Zeitraum. Beginnt das Bild mitten in einer Stufe, gilt an seinem Rand der Wert, der schon vorher galt. */
function shownOf(points, { form, x: { from, to } }) {
  const shown = points.filter(([year]) => year >= from && year <= to);
  const before = form === "step" ? points.filter(([year]) => year < from).at(-1) : null;
  return before && shown[0]?.[0] !== from ? [[from, before[1]], ...shown] : shown;
}

/** Die Stücke einer Reihe ohne Lücke. Fehlt ein Jahr, beginnt ein neues Stück. Eine Stufe gilt, bis die nächste kommt, dort gibt es keine Lücken. */
export function piecesOf(points, form) {
  if (form === "step") return points.length ? [points] : [];
  const pieces = [];
  for (const point of points) {
    const last = pieces.at(-1);
    if (last && point[0] - last.at(-1)[0] <= 1) last.push(point);
    else pieces.push([point]);
  }
  return pieces;
}

/** Der Wert einer Reihe in einem Jahr, sonst null. Bei Stufen gilt der letzte Wert davor. */
export function valueAt(series, year, form = "line") {
  const exact = series.points.find(([x]) => x === year);
  if (exact) return exact[1];
  if (form !== "step" || !series.points.length || year > lastYear(series)) return null;
  return series.points.filter(([x]) => x <= year).at(-1)?.[1] ?? null;
}
const lastYear = (series) => series.until ?? series.points.at(-1)[0];

/** Eine Zahl in der Schreibweise der Seite, mit Einheit. words: «13,6 Monate» statt nur «13,6». */
export function valueText(series, value, { words = false, decimals = series.decimals ?? 0 } = {}) {
  const number = formatNumber(value, decimals);
  if (series.unit === "Prozent") return `${number}${NBSP}%`;
  return words && series.unit ? `${number}${NBSP}${series.unit}` : number;
}

const MONTHS = "Januar Februar März April Mai Juni Juli August September Oktober November Dezember".split(" ");

/** Ein Jahr als Text. Beginnt eine Stufe mitten im Jahr, steht der Monat dabei: 1975,5 ist «Juli 1975». */
export function yearText(year) {
  const whole = Math.floor(year);
  return whole === year ? String(year) : `${MONTHS[Math.round((year - whole) * 12)]} ${whole}`;
}

/** Eine Zahl an der Achse: so viele Stellen, wie die Schritte brauchen. */
export function tickText(series, value, step) {
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9)); // Schritte unter 1 sind immer 1, 2 oder 5 mal eine Zehnerpotenz
  return valueText({ unit: series.unit === "Prozent" ? "Prozent" : "" }, value, { decimals });
}

/**
 * Was ist gemessen, was ist Szenario des Bundes, was ist gerechnet? Daraus entstehen die Etiketten im Bild. Niemand wählt sie.
 * @returns {{ kind: "fact" | "federal" | "computed", from: number, to: number }[]}
 */
export function kindsOf(content, values) {
  const found = new Map();
  const note = (kind, year) => {
    const span = found.get(kind) ?? { kind, from: year, to: year };
    found.set(kind, { kind, from: Math.min(span.from, year), to: Math.max(span.to, year) });
  };
  for (const series of seriesOf(content, values))
    for (const [year] of series.points) note(isMeasured(series, year) ? "fact" : kindAfter(series), Math.floor(year));
  return ["fact", "federal", "computed"].filter((kind) => found.has(kind)).map((kind) => found.get(kind));
}

/** Was nach dem letzten gemessenen Jahr kommt: ein Szenario des Bundes oder eine Rechnung. Als Fakt gilt es nie, auch wenn die Reihe das behauptet. */
export const kindAfter = (series) => (series.kind === "federal" ? "federal" : "computed");

/** Gemessen ist ein Wert nur, wenn die Reihe es sagt. Fehlt die Angabe, gilt er als gerechnet und wird gestrichelt. */
export const isMeasured = (series, year) => isNumber(series.measured_to) && year <= series.measured_to;

/** Die Jahre einer Reihe, die das Amt selbst nur geschätzt hat, sofern ein paar Worte dazu in der Zeichnung stehen. */
export const guessesOf = (series) => (series.breaks ?? []).filter((entry) => entry.kind === "estimated" && entry.short);
export const isGuessed = (series, year) => guessesOf(series).some(({ from, to }) => year >= from && year <= to);

/** Warum sich diese Zahlen nicht zeichnen lassen: keine da, oder Minuswerte in Flächen, die aufeinander liegen. Sonst null. */
export function undrawable(series, form) {
  const all = series.flatMap((one) => one.points.map(([, value]) => value));
  if (!all.length) return "leer";
  return form === "stacked" && Math.min(...all) < -1e-6 * Math.max(...all.map(Math.abs)) ? "minus" : null; // was die Rechnung an Resten lässt, zählt nicht
}

/** Das Jahr, bis zu dem alle gezeigten Reihen gemessen sind, wenn danach noch etwas kommt. Sonst null. Links davon liegt nie etwas Gerechnetes. */
export function boundaryOf(series) {
  const ends = series.filter((one) => one.points.length && isNumber(one.measured_to) && one.points.at(-1)[0] > one.measured_to);
  return ends.length ? Math.min(...ends.map((one) => one.measured_to)) : null;
}
