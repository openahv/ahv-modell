// Zahlen in Sätzen. In einem Satz steht nie eine getippte Zahl aus den Daten, sondern eine Marke. So bleibt der Satz richtig, wenn neue Zahlen kommen.
//
//   {anteil@2025}        Wert der Reihe «anteil» im Jahr 2025, mit so vielen Stellen, wie die Reihe hat
//   {1@2025}             dasselbe für die erste Reihe einer eigenen Grafik
//   {anteil@2025|0}      ohne Nachkommastelle
//   {anteil@2025*10|0}   mal zehn, {betrag@2025/1000|1} geteilt durch tausend
//   {anteil@1998|abs}    ohne Vorzeichen
//   {jahre_im_minus}     eine Zahl, die der Bau aus den Daten zählt

import { formatNumber, NBSP } from "../../format.js";
import { valueAt } from "./reihen.js";

const UNITS = /(\d) (?=(?:Prozent|Milliarden|Millionen|Franken|Monat|Jahr|Kind|Person))/g; // «1,8 Milliarden» bleibt auf einer Zeile
const MARK = /\{([a-z0-9_/-]+)(?:@(\d{4}))?((?:[*/]\d+)*)((?:\|(?:\d|abs))*)\}/g;

const PLAIN = /^\{[a-z0-9_-]+@\d{4}\}$/;

/**
 * Ein eigener Satz als Stücke: Text und Marken abwechselnd, der Text steht an jeder geraden Stelle. Nur was hier eine Marke ist, wird im Bild zur Zahl. Alles
 * andere in geschweiften Klammern steht wörtlich da, zum Beispiel «{99 Milliarden}».
 */
export function piecesOf(sentence) {
  const pieces = [];
  let last = 0;
  for (const { 0: mark, index } of sentence.matchAll(MARK)) {
    pieces.push(sentence.slice(last, index), mark);
    last = index + mark.length;
  }
  return [...pieces, sentence.slice(last)];
}
/** In eigenen Sätzen gilt nur {r1@2040}. Mit einem Rechenzeichen darin stünde eine andere Zahl da als in der Reihe, und niemand sähe es. */
export const onlyPlainMarks = (sentence) => piecesOf(sentence).every((piece, index) => index % 2 === 0 || PLAIN.test(piece));

/**
 * Setzt die Zahlen in einen Satz ein. Fehlt eine, ist das ein Fehler und nie eine leere Stelle.
 * @param {string} sentence
 * @param {(name: string, year: number | null) => { value: number, decimals: number } | null} lookup
 */
export function fillNumbers(sentence, lookup) {
  const filled = sentence.replace(MARK, (mark, name, year, steps, options) => {
    const found = lookup(name, year ? Number(year) : null);
    if (!found) throw new Error(`Zur Marke ${mark} gibt es keine Zahl`);
    let { value, decimals } = found;
    for (const [, sign, number] of steps.matchAll(/([*/])(\d+)/g)) value = sign === "*" ? value * Number(number) : value / Number(number);
    for (const option of options.split("|").filter(Boolean)) {
      if (option === "abs") value = Math.abs(value);
      else decimals = Number(option);
    }
    return formatNumber(value, decimals);
  });
  return filled.replace(UNITS, `$1${NBSP}`);
}

// ---- Woher und von wann die Zahlen sind -----------------------------------------------------------------------------------------------------------------

const OFFICES = ["BFS", "BSV"];

/** Die Quellen in einer Zeile. Beim ersten Mal steht der ganze Name des Amts da, danach genügt die Abkürzung. */
export function originLine(sources, t) {
  let text = sources.join(" ");
  for (const office of OFFICES) text = text.replace(new RegExp(`\\b${office}\\b`), t(`amt.${office}`));
  return t(sources.length > 1 ? "bild.quellen" : "bild.quelle", { quellen: text });
}

const DAY = /(\d{1,2})\.(\d{1,2})\.(\d{4})/g;

/** Der letzte Tag in einem Text, so wie ihn Programme lesen: «3.12.2026 und 24.12.2026» wird «2026-12-24». */
export function isoDay(text) {
  const days = [...text.matchAll(DAY)].map(([, day, month, year]) => `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`);
  return days.sort().at(-1) ?? "";
}

/** Alle Tage aus mehreren Angaben, jeder einmal und der Reihe nach: «3.12.2026 und 24.12.2026». Ohne einen einzigen null. */
export function allDays(texts) {
  const days = [...new Set(texts.flatMap((text) => String(text ?? "").match(DAY) ?? []))].sort((a, b) => isoDay(a).localeCompare(isoDay(b)));
  return days.length ? [days.slice(0, -1).join(", "), days.at(-1)].filter(Boolean).join(" und ") : null;
}

/** Wann die Zahlen abgerufen oder gerechnet wurden. Weiss es niemand, steht nichts da, und nie das Datum von heute. */
export const dateLine = ({ as_of, computed }, t) =>
  [as_of && t("bild.abgerufen", { datum: as_of }), computed && t("bild.gerechnet", { datum: computed })].filter(Boolean).join(" ");

/** Ein Zeitpunkt als Tag, geschrieben wie in den Quellen: «3.12.2026» */
export function shownDay(time) {
  const date = new Date(time);
  return `${date.getDate()}.${date.getMonth() + 1}.${date.getFullYear()}`;
}

/** Ein Tag als Zahl zum Vergleichen, 20261224 für «24.12.2026». 0: Das ist kein Tag */
export function dayNumber(text) {
  const [day, month, year] = (/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text) ?? []).slice(1).map(Number);
  return day >= 1 && day <= 31 && month >= 1 && month <= 12 ? year * 10_000 + month * 100 + day : 0;
}
/** Der jüngste Tag, an dem Zahlen dieser Grafik geholt oder gerechnet wurden, «24.12.2026». "" ohne Tag */
export const standOf = ({ as_of, computed }) =>
  (`${as_of ?? ""} ${computed ?? ""}`.match(/\d{1,2}\.\d{1,2}\.\d{4}/g) ?? []).sort((a, b) => dayNumber(b) - dayNumber(a))[0] ?? "";

/** Sucht Werte in den Reihen einer Grafik: mit ihrem Namen oder ihrer Nummer. */
export function lookupIn(content, values, { names = {}, numbers = {} } = {}) {
  return (name, year) => {
    if (year === null) return name in numbers ? { value: numbers[name], decimals: 0 } : null;
    const key = names[name] ?? (/^\d$/.test(name) ? `s${name}` : null);
    const series = key ? values.series[key] : null;
    if (!series) return null;
    const points = series.x.map((x, index) => [x, series.y[index]]).filter(([, y]) => y !== null);
    const value = valueAt({ ...series, points }, year, series.steps ? "step" : content.form);
    return value === null ? null : { value, decimals: series.decimals ?? 0 };
  };
}
