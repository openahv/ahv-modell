// Was öffentlich wird, schreibt ein Mensch in eigenen Worten. Diese Prüfung hält auf, was nie hinaus darf: ein Satz aus der Meldung, eine Mail-Adresse,
// eine Telefonnummer, eine AHV-Nummer. Einen Namen erkennt sie nicht, das bleibt beim Menschen.
//
// Gerät, Modell und Einstellung schreibt unsere Seite in die Meldung. Wer die Anfrage selbst baut, kann dort aber irgendetwas hineinschreiben. Darum gilt
// nur, was genau so aussieht wie von uns.

import { hasAhvNumber } from "../hilfe/angaben.js";

const IN_A_ROW = 5; // so viele gleiche Wörter hintereinander sind kein Zufall mehr
const MAIL = /[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+/;
const PHONE = /(?:\+|\b00)\d{1,3}[\s./-]?(?:\(0\)\s?)?\d{1,3}(?:[\s./-]?\d{2,4}){2,4}\b|\b0\d{2}[\s./-]?\d{3}(?:[\s./-]?\d{2}){2}\b/;

/** Steht darin eine Adresse oder eine Nummer, die zu einem Menschen gehört? */
export const hasContact = (text) => MAIL.test(text) || PHONE.test(text) || hasAhvNumber(text);

const DEVICE =
  /^(?:Edge|Opera|Samsung Internet|Firefox|Chrome|Safari|Unbekannter Browser)(?: \d{1,4})?(?: auf (?:iPhone|iPad|Android|Windows|Mac|Linux))?, Fenster \d{1,5} mal \d{1,5}$/;
const isNumeric = (value) =>
  typeof value === "number" || typeof value === "boolean" || (value !== null && typeof value === "object" && Object.values(value).every(isNumeric));

export const isOwnDevice = (text) => DEVICE.test(text ?? "");
export const isOwnModel = (text) => /^\d{1,3}\.\d{1,3}\.\d{1,3}, [0-9a-f]{7}$/.test(text ?? "");
export const isOwnSetting = (setting) => /^[a-z0-9_]{1,40}$/.test(setting?.scenario ?? "") && isNumeric(setting.values);

const wordsIn = (text) => text.match(/[\p{L}\p{N}]+/gu) ?? [];
const runsOf = (words, length) => Array.from({ length: Math.max(0, words.length - length + 1) }, (_, start) => words.slice(start, start + length));

/**
 * Die ersten Worte, die auch in einer Meldung stehen, sonst null. Ist eine Meldung kürzer als fünf Wörter, zählt sie als Ganzes.
 * @param {string} text was öffentlich werden soll
 * @param {string[]} sources Texte aus den Meldungen
 */
export function quoted(text, sources) {
  const words = wordsIn(text);
  for (const source of sources) {
    const theirs = wordsIn(source.toLowerCase());
    const length = Math.min(IN_A_ROW, theirs.length);
    if (length < 2) continue; // ein einzelnes Wort ist kein Satz
    const known = new Set(runsOf(theirs, length).map((run) => run.join(" ")));
    const found = runsOf(words, length).find((run) => known.has(run.join(" ").toLowerCase()));
    if (found) return found.join(" ");
  }
  return null;
}
