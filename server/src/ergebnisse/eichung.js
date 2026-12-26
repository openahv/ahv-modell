// Rechnet der Browser richtig, der ein Ergebnis ablegen will? Er schickt die Zahlen von drei Einstellungen mit, deren Ergebnis der Bau der Seite
// kennt (web/recht/eichung.yaml, W-47).

import { files } from "../plattform/index.js";

/** So weit darf eine Zahl abweichen, relativ. Unter eins gilt dieselbe Grenze absolut, das ist ein Franken im Jahr oder weniger. */
export const TOLERANCE = 1e-9;

/** Stimmen zwei Zahlen auf neun Stellen überein? */
export const isClose = (number, expected) => Math.abs(number - expected) <= TOLERANCE * Math.max(1, Math.abs(expected));

/**
 * Stimmen die Zahlen der Eichung mit denen des Baus überein? Fehlt die Datei des Baus, stimmt nichts.
 * @param {number[]} numbers was der Browser gerechnet hat, der Reihe nach
 * @returns {Promise<boolean>}
 */
export async function isCalibrated(numbers) {
  const known = await files.json("daten/recht/eichung.json");
  const expected = known?.numbers ?? [];
  return expected.length > 0 && numbers.length === expected.length && numbers.every((number, index) => isClose(number, expected[index]));
}
