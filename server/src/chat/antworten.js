// Die zwei Aufrufe an die KI, ohne Netz und ohne Grenzen je Person: einordnen und antworten. Aufrufe der Schnittstelle (index.js), die Prüfung jede Nacht
// (nacht.js) und die Messung (server/betrieb/ki/) benutzen dieselben Funktionen. Jeder Aufruf bucht vorher ab, was er höchstens kostet.

import { dayHere } from "../../../web/static/js/plattform/fragen/gueltig.js";
import { ai, clock } from "../plattform/index.js";
import { isSameModel, modelNamed } from "./anbieter.js";
import { ANSWER, PLAN } from "./anweisung.js";
import { reserve } from "./mengen.js";
import { placesText, slidersText } from "./stellen.js";
import { eventsFrom, readPlan } from "./zerlegen.js";

const PLAN_TOKENS = 120;
const ANSWER_TOKENS = 700;
const HURRY = 4500; // Millisekunden bis zum ersten Wort, wenn danach noch ein Modell bereitsteht. Der Browser wartet nur zehn Sekunden auf alles zusammen

/** Die Menge von heute reicht für keinen Aufruf mehr. */
export class NothingLeft extends Error {}

// Die Frage steht zwischen Klammern, die sie selbst nicht enthalten kann.
const plain = (text) => text.replace(/[<>]/g, " ");
const earlierText = (earlier) =>
  earlier.length ? `Frühere Fragen in diesem Gespräch:\n${earlier.map((one) => `- ${plain(one)}`).join("\n")}\n\n` : "";
const questionText = ({ question, previous_questions: earlier = [] }) => `${earlierText(earlier)}<frage>${plain(question)}</frage>`;

// Fragt der Reihe nach die Modelle, die noch dürfen. Jedes bucht zuerst ab, was es höchstens kostet, und danach zählt der echte Verbrauch.
// booked: Das erste ist schon abgebucht (bookFirst).
async function ask({ models, instruction, content, maxTokens, signal, booked: already = null }) {
  let settle = async () => {};
  const answer = await ai.ask({
    models: models.map(({ provider, model, options }) => ({
      provider,
      model,
      options,
      accepts: (named) => isSameModel(modelNamed(provider, model), named),
    })),
    ...(models.length > 1 ? { patience: HURRY } : {}),
    before: async ({ provider, model }) => {
      if (already) {
        [settle, already] = [already, null];
        return true;
      }
      const entry = models.find((one) => one.provider === provider && one.model === model);
      const booked = await reserve(entry, instruction + content, maxTokens);
      if (booked) settle = booked;
      return booked !== null;
    },
    signal,
    instruction,
    messages: [{ role: "user", content }],
    maxTokens,
  });
  // «answer» bekommt seinen Verbrauch erst nach dem letzten Stück, darum bleibt es dasselbe Objekt.
  return answer && Object.assign(answer, { name: modelNamed(answer.provider, answer.model).name, settle: () => settle(answer.usage) });
}

async function readAll(pieces) {
  let text = "";
  for await (const piece of pieces) text += piece;
  return text;
}

/**
 * Fragt das kleine Modell, worum es geht. Fällt es aus, ordnet eines der anderen ein. Null, wenn heute keines mehr darf.
 * @param {(answer: object) => void} [onAnswer] bekommt danach den Verbrauch und den Namen des Modells (ki.js), für Nachtprüfung und Messung
 */
export async function plan(asked, provider, signal = null, onAnswer = () => {}) {
  const others = provider.writers.filter(({ model }) => model !== provider.planner.model);
  const answer = await ask({
    models: [provider.planner, ...others],
    instruction: PLAN,
    content: questionText(asked),
    maxTokens: PLAN_TOKENS,
    signal,
  });
  if (!answer) return null;
  const text = await readAll(answer.pieces);
  await answer.settle();
  onAnswer(answer);
  return readPlan(text);
}

/** Alles, was die KI für eine Antwort bekommt. */
export function promptFor({ asked, facts, places, settings = null }) {
  const now = new Date(clock.now());
  const today = new Intl.DateTimeFormat("de-CH", { dateStyle: "long", timeZone: "Europe/Zurich" }).format(now);
  const set = Object.keys(settings?.values ?? {}).filter((id) => Object.hasOwn(facts.sliders, id));
  return {
    instruction: `${ANSWER}\n\nDie Regler:\n${slidersText(facts)}`,
    content: `Die Stellen:\n\n${placesText(places, [asked.question, ...(asked.previous_questions ?? [])].join(" "), dayHere(now))}\n\n${
      set.length ? `Im Rechner hat die Person schon verstellt: ${set.map((id) => facts.sliders[id].name).join(", ")}.\n\n` : ""
    }Heute ist der ${today}.\n\n${questionText(asked)}`,
  };
}

/**
 * Bucht das erste Modell ab, das noch darf. So erfährt die Person vor dem Strom, wenn die Menge nicht mehr reicht, und nicht als abgebrochene Leitung.
 * @returns {Promise<{ writers: object[], booked: Function } | null>} beides gehört in answerEvents(). Null, wenn keines mehr darf
 */
export async function bookFirst(request) {
  const { instruction, content } = promptFor(request);
  for (const [i, writer] of request.writers.entries()) {
    const booked = await reserve(writer, instruction + content, ANSWER_TOKENS);
    if (booked) return { writers: request.writers.slice(i), booked };
  }
  return null;
}

/** Beantwortet eine Frage Stück für Stück, Form ChatEvent. onAnswer: wie bei plan(). onNothing: Kein Modell schrieb auch nur ein Wort */
export async function* answerEvents(request) {
  const { writers, booked = null, provider, facts, signal = null } = request;
  const { onUnknown = async () => {}, onAnswer = () => {}, onNothing = async () => {} } = request;
  let answer;
  try {
    answer = await ask({ models: writers, booked, ...promptFor(request), maxTokens: ANSWER_TOKENS, signal });
    if (!answer) throw new NothingLeft("Kein Modell darf mehr antworten");
  } catch (error) {
    if (!signal?.aborted) await onNothing();
    throw error;
  }
  try {
    for await (const event of eventsFrom(answer.pieces, facts)) {
      if (event.type === "unknown") await onUnknown();
      yield event;
    }
  } finally {
    await answer.settle();
    onAnswer(answer);
  }
  yield { type: "done", provider, model: answer.name };
}
