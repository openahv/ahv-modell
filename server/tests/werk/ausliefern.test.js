// Seite und Server gehen immer mit demselben Schalter und derselben Stufe hinaus.

import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentsFor, planOf, tablesFor } from "../../werkzeuge/ausliefern.js";

const HEAD = "a".repeat(40);
const body = (mode, stage) =>
  mode === "aus" ? '<body data-page="index" data-root="">' : `<body data-page="index" data-root="" data-plattform="${mode}" data-stufe="${stage}">`;
const VARS = {
  OPENAHV_ADRESSEN: "openahv.test, zweite.test",
  OPENAHV_MAILSERVER: "mail.beispiel.test:465",
  OPENAHV_POSTFACH: "konto@openahv.test",
  OPENAHV_ABLAGE: "https://speicher.beispiel.test/kopien",
  OPENAHV_KOPIE_FUER: "person-1=öffentlich",
};
const facts = (more = {}) => ({
  target: "echt",
  page: body("an", 1),
  scripts: ["api.js", "rahmen.js"],
  stand: { commit: HEAD, changed: false },
  head: HEAD,
  changed: false,
  databases: [{ database_id: "5d1f0c6e-1111-4222-8333-444455556666" }],
  ...more,
  vars: { ...VARS, ...more.vars },
  site: { plattform: "an", plattform_stufe: 1, site_url: "https://openahv.test", ...more.site },
});

test("passt alles, gehen Schalter und Stufe aus web/site.yaml an den Server", () => {
  const plan = planOf(facts());
  assert.deepEqual(plan, { mode: "an", stage: "1", problems: [], missing: [] });
  assert.deepEqual(argumentsFor({ target: "echt", ...plan, probe: null }), [
    "deploy",
    "--env=",
    "--strict",
    "--var",
    "OPENAHV_PLATTFORM:an",
    "--var",
    "OPENAHV_STUFE:1",
  ]);
  assert.deepEqual(planOf(facts({ site: { plattform: "aus", plattform_stufe: 1 }, page: body("aus"), scripts: [] })).problems, []);
});

test("die Testumgebung ist immer an und kennt ihre eigene Stufe", () => {
  const plan = planOf(facts({ target: "test", stage: "2", site: { plattform: "aus", plattform_stufe: 1 }, page: body("an", 2) }));
  assert.deepEqual([plan.mode, plan.stage, plan.problems], ["an", "2", []]);
  const args = argumentsFor({ target: "test", ...plan, probe: "ordner" });
  assert.ok(args.includes("--env=test") && args.includes("--dry-run"));
});

for (const [name, more, sentence] of [
  ["die Seite ist mit einem anderen Schalter gebaut", { page: body("aus") }, /steht auf «aus»/],
  ["die Seite ist mit einer anderen Stufe gebaut", { page: body("an", 3) }, /steht auf «an» 3/],
  ["die Vorschau mit erfundenen Personen", { site: { plattform: "vorschau", plattform_stufe: 1 }, page: body("vorschau", 1) }, /nur «aus» oder «an»/],
  ["die Seite fehlt", { page: null, stand: null }, /noch keine gebaute Seite/],
  ["die Seite ist älter als der Code", { stand: { commit: "b".repeat(40), changed: false } }, /älter als/],
  ["es gibt ungesicherte Änderungen", { changed: true }, /nicht festgehalten/],
  ["die Plattform ist aus, aber es liegen noch Dateien davon da", { site: { plattform: "aus", plattform_stufe: 1 }, page: body("aus") }, /api\.js/],
  ["der nachgestellte Server liegt noch da", { scripts: ["api.js", "attrappe.js"] }, /hingehört: attrappe\.js\./],
  ["die erfundenen Personen liegen noch da", { scripts: ["api.js", "beispiele.js"] }, /hingehört: beispiele\.js\./],
  ["eine Stufe für die echte Seite", { stage: "3" }, /steht in web\/site\.yaml/],
  ["es gäbe keine Sicherung", { vars: { OPENAHV_ABLAGE: "keine" } }, /braucht eine Sicherung/],
  ["Bilder und Mails nennen zwei Adressen", { vars: { OPENAHV_ADRESSEN: "alt.test" } }, /Bildern steht openahv\.test .* Mails alt\.test/],
  ["eine Stufe, die es nicht gibt", { target: "test", stage: "4", page: body("an", 4) }, /gibt es nicht/],
])
  test(`ausgeliefert wird nicht: ${name}`, () => {
    const { problems } = planOf(facts(more));
    assert.ok(
      problems.some((entry) => sentence.test(entry)),
      problems.join(" | "),
    );
  });

test("ohne Plattform und in der Testumgebung darf die Adresse eine andere sein", () => {
  const off = { site: { plattform: "aus" }, page: body("aus"), scripts: [] };
  assert.deepEqual(planOf(facts({ vars: { OPENAHV_ADRESSEN: "alt.test" }, ...off })).problems, []);
  assert.deepEqual(planOf(facts({ vars: { OPENAHV_ADRESSEN: "test.openahv.test" }, target: "test", stage: "1" })).problems, []);
});

test("ohne echte Datenbank geht nur eine Probe", () => {
  const plan = planOf(facts({ databases: [{ database_id: "00000000-0000-0000-0000-000000000001" }] }));
  assert.deepEqual([plan.problems.length, plan.missing.length], [0, 1]);
});

test("fehlt eine Angabe für Mails oder Sicherung, nennt sie das Werkzeug beim Namen", () => {
  const { problems, missing } = planOf(facts({ vars: { OPENAHV_ABLAGE: "", OPENAHV_KOPIE_FUER: undefined } }));
  assert.deepEqual([problems, missing.length], [[], 1]);
  assert.match(missing[0], /bei OPENAHV_ABLAGE, OPENAHV_KOPIE_FUER\. /);
  const test = facts({ target: "test", stage: "1", vars: { OPENAHV_ABLAGE: "keine", OPENAHV_KOPIE_FUER: undefined } });
  assert.deepEqual(planOf(test).missing, [], "in der Testumgebung gibt es absichtlich keine");
  const off = { site: { plattform: "aus" }, page: body("aus"), scripts: [] };
  assert.deepEqual(planOf(facts({ vars: { OPENAHV_ABLAGE: "" }, ...off })).missing, [], "ist die Plattform aus, braucht es nichts davon");
});

test("die Tabellen kommen vor dem Server, in beiden Datenbanken der richtigen Umgebung", () => {
  const databases = [{ binding: "DB" }, { binding: "STOP_LIST" }];
  assert.deepEqual(tablesFor({ target: "test", databases }), [
    ["d1", "migrations", "apply", "DB", "--remote", "--env=test"],
    ["d1", "migrations", "apply", "STOP_LIST", "--remote", "--env=test"],
  ]);
  assert.equal(tablesFor({ target: "echt", databases })[0].at(-1), "--env=");
});
