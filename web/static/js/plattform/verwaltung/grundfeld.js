// Der Grund fürs Protokoll bei Handlungen, bei denen er fast immer derselbe ist. Zugeklappt steht da, dass es einen gibt. Wer mag, schreibt einen eigenen.

import { el, field } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { FIXED } from "./gruende.js";

const LONGEST = 200;

/**
 * @param {string} action zum Beispiel «edition.approve», wie in gruende.js
 * @returns {Promise<{ node: HTMLElement, read: () => { reason?: string } }>} read: was in den Entscheid gehört. Leer heisst, der feste Satz gilt
 */
export async function reasonField(action) {
  const t = await textsOf("verwaltung");
  const input = el("input", { maxlength: LONGEST, autocomplete: "off" });
  const fixed = t(action.endsWith(".show") ? "grund.fest_zeigen" : "grund.fest", { satz: FIXED[action] });
  const node = el(
    "details",
    { class: "v-reason" },
    el("summary", {}, t("grund.titel")),
    el("p", { class: "p-hint" }, fixed),
    field(t("grund.eigener"), input, { hint: t("grund.hinweis"), name: "reason" }),
  );
  return {
    node,
    read() {
      const reason = input.value.trim();
      return reason ? { reason } : {};
    },
  };
}
