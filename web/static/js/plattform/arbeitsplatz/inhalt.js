// Der Inhalt eines Vorschlags: Form, Grenzen, Kennungen und die Marken für Zahlen des Modells. Diese Datei rechnet nichts und zeigt nichts.
//
// Die Form steht in der Schnittstelle (ProposalContent). Dieselben Grenzen prüft der Server (server/src/dokumente/vorschlag.js), ein Test vergleicht beide.
// Wer etwas hinzufügen will, fragt vorher roomFor(). So schreibt niemand etwas, das der Server nachher ablehnt.

/** Wie viel in einen Vorschlag passt. Andere Wege und Marken [[need …]] zählen über alle Massnahmen zusammen, denn jeder ist ein weiterer Lauf. */
export const MOST = {
  steps: 12,
  alternatives: 20,
  needs: 10,
  evidence: 60,
  side_effects: 30,
  objections: 30,
  assumptions: 40,
  open: 30,
  tests: 6,
  evidenceIds: 30, // Belege an einer Stelle
  settings: 20_000,
};

export const TITLE_LENGTH = 160;

/** Wie viele Zeichen in jedes Feld passen, das die Person schreibt. */
export const LENGTH = {
  summary: 400,
  turning_point: 2000,
  goal: { text: 1000, why: 4000 },
  steps: { title: 160, why: 4000, affected: 2000 },
  alternatives: { text: 400, why_not: 2000 },
  evidence: { short: 200, at: 200, says: 2000, because: 1000, url: 500 },
  side_effects: { text: 2000 },
  objections: { text: 2000, answer: 2000 },
  assumptions: { comment: 1000 },
  open: { text: 1000 },
};

/** Der Anfangsbuchstabe der Kennung je Art von Teil. */
export const LETTER = { steps: "m", alternatives: "a", evidence: "b", side_effects: "n", objections: "g", open: "o" };

/** Ein leerer Vorschlag. @param {{ version: string, commit: string, data_as_of: string }} model aus currentModel() */
export const emptyProposal = (model, settings = { scenario: "base", values: {} }) => ({
  format: 1,
  settings,
  model,
  summary: "",
  goal: { text: "", tests: [], why: "", evidence: [] },
  steps: [],
  evidence: [],
  side_effects: [],
  objections: [],
  assumptions: [],
  open: [],
  turning_point: "",
});

// Jede Kennung mit dem Weg zu ihrem Feld.
function* partsOf(content) {
  for (const [index, step] of content.steps.entries()) {
    yield [step.id, `steps.${index}.id`];
    for (const [place, other] of step.alternatives.entries()) yield [other.id, `steps.${index}.alternatives.${place}.id`];
  }
  for (const list of ["evidence", "side_effects", "objections", "open"])
    for (const [index, part] of content[list].entries()) yield [part.id, `${list}.${index}.id`];
}

/**
 * Eine neue Kennung, zum Beispiel «g48213». Zufällig statt der Reihe nach: Zwei Geräte ohne Verbindung vergeben so nie dieselbe, und eine gelöschte kommt
 * nicht wieder. Sonst zeigte eine Notiz plötzlich auf einen anderen Einwand. Die Seite zeigt Kennungen nie, sie zählt nach der Reihenfolge.
 */
export function newPartId(kind, content) {
  const taken = new Set([...partsOf(content)].map(([id]) => id));
  for (;;) {
    const id = `${LETTER[kind]}${1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 999_000)}`;
    if (!taken.has(id)) return id;
  }
}

/** Alle anderen Wege, über alle Massnahmen. */
export const alternativesOf = (content) => content.steps.flatMap((step) => step.alternatives);

/** Passt noch einer dazu? */
export const roomFor = (kind, content) => (kind === "alternatives" ? alternativesOf(content) : content[kind]).length < MOST[kind];

// ---- Marken: Zahlen des Modells im Text ---------------------------------------------------------------------------------------------------------

const MARK = /\[\[(?:(q) ([a-z_0-9]+) ([a-z]+\d*) (\d{4})|(m) ([a-z_0-9]+) ([a-z]+\d*)|(need) ([a-z_0-9]+) ([a-z]+\d*) (\d{4}))\]\]/g;
const NEED = /\[\[need [a-z_0-9]+ [a-z]+\d* \d{4}\]\]/g;

/**
 * Zerlegt einen Text in Wörter der Person und Zahlen des Modells.
 * @returns {({ text: string } | { mark: string, kind: "q" | "m" | "need", what: string, run: string, year: number | null })[]} mark: ohne Klammern, so heisst
 *   die Zahl in `result.placeholders`. run: «alles», «ohne» oder die Kennung einer Massnahme
 */
export function splitMarks(text) {
  const parts = [];
  let end = 0;
  for (const match of text.matchAll(MARK)) {
    if (match.index > end) parts.push({ text: text.slice(end, match.index) });
    const [, ...groups] = match;
    const [kind, what, run, year = null] = groups.filter((group) => group !== undefined);
    parts.push({ mark: match[0].slice(2, -2), kind, what, run, year: year === null ? null : Number(year) });
    end = match.index + match[0].length;
  }
  if (end < text.length) parts.push({ text: text.slice(end) });
  return parts;
}

/** Alle Marken in einem Inhalt, jede einmal, ohne Klammern. */
export const marksOf = (content) => [...new Set(Array.from(JSON.stringify(content).matchAll(MARK), ([mark]) => mark.slice(2, -2)))];

/** Wie viele verschiedene Marken [[need …]] schon im Text stehen. Mehr als MOST.needs nimmt der Server nicht an. */
export const needsOf = (content) => new Set(JSON.stringify(content).match(NEED)).size;

// ---- Prüfen --------------------------------------------------------------------------------------------------------------------------------------

/**
 * Der Weg zum ersten Feld, das nicht stimmt, oder null. Den Prüfer der Formen und die Formen selbst lädt nur der nachgestellte Server, darum gibt er sie mit.
 * @param {(form: object, value: unknown) => { field: string }[]} problemsOf
 */
export function problemInProposal(content, problemsOf, form) {
  const [wrong] = problemsOf(form, content);
  if (wrong) return wrong.field || "format";
  const seen = new Set();
  for (const [id, field] of partsOf(content)) {
    if (seen.has(id)) return field;
    seen.add(id);
  }
  const others = alternativesOf(content);
  if (others.length > MOST.alternatives) return "steps";
  if ([content, ...others].some(({ settings }) => JSON.stringify(settings).length > MOST.settings)) return "settings";
  return needsOf(content) > MOST.needs ? "steps" : null;
}
