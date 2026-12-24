// Ein Vorschlag, in dem jedes Feld der Form ProposalContent vorkommt. Alles darin ist erfunden.

const later = (value, start) => ({ reform: { value, start, per_year: 0.25 } });

/** @param {object} [more] ersetzt Felder auf der obersten Stufe */
export const proposal = (more = {}) => ({
  format: 1,
  settings: { scenario: "base", values: { reference_age_men: later(66, 2030), reference_age_women: later(66, 2030) } },
  model: { version: "2.0.0", commit: "a".repeat(40), data_as_of: "2025-12-31" },
  summary: "Beispiel: Das Rentenalter steigt ab 2030 auf 66 Jahre.",
  goal: {
    text: "Das Geld im AHV-Fonds ist nie aufgebraucht.",
    tests: [
      { quantity: "fund_ratio", year: 2050, min: 100 },
      { landmark: "fund_used_up_first", never_until: 2130 },
    ],
    why: "Ohne Änderung ist es [[m fund_used_up_first ohne]] so weit.",
    evidence: ["b1"],
  },
  steps: [
    {
      id: "m1",
      title: "Rentenalter 66",
      levers: ["reference_age_men", "reference_age_women"],
      written_for: { reference_age_men: 66 },
      why: "Danach fehlen noch [[need vat_points m1 2050]] Punkte.",
      alternatives: [
        { id: "a1", text: "Erst ab 2035", settings: { scenario: "base", values: { reference_age_men: later(66, 2035) } }, why_not: "Zu spät." },
        { id: "a2", text: "Nichts tun", settings: null, why_not: "" },
      ],
      evidence: ["b1", "b2"],
      affected: "Jahrgänge ab 1965",
    },
  ],
  evidence: [
    { id: "b1", ref: "quelle:ahvg_2026", short: "AHV-Gesetz", at: "Art. 107", kind: "law", main: true, says: "Beispiel", certainty: 4, because: "" },
    { id: "b2", ref: "text", url: "https://beispiel.test/", short: "Studie", at: "S. 2", kind: "study", says: "", certainty: null, because: "" },
  ],
  side_effects: [{ id: "n1", step: "m1", text: "Beispiel", evidence: ["b2"], in_model: false }],
  objections: [{ id: "g1", step: null, main: true, text: "Beispiel", evidence: [], answer: "" }],
  assumptions: [{ ref: "annahme:neue_renten", certainty: null, comment: "" }],
  open: [{ id: "o1", text: "Beispiel" }],
  turning_point: "",
  ...more,
});
