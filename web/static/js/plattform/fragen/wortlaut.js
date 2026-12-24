// Vergleicht einen Satz Wort für Wort mit dem Satz der Stelle, aus dem er stammt. Fehlt nur ein «nicht», steht «Frauen» statt «Männer» oder «Art. 24» statt
// «Art. 23», stimmen fast alle Wörter, und der Satz sagt trotzdem etwas anderes.

import { evenly } from "./lesen.js";
import { NOTS } from "./stelle.js";
import { stem, wordsOf } from "./suchlogik.js";

const words = (list) => new RegExp(`(?<![\\p{L}\\d])(?:${list})(?![\\p{L}\\d])`, "giu");

/** Wörter, die sich ausschliessen. Sagt der Satz das eine und die Stelle nur das andere, stimmt er nicht. */
export const OPPOSITES = [
  ["mehr|zusätzlich\\p{L}*", "weniger"],
  ["höher\\p{L}*|grösser\\p{L}*", "tiefer\\p{L}*|kleiner\\p{L}*|niedriger\\p{L}*"],
  ["steig\\p{L}*|anstieg\\p{L}*|wächst|wachsen|zunehm\\p{L}*|erhöh\\p{L}*", "sink\\p{L}*|senk\\p{L}*|fällt|fallen|abnehm\\p{L}*|schrumpf\\p{L}*"],
  ["früher", "später"],
  ["länger", "kürzer"],
  ["stärker", "schwächer"],
  ["mindestens|wenigstens", "höchstens|maximal"],
  // «Sie gibt mehr aus, als sie einnimmt»: Das Verb steht oft in zwei Teilen da.
  [
    "\\p{L}*einnahmen|einnimmt|einnehmen|einnahm|nimmt(?=(?: [\\p{L}-]+){0,8} ein(?!\\p{L}))",
    "\\p{L}*ausgaben|ausgibt|ausgeben|ausgab|gibt(?=(?: [\\p{L}-]+){0,8} aus(?!\\p{L}))",
  ],
  ["zahl(?:en|t|te|ten)|bezahl\\p{L}*", "erh[aä]lt\\p{L}*|erhielt\\p{L}*|bekomm\\p{L}*|bekam\\p{L}*"],
  ["\\p{L}*aufschub|\\p{L}*aufschieb\\p{L}*|\\p{L}*aufgeschoben\\p{L}*", "\\p{L}*vorbezug\\p{L}*|\\p{L}*vorbezieh\\p{L}*|\\p{L}*vorbezogen\\p{L}*"],
  ["frauen|frau|witwen", "männer\\p{L}*|mann|witwer"],
  ["arbeitgeb\\p{L}*|firmen", "arbeitnehm\\p{L}*|angestellt\\p{L}*"],
  ["vor", "nach"],
].map((pair) => pair.map(words));

// Am selben Platz heissen auch diese das Gegenteil. Sonst stehen sie zu oft da, um etwas zu sagen.
const SWAPS = [
  ...OPPOSITES,
  ...[
    ["mit", "ohne"],
    ["über|oberhalb", "unter|unterhalb"],
    ["gilt|gelten|besteht|bestehen|bleibt|beginnt", "entfällt|entfallen|erlischt|erlöschen|endet|enden"],
    ["immer|stets", "nie|niemals|selten"],
    ["alle|jede[mnrs]?", "keine?[mnrs]?|niemand"],
  ].map((pair) => pair.map(words)),
];
// «Nichterwerbstätige» und «Erwerbstätige», «unselbständig» und «selbständig»
const isDenial = ({ word: one }, { word: two }) => {
  const [short, long] = one.length < two.length ? [one, two] : [two, one];
  const [, rest = ""] = /^(?:nicht|un)(\p{L}{5,})$/u.exec(long) ?? [];
  return rest !== "" && short.length >= 5 && rest.slice(0, 5) === short.slice(0, 5);
};

const WORD = /\d[\d’.,]*\d|\d|\p{L}[\p{L}\d]*(?:[-_.][\p{L}\d]+)*/gu;
const SPOT = 3; // so viele Wörter gelten als derselbe Platz
const LONG = 8; // Wörter. In kurzen Sätzen sagt derselbe Platz noch nichts
const MOST = 160; // so viele Wörter hat kein Satz. Längere Tabellenzeilen vergleicht niemand
const VERBATIM = 0.85; // ab hier ist es derselbe Satz. Dann stimmt auch jede Zahl an ihrem Platz
const COVERED = 0.6; // so viele Wörter des Satzes müssen in derselben Reihenfolge an der Stelle stehen, damit er von dort stammt

// Jeder Satz einer Antwort wird mit allen Sätzen der Stellen verglichen. Darum merkt sich dies die Wörter der Stellen.
const known = new WeakMap();
function wordsAt(passage, rules) {
  if (!known.has(rules)) known.set(rules, new Map());
  const cache = known.get(rules);
  if (!cache.has(passage)) {
    const other = tokensOf(passage, rules);
    cache.set(passage, { other, keys: new Set(other.map(({ key }) => key)) });
  }
  return cache.get(passage);
}

function tokensOf(text, rules) {
  const written = evenly(text);
  const even = written.toLowerCase();
  return [...even.matchAll(WORD)].map(({ 0: word, index }) => ({
    word,
    isNoun: /\p{L}[^.:]*$/u.test(written.slice(0, index)) && /^\p{Lu}\p{Ll}/u.test(written.slice(index)),
    key: stem(word, rules),
    isNot: word.match(NOTS) !== null,
    says: wordsOf(word, rules).length > 0 && word.match(NOTS) === null, // «mit» und «die» sagen allein nichts
    ends: /^\s*[,.;:)»]|^\s*$/.test(even.slice(index + word.length)),
    isCode: /^\p{L}.*\d/u.test(word), // «C-2.10», «b2»
    isNumber: /^\d/.test(word),
    ofLaw: /^\d/.test(word) ? (/(?<!\p{L})(art|abs)(?:\.|ikel|atz)?\s*$/u.exec(even.slice(0, index))?.[1] ?? "") : "", // «Art. 23» oder «Abs. 2»
  }));
}

// Die längste gemeinsame Folge von Wörtern, als Paare [Platz im Satz, Platz an der Stelle].
function aligned(own, other) {
  const width = other.length + 1;
  const best = new Uint16Array((own.length + 1) * width);
  for (let i = own.length - 1; i >= 0; i -= 1)
    for (let j = other.length - 1; j >= 0; j -= 1)
      best[i * width + j] =
        own[i].key === other[j].key ? best[(i + 1) * width + j + 1] + 1 : Math.max(best[(i + 1) * width + j], best[i * width + j + 1]);
  const pairs = [];
  for (let i = 0, j = 0; i < own.length && j < other.length; )
    if (own[i].key === other[j].key) pairs.push([i++, j++]);
    else if (best[(i + 1) * width + j] >= best[i * width + j + 1]) i += 1;
    else j += 1;
  return pairs;
}

// Ein «nicht» der Stelle fehlt, aber was es verneint, steht noch da: «Wer nicht arbeitet, zahlt» wird zu «Wer arbeitet, zahlt».
function losesNot(own, other, pairs) {
  const [mine, theirs] = [new Set(pairs.map(([i]) => i)), new Set(pairs.map(([, j]) => j))];
  const remains = (from, to) => {
    const telling = other.slice(from, to).flatMap(({ says }, k) => (says ? [theirs.has(from + k)] : []));
    return telling.length ? telling.filter(Boolean).length >= telling.length / 2 : null;
  };
  const endOf = (from) => other.findIndex(({ ends }, k) => ends && k >= from) + 1 || other.length;
  const lost = other.filter(({ isNot }, j) => {
    if (!isNot || theirs.has(j)) return false;
    const start = other.findLastIndex(({ ends }, k) => ends && k < j) + 1;
    const end = endOf(j);
    // Es verneint, was danach kommt, sonst was davor steht, sonst den nächsten Teil: «…, nicht davon, wie lange jemand gearbeitet hat»
    return remains(j + 1, end) ?? remains(start, j) ?? remains(end, endOf(end)) ?? pairs.length >= VERBATIM * own.length;
  });
  // Mit einem anderen Wort verneint («kein» statt «nicht») stimmt er wieder.
  return lost.length > own.filter(({ isNot }, i) => isNot && !mine.has(i)).length;
}

const sideOf = (pair, { word }) => pair.findIndex((pattern) => word.match(pattern) !== null);

// Ein «nicht» kam dazu, das an der Stelle nicht steht: «Steigt das Rentenalter auf 66» wird zu «Steigt das Rentenalter nicht». Dieselbe Frage, umgekehrt.
const gainsNot = (own, other, pairs) =>
  losesNot(
    other,
    own,
    pairs.map(([i, j]) => [j, i]),
  );

// Am selben Platz steht das Gegenteil oder die Nummer eines anderen Artikels.
function swapsWord(own, other, pairs) {
  const isAlmost = own.length >= LONG && pairs.length === own.length - 1; // Nur ein einziges Wort ist anders
  const gaps = [[-1, -1], ...pairs, [own.length, other.length]];
  return gaps.slice(1).some(([i, j], k) => {
    const [before, after] = gaps[k];
    const [here, there] = [own.slice(before + 1, i), other.slice(after + 1, j)];
    if (here.length > SPOT || there.length > SPOT) return false; // Da steht ein ganzer Satzteil anders, kein einzelnes Wort
    const both = (is) => here.some(is) && there.some(is);
    if (["art", "abs"].some((kind) => both(({ ofLaw }) => ofLaw === kind)) || both(({ isCode }) => isCode)) return true;
    const isForeign = ({ isNumber, word }) => isNumber && !other.some((two) => two.word === word);
    if (isAlmost && here.some(isForeign) && there.some(({ isNumber }) => isNumber)) return true;
    if (here.some((one) => there.some((two) => isDenial(one, two)))) return true;
    return SWAPS.some((pair) =>
      here.some((one) => {
        const side = sideOf(pair, one);
        return side >= 0 && there.some((two) => sideOf(pair, two) === 1 - side);
      }),
    );
  });
}

// Alles ist gleich, nur ein Hauptwort nicht: «Das entscheidet das Gesetz» statt «Das entscheidet die Politik». «Fonds» und «AHV-Fonds» sind dasselbe.
function swapsNoun(own, other, pairs) {
  if (pairs.length < Math.max(SPOT + 1, COVERED * own.length)) return false;
  const [mine, theirs] = [new Set(pairs.map(([i]) => i)), new Set(pairs.map(([, j]) => j))];
  const [here, there] = [own.filter((_, i) => !mine.has(i)), other.filter((_, j) => !theirs.has(j))];
  if (here.length > 2 || there.length > 2) return false; // Der Artikel davor darf mitgehen: «das Gesetz», «die Politik»
  const [noun, instead] = [here, there].map((list) => list.filter(({ isNoun }) => isNoun));
  if (noun.length !== 1 || instead.length !== 1) return false;
  const [one, two] = [noun[0].word, instead[0].word];
  return !one.endsWith(two.slice(-5)) && !two.endsWith(one.slice(-5)) && one.slice(0, 5) !== two.slice(0, 5);
}

/**
 * Stammt der Satz fast wörtlich aus einem Satz der Stelle und sagt durch ein einziges Wort etwas anderes?
 * @param {string} text der Satz mit den eingesetzten Zahlen
 * @param {string[]} passages die Sätze der Stelle
 */
export function misquotes(text, passages, rules) {
  const own = tokensOf(text, rules);
  if (own.length < 3 || own.length > MOST) return false;
  let best = COVERED;
  let nearest = [];
  for (const passage of passages) {
    const { other, keys } = wordsAt(passage, rules);
    if (other.length > MOST * 2 || own.filter(({ key }) => keys.has(key)).length < best * own.length) continue;
    const pairs = aligned(own, other);
    const covered = pairs.length / own.length;
    if (covered < best) continue;
    if (covered > best) nearest = [];
    best = covered;
    nearest.push({ other, pairs });
  }
  return (
    nearest.length > 0 &&
    nearest.every(
      ({ other, pairs }) =>
        losesNot(own, other, pairs) || gainsNot(own, other, pairs) || swapsWord(own, other, pairs) || swapsNoun(own, other, pairs),
    )
  );
}

// «C-2.10», «T8.3»: Eine solche Kennung liest niemand als Zahl. Sie muss genau so an der Stelle stehen.
const CODE = /(?<![\p{L}\d])\p{L}[\p{L}._-]*\d[\p{L}\d._-]*(?<![._-])/gu;
export const hasStrangeCode = (text, there) => (text.toLowerCase().match(CODE) ?? []).some((code) => !there.includes(code));
