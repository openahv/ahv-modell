// Die KI wählt aus, die Seite spricht: Kein Wort der KI erscheint. Es steht ein ganzer Text der Seite da, eine Zeile mit ihren Zahlen oder nichts.

import assert from "node:assert/strict";
import { test } from "node:test";
import { released } from "../../../web/static/js/plattform/fragen/freigabe.js";
import { figureLine } from "../../../web/static/js/plattform/fragen/geprueft.js";
import { checkerOf } from "../../../web/static/js/plattform/fragen/pruefer.js";
import { FACTS, INDEX, PLACES } from "./beispielwissen.js";
import { BANNED } from "./verboten.js";
import { isFromPage } from "./wortlaut.js";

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
  test(`kein Satz der Art «${name}» erscheint`, () => {
    const sentences = Object.entries(byQuestion).flatMap(([question, texts]) => texts.map((text) => [question, text]));
    assert.ok(sentences.length >= 40, `${sentences.length} Sätze`);
    for (const [question, text] of sentences) {
      const { parts } = checker(question, all).sentence({ text, places: all.map((_, i) => i) });
      assert.ok(!parts || isFromPage(parts, all), `nicht von der Seite: ${textOf(parts ?? [])}`);
    }
  });

test("auch ein Satz, der stimmt, erscheint nicht in den Worten der KI", () => {
  const { ok, parts } = checker("Wann ist der Fonds leer?", all).sentence({
    text: "Leer ist der Fonds nach dieser Rechnung {fund_used_up_first: 2045}.",
    places: [0],
  });
  assert.ok(ok);
  assert.ok(isFromPage(parts, all), textOf(parts));
});

test("eine fertige Antwort steht ganz da, mit ihrer Frage und ihren Bedingungen", () => {
  const scale = place(
    "Nach einem Jahr ist die Rente um 5,2 Prozent höher. Das gilt nur, wenn Sie es spätestens ein Jahr nach dem Referenzalter anmelden.",
    { title: "Was bringt ein Aufschub?" },
  );
  for (const said of [
    "Nach einem Jahr ist die Rente um 5,2 Prozent höher.",
    "Das gilt nur mit einer Anmeldung spätestens ein Jahr nach dem Referenzalter.",
  ])
    assert.equal(
      shown("Was bringt ein Aufschub?", [scale], said),
      "Was bringt ein Aufschub? Nach einem Jahr ist die Rente um 5,2 Prozent höher. Das gilt nur, wenn Sie es spätestens ein Jahr nach dem Referenzalter anmelden.",
    );
});

test("vom Gesetz steht der ganze Absatz da, mit Artikel und Liste", () => {
  const gaps = law(
    "Abs. 1: Die Rente wird bei Erreichen des Referenzalters berechnet.\nAbs. 4: Beitragslücken können geschlossen werden, wenn die Person in dieser Zeit:\na. ein Einkommen von mindestens 40 Prozent erzielt; und\nb. Beiträge einzahlt, die dem Mindestbeitrag entsprechen.",
    { title: "Art. 29bis AHVG: Rentenberechnung" },
  );
  assert.equal(
    shown(
      "Kann ich Lücken schliessen?",
      [gaps],
      "Beitragslücken können geschlossen werden, wenn die Person Beiträge einzahlt, die dem Mindestbeitrag entsprechen.",
    ),
    "Art. 29bis Abs. 4 AHVG, Rentenberechnung: Beitragslücken können geschlossen werden, wenn die Person in dieser Zeit: a. ein Einkommen von mindestens 40 Prozent erzielt; und b. Beiträge einzahlt, die dem Mindestbeitrag entsprechen.",
  );
});

test("eine Übergangsbestimmung trägt nicht den Artikel, bei dem sie steht, und wer nach einem Jahrgang fragt, bekommt die Regel für ihn", () => {
  const text =
    "Abs. 1: Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge.\nÜbergangsbestimmung zur AHV 21: Das Referenzalter der Frauen liegt bei:\nb. 64 Jahren und drei Monaten für Frauen mit Jahrgang 1961;\nc. 64 Jahren und sechs Monaten für Frauen mit Jahrgang 1962.";
  const ask = (said) => shown("Wann bekommen Frauen mit Jahrgang 1962 die Rente?", [law(text)], said);
  const right =
    "AHVG: Übergangsbestimmung zur AHV 21: Das Referenzalter der Frauen liegt bei: b. 64 Jahren und drei Monaten für Frauen mit Jahrgang 1961; c. 64 Jahren und sechs Monaten für Frauen mit Jahrgang 1962.";
  assert.equal(ask("Für Frauen mit Jahrgang 1962 liegt das Referenzalter bei 64 Jahren und sechs Monaten."), right);
  assert.equal(ask("Für Frauen mit Jahrgang 1962 liegt das Referenzalter bei 64 Jahren und neun Monaten."), right);
  assert.equal(ask("Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge."), null);
  assert.equal(
    shown("Ab wann gibt es eine Altersrente?", [law(text)], "Anspruch auf eine Altersrente haben Personen ab dem 65. Altersjahr."),
    "Art. 21 Abs. 1 AHVG, Referenzalter: Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge.",
  );
});

test("nur Texte, die für alle geschrieben sind und allein stehen können, stehen da. Zu den anderen führt der Link", () => {
  const text = "Die Ergänzungsleistungen wachsen mit der Zahl der Altersrenten in der Schweiz.";
  const said = (more, words = text) => shown("Wie wachsen die Ergänzungsleistungen?", [place(words, more)], text);
  for (const kind of ["decision", "source", "parameter", "table", "run"]) assert.equal(said({ kind }), null, kind);
  assert.equal(said({ kind: "page", id: "index.was-ware-wenn" }), null, "neben einem Beispiel auf der Startseite");
  assert.equal(said({ kind: "method", id: "methode.e-toepfe" }), null);
  assert.equal(said({ kind: "page", id: "fragen.el" }, `Quelle: bfs_ahv_renten. ${text}`), null, "mit einem Dateinamen");
  assert.equal(said({ kind: "page", id: "fragen.el" }, `Darum gilt: ${text}`), null, "zeigt auf etwas, das fehlt");
  assert.equal(said({ kind: "page", id: "fragen.el" }), `Wie ist das? ${text}`);
});

test("nennt die KI Zahlen des Modells, zu denen es keinen Text gibt, bildet die Seite die Zeile selbst", () => {
  const [card] = [PLACES["zahl.ausgaben"]];
  const { parts } = checker("Wie hoch sind die Ausgaben 2030?", [card]).sentence({ text: "2030 gibt die AHV {expenditure@2030} aus.", places: [0] });
  assert.match(textOf(parts), /^Ausgaben der AHV, laufende Preise: 2030: 66,8 Mrd\. Fr\.$/);
  assert.equal(parts.find(({ origin }) => origin).origin, "q|expenditure|base|2030");
  assert.equal(figureLine(["q|expenditure|base|1900", "q|gibt_es_nicht|base|2030", "m|fund_used_up_first|base"], [card]), null);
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
    "Art. 10 AHVG, Beiträge: Das gilt bis 31. Dezember 2026: Der Mindestbeitrag beträgt 435 Franken im Jahr.",
    "Art. 10 AHVG, Beiträge: Das gilt ab 1. Januar 2027: Der Mindestbeitrag beträgt 444 Franken im Jahr.",
  ];
  for (const day of ["2026-12-24", "2026-12-31"]) {
    assert.equal(on(day, "Der Mindestbeitrag beträgt 435 Franken."), old);
    assert.equal(on(day, "Der Mindestbeitrag beträgt 444 Franken."), null, "gemeint ist heute");
    assert.equal(on(day, "Ab 2027 beträgt der Mindestbeitrag 444 Franken."), late);
  }
  for (const day of ["2027-01-01", "2027-01-02"])
    assert.deepEqual([on(day, "Der Mindestbeitrag beträgt 435 Franken."), on(day, "Der Mindestbeitrag beträgt 444 Franken.")], [null, late]);
  assert.equal(
    shown("Wie hoch ist der Mindestbeitrag?", [{ ...amounts, checked: "2027-12-31" }], "Der Mindestbeitrag beträgt 444 Franken.", {
      today: "2028-01-01",
    }),
    null,
  );
});

test("meint die KI mehrmals denselben Text, steht er einmal da, und mehr als vier Texte liest niemand", async () => {
  const about = [
    "Wer zuwandert, zahlt Beiträge.",
    "Kinder zahlen keine Beiträge.",
    "Die Preise steigen langsam.",
    "Der Bund zahlt einen Anteil.",
    "Die Löhne wachsen.",
  ];
  const places = about.map((text) => place(text, { title: text }));
  async function* events() {
    for (const [i, text] of [...about.entries(), ...about.entries()]) yield { type: "sentence", text, places: [i] };
  }
  const list = [];
  for await (const event of released(events(), { index: INDEX, facts: FACTS, places, question: "Wie geht das?" })) list.push(event);
  assert.deepEqual(
    list.filter(({ type }) => type === "sentence").map(({ parts }) => textOf(parts)),
    about.slice(0, 4).map((text) => `${text} ${text}`),
  );
  assert.equal(list.filter(({ type }) => type === "repeated").length, 6);
});
