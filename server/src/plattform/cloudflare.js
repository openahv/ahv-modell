// Die Umgebung bei Cloudflare. Namen wie env.DB stehen in wrangler.jsonc.

import { aiOf, openAiLike, workersAi } from "./ki.js";

/** Der Motor für db.js auf D1. */
export function d1Driver(binding) {
  const prepare = ({ sql, values }) => binding.prepare(sql).bind(...values);
  const read = ({ results, meta }) => ({ rows: results ?? [], changed: (meta?.changes ?? 0) > 0 });
  return {
    raw: binding,
    query: async (step) => read(await prepare(step).all()),
    batch: async (steps) => (await binding.batch(steps.map(prepare))).map(read),
  };
}

const list = (text) =>
  String(text ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

// Was noch fehlt, scheitert hier laut. Eine nachgestellte Mail oder Antwort darf nie bei echten Menschen ankommen.
const noMail = {
  async send() {
    throw new Error("Der Versand von Mails ist noch nicht gebaut");
  },
};

/** Was env mitbringt, in der Form von plattform/index.js. Fehlt eine Angabe, bleibt die Plattform zu. */
export function cloudflareEnvironment(env) {
  return {
    driver: d1Driver(env.DB),
    secondDriver: d1Driver(env.STOP_LIST),
    mail: noMail, // ersetzt der Baustein «konten» durch den echten Versand
    ai: aiOf({
      cloudflare: workersAi(env.AI),
      infomaniak: openAiLike(
        () => `https://api.infomaniak.com/2/ai/${env.INFOMANIAK_PRODUKT}/openai/v1/chat/completions`,
        () => env.INFOMANIAK_TOKEN,
      ),
    }),
    files: {
      async text(path) {
        const answer = await env.FILES.fetch(new URL(path, "https://files.invalid/"));
        return answer.ok ? answer.text() : null;
      },
    },
    brake: { allow: async (key) => (await env.BRAKE.limit({ key })).success },
    setup: {
      platform: env.OPENAHV_PLATTFORM === "an" ? "on" : "off",
      stage: [1, 2, 3].includes(Number(env.OPENAHV_STUFE)) ? Number(env.OPENAHV_STUFE) : 1,
      hosts: list(env.OPENAHV_ADRESSEN),
      strict: false,
    },
    secrets: env,
  };
}

/** Prüfwert des Anschlusses entsteht aus dieser Angabe. Cloudflare setzt sie selbst, eine mitgeschickte überschreibt es. */
export const connectionOf = (request) => request.headers.get("CF-Connecting-IP") ?? "";
