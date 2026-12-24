// Bis wann das Team antwortet, und bis wann eine Person Einspruch erheben kann. Das Team schaut zweimal in der Woche in den Eingang, darum vier Tage. Ist es
// länger weg, sagt die Seite auch das.

import { clock } from "../plattform/index.js";
import { shiftedByHolidays } from "../verwaltung/einstellungen.js";

export const ANSWER_DAYS = { verification: 4, profile: 4, text_check: 7 };
const OBJECT = { days: 183 }; // sechs Monate, gleich lang wie bei einer Fassung. Ob einer geht, prüft am Ende meldungen/einspruch.js

/** Bis wann ein Einspruch gegen diesen Entscheid geht, oder null. Was die Seite vorläufig verbarg, schaut ohnehin noch ein Mensch an. */
export function objectUntil(by, at) {
  const until = clock.plus(OBJECT, at);
  return by === "system" || until <= clock.now() ? null : until;
}

/**
 * Liest einmal nach, ob das Team weg ist, und gibt eine Funktion zurück, die für jeden Fall die Frist nennt.
 * @returns {Promise<(kind: "verification" | "profile" | "text_check", since: string) => string>}
 */
export async function deadlines() {
  const shift = await shiftedByHolidays();
  return (kind, since) => shift(clock.plus({ days: ANSWER_DAYS[kind] }, since));
}

export const answerBy = async (kind, since) => (await deadlines())(kind, since);
