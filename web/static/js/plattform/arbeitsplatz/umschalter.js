// Ein Umschalter, der stehen bleibt, wenn sich von aussen ändert, was gilt. Baute ihn die Seite jedes Mal neu, verlöre der gedrückte Knopf den Fokus, und wer
// mit der Tastatur arbeitet, stünde wieder am Anfang der Seite.

import { switcher } from "../bausteine.js";

/**
 * @param {[unknown, string][]} options @param {(key: unknown) => void} onChange @param {string} label
 * @returns {{ node: HTMLElement, show: (key: unknown) => void }}
 */
export function steadySwitcher(options, onChange, label) {
  const node = switcher(options, null, onChange, label);
  return {
    node,
    show(key) {
      for (const [index, [name]] of options.entries()) node.children[index].setAttribute("aria-pressed", String(name === key));
    },
  };
}
