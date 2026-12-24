// Menü, Konto und Fuss der Plattform als HTML, so wie web/plattform.py sie einsetzt. Für Tests ohne gebaute Seite.

import { readFileSync } from "node:fs";
import { parse } from "yaml";

const web = new URL("../../../web/", import.meta.url);
const read = (path) => readFileSync(new URL(path, web), "utf8").replaceAll("\r\n", "\n");
const TEXTS = { ...parse(read("texts/de/ui.yaml")), ...parse(read("texts/de/plattform/rahmen.yaml")) };

// Alle Seiten gibt es, alle Stufen sind offen: Zeilen mit «ohne» fallen weg, die übrigen bleiben.
function template(name) {
  return read(`templates/plattform/${name}.html`)
    .replace(/^.*<!--ohne [\w-]+-->\n/gm, "")
    .replace(/ ?<!--(?:ab|wenn) [\w-]+-->/g, "")
    .replace(/\{\{([a-z_.]+)\}\}/g, (_, key) => (key === "menue" ? '<li><a href="/">Start</a></li>' : TEXTS[key]))
    .replace(/\[\[[su] \w+\]\]/g, "Beispiel");
}

// Das Fenster «Woher?», das jede Seite hat. Ohne es beginnt kein Baustein des Rechners (kern.js).
const [ORIGIN] = /<dialog id="woher"[\s\S]*?<\/dialog>/.exec(read("templates/frame.html"));
const origin = ORIGIN.replace(/\{\{([a-z_.]+)\}\}/g, (_, key) => TEXTS[key]);

/** Der ganze Inhalt von `<body>` rund um `<main>`. */
export const bodyWith = (main) =>
  `<header class="kopf"><div class="kopf-zeile">${template("konto")}</div></header>${template("leiste")}<main id="inhalt">${main}</main>${template("fuss")}${origin}`;
