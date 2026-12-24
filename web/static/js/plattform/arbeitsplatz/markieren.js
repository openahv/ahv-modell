// Neben einem markierten Satz erscheint der Knopf «Notiz dazu». Ohne Maus führt derselbe Weg über die Liste der Notizen, sie kennt den markierten Satz auch.

import { el, icon } from "../bausteine.js";

export const CALM = 250; // Millisekunden, bis der Knopf kommt. So blinkt er nicht, während jemand noch zieht
const FEWEST = 3; // Zeichen

/**
 * @param {{ label: string, root: () => Element | null, isBusy?: () => boolean, onPick: (range: Range) => void }} setup root: nur, was darin markiert ist.
 *   isBusy: Dann erscheint kein Knopf
 * @returns {{ hide: () => void, stop: () => void }}
 */
export function offerNote({ label, root, isBusy = () => false, onPick }) {
  let timer = null;
  const button = el("button", { type: "button", class: "n-bubble", dataset: { extra: "" } }, icon("note", 16), label);
  button.addEventListener("mousedown", (event) => event.preventDefault()); // der Satz bleibt markiert
  button.addEventListener("click", () => {
    const range = rangeNow();
    button.remove();
    if (range) onPick(range);
  });

  function rangeNow() {
    const selection = getSelection();
    if (!selection?.rangeCount || String(selection).trim().length < FEWEST) return null;
    const range = selection.getRangeAt(0);
    const node = range.commonAncestorContainer;
    const isField = (node.parentElement ?? node).closest?.("input, textarea, [contenteditable]");
    return root()?.contains(node) && !isField ? range : null;
  }
  function look() {
    const range = isBusy() ? null : rangeNow();
    if (range === null) {
      button.remove();
      return;
    }
    const { bottom, left } = range.getBoundingClientRect();
    document.body.append(button);
    button.style.top = `${bottom + scrollY + 8}px`;
    button.style.left = `${Math.max(8, Math.min(left, innerWidth - 150)) + scrollX}px`;
  }
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(look, CALM);
  };
  document.addEventListener("selectionchange", later);
  return {
    hide: () => button.remove(),
    stop() {
      clearTimeout(timer);
      button.remove();
      document.removeEventListener("selectionchange", later);
    },
  };
}
