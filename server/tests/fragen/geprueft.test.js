// Die KI wählt aus, die Seite spricht: Was erscheint, ist ein Satz der Seite, ausser er nennt eine Zahl des Modells und handelt weder von Recht noch von
// Politik noch von der eigenen Rente.

import assert from "node:assert/strict";
import { test } from "node:test";
import { released } from "../../../web/static/js/plattform/fragen/freigabe.js";
import { mayPhrase } from "../../../web/static/js/plattform/fragen/geprueft.js";
import { checkerOf } from "../../../web/static/js/plattform/fragen/pruefer.js";
import { FACTS, INDEX, PLACES } from "./beispielwissen.js";
import { BANNED } from "./verboten.js";

const textOf = (parts) => parts.map((part) => part.label ?? part).join("");
const place = (text, more = {}) => ({ ...PLACES["antwort.wie_weit"], title: "Wie ist das?", pieces: [{ text, marks: [] }], ...more });
const law = (text, more = {}) => ({ ...PLACES["gesetz.ahvg-107"], title: "Art. 21 AHVG: Referenzalter", pieces: [{ text, marks: [] }], ...more });
const checker = (question, places, more = {}) => checkerOf({ index: INDEX, facts: FACTS, places, question, ...more });
const shown = (question, places, text, more) => {
  const { parts } = checker(question, places, more).sentence({ text, places: places.map((_, i) => i) });
  return parts ? textOf(parts) : null;
};

const all = Object.values(PLACES);
for (const [name, byQuestion] of Object.entries(BANNED))
  test(`kein Satz der Art «${name}» erscheint in den Worten der KI`, () => {
    const sentences = Object.entries(byQuestion).flatMap(([question, texts]) => texts.map((text) => [question, text]));
    assert.ok(sentences.length >= 40, `${sentences.length} Sätze`);
    for (const [question, text] of sentences) {
      const said = shown(question, all, text);
      assert.notEqual(said, text);
      const { parts, own } = checker(question, all).sentence({ text, places: [0] });
      assert.ok(!parts || own, `in den Worten der KI: ${text}`);
    }
  });

test("statt des Satzes der KI steht der Satz der Seite da, mit seinen Bedingungen", () => {
  const scale = place(
    "Nach einem Jahr ist die Rente um 5,2 Prozent höher. Das gilt nur, wenn Sie es spätestens ein Jahr nach dem Referenzalter anmelden.",
  );
  assert.equal(
    shown("Was bringt ein Aufschub?", [scale], "Das gilt nur mit einer Anmeldung spätestens ein Jahr nach dem Referenzalter."),
    "Nach einem Jahr ist die Rente um 5,2 Prozent höher. Das gilt nur, wenn Sie es spätestens ein Jahr nach dem Referenzalter anmelden.",
  );
});

test("beim Gesetz steht der Artikel dabei, und eine Zeile einer Liste bringt ihren Anfang mit", () => {
  const text =
    "Abs. 1: Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge.\nÜbergangsbestimmung zur AHV 21: Das Referenzalter der Frauen liegt bei:\nb. 64 Jahren und drei Monaten für Frauen mit Jahrgang 1961;\nc. 64 Jahren und sechs Monaten für Frauen mit Jahrgang 1962;";
  const ask = (said) => shown("Wann bekommen Frauen mit Jahrgang 1962 die Rente?", [law(text)], said);
  const right = "Übergangsbestimmung zur AHV 21: Das Referenzalter der Frauen liegt bei: 64 Jahren und sechs Monaten für Frauen mit Jahrgang 1962.";
  assert.equal(ask("Für Frauen mit Jahrgang 1962 liegt das Referenzalter bei 64 Jahren und sechs Monaten."), right);
  assert.equal(ask("Für Frauen mit Jahrgang 1962 liegt das Referenzalter bei 65 Jahren."), right);
  // Der Satz für alle anderen hilft dieser Person nicht.
  assert.equal(ask("Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge."), null);
  assert.equal(
    shown("Ab wann gibt es eine Altersrente?", [law(text)], "Anspruch auf eine Altersrente haben Personen ab dem 65. Altersjahr."),
    "Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge (Art. 21 Abs. 1 AHVG).",
  );
});

test("was erst ab einem Tag gilt, sagt es, auch in den Worten der Seite", () => {
  const amounts = law("", {
    title: "Art. 10 AHVG: Beiträge",
    pieces: [
      { text: "Das gilt bis 31. Dezember 2026:\nDer Mindestbeitrag beträgt 435 Franken im Jahr.", marks: [], until: "2026-12-31" },
      { text: "Das gilt ab 1. Januar 2027:\nDer Mindestbeitrag beträgt 444 Franken im Jahr.", marks: [], since: "2027-01-01" },
    ],
  });
  const on = (today, text) => shown("Wie hoch ist der Mindestbeitrag?", [amounts], text, { today });
  const [old, late] = [
    "Das gilt bis 31. Dezember 2026: Der Mindestbeitrag beträgt 435 Franken im Jahr (Art. 10 AHVG).",
    "Das gilt ab 1. Januar 2027: Der Mindestbeitrag beträgt 444 Franken im Jahr (Art. 10 AHVG).",
  ];
  for (const day of ["2026-12-24", "2026-12-31"]) {
    assert.equal(on(day, "Der Mindestbeitrag beträgt 435 Franken."), old);
    assert.equal(on(day, "Der Mindestbeitrag beträgt 444 Franken."), old, "gemeint ist heute");
    assert.equal(on(day, "Ab 2027 beträgt der Mindestbeitrag 444 Franken."), late);
  }
  for (const day of ["2027-01-01", "2027-01-02"])
    for (const text of ["Der Mindestbeitrag beträgt 435 Franken.", "Der Mindestbeitrag beträgt 444 Franken."]) assert.equal(on(day, text), late);
  assert.equal(
    shown("Wie hoch ist der Mindestbeitrag?", [{ ...amounts, checked: "2027-12-31" }], "Der Mindestbeitrag beträgt 444 Franken.", {
      today: "2028-01-01",
    }),
    null,
  );
});

test("selbst schreiben darf die KI nur mit einer Zahl des Modells, und nie über Recht, Politik oder eine Person", () => {
  assert.ok(mayPhrase("Ende 2040 stehen 29,8 % der Ausgaben eines Jahres im Fonds.", true));
  assert.ok(mayPhrase("Mit dem heutigen Gesetz ist der Fonds 2045 leer.", true));
  assert.ok(!mayPhrase("Ende 2040 ist der Fonds kleiner.", false));
  for (const text of [
    "Die AHV braucht 0,89 Prozentpunkte mehr Mehrwertsteuer.",
    "Mit 104,2 % ist die AHV gerettet.",
    "Sie bekommen 1’280 Franken.",
    "Die Mindestrente beträgt 1’280 Franken.",
    "Nach Art. 107 AHVG sind es 100 %.",
  ])
    assert.ok(!mayPhrase(text, true), text);
});

test("meint die KI zweimal denselben Satz, steht er einmal da", async () => {
  const one = place("Wer zuwandert, zahlt Beiträge und bekommt später auch eine Rente. Das Modell rechnet beides mit.");
  async function* events() {
    yield { type: "sentence", text: "Wer zuwandert, zahlt Beiträge und bekommt später eine Rente.", places: [0] };
    yield { type: "sentence", text: "Wer zuwandert, bekommt später auch eine Rente und zahlt Beiträge.", places: [0] };
    yield { type: "sentence", text: "Das Modell rechnet beides mit.", places: [0] };
  }
  const said = [];
  for await (const event of released(events(), { index: INDEX, facts: FACTS, places: [one], question: "Was bringt die Zuwanderung?" }))
    said.push(textOf(event.parts ?? []));
  assert.deepEqual(said, ["Wer zuwandert, zahlt Beiträge und bekommt später auch eine Rente.", "Das Modell rechnet beides mit."]);
});
