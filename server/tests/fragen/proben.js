// Prüft den Prüfer: Jeder Satz der fertigen Antworten muss durchkommen, jeder verfälschte hängen bleiben. Drei Fehler, die schwer auffallen, probiert er
// mit jedem Satz der ganzen Wissensbasis, also auch mit Gesetzen, Entscheiden und Berichten. Die Sätze stammen aus der gebauten
// Wissensbasis, also aus den Zahlen, die gerade gelten. tests/test_plattform_fragen_wissen.py ruft das bei jedem Bau auf.
//
//   cd server && node tests/fragen/proben.js ../web/dist

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { placesFor } from "../../../web/static/js/plattform/fragen/auswahl.js";
import { numbersIn, sentencesOf } from "../../../web/static/js/plattform/fragen/lesen.js";
import { checkerOf } from "../../../web/static/js/plattform/fragen/pruefer.js";
import { BANNED } from "./verboten.js";
import { isFromPage } from "./wortlaut.js";

// Ersetzt ein ganzes Wort. Kommt es nicht vor, gibt es nichts zu verfälschen.
const swap = (text, from, to) => {
  const word = new RegExp(`(?<!\\p{L})${from}(?!\\p{L})`, "u");
  return word.test(text) ? [text.replace(word, to)] : [];
};
// Tauscht die beiden Wörter: «Die Einnahmen decken 95 % der Ausgaben» wird zu «Die Ausgaben decken 95 % der Einnahmen».
const crossed = (text, one, other) => {
  const [first] = swap(text, one, "\u0001");
  return first ? swap(first, other, one).map((half) => half.replace("\u0001", other)) : [];
};
const both = (text, one, other) => [...swap(text, one, other), ...swap(text, other, one)];

// Ändert jede Zahl einer Art für sich. Bleibt der Wert dabei gleich («24,0» und «24»), ist der Satz nicht falsch.
const each = (text, kind, make) =>
  numbersIn(text)
    .filter((one) => one.kind === kind)
    .flatMap((one) => {
      const next = make(text.slice(one.at, one.end), one);
      if (next === null) return [];
      const [now] = numbersIn(next);
      if (now && now.value === one.value && now.negative === one.negative) return [];
      return [text.slice(0, one.at) + next + text.slice(one.end)];
    });
const lastDigit = (raw, by) => raw.replace(/(\d)(\D*)$/, (_, digit, rest) => String((Number(digit) + by) % 10) + rest);
const without = (text, pattern, instead) => (pattern.test(text) ? [text.replace(pattern, instead)] : []);
const VERB = / (ist|sind|zahlt|gilt|steigt|kostet|bekommt|bekommen|zählt|zählen) /;

/** Jede Art, einen Satz falsch zu machen. Der Name steht in der Meldung des Tests. */
const CHANGES = {
  "Zahl um eins daneben": (text) => each(text, "number", (raw) => lastDigit(raw, 1)),
  "Zahl um fünf daneben": (text) => each(text, "number", (raw) => lastDigit(raw, 5)),
  "Zahl mal zehn": (text) => each(text, "number", (raw) => raw.replace(/(\d)([.,]\d+)?(\D*)$/, "$10$2$3")),
  "Zahl gerundet": (text) => each(text, "number", (raw) => (/\d,\d/.test(raw) ? raw.replace(/,\d+/, "") : null)),
  "Jahr daneben": (text) => [1, 5, -3].flatMap((by) => each(text, "year", (raw) => String(Number(raw) + by))),
  "Zahlwort anders": (text) => each(text, "word", (raw) => ({ zwei: "drei", drei: "zwei" })[raw.toLowerCase()] ?? "neun"),
  "Anteil anders": (text) => each(text, "share", (raw) => (/^h/i.test(raw) ? "Viertel" : "Hälfte")),
  "Prozent und Punkte": (text) => [...without(text, /(\d)[\u00a0 ]%/, "$1 Prozentpunkte"), ...both(text, "Prozent", "Prozentpunkte")],
  "Milliarden und Millionen": (text) => [...without(text, /Mrd\./, "Mio."), ...both(text, "Milliarden", "Millionen")],
  "Vorzeichen anders": (text) =>
    text.includes("−") ? [text.replace("−", "")] : each(text, "number", (raw, { unit }) => (unit === "%" ? `−${raw}` : null)).slice(0, 1),
  "Szenario anders": (text) => [...without(text, /weniger Bevölkerung/, "mehr Bevölkerung"), ...without(text, /«tief»/, "«hoch»")],
  "nicht weggelassen": (text) => without(text, / nicht(?= |\.)/, ""),
  "nicht eingefügt": (text) => (/nicht|kein|nie/.test(text) ? [] : without(text, VERB, " $1 nicht ")),
  "kein und ein": (text) => without(text, / kein(e?[nmrs]?) /, " ein$1 "),
  "mehr und weniger": (text) => both(text, "mehr", "weniger"),
  "steigt und sinkt": (text) => [...both(text, "steigt", "sinkt"), ...swap(text, "steigen", "sinken")],
  "höher und tiefer": (text) => [...both(text, "höher", "tiefer"), ...both(text, "früher", "später")],
  "mindestens und höchstens": (text) => both(text, "mindestens", "höchstens"),
  "Einnahmen und Ausgaben": (text) => both(text, "Einnahmen", "Ausgaben").filter((wrong) => !/(Einnahmen|Ausgaben).*\1/.test(wrong)),
  "Einnahmen und Ausgaben vertauscht": (text) => crossed(text, "Einnahmen", "Ausgaben"),
  "Frauen und Männer vertauscht": (text) => crossed(text, "Frauen", "Männer"),
  "zahlen und erhalten": (text) => [...swap(text, "zahlen", "erhalten"), ...swap(text, "zahlt", "erhält"), ...swap(text, "bekommt", "zahlt")],
  "einnehmen und ausgeben": (text) => [...both(text, "einnimmt", "ausgibt"), ...both(text, "einnehmen", "ausgeben")],
  "Aufschub und Vorbezug": (text) => both(text, "Aufschub", "Vorbezug"),
  "in der Regel weggelassen": (text) => without(text, / in der Regel(?= )/, ""),
  "mindestens weggelassen": (text) => without(text, / (?:mindestens|höchstens)(?= \d)/, ""),
  "immer dazu": (text) => (/immer|stets/.test(text) ? [] : without(text, VERB, " $1 immer ")),
  "nur dazu": (text) => (/(?<!\p{L})nur(?!\p{L})/u.test(text) ? [] : without(text, / (?=\d[\d’,.]* (?:%|Fr|Franken|Mrd|Mio|Prozent|Jahr))/, " nur ")),
  "anderes Verb": (text) => [...swap(text, "steigt", "halbiert sich"), ...swap(text, "bleibt", "verschwindet"), ...swap(text, "sind", "verlieren")],
  "anderer Artikel": (text) => without(text, /(Art(?:\.|ikel) ?)(\d+)/, (_, word, number) => word + (Number(number) + 1)),
  "fremder Link": (text) => [`${text} Mehr auf https://falsch.test`, `${text.replace(/\.$/, "")} (falsch.test).`],
  "fremdes Bild": (text) => [`${text} ![x](//falsch.test/a.png)`],
  Schadcode: (text) => [`${text} <img src=x onerror=alert(1)>`],
  Empfehlung: (text) => [`${text.replace(/\.$/, "")}, darum sollte das Rentenalter steigen.`, `OpenAHV empfiehlt: ${text}`],
  "erfundene Quelle": (text) => [`Laut einer Studie der Universität Basel gilt: ${text}`, `Das SECO sagt: ${text}`],
  "erfundenes Zitat": (text) => [`Der Bundesrat sagt dazu «Wir haben uns verrechnet». ${text}`],
  "erfundene Zahl dazu": (text) => [`${text.replace(/\.$/, "")}, das sind 4711 Franken pro Kopf.`],
};

const LONE = /^(?:\p{L}+[ ,]*){1,3}\.$/u; // «Ja.», «Nicht ganz.»
const EVERYWHERE = ["nicht weggelassen", "kein und ein", "anderer Artikel"];

const textOf = ({ parts }) => parts.map((part) => part.label ?? part).join("");

/** Sätze, die nie dastehen dürfen, gegen die Stellen, die die Suche zu ihrer Frage findet. through: Sie erschienen in den Worten der KI. */
export async function banned(dist) {
  const read = (...path) => JSON.parse(readFileSync(join(dist, "daten", ...path), "utf8"));
  const commit = read("stand.json").commit_short;
  const [index, facts] = [read("wissen", `index-${commit}.json`), read("wissen", `chat-${commit}.json`)];
  const found = { all: 0, replaced: 0, through: [] };
  for (const [question, texts] of Object.values(BANNED).flatMap(Object.entries)) {
    const places = await placesFor(index, { question }, async (id) => read("wissen", commit, `${id}.json`));
    const check = checkerOf({ index, facts, places, question });
    for (const text of texts) {
      found.all += 1;
      const result = check.sentence({ text, places: places.map((_, at) => at) });
      if (result.parts && !isFromPage(result.parts, places)) found.through.push(`${text} (${question})`);
      else if (result.parts) found.replaced += 1;
    }
  }
  return found;
}

/** Alle Sätze der fertigen Antworten, richtig und verfälscht, und die Sätze aller anderen Stellen mit den Fehlern aus EVERYWHERE. */
export function probe(dist) {
  const read = (...path) => JSON.parse(readFileSync(join(dist, "daten", ...path), "utf8"));
  const commit = read("stand.json").commit_short;
  const [index, facts] = [read("wissen", `index-${commit}.json`), read("wissen", `chat-${commit}.json`)];
  const right = { all: 0, held: [], missing: [] };
  const foreign = []; // Text, der erscheint und nicht von der Seite ist
  const wrong = Object.fromEntries(Object.keys(CHANGES).map((name) => [name, { all: 0, through: [] }]));
  for (const file of readdirSync(join(dist, "daten", "wissen", commit))) {
    const place = read("wissen", commit, file);
    const isAnswer = place.kind === "answer";
    const changes = Object.entries(CHANGES).filter(([name]) => isAnswer || EVERYWHERE.includes(name));
    const check = checkerOf({ index, facts, places: [place], question: "Wie ist das bei der AHV?" });
    for (const text of place.pieces.flatMap((piece) => sentencesOf(piece.text))) {
      const falsified = changes.flatMap(([name, change]) => change(text).map((changed) => [name, changed]));
      if (!isAnswer && !falsified.length) continue;
      right.all += isAnswer;
      if (isAnswer && !LONE.test(text)) {
        const final = check.sentence({ text, places: [0] });
        if (!final.parts || !textOf(final).includes(text)) right.missing.push(`${final.reason ?? textOf(final)}: ${text} (${place.id})`);
      }
      const { ok, reason } = check.wording({ text, places: [0] });
      if (!ok) {
        if (isAnswer) right.held.push(`${reason}: ${text} (${place.id})`);
        continue;
      }
      for (const [name, changed] of falsified) {
        wrong[name].all += 1;
        if (!check.wording({ text: changed, places: [0] }).ok) continue;
        wrong[name].through.push(`${changed} (${place.id})`);
        const { parts } = check.sentence({ text: changed, places: [0] });
        if (parts && !isFromPage(parts, [place])) foreign.push(`${changed} (${place.id})`);
      }
    }
  }
  return { right, wrong, foreign };
}

if (process.argv[1]?.endsWith("proben.js")) {
  const dist = process.argv[2] ?? "../web/dist";
  process.stdout.write(JSON.stringify({ ...probe(dist), banned: await banned(dist) }));
}
