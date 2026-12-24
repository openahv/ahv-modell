// Bis wann das Team antwortet. Es schaut zweimal in der Woche in den Eingang, darum vier Tage. Ist es länger weg, sagt die Seite auch das.

import { clock } from "../plattform/index.js";
import { shiftedByHolidays } from "../verwaltung/einstellungen.js";

export const ANSWER_DAYS = { verification: 4, profile: 4, text_check: 7 };

/**
 * Liest einmal nach, ob das Team weg ist, und gibt eine Funktion zurück, die für jeden Fall die Frist nennt.
 * @returns {Promise<(kind: "verification" | "profile" | "text_check", since: string) => string>}
 */
export async function deadlines() {
  const shift = await shiftedByHolidays();
  return (kind, since) => shift(clock.plus({ days: ANSWER_DAYS[kind] }, since));
}

export const answerBy = async (kind, since) => (await deadlines())(kind, since);
