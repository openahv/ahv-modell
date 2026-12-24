// Ein Gespräch mit der KI, ohne Bildschirm: einordnen, Stellen suchen, fragen und jeden Satz prüfen. Was hier herauskommt, darf die Ansicht zeigen.
//
// Der Server merkt sich nichts davon. Frühere Fragen gehen mit, damit «Und mit 67?» einen Sinn hat, frühere Antworten nie.

import { ApiError, call, stream } from "../api.js";
import { loadData } from "../daten.js";
import { placesFor } from "./auswahl.js";
import { released } from "./freigabe.js";
import { personalIn } from "./persoenlich.js";
import { entryOf, hitsFor, knowledge, placeOf } from "./suchlogik.js";

const PATIENCE = 10_000; // So lange wartet jemand auf das erste Wort. Danach gilt, was die Suche gefunden hat
const SILENCE = 20_000; // Schweigt die KI mitten in der Antwort so lange, ist Schluss
const EARLIER = 3; // So viele frühere Fragen gehen mit
const OPTIONS = 3; // So viele Beispiele, wenn die Frage keinen Wert nennt

// Zählt die Fragen dieses Fensters einen Tag lang (Weltzeit). Der Pass steht nirgends sonst, auch nicht im Speicher des Browsers.
let pass = "";
let passDay = "";

/** Ob die KI bereit ist und welches Modell antwortet (ChatStatus). Null, wenn der Server nicht antwortet. */
export async function chatStatus() {
  try {
    const status = await call("GET", "/chat/status");
    const today = new Date().toISOString().slice(0, 10);
    if (passDay !== today) [pass, passDay] = [status.day_pass, today];
    return status;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return null;
  }
}

// Die Ereignisse des Stroms, jedes rechtzeitig. Wer aufhört zu lesen, beendet auch den Strom.
async function* inTime(events, wait) {
  const reader = events[Symbol.asyncIterator]();
  try {
    for (let next = await wait(reader.next()); !next.done; next = await wait(reader.next())) yield next.value;
  } finally {
    reader.return?.().catch?.(() => {});
  }
}

// Die fertigen Antworten, die am besten zur Frage passen, als Beispiele.
async function optionsFor(ids, index, question, page) {
  const ranks = new Map(hitsFor(index, question, page, { weak: true, count: 100 }).map(({ id }, rank) => [id, rank]));
  const sorted = [...new Set(ids)].sort((a, b) => (ranks.get(a) ?? 999) - (ranks.get(b) ?? 999));
  return (await Promise.all(sorted.slice(0, OPTIONS).map(entryOf))).filter(Boolean);
}

/**
 * Beantwortet eine Frage, Stück für Stück. Jedes Stück darf dastehen, so wie es kommt.
 *
 *   { type: "personal", kind }              in der Frage steht zum Beispiel eine Telefonnummer. Nichts ging hinaus
 *   { type: "language", language }          die Frage ist nicht deutsch, die Antwort schon. Nur deutsche Sätze lassen sich prüfen
 *   { type: "fixed", name, text, place }    ein fester Satz, zum Beispiel weil jemand eine Empfehlung will
 *   { type: "options", entries }            fertige Antworten, wenn die Frage keinen Wert nennt
 *   { type: "late" }                        nach zehn Sekunden war noch nichts da, oder die Antwort bricht hier ab
 *   { type: "done", provider, model }       fertig. Ohne model hat keine KI geantwortet
 *
 * Dazu kommen «sentence», «run», «limits», «unknown» und «held», siehe freigabe.js.
 *
 * @param {{ question: string, earlier?: string[], page?: string, settings?: object | null, signal?: AbortSignal | null }} asked
 * @throws {ApiError} wenn der Server nicht will oder die Leitung abbricht. Was schon dasteht, bleibt richtig
 */
export async function* answerTo({ question, earlier = [], page = "", settings = null, signal = null, patience = PATIENCE }) {
  const kind = personalIn(question);
  if (kind) return yield { type: "personal", kind };

  // Kommt zu lange nichts, ist Schluss, ebenso wenn die Person abbricht.
  const stop = new AbortController();
  const end = () => stop.abort();
  signal?.addEventListener("abort", end, { once: true });
  let timer = setTimeout(end, patience);
  const onEvent = () => {
    clearTimeout(timer);
    timer = setTimeout(end, SILENCE);
  };
  const stopped = new Promise((_, reject) => stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true }));
  stopped.catch(() => {});
  const wait = (promise) => Promise.race([promise, stopped]);

  try {
    yield* events({ question, earlier: earlier.slice(-EARLIER), page, settings }, { wait, signal: stop.signal, onEvent });
  } catch (error) {
    if (!stop.signal.aborted) throw error;
    if (!signal?.aborted) yield { type: "late" };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", end);
    stop.abort();
  }
}

async function* events({ question, earlier, page, settings }, { wait, signal, onEvent }) {
  const asked = { question, ...(earlier.length ? { previous_questions: earlier } : {}), ...(page ? { page } : {}) };
  const index = await wait(knowledge());
  const [facts, plan] = await wait(
    Promise.all([
      loadData(`wissen/chat-${index.commit}`),
      call("POST", "/chat/plan", { ...asked, ...(pass ? { day_pass: pass } : {}) }, { signal, patience: PATIENCE }),
    ]),
  );
  if (plan.language !== "de") yield { type: "language", language: plan.language };
  const fixed = index.cases[plan.case];
  if (fixed) {
    onEvent();
    yield { type: "fixed", name: plan.case, text: fixed.text, place: await entryOf(fixed.place) };
    // Zu einer Rechtsfrage folgt die allgemeine Regel aus dem Gesetz. Sonst bleibt es beim festen Satz.
    if (plan.case !== "legal") return yield { type: "done", provider: "none", model: "" };
  }
  const places = await wait(placesFor(index, { question, terms: plan.terms, earlier, page, language: plan.language }, placeOf));
  if (!places.length) {
    onEvent();
    yield { type: "unknown", text: index.cases.unknown.text };
    return yield { type: "done", provider: "none", model: "" };
  }
  const reply = stream("/chat", { ...asked, permit: plan.permit, knowledge: index.commit, places: places.map(({ id }) => id), settings }, { signal });
  for await (const event of released(inTime(reply, wait), { index, facts, places, question, earlier, language: plan.language })) {
    onEvent();
    if (fixed && event.type === "unknown") continue; // Der feste Satz sagt schon, wer hilft
    yield event.type === "options" ? { type: "options", entries: await optionsFor(event.ids, index, question, page) } : event;
  }
}
