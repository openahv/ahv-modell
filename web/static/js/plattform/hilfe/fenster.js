// VORLÄUFIG (134): drei Wege ohne Bilder und ohne «Meine Meldungen».

import { call } from "../api.js";
import { clear, clearErrors, el, field, openPanel, ready, showError } from "../bausteine.js";
import { showQuestions } from "../fragen/ansicht.js";

const newKey = () => crypto.randomUUID().replaceAll("-", "");

/**
 * Öffnet das Fenster «Hilfe» am rechten Rand.
 * @param {"start" | "ask" | "report" | "feedback"} [what] ask: die KI fragen. report: etwas stimmt nicht. feedback: Idee, Lob oder Kritik
 * @param {string} [spot] worum es geht, zum Beispiel «grafik:wer-bezahlt-die-ahv» oder «vorschlag:K7M2QX/2». Nie ein geheimer Link
 */
export async function openHelp(what = "start", spot = "") {
  const t = await ready();
  const back = () => openHelp("start", spot);
  if (what === "ask") {
    const host = el("div", {});
    openPanel(t("hilfe.fragen"), host, { back });
    await showQuestions(host, { page: document.body.dataset.page ?? "", spot });
    return;
  }
  if (what === "report" || what === "feedback") {
    const body = el("textarea", { maxlength: 4000, required: true });
    const key = newKey(); // bleibt gleich, wenn man nochmals sendet. So entsteht nie eine zweite Meldung
    const send = async (event) => {
      event.preventDefault();
      clearErrors(form);
      try {
        const ticket = await call("POST", "/tickets", {
          client_key: key,
          kind: what === "report" ? "broken" : "feedback",
          subject: spot,
          body: body.value,
          context: { page: document.body.dataset.page ?? "" },
        });
        clear(form).append(el("p", {}, t("hilfe.danke", { kennung: ticket.code })));
      } catch (error) {
        showError(form, error);
      }
    };
    const form = el(
      "form",
      { onsubmit: send },
      field(t("hilfe.was"), body, { name: "body" }),
      el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t("hilfe.senden"))),
    );
    openPanel(t(what === "report" ? "hilfe.melden" : "hilfe.rueckmeldung"), form, { back });
    return;
  }
  const way = (name, target) => el("li", {}, el("button", { type: "button", class: "p-link", onclick: () => openHelp(target, spot) }, t(name)));
  openPanel(t("hilfe.titel"), el("ul", {}, way("hilfe.fragen", "ask"), way("hilfe.melden", "report"), way("hilfe.rueckmeldung", "feedback")));
}
