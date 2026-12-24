// Handgriffe an der Begründung: schreiben, dazunehmen, weglegen, umordnen, belegen. Jede Funktion verändert den Inhalt, den sie bekommt. Aufgerufen werden sie in
// draft.change(), darum lässt sich jeder zurücknehmen. Nichts davon erzeugt etwas, das der Server ablehnt: Was nicht mehr passt, geschieht nicht.
//
// Ein Ort heisst nach der Kennung und dem Feld, zum Beispiel «m1.why», «g48213.answer», «goal.text» oder «annahme:neue_renten.comment».

import { alternativesOf, LENGTH, MOST, newPartId, roomFor } from "./inhalt.js";

const LISTS = ["steps", "evidence", "side_effects", "objections", "open"];

/** Der Teil mit dieser Kennung und die Liste, in der er steht, oder null. */
export function find(content, id) {
  for (const kind of LISTS) {
    const part = content[kind].find((entry) => entry.id === id);
    if (part) return { kind, part, list: content[kind] };
  }
  for (const step of content.steps) {
    const part = step.alternatives.find((entry) => entry.id === id);
    if (part) return { kind: "alternatives", part, list: step.alternatives };
  }
  return null;
}

/** Zerlegt einen Ort. «summary» und «turning_point» stehen direkt im Inhalt. */
function split(place) {
  const dot = place.lastIndexOf(".");
  return dot < 0 ? { id: null, field: place } : { id: place.slice(0, dot), field: place.slice(dot + 1) };
}

// Eine Annahme bekommt ihren Eintrag erst, wenn die Person etwas dazu sagt.
const assumptionOf = (content, ref) => content.assumptions.find((entry) => entry.ref === ref) ?? null;

function ownerOf(content, id) {
  if (id === null) return content;
  if (id === "goal") return content.goal;
  return find(content, id)?.part ?? assumptionOf(content, id);
}

/** Wie viele Zeichen an einem Ort Platz haben. */
export function lengthOf(content, place) {
  const { id, field } = split(place);
  if (id === null) return LENGTH[field];
  if (id === "goal") return LENGTH.goal[field];
  return LENGTH[find(content, id)?.kind ?? "assumptions"][field];
}

/** Dasselbe für einen Teil, den es noch nicht gibt, zum Beispiel «objections.text». */
export function lengthOfNew(place) {
  const [kind, field] = place.split(".");
  return LENGTH[kind][field];
}

/** Der Text an einem Ort. Leer, wenn es den Ort nicht oder noch nicht gibt. */
export const textAt = (content, place) => {
  const { id, field } = split(place);
  return ownerOf(content, id)?.[field] ?? "";
};

export function setText(content, place, text) {
  const { id, field } = split(place);
  if (id?.includes(":") && !assumptionOf(content, id)) judge(content, id, null);
  const owner = ownerOf(content, id);
  if (owner) owner[field] = text;
}

const EMPTY = {
  steps: () => ({ title: "", levers: [], why: "", alternatives: [], evidence: [], affected: "" }),
  evidence: () => ({ ref: "text", short: "", at: "", kind: "other", says: "", certainty: null, because: "" }),
  side_effects: () => ({ step: null, text: "", evidence: [], in_model: false }),
  objections: () => ({ step: null, text: "", evidence: [], answer: "" }),
  open: () => ({ text: "" }),
};

/**
 * Nimmt einen leeren Teil dazu.
 * @param {"steps" | "evidence" | "side_effects" | "objections" | "open"} kind
 * @param {object} [more] was schon feststeht, zum Beispiel { step: "m1" }
 * @returns {string | null} seine Kennung. Null, wenn keiner mehr Platz hat
 */
export function add(content, kind, more = {}) {
  if (!roomFor(kind, content)) return null;
  const id = newPartId(kind, content);
  content[kind].push({ id, ...EMPTY[kind](), ...more });
  return id;
}

const withEvidence = (content) => [content.goal, ...content.steps, ...content.side_effects, ...content.objections];

/** Nimmt einen Teil weg, und mit ihm jeden Verweis darauf. Was zu einer Massnahme gehörte, gehört danach zum ganzen Vorschlag. */
export function remove(content, id) {
  const found = find(content, id);
  if (!found) return;
  found.list.splice(found.list.indexOf(found.part), 1);
  if (found.kind === "evidence") for (const part of withEvidence(content)) part.evidence = part.evidence.filter((entry) => entry !== id);
  if (found.kind === "steps") for (const part of [...content.objections, ...content.side_effects]) if (part.step === id) part.step = null;
}

/** Steht an diesem Teil noch gar nichts? */
export function isBlank(content, id) {
  const found = find(content, id);
  if (!found) return false;
  const { part } = found;
  const texts = Object.keys(LENGTH[found.kind]).map((field) => part[field] ?? "");
  const hasMore = [part.evidence, part.levers, part.alternatives].some((list) => list?.length) || part.settings || part.certainty;
  return texts.every((text) => text.trim() === "") && !hasMore;
}

/** Schiebt einen Teil in seiner Liste um eine Stelle. @param {-1 | 1} by */
export function move(content, id, by) {
  const found = find(content, id);
  if (!found) return;
  const from = found.list.indexOf(found.part);
  const to = from + by;
  if (to < 0 || to >= found.list.length) return;
  found.list.splice(from, 1);
  found.list.splice(to, 0, found.part);
}

/** Wo ein Beleg stehen kann: beim Ziel, bei einer Massnahme, einer Nebenwirkung oder einem Einwand. */
const placeForEvidence = (content, id) => (id === "goal" ? content.goal : (find(content, id)?.part ?? null));

/** Hängt einen vorhandenen Beleg an eine Stelle. */
export function attachEvidence(content, id, evidenceId) {
  const part = placeForEvidence(content, id);
  if (!part?.evidence || !content.evidence.some((entry) => entry.id === evidenceId)) return;
  if (!part.evidence.includes(evidenceId) && part.evidence.length < MOST.evidenceIds) part.evidence.push(evidenceId);
}

/** Löst einen Beleg von einer Stelle. Er bleibt im Vorschlag, solange ihn jemand braucht oder die Person etwas dazu geschrieben hat. */
export function detachEvidence(content, id, evidenceId) {
  const part = placeForEvidence(content, id);
  if (part?.evidence) part.evidence = part.evidence.filter((entry) => entry !== evidenceId);
  if (!withEvidence(content).some(({ evidence }) => evidence.includes(evidenceId)) && isBlank(content, evidenceId)) remove(content, evidenceId);
}

/** «wichtigster Beleg», «stärkster Einwand»: höchstens einer, ein zweiter Klick nimmt es wieder weg. */
export function toggleMain(content, id) {
  const found = find(content, id);
  if (!found) return;
  const isMain = found.part.main === true;
  // Bei den Belegen einer Massnahme zählt der wichtigste je Massnahme, beim Einwand der stärkste im ganzen Vorschlag.
  const rivals = found.kind === "evidence" ? rivalsOf(content, id) : found.list;
  for (const one of rivals) delete one.main;
  if (!isMain) found.part.main = true;
}
function rivalsOf(content, id) {
  const ids = new Set(
    withEvidence(content)
      .filter(({ evidence }) => evidence.includes(id))
      .flatMap(({ evidence }) => evidence),
  ); // prettier-ignore
  return content.evidence.filter((entry) => entry.id === id || ids.has(entry.id));
}

/** Wie sicher ist ein Beleg? Dieselbe Stufe nochmals nimmt das Urteil zurück. @param {1 | 2 | 3 | 4} level */
export function rate(content, id, level) {
  const part = find(content, id)?.part;
  if (part && "certainty" in part) part.certainty = part.certainty === level ? null : level;
}

/** Wie sicher ist eine Annahme? @param {1 | 2 | 3 | 4 | null} level */
export function judge(content, ref, level) {
  const known = assumptionOf(content, ref);
  if (known) known.certainty = level;
  else if (content.assumptions.length < MOST.assumptions) content.assumptions.push({ ref, certainty: level, comment: "" });
}

/** Zu welcher Massnahme gehört ein Einwand oder eine Nebenwirkung? @param {string | null} stepId null: zum ganzen Vorschlag */
export function assign(content, id, stepId) {
  const part = find(content, id)?.part;
  if (part && "step" in part) part.step = content.steps.some((step) => step.id === stepId) ? stepId : null;
}

/** Setzt, was sich am Ziel nachrechnen lässt. @param {object[]} tests Form GoalTest */
export function setTests(content, tests) {
  content.goal.tests = tests.slice(0, MOST.tests);
}

/** Alle Kennungen, zum Beispiel für die Seite, die zu einer Stelle springt. */
export const idsOf = (content) => [...LISTS.flatMap((kind) => content[kind]), ...alternativesOf(content)].map(({ id }) => id);
