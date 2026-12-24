// Fenster «Teilen». Bild, Titel und Beschreibung wandern oft einzeln weiter. Darum sagt jedes für sich, dass der Vorschlag nicht von OpenAHV ist.
// Keine fremden Knöpfe: Es wird nur kopiert.

import { copyText, el, field, openDialog } from "../bausteine.js";

/**
 * @param {(key: string, values?: object) => string} t Sätze aus vorschlag.yaml
 * @param {{ name: string, title: string, url: string }} proposal
 */
export function openShare(t, { name, title, url }) {
  const heading = t("teilen.titel", { name, titel: title });
  return openDialog(t("teilen.fenster"), [
    el("p", {}, t("teilen.so")),
    el(
      "div",
      { class: "p-card v-share" },
      el("img", { src: "/daten/recht/teilen-vorschlag.png", alt: t("teilen.bild"), width: 1200, height: 630 }),
      el("p", { class: "v-share-title" }, el("strong", {}, heading)),
      el("p", { class: "klein" }, t("teilen.beschreibung", { name })),
    ),
    // Geht das Kopieren nicht, markiert man ihn hier
    field(t("teilen.adresse"), el("input", { type: "text", readonly: true, value: url, onfocus: (event) => event.target.select() })),
    el(
      "div",
      { class: "p-buttons" },
      el("button", { type: "button", class: "knopf", onclick: () => copyText(url, t("teilen.link_kopiert")) }, t("teilen.link")),
      el(
        "button",
        {
          type: "button",
          class: "knopf-leise",
          onclick: () => copyText(t("teilen.nachricht", { titel: heading, adresse: url }), t("teilen.text_kopiert")),
        },
        t("teilen.text"),
      ),
    ),
  ]);
}
