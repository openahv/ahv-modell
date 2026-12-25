// Zeichen, die niemand sieht und die trotzdem stören. Beim Kopieren aus PowerPoint kommt für einen Umbruch in der Zeile das Zeichen U+000B mit. XML
// kennt es nicht: Ein einziges davon, und PowerPoint öffnet eine Datei nicht mehr. Server und Seite räumen mit denselben Regeln auf.

// Steuerzeichen ausser Tabulator und Umbruch, halbe Zeichen und die zwei Werte, die in Unicode nie ein Zeichen sind
const UNSEEN = /[^\P{Cc}\t\n\r]|[\p{Cs}\ufffe\uffff]/gu;

/** Ein Text ohne solche Zeichen. Aus U+000B wird ein Umbruch, sonst klebten zwei Wörter aneinander. */
export const cleanText = (text) => text.replaceAll("\v", "\n").replace(UNSEEN, "");

// Ein Passwort darf jedes Zeichen haben, und niemand ändert es, ohne es zu sagen.
const AS_IS = new Set(["password"]);

/** Dasselbe für alle Texte in einem Wert aus JSON, egal wie tief. Der Wert selbst bleibt, wie er ist. */
export function cleanAll(value) {
  if (typeof value === "string") return cleanText(value);
  if (Array.isArray(value)) return value.map((inner) => cleanAll(inner));
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, AS_IS.has(name) ? inner : cleanAll(inner)]));
}

/**
 * Räumt ein Feld auf, sobald jemand etwas einfügt: document.addEventListener("input", cleanField, true). Mit true kommt es vor allen anderen dran.
 * In einem Feld mit nur einer Zeile wird aus dem Umbruch ein Abstand.
 */
export function cleanField({ target }) {
  const isLong = target.localName === "textarea";
  if (!isLong && !(target.localName === "input" && target.type === "text")) return;
  const clean = (text) => (isLong ? cleanText(text) : cleanText(text).replaceAll("\n", " "));
  const text = clean(target.value);
  if (text === target.value) return;
  const at = clean(target.value.slice(0, target.selectionStart)).length;
  target.value = text;
  target.setSelectionRange(at, at);
}
