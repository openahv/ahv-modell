// Der Prüfer der Formen. Ob er dasselbe sagt wie eine übliche Bibliothek (Ajv), wurde einmal an 59 200 zufälligen Werten verglichen, ohne Unterschied.

import assert from "node:assert/strict";
import { test } from "node:test";
import { answerProblems, problemsOf } from "../../src/rahmen/formen.js";
import { newServer } from "../hilfe/server.js";

const PERSON = {
  type: "object",
  properties: { name: { type: "string" }, more: { type: ["object", "null"], properties: { year: { type: "integer" } } } },
};

test("eine Antwort enthält genau die Felder ihrer Form", () => {
  const cases = [
    [PERSON, { name: "A", more: { year: 2027 } }, []],
    [PERSON, { name: "A", more: null }, []],
    [PERSON, { name: "A", more: null, email: "a@beispiel.test" }, ["email steht nicht darin"]],
    [PERSON, { name: "A" }, ["more fehlt"]],
    [PERSON, { name: "A", more: { year: 2027, key: "x" } }, ["more.key steht nicht darin"]],
    [{ ...PERSON, required: ["name"] }, { name: "A" }, []],
    [{ ...PERSON, additionalProperties: true }, { name: "A", more: null, other: 1 }, []],
    [{ type: "object" }, { anything: 1 }, []],
    [
      { type: "array", items: PERSON },
      [
        { name: "A", more: null },
        { name: "B", more: null, x: 1 },
      ],
      ["1.x steht nicht darin"],
    ],
    [{ type: "object", additionalProperties: PERSON }, { p1: { name: "A", more: null, x: 1 } }, ["p1.x steht nicht darin"]],
    [{ anyOf: [PERSON, { type: "null" }] }, { name: "A", more: null, x: 1 }, ["x steht nicht darin"]],
    [{ anyOf: [PERSON, { type: "null" }] }, null, []],
    [{ allOf: [PERSON, { type: "object", properties: { id: { type: "string" } } }] }, { name: "A", more: null, id: "1" }, []],
    [
      { allOf: [PERSON, { type: "object", properties: { id: { type: "string" } } }] },
      { name: "A", more: null, x: 1 },
      ["id fehlt", "x steht nicht darin"],
    ],
  ];
  for (const [form, value, expected] of cases) assert.deepEqual(answerProblems(form, value), expected, JSON.stringify([form, value]));
  assert.deepEqual(problemsOf(PERSON, { name: "A", email: "a@beispiel.test" }), [], "bei einer Anfrage entscheidet allein die Form");
});

test("gibt ein Baustein aus Versehen etwas Privates mit, fällt es in Tests und auf dem Laptop auf", async () => {
  const good = { signed_in: false, stage: "none", needs: [], ends_at: null };
  let answer = good;
  const server = await newServer({ parts: { konten: { routes: { getSession: async () => answer } } } });
  assert.equal((await server.call("GET", "/session")).status, 200);
  answer = { ...good, member: { id: "p1", email: "p1@beispiel.test" } };
  await assert.rejects(server.call("GET", "/session"), /member\.email steht nicht darin/);
  const real = await newServer({ strict: false, parts: { konten: { routes: { getSession: async () => good } } } });
  assert.equal((await real.call("GET", "/session")).status, 200);
});
