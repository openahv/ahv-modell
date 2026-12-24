// Was von einer Antwort der KI erscheinen darf. Der Browser benutzt das für jede Antwort, der Server für seine Prüfung jede Nacht und für die Messung
// (server/src/chat/probe.js). So misst niemand etwas anderes, als die Leute sehen.

import { leans, ownWords } from "./geprueft.js";
import { yearsIn } from "./lesen.js";
import { checkerOf } from "./pruefer.js";

const PRICES = /(?:Preis\p{L}*|Franken) (?:von|des Jahres|aus) \d{4}/giu;

// Ein Satz, auf den kein späterer zeigen kann. Fehlt er, fehlt sonst nichts.
const SAYS_NOTHING = /^(?:ja|nein)(?:, (?:das|es) (?:stimmt|ist)(?: \p{L}+){0,2})?\.?$/iu;

// Gibt jedem Satz den letzten Schliff. Ein Zusatz wie «(2040)» fällt weg, wenn schon der Satz davor von diesem Jahr handelt und dieser kein anderes nennt.
function finisher() {
  let known = 0; // von diesem Jahr handelt, was dasteht. Null, wenn es mehrere sind oder keines
  return (parts) => {
    const plain = parts.map((part) => (typeof part === "string" ? part : part.label)).join("");
    const own = yearsIn(plain.replace(PRICES, ""));
    const noted = parts.flatMap(({ note = "" }) => note.split(", ").filter((one) => /^\d{4}$/.test(one)));
    const isRepeated = !own.length && noted.every((year) => Number(year) === known);
    if (own.length || (noted.length && !isRepeated)) {
      const all = new Set([...own, ...noted.map(Number)]);
      known = all.size === 1 ? [...all][0] : 0;
    }
    const isKept = (one) => !(isRepeated && one === String(known));
    const cleaned = parts.map((part) => (typeof part === "string" ? part : { ...part, note: part.note.split(", ").filter(isKept).join(", ") }));
    // «22,4 Mrd. Fr.» bringt den Punkt am Satzende schon mit. Steht noch ein Zusatz dahinter, braucht es ihn nochmals.
    return cleaned.flatMap((part, i) => {
      const { label = "", note = "" } = cleaned[i - 1] ?? {};
      if (typeof part === "string") return label.endsWith(".") && !note && part.startsWith(".") ? part.slice(1) || [] : part;
      return part.note && part.label.endsWith(".") && i === cleaned.length - 1 ? [part, "."] : part;
    });
  };
}

/**
 * Prüft jedes Ereignis der KI (Form ChatEvent) und gibt weiter, was stimmt.
 *
 *   { type: "sentence", parts, places }             parts: Text und { label, origin, note }. places: die Stellen, die den Satz belegen
 *   { type: "run", scenario, values, megabytes }    eine Einstellung mit genau den Werten der Frage. megabytes: so gross ist das Modell
 *   { type: "limits", name, min, max, step, … }     so weit und in solchen Schritten geht der Regler, den die Frage meint
 *   { type: "unknown", text }                       die Seite weiss es nicht, und wo man sonst fragen kann
 *   { type: "held", reason }                        ein Satz oder eine Einstellung liess sich nicht belegen
 *
 * Alles andere geht weiter, wie es kommt.
 * @param {AsyncIterable<object>} events
 * @param {{ index: object, facts: object, places: object[], question: string, earlier?: string[], language?: string }} about language: die Sprache der Frage
 */
export async function* released(events, about) {
  const { index, facts, places } = about;
  const check = checkerOf(about);
  const finished = finisher();
  const shown = new Set();
  let hasGap = false; // Es fehlt schon ein Satz. Zeigt ein späterer auf ihn, sagt er vielleicht etwas anderes, als er sollte
  for await (const event of events) {
    if (event.type === "sentence") {
      const checked = check.sentence(event);
      const { own = null } = checked;
      // Meint die KI mit zwei Sätzen denselben Satz der Seite, steht er einmal da.
      const parts = own ? ownWords(own, { shown, asked: checked.asked }) : checked.parts;
      if (own && !parts.length) continue;
      // Auch ein Satz der KI mit zwei Zahlen, die beide schon dastehen, sagt nichts Neues.
      const figures = (parts ?? []).flatMap(({ origin = "" }) => (/^[qmb]\|/.test(origin) ? [origin] : []));
      if (!own && figures.length > 1 && figures.every((one) => shown.has(one))) continue;
      const isLoose = !own && hasGap && leans(event.text);
      if (parts && !isLoose) {
        for (const one of [...(own ?? []).map(({ text }) => text), ...figures]) shown.add(one);
        yield { type: "sentence", parts: finished(parts), places: checked.places.map((at) => places[at]) };
      } else {
        hasGap ||= !SAYS_NOTHING.test(event.text);
        yield { type: "held", reason: parts ? "leans" : checked.reason };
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
