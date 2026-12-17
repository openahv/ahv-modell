// Seiten ohne eigene Logik (Entscheidkatalog, Grenzen, Über): Texte, «Woher?» und Abbildungen.

import { buildFigures } from "./abbildungen.js";
import { start } from "./kern.js";

// Ein Link auf eine Überschrift in einem zugeklappten Abschnitt klappt ihn auf.
function openTarget() {
  const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  for (let block = target?.closest("details"); block; block = block.parentElement?.closest("details")) block.open = true;
  target?.scrollIntoView();
}

openTarget();
addEventListener("hashchange", openTarget);

start()
  .then(buildFigures)
  .catch((error) => console.error(error));
