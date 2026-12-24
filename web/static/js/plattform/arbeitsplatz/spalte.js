// Die Spalte rechts: Notizen, Verlauf und Gelesenes stehen neben der Arbeit und decken sie nicht zu. Fehlt dafür der Platz, zum Beispiel auf dem Handy,
// ist es das gewöhnliche Fenster rechts.

import { clear, closePanel, el, icon, openPanel } from "../bausteine.js";

const WIDE = "(min-width: 62rem)"; // wie in css/plattform/arbeitsplatz.css

/**
 * @param {{ t: Function, node: HTMLElement }} setup node: der leere Platz neben der Arbeit
 * @returns {{ open: (title: string, content: Node, more?: { onClose?: () => void }) => void, close: () => void, uncover: () => void }}
 *   uncover: macht die Arbeit wieder frei, falls die Spalte darüber liegt
 */
export function createColumn({ t, node }) {
  let current = null; // { onClose, isOver, caller }

  function done() {
    const { onClose, caller } = current;
    current = null;
    clear(node);
    node.hidden = true;
    onClose();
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
      const isOver = globalThis.matchMedia?.(WIDE).matches !== true;
      current = { onClose, isOver, caller };
      if (isOver) {
        openPanel(title, content, { onClose: () => current?.isOver && done() });
        return;
      }
      const heading = el("h2", { tabindex: -1 }, title);
      node.hidden = false;
      node.append(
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
  };
}
