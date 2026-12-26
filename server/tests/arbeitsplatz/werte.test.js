// Was die Begründung aus einem Ergebnis abliest. ergebnis.json ist ein echter Lauf des Modells zum Beispielvorschlag: Rentenalter 66 und 0,3 Punkte mehr
// Mehrwertsteuer. Geprüft wird nicht das Modell, sondern dass jede Zahl am richtigen Ort landet und keine fehlende als null Franken dasteht.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { splitMarks } from "../../../web/static/js/plattform/arbeitsplatz/inhalt.js";
import { markText, payersOf, readResult } from "../../../web/static/js/plattform/arbeitsplatz/werte.js";
import { PROPOSALS } from "../../../web/static/js/plattform/beispiele.js";
import { problemsOf } from "../../src/rahmen/formen.js";

const RESULT = JSON.parse(readFileSync(new URL("ergebnis.json", import.meta.url), "utf8"));
const content = () => structuredClone(PROPOSALS.at(-1).content);
const result = () => structuredClone(RESULT);
const near = (value, wanted, what) => assert.ok(Math.abs(value - wanted) < 1e-9, `${what}: ${value} statt ${wanted}`);

test("das Beispiel hat die Form, die der Server verlangt", () => {
  assert.deepEqual(problemsOf({ $ref: "Result" }, RESULT), []);
});

test("die Balken schliessen lückenlos aneinander, vom geltenden Recht bis zum Vorschlag, in jedem Jahr", () => {
  const values = readResult(content(), result());
  assert.deepEqual([values.year, values.others, values.target], [2050, [2070], 12]);
  near(values.rows[0].from, values.law.months[2050], "Anfang");
  near(values.rows[1].from, values.rows[0].to, "zweite Massnahme");
  near(values.together.from, values.rows[1].to, "Zusammenspiel");
  near(values.together.from + values.together.months, values.whole.months[2050], "Schluss");
  const later = values.law.months[2070] + values.rows.reduce((sum, row) => sum + row.later[0].months, 0) + values.together.later[0].months;
  near(later, values.whole.months[2070], "Ende 2070");
  near(values.whole.months[2050], RESULT.runs.base.yearly.fund_ratio[25] * 0.12, "Monate aus Prozent");
  // Was das Modell selbst als Zusammenspiel rechnet, ist dasselbe, bis auf das Runden in ergebnis.json
  assert.ok(Math.abs(values.together.months - RESULT.effects.at(-1).by_year[2050] * 0.12) < 1e-3);
});

test("gilt das Ziel für ein anderes Jahr, stehen die Balken für dieses, sofern das Modell es rechnete", () => {
  const wanted = content();
  wanted.goal.tests = [{ quantity: "fund_ratio", year: 2040, min: 50 }];
  const without = readResult(wanted, result());
  assert.deepEqual([without.year, without.target], [2050, null], "ohne Wirkung je Massnahme im Zieljahr bleiben sie bei 2050");
  assert.equal(without.tests[0].state, "met", "das Ziel selbst lässt sich trotzdem prüfen");
  const computed = result();
  for (const effect of computed.effects) effect.by_year[2040] = 10;
  const values = readResult(wanted, computed);
  assert.deepEqual([values.year, values.others, values.target], [2040, [2050, 2070], 6]);
  near(values.together.from + values.together.months, values.whole.months[2040], "Schluss 2040");
});

test("rechnet das Modell eine Massnahme nicht einzeln, steht dort nichts, und alle anderen Balken stimmen trotzdem", () => {
  const wanted = content();
  wanted.steps.splice(1, 0, { ...wanted.steps[0], id: "m7", levers: [] });
  const computed = result();
  computed.effects.splice(1, 0, { step: "m7", by_year: { 2050: null, 2070: null } });
  const values = readResult(wanted, computed);
  assert.deepEqual(
    values.rows.map(({ months }) => months === null),
    [false, true, false],
  );
  assert.equal(values.rows[1].whoPays, null);
  near(values.rows[2].from, values.rows[0].to, "nach der Lücke");
  near(values.together.from + values.together.months, values.whole.months[2050], "Schluss");
});

test("Einstellungen ohne Massnahme bekommen eine eigene Stufe, und bei einer einzigen Massnahme gibt es kein Zusammenspiel", () => {
  const wanted = content();
  wanted.steps.length = 1;
  const computed = result();
  computed.effects[1].step = "other";
  const values = readResult(wanted, computed);
  assert.deepEqual(
    values.rows.map(({ id }) => id),
    ["m1", "other"],
  );
  computed.effects.splice(1, 1);
  computed.runs.base.yearly.fund_ratio[25] = computed.without.base.yearly.fund_ratio[25] + computed.effects[0].by_year[2050];
  assert.equal(readResult(wanted, computed).together, null);
});

test("ohne Ergebnis ist alles unbekannt und nichts null Franken", () => {
  const values = readResult(content(), null);
  assert.equal(values.isComputed, false);
  assert.deepEqual(
    [values.law.months, values.whole.months],
    [
      { 2050: null, 2070: null },
      { 2050: null, 2070: null },
    ],
  ); // prettier-ignore
  assert.deepEqual(
    values.rows.map(({ months, from, to, whoPays }) => [months, from, to, whoPays]),
    [
      [null, null, null, null],
      [null, null, null, null],
    ],
  );
  assert.deepEqual([values.together, values.whole.course, values.cases, values.alternative("a1"), values.own], [null, null, [], null, null]);
  assert.deepEqual(
    values.tests.map(({ state }) => state),
    ["unknown", "unknown"],
  );
});

test("ob ein Ziel erreicht ist: erreicht, verfehlt, knapp, halb ausgefüllt", () => {
  const wanted = content();
  const fund = (year, min) => ({ quantity: "fund_ratio", year, min });
  const never = (year) => ({ landmark: "fund_used_up_first", never_until: year });
  const states = (tests, computed = result()) => {
    wanted.goal.tests = tests;
    return readResult(wanted, computed).tests.map(({ state, close }) => (close ? "close" : state));
  };
  assert.deepEqual(states([fund(2050, 100), fund(2050, 111.2), fund(2050, 200), fund(2050, null), fund(null, 100)]), [
    "met",
    "close",
    "missed",
    "open",
    "open",
  ]);
  assert.deepEqual(states([fund(2130, 0), never(2130), never(null)]), ["met", "met", "open"]);
  const poor = result();
  poor.runs.base.landmarks.fund_used_up_first = 2060;
  assert.deepEqual(states([never(2059), never(2060), never(2130)], poor), ["met", "missed", "missed"]);
  const short = result();
  short.runs.base.years.to = 2070;
  short.runs.base.yearly.fund_ratio.length = 46;
  assert.deepEqual(states([fund(2100, 0)], short), ["unknown"], "über das Ende des Laufs hinaus weiss niemand etwas");
});

test("der Verlauf: Jahre unter einer Jahresausgabe und der tiefste Stand bis 2070", () => {
  const course = (change) => {
    const computed = result();
    const { fund_ratio } = computed.runs.base.yearly;
    for (let index = 0; index < fund_ratio.length; index += 1) fund_ratio[index] = change(2025 + index, fund_ratio[index]);
    return readResult(content(), computed).whole.course;
  };
  assert.deepEqual(
    course((year) => (year === 2025 ? 1 : 150)),
    { lowest: { year: 2026, months: 18 }, below: { from: null, to: null, count: 0 }, last: 2070 },
    "2025 liegt vor dem Vorschlag",
  );
  assert.deepEqual(course((year) => (year === 2030 || year === 2040 ? 50 : 100)).below, { from: 2030, to: 2040, count: 2 });
  assert.deepEqual(course((year) => (year > 2070 ? -900 : 100)).lowest, { year: 2026, months: 12 });
});

test("«Und wenn es anders kommt?»: die stärkste Annahme zuerst, jede Spanne enthält auch den Vorschlag selbst", () => {
  const { cases, whole } = readResult(content(), result());
  assert.equal(cases.length, Object.keys(RESULT.turning_points).length);
  assert.equal(cases[0].ref, "szenario:bevoelkerung");
  for (const [index, one] of cases.entries()) {
    assert.ok(one.low <= whole.months[2050] && one.high >= whole.months[2050], one.ref);
    if (index) assert.ok(one.high - one.low <= cases[index - 1].high - cases[index - 1].low, one.ref);
  }
  const broken = result();
  broken.turning_points = { "annahme:rendite": { tiefer: { 2050: null, 2070: null } } };
  assert.deepEqual(readResult(content(), broken).cases[0].isKnown, false);
});

test("wer zahlt: in fester Reihenfolge, nur wer etwas merkt, auch neben der AHV", () => {
  assert.deepEqual(
    payersOf(RESULT.effects[0].who_pays).map(({ name }) => name),
    ["employees", "employers", "federal", "pensioners"],
  );
  const changed = structuredClone(RESULT.effects[1].who_pays);
  changed["2051_2070"].outside = { federal: 0.4, cantons: 0.01 };
  assert.deepEqual(payersOf(changed).at(-1), { name: "outside_federal", values: [0, 0.4] });
});

test("eine Zahl im Satz: gerundet, in der Einheit, die danebensteht, und nie eine erfundene", () => {
  const show = (text, placeholders, change = (computed) => computed) =>
    splitMarks(text).map((part) => ("text" in part ? part.text : markText(part, change({ ...result(), placeholders }), "nie")));
  assert.deepEqual(show("Leer [[m fund_used_up_first ohne]].", RESULT.placeholders), ["Leer ", "2045", "."]);
  assert.deepEqual(show("[[need vat_points m1 2050]]", RESULT.placeholders), ["0,22"]);
  const marks = {
    "q fund_ratio alles 2050": 111.17,
    "q mean_pension_2025_prices alles 2050": 2045.677,
    "q expenditure_2025_prices ohne 2050": 71_234,
    "q pay_as_you_go_share ohne 2050": 91.234,
  };
  assert.deepEqual(
    Object.keys(marks).map((name) => show(`[[${name}]]`, marks)[0]),
    ["13,3", "2’046", "71,2", "91,2"],
  );
  assert.deepEqual(show("[[m fund_used_up_first alles]]", { "m fund_used_up_first alles": null }), ["nie"]);
  assert.deepEqual(show("[[m fund_used_up_first m1]] [[q expenditure_2025_prices alles 2050]]", {}), [null, " ", null], "noch nicht gerechnet");
  // Eben eingefügt: Was schon im ganzen Lauf steht, braucht keine neue Rechnung
  assert.deepEqual(show("[[m fund_used_up_first ohne]] [[q fund_ratio alles 2050]] [[q fund_ratio ohne 2050]]", {}), [
    "2045",
    " ",
    "13,3",
    " ",
    "−1,8",
  ]);
  assert.deepEqual(show("[[need vat_points m1 2050]]", { "need vat_points m1 2050": null }), [null]);
  const alone = (computed) => {
    computed.effects[0].by_year = { 2050: null, 2070: null };
    return computed;
  };
  assert.deepEqual(show("[[m fund_used_up_first m1]]", { "m fund_used_up_first m1": null }, alone), [null], "nicht gerechnet ist nicht «nie»");
  assert.equal(markText(splitMarks("[[q fund_ratio alles 2050]]")[0], null, "nie"), null);
});
