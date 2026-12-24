// Wie viel die KI heute noch antworten darf. Gezählt wird in der Tabelle «counter», nie der Text einer Frage.
//
//   chat:neuronen          je Tag, was die Aufrufe bei Cloudflare gekostet haben. Vor jedem Aufruf der Höchstbetrag, danach der echte Verbrauch
//   chat                   je Tag und je Stunde, wie viele Antworten es gab
//   chat:eingeordnet       je Tag, wie viele Fragen die KI eingeordnet hat, für alle zusammen
//   chat:anschluss:…       je Tag und Anschluss, mit dem Prüfwert von heute
//   chat:browser:…         je Tag und Tagespass
//   chat:weiss_nicht:all   je Tag, wie oft die KI nichts wusste. Bleibt eine Woche, alles andere ist nach einem Tag weg
//
// Fällt die Datenbank aus, scheitert die Abfrage, und die KI antwortet nicht. So kann nie etwas unbemerkt Geld kosten.

import { checkPuzzle, newPuzzle } from "../kern/raetsel.js";
import { clock, db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { setting } from "../verwaltung/einstellungen.js";
import { DAILY_NEURONS, mostNeurons, neurons } from "./anbieter.js";

const MOST_ANSWERS = 120; // am Tag, egal was in der Verwaltung steht (W-44)
const PLANS = 4; // Auf jede erlaubte Antwort kommen höchstens so viele eingeordnete Fragen. Sonst kostet Geld, wer nur einordnen lässt und nie die Antwort holt
const PER_BROWSER = 0.05; // danach verlangt jede Frage eine Rechenaufgabe
const FREE_CONNECTION = 0.1; // danach verlangt dieser Anschluss für jede Frage eine Rechenaufgabe, auch mit immer neuen Tagespässen
const PER_CONNECTION = 0.25; // danach ist für diesen Anschluss Schluss

// Welcher Teil der Tagesmenge bis zum Ende einer Stunde offen ist (Weltzeit). Ein Stück ist sofort da, der Rest kommt über den Tag dazu. So braucht ein
// Ansturm am Morgen nicht den ganzen Tag auf. Was eine Stunde nicht braucht, geht an die nächste.
const AT_ONCE = 0.15;
const WEIGHTS = [1, 1, 1, 1, 2, 4, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 5, 4, 2, 1];
const SUM = WEIGHTS.reduce((sum, weight) => sum + weight, 0);
const shareOf = (hour) => AT_ONCE + ((1 - AT_ONCE) * WEIGHTS.slice(0, hour + 1).reduce((sum, weight) => sum + weight, 0)) / SUM;
const hourNow = () => Number(clock.now().slice(11, 13));

const SQL_ADD =
  "INSERT INTO counter (name, period, value) VALUES (?, ?, ?) ON CONFLICT (name, period) DO UPDATE SET value = value + excluded.value RETURNING value";
const add = (name, amount = 1, period = clock.day()) => db.value(SQL_ADD, name, period, amount);
const read = async (name) => (await db.value("SELECT value FROM counter WHERE name = ? AND period = ?", name, clock.day())) ?? 0;

/** Antworten je Tag, so wie es das Team eingestellt hat, nie mehr als die harte Grenze. */
export async function answersPerDay() {
  const wanted = Number.parseInt(await setting("chat_per_day"), 10);
  return Number.isFinite(wanted) ? Math.min(Math.max(wanted, 0), MOST_ANSWERS) : 0;
}

const nextDay = () => `${clock.plus({ days: 1 }).slice(0, 10)}T00:00:00.000Z`;

// Die erste volle Stunde heute, ab der mehr als dieser Teil der Tagesmenge offen ist, sonst Mitternacht.
function openAgain(needed) {
  for (let hour = hourNow() + 1; hour < 24; hour += 1)
    if (shareOf(hour) > needed) return `${clock.day()}T${String(hour).padStart(2, "0")}:00:00.000Z`;
  return nextDay();
}

const TYPICAL = { input: 5500, output: 350 }; // Tokens einer gewöhnlichen Antwort, nur für die Anzeige «noch rund 40 Fragen»
const LARGEST = { input: 8500, output: 700 }; // und einer grossen. Reicht der Rest dafür nicht, sagt die Seite schon vorher, dass Pause ist

/**
 * Wo die KI gerade steht.
 * @param {ReturnType<import("./anbieter.js").providerOf>} provider
 * @param {{ isPlanned?: boolean }} [question] isPlanned: Die Frage ist schon eingeordnet, es fehlt nur noch die Antwort
 * @returns {Promise<{ stage: "smart" | "small" | "search", writers: object[], remaining: number, resetsAt: string | null }>}
 *   writers: die Modelle, die jetzt noch antworten dürfen, der Reihe nach. resetsAt: wann es weitergeht, wenn keines mehr darf
 */
export async function standing(provider, { isPlanned = false } = {}) {
  const [limit, answered, used] = [await answersPerDay(), await read("chat"), await read("chat:neuronen")];
  const plansLeft = isPlanned ? Number.POSITIVE_INFINITY : limit * PLANS - (await read("chat:eingeordnet"));
  const share = shareOf(hourNow());
  const writers = provider.writers.filter(({ until }) => used < until * share);
  const isFull = answered >= limit || plansLeft <= 0;
  // Wie viele Antworten der Rest der Menge noch hergibt, jedes Modell bis zu seiner Grenze.
  let spent = used;
  let left = 0;
  for (const writer of provider.writers) {
    const each = neurons(writer, TYPICAL);
    const room = Math.max(0, writer.until - spent);
    left += !each ? limit : room >= neurons(writer, LARGEST) ? Math.floor(room / each) : 0;
    spent = Math.max(spent, Math.min(writer.until, DAILY_NEURONS));
  }
  const remaining = isFull ? 0 : Math.min(limit - answered, left, plansLeft);
  if (!isFull && writers.length && remaining > 0) return { stage: writers[0].stage, writers, remaining, resetsAt: null };
  const isSpent = isFull || used >= DAILY_NEURONS || remaining === 0;
  return { stage: "search", writers: [], remaining: isSpent ? 0 : remaining, resetsAt: isSpent ? nextDay() : openAgain(used / DAILY_NEURONS) };
}

/** Der Fehler, wenn gerade kein Modell antworten darf: Die Seite sagt, wann es weitergeht. */
export const pauseUntil = (time) => new ApiError("too_many", { retryAfter: Math.max(1, clock.secondsUntil(time)) });

/**
 * Bucht ab, was ein Aufruf höchstens kosten kann. Reicht der Rest dafür nicht, geht die Buchung zurück, und das Modell wird nicht gefragt.
 * @param {{ until?: number }} model until: bis zu diesem Verbrauch am Tag darf dieses Modell antworten
 * @returns {Promise<null | ((usage: { input: number, output: number } | null) => Promise<void>)>} berichtigt danach mit dem echten Verbrauch. Ohne
 *   Angabe des Dienstes bleibt der Höchstbetrag stehen
 */
export async function reserve(model, text, maxTokens) {
  const most = mostNeurons(model, text, maxTokens);
  if (!most) return async () => {};
  const day = clock.day();
  const booked = await add("chat:neuronen", most, day);
  if (booked > DAILY_NEURONS || booked - most >= (model.until ?? DAILY_NEURONS) * shareOf(hourNow())) {
    await add("chat:neuronen", -most, day);
    return null;
  }
  return async (usage) => {
    if (usage) await add("chat:neuronen", neurons(model, usage) - most, day);
  };
}

/**
 * Wie viele Fragen heute schon beantwortet sind und wie viele es noch werden können, für die Verwaltung und die Mail bei 80 Prozent. Der Rest rechnet auch
 * die Neuronen ein. used und of: Antworten
 */
export async function amountOf(provider) {
  if (!(await answersPerDay())) return [];
  const [{ remaining }, answered] = [await standing(provider), await read("chat")];
  const of = Math.max(answered + remaining, 1);
  return [{ name: "chat", used: remaining ? answered : of, of }];
}

/** Zählt eine Frage gegen die Grenzen je Browser, je Anschluss und für alle zusammen. Wirft «task_needed» oder «too_many». */
export async function countQuestion({ connection, browser, task }) {
  const limit = await answersPerDay();
  const most = Math.ceil(limit * PER_CONNECTION);
  const name = `chat:anschluss:${connection}`;
  const before = await read(name);
  if (before >= most) throw pauseUntil(nextDay());
  const asked = browser ? await add(`chat:browser:${browser}`) : Number.POSITIVE_INFINITY;
  const isMuch = asked > Math.ceil(limit * PER_BROWSER) || before >= Math.ceil(limit * FREE_CONNECTION);
  if (isMuch && !(await checkPuzzle(task ?? null))) throw new ApiError("task_needed", { task: await newPuzzle() });
  if ((await add(name)) > most) throw pauseUntil(nextDay());
  if ((await add("chat:eingeordnet")) > limit * PLANS) throw pauseUntil(nextDay());
}

/**
 * Zählt eine Antwort. Wirft, wenn die Tagesmenge erreicht ist.
 * @returns {Promise<() => Promise<void>>} nimmt sie wieder weg, wenn kein Modell auch nur ein Wort schrieb. Sonst wäre nach einer Störung beim Dienst der
 *   ganze Tag aufgebraucht
 */
export async function countAnswer() {
  const periods = [clock.day(), clock.now().slice(0, 13)];
  if ((await add("chat", 1, periods[0])) > (await answersPerDay())) {
    await add("chat", -1, periods[0]);
    throw pauseUntil(nextDay());
  }
  await add("chat", 1, periods[1]);
  return async () => {
    for (const period of periods) await add("chat", -1, period);
  };
}

export const countUnknown = () => add("chat:weiss_nicht:all");
