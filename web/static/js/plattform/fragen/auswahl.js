// Welche Stellen der Wissensbasis an die KI gehen: höchstens zehn, die besten zuerst. Auch die Messung wählt damit aus (server/betrieb/ki/).

import { hitsFor } from "./suchlogik.js";

const PLACES = 10;
const SOFT = 3; // je grösser, desto weniger zählt der erste Platz mehr als der zehnte
const HEAD = 3; // So viele Treffer der gewöhnlichen Suche stehen fest
const WITH_SOURCE = 2; // Zu so vielen fertigen Antworten geht auch ihre wichtigste Quelle mit

// Fertige Antworten stehen fast immer zuvorderst. Damit auch Gesetz, Regler, Entscheid und Zahlen eine Chance haben, kommt von jeder Art das Beste dazu.
// Gemessen mit den 240 Prüffragen: Die erwartete Stelle ist bei 96 von 100 Fragen zur Seite und 34 von 40 zum Recht dabei, noch ohne Suchwörter der KI.
const KINDS = { law: 3, parameter: 1, decision: 1, number: 1 };

const TOO_FAR = "antwort.wie_weit"; // Nennt die Frage ein Jahr, das das Modell nicht rechnet, gehört diese Antwort dazu
const isTooFar = (question, [, last]) => (question.match(/(?<!\d)2\d{3}(?!\d)/g) ?? []).some((year) => Number(year) > last);

/**
 * Die Stellen, die an die KI gehen, mit ihrem Text. Gesucht wird mit der Frage allein und mit den Fachwörtern dazu, die das kleine Modell nennt. Was in
 * mehreren Listen weit vorn steht, gewinnt.
 * @param {object} index der Index der Suche
 * @param {{ question: string, terms?: string[], earlier?: string[], page?: string, language?: string, today?: string }} asked earlier: Eine Rückfrage
 *   wie «Und mit 67?» sagt allein nicht, worum es geht. language: Ist die Frage nicht deutsch, zählen nur die Suchwörter
 * @param {(id: string) => Promise<object>} load holt eine Stelle. Lädt eine nicht, fehlt sie
 * @returns {Promise<object[]>}
 */
export async function placesFor(index, { question, terms = [], earlier = [], page = "", language = "de", today }, load) {
  const search = (text, more) => hitsFor(index, text, page, { weak: true, fresh: true, ...(today ? { today } : {}), ...more }).map(({ id }) => id);
  const whole = earlier.length ? `${earlier.at(-1)} ${question}` : question;
  // Steht die Frage in Mundart oder in einer anderen Sprache, ist das erste Suchwort ihre Übersetzung, ein ganzer Satz.
  const translated = terms[0]?.trim().split(/\s+/).length > 3 ? terms[0] : "";
  const isGerman = language === "de" || !terms.length;
  const queries = [
    ...(translated ? [[translated, 1]] : []),
    ...(isGerman ? [[question, translated ? 0.3 : 1]] : []),
    ...(isGerman && terms.length ? [[`${whole} ${terms.join(" ")}`, 1]] : []),
    ...(terms.length ? [[terms.join(" "), 0.6]] : []),
    ...(isGerman && earlier.length ? [[whole, 0.8]] : []),
  ];
  const points = new Map();
  for (const [text, weight] of queries)
    for (const [rank, id] of search(text, { count: PLACES }).entries()) points.set(id, (points.get(id) ?? 0) + weight / (SOFT + rank));
  const ranked = [...points].sort(([, a], [, b]) => b - a).map(([id]) => id);

  const loaded = new Map();
  const get = (id) => {
    if (!loaded.has(id))
      loaded.set(
        id,
        load(id).catch(() => null),
      );
    return loaded.get(id);
  };
  const isAnswer = (id) => id.startsWith("antwort.");
  const head = await Promise.all(
    ranked
      .slice(0, HEAD)
      .map(async (id, rank) => [
        id,
        ...(rank < WITH_SOURCE && isAnswer(id) ? ((await get(id))?.read ?? []).slice(0, 1).map((source) => source.id) : []),
      ]),
  );
  const best = queries.slice(0, 2).map(([text]) => text);
  const byKind = Object.entries(KINDS).flatMap(([kind, count]) =>
    [...new Set(best.flatMap((text) => search(text, { kinds: [kind], count })))].slice(0, count),
  );
  const chosen = [...new Set([...(isTooFar(question, index.rules.years) ? [TOO_FAR] : []), ...head.flat(), ...byKind, ...ranked])].slice(0, PLACES);
  return (await Promise.all(chosen.map(get))).filter(Boolean);
}
