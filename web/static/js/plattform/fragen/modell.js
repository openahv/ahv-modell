// Was Antworten von der heutigen Seite brauchen: ihre Sätze, die Läufe des Modells und das Fenster «Woher?». Auf den Seiten mit Zahlen ist das schon da. Die
// Seiten der Plattform laden es erst hier, wenn jemand eine Zahl anklickt oder etwas rechnen lässt.

import { laeufe, openWoher, start } from "../../kern.js";
import { announce, el } from "../bausteine.js";
import { loadData } from "../daten.js";

let starting = null;

/** Lädt, was kern.js braucht. Danach gehen t(), laeufe und openWoher() auch auf einer Seite der Plattform. */
export function loadSite() {
  if (laeufe) return Promise.resolve();
  if (!starting) {
    // Ohne Netz merkt sich kern.js den Fehler. Darum holt loadData() die Dateien zuerst, dort hilft ein zweiter Versuch.
    starting = Promise.all(["texte", "laeufe", "stand", "annahmen"].map(loadData)).then(start);
    starting.catch(() => {
      starting = null;
    });
  }
  return starting;
}

/** Eine Zahl aus dem Modell. Ein Klick zeigt, woher sie stammt. */
export function number(t, [label, origin]) {
  const show = async () => {
    if (laeufe) return; // dann hört kern.js auf den Klick
    try {
      await loadSite();
      await openWoher(origin);
    } catch (error) {
      console.error(error);
      announce(t("fragen.laedt_nicht"));
    }
  };
  return el("button", { type: "button", class: "zahl", title: t("fragen.woher"), dataset: { woher: origin }, onclick: show }, label);
}
