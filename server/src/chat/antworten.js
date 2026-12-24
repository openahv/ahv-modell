// Die zwei Aufrufe an die KI, ohne Netz und ohne Grenzen je Person: einordnen und antworten. Aufrufe der Schnittstelle (index.js), die Prüfung jede Nacht
// (nacht.js) und die Messung (server/betrieb/ki/) benutzen dieselben Funktionen. Jeder Aufruf bucht vorher ab, was er höchstens kostet.

import { ai } from "../plattform/index.js";
import { modelNamed } from "./anbieter.js";
import { ANSWER, inLanguage, PLAN } from "./anweisung.js";
import { reserve } from "./mengen.js";
import { placesText, slidersText } from "./stellen.js";
import { eventsFrom, readPlan } from "./zerlegen.js";

const PLAN_TOKENS = 120;
const ANSWER_TOKENS = 700;

/** Die Menge von heute reicht für keinen Aufruf mehr. */
export class NothingLeft extends Error {}

// Die Frage steht zwischen Klammern, die sie selbst nicht enthalten kann.
const plain = (text) => text.replace(/[<>]/g, " ");
const earlierText = (earlier) =>
  earlier.length ? `Frühere Fragen in diesem Gespräch:\n${earlier.map((one) => `- ${plain(one)}`).join("\n")}\n\n` : "";
const questionText = ({ question, previous_questions: earlier = [] }) => `${earlierText(earlier)}<frage>${plain(question)}</frage>`;

// Fragt der Reihe nach die Modelle, die noch dürfen. Jedes bucht zuerst ab, was es höchstens kostet, und danach zählt der echte Verbrauch.
async function ask({ models, instruction, content, maxTokens, signal }) {
  let settle = async () => {};
  const answer = await ai.ask({
    models: models.map(({ provider, model, options }) => ({ provider, model, options })),
    before: async ({ provider, model }) => {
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
 * Fragt das kleine Modell, worum es geht. Null, wenn es heute nicht mehr darf.
 * @param {(answer: object) => void} [onAnswer] bekommt danach den Verbrauch und den Namen des Modells (ki.js), für Nachtprüfung und Messung
 */
export async function plan(asked, provider, signal = null, onAnswer = () => {}) {
  const answer = await ask({ models: [provider.planner], instruction: PLAN, content: questionText(asked), maxTokens: PLAN_TOKENS, signal });
  if (!answer) return null;
  const text = await readAll(answer.pieces);
  await answer.settle();
  onAnswer(answer);
  return readPlan(text);
}

/** Alles, was die KI für eine Antwort bekommt. */
export function promptFor({ asked, facts, places, settings, language }) {
  const set = Object.keys(settings?.values ?? {}).filter((id) => Object.hasOwn(facts.sliders, id));
  return {
    instruction: `${ANSWER}\n\nDie Regler:\n${slidersText(facts)}\n\n${inLanguage(language)}`,
    content: `Die Stellen:\n\n${placesText(places, [asked.question, ...(asked.previous_questions ?? [])].join(" "))}\n\n${
      set.length ? `Im Rechner hat die Person schon verstellt: ${set.map((id) => facts.sliders[id].name).join(", ")}.\n\n` : ""
    }${questionText(asked)}`,
  };
}

/** Beantwortet eine Frage Stück für Stück, Form ChatEvent. onAnswer: wie bei plan() */
export async function* answerEvents(request) {
  const { asked, facts, places, settings = null, language, writers, provider, signal = null } = request;
  const { onUnknown = async () => {}, onAnswer = () => {} } = request;
  const answer = await ask({ models: writers, ...promptFor({ asked, facts, places, settings, language }), maxTokens: ANSWER_TOKENS, signal });
  if (!answer) throw new NothingLeft("Kein Modell darf mehr antworten");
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
