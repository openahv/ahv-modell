// VORLÄUFIG (129): fragt nur nach dem Code der App. Die endgültige Fassung bietet zuerst den Passkey an.

import { call } from "../api.js";
import { clearErrors, el, field, openDialog, ready, showError } from "../bausteine.js";

/**
 * Lässt die Person nochmals zeigen, dass sie es ist. api.js ruft es auf, wenn der Server «fresh_factor_needed» sagt.
 * @returns {Promise<boolean>} false: Die Person hat abgebrochen
 */
export async function freshFactor() {
  const t = await ready();
  return new Promise((resolve) => {
    let done = false;
    const code = el("input", { inputmode: "numeric", autocomplete: "one-time-code", maxlength: 6 });
    const send = async (event) => {
      event.preventDefault();
      clearErrors(form);
      try {
        await call("POST", "/session/refresh", { code: code.value.trim() });
        done = true;
        dialog.close();
      } catch (error) {
        showError(form, error);
      }
    };
    const form = el(
      "form",
      { onsubmit: send },
      field(t("frisch.code"), code, { name: "code" }),
      el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t("frisch.weiter"))),
    );
    const dialog = openDialog(t("fehler.fresh_factor_needed"), form, { keep: true, onClose: () => resolve(done) });
    code.focus();
  });
}
