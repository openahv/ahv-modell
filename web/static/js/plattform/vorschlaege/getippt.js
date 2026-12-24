// Zahlen, die jemand selbst getippt hat. Das Team soll sie beim Lesen sehen, denn für sie steht das Modell nicht ein. Zahlen des Modells stehen in eigenen
// Kästchen («r-number») und bleiben, wie sie sind.

import { el } from "../bausteine.js";

// Eine Jahreszahl und eine Fundstelle («Art. 33ter», «S. 12», «Abs. 2») behaupten nichts.
const NUMBER =
  /\d[\d’'.,]*(?:\s?(?:%|Prozent(?:punkte?n?)?|Mia\.?|Mrd\.?|Mio\.?|Milliarden?|Millionen?|Franken|Fr\.|Monate?n?|Jahre?n?|Punkte?n?))?/g;
const HARMLESS = /(?:Art|Abs|Ziff|Bst|S|Seite|Kap|Nr|Tab|Abb|Fassung)\.?\s*$/;
const TEXT = 4; // NodeFilter.SHOW_TEXT
const isYear = (text) => /^(?:19|20|21)\d\d[.,]?$/.test(text);

/** Die getippten Zahlen in einem Text: [Anfang, Ende]. */
export function typedNumbers(text) {
  return Array.from(text.matchAll(NUMBER))
    .filter(({ 0: found, index }) => !isYear(found) && !HARMLESS.test(text.slice(0, index)) && !/[A-Za-zÄÖÜäöü]$/.test(text.slice(0, index)))
    .map(({ 0: found, index }) => [index, index + found.replace(/[.,]$/, "").length]);
}

// Was die Person nicht als Satz schreibt: Kennungen, Verweise, Einstellungen. Alles andere zählt, auch was der Inhalt erst später dazubekommt.
const NO_WORDS = new Set(["id", "ref", "url", "at", "kind", "step", "levers", "settings", "written_for", "model", "tests", "format"]);

/** Jeder Satz der Person in einer Fassung, ohne die Marken für Zahlen des Modells. */
export function personTexts({ title, summary, change_note, content }) {
  const found = [title, summary, change_note];
  const collect = (value) => {
    if (typeof value === "string") found.push(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") for (const [key, inner] of Object.entries(value)) if (!NO_WORDS.has(key)) collect(inner);
  };
  collect(content);
  return [...new Set(found.filter(Boolean).map((text) => squeeze(text.replace(/\[\[[^\]]*\]\]/g, "\u0000"))))].filter(Boolean);
}
const squeeze = (text) => text.replace(/\s+/g, " ").trim();

/** Wie viele getippte Zahlen in diesen Sätzen stehen. */
export const countTyped = (texts) => texts.reduce((sum, text) => sum + typedNumbers(text).length, 0);

/**
 * Umrandet die getippten Zahlen in einem Teil der Seite. Unsere eigenen Sätze daneben bleiben, wie sie sind. Nochmals gerufen, ändert es nichts.
 * @param {string[]} texts aus personTexts()
 * @param {string} title was die Umrandung heisst
 * @returns {number} wie viele es jetzt sind
 */
export function markTyped(root, texts, title) {
  const walker = document.createTreeWalker(root, TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const said = squeeze(node.data);
    if (/\d/.test(said) && !node.parentElement.closest(".r-number, .v-typed, svg") && texts.some((text) => text.includes(said))) nodes.push(node);
  }
  for (const node of nodes) {
    let rest = node;
    let done = 0;
    for (const [from, to] of typedNumbers(node.data)) {
      const number = rest.splitText(from - done);
      rest = number.splitText(to - from);
      done = to;
      number.replaceWith(el("mark", { class: "v-typed", title }, number.data));
    }
  }
  return root.querySelectorAll(".v-typed").length;
}
