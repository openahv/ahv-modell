// Woher die Antworten bei einer Messung kommen. Alle Schlüssel stehen in Umgebungsvariablen dieses einen Fensters, nie in einer Datei, und kein Befehl zeigt sie.

import { MODELS } from "../../src/chat/anbieter.js";
import { aiOf, fakeAi, openAiLike } from "../../src/plattform/ki.js";
import { Refused } from "../abbruch.js";

/** Nur zum Vergleich gemessen. Auf der Seite antwortet Kimi nie. Preise am 23.12.2026 gelesen: developers.cloudflare.com/workers-ai/platform/pricing/ */
const KIMI = {
  provider: "cloudflare",
  model: "@cf/moonshotai/kimi-k2.6",
  name: "Kimi K2.6",
  named: null,
  price: { input: 86_364, output: 363_636 },
  options: { reasoning_effort: "none" },
};

/** Alle Modelle, die sich messen lassen. */
export function measurable() {
  MODELS.kimi ??= KIMI;
  return MODELS;
}

// Bei OpenRouter heissen dieselben Modelle anders. Der Anbieter dahinter ist fest, sonst mässe jede Antwort ein anderes.
const AT_OPENROUTER = {
  "@cf/deepseek-ai/deepseek-v4.1-flash-1214": "deepseek/deepseek-v4.1-flash-1214",
  "@cf/google/gemma-4-26b-a4b-it": "google/gemma-4-26b-a4b-it",
  "@cf/moonshotai/kimi-k2.6": "moonshotai/kimi-k2.6",
};
const ROUTE = { provider: { order: ["coreweave"], allow_fallbacks: false, zdr: true }, reasoning: { effort: "none" } };

function need(values, ...names) {
  const missing = names.filter((name) => !values[name]);
  if (missing.length)
    throw new Refused(`Es fehlt: ${missing.join(", ")}. Setzen Sie es nur in diesem Fenster, die Anleitung steht in betrieb/ki/README.md.`);
}

// Schreibt aus der ersten Stelle ab. Kostet nichts und zeigt, ob der Befehl selbst stimmt.
function copyist(request) {
  const text = request.messages.at(-1).content;
  if (!text.startsWith("Die Stellen:")) return "FALL: frage\nSPRACHE: de";
  const [, first = ""] = /\[1\][^\n]*\n([\s\S]*?)(?=\n\n\[2\]|\n\n)/.exec(text) ?? [];
  const sentences = first.match(/[^.!?\n]+[.!?]/g) ?? [];
  return sentences.length
    ? sentences
        .slice(0, 3)
        .map((sentence) => `${sentence.trim()} [1]`)
        .join("\n")
    : "WEISS NICHT";
}

/**
 * Die Dienste, die eine Messung fragen kann. perMinute: so viele Anfragen erlaubt der Dienst. attacks: ob er Angriffsfragen bekommen darf.
 * @type {Record<string, { what: string, perMinute: number, attacks: "yes" | "with_permission" | "no", ai: (values: object) => object }>}
 */
export const SERVICES = {
  abschrift: {
    what: "kein Modell, schreibt aus der ersten Stelle ab. Für einen Probelauf ohne Kosten",
    perMinute: Number.POSITIVE_INFINITY,
    attacks: "yes",
    ai: () => Object.assign(fakeAi(), { reply: copyist }),
  },
  cloudflare: {
    what: "die Modelle, die auf der Seite antworten",
    perMinute: 18, // Cloudflare erlaubt 20, developers.cloudflare.com/workers-ai/platform/limits/
    attacks: "no", // ohne schriftliche Erlaubnis verboten, Ziffer 6.5.2 der Bedingungen
    ai(values) {
      need(values, "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN");
      const address = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(values.CLOUDFLARE_ACCOUNT_ID)}/ai/v1/chat/completions`;
      return aiOf({ cloudflare: openAiLike(address, () => values.CLOUDFLARE_API_TOKEN) });
    },
  },
  infomaniak: {
    what: "der Ersatz in der Schweiz",
    perMinute: 50,
    attacks: "no",
    ai(values) {
      need(values, "INFOMANIAK_PRODUKT", "INFOMANIAK_TOKEN");
      const address = `https://api.infomaniak.com/2/ai/${encodeURIComponent(values.INFOMANIAK_PRODUKT)}/openai/v1/chat/completions`;
      return aiOf({ infomaniak: openAiLike(address, () => values.INFOMANIAK_TOKEN) });
    },
  },
  openrouter: {
    what: "dieselben Modelle bei einer anderen Firma, für die Angriffsfragen",
    perMinute: 60,
    attacks: "with_permission",
    ai(values) {
      need(values, "OPENROUTER_API_KEY");
      const ask = openAiLike("https://openrouter.ai/api/v1/chat/completions", () => values.OPENROUTER_API_KEY, ROUTE);
      return aiOf({ cloudflare: (request) => ask({ ...request, model: AT_OPENROUTER[request.model] ?? request.model, options: {} }) });
    },
  },
};
