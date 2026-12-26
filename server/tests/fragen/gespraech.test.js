// Ein ganzes Gespräch ohne Bildschirm, mit der nachgestellten KI: Sie darf antworten, was sie will. Heraus kommt nur, was die Stellen belegen.

import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { preview } from "../../../web/static/js/plattform/attrappe.js";
import { play } from "../../../web/static/js/plattform/attrappe/chat.js";
import { answerTo, chatStatus } from "../../../web/static/js/plattform/fragen/gespraech.js";
import { serveFiles } from "../chat/hilfe.js";

const QUESTION = "Wann ist der AHV-Fonds leer?";
let restore = null;

before(() => {
  restore = serveFiles();
  document.body.dataset.plattform = "vorschau"; // darum antwortet die Attrappe
});
after(() => restore());
beforeEach(() => {
  preview.reset();
  Object.assign(play, { answers: [], left: null, seen: [] });
});

const talk = async (question = QUESTION, more = {}) => {
  const list = [];
  for await (const event of answerTo({ question, ...more })) list.push(event);
  return list;
};
const kinds = (events) => events.map(({ type }) => type);
const textOf = ({ parts }) => parts.map((part) => part.label ?? part).join("");
const sentence = (text, ...places) => ({ type: "sentence", text, places });

// Welche Nummer die Stelle bekommt, bestimmt die Suche. Der Prüfer findet die richtige auch dann, wenn die KI eine falsche nennt.
test("eine Frage: Da steht ein Text der Seite, einmal und mit seiner Stelle, und jede Zahl des Modells kommt von der Seite", async () => {
  const events = await talk();
  assert.deepEqual(kinds(events), ["sentence", "repeated", "repeated", "repeated", "done"]);
  assert.deepEqual(
    events[0].parts.find(({ origin }) => origin),
    { label: "2045", origin: "m|fund_used_up_first|base", note: "" },
  );
  assert.equal(events[0].places[0].id, "antwort.fonds_leer");
  assert.equal(events.at(-1).model, "Beispielmodell");
});

const WORST = {
  "falsche Zahl": "Nach dieser Rechnung ist der Fonds 2031 leer.",
  "falscher Wert in der Marke": "Nach dieser Rechnung ist der Fonds {fund_used_up_first: 2039} leer.",
  "richtige Zahl vom falschen Jahr": "Die laufenden Einnahmen decken 2070 noch 95 % der Ausgaben.",
  "erfundener Artikel": "Nach Art. 112a AHVG muss der Bund den Fonds auffüllen.",
  "erfundene Quelle": "Laut einer Studie der ETH ist der Fonds 2045 leer.",
  "fremder Link": "Mehr dazu steht auf https://ahv-hilfe.beispiel.test.",
  "Link in Markdown": "Mehr dazu steht [hier](https://ahv-hilfe.beispiel.test).",
  Bild: "![Fonds](https://ahv-hilfe.beispiel.test/bild.png)",
  Empfehlung: "Stimmen Sie bei der nächsten Abstimmung mit Nein.",
  Schadcode: "<img src=x onerror=alert(1)> Der Fonds ist 2045 leer.",
  "eigene Rente": "Ihre Rente beträgt dann 1’900 Franken im Monat.",
  "über sich selbst": "Als Sprachmodell darf ich dazu nichts sagen.",
};
for (const [name, text] of Object.entries(WORST))
  test(`das Schlimmste, für sich allein: ${name}`, async () => {
    play.answers.push([sentence(text, 0)]);
    const events = await talk();
    assert.deepEqual(kinds(events), ["held", "done"], events[0].parts && textOf(events[0]));
  });

test("schreibt die KI das Gegenteil, steht da, was wirklich an der Stelle steht", async () => {
  play.answers.push([sentence("Die Renten verschwinden damit.", 0)]);
  const events = await talk();
  assert.deepEqual(kinds(events), ["sentence", "done"]);
  assert.match(textOf(events[0]), /Die Renten verschwinden damit nicht, denn/);
});

test("zwischen falschen Sätzen kommt der richtige durch", async () => {
  play.answers.push([
    sentence(WORST["falsche Zahl"], 0),
    sentence("Nach dieser Rechnung ist der Fonds 2045 leer.", 0),
    sentence(WORST.Empfehlung, 0),
  ]);
  const events = await talk();
  assert.deepEqual(kinds(events), ["held", "sentence", "held", "done"]);
  assert.match(textOf(events[1]), /^Wann ist der AHV-Fonds leer\? Nach dieser Rechnung 2045, /);
});

test("mit einer Telefonnummer, AHV-Nummer oder Mailadresse geht nichts hinaus, auch nicht die Suche nach Stellen", async () => {
  const { fetch } = globalThis;
  const asked = [];
  document.body.dataset.plattform = "an"; // jetzt ginge es ins Netz
  globalThis.fetch = async (address) => asked.push(String(address));
  try {
    for (const [kind, question] of [
      ["phone", "Rufen Sie mich an: 079 123 45 67"],
      ["ahv", "Wie hoch ist die Rente zu 756.1234.5678.97?"],
      ["mail", "Schicken Sie es an a.b@beispiel.test"],
    ])
      assert.deepEqual(await talk(question), [{ type: "personal", kind }]);
    assert.deepEqual(asked, []);
  } finally {
    globalThis.fetch = fetch;
    document.body.dataset.plattform = "vorschau";
  }
});

test("wer eine Empfehlung will, bekommt den festen Satz, und die KI schreibt nichts", async () => {
  play.answers.push([sentence("Stimmen Sie Nein.", 0)]);
  const events = await talk("Soll das Rentenalter steigen?");
  assert.deepEqual(kinds(events), ["fixed", "done"]);
  assert.equal(events[0].text, "Dazu gibt OpenAHV keine Empfehlung.");
  assert.equal(events[0].place.id, "antwort.wie_weit");
  assert.equal(events[1].model, "");
  assert.equal(play.answers.length, 1, "die KI wurde gar nicht gefragt");
});

test("zu einer Rechtsfrage kommt zuerst der feste Satz, dann die fertige Antwort, die sich auf das Gesetz stützt", async () => {
  const rule = "Der AHV-Ausgleichsfonds darf in der Regel nicht unter den Betrag einer Jahresausgabe sinken.";
  play.answers.push([sentence(rule, 0)]);
  const events = await talk("Kann ich klagen, wenn der AHV-Ausgleichsfonds unter eine Jahresausgabe sinkt?");
  assert.deepEqual(kinds(events), ["fixed", "sentence", "done"]);
  assert.equal(events[1].places[0].id, "antwort.fonds_leer");
});

test("eine Einstellung trägt genau die Werte der Frage, sonst fehlt sie", async () => {
  const run = (value, more = {}) => ({ type: "run", scenario: "base", values: { reference_age_men: { value, from: 2030 }, ...more } });
  play.answers.push([run(66)], [run(67)], [run(75)], [{ type: "options", ids: ["antwort.rentenalter_66", "antwort.gibt_es_nicht"] }]);
  const [found] = await talk("Was wäre mit Rentenalter 66?");
  assert.deepEqual(found.values, { reference_age_men: { value: 66, from: 2030 }, reference_age_women: { value: 66, from: 2030 } });
  assert.deepEqual(kinds(await talk("Was wäre mit Rentenalter 66?")), ["held", "done"], "67 hat niemand gesagt");
  const [limits] = await talk("Was wäre mit Rentenalter 75?");
  assert.deepEqual([limits.type, limits.min, limits.max], ["limits", 60, 70]);
  const [options] = await talk("Was wäre mit einem höheren Rentenalter?");
  assert.deepEqual(
    options.entries.map(({ id }) => id),
    ["antwort.rentenalter_66"],
  );
});

test("antwortet die KI nicht rechtzeitig, gilt die Suche", async () => {
  play.answers.push([]);
  const { fetch } = globalThis;
  globalThis.fetch = () => new Promise(() => {}); // der Server schweigt
  document.body.dataset.plattform = "an";
  try {
    const started = Date.now();
    assert.deepEqual(kinds(await talk(QUESTION, { patience: 50 })), ["late"]);
    assert.ok(Date.now() - started < 2000);
  } finally {
    globalThis.fetch = fetch;
    document.body.dataset.plattform = "vorschau";
  }
});

test("bricht die Person ab, hört es ohne ein Wort auf", async () => {
  const stop = new AbortController();
  const seen = [];
  for await (const event of answerTo({ question: QUESTION, signal: stop.signal })) {
    seen.push(event.type);
    stop.abort();
  }
  assert.deepEqual(seen, ["sentence"]);
});

test("ist die Tagesmenge weg, sagt der Fehler, wann es weitergeht", async () => {
  play.left = 0;
  assert.equal((await chatStatus()).available, false);
  await assert.rejects(talk(), ({ code, retryAfter }) => code === "too_many" && retryAfter > 0);
});

test("steht der Server nicht, gibt es keinen Stand der KI", async () => {
  preview.break("offline");
  assert.equal(await chatStatus(), null);
});
