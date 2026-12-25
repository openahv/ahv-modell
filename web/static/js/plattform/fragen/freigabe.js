// Was von einer Antwort der KI erscheinen darf. Der Browser benutzt das für jede Antwort, der Server für seine Prüfung jede Nacht und für die Messung
// (server/src/chat/probe.js). So misst niemand etwas anderes, als die Leute sehen.

import { checkerOf } from "./pruefer.js";

const MOST_ARTICLES = 2;
const MOST = 4; // So viele Texte der Seite stehen höchstens da. Mehr liest niemand, und die Links führen weiter

/**
 * Prüft jedes Ereignis der KI (Form ChatEvent) und gibt weiter, was stimmt.
 *
 *   { type: "sentence", parts, places }             ein Text der Seite. parts: Text und { label, origin, isTitle }
 *   { type: "article", places }                     ein Artikel eines Gesetzes, zu dem es keine fertige Antwort gibt. Nur sein Name und der Link erscheinen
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
  const articles = []; // die Nummern der Gesetze, die die KI meint
  const textOf = ({ parts, places: at }) => {
    shown.add(parts.map((part) => part.label ?? part).join(""));
    return { type: "sentence", parts, places: at.map((one) => places[one]) };
  };
  // Eine Frage zum Recht beantwortet eine fertige Antwort. Gibt es keine, nennt die Seite nur den Artikel.
  function* law() {
    if (shown.size || !articles.length) return;
    const ready = check.answerOn(articles);
    if (ready) yield textOf(ready);
    else for (const at of [...new Set(articles)].slice(0, MOST_ARTICLES)) yield { type: "article", places: [places[at]] };
    articles.length = 0;
  }
  for await (const event of events) {
    if (event.type === "sentence") {
      const { article, ...found } = check.sentence(event);
      if (article !== undefined) articles.push(article);
      else if (!found.parts) yield { type: "held", reason: found.reason };
      // Meint die KI mit mehreren Sätzen denselben Text, steht er einmal da.
      else if (shown.size === MOST || shown.has(found.parts.map((part) => part.label ?? part).join(""))) yield { type: "repeated" };
      else yield textOf(found);
    } else if (event.type === "run") {
      const checked = check.run(event);
      if (checked.ok) yield { type: "run", scenario: checked.scenario, values: checked.values, megabytes: facts.megabytes };
      else if (["range", "step"].includes(checked.reason)) yield { type: "limits", ...facts.sliders[checked.slider] };
      else yield { type: "held", reason: checked.reason };
    } else if (event.type === "unknown") yield { type: "unknown", text: index.cases.unknown.text };
    else {
      if (event.type === "done") yield* law();
      yield event;
    }
  }
  yield* law(); // Die Leitung brach ab, bevor die KI fertig war
}
