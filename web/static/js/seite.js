// Seiten ohne eigene Logik (Entscheidkatalog, Grenzen, Über): Texte, «Woher?» und Abbildungen.

import { buildFigures } from "./abbildungen.js";
import { el, start, t } from "./kern.js";

// Ein Link auf eine Überschrift in einem zugeklappten Abschnitt klappt ihn auf.
function openTarget() {
  const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  for (let block = target?.closest("details"); block; block = block.parentElement?.closest("details")) block.open = true;
  target?.scrollIntoView();
}

openTarget();
addEventListener("hashchange", openTarget);

// Ein Knopf für alle zugeklappten Abschnitte einer Seite: alles aufklappen oder alles zuklappen.
function foldAll() {
  const blocks = [...document.querySelectorAll("main details.abschnitt")];
  if (blocks.length < 3) return;
  const button = el("button", { type: "button", class: "knopf-leise" });
  const refresh = () => {
    button.textContent = blocks.every((block) => block.open) ? t("seite.alle_zu") : t("seite.alle_auf");
  };
  button.addEventListener("click", () => {
    const open = !blocks.every((block) => block.open);
    for (const block of blocks) block.open = open;
    refresh();
  });
  for (const block of blocks) block.addEventListener("toggle", refresh);
  refresh();
  blocks[0].before(el("p", { class: "alle-zeile" }, button));
}

start()
  .then(foldAll)
  .then(buildFigures)
  .catch((error) => console.error(error));
