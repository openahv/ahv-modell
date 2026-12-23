// VORLÄUFIG (133): zeigt die Antwort Satz für Satz, ohne Prüfer und ohne Karte zum Weiterrechnen.

import { call, stream } from "../api.js";
import { badge, clear, el, errorText, ready } from "../bausteine.js";

/**
 * Das Gespräch mit der KI. Steht auf der Seite «Fragen» und im Fenster «Hilfe».
 * @param {HTMLElement} host
 * @param {{ page?: string, spot?: string, question?: string }} [options] page: wo die Person gerade ist. question: gleich stellen
 */
export async function showQuestions(host, { page = "", question = "" } = {}) {
  const t = await ready();
  const answer = el("div", { role: "status", "aria-live": "polite" });
  const input = el("input", { type: "text", maxlength: 500, "aria-label": t("fragen.feld"), value: question });
  const ask = async (event) => {
    event?.preventDefault();
    clear(answer).append(el("p", { class: "p-wait" }, t("laden.laeuft")));
    try {
      const { permit, terms } = await call("POST", "/chat/plan", { question: input.value, page });
      const box = el("div", { class: "p-computed" }, badge("computed"));
      clear(answer).append(box);
      for await (const event_ of stream("/chat", { question: input.value, page, permit, knowledge: "beispiel", places: terms.slice(0, 1) })) {
        if (event_.type === "sentence") box.append(el("p", {}, event_.text));
        if (event_.type === "unknown") box.append(el("p", {}, t("fragen.weiss_nicht")));
      }
    } catch (error) {
      clear(answer).append(el("p", { class: "p-error" }, errorText(error)));
    }
  };
  clear(host).append(
    el(
      "form",
      { class: "p-field", onsubmit: ask },
      input,
      el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t("fragen.knopf"))),
    ),
    answer,
  );
  if (question) await ask();
}
