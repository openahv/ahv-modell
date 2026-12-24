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

test("vom Gesetz steht der ganze Artikel da, mit Listen und der Ausnahme im nächsten Absatz", () => {
  const orphans = law(
    "Abs. 1: Anspruch auf eine Waisenrente haben Kinder, deren Vater oder Mutter gestorben ist.\nAbs. 4: Der Anspruch erlischt:\na. mit dem 18. Geburtstag;\nb. mit dem Tod.\nAbs. 5: Für Kinder in Ausbildung dauert er bis zum 25. Geburtstag.",
    { title: "Art. 25 AHVG: Waisenrente" },
  );
  assert.equal(
    shown("Wie lange gibt es eine Waisenrente?", [orphans], "Der Anspruch auf eine Waisenrente erlischt mit dem 18. Geburtstag."),
    "Art. 25 AHVG, Waisenrente: Abs. 1: Anspruch auf eine Waisenrente haben Kinder, deren Vater oder Mutter gestorben ist. Abs. 4: Der Anspruch erlischt: a. mit dem 18. Geburtstag; b. mit dem Tod. Abs. 5: Für Kinder in Ausbildung dauert er bis zum 25. Geburtstag.",
  );
  const [one] = ["Abs. 3: Der Fonds darf nicht unter eine Jahresausgabe sinken."];
  assert.equal(
    shown("Wie tief darf der Fonds sinken?", [law(one, { title: "Art. 107 AHVG: Fonds" })], "Der Fonds darf unter eine Jahresausgabe sinken."),
    "Art. 107 Abs. 3 AHVG, Fonds: Der Fonds darf nicht unter eine Jahresausgabe sinken.",
  );
});

test("ein Auszug, dem etwas fehlt, steht nicht da: der Anfang, das Ende, eine Zeile oder die Ausnahme in einem anderen Artikel", () => {
  const said = "Ergänzungsleistungen bekommt, wer eine Altersrente bezieht.";
  const ask = (text, more) => shown("Wer bekommt Ergänzungsleistungen?", [law(text, more)], said);
  const whole = "Abs. 1: Ergänzungsleistungen bekommt, wer:\na. eine Altersrente bezieht; oder\nb. eine Witwenrente bezieht.";
  assert.ok(ask(whole));
  assert.equal(ask(whole, { alone: undefined }), null, "niemand hat ihn dafür freigegeben");
  assert.equal(ask("Abs. 1: Ergänzungsleistungen bekommt, wer:\na. eine Altersrente bezieht;"), null, "das Ende fehlt");
  assert.equal(ask("b. Ergänzungsleistungen bekommt, wer eine Altersrente bezieht."), null, "der Anfang fehlt");
  assert.equal(ask("Abs. 1: Ergänzungsleistungen bekommt, wer:\na. eine Altersrente bezieht;\nd. eine Witwenrente bezieht."), null, "b und c fehlen");
  assert.equal(
    ask("Abs. 1: Ergänzungsleistungen bekommt, wer eine Altersrente bezieht.\nAbs. 2: Keine bekommt:\nh. wer reich ist;"),
    null,
    "Absatz 2",
  );
});

test("wer nach einem Jahrgang fragt, bekommt die Regel für ihn", () => {
  const text =
    "Abs. 1: Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge.\nÜbergangsbestimmung zur AHV 21: Das Referenzalter der Frauen liegt bei:\na. 64 Jahren und drei Monaten für Frauen mit Jahrgang 1961;\nb. 64 Jahren und sechs Monaten für Frauen mit Jahrgang 1962.";
  const ask = (said, places = [law(text)]) => shown("Wann bekommen Frauen mit Jahrgang 1962 die Rente?", places, said);
  const right =
    "Art. 21 AHVG, Referenzalter: Abs. 1: Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge. Übergangsbestimmung zur AHV 21: Das Referenzalter der Frauen liegt bei: a. 64 Jahren und drei Monaten für Frauen mit Jahrgang 1961; b. 64 Jahren und sechs Monaten für Frauen mit Jahrgang 1962.";
  assert.equal(ask("Für Frauen mit Jahrgang 1962 liegt das Referenzalter bei 64 Jahren und sechs Monaten."), right);
  assert.equal(ask("Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge."), right);
  // Eine Stelle, die von diesem Jahrgang nichts sagt, hilft dieser Person nicht.
  const others = [law(text.split("\n")[0]), place("Für Frauen mit Jahrgang 1962 gelten 64 Jahre und sechs Monate.", { title: "Was gilt für 1962?" })];
  assert.equal(ask("Personen, die das 65. Altersjahr vollendet haben, haben Anspruch auf eine Altersrente ohne Abzüge.", others), null);
});

test("nur Texte, die für alle geschrieben sind und allein stehen können, stehen da. Zu den anderen führt der Link", () => {
  const text = "Die Ergänzungsleistungen wachsen mit der Zahl der Altersrenten in der Schweiz.";
  const said = (more, words = text) => shown("Wie wachsen die Ergänzungsleistungen?", [place(words, more)], text);
  for (const kind of ["decision", "source", "parameter", "table", "run", "method"]) assert.equal(said({ kind }), null, kind);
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
