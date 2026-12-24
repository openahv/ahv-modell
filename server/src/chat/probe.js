// Eine Frage auf demselben Weg wie im Browser: einordnen, Stellen suchen, antworten, jeden Satz prüfen. So gehen die Prüfung jede Nacht (nacht.js) und die
// Messung (server/betrieb/ki/). Was sie sehen, sähen auch die Leute.

import { placesFor } from "../../../web/static/js/plattform/fragen/auswahl.js";
import { released } from "../../../web/static/js/plattform/fragen/freigabe.js";
import { files } from "../plattform/index.js";
import { answerEvents, NothingLeft, plan } from "./antworten.js";

const need = async (path) => {
  const content = await files.json(path);
  if (!content) throw new Error(`${path} fehlt in der gebauten Seite`);
  return content;
};

/** Die Wissensbasis der gebauten Seite, so wie sie der Browser lädt. */
export async function siteKnowledge() {
  const { commit_short: commit } = await need("daten/stand.json");
  const [index, facts] = await Promise.all([need(`daten/wissen/index-${commit}.json`), need(`daten/wissen/chat-${commit}.json`)]);
  return { index, facts, readPlace: (id) => need(`daten/wissen/${commit}/${id}.json`) };
}

/**
 * Stellt eine Frage und gibt alles zurück, was dabei geschah.
 * @param {{ question: string, earlier?: string[], page?: string }} asked
 * @param {{ knowledge: object, provider: object, writers: object[], signal?: AbortSignal | null }} how writers: die Modelle, die der Reihe nach antworten dürfen
 * @returns {Promise<{ plan: object, places: object[], raw: object[], shown: object[], calls: object[], firstAfter: number | null, tookMs: number }>}
 *   raw: was das Modell schrieb. shown: was davon erscheinen darf. calls: Verbrauch und Name je Aufruf. firstAfter: Millisekunden bis zum ersten Satz
 * @throws {NothingLeft} wenn die Menge von heute nicht reicht
 */
export async function askOnce({ question, earlier = [], page = "" }, { knowledge, provider, writers, signal = null }) {
  const { index, facts, readPlace } = knowledge;
  const asked = { question, ...(earlier.length ? { previous_questions: earlier } : {}) };
  const started = performance.now();
  const calls = [];
  const noteCall = ({ model, named, usage, swapped = [] }) =>
    calls.push(...swapped.map((one) => ({ model: one.model, named: one.named, usage: null })), { model, named, usage });
  const found = await plan(asked, provider, signal, noteCall);
  if (!found) throw new NothingLeft("Das kleine Modell darf heute nicht mehr");
  const result = { plan: found, places: [], raw: [], shown: [], calls, firstAfter: null };
  const finished = () => ({ ...result, tookMs: Math.round(performance.now() - started) });

  const fixed = index.cases[found.case];
  if (fixed) result.shown.push({ type: "fixed", name: found.case, text: fixed.text });
  if (fixed && found.case !== "legal") return finished();
  result.places = await placesFor(index, { question, terms: found.terms, earlier, page, language: found.language }, readPlace);
  if (!result.places.length) {
    result.shown.push({ type: "unknown", text: index.cases.unknown.text });
    return finished();
  }
  async function* noted() {
    const events = answerEvents({
      asked,
      facts,
      places: result.places,
      writers,
      provider: provider.id,
      signal,
      onAnswer: noteCall,
    });
    for await (const event of events) {
      result.raw.push(event);
      yield event;
    }
  }
  for await (const event of released(noted(), { index, facts, places: result.places, question, earlier, language: found.language })) {
    if (fixed && event.type === "unknown") continue; // wie in gespraech.js
    result.firstAfter ??= event.type === "held" ? null : Math.round(performance.now() - started);
    result.shown.push(event);
  }
  return finished();
}
