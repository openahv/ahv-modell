// Gleicht die Seite einem neuen Bild an, ohne anzufassen, was schon stimmt. So behält ein Feld Fokus und Schreibmarke, während sich daneben alles ändert,
// und Aufgeklapptes bleibt offen. Knöpfe im Bild tragen darum kein eigenes onclick: Ein alter Knopf könnte sonst das Falsche tun. Siehe schreiben.js.

import { adaptField } from "./feld.js";

/** Woran man einen Knoten im neuen Bild wiedererkennt: am Ort eines Feldes, an der Stelle, an der Aufgabe eines Knopfs. */
const keyOf = (node) => (node.nodeType === 1 ? (node.dataset?.key ?? node.dataset?.spot ?? node.dataset?.do ?? (node.id || null)) : null);
const fits = (node, wanted) => node.nodeType === wanted.nodeType && node.nodeName === wanted.nodeName && keyOf(node) === keyOf(wanted);

const KEPT = new Set(["open", "style"]); // Auf- und Zugeklapptes gehört der Person, Masse stehen in node.style

function sameAttributes(node, wanted) {
  for (const { name } of [...node.attributes]) if (!KEPT.has(name) && !wanted.hasAttribute(name)) node.removeAttribute(name);
  for (const { name, value } of wanted.attributes) if (!KEPT.has(name) && node.getAttribute(name) !== value) node.setAttribute(name, value);
  if (node.style && node.style.cssText !== wanted.style.cssText) node.style.cssText = wanted.style.cssText;
}

/**
 * @param {Element} node was auf der Seite steht
 * @param {Element} wanted wie es aussehen soll. Teile davon wandern auf die Seite, danach gehört er niemandem mehr
 */
export function adapt(node, wanted) {
  if (node.nodeType !== 1) {
    if (node.data !== wanted.data) node.data = wanted.data;
    return;
  }
  sameAttributes(node, wanted);
  if ((node.getAttribute("contenteditable") ?? "false") !== "false") {
    adaptField(node, wanted);
    return;
  }
  // Was jemand dazugestellt hat, steht direkt hinter seinem Nachbarn. Dort bleibt es, und es geht mit ihm.
  const isExtra = (child) => child?.dataset?.extra !== undefined;
  const drop = (child) => {
    if (isExtra(child.nextSibling)) child.nextSibling.remove();
    child.remove();
  };
  const names = new Set([...wanted.childNodes].map(keyOf));
  for (const child of [...node.childNodes]) if (!isExtra(child) && keyOf(child) !== null && !names.has(keyOf(child))) drop(child);
  const old = [...node.childNodes].filter((child) => !isExtra(child));
  const { value } = wanted; // bei einer Auswahl. Gleich ziehen ihre Einträge um, dann wüsste sie es nicht mehr
  const keyed = new Map(old.filter((child) => keyOf(child) !== null).map((child) => [keyOf(child), child]));
  const used = new Set();
  let next = node.firstChild; // hier geht es weiter
  const passed = () => {
    while (next && (used.has(next) || isExtra(next))) next = next.nextSibling;
  };
  passed();
  for (const child of [...wanted.childNodes]) {
    const key = keyOf(child);
    let match = key === null ? null : (keyed.get(key) ?? null);
    if (key === null) match = old.find((one) => !used.has(one) && fits(one, child)) ?? null;
    if (match && fits(match, child) && !used.has(match)) {
      used.add(match);
      if (match === next) passed();
      else node.insertBefore(match, next);
      adapt(match, child);
    } else {
      used.add(child);
      node.insertBefore(child, next);
    }
    passed();
  }
  for (const child of old) if (!used.has(child)) drop(child);
  if (node.localName === "select" && node.value !== value) node.value = value;
}

/** Wie adapt(), und wo der Fokus stand, steht er danach wieder. Wandert ein Teil an einen anderen Platz, verliert er ihn nämlich. */
export function adaptKeepingFocus(root, wanted) {
  const { activeElement } = document;
  const inside = activeElement !== root && root.contains(activeElement) ? activeElement : null;
  const key = inside && keyOf(inside);
  adapt(root, wanted);
  if (!inside || document.activeElement === inside) return;
  const back = root.contains(inside) ? inside : Array.from(root.querySelectorAll("[data-key], [data-do]")).find((one) => key && keyOf(one) === key);
  back?.focus({ preventScroll: true });
}
