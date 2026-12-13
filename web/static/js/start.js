// Startseite: Abbildungen der drei Szenarien. Die Zahlen im Text setzt schon der Bau der Seite ein.

import { buildFigures } from "./abbildungen.js";
import { el, start, t } from "./kern.js";

start()
  .then(buildFigures)
  .catch((error) => {
    console.error(error);
    document.getElementById("inhalt").prepend(el("p", { class: "meldung" }, t("seite.fehler", { grund: error.message })));
  });
