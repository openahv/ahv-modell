// Zahlen, die mehrere Bausteine zeigen. Dieselbe Zahl sieht überall gleich aus, weil alle sie hier runden. Gerechnet wird hier nichts.

import { formatDate, formatNumber, MINUS } from "../format.js";

/** Die fünf Gruppen bei «Wer zahlt?», immer in dieser Reihenfolge, und die zwei Zeiträume. */
export const PAYERS = ["employees", "employers", "federal", "consumption", "pensioners"];
export const PERIODS = ["2030_2050", "2051_2070"];

/** Ab dieser Grösse (Milliarden im Jahr) steht auch «Übriges» da. Darunter rundet es auf null. */
export const OTHER_FROM = 0.05;

/**
 * Monate im Fonds als Text. Unter zehn auf halbe gerundet, darüber auf ganze. Genauer ist die Rechnung nicht.
 * @param {number} value
 */
export function formatMonths(value) {
  const size = Math.abs(value);
  const rounded = size < 9.75 ? Math.round(size * 2) / 2 : Math.round(size);
  const whole = Math.trunc(rounded);
  const half = rounded === whole ? "" : "½";
  if (rounded === 0) return "0";
  return `${value < 0 ? MINUS : ""}${whole === 0 ? "" : formatNumber(whole)}${half}`;
}

/** Schlüssel und Zahl für den Satz dazu: «reicht für 12 Monate», «es fehlen 13 Monate». Benutzt monthsInWords() in bausteine.js. */
export function monthsPhrase(value) {
  const number = formatMonths(Math.abs(value));
  if (number === "0") return { key: "monate.leer", number };
  const one = number === "1" || number === "½";
  if (value < 0) return { key: one ? "monate.fehlt_einer" : "monate.fehlen", number };
  return { key: one ? "monate.reicht_einen" : "monate.reicht", number };
}

/** Stand des Fonds in Prozent einer Jahresausgabe, umgerechnet in Monate. 100 Prozent sind zwölf Monate. */
export const monthsOf = (fundRatio) => fundRatio * 0.12;

/** «2027-03-12T09:00:00.000Z» -> «12.03.2027», in der Zeit der Schweiz. */
export function formatDay(time) {
  if (!time) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(new Date(time));
  return formatDate(parts);
}

/** «2027-03-12T09:05:00.000Z» -> «12.03.2027, 10.05 Uhr», in der Zeit der Schweiz. */
export function formatMoment(time) {
  if (!time) return "";
  const clock = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    new Date(time),
  );
  return `${formatDay(time)}, ${clock.replace(":", ".")} Uhr`;
}
