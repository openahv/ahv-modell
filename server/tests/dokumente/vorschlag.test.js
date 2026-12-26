// Was ein Vorschlag enthalten darf. Leeres geht immer, denn ein Entwurf ist nie fertig.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checkContent } from "../../src/dokumente/arbeitsfassung.js";
import { MOST, problemInProposal } from "../../src/dokumente/vorschlag.js";
import { proposal } from "./vorschlag-beispiel.js";

const EMPTY = {
  goal: { text: "", tests: [], why: "", evidence: [] },
  steps: [],
  evidence: [],
  side_effects: [],
  objections: [],
  assumptions: [],
  open: [],
};
const step = (id, more = {}) => ({ id, title: "", levers: [], why: "", alternatives: [], evidence: [], affected: "", ...more });
const other = (id, more = {}) => ({ id, text: "", settings: null, why_not: "", ...more });
const count = (number, make) => Array.from({ length: number }, (_, index) => make(index + 1));

test("ein voller und ein leerer Vorschlag gehen", () => {
  assert.equal(problemInProposal(proposal()), null);
  assert.equal(problemInProposal(proposal({ ...EMPTY, summary: "", settings: { scenario: "base", values: {} } })), null);
  const unfinished = {
    ...EMPTY.goal,
    tests: [
      { quantity: "fund_ratio", year: null, min: null },
      { landmark: "fund_used_up_first", never_until: null },
    ],
  }; // prettier-ignore
  assert.equal(problemInProposal(proposal({ goal: unfinished })), null);
});

test("jedes Feld wird geprüft, und der Fehler nennt es", () => {
  const cases = {
    format: { format: 2 },
    summary: { summary: "x".repeat(401) },
    "settings.scenario": { settings: { scenario: "eigenes", values: {} } },
    "goal.tests.0.year": { goal: { ...EMPTY.goal, tests: [{ quantity: "fund_ratio", year: 2025, min: 100 }] } },
    "goal.effect": { goal: { ...EMPTY.goal, effect: 12 } },
    "steps.0.id": { steps: [step("alles")] },
    "steps.0.effect": { steps: [step("m1", { effect: 83.8 })] },
    "evidence.0.url": { evidence: [{ ...proposal().evidence[1], url: "javascript:alert(1)" }] },
    "evidence.0.certainty": { evidence: [{ ...proposal().evidence[1], certainty: 5 }] },
    "assumptions.0.ref": { assumptions: [{ ref: "", certainty: null, comment: "" }] },
    turning_point: { turning_point: null },
  };
  for (const [field, more] of Object.entries(cases)) assert.equal(problemInProposal(proposal(more)), field, field);
  assert.equal(problemInProposal({ format: 1 }), "settings");
  assert.throws(() => checkContent("proposal", proposal({ summary: 7 })), { code: "invalid", field: "draft.summary" });
  assert.throws(() => checkContent("proposal", null), { code: "invalid", field: "draft.format" });
});

test("eine Kennung gibt es nur einmal, auch über die Teile hinweg", () => {
  const twice = (more) => problemInProposal(proposal({ ...EMPTY, ...more }));
  assert.equal(twice({ steps: [step("m1"), step("m1")] }), "steps.1.id");
  assert.equal(
    twice({ steps: [step("m1", { alternatives: [other("a1")] }), step("m2", { alternatives: [other("a1")] })] }),
    "steps.1.alternatives.0.id",
  );
  assert.equal(twice({ steps: [step("m1")], open: [{ id: "m1", text: "" }] }), "open.0.id");
});

test("mehr, als ein Browser in nützlicher Zeit nachrechnet, geht nicht", () => {
  const steps = (first, second) => ({
    ...EMPTY,
    steps: [step("m1", { alternatives: count(first, (n) => other(`a${n}`)) }), step("m2", { alternatives: count(second, (n) => other(`c${n}`)) })],
  });
  assert.equal(problemInProposal(proposal(steps(10, MOST.alternatives - 10))), null);
  assert.equal(problemInProposal(proposal(steps(10, MOST.alternatives - 9))), "steps");
  const marks = (number) => count(number, (n) => `[[need vat_points m1 ${2030 + n}]]`).join(" ");
  assert.equal(
    problemInProposal(proposal({ turning_point: `${marks(MOST.needs - 1)} ${marks(3)}` })),
    null,
    "dieselbe Marke zählt einmal, eine steht im Beispiel",
  );
  assert.equal(problemInProposal(proposal({ turning_point: marks(MOST.needs) })), "steps");
  const long = { scenario: "base", values: { a: "x".repeat(MOST.settings) } };
  assert.equal(problemInProposal(proposal({ settings: long })), "settings");
  assert.equal(problemInProposal(proposal({ ...EMPTY, steps: [step("m1", { alternatives: [other("a1", { settings: long })] })] })), "settings");
});

test("über 200 000 Zeichen nimmt der Server nichts an, gezählt wie in der Datenbank", () => {
  // So viel passt nur in Folien mit sehr langen Notizen.
  const deck = (letter, number) => ({
    format: 1,
    slides: Array.from({ length: 60 }, (_, index) => ({
      id: `f${index + 1}`,
      layout: "text",
      notes: letter.repeat(Math.min(4000, Math.max(0, number - index * 4000))),
    })),
  });
  const frame = JSON.stringify(deck("", 0)).length;
  assert.doesNotThrow(() => checkContent("deck", deck("👍", 200_000 - frame)));
  assert.throws(() => checkContent("deck", deck("x", 200_001 - frame)), { code: "too_large", field: "draft" });
});
