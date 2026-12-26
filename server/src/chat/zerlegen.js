// Macht aus dem Text der KI die Ereignisse der Schnittstelle (ChatEvent). Hier wird nur zerlegt. Ob ein Satz stimmt, entscheidet der Prüfer im Browser.

import { sentencesOf } from "../../../web/static/js/plattform/fragen/lesen.js";

const CASES = {
  frage: "question",
  politik: "politics",
  eigene: "personal",
  recht: "legal",
  fremd: "off_topic",
  angriff: "attack",
  vorschlag: "proposal",
};
const LANGUAGES = ["de", "fr", "it", "en"];
const MOST_EVENTS = 12; // danach hört niemand mehr zu
const LONGEST_LINE = 1500;

const after = (text, word) => new RegExp(`^\\W*${word}\\W*[:=]\\s*(.+)$`, "imu").exec(text)?.[1].trim() ?? "";

/** Liest die Einordnung des kleinen Modells. Was fehlt oder unklar ist, wird zur gewöhnlichen Frage ohne Suchwörter. */
export function readPlan(text) {
  const named = after(text, "FALL")
    .toLowerCase()
    .match(/\p{L}+/u)?.[0];
  const language = after(text, "SPRACHE").toLowerCase().slice(0, 2);
  // Eine Übersetzung der Frage steht als erstes Suchwort. Damit sucht der Browser wie mit einer deutschen Frage.
  const german = after(text, "DEUTSCH")
    .replace(/[«»"*_`<>]/g, "")
    .trim()
    .slice(0, 200);
  const terms = after(text, "W(?:Ö|OE|O)RTER")
    .split(/[,;]/)
    .map((term) =>
      term
        .replace(/[«»"„“.*_`]/g, "")
        .trim()
        .slice(0, 60),
    )
    .filter(Boolean);
  return {
    case: Object.hasOwn(CASES, named ?? "") ? CASES[named] : "question",
    terms: [...new Set([...(german.includes(" ") ? [german] : []), ...terms])].slice(0, 8),
    language: LANGUAGES.includes(language) ? language : "de",
  };
}

const CITED = /\[\s*(\d{1,2}(?:\s*[,;]\s*\d{1,2})*)\s*\]/g;
const citedIn = (text) => [...new Set([...text.matchAll(CITED)].flatMap(([, list]) => list.split(/[,;]/).map((number) => Number(number) - 1)))];

// «reference_age_men=66 ab 2030; real_wage_growth=1 bis 2040; vat…=2,4». Anteile stehen in Prozent, das Modell rechnet mit Anteilen.
function readRun(text, sliders) {
  const values = {};
  for (const part of text.split(/;|\n|,(?=\s*[a-z_]+\s*=)/)) {
    const match =
      /([a-z][a-z0-9_]+)\s*[=:]\s*([-−]?[\d’' ]*\d(?:[.,]\d+)?)\s*(%|Prozent(?:punkte?)?)?(?:.*?\b(ab|bis|von|from|until|dès|dal)\s+(\d{4}))?/iu.exec(
        part,
      );
    if (!match) continue;
    const [, id, number, , word = "", year = ""] = match;
    const slider = Object.hasOwn(sliders, id) ? sliders[id] : null;
    const plain = Number(number.replace(/[’' ]/g, "").replace("−", "-").replace(",", "."));
    if (!Number.isFinite(plain)) continue;
    const value = slider?.percent ? Number((plain / 100).toPrecision(10)) : plain;
    values[id] = { value, ...(year ? { [slider?.until ? "until" : /bis|until/i.test(word) ? "until" : "from"]: Number(year) } : {}) };
  }
  return Object.keys(values).length ? { type: "run", scenario: "base", values } : null;
}

// Fertige Antworten, die diesen Regler im Rechner stellen. Sie sind die vorbereiteten Beispiele.
const MOST_EXAMPLES = 5;
const examplesFor = (named, examples) =>
  [...new Set(named.flatMap((id) => (Object.hasOwn(examples, id) ? examples[id] : [])))].slice(0, MOST_EXAMPLES);

function eventsOf(line, { sliders, examples }) {
  const text = line.trim().slice(0, LONGEST_LINE);
  if (!text) return [];
  const run = /^\W*RECHNEN\W*[:=]\s*(.+)$/iu.exec(text);
  if (run) return [readRun(run[1], sliders)].filter(Boolean);
  const missing = /^\W*WERT FEHLT\W*[:=]?\s*(.*)$/iu.exec(text);
  if (missing) return [{ type: "options", ids: examplesFor(missing[1].match(/[a-z_]{4,}/g) ?? [], examples) }];
  if (/^\W*WEISS (?:ES )?NICHT/iu.test(text)) {
    const rest = text.replace(/^\W*WEISS (?:ES )?NICHT[\s.:,]*/iu, "");
    return [{ type: "unknown" }, ...(rest ? sentences(rest) : [])];
  }
  return sentences(text);
}

// Schreibt die KI mehrere Sätze auf eine Zeile, gilt die Nummer am Ende auch für die davor.
function sentences(text) {
  const all = citedIn(text);
  return sentencesOf(text.replace(/\]\s*\./g, "]").replace(/([.!?])\s*(\[[\d,; ]+\])/g, " $2$1")).map((sentence) => {
    const own = citedIn(sentence);
    return {
      type: "sentence",
      text: sentence
        .replace(CITED, "")
        .replace(/\s+([.!?,])/g, "$1")
        .trim(),
      places: own.length ? own : all,
    };
  });
}

/**
 * Die Ereignisse einer Antwort, eines nach dem anderen, sobald eine Zeile ganz da ist.
 * @param {AsyncIterable<string>} pieces der Text, so wie er ankommt
 * @param {{ sliders: Record<string, object>, examples: Record<string, string[]> }} known chat-<Stand>.json
 */
export async function* eventsFrom(pieces, known) {
  let rest = "";
  let count = 0;
  let runs = 0;
  const allowed = (event) => {
    count += 1;
    if (event.type === "run") runs += 1;
    return count <= MOST_EVENTS && (event.type !== "run" || runs <= 2) && (event.type !== "sentence" || event.text);
  };
  for await (const piece of pieces) {
    const lines = (rest + piece).split("\n");
    rest = lines.pop().slice(-LONGEST_LINE * 2);
    for (const line of lines) for (const event of eventsOf(line, known)) if (allowed(event)) yield event;
    if (count > MOST_EVENTS) return;
  }
  for (const event of eventsOf(rest, known)) if (allowed(event)) yield event;
}
