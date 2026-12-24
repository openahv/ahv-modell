// Bis wann das Team antwortet. Es schaut zweimal in der Woche in den Eingang, darum vier Tage. Ist es länger weg, sagt die Seite auch das.

import { clock } from "../plattform/index.js";
import { setting } from "../verwaltung/einstellungen.js";

export const ANSWER_DAYS = { verification: 4, profile: 4, text_check: 7 };

/**
 * Liest einmal nach, ob das Team weg ist, und gibt eine Funktion zurück, die für jeden Fall die Frist nennt.
 * @returns {Promise<(kind: "verification" | "profile" | "text_check", since: string) => string>}
 */
export async function deadlines() {
  const away = (await setting("away_until")).slice(0, 10);
  const back = /^\d{4}-\d{2}-\d{2}$/.test(away) ? clock.plus({ days: 1 }, `${away}T00:00:00.000Z`) : "";
  return (kind, since) => {
    const due = clock.plus({ days: ANSWER_DAYS[kind] }, since);
    return due.slice(0, 10) <= away ? back || due : due;
  };
}

export const answerBy = async (kind, since) => (await deadlines())(kind, since);
