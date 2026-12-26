// Die Spalte rechts: Notizen, Verlauf und Gelesenes stehen neben der Arbeit und decken sie nicht zu. Fehlt dafür der Platz, zum Beispiel auf dem Handy,
// ist es das gewöhnliche Fenster rechts.

import { clear, closePanel, el, icon, openPanel } from "../bausteine.js";

const WIDE = "(min-width: 62rem)"; // wie in css/plattform/arbeitsplatz.css

/**
 * @param {{ t: Function, node: HTMLElement }} setup node: der leere Platz neben der Arbeit
 * @returns {{ open: (title: string, content: Node, more?: { onClose?: () => void }) => void, close: () => void, uncover: () => void, setBase: (base: Base |
 *   null) => void, isBase: boolean, openBase: () => void }} uncover: macht die Arbeit wieder frei, falls die Spalte darüber liegt
 * @typedef {{ title: string, content: Node, wide: string }} Base was dasteht, solange nichts anderes offen ist, zum Beispiel «Warum so?» neben den Reglern.
 *   wide: ab welcher Breite es daneben Platz hat. Darunter geht es mit openBase() darüber auf
 */
export function createColumn({ t, node }) {
  let current = null; // { onClose, isOver, caller }
  let base = null;
  let watched = null; // MediaQueryList zu base.wide
  const isWide = () => globalThis.matchMedia?.(base?.wide ?? WIDE).matches === true;

  function showBase() {
    if (current !== null) return;
    clear(node);
    node.hidden = base === null || !isWide();
    if (node.hidden) return;
    node.append(el("div", { class: "a-column-head" }, el("h2", {}, base.title)), el("div", { class: "a-column-body" }, base.content));
  }

  function done() {
    const { onClose, caller } = current;
    current = null;
    onClose();
    showBase();
    return caller;
  }
  function close() {
    if (current === null) return;
    if (current.isOver) closePanel();
    else done()?.focus?.();
  }

  node.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    close();
  });

  return {
    open(title, content, { onClose = () => {} } = {}) {
      const caller = current && !current.isOver ? current.caller : document.activeElement;
      if (current?.isOver) closePanel();
      else if (current) done();
      const isOver = !isWide();
      current = { onClose, isOver, caller };
      if (isOver) {
        openPanel(title, content, { onClose: () => current?.isOver && done() });
        return;
      }
      const heading = el("h2", { tabindex: -1 }, title);
      node.hidden = false;
      clear(node).append(
        el(
          "div",
          { class: "a-column-head" },
          heading,
          el(
            "button",
            { type: "button", class: "a-icon", "aria-label": t("spalte.schliessen"), title: t("spalte.schliessen"), onclick: close },
            icon("cross", 18),
          ),
        ),
        el("div", { class: "a-column-body" }, content),
      );
      heading.focus({ preventScroll: true });
    },
    close,
    uncover() {
      if (current?.isOver) closePanel();
    },
    setBase(next) {
      const hasSameContent = base !== null && next !== null && base.content === next.content;
      if (hasSameContent && base.title === next.title) return;
      if (base?.wide !== next?.wide) {
        watched?.removeEventListener("change", showBase);
        watched = next ? (globalThis.matchMedia?.(next.wide) ?? null) : null;
        watched?.addEventListener("change", showBase);
      }
      base = next;
      const heading = current === null && hasSameContent ? node.querySelector("h2") : null;
      if (heading) heading.textContent = next.title;
      else showBase();
    },
    /** Steht gerade der feste Inhalt da, zum Beispiel «Warum so?»? */
    get isBase() {
      return current === null && !node.hidden;
    },
    openBase() {
      if (base === null || isWide()) return;
      const { content } = base;
      const home = content.parentNode;
      this.open(base.title, content, { onClose: () => home?.append(content) });
    },
  };
}
