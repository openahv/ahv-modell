// Lagen, in denen eine falsche Antwort weh tut (web/wissen/lagen.yaml): Tod, Scheidung, Krankheit, Rückkehr aus dem Ausland. Die Regeln und die Antworten sind die
// echten. Wie gut die Regeln fremde Fragen treffen, sagt dieser Test nicht, das zeigen nur neue Fragen von jemandem, der sie nicht kennt.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";
import { INDEX, termsOf } from "./beispielwissen.js";

const { hitsFor } = await import("../../../web/static/js/plattform/fragen/suchlogik.js");
const read = (name) => parse(readFileSync(new URL(`../../../web/wissen/${name}.yaml`, import.meta.url), "utf8"));
const { words, rules } = read("lagen");
const { answers } = read("antworten");

const places = [
  ...Object.entries(answers).map(([key, { question, also = [], text }]) => ({ id: `antwort.${key}`, kind: "answer", title: question, also, text })),
  { id: "c-2.3", kind: "decision", title: "C-2.3 Witwerrenten nach dem Urteil des EGMR", text: "" },
  { id: "grenzen", kind: "page", title: "Behandelt das Modell Frauen und Männer gleich?", text: "" },
].map((place) => ({ ...place, link: `${place.id}.html`, page: "" }));
const index = {
  ...INDEX,
  places,
  terms: termsOf(
    places.map(({ title, also = [], text }) => ({ title, pieces: [{ text: `${also.join(" ")} ${text}` }] })),
    INDEX.rules,
  ),
  situations: {
    words: Object.fromEntries(Object.entries(words).map(([name, group]) => [name, group.map(String)])),
    rules: rules.map(({ lage, unsure, all, none = [], answers: keys }) => ({
      lage,
      unsure,
      all,
      none,
      answers: keys.map((key) => `antwort.${key}`),
    })),
  },
};
const search = (one, text, options) => hitsFor(one, text, "", { kinds: ["answer"], ...options }).map(({ id }) => id.replace("antwort.", ""));
const found = (text, options = {}) => search(index, text, options);

const ASKED = {
  todesfall: [
    "Mein Mann ist gestorben. Was nun?",
    "mann tot was bekomme ich",
    "Meine Frau ist letzte Woche verstorben, wo muss ich mich melden?",
    "Welche Rente gibt es beim Tod des Ehemanns?",
    "Ich habe meinen Mann verloren und weiss nicht weiter",
    "Min Maa isch gstorbe",
    "mein man ist gestroben",
    "Mein Partner liegt im Sterben. Was gilt danach?",
    "Bekommen die Kinder Geld, wenn der Vater stirbt?",
    "Mutter gestorben, Kinder 8 und 11",
    "Mein Mami ist gestorben",
    "papa tot ich bin 17",
    "Unser Papi ist tödlich verunglückt",
    "Waisenrente",
    "Wer zahlt eine Halbwaisenrente?",
    "Hinterlassenenrente anmelden",
    "Wo melde ich einen Todesfall?",
    "Ich bin geschieden und mein Exmann ist gestorben",
    "Mein Mann war pensioniert und ist gestorben. Was bekomme ich?",
    "Tödlicher Herzinfarkt meines Gatten",
    "Mein Mann ist nach langer Krankheit verschieden, er ist gestorben",
    "Nach einem Arbeitsunfall kam mein Bruder ums Leben",
    "mein partner ist vertsorben",
    "Ableben der Lebensgefährtin, zuständige Stelle",
    "Mein Papi ist im Himmel",
    "Wer zahlt die Kosten der Beerdigung meines Mannes?",
    "Was bekommt meine Frau, wenn ich sterbe?",
  ],
  verwitwet: [
    "Ich bin pensioniert und mein Mann ist gestorben. Bekomme ich mehr?",
    "habe schon AHV, frau tot, mehr rente?",
    "Ändert sich meine Rente nach dem Tod meiner Frau?",
    "Verwitwetenzuschlag",
    "Rentnerin, seit kurzem Witwe. Ändert sich etwas?",
  ],
  witwen: [
    "Sind Witwenrenten im Modell enthalten?",
    "Habt ihr Waisenrenten berücksichtigt?",
    "Rechnet ihr die Witwer mit?",
    "Zeigt der Rechner auch, wenn ein Vater stirbt?",
  ],
  witwenrente_wer: ["Wer bekommt eine Witwenrente?", "witwenrente wie lange", "Verliere ich die Witwenrente, wenn ich wieder heirate?"],
  scheidung: [
    "Wir lassen uns scheiden, was passiert mit der AHV?",
    "ich geschieden weniger rente",
    "Mein Mann und ich leben getrennt",
    "Splitting",
    "Ehe auflösen und AHV",
  ],
  invaliditaet: [
    "Ich bin krank und kann nicht mehr arbeiten",
    "unfall gehabt wo melden",
    "Mein Bruder ist seit einem Hirnschlag gelähmt. Wer hilft?",
    "IV-Rente anmelden",
    "Rücken kaputt, nicht mehr arbeiten",
    "Nach dem Töffunfall im Rollstuhl",
    "Kind mit Geburtsgebrechen wird volljährig",
  ],
  rueckkehr: [
    "Ich komme aus dem Ausland zurück, was ist mit meiner AHV?",
    "Rückkehr in die Schweiz",
    "10 Jahre Kanada, jetzt wieder in der Schweiz",
    "zurück aus Spanien AHV",
    "Repatriierung nach zwanzig Jahren in Chile",
  ],
  ausland_geld_zurueck: ["Was passiert mit der AHV, wenn ich ins Ausland ziehe?", "Kann ich mein Geld zurück haben, wenn ich die Schweiz verlasse?"],
};

for (const [key, questions] of Object.entries(ASKED))
  test(`eine schwere Lage führt zur richtigen Antwort: ${key}`, () => {
    for (const text of questions) assert.equal(found(text)[0], key, text);
  });

test("neben der festen Antwort steht keine andere, auch wenn mehr Platz wäre", () => {
  assert.deepEqual(found("Mein Mami ist gestorben", { count: 20 }), ["todesfall", "witwenrente_wer", "verwitwet"]);
  assert.deepEqual(found("Mein Mami ist gestorben", { count: 1 }), ["todesfall"]);
  assert.deepEqual(found("Mein Mami ist gestorben", { kinds: null, count: 1 }), ["todesfall"], "auch in der Suche der ganzen Seite");
});

test("bei zwei möglichen Lagen steht von jeder die beste Antwort da, der Tod zuerst", () => {
  assert.deepEqual(found("Tödlicher Herzinfarkt meines Gatten").slice(0, 2), ["todesfall", "invaliditaet"]);
  assert.deepEqual(found("Ich bin geschieden und mein Exmann ist gestorben").slice(0, 2), ["todesfall", "scheidung"]);
  assert.deepEqual(found("Wir trennen uns und ich bin schwer krank").slice(0, 2), ["scheidung", "invaliditaet"]);
});

test("ein unbekanntes Wort in einer persönlichen Bitte um Hilfe führt zur Ausgleichskasse", () => {
  // «davongeflogen» steht in keiner Regel und soll dort auch nie stehen: Es vertritt jedes Wort, an das niemand gedacht hat.
  for (const text of ["Mein Mann ist davongeflogen und ich weiss nicht weiter", "Unser Vater ist davongeflogen, was steht uns jetzt zu?"])
    assert.deepEqual(found(text).slice(0, 2), ["persoenliche_fragen", "todesfall"], text);
  const clear = "Kann mein Mann die Rente aufschieben und ich vorbeziehen?";
  assert.deepEqual(found(clear), search({ ...index, situations: undefined }, clear), "eine klare Antwort geht vor");
});

test("ähnliche Wörter in anderen Fragen lösen keine Regel aus", () => {
  for (const text of [
    "Wie viele Menschen sterben pro Jahr?",
    "Sterben Männer früher als Frauen?",
    "Wird es besser, wenn die grossen Jahrgänge gestorben sind?",
    "Wie viel schuldet die IV der AHV?",
    "Sind AHV und IV getrennt?",
    "Zahlt die Krankenkasse mit?",
    "Ich pflege meinen kranken Vater, gibt es eine Gutschrift?",
    "Was kosten die Witwenrenten?",
    "Werden Männer und Frauen gleich behandelt?",
    "Bekommen auch Witwen die 13. Rente?",
    "Sind die Renten von Mann und Frau verschieden?",
    "Wann wird in der Schweiz wieder über die AHV abgestimmt?",
    "Meine Mutter ist im Heim in der Schweiz",
    "War das Rentenalter in Deutschland vor 10 Jahren tiefer?",
    "Die Schere geht auseinander, was heisst das für meine Rente?",
    "Gibt es in der Schweiz bald mehr Beerdigungen als Taufen?",
    "Stirbt die AHV, bevor meine Kinder alt sind?",
  ])
    assert.deepEqual(found(text), search({ ...index, situations: undefined }, text), text);
});

test("wer einen Titel genau so tippt, findet ihn trotz einer Regel", () => {
  assert.equal(found("C-2.3 Witwerrenten nach dem Urteil des EGMR", { kinds: null })[0], "c-2.3");
  assert.equal(found("Was kosten die Witwenrenten?")[0], "witwen_kosten");
  assert.equal(found("Was passiert mit meinen Beiträgen, wenn ich vor 65 sterbe?")[0], "vorher_sterben");
});

test("die Antworten für schwere Lagen nennen keine Beträge, kein Alter und keine Frist", () => {
  for (const key of ["todesfall", "invaliditaet", "rueckkehr"]) assert.doesNotMatch(answers[key].text, /[0-9]|%|Prozent|Franken/, key);
});
