// Prüft den Inhalt eines Vorschlags vor dem Speichern und vor dem Einreichen. Die Form steht in der Schnittstelle (ProposalContent), hier nur, was
// sich dort nicht sagen lässt. Der Browser hält dieselben Grenzen ein, damit niemand etwas schreibt, das der Server nachher ablehnt
// (web/static/js/plattform/arbeitsplatz/inhalt.js). Ein Test vergleicht beide.

import { FORMS } from "../rahmen/aufrufe.js";
import { problemsOf } from "../rahmen/formen.js";

/**
 * Jeder andere Weg und jede Marke [[need …]] ist mindestens ein weiterer Lauf des Modells, in jedem Browser, der den Vorschlag nachrechnet.
 * settings: Zeichen einer Einstellung als JSON. Alle Regler zusammen brauchen ein Zehntel davon.
 */
export const MOST = { alternatives: 20, needs: 10, settings: 20_000 };

const NEED = /\[\[need [a-z_0-9]+ [a-z]+\d* \d{4}\]\]/g;

// Jede Kennung mit dem Weg zu ihrem Feld.
function* partsOf(content) {
  for (const [index, step] of content.steps.entries()) {
    yield [step.id, `steps.${index}.id`];
    for (const [place, other] of step.alternatives.entries()) yield [other.id, `steps.${index}.alternatives.${place}.id`];
  }
  for (const list of ["evidence", "side_effects", "objections", "open"])
    for (const [index, part] of content[list].entries()) yield [part.id, `${list}.${index}.id`];
}

/** Der Weg zum ersten Feld, das nicht stimmt, zum Beispiel «steps.0.title». Null, wenn alles gut ist. */
export function problemInProposal(content) {
  const [wrong] = problemsOf(FORMS.ProposalContent, content);
  if (wrong) return wrong.field || "format";
  const seen = new Set();
  for (const [id, field] of partsOf(content)) {
    if (seen.has(id)) return field;
    seen.add(id);
  }
  const others = content.steps.flatMap((step) => step.alternatives);
  if (others.length > MOST.alternatives) return "steps";
  if ([content, ...others].some(({ settings }) => JSON.stringify(settings).length > MOST.settings)) return "settings";
  if (new Set(JSON.stringify(content).match(NEED)).size > MOST.needs) return "steps";
  return null;
}
