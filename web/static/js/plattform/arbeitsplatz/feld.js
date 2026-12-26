// Ein Feld mitten im Bild. Es sieht aus wie Text, bis jemand hineinklickt. Leer zeigt es die Frage, auf die es antwortet. Zahlen des Modells stehen als feste
// Marken im Satz: Man kann sie löschen und verschieben, aber nicht überschreiben.

import { cleanText } from "../zeichen.js";

const isBlock = (node) => node.localName === "div" || node.localName === "p";

/** Der Text eines Feldes, so wie er gespeichert wird: Marken in eckigen Klammern, Zeilen mit \n. */
export function readField(node) {
  let text = "";
  for (const child of node.childNodes) {
    if (child.nodeType === 3)
      text += cleanText(child.data); // was der Server ohnehin wegräumt
    else if (child.dataset?.mark) text += `[[${child.dataset.mark}]]`;
    else if (child.localName === "br") text += "\n";
    else text += (text && isBlock(child) ? "\n" : "") + readField(child); // nur in alten Browsern, die «plaintext-only» nicht kennen
  }
  return text;
}

/** Setzt die Schreibmarke ans Ende. */
export function caretToEnd(node) {
  const selection = globalThis.getSelection?.();
  if (!selection) return;
  selection.selectAllChildren(node);
  selection.collapseToEnd();
}

/** Was gerade ins Feld kommt, bei einem Ereignis «beforeinput». Ein neuer Absatz zählt als ein Zeichen. */
export const arriving = ({ data, dataTransfer, inputType }) =>
  data ?? dataTransfer?.getData("text/plain") ?? (inputType === "insertParagraph" || inputType === "insertLineBreak" ? "\n" : "");

/** Hat das, was gerade ins Feld kommt, noch Platz? Löschen geht immer. */
export function fitsIn(node, event, most) {
  const { length } = arriving(event);
  return length === 0 || readField(node).length - String(getSelection()).length + length <= most;
}

/** Bringt ein Feld auf den Stand eines neuen. Steht schon derselbe Text darin, bleibt die Schreibmarke, wo sie ist, und nur die Zahlen ändern sich. */
export function adaptField(node, wanted) {
  if (readField(node) !== readField(wanted)) {
    node.replaceChildren(...wanted.childNodes);
    if (node === document.activeElement) caretToEnd(node);
    return;
  }
  const marks = [...wanted.querySelectorAll("[data-mark]")];
  for (const [index, mark] of [...node.querySelectorAll("[data-mark]")].entries()) {
    if (mark.textContent !== marks[index].textContent) mark.textContent = marks[index].textContent;
    mark.className = marks[index].className;
  }
}

/**
 * Solange die Maustaste unten ist, darf nichts verrutschen. Sonst wäre der Knopf schon woanders, wenn sie wieder hochkommt, und der Klick ginge ins Leere.
 * Was beim Verlassen eines Feldes geschieht, wartet darum, bis der Klick da ist.
 * @returns {{ after: (run: () => void) => void, stop: () => void }} after: jetzt, oder gleich nach dem Klick
 */
export function watchPress() {
  let isDown = false;
  let waiting = [];
  function settle() {
    isDown = false;
    const runs = waiting;
    waiting = [];
    for (const run of runs) run();
  }
  const listeners = { mousedown: () => (isDown = true), mouseup: () => setTimeout(settle), dragend: settle }; // «click» folgt gleich auf «mouseup»
  for (const [name, run] of Object.entries(listeners)) document.addEventListener(name, run, true);
  globalThis.addEventListener?.("blur", settle); // die Taste kam ausserhalb des Fensters hoch
  return {
    after: (run) => (isDown ? waiting.push(run) : run()),
    stop() {
      for (const [name, run] of Object.entries(listeners)) document.removeEventListener(name, run, true);
      globalThis.removeEventListener?.("blur", settle);
      settle();
    },
  };
}

/** Fügt eine Zahl des Modells dort ein, wo die Schreibmarke zuletzt stand, oder am Ende. `range` kommt aus lastRange(). */
export function insertAt(node, range, ...nodes) {
  if (range && node.contains(range.startContainer)) {
    range.deleteContents();
    for (const one of nodes.toReversed()) range.insertNode(one);
  } else node.append(...nodes);
  const selection = globalThis.getSelection?.();
  selection?.setBaseAndExtent(nodes.at(-1), nodes.at(-1).length ?? 0, nodes.at(-1), nodes.at(-1).length ?? 0);
}

// Ältere Browser kennen «plaintext-only» nicht und werfen. Dort geht «true», readField() liest auch, was dabei entsteht.
let mode = null;
export function editable() {
  if (mode) return mode;
  const probe = document.createElement("div");
  try {
    probe.contentEditable = "plaintext-only";
    mode = "plaintext-only";
  } catch {
    mode = "true";
  }
  return mode;
}
