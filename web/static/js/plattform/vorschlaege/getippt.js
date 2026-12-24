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

/**
 * Umrandet alle getippten Zahlen in einem Teil der Seite. Nochmals gerufen, ändert es nichts.
 * @param {string} title was die Umrandung heisst
 * @returns {number} wie viele es jetzt sind
 */
export function markTyped(root, title) {
  const walker = document.createTreeWalker(root, TEXT);
  const nodes = [];
  while (walker.nextNode())
    if (!walker.currentNode.parentElement.closest(".r-number, .v-typed, button, a, svg, [data-ours]")) nodes.push(walker.currentNode);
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
