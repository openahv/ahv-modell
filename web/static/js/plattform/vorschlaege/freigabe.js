// VORLÄUFIG (131): zeigt die Zahlen und legt sie auf Knopfdruck ab. Die endgültige Fassung rechnet im Hintergrund, eicht den Browser und vergleicht
// mit der vorigen Fassung.

import { announce, clear, el, monthsInWords, ready, showError, whoPays } from "../bausteine.js";
import { call } from "../api.js";
import { computeResult } from "./ergebnis.js";

/**
 * Rechnet eine wartende Fassung nach und zeigt sie dem Team. Die Verwaltung stellt es in den geöffneten Fall.
 * @param {HTMLElement} host
 * @param {object} item Fall in der Form Case, kind «edition», ref «K7M2QX/2»
 * @param {{ onDone?: () => void }} [options]
 */
export async function showApproval(host, item, { onDone = null } = {}) {
  const t = await ready();
  clear(host).append(el("p", { class: "p-wait", role: "status" }, t("laden.laeuft")));
  const { card, result } = await computeResult(item.details.content);
  const store = async () => {
    try {
      await call("PUT", `/admin/results/${item.ref}`, { commit: result.model.commit, basis: "0".repeat(64), calibration: [], card, result });
      await call("POST", `/admin/editions/${item.ref}`, { decision: "approve" });
      announce(t("freigabe.fertig"));
      onDone?.();
    } catch (error) {
      showError(host, error);
    }
  };
  clear(host).append(
    el("p", {}, `2050: ${monthsInWords(card.fund_months["2050"])}`),
    whoPays(card.who_pays),
    el("div", { class: "p-buttons" }, el("button", { type: "button", class: "knopf", onclick: store }, t("freigabe.knopf"))),
  );
}

/** Rechnet nach einer neuen Fassung des Modells alle öffentlichen Vorschläge nochmals. Steht in der Verwaltung unter «Zustand». */
export async function showRecompute(host) {
  const t = await ready();
  clear(host).append(el("p", { class: "p-empty" }, t("laden.leer")));
}
