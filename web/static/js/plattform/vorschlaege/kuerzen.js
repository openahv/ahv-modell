// Kürzt auf dem Handy einen langen Titel und eine lange Zusammenfassung, damit Wirkung und Last auf dem ersten Bildschirm bleiben. Wie viele Zeilen stehen
// bleiben, sagt das CSS (v-cut), bei allen Vorschlägen gleich viele. Der ganze Text bleibt im Dokument, ein Vorleseprogramm liest ihn immer ganz.

import { el } from "../bausteine.js";

/**
 * @param {HTMLElement} node was gekürzt wird
 * @param {string} label «… mehr», dahinter unsichtbar wovon
 * @param {(button: HTMLElement) => void} add setzt den Knopf an seinen Platz
 */
export function shorten(node, [label, about], add) {
  const button = el(
    "button",
    { type: "button", class: "p-link v-more v-screen", hidden: true },
    label,
    el("span", { class: "nur-vorlesen" }, ` ${about}`),
  );
  node.classList.add("v-cut");
  add(button);
  // Unterlängen ragen auch bei kurzem Text etwas hinaus. Eine ganze Zeile zu viel ist bei zwei und bei drei Zeilen mehr als ein Viertel
  const watch = new ResizeObserver(() => {
    button.hidden = node.scrollHeight <= node.clientHeight * 1.25;
  });
  watch.observe(node);
  button.addEventListener("click", () => {
    watch.disconnect();
    node.classList.remove("v-cut");
    button.remove();
    node.tabIndex = -1;
    node.focus(); // sonst verlöre die Tastatur ihren Platz
  });
}
