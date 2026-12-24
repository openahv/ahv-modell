// Die zwei Einwilligungen im Wortlaut. Wer eine verlangt, zeigt genau dieses Kästchen und schickt die Fassung mit. Nie vorangekreuzt.
//
//   const consent = await consentBox("publish");
//   form.append(consent.node);
//   … { consent: { text_version: consent.text_version } }        nur, wenn consent.input.checked
//
// Ändert sich ein Text, bekommt er in konten.yaml und in server/src/konten/einwilligung.js eine neue Fassung. Ein Test vergleicht beide.

import { el } from "../bausteine.js";
import { textsOf } from "../texte.js";

/**
 * @param {"account" | "publish"} purpose
 * @returns {Promise<{ node: HTMLElement, input: HTMLInputElement, text_version: string }>}
 */
export async function consentBox(purpose) {
  const t = await textsOf("konten");
  const errorId = `einwilligung-${purpose}-fehler`;
  const input = el("input", { type: "checkbox", required: true, "aria-describedby": errorId });
  const node = el(
    "div",
    { class: "p-field", dataset: { field: "consent" } },
    el("label", { class: "p-check" }, input, el("span", {}, t(`einwilligung.${purpose}`), el("small", {}, t(`einwilligung.${purpose}_mehr`)))),
    el("p", { id: errorId, class: "p-error", hidden: true }),
  );
  return { node, input, text_version: t(`einwilligung.${purpose}_fassung`) };
}
