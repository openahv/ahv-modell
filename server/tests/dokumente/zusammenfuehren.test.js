// Zwei Geräte ändern denselben Vorschlag. Was nur eines änderte, gilt. Haben beide dieselbe Stelle geändert, bleiben beide Fassungen da.

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  merge,
  quietInProposal,
  same,
  textOf,
  valueAt,
  wholeInProposal,
  withValueAt,
} from "../../../web/static/js/plattform/arbeitsplatz/zusammenfuehren.js";
import { problemInProposal } from "../../src/dokumente/vorschlag.js";
import { proposal } from "./vorschlag-beispiel.js";

const rules = { whole: wholeInProposal, quiet: quietInProposal };
const mergeProposals = (base, mine, theirs, more = {}) => merge(base, mine, theirs, { ...rules, ...more });
/** Eine Kopie des Beispiels, an der `change` etwas ändert. */
const changed = (change, from = proposal()) => {
  const content = structuredClone(from);
  change(content);
  return content;
};
const step = (id, more = {}) => ({ id, title: id, levers: [], why: "", alternatives: [], evidence: [], affected: "", ...more });
const reform = (value) => ({ reform: { value, start: 2030, per_year: null } });

test("ändern beide etwas anderes, gilt beides, auch im selben Baustein", () => {
  const mine = changed((c) => {
    c.goal.why = "Meins";
    c.steps[0].why = "Meins";
    c.settings.values.vat_ahv_standard_rate_points = reform(1.7);
    c.evidence.push({ ...c.evidence[1], id: "b7" });
  });
  const theirs = changed((c) => {
    c.goal.text = "Ihres";
    c.steps[0].affected = "Ihres";
    c.settings.values.reference_age_men = reform(67);
    c.evidence.push({ ...c.evidence[1], id: "b8" });
    c.objections[0].answer = "Ihres";
  });
  for (const [one, other] of [
    [mine, theirs],
    [theirs, mine],
  ]) {
    const { value, conflicts } = mergeProposals(proposal(), one, other);
    assert.deepEqual(conflicts, []);
    assert.deepEqual([value.goal.why, value.goal.text], ["Meins", "Ihres"]);
    assert.deepEqual([value.steps[0].why, value.steps[0].affected], ["Meins", "Ihres"]);
    assert.deepEqual(value.settings.values.vat_ahv_standard_rate_points, reform(1.7));
    assert.deepEqual(value.settings.values.reference_age_men, reform(67));
    assert.deepEqual(new Set(value.evidence.map(({ id }) => id)), new Set(["b1", "b2", "b7", "b8"]));
    assert.equal(value.objections[0].answer, "Ihres");
    assert.equal(problemInProposal(value), null);
  }
});

test("ändern beide dieselbe Stelle, bleibt eine stehen, und die andere wartet auf die Person", () => {
  const mine = changed((c) => (c.steps[0].why = "Meins")); // prettier-ignore
  const theirs = changed((c) => (c.steps[0].why = "Ihres")); // prettier-ignore
  const path = ["steps", "m1", "why"];
  assert.deepEqual(mergeProposals(proposal(), mine, theirs).conflicts, [{ path, kept: "mine", other: "Ihres" }]);
  const turned = mergeProposals(proposal(), mine, theirs, { prefer: "theirs" });
  assert.deepEqual(turned.conflicts, [{ path, kept: "theirs", other: "Meins" }]);
  assert.equal(valueAt(turned.value, path), "Ihres");
  assert.deepEqual(mergeProposals(proposal(), mine, structuredClone(mine)).conflicts, [], "dasselbe geschrieben ist kein Streit");
});

test("löscht eines, was das andere ändert, geht der Text nie verloren", () => {
  const gone = changed((c) => c.objections.pop());
  const kept = changed((c) => (c.objections[0].answer = "Ausführliche Antwort")); // prettier-ignore
  for (const [mine, theirs, side] of [
    [gone, kept, "theirs"],
    [kept, gone, "mine"],
  ])
    for (const prefer of ["mine", "theirs"]) {
      const { value, conflicts } = mergeProposals(proposal(), mine, theirs, { prefer });
      assert.equal(value.objections[0].answer, "Ausführliche Antwort");
      assert.deepEqual(conflicts, [{ path: ["objections", "g1"], kept: side, other: undefined }]);
    }
  assert.deepEqual(mergeProposals(proposal(), gone, proposal()).value.objections, [], "nur eines löscht: Es ist weg");
  assert.deepEqual(mergeProposals(proposal(), proposal(), gone).value.objections, []);
});

test("die Einstellung eines Reglers ist ein Stück: nie der Wert vom einen und der Beginn vom anderen", () => {
  const lever = ["settings", "values", "reference_age_men"];
  const mine = changed((c) => (c.settings.values.reference_age_men.reform.value = 67)); // prettier-ignore
  const theirs = changed((c) => (c.settings.values.reference_age_men.reform.start = 2035)); // prettier-ignore
  const { value, conflicts } = mergeProposals(proposal(), mine, theirs);
  assert.deepEqual(valueAt(value, lever), valueAt(mine, lever));
  assert.deepEqual(conflicts, [{ path: lever, kept: "mine", other: valueAt(theirs, lever) }]);
  const tests = (year) => changed((c) => (c.goal.tests[0].year = year)); // prettier-ignore
  assert.deepEqual(mergeProposals(proposal(), tests(2040), tests(2060)).conflicts[0].path, ["goal", "tests"]);
  const other = (value) => changed((c) => (c.steps[0].alternatives[0].settings.values.reference_age_men.reform.value = value)); // prettier-ignore
  assert.deepEqual(mergeProposals(proposal(), other(67), other(68)).conflicts[0].path, ["steps", "m1", "alternatives", "a1", "settings"]);
});

test("um die Fassung des Modells streitet niemand", () => {
  const model = (version) => changed((c) => (c.model.version = version)); // prettier-ignore
  assert.deepEqual(mergeProposals(proposal(), model("2.1.0"), model("2.2.0")).conflicts, []);
});

test("Reihenfolge: Wer umordnet, dessen Ordnung gilt, und Neues steht, wo es hingehört", () => {
  const steps = (...ids) => changed((c) => (c.steps = ids.map((id) => step(id)))); // prettier-ignore
  const order = (base, mine, theirs) =>
    mergeProposals(base, mine, theirs)
      .value.steps.map(({ id }) => id)
      .join(" ");
  const base = steps("m1", "m2", "m3");
  assert.equal(order(base, steps("m3", "m1", "m2"), steps("m1", "m2", "m3", "m4")), "m3 m4 m1 m2");
  assert.equal(order(base, steps("m1", "m2", "m3", "m4"), steps("m3", "m1", "m2")), "m3 m4 m1 m2");
  assert.equal(order(base, steps("m1", "m7", "m2", "m3"), steps("m1", "m2", "m3", "m8")), "m1 m7 m2 m3 m8");
  assert.equal(order(base, steps("m9", "m1", "m2", "m3"), steps("m1", "m3")), "m9 m1 m3");
});

test("Listen von Namen: Was einer dazutut oder wegnimmt, geschieht", () => {
  const evidence = (...ids) => changed((c) => (c.steps[0].evidence = ids)); // prettier-ignore
  const both = (mine, theirs) => mergeProposals(evidence("b1", "b2"), mine, theirs);
  assert.deepEqual(both(evidence("b1", "b2", "b3"), evidence("b1", "b2", "b4")).value.steps[0].evidence, ["b1", "b2", "b4", "b3"]);
  assert.deepEqual(both(evidence("b2"), evidence("b1", "b2", "b4")).value.steps[0].evidence, ["b2", "b4"]);
  assert.deepEqual(both(evidence("b1", "b2", "b3"), evidence("b1")).value.steps[0].evidence, ["b1", "b3"]);
  assert.deepEqual(both(evidence(), evidence("b1")).conflicts, []);
});

test("ein eigener Stand, dessen Antwort verloren ging, ist kein Streit mit sich selbst", () => {
  const sent = changed((c) => {
    c.steps[0].why = "Halb";
    c.open.push({ id: "o2", text: "Halb" });
  });
  const mine = changed((c) => {
    c.steps[0].why = "Halb fertig, jetzt ganz";
    c.open[1].text = "Ganz";
  }, sent);
  assert.deepEqual(mergeProposals(proposal(), mine, sent, { sent }), { value: mine, conflicts: [] });
  // Dazu hat das andere Gerät noch etwas Eigenes geändert
  const theirs = changed((c) => (c.goal.text = "Ihres"), sent); // prettier-ignore
  const { value, conflicts } = mergeProposals(proposal(), mine, theirs, { sent });
  assert.deepEqual([value.steps[0].why, value.open[1].text, value.goal.text, conflicts], ["Halb fertig, jetzt ganz", "Ganz", "Ihres", []]);
  // Dazugetan, gesendet und hier wieder gelöscht: Es kommt nicht zurück
  const without = changed((c) => (c.steps[0].evidence = ["b1"]), proposal()); // prettier-ignore
  const withOne = changed((c) => (c.steps[0].evidence = ["b1", "b2", "b3"]), proposal()); // prettier-ignore
  assert.deepEqual(
    mergeProposals(
      proposal(),
      without,
      changed((c) => (c.summary = "x"), withOne),
      { sent: withOne },
    ).value.steps[0].evidence,
    ["b1"],
  ); // prettier-ignore
});

test("«Zurück» nimmt nur die eigene Änderung weg, nicht, was vom anderen Gerät kam", () => {
  const before = proposal();
  const after = changed((c) => c.steps.pop());
  const now = changed((c) => (c.goal.text = "Vom Handy"), after); // prettier-ignore
  const back = mergeProposals(after, before, now).value;
  assert.deepEqual([back.steps.length, back.goal.text], [1, "Vom Handy"]);
  assert.ok(same(mergeProposals(before, after, back).value, now), "und «Vor» stellt es wieder her");
});

test("eine Stelle lesen und setzen, auch in Listen, auch löschen", () => {
  const content = proposal();
  assert.equal(valueAt(content, ["steps", "m1", "alternatives", "a2", "text"]), "Nichts tun");
  assert.equal(valueAt(content, ["steps", "m9", "why"]), undefined);
  assert.equal(valueAt(withValueAt(content, ["steps", "m1", "why"], "Neu"), ["steps", "m1", "why"]), "Neu");
  assert.deepEqual(withValueAt(content, ["objections", "g1"], undefined).objections, []);
  assert.deepEqual(
    withValueAt(content, ["open", "o2"], { id: "o2", text: "" }).open.map(({ id }) => id),
    ["o1", "o2"],
  ); // prettier-ignore
  assert.equal("reference_age_men" in withValueAt(content, ["settings", "values", "reference_age_men"], undefined).settings.values, false);
  assert.ok(same(withValueAt(content, ["steps", "m9", "why"], "Neu"), content), "den Teil gibt es nicht mehr");
  assert.ok(same(content, proposal()), "das Alte bleibt, wie es war");
  assert.equal(textOf({ b: 1, a: undefined, c: [null, "x"] }), textOf({ c: [null, "x"], b: 1 }));
});

test("fünfhundert zufällige Paare: Kein Text beider Seiten geht je verloren", () => {
  let seed = 7;
  const random = (limit) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % limit;
  };
  const TEXTS = [
    ["summary"],
    ["goal", "text"],
    ["goal", "why"],
    ["steps", "m1", "why"],
    ["steps", "m1", "alternatives", "a1", "why_not"],
    ["evidence", "b2", "says"],
    ["objections", "g1", "answer"],
    ["open", "o1", "text"],
    ["turning_point"],
  ];
  for (let round = 0; round < 500; round += 1) {
    const edit = (side) => {
      let content = proposal();
      const written = [];
      for (let index = 0; index < 1 + random(5); index += 1) {
        const path = TEXTS[random(TEXTS.length)];
        const action = random(4);
        if (action === 3 && path.length > 2) {
          content = withValueAt(content, path.slice(0, 2), undefined);
          continue;
        }
        const text = `${side}${round}-${index}`;
        if (valueAt(content, path) !== undefined) written.push([path, text]);
        content = withValueAt(content, path, text);
      }
      // Es zählt nur, was am Schluss noch dasteht
      return { content, written: written.filter(([path, text]) => valueAt(content, path) === text) };
    };
    const [mine, theirs] = [edit("ich"), edit("sie")];
    for (const prefer of ["mine", "theirs"]) {
      const { value, conflicts } = mergeProposals(proposal(), mine.content, theirs.content, { prefer });
      const all = JSON.stringify([value, conflicts]);
      for (const [path, text] of [...mine.written, ...theirs.written]) assert.ok(all.includes(text), `${round}: ${path.join("/")} «${text}» fehlt`);
      assert.equal(problemInProposal(value), null, String(round));
    }
  }
});
