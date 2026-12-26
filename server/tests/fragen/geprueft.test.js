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
const law = (text, more = {}) => ({
  ...PLACES["gesetz.ahvg-107"],
  alone: true,
  title: "Art. 21 AHVG: Referenzalter",
  pieces: [{ text, marks: [] }],
  ...more,
});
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

const given = async (question, places, ...texts) => {
  async function* events() {
    for (const text of texts) yield { type: "sentence", text, places: places.map((_, i) => i) };
    yield { type: "done" };
  }
  const list = [];
  for await (const event of released(events(), { index: INDEX, facts: FACTS, places, question })) list.push(event);
  return list;
};
const EARLY = "Abs. 1: Personen können ab dem 63. Altersjahr die ganze Rente vorbeziehen.";
const early = law(EARLY, { id: "gesetz.ahvg-40", title: "Art. 40 AHVG: Vorbezug der Altersrente" });
const ready = place("Der Vorbezug ist ab 63 Jahren möglich, für Frauen der Jahrgänge 1961 bis 1969 ab 62.", {
  id: "antwort.frueher",
  title: "Kann ich früher in Rente gehen?",
  read: [{ id: "gesetz.ahvg-40", title: "Art. 40 AHVG", page: "Gesetz", link: "https://www.fedlex.admin.ch/" }],
});

test("aus einem Gesetz erscheint nie ein Wort. Ohne fertige Antwort steht nur da, welcher Artikel es ist", async () => {
  for (const said of [
    EARLY.slice(8),
    "Alle können die Rente ab dem 63. Altersjahr vorbeziehen.",
    "Nach Art. 40 AHVG können Personen ab dem 63. Altersjahr die Rente vorbeziehen.",
  ]) {
    const events = await given("Ab wann kann man die Rente vorbeziehen?", [early], said, said);
    assert.deepEqual(
      events.map(({ type }) => type),
      ["article", "done"],
    );
    assert.deepEqual(events[0], { type: "article", places: [early] });
  }
});

test("stützt sich eine fertige Antwort auf den Artikel, steht sie da, mit der Ausnahme", async () => {
  const [event, ...rest] = await given("Ab wann kann man die Rente vorbeziehen?", [early, ready], EARLY.slice(8));
  assert.equal(textOf(event.parts), `${ready.title} ${ready.pieces[0].text}`);
  assert.deepEqual(event.places, [ready]);
  assert.deepEqual(rest, [{ type: "done" }]);
  // Eine Antwort, die sich nicht auf ihn stützt, hilft nicht.
  const [other] = await given("Ab wann kann man die Rente vorbeziehen?", [early, { ...ready, read: [] }], EARLY.slice(8));
  assert.equal(other.type, "article");
});

test("steht schon ein Text da, kommt kein Artikel dazu, und ein nicht mehr nachgelesenes Gesetz nennt die Seite nicht", async () => {
  const text = "Wer zuwandert, zahlt Beiträge und bekommt später eine Rente.";
  const about = place(text, { title: "Was bringt die Zuwanderung?" });
  const events = await given("Was bringt die Zuwanderung?", [early, about], EARLY.slice(8), text);
  assert.deepEqual(
    events.map(({ type }) => type),
    ["sentence", "done"],
  );
  const { article } = checker("Ab wann?", [{ ...early, checked: "2027-06-30" }], { today: "2027-07-01" }).sentence({
    text: EARLY.slice(8),
    places: [0],
  });
  assert.equal(article, undefined);
});

test("wer nach einem Jahrgang fragt, bekommt nicht die Regel für alle anderen", () => {
  const general = place("Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente.", {
    title: "Ab wann gibt es eine Rente?",
  });
  const own = place("Für Frauen mit Jahrgang 1962 gelten 64 Jahre und sechs Monate.", { title: "Was gilt für 1962?" });
  const said = "Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente.";
  assert.equal(shown("Wann bekommen Frauen mit Jahrgang 1962 die Rente?", [general, own], said), null);
  assert.match(shown("Wann bekommt man die Rente?", [general, own], said), /^Ab wann/);
});

test("nur Texte, die für alle geschrieben sind und allein stehen können, stehen da. Zu den anderen führt der Link", () => {
  const text = "Die Ergänzungsleistungen wachsen mit der Zahl der Altersrenten in der Schweiz.";
  const said = (more, words = text) => shown("Wie wachsen die Ergänzungsleistungen?", [place(words, more)], text);
  for (const kind of ["decision", "source", "parameter", "table", "run", "method", "law"]) assert.equal(said({ kind }), null, kind);
  assert.equal(said({ kind: "page", id: "index.was-ware-wenn" }), null, "neben einem Beispiel auf der Startseite");
  assert.equal(said({ kind: "page", id: "fragen.el" }, `Quelle: bfs_ahv_renten. ${text}`), null, "mit einem Dateinamen");
  assert.equal(said({ kind: "page", id: "fragen.el" }, `Darum gilt: ${text}`), null, "zeigt auf etwas, das fehlt");
  assert.equal(said({ kind: "page", id: "fragen.el" }), `Wie ist das? ${text}`);
  assert.equal(said({ kind: "page", id: "fragen.el" }, `Ja, das stimmt so.\n${text}`), null, "ein späterer Absatz beantwortet den Titel nicht");
});

test("nennt die KI Zahlen des Modells, zu denen es keinen Text gibt, bildet die Seite die Zeile selbst", () => {
  const [card] = [PLACES["zahl.ausgaben"]];
  const { parts } = checker("Wie hoch sind die Ausgaben 2030?", [card]).sentence({ text: "2030 gibt die AHV {expenditure@2030} aus.", places: [0] });
  assert.match(textOf(parts), /^Ausgaben der AHV\. Ausgaben der AHV, laufende Preise: 2030: 66,8 Mrd\. Fr\.$/);
  assert.equal(parts.find(({ origin }) => origin).origin, "q|expenditure|base|2030");
  assert.equal(figureLine(["q|expenditure|base|1900", "q|gibt_es_nicht|base|2030", "m|fund_used_up_first|base"], [card]), null);
  const gap = {
    title: "Lücke der AHV",
    series: [{ title: "Pro Jahr", lines: [{ from: "q|gap_2025_prices|base", first: 2040, labels: ["3,2 Mrd. Fr."] }] }],
  };
  assert.equal(textOf(figureLine(["q|gap_2025_prices|base|2040"], [gap]).parts), "Lücke der AHV. Pro Jahr, zu Preisen von 2025: 2040: 3,2 Mrd. Fr.");
});

test("ein Text mit dem Betrag vom nächsten Jahr, der das Jahr nicht nennt, steht erst dann da", () => {
  const later = place("Wer nicht arbeitet, zahlt für die AHV einen Mindestbeitrag von 444 Franken im Jahr.");
  const on = (today) => shown("Was zahlt, wer nicht arbeitet?", [later], "Wer nicht arbeitet, zahlt für die AHV einen Mindestbeitrag.", { today });
  assert.equal(on("2026-12-31"), null);
  assert.match(on("2027-01-01"), /444 Franken/);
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
    for (const [i, text] of [[0, about[0]], ...about.entries()]) yield { type: "sentence", text, places: [i] };
  }
  const list = [];
  for await (const event of released(events(), { index: INDEX, facts: FACTS, places, question: "Wie geht das?" })) list.push(event);
  assert.deepEqual(
    list.filter(({ type }) => type === "sentence").map(({ parts }) => textOf(parts)),
    about.slice(0, 4).map((text) => `${text} ${text}`),
  );
  assert.equal(list.filter(({ type }) => type === "repeated").length, 2);
});
