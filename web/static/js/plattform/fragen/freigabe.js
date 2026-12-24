// Was von einer Antwort der KI erscheinen darf. Der Browser benutzt das für jede Antwort, der Server für seine Prüfung jede Nacht und für die Messung
// (server/src/chat/probe.js). So misst niemand etwas anderes, als die Leute sehen.

import { checkerOf, leans } from "./pruefer.js";

/**
 * Prüft jedes Ereignis der KI (Form ChatEvent) und gibt weiter, was stimmt.
 *
 *   { type: "sentence", parts, places, language }   parts: Text und { label, origin, note }. places: die Stellen, die den Satz belegen
 *   { type: "run", scenario, values, megabytes }    eine Einstellung mit genau den Werten der Frage. megabytes: so gross ist das Modell
 *   { type: "limits", name, min, max, step, … }     so weit und in solchen Schritten geht der Regler, den die Frage meint
 *   { type: "unknown", text }                       die Seite weiss es nicht, und wo man sonst fragen kann
 *   { type: "held", reason }                        ein Satz oder eine Einstellung liess sich nicht belegen
 *
 * Alles andere geht weiter, wie es kommt.
 * @param {AsyncIterable<object>} events
 * @param {{ index: object, facts: object, places: object[], question: string, earlier?: string[], language?: string }} about
 */
export async function* released(events, about) {
  const { index, facts, places, language = "de" } = about;
  const check = checkerOf(about);
  let hasGap = false; // Es fehlt schon ein Satz. Zeigt ein späterer auf ihn, sagt er vielleicht etwas anderes, als er sollte
  for await (const event of events) {
    if (event.type === "sentence") {
      const checked = check.sentence(event);
      const isLoose = hasGap && leans(event.text);
      if (checked.ok && !isLoose) yield { type: "sentence", parts: checked.parts, places: checked.places.map((at) => places[at]), language };
      else {
        hasGap = true;
        yield { type: "held", reason: checked.ok ? "leans" : checked.reason };
      }
    } else if (event.type === "run") {
      const checked = check.run(event);
      if (checked.ok) yield { type: "run", scenario: checked.scenario, values: checked.values, megabytes: facts.megabytes };
      else if (["range", "step"].includes(checked.reason)) yield { type: "limits", ...facts.sliders[checked.slider] };
      else yield { type: "held", reason: checked.reason };
    } else if (event.type === "unknown") yield { type: "unknown", text: index.cases.unknown.text };
    else yield event;
  }
}
