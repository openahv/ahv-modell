// Eigene Grafiken und Vorträge als Datei auf das Gerät.

import { announce } from "../bausteine.js";
import { saveFile } from "./zeichnen.js";

/** Eine Adresse dieser Seite, wie sie in einem Bild steht: ohne «https://». */
export const siteAddress = (path) => location.origin.replace(/^https?:\/\//, "") + path;

/** Ein Dateiname aus einem Titel. */
export const fileName = (title, fallback) =>
  title
    .toLowerCase()
    .replace(/[äöüéèàç]/g, (sign) => ({ ä: "ae", ö: "oe", ü: "ue", é: "e", è: "e", à: "a", ç: "c" })[sign])
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || fallback;

/**
 * Speichert einen Vortrag für PowerPoint. Das Werkzeug dafür wiegt eine halbe MB und lädt erst hier.
 * @param {object[]} pages aus composeDeck()
 * @param {{ t: Function, words: Function, title: string, author: string, withNotes?: boolean }} about t: Werkstatt. words: Grafiken
 */
export async function saveDeck(pages, { t, words, title, author, withNotes = false }) {
  announce(t("datei_pp.laeuft"));
  try {
    const { deckFile } = await import("./powerpoint.js");
    const file = await deckFile(pages, { t: words, title: title || t("ohne_titel"), author, withNotes });
    saveFile(file, `${fileName(title, t("datei_vortrag"))}.pptx`);
    announce(t("nehmen.fertig"));
  } catch (error) {
    globalThis.reportError?.(error);
    announce(t("nehmen.ging_nicht"));
  }
}
