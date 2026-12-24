// Handgriffe an der Begründung: Was immer jemand in welcher Reihenfolge auch drückt, es bleibt ein Vorschlag, den der Server annimmt.

import assert from "node:assert/strict";
import { test } from "node:test";
import * as edit from "../../../web/static/js/plattform/arbeitsplatz/bearbeiten.js";
import { emptyProposal, LENGTH, MOST } from "../../../web/static/js/plattform/arbeitsplatz/inhalt.js";
import { problemInProposal } from "../../src/dokumente/vorschlag.js";
import { FORMS } from "../../src/rahmen/aufrufe.js";
import { proposal } from "../dokumente/vorschlag-beispiel.js";

const MODEL = proposal().model;

test("jedes Feld fasst so viel, wie die Schnittstelle erlaubt", () => {
  const { properties } = FORMS.ProposalContent;
  const fieldsOf = {
    ...Object.fromEntries(
      ["evidence", "side_effects", "objections", "assumptions", "open", "steps"].map((name) => [name, properties[name].items.properties]),
    ),
  }; // prettier-ignore
  fieldsOf.goal = properties.goal.properties;
  fieldsOf.alternatives = fieldsOf.steps.alternatives.items.properties;
  for (const [name, limit] of Object.entries(LENGTH)) {
    if (typeof limit === "number") assert.equal(limit, properties[name].maxLength, name);
    else for (const [field, most] of Object.entries(limit)) assert.equal(most, fieldsOf[name][field].maxLength, `${name}.${field}`);
  }
  assert.equal(MOST.evidenceIds, FORMS.EvidenceIds.maxItems);
  // Kein Feld für einen Text fehlt: Alles, was die Person schreibt, hat eine Grenze
  for (const [name, fields] of Object.entries(fieldsOf))
    for (const [field, form] of Object.entries(fields))
      if (form.type === "string" && form.maxLength && !["ref"].includes(field)) assert.ok(LENGTH[name][field], `${name}.${field}`);
});

test("dreihundert zufällige Folgen von Handgriffen: immer gültig, und kein Verweis zeigt ins Leere", () => {
  let seed = 7;
  const random = (limit) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % limit;
  };
  const pick = (list) => list[random(list.length)];
  const actions = [
    (content) => edit.add(content, pick(["steps", "evidence", "side_effects", "objections", "open"]), random(2) ? {} : {}),
    (content) => edit.add(content, "objections", { step: content.steps[0]?.id ?? null }),
    (content) => edit.remove(content, pick([...edit.idsOf(content), "x1"])),
    (content) => edit.move(content, pick([...edit.idsOf(content), "x1"]), pick([-1, 1])),
    (content) => edit.attachEvidence(content, pick(["goal", ...edit.idsOf(content)]), content.evidence[0]?.id ?? "b1") ?? 0,
    (content) => edit.detachEvidence(content, pick(["goal", ...edit.idsOf(content)]), pick(content.evidence)?.id ?? "b1"),
    (content) => edit.toggleMain(content, pick([...content.evidence, ...content.objections, { id: "x1" }]).id),
    (content) => edit.rate(content, pick([...content.evidence, { id: "x1" }]).id, 1 + random(4)),
    (content) => edit.judge(content, pick(["annahme:neue_renten", "annahme:rendite", "szenario:bevoelkerung"]), pick([null, 1, 2, 3, 4])),
    (content) => edit.assign(content, pick([...edit.idsOf(content), "x1"]), pick([...content.steps, { id: "m99" }]).id),
    (content) => edit.setText(content, pick(["summary", "goal.why", "turning_point", "annahme:rendite.comment", "x1.text"]), "Text"),
    (content) => edit.setText(content, `${pick([...content.objections, { id: "x1" }]).id}.answer`, "Antwort"),
    (content) => edit.setTests(content, [{ quantity: "fund_ratio", year: 2050, min: 100 }]),
  ];
  for (let round = 0; round < 300; round += 1) {
    const content = random(2) ? proposal() : emptyProposal(MODEL);
    for (let count = 0; count < 40; count += 1) {
      pick(actions)(content);
      assert.equal(problemInProposal(content), null, `Folge ${round}, Schritt ${count}`);
      const evidence = new Set(content.evidence.map(({ id }) => id));
      const steps = new Set([null, ...content.steps.map(({ id }) => id)]);
      for (const part of [content.goal, ...content.steps, ...content.objections, ...content.side_effects])
        for (const id of part.evidence) assert.ok(evidence.has(id), `Beleg ${id}`);
      for (const { step } of [...content.objections, ...content.side_effects]) assert.ok(steps.has(step), `Massnahme ${step}`);
      assert.ok(content.objections.filter(({ main }) => main).length <= 1);
    }
  }
});

test("schreiben: an jeden Ort, auch an eine Annahme, zu der noch nichts steht", () => {
  const content = proposal();
  const places = ["summary", "goal.text", "goal.why", "turning_point", `${content.steps[0].id}.why`, `${content.objections[0].id}.answer`];
  for (const place of places) {
    edit.setText(content, place, `Neu: ${place}`);
    assert.equal(edit.textAt(content, place), `Neu: ${place}`);
    assert.ok(edit.lengthOf(content, place) >= 400, place);
  }
  assert.equal(edit.textAt(content, "annahme:rendite.comment"), "");
  edit.setText(content, "annahme:rendite.comment", "Das weiss niemand.");
  assert.deepEqual(content.assumptions.at(-1), { ref: "annahme:rendite", certainty: null, comment: "Das weiss niemand." });
  assert.equal(edit.lengthOf(content, "annahme:rendite.comment"), 1000);
  const before = structuredClone(content);
  edit.setText(content, "g99999.text", "Den Einwand hat das andere Gerät eben gelöscht");
  assert.deepEqual(content, before);
});

test("wegnehmen: Eine Massnahme lässt ihre Einwände stehen, ein Beleg nimmt jeden Verweis mit", () => {
  const content = proposal();
  const [step] = content.steps;
  const objection = edit.add(content, "objections", { step: step.id });
  const effect = edit.add(content, "side_effects", { step: step.id });
  edit.remove(content, step.id);
  assert.deepEqual([edit.find(content, objection).part.step, edit.find(content, effect).part.step], [null, null]);
  const [evidence] = content.evidence;
  edit.attachEvidence(content, "goal", evidence.id);
  edit.attachEvidence(content, "goal", evidence.id);
  assert.equal(content.goal.evidence.filter((id) => id === evidence.id).length, 1, "derselbe Beleg steht nie zweimal da");
  edit.remove(content, evidence.id);
  assert.ok(!JSON.stringify(content).includes(`"${evidence.id}"`));
});

test("ein leerer Beleg verschwindet mit dem letzten Verweis, ein geschriebener bleibt", () => {
  const content = emptyProposal(MODEL);
  const empty = edit.add(content, "evidence");
  const written = edit.add(content, "evidence", { short: "Studie" });
  for (const id of [empty, written]) {
    edit.attachEvidence(content, "goal", id);
    edit.detachEvidence(content, "goal", id);
  }
  assert.deepEqual(
    content.evidence.map(({ id }) => id),
    [written],
  );
  assert.equal(edit.isBlank(content, written), false);
});

test("höchstens ein stärkster Einwand, und je Massnahme ein wichtigster Beleg", () => {
  const content = emptyProposal(MODEL);
  const [one, two] = [edit.add(content, "objections"), edit.add(content, "objections")];
  const mains = (kind) => content[kind].filter(({ main }) => main).map(({ id }) => id);
  edit.toggleMain(content, one);
  edit.toggleMain(content, two);
  assert.deepEqual(mains("objections"), [two]);
  edit.toggleMain(content, two);
  assert.deepEqual(mains("objections"), []);
  const steps = [edit.add(content, "steps"), edit.add(content, "steps")];
  const evidence = steps.flatMap((step) => [1, 2].map(() => ({ step, id: edit.add(content, "evidence") })));
  for (const { step, id } of evidence) edit.attachEvidence(content, step, id);
  edit.toggleMain(content, evidence[0].id);
  edit.toggleMain(content, evidence[2].id);
  assert.deepEqual(mains("evidence"), [evidence[0].id, evidence[2].id], "der Beleg der anderen Massnahme bleibt");
  edit.toggleMain(content, evidence[1].id);
  assert.deepEqual(mains("evidence"), [evidence[1].id, evidence[2].id]);
});

test("ist kein Platz mehr, geschieht nichts", () => {
  const content = emptyProposal(MODEL);
  for (let count = 0; count < MOST.open; count += 1) assert.ok(edit.add(content, "open"));
  assert.equal(edit.add(content, "open"), null);
  assert.equal(content.open.length, MOST.open);
  for (let count = 0; count < MOST.assumptions + 5; count += 1) edit.judge(content, `annahme:nummer_${count}`, 1);
  assert.equal(content.assumptions.length, MOST.assumptions);
  edit.setText(content, "annahme:zu_viel.comment", "Text");
  assert.equal(problemInProposal(content), null);
});
