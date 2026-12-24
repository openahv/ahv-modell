// Was wann gilt, und was ein Satz fast wörtlich, aber falsch wiedergibt. Jede Regel für sich, denn im Prüfer hält oft schon eine andere denselben Satz auf.

import assert from "node:assert/strict";
import { test } from "node:test";
import { isUnread, lineOf, withoutPast } from "../../../web/static/js/plattform/fragen/gueltig.js";
import { misquotes } from "../../../web/static/js/plattform/fragen/wortlaut.js";
import { asOf, wrongAmount, yearsIn } from "../../../web/static/js/plattform/fragen/zeit.js";
import { INDEX } from "./beispielwissen.js";

const [BEFORE, AFTER] = ["2026-12-24", "2027-02-01"];
const CHANGES = [{ since: "2027-01-01", old: 435, new: 444 }];

test("ein Satz sagt mit Zahlen und mit Worten, von welchem Jahr er spricht", () => {
  for (const [text, years] of [
    ["Ab 2027 sind es 444 Franken.", [2027]],
    ["Vor 2027 waren es 435 Franken.", [2026]],
    ["Bis zum 1. Januar 2027 sind es 435 Franken.", [2026]],
    ["Bis Ende 2026 sind es 435 Franken.", [2026]],
    ["Nach 2026 sind es 444 Franken.", [2027]],
    ["Nächstes Jahr sind es 444 Franken.", [2027]],
    ["Heute sind es 435 Franken.", [2026]],
    ["Es sind 435 Franken.", []],
    ["Für die Jahrgänge 1961 bis 1969 und den Jahrgang 1970 gilt etwas anderes.", []],
  ])
    assert.deepEqual(yearsIn(text, BEFORE), years, text);
});

test("ein Betrag gehört zu seinem Jahr, ohne Jahr meint der Satz heute", () => {
  const isWrong = (day) => (text) => wrongAmount(text, CHANGES, day);
  for (const text of [
    "435 Franken.",
    "435 Franken, ab 2027 sind es 444 Franken.",
    "Er steigt von 435 auf 444 Franken.",
    "Ab 2027 sind es 444 statt 435 Franken.",
    "Es sind 444 Franken statt 435 Franken.",
  ])
    assert.equal(isWrong(BEFORE)(text), false, text);
  for (const text of [
    "444 Franken.",
    "Ab 2027 sind es 435 Franken.",
    "Nächstes Jahr sind es 435 Franken.",
    "Er steigt von 444 auf 435 Franken.",
    "Es sind 435 statt 444 Franken.",
  ])
    assert.equal(isWrong(BEFORE)(text), true, text);
  for (const text of ["444 Franken.", "Bis Ende 2026 waren es 435 Franken.", "Letztes Jahr waren es 435 Franken."])
    assert.equal(isWrong(AFTER)(text), false, text);
  for (const text of ["435 Franken.", "Vor 2027 waren es 444 Franken.", "Heute sind es 435 Franken."]) assert.equal(isWrong(AFTER)(text), true, text);
  assert.equal(isWrong(AFTER)("Das sind 435 Milliarden Franken."), false);
});

test("was erst später gilt, liest nur ein Satz mit diesem Jahr, und was vorbei ist, keiner mehr", () => {
  const place = { pieces: [{ text: "immer" }, { text: "alt", until: "2026-12-31" }, { text: "neu", since: "2027-01-01" }] };
  const read = (text, day) => asOf(place, text, day).pieces.map((piece) => piece.text);
  assert.deepEqual(read("Wie viel?", BEFORE), ["immer", "alt"]);
  assert.deepEqual(read("Ab 2027?", BEFORE), ["immer", "alt", "neu"]);
  assert.deepEqual(read("Vor 2027?", BEFORE), ["immer", "alt"]);
  assert.deepEqual(read("Wie viel?", AFTER), ["immer", "neu"]);
});

test("ein «nicht» zu viel oder zu wenig kehrt den Satz um", () => {
  const isTurned = (text, there) => misquotes(text, [there], INDEX.rules);
  const rule = "Der Zuschlag zur Altersrente zählt bei den Ergänzungsleistungen als Einnahme.";
  const denied = "Der Zuschlag zur Altersrente zählt bei den Ergänzungsleistungen nicht als Einnahme.";
  assert.equal(isTurned(denied, rule), true);
  assert.equal(isTurned(rule, denied), true);
  assert.equal(isTurned(rule, rule), false);
  // Mit einem anderen Wort verneint sagt er dasselbe.
  assert.equal(isTurned("Der Zuschlag zur Altersrente zählt bei den Ergänzungsleistungen nie als Einnahme.", denied), false);
});

test("die Zeile eines Treffers nennt den Betrag dieses Tages, von selbst", () => {
  const hit = {
    text: "Beiträge.",
    dated: [
      { text: "Bis 2026: 435 Franken.", until: "2026-12-31" },
      { text: "Ab 2027: 444 Franken.", since: "2027-01-01" },
    ],
  };
  const [old, late] = ["Bis 2026: 435 Franken. Beiträge.", "Ab 2027: 444 Franken. Beiträge."];
  assert.deepEqual(
    ["2026-12-31", "2027-01-01", "2027-01-02"].map((day) => lineOf(hit, day)),
    [old, late, late],
  );
  assert.equal(lineOf({ text: "Beiträge." }, "2027-01-01"), "Beiträge.");
});

test("hat niemand mehr nachgelesen, sagt es die Seite, und die KI bekommt das Gesetz nicht mehr", () => {
  const law = { checked: "2027-12-31", pieces: [{ text: "immer" }] };
  assert.deepEqual([isUnread(law, "2027-12-31"), isUnread(law, "2028-01-01"), isUnread({}, "2099-01-01")], [false, true, false]);
  assert.deepEqual([withoutPast(law, "2027-12-31").pieces.length, withoutPast(law, "2028-01-01").pieces.length], [1, 0]);
});
