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

/** «Anna-Maria Müller» -> «anna-maria-mueller». Umlaute werden ausgeschrieben, wie man es hier gewohnt ist. */
export function slugOf(name) {
  const spelled = name
    .toLowerCase()
    .normalize("NFC")
    .replace(/[äöü]/g, (sign) => ({ ä: "ae", ö: "oe", ü: "ue" })[sign]);
  const slug = plainText(spelled)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+|-+$/g, "")
    .slice(0, 36)
    .replace(/-+$/, "");
  return slug.length >= 3 ? slug : `person-${slug || "neu"}`;
}

// Wörter, an denen man eine Person erkennt, auch so, wie sie in einer Adresse stehen: «Müller» -> muller, mueller
const tellingWords = (names) =>
  [...new Set(names.flatMap((name) => [...wordsOf(name), ...slugOf(name).split("-")]))].filter((word) => word.length > 2);

/**
 * Ersetzt in einem Satz jeden dieser Namen und jede Mail-Adresse durch «…». Für das Protokoll, das drei Jahre bleibt: Löscht jemand das Konto, darf der
 * Name auch dort nirgends stehen.
 */
export function withoutNames(text, names) {
  const words = new Set(tellingWords(names));
  return text.replace(/\S+@\S+/g, "…").replace(/[\p{L}\p{M}'’]+/gu, (word) => {
    const plain = wordsOf(word).join("");
    return words.has(plain) || words.has(plain.replace(/s$/, "")) ? "…" : word;
  });
}

/** Steht einer dieser Namen in der Adresse, bleibt nur ihr vorderer Teil: «https://www.beispiel.ch/personen/anna-muster» -> «https://www.beispiel.ch/». */
export function addressWithoutNames(url, names) {
  let text = url.href;
  try {
    text = decodeURIComponent(text);
  } catch {
    // Kaputte Prozentzeichen, dann eben ohne
  }
  const words = wordsOf(text).join(" ");
  return tellingWords(names).some((word) => words.includes(word)) ? `${url.origin}/` : url.href;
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
