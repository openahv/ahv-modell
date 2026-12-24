// Baustein «chat»: Fragen an die KI. Er gehört 133.
//
// Eine Frage braucht zwei Aufrufe. Der erste ordnet sie ein und nennt Suchwörter (planChat). Damit sucht der Browser die Stellen und schickt nur deren
// Kennungen zurück. Der zweite antwortet Satz für Satz (askChat). Ob ein Satz erscheint, entscheidet der Prüfer im Browser.
//
// Gespeichert werden nur Zähler (mengen.js). Der Text einer Frage steht in keiner Tabelle und in keinem Protokoll. Frühere Antworten nimmt der Server nicht
// an, sonst legte jemand der KI Worte in den Mund.

import { personalIn } from "../../../web/static/js/plattform/fragen/persoenlich.js";
import { ai, clock } from "../plattform/index.js";
import { events } from "../rahmen/antwort.js";
import { ApiError } from "../rahmen/fehler.js";
import { readSwitches } from "../rahmen/schalter.js";
import { setting } from "../verwaltung/einstellungen.js";
import { modelNamed, providerOf } from "./anbieter.js";
import { ANSWER, inLanguage, PLAN } from "./anweisung.js";
import { countAnswer, countQuestion, countUnknown, pauseUntil, reserve, standing } from "./mengen.js";
import { browserOf, newDayPass, newPermit, usePermit } from "./pass.js";
import { factsOf, placesText, readPlaces, slidersText } from "./stellen.js";
import { eventsFrom, readPlan } from "./zerlegen.js";

const PLAN_TOKENS = 120;
const ANSWER_TOKENS = 700;

const chosenProvider = async () => providerOf(await setting("chat_provider"));
const providerNow = async () => {
  const provider = await chosenProvider();
  if (!provider) throw new ApiError("unavailable", { retryAfter: 3600 });
  return provider;
};

// Die Frage steht zwischen Klammern, die sie selbst nicht enthalten kann.
const plain = (text) => text.replace(/[<>]/g, " ");
const earlierText = (earlier) =>
  earlier.length ? `Frühere Fragen in diesem Gespräch:\n${earlier.map((one) => `- ${plain(one)}`).join("\n")}\n\n` : "";
const questionText = ({ question, previous_questions: earlier = [] }) => `${earlierText(earlier)}<frage>${plain(question)}</frage>`;

function checkQuestion({ question, previous_questions: earlier = [] }) {
  if (!question.trim()) throw new ApiError("invalid", { field: "question" });
  if ([question, ...earlier].some(personalIn)) throw new ApiError("invalid", { field: "question" });
}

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
  return answer && { ...answer, name: modelNamed(answer.provider, answer.model).name, settle: () => settle(answer.usage) };
}

async function readAll(pieces) {
  let text = "";
  for await (const piece of pieces) text += piece;
  return text;
}

/** Fragt das kleine Modell, worum es geht. Auch die Messung ruft das auf (server/betrieb/ki/). */
export async function plan(asked, provider, signal = null) {
  const answer = await ask({ models: [provider.planner], instruction: PLAN, content: questionText(asked), maxTokens: PLAN_TOKENS, signal });
  if (!answer) return null;
  const text = await readAll(answer.pieces);
  await answer.settle();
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

/** Beantwortet eine Frage Stück für Stück, Form ChatEvent. Auch die Messung ruft das auf. */
export async function* answerEvents({ asked, facts, places, settings, language, writers, provider, signal, onUnknown = async () => {} }) {
  const answer = await ask({ models: writers, ...promptFor({ asked, facts, places, settings, language }), maxTokens: ANSWER_TOKENS, signal });
  if (!answer) throw new Error("Kein Modell darf mehr antworten");
  try {
    for await (const event of eventsFrom(answer.pieces, facts)) {
      if (event.type === "unknown") await onUnknown();
      yield event;
    }
  } finally {
    await answer.settle();
  }
  yield { type: "done", provider, model: answer.name };
}

/** Aufrufe aus der Schnittstelle. Der Name ist die operationId, die Funktion bekommt { path, query, body, member, … }. */
export const routes = {
  async getChatStatus() {
    const provider = await chosenProvider();
    const { chat: isOn, platform } = await readSwitches();
    const base = { day_pass: await newDayPass() };
    if (!provider || !isOn || !platform)
      return { ...base, available: false, remaining: null, resets_at: null, provider: "none", model: "", stage: "search" };
    const { stage, writers, remaining, resetsAt } = await standing(provider);
    const model = (writers[0] ?? provider.writers[0]).name;
    return { ...base, available: stage !== "search", remaining, resets_at: resetsAt, provider: provider.id, model, stage };
  },

  async planChat({ body, connection, signal }) {
    checkQuestion(body);
    const provider = await providerNow();
    const { stage, resetsAt } = await standing(provider);
    if (stage === "search") throw pauseUntil(resetsAt);
    await countQuestion({ connection, browser: await browserOf(body.day_pass), task: body.task });
    const found = await plan(body, provider, signal);
    if (!found) throw pauseUntil(clock.plus({ hours: 1 }));
    return { ...found, permit: await newPermit(body, found) };
  },

  async askChat({ body, signal }) {
    checkQuestion(body);
    const provider = await providerNow();
    const facts = await factsOf(body.knowledge);
    if (!facts) throw new ApiError("outdated");
    const places = await readPlaces(body.knowledge, body.places);
    const permit = await usePermit(body.permit, body);
    if (!permit) throw new ApiError("invalid", { field: "permit" });
    const { writers, resetsAt } = await standing(provider);
    if (!writers.length) throw pauseUntil(resetsAt);
    await countAnswer();
    const asked = { question: body.question, previous_questions: body.previous_questions };
    return events(
      answerEvents({
        asked,
        facts,
        places,
        settings: body.settings,
        language: permit.language,
        writers,
        provider: provider.id,
        signal,
        onUnknown: countUnknown,
      }),
    );
  },
};
