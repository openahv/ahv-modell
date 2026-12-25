// Namen von Personen: welche Zeichen erlaubt sind, wann zwei Namen gleich aussehen und welche Adresse das Profil bekommt.

import { db } from "../plattform/index.js";

// Buchstaben, die gleich aussehen wie ein einfacher, aber beim Weglassen der Akzente nicht zu ihm werden
const PLAIN = {
  ß: "ss",
  æ: "ae",
  œ: "oe",
  ø: "o",
  đ: "d",
  ð: "d",
  ħ: "h",
  ı: "i",
  ł: "l",
  ŋ: "n",
  þ: "th",
  ŧ: "t",
  ɑ: "a",
  ɡ: "g",
  ſ: "s",
  ʼ: "",
  "’": "",
  "'": "",
};
const plainText = (text) =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, (sign) => PLAIN[sign] ?? sign);

/** Räumt einen eingetippten Namen auf: einheitliche Zeichen, einfache Abstände. */
export const cleanName = (text) => text.normalize("NFKC").replace(/\s+/g, " ").trim();

/** Nur lateinische Schrift. Sonst stünde «Аnna» mit kyrillischem A da, und niemand sähe es. */
export const isName = (text) => /^\p{Script=Latin}[\p{Script=Latin}\p{M}'’. -]*$/u.test(text) && !/[ɐ-ʯᴀ-ᶿⱠ-ⱿꜢ-ꟿ]/u.test(text);

/** Die Wörter eines Textes in einfachen Buchstaben: «Zoë D’Amico-Müller» -> zoe, damico, muller. */
export const wordsOf = (text) =>
  plainText(text)
    .split(/[^a-z]+/)
    .filter(Boolean);

/** Zwei Namen mit demselben Kern sehen gleich aus, auch in anderer Reihenfolge oder mit anderen Akzenten. */
export const coreOf = (name) => wordsOf(name).sort().join(" ");

/** So, wie der Name in einer Adresse steht: «Anna-Maria Müller» -> «anna-maria-mueller». Umlaute werden ausgeschrieben, wie man es hier gewohnt ist. */
const dashed = (name) =>
  plainText(
    name
      .toLowerCase()
      .normalize("NFC")
      .replace(/[äöü]/g, (sign) => ({ ä: "ae", ö: "oe", ü: "ue" })[sign]),
  )
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+|-+$/g, "");

/** Der letzte Teil der Adresse des Profils. */
export function slugOf(name) {
  const slug = dashed(name).slice(0, 36).replace(/-+$/, "");
  return slug.length >= 3 ? slug : `person-${slug || "neu"}`;
}

const WORD = /[\p{L}\p{M}'’]+/gu;
const isCapital = (word) => /^\p{Lu}/u.test(word);
const plainWord = (word) => wordsOf(word).join("");
const SHORT = 2; // Buchstaben. «Xu» und «Bo» sind Namen, «de» und «im» meistens nicht

// Wörter, an denen man eine Person erkennt, auch so, wie sie in einer Adresse stehen: «Müller» -> muller, mueller
const tellingWords = (names) =>
  [...new Set(names.flatMap((name) => [...wordsOf(name), ...dashed(name).split("-")]))].filter((word) => word.length > SHORT);
/** Die kurzen Wörter der Namen, so wie sie dastehen. Klein geschrieben ist es ein Zusatz wie in «Anna de la Cruz», ausser jemand schreibt den ganzen Namen klein. */
const shortWords = (names) =>
  names.flatMap((name) => (name.match(WORD) ?? []).filter((word) => plainWord(word).length <= SHORT && (isCapital(word) || !/\p{Lu}/u.test(name))));

/**
 * Ersetzt in einem Satz jeden dieser Namen und jede Mail-Adresse durch «…». Für das Protokoll, das drei Jahre bleibt: Löscht jemand das Konto, darf der
 * Name auch dort nirgends stehen. Ein kurzer Name zählt nur, wo er gleich dasteht oder gross beginnt. Sonst verlöre der Satz seine kleinen Wörter.
 */
export function withoutNames(text, names) {
  const words = new Set(tellingWords(names));
  const short = shortWords(names);
  const [exact, plainShort] = [new Set(short), new Set(short.map(plainWord).filter(Boolean))];
  return text.replace(/\S+@\S+/g, "…").replace(WORD, (word) => {
    const plain = plainWord(word);
    const owner = plain.replace(/s$/, ""); // «Annas Beleg»
    if (words.has(plain) || words.has(owner) || exact.has(word)) return "…";
    return isCapital(word) && (plainShort.has(plain) || (owner.length === SHORT && plainShort.has(owner))) ? "…" : word;
  });
}

/** Steht der ganze Name in diesen Wörtern, in beiden Reihenfolgen, auch zusammengeschrieben? «/de/» allein ist nichts, auch wenn jemand De Luca heisst. */
function isWholeNameIn(words, name) {
  const own = wordsOf(name);
  return [own, own.toReversed()].some(
    (order) => order.length > 0 && (` ${words.join(" ")} `.includes(` ${order.join(" ")} `) || words.includes(order.join(""))),
  );
}

/** Steht einer dieser Namen in der Adresse, bleibt nur ihr vorderer Teil: «https://www.beispiel.ch/personen/anna-muster» -> «https://www.beispiel.ch/». */
export function addressWithoutNames(url, names) {
  let text = url.href;
  try {
    text = decodeURIComponent(text);
  } catch {
    // Kaputte Prozentzeichen, dann eben ohne
  }
  const words = wordsOf(text);
  const isNamed = tellingWords(names).some((word) => words.join(" ").includes(word)) || names.some((name) => isWholeNameIn(words, name));
  return isNamed ? `${url.origin}/` : url.href;
}

/** Eine freie Adresse für das Profil. Gibt es den Namen schon, bekommt der neue eine Nummer. */
export async function freeHandle(name, memberId) {
  const slug = slugOf(name);
  const taken = new Set(
    (
      await db.all("SELECT handle FROM profile WHERE handle IS NOT NULL AND member_id <> ? AND substr(handle, 1, ?) = ?", memberId, slug.length, slug)
    ).map((row) => row.handle),
  );
  let handle = slug;
  for (let number = 2; taken.has(handle); number += 1) handle = `${slug}-${number}`;
  return handle;
}
