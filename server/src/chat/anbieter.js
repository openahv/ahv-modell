// Welche Modelle antworten dürfen, was sie kosten und in welcher Reihenfolge sie drankommen.
//
// Cloudflare rechnet in Neuronen. 10 000 am Tag sind gratis, was darüber liegt, verrechnet es (Preise am 24.12.2026 gelesen:
// https://developers.cloudflare.com/workers-ai/platform/pricing/). Infomaniak rechnet in Franken, dort begrenzt allein die Zahl der Antworten die Kosten.

import { setup } from "../plattform/index.js";

/**
 * Die Modelle. price: Neuronen je Million Tokens hinein und hinaus. options: was das Modell braucht, damit es nicht lange nachdenkt. named: So nennt es sich
 * selbst in seinen Antworten. Die Messung zeigt es, dann trägt es jemand hier ein. Solange es fehlt, muss im Namen wenigstens die Familie stehen (family).
 * Nennt es sich anders, erscheint seine Antwort nicht, und in der Nacht schaltet sich die KI ab (nacht.js)
 */
export const MODELS = {
  deepseek: {
    provider: "cloudflare",
    model: "@cf/deepseek-ai/deepseek-v4.1-flash-1214",
    name: "DeepSeek V4.1 Flash",
    family: "deepseek",
    named: null,
    price: { input: 27_273, output: 109_091 },
    options: { reasoning_effort: "none" },
  },
  gemma: {
    provider: "cloudflare",
    model: "@cf/google/gemma-4-26b-a4b-it",
    name: "Gemma 4 26B",
    family: "gemma",
    named: null,
    price: { input: 9_091, output: 27_273 },
    options: { chat_template_kwargs: { enable_thinking: false } },
  },
  schweiz: {
    provider: "infomaniak",
    model: "google/gemma-4-31b-it",
    name: "Gemma 4 31B",
    family: "gemma",
    named: null,
    price: { input: 0, output: 0 },
    options: { chat_template_kwargs: { enable_thinking: false } },
  },
};

// Je Dienst: wer die Frage einordnet und wer der Reihe nach antwortet. until: Anteil der Tagesmenge, ab dem das nächste Modell übernimmt.
const PROVIDERS = [
  {
    id: "cloudflare",
    name: "Cloudflare",
    model: "DeepSeek V4.1 Flash, danach Gemma 4 26B",
    country: "USA, gerechnet auch in anderen Ländern",
    planner: "gemma",
    writers: [
      { model: "deepseek", stage: "smart", until: 7000 },
      { model: "gemma", stage: "small", until: 9500 },
    ],
  },
  {
    id: "infomaniak",
    name: "Infomaniak",
    model: "Gemma 4 31B",
    country: "Schweiz",
    planner: "schweiz",
    writers: [{ model: "schweiz", stage: "smart", until: Number.POSITIVE_INFINITY }],
  },
];

/** Danach ist für heute Schluss, auch wenn noch etwas gratis wäre. */
export const DAILY_NEURONS = 9500;

// Gemessen, bestanden und rechtlich erlaubt. Hier trägt ein Mensch einen Dienst erst ein, wenn beides da ist: die Messung aller Modelle dieses Dienstes
// (server/betrieb/ki/) und das Ja der Fachperson für Recht. Fällt ein Modell durch, kommt es oben aus «writers» weg.
const RELEASED = [];

// Auf dem Laptop und in Tests antwortet nur die nachgestellte KI. Dort steht alles zur Wahl.
const isReleased = (id) => setup().strict || RELEASED.includes(id);

/**
 * Die Dienste, die antworten dürfen. Die Verwaltung bietet nur diese zur Wahl an.
 * @returns {{ id: string, name: string, model: string, country: string }[]}
 */
export const allowedProviders = () =>
  PROVIDERS.filter(({ id }) => isReleased(id)).map(({ id, name, model, country }) => ({ id, name, model, country }));

/** Der gewählte Dienst mit seinen Modellen, oder null, wenn keiner gewählt oder erlaubt ist. */
export function providerOf(id) {
  const provider = PROVIDERS.find((one) => one.id === id);
  if (!provider || !isReleased(id)) return null;
  const { planner, writers, name } = provider;
  return { id, name, planner: MODELS[planner], writers: writers.map((writer) => ({ ...writer, ...MODELS[writer.model] })) };
}

/** Der Eintrag zu einem Modell, so wie es beim Dienst heisst. */
export const modelNamed = (provider, model) => Object.values(MODELS).find((one) => one.provider === provider && one.model === model) ?? null;

/** Ist es das Modell, das wir gemessen haben? named: wie es sich selbst nennt */
export const isSameModel = (entry, named) => {
  const name = named.toLowerCase();
  return entry.named ? name === entry.named.toLowerCase() : name.includes(entry.family);
};

/** Was ein Aufruf kostet, in Neuronen. Aufgerundet, damit viele kleine nie als null zählen. */
export const neurons = ({ price }, { input, output }) => Math.ceil((input * price.input + output * price.output) / 1_000_000);

// Ein deutscher Text hat rund 3,5 Zeichen je Token. Für die Obergrenze zählen wir vorsichtiger.
const CHARACTERS = 2.4;
/** Was ein Aufruf höchstens kosten kann: der ganze Text hinein und die längste erlaubte Antwort hinaus. */
export const mostNeurons = (model, text, maxTokens) => neurons(model, { input: Math.ceil(text.length / CHARACTERS), output: maxTokens });
