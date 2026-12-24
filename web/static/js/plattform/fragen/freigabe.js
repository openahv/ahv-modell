// Was von einer Antwort der KI erscheinen darf. Der Browser benutzt das für jede Antwort, der Server für seine Prüfung jede Nacht und für die Messung
// (server/src/chat/probe.js). So misst niemand etwas anderes, als die Leute sehen.

import { checkerOf } from "./pruefer.js";

const MOST = 4; // So viele Texte der Seite stehen höchstens da. Mehr liest niemand, und die Links führen weiter

/**
 * Prüft jedes Ereignis der KI (Form ChatEvent) und gibt weiter, was stimmt.
 *
 *   { type: "sentence", parts, places }             ein Text der Seite. parts: Text und { label, origin, isTitle }
 *   { type: "run", scenario, values, megabytes }    eine Einstellung mit genau den Werten der Frage. megabytes: so gross ist das Modell
 *   { type: "limits", name, min, max, step, … }     so weit und in solchen Schritten geht der Regler, den die Frage meint
 *   { type: "unknown", text }                       die Seite weiss es nicht, und wo man sonst fragen kann
 *   { type: "held", reason }                        zu einem Satz gibt es keinen Text der Seite, oder eine Einstellung stimmt nicht
 *   { type: "repeated" }                            der Text zu diesem Satz steht schon da
 *
 * Alles andere geht weiter, wie es kommt.
 * @param {AsyncIterable<object>} events
 * @param {{ index: object, facts: object, places: object[], question: string, earlier?: string[], language?: string }} about language: die Sprache der Frage
 */
export async function* released(events, about) {
  const { index, facts, places } = about;
  const check = checkerOf(about);
  const shown = new Set();
  for await (const event of events) {
    if (event.type === "sentence") {
      const { parts, places: at, reason } = check.sentence(event);
      if (!parts) {
        yield { type: "held", reason };
        continue;
      }
      // Meint die KI mit mehreren Sätzen denselben Text, steht er einmal da.
      const text = parts.map((part) => part.label ?? part).join("");
      if (shown.has(text) || shown.size === MOST) {
        yield { type: "repeated" };
        continue;
      }
      shown.add(text);
      yield { type: "sentence", parts, places: at.map((one) => places[one]) };
    } else if (event.type === "run") {
      const checked = check.run(event);
      if (checked.ok) yield { type: "run", scenario: checked.scenario, values: checked.values, megabytes: facts.megabytes };
      else if (["range", "step"].includes(checked.reason)) yield { type: "limits", ...facts.sliders[checked.slider] };
      else yield { type: "held", reason: checked.reason };
    } else if (event.type === "unknown") yield { type: "unknown", text: index.cases.unknown.text };
    else yield event;
  }
}
