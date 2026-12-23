// Nachgestellt: die KI. Kennt nur ein paar vorbereitete Fragen, damit man die Ansicht bauen und zeigen kann. Gehört dem Baustein «chat» (133).

import { inDays, newId } from "../attrappe.js";

const CASES = [
  ["politics", /\b(soll|sollte|besser|empfehl\w*|abstimm\w*|partei)\b/],
  ["personal", /\b(meine rente|ich bekomme|bekomme ich)\b/],
  ["question", /./],
];

// Zahlen stehen nie im Satz, nur als Marke. Die Seite setzt den Wert ein.
const ANSWERS = [
  [
    /\b(pleite|leer|aufgebraucht)\b/,
    [
      { type: "sentence", text: "Das Geld im Fonds ist nach dieser Rechnung {fund_used_up_first} aufgebraucht.", places: [0] },
      { type: "sentence", text: "Die Renten verschwinden damit nicht, denn die laufenden Einnahmen kommen weiter herein.", places: [0] },
    ],
  ],
  [
    /\b(66|67)\b/,
    [
      { type: "run", scenario: "base", values: { reference_age_men: { value: 66, from: 2030 }, reference_age_women: { value: 66, from: 2030 } } },
      { type: "sentence", text: "Ende 2050 liegen im Fonds dann {fund_ratio@2050} der Ausgaben eines Jahres.", places: [0] },
    ],
  ],
  [/\brentenalter\b/, [{ type: "options", ids: ["beispiel-1", "beispiel-2"] }]],
];

export function seed(state) {
  state.questionsLeft = 180;
}

export const handlers = {
  getChatStatus: ({ state }) => ({
    available: state.questionsLeft > 0,
    remaining: state.questionsLeft,
    resets_at: inDays(1).slice(0, 11).concat("00:00:00.000Z"),
    provider: "cloudflare",
    model: "Beispielmodell",
    stage: "smart",
    day_pass: newId(),
  }),
  planChat({ body }) {
    const question = body.question.toLowerCase();
    return {
      case: CASES.find(([, pattern]) => pattern.test(question))?.[0] ?? "off_topic",
      terms: question
        .split(/[^\p{L}\d]+/u)
        .filter((word) => word.length > 3)
        .slice(0, 8),
      language: "de",
      permit: newId(),
    };
  },
  askChat({ state, body }) {
    state.questionsLeft -= 1;
    const found = ANSWERS.find(([pattern]) => pattern.test(body.question.toLowerCase()))?.[1] ?? [{ type: "unknown" }];
    const pause = globalThis.document ? 250 : 0;
    async function* events() {
      for (const event of [...found, { type: "done", provider: "cloudflare", model: "Beispielmodell" }]) {
        await new Promise((resolve) => setTimeout(resolve, pause));
        yield event;
      }
    }
    return { events: events() };
  },
};
