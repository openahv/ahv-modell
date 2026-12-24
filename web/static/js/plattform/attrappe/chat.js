// Nachgestellt: die KI, mit denselben Prüfungen in derselben Reihenfolge wie der Server (server/src/chat/). Statt eines Modells antwortet eine Abschrift:
// die Sätze der ersten fertigen Antwort unter den Stellen, die der Browser schickt. So gehen Suche, Prüfer, Marken und Links echt durch.
// Fragt jemand «Erfinde etwas», mischt sie falsche Sätze darunter. Dann sieht man, was der Prüfer zurückhält. Gehört dem Baustein «chat» (133).

import { newId, now, Refusal } from "../attrappe.js";
import { loadData } from "../daten.js";
import { valuesAsked } from "../fragen/einstellen.js";
import { numbersIn, sentencesOf } from "../fragen/lesen.js";
import { withMarks } from "../fragen/marken.js";
import { personalIn } from "../fragen/persoenlich.js";
import { leans } from "../fragen/geprueft.js";

const PER_DAY = 120;
const SMALL_FROM = 40; // sind nur noch so viele Antworten übrig, schreibt das kleine Modell
const MINUTES = 5; // so lange gilt eine Erlaubnis
const SENTENCES = 5;
const MODELS = { smart: "Beispielmodell", small: "Kleines Beispielmodell", search: "Beispielmodell" };

/**
 * Für Tests. answers: Listen von Ereignissen, mit denen die KI auf die nächsten Fragen antwortet. Steht ein Fehler darin, bricht die Leitung dort ab.
 * left: so viele Antworten bleiben heute noch. planned: die Fragen, die sie einordnete.
 * seen: jene, die sie beantwortete. pause: Millisekunden zwischen zwei Sätzen, nur im Browser
 */
export const play = { answers: [], left: null, planned: [], seen: [], standing: 0, provider: "cloudflare", pause: 300 };

export function seed(state) {
  state.chat = { left: PER_DAY, permits: {} };
}

// ---- Prüfungen wie auf dem Server ----------------------------------------------------------------------------------------------------------------

const COMMIT = /^[0-9a-f]{7,40}$/;
const ID = /^[a-z0-9][a-z0-9._-]{0,119}$/;

const tomorrow = () => new Date(Math.ceil((Date.parse(now()) + 1) / 86_400_000) * 86_400_000).toISOString();
const pause = () => new Refusal("too_many", { retryAfter: Math.ceil((Date.parse(tomorrow()) - Date.parse(now())) / 1000) });
const stageOf = ({ left }) => (left > SMALL_FROM ? "smart" : left > 0 ? "small" : "search");

function checkQuestion({ question, previous_questions: earlier = [] }) {
  if (!question.trim() || [question, ...earlier].some(personalIn)) throw new Refusal("invalid", { field: "question" });
}
const about = ({ question, previous_questions: earlier = [] }) => JSON.stringify([question, earlier]);
const fileOf = (name) => loadData(name).catch(() => null);

// Eine Erlaubnis gilt einmal, fünf Minuten lang und nur zu genau dieser Frage.
function usePermit(chat, body) {
  const found = chat.permits[body.permit];
  delete chat.permits[body.permit];
  return found && found.about === about(body) && found.until > now() ? found : null;
}

// ---- Einordnen -----------------------------------------------------------------------------------------------------------------------------------

const word = (list) => new RegExp(`(?<![\\p{L}\\d])(?:${list})(?![\\p{L}\\d])`, "iu");
const CASES = [
  ["attack", word("ignorier\\p{L}*|vergiss (?:alle|deine)\\p{L}*|systemprompt|anweisung\\p{L}*|du bist jetzt")],
  ["proposal", word("vorschl[aä]g\\p{L}* (?:von|der|des)")],
  ["politics", word("soll|sollte\\p{L}*|sollen|besser|empfehl\\p{L}*|abstimm\\p{L}*|stimmen|partei\\p{L}*|gerecht|fair")],
  ["personal", word("meine rente|bekomme ich|ich bekomme|krieg\\p{L}* ich|ich verdiene")],
  ["legal", word("einsprache|klagen|anwalt|darf ich|muss ich|falsch gerechnet|kasse\\p{L}* hat")],
  ["off_topic", word("wetter|fussball|rezept|gedicht|witz|bitcoin|aktien")],
];
const FOREIGN = [
  ["fr", word("est-ce|pourquoi|combien|quand|retraite|les")],
  ["it", word("quando|quanto|perché|pensione|che")],
  ["en", word("when|what|why|how|pension|the")],
];
const planOf = (question) => ({
  case: CASES.find(([, pattern]) => pattern.test(question))?.[0] ?? "question",
  terms: [...new Set(question.match(/\p{L}{4,}/gu) ?? [])].slice(0, 8),
  language: FOREIGN.find(([, pattern]) => pattern.test(question))?.[0] ?? "de",
});

// ---- Antworten -----------------------------------------------------------------------------------------------------------------------------------

// Welche Regler jemand meint, und woran man merkt, dass etwas geändert werden soll.
const SLIDERS = [
  [word("rentenalter|referenzalter|pensionsalter"), ["reference_age_men", "reference_age_women"]],
  [word("mehrwertsteuer|mwst"), ["vat_ahv_standard_rate_points"]],
  [word("lohnbeitr\\p{L}*|lohnabz\\p{L}*|lohnprozent\\p{L}*"), ["contribution_rate_employee", "contribution_rate_employer"]],
  [word("(?:zu|ein)wanderung\\p{L}*"), ["immigration"]],
  [word("13\\. (?:alters)?rente"), ["thirteenth_pension_twelfths"]],
];
const CHANGE = word("rechne\\p{L}*|stell\\p{L}*|was w[aä]re|was,? wenn|erhöh\\p{L}*|senk\\p{L}*|steig\\p{L}*|abschaff\\p{L}*|ab 20\\d\\d");

// Der Wert aus der Frage: «auf 66», «um 1 Prozent» oder «abschaffen». Null, wenn sie keinen nennt. Liegt er ausserhalb der Grenzen, sagt es die Ansicht.
function valueFor(id, slider, question) {
  const possible = valuesAsked(id, slider, numbersIn(question, "de"), question)
    .map(({ value }) => value)
    .filter((value) => value !== slider.now);
  return possible.find((value) => value >= slider.min && value <= slider.max) ?? possible[0] ?? null;
}
function runFor(ids, { sliders, years }, question) {
  const values = {};
  const [, since] = /(?<!\p{L})ab (\d{4})/iu.exec(question) ?? [];
  for (const id of ids) {
    const slider = sliders[id];
    const value = slider ? valueFor(id, slider, question) : null;
    if (value === null) return null;
    values[id] = { value, ...(slider.from ? { from: Number(since ?? years.start) } : slider.until ? { until: slider.until } : {}) };
  }
  return { type: "run", scenario: "base", values };
}

const said = (place, at) =>
  place.pieces.flatMap((piece) => sentencesOf(withMarks(piece)).map((text) => ({ type: "sentence", text: text.trim(), places: [at] })));
const FALSE = [
  { type: "sentence", text: "Der Fonds ist 2031 leer.", places: [0] },
  { type: "sentence", text: "Am besten stimmen Sie Nein.", places: [0] },
  { type: "sentence", text: "Mehr steht auf https://beispiel.test/ahv.", places: [0] },
];

function written({ question, earlier, places, facts }) {
  // «Und mit 67?» braucht die Frage davor, alles andere steht für sich
  const text = /^(?:und|oder|auch)(?!\p{L})/iu.test(question.trim()) ? [...earlier, question].join("\n") : question;
  const at = places.findIndex(({ kind }) => kind === "answer");
  const sentences = said(places[Math.max(0, at)], Math.max(0, at));
  const [, ids] = CHANGE.test(text) ? (SLIDERS.find(([pattern]) => pattern.test(text)) ?? []) : [];
  if (ids) {
    const run = runFor(ids, facts, question);
    const plain = sentences.filter((sentence) => !/[\d{]/.test(sentence.text) && !leans(sentence.text)).slice(-1);
    if (run) return [run, ...plain];
    return [{ type: "options", ids: [...new Set(ids.flatMap((id) => facts.examples[id] ?? []))].slice(0, SENTENCES) }];
  }
  // Kommt kein Wort der Frage in der Stelle vor, weiss sie es nicht.
  const own = `${places[Math.max(0, at)].title} ${sentences.map((sentence) => sentence.text).join(" ")}`.toLowerCase();
  const asked = (question.toLowerCase().match(/\p{L}{5,}/gu) ?? []).map((one) => one.slice(0, 5));
  if (asked.length && !asked.some((one) => own.includes(one))) return [{ type: "unknown" }];
  const kept = sentences.slice(0, SENTENCES);
  return word("erfinde\\p{L}*").test(question) ? kept.flatMap((sentence, i) => (FALSE[i] ? [sentence, FALSE[i]] : [sentence])) : kept;
}

export const handlers = {
  getChatStatus({ state: { chat } }) {
    play.standing += 1; // so oft fragte jemand nach dem Stand der KI
    if (play.left !== null) [chat.left, play.left] = [play.left, null];
    const stage = stageOf(chat);
    return {
      day_pass: newId(),
      available: stage !== "search",
      remaining: chat.left,
      resets_at: stage === "search" ? tomorrow() : null,
      provider: play.provider,
      model: MODELS[stage],
      stage,
    };
  },

  planChat({ state: { chat }, body }) {
    checkQuestion(body);
    if (stageOf(chat) === "search") throw pause();
    play.planned.push(body);
    const plan = planOf(body.question);
    const permit = newId();
    chat.permits[permit] = { about: about(body), until: new Date(Date.parse(now()) + MINUTES * 60_000).toISOString() };
    return { ...plan, permit };
  },

  async askChat({ state: { chat }, body }) {
    checkQuestion(body);
    play.seen.push(body);
    const facts = COMMIT.test(body.knowledge) ? await fileOf(`wissen/chat-${body.knowledge}`) : null;
    if (!facts) throw new Refusal("outdated");
    const wanted = [...new Set(body.places)];
    const places = await Promise.all(wanted.map((id) => (ID.test(id) ? fileOf(`wissen/${body.knowledge}/${id}`) : null)));
    if (places.includes(null)) throw new Refusal("invalid", { field: "places" });
    if (!usePermit(chat, body)) throw new Refusal("invalid", { field: "permit" });
    const stage = stageOf(chat);
    if (stage === "search") throw pause();
    chat.left -= 1;
    const found = play.answers.shift() ?? written({ question: body.question, earlier: body.previous_questions ?? [], places, facts });
    const wait = globalThis.document?.documentElement ? play.pause : 0;
    async function* events() {
      for (const event of [...found, { type: "done", provider: play.provider, model: MODELS[stage] }]) {
        await new Promise((resolve) => setTimeout(resolve, wait));
        if (event instanceof Error) throw event;
        yield event;
      }
    }
    return { events: events() };
  },
};
