// Seiten ohne eigene Logik (Entscheidkatalog, Grenzen, Über): Texte, «Woher?» und Abbildungen.

import { buildFigures } from "./abbildungen.js";
import { start } from "./kern.js";

start()
  .then(buildFigures)
  .catch((error) => console.error(error));
