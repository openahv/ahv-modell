// Die Mail-Adresse zu einer Meldung mit sechs Ziffern bestätigen. Steht in der Quittung und auf der Seite der Meldung.

import { ApiError, call } from "../api.js";
import { el, field, onSubmit, showError } from "../bausteine.js";

/**
 * @param {(key: string, values?: object) => string} t
 * @param {{ code: string, secret: string }} ticket Kennung und Schlüssel der Meldung
 * @returns {HTMLFormElement}
 */
export function codeForm(t, { code, secret }) {
  const input = el("input", { inputmode: "numeric", autocomplete: "one-time-code", maxlength: 12, class: "h-digits" });
  const form = el(
    "form",
    { class: "hinweis", novalidate: "" },
    el("p", {}, el("strong", {}, t("mailcode.titel")), ` ${t("mailcode.wozu")}`),
    field(t("mailcode.feld"), input, { hint: t("mailcode.hinweis"), name: "code" }),
    el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t("mailcode.knopf"))),
  );
  onSubmit(form, async () => {
    const digits = input.value.replace(/\s/g, "");
    if (!/^\d{6}$/.test(digits)) return showError(form, new ApiError("invalid", { field: "code" }), t("mailcode.sechs"));
    try {
      await call("POST", `/tickets/${code}/email`, { secret, code: digits });
    } catch (error) {
      if (error.code !== "code_wrong") throw error;
      return showError(form, error, t("mailcode.falsch"));
    }
    const done = el("p", { role: "status", tabindex: -1 }, t("mailcode.fertig"));
    form.replaceChildren(done);
    done.focus();
  });
  return form;
}
