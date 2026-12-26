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

// Zusätze in Namen: «Hans von der Au», «Anna de la Cruz». Klein geschrieben erkennt man daran niemanden, und sie stehen in jedem anderen Satz auch.
// Eine feste Liste, denn wer «Anna muster» eintippt, heisst trotzdem Muster.
const PARTICLES = new Set(
  "von vom zu zum zur der den dem des und am an auf im in de del della delle dei di da do dos das du la le les el al y e van ten ter".split(" "),
);
/** Kurz oder ein Zusatz: «Xu», «De». Ein solches Wort gilt nur als Name, wo es gleich dasteht oder gross beginnt. */
const isWeak = (plain) => plain.length <= 2 || PARTICLES.has(plain);

/** Die Wörter eines Namens, so wie sie dastehen, ohne die Zusätze. Besteht er nur aus solchen, zählen sie doch. */
function wordsOfName(name) {
  const all = name.match(WORD) ?? [];
  const own = all.filter((word) => !PARTICLES.has(word));
  return own.length ? own : all;
}
// Wörter, an denen man eine Person erkennt, auch so, wie sie in einer Adresse stehen: «Müller» -> muller, mueller
const tellingWords = (names) =>
  new Set(
    names
      .flatMap(wordsOfName)
      .flatMap((word) => [plainWord(word), ...dashed(word).split("-")])
      .filter((word) => !isWeak(word)),
  );

/**
 * Ersetzt in einem Satz jeden dieser Namen und jede Mail-Adresse durch «…». Für Sätze, die länger bleiben als das Konto: das Protokoll und «Was wurde
 * daraus?». Löscht jemand das Konto, darf der Name auch dort nirgends stehen.
 */
export function withoutNames(text, names) {
  const words = tellingWords(names);
  const weak = names.flatMap(wordsOfName).filter((word) => isWeak(plainWord(word)));
  const [exact, plainWeak] = [new Set(weak), new Set(weak.map(plainWord).filter(Boolean))];
  return text.replace(/\S+@\S+/g, "…").replace(WORD, (word) => {
    const plain = plainWord(word);
    const owner = plain.replace(/s$/, ""); // «Annas Beleg»
    if (words.has(plain) || words.has(owner) || exact.has(word)) return "…";
    return isCapital(word) && (plainWeak.has(plain) || (owner.length === 2 && plainWeak.has(owner))) ? "…" : word;
  });
}

/**
 * Steht ein kurzer Name in diesen Wörtern einer Adresse? Nur neben seinem Nachbarn, auch zusammengeschrieben: «xu-bo», «von-der-au», «vonderau». «/de/»
 * allein ist nichts, auch wenn jemand De Luca heisst.
 */
function isShortNameIn(words, name) {
  const [all, own] = [name.match(WORD) ?? [], new Set(wordsOfName(name))];
  const text = ` ${words.join(" ")} `;
  const isThere = (part) => text.includes(` ${part.join(" ")} `) || words.includes(part.join(""));
  const parts = all.flatMap((_, from) => all.slice(from).map((_, more) => all.slice(from, from + more + 1)));
  return parts
    .filter((part) => part.length >= Math.min(2, all.length) && part.some((word) => own.has(word) && isWeak(plainWord(word))))
    .map((part) => part.map(plainWord))
    .some((part) => isThere(part) || (all.length === 2 && isThere(part.toReversed())));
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
  const isNamed = [...tellingWords(names)].some((word) => words.join(" ").includes(word)) || names.some((name) => isShortNameIn(words, name));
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
