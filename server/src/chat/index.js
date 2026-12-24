// Baustein «chat»: Fragen an die KI. Er gehört 133.
//
// Eine Frage braucht zwei Aufrufe. Der erste ordnet sie ein und nennt Suchwörter (planChat). Damit sucht der Browser die Stellen und schickt nur deren
// Kennungen zurück. Der zweite antwortet Satz für Satz (askChat). Ob ein Satz erscheint, entscheidet der Prüfer im Browser.
//
// Gespeichert werden nur Zähler (mengen.js). Der Text einer Frage steht in keiner Tabelle und in keinem Protokoll. Frühere Antworten nimmt der Server nicht
// an, sonst legte jemand der KI Worte in den Mund.

import { personalIn } from "../../../web/static/js/plattform/fragen/persoenlich.js";
import { clock } from "../plattform/index.js";
import { events } from "../rahmen/antwort.js";
import { ApiError } from "../rahmen/fehler.js";
import { readSwitches } from "../rahmen/schalter.js";
import { setting } from "../verwaltung/einstellungen.js";
import { providerOf } from "./anbieter.js";
import { answerEvents, bookFirst, plan } from "./antworten.js";
import { amountOf, countAnswer, countQuestion, countUnknown, pauseUntil, standing } from "./mengen.js";
import { mails } from "./nacht.js";
import { browserOf, newDayPass, newPermit, usePermit } from "./pass.js";
import { factsOf, readPlaces } from "./stellen.js";

export { mails }; // nacht.js meldet auch die Prüfung jede Nacht an

const chosenProvider = async () => providerOf(await setting("chat_provider"));
const providerNow = async () => {
  const provider = await chosenProvider();
  if (!provider) throw new ApiError("unavailable", { retryAfter: 3600 });
  return provider;
};

/** Wie viel von heute schon weg ist, Form { name, used, of }. Ausgeschaltet gibt es nichts zu zählen. */
export async function amounts() {
  const provider = await chosenProvider();
  return provider && (await readSwitches()).chat ? amountOf(provider) : [];
}

function checkQuestion({ question, previous_questions: earlier = [] }) {
  if (!question.trim()) throw new ApiError("invalid", { field: "question" });
  if ([question, ...earlier].some(personalIn)) throw new ApiError("invalid", { field: "question" });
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
    return { ...found, permit: await newPermit(body) };
  },

  async askChat({ body, signal }) {
    checkQuestion(body);
    const provider = await providerNow();
    const facts = await factsOf(body.knowledge);
    if (!facts) throw new ApiError("outdated");
    const places = await readPlaces(body.knowledge, body.places);
    if (!(await usePermit(body.permit, body))) throw new ApiError("invalid", { field: "permit" });
    const { writers, resetsAt } = await standing(provider, { isPlanned: true });
    if (!writers.length) throw pauseUntil(resetsAt);
    const asked = { question: body.question, previous_questions: body.previous_questions };
    const request = { asked, facts, places, settings: body.settings, writers };
    const first = await bookFirst(request);
    if (!first) throw pauseUntil(clock.plus({ hours: 1 }));
    let onNothing;
    try {
      onNothing = await countAnswer();
    } catch (error) {
      await first.booked({ input: 0, output: 0 });
      throw error;
    }
    return events(answerEvents({ ...request, ...first, provider: provider.id, signal, onUnknown: countUnknown, onNothing }));
  },
};
