// Liest die Stellen der Wissensbasis, die der Browser nennt, und macht daraus den Text für die KI. Der Browser schickt nur Kennungen. So kann niemand der
// KI eine falsche Stelle unterschieben.

import { files } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

const COMMIT = /^[0-9a-f]{7,40}$/;
const ID = /^[a-z0-9][a-z0-9._-]{0,119}$/;
const LONGEST = 1300; // Zeichen je Stelle, die an die KI gehen
const FIRST = 2000; // bei der besten Stelle etwas mehr
const YEARS = 6; // so viele Jahre einer Karte mit Zahlen, wenn die Frage keines nennt

const folder = (commit) => `daten/wissen/${commit}`;

/** Was die KI über den Rechner wissen muss, passend zum Stand der Seite. Null, wenn dieser Stand nicht mehr gilt. */
export async function factsOf(commit) {
  return COMMIT.test(commit) ? files.json(`daten/wissen/chat-${commit}.json`) : null;
}

/** Die genannten Stellen in ihrer Reihenfolge. */
export async function readPlaces(commit, ids) {
  const wanted = [...new Set(ids)];
  if (!wanted.every((id) => ID.test(id))) throw new ApiError("invalid", { field: "places" });
  const places = await Promise.all(wanted.map((id) => files.json(`${folder(commit)}/${id}.json`)));
  if (places.some((place) => place === null)) throw new ApiError("invalid", { field: "places" });
  return places;
}

const SMALL = new Set(
  "der die das den dem des ein eine einen einem einer und oder aber wenn wie was wer wo wann warum ist sind war wird werden hat haben mit von zu bei für auf aus nach vor im in am an es er sie ich man nicht auch noch nur so als dass ahv".split(
    " ",
  ),
);
const wordsOf = (text) =>
  (text.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? []).filter((word) => !SMALL.has(word)).map((word) => (word.length > 6 ? word.slice(0, 6) : word));

// Zahlen des Modells stehen als Marke da: {fund_ratio@2040: 29,8 %}. Die KI schreibt sie mitsamt den Klammern ab, die Seite setzt den Wert ein.
function markOf(label, origin) {
  const [kind, name, run, year] = origin.split("|");
  if (kind === "q") return `{${name}@${year}${run === "base" ? "" : `|${run}`}: ${label}}`;
  if (kind === "b") return `{${name}@${year}|${run}: ${label}}`;
  if (kind === "m") return `{${name}${run === "base" ? "" : `|${run}`}: ${label}}`;
  return label;
}

function withMarks({ text, marks }) {
  let out = "";
  let from = 0;
  for (const [label, origin, at] of marks) {
    if (at + label.length > text.length) break; // in einem gekürzten Text
    out += text.slice(from, at) + markOf(label, origin);
    from = at + label.length;
  }
  return out + text.slice(from);
}

// Aus einer langen Stelle die Stücke, die am besten zur Frage passen, in ihrer Reihenfolge. Das erste gehört immer dazu, dort steht, worum es geht.
function bestPieces(pieces, words, room) {
  const rated = pieces.map((piece, number) => {
    const own = new Set(wordsOf(piece.text));
    return { piece, number, score: (number === 0 ? 1.5 : 0) + words.filter((word) => own.has(word)).length };
  });
  const kept = [];
  let used = 0;
  for (const one of rated.sort((a, b) => b.score - a.score || a.number - b.number)) {
    if (kept.length && used + one.piece.text.length > room) continue;
    kept.push(one);
    used += one.piece.text.length;
  }
  return kept
    .sort((a, b) => a.number - b.number)
    .map(({ piece }) => piece)
    .map((piece) => withMarks(piece.text.length > room ? shortened(piece, room) : piece));
}

// Bricht am letzten ganzen Satz ab.
function shortened({ text, marks }, room) {
  const cut = text.slice(0, room);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("\n"));
  return { text: end > room / 2 ? cut.slice(0, end + 1) : cut, marks };
}

const REFERENCE = 0; // Reihenfolge der Linien einer Karte, wie in web/wissen/bauen.py: Referenz, tief, hoch, amtliche Zahlen
const RUNS = ["", ", Szenario tief", ", Szenario hoch", ", amtliche Zahl"];

// Eine Karte mit Zahlen: die Jahre der Frage in jedem Szenario, sonst ein paar Jahre der ersten Reihe.
function numberText(place, years) {
  const lines = [place.pieces[0].text];
  for (const [at, { title, lines: series }] of place.series.entries()) {
    const asked = years.filter((year) => series.some(({ first, labels }) => labels[year - first]));
    if (!asked.length && at > 0) continue;
    const wanted = asked.length ? asked : place.years.filter((_, i) => i % Math.ceil(place.years.length / YEARS) === 0);
    for (const [run, { first, labels, from }] of series.entries()) {
      if (!asked.length && run !== REFERENCE) continue;
      const values = wanted.flatMap((year) => (labels[year - first] ? [`${year} ${markOf(labels[year - first], `${from}|${year}`)}`] : []));
      if (values.length) lines.push(`${title}${RUNS[run] ?? ""}: ${values.join(", ")}.`);
    }
  }
  return lines.join("\n");
}

/** Die Stellen als nummerierter Text. */
export function placesText(places, question) {
  const words = [...new Set(wordsOf(question))];
  const years = [...new Set((question.match(/(?<!\d)(?:20\d\d|21[0-3]\d)(?!\d)/g) ?? []).map(Number))];
  return places
    .map((place, at) => {
      const isCard = place.kind === "number" && place.series?.length > 0;
      const text = isCard ? numberText(place, years) : bestPieces(place.pieces, words, at === 0 ? FIRST : LONGEST).join("\n");
      const where = place.page && place.page !== place.title ? ` (${place.page})` : "";
      return `[${at + 1}] ${place.title}${where}${place.earlier ? ", FRÜHERER STAND, gilt nicht mehr" : ""}\n${text}`;
    })
    .join("\n\n");
}

const round = (value) => Number(value.toPrecision(6));

/** Die Regler als Liste: Kennung, was er stellt, heutiger Wert und Grenzen. Ein Anteil steht in Prozent. */
export const slidersText = ({ sliders }) =>
  Object.entries(sliders)
    .map(([id, { name, min, max, now, percent, from, until }]) => {
      const show = (value) => round(percent ? value * 100 : value);
      return `${id}: ${name}. Heute ${show(now)}, möglich ${show(min)} bis ${show(max)}, ${from ? "«ab» Jahr" : until ? "«bis» Jahr" : "ohne Jahr"}`;
    })
    .join("\n");
