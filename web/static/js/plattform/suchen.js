// Das Fenster «Suchen» im Kopf: Mit der Plattform versteht es ganze Fragen und zeigt dieselben Treffer wie die Seite «Fragen» (fragen/suche.js).
//
// Fenster, Pfeiltasten und Schliessen gehören ../kopf.js. Das ist ein Skript der heutigen Seite, es läuft auch ohne Plattform und weiss darum nichts von
// ihr. Dieses hier hört einen Schritt früher zu (dritter Wert «true») und beantwortet Öffnen und Tippen selbst. So gibt es nie zwei Trefferlisten, und
// der alte Suchindex lädt gar nicht erst.

import { loadJson } from "../kern.js";

const byId = (id) => document.getElementById(id);
const dialog = byId("suche");
const field = byId("suche-feld");

async function show() {
  try {
    const { showHits } = await import("./fragen/suche.js"); // lädt erst, wenn es jemand braucht
    await showHits(byId("suche-treffer"), byId("suche-stand"), field.value.trim());
  } catch (error) {
    console.error(error);
    byId("suche-stand").textContent = (await loadJson("texte"))["suche.fehler"];
  }
}

// Dieselben Tasten wie in kopf.js: «/», wenn gerade niemand schreibt, oder Strg und K.
const writes = (target) => target.closest("input, textarea, select, [contenteditable]") !== null;
const isShortcut = (event) =>
  !event.altKey && ((event.key === "/" && !writes(event.target)) || (event.key === "k" && (event.ctrlKey || event.metaKey)));

function open(event) {
  event.preventDefault();
  event.stopPropagation();
  if (dialog.open) return;
  dialog.showModal();
  field.select();
  show();
}

document.addEventListener("click", (event) => event.target.closest("#suche-auf") && open(event), true);
document.addEventListener("keydown", (event) => isShortcut(event) && open(event), true);
dialog.addEventListener(
  "input",
  (event) => {
    event.stopPropagation();
    show();
  },
  true,
);
