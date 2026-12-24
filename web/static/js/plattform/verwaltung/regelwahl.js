// Ablehnen und verbergen: Immer steht eine der sieben Regeln dahinter und ein Satz an die Person. Dass eine Meinung nicht gefällt, ist keine Regel.

import { ApiError } from "../api.js";
import { el, field, onSubmit, showError } from "../bausteine.js";
import { rulesKnown } from "../vorschlaege/worte.js";
import { sentenceFor } from "./fall-meldung.js";

/**
 * @param {(key: string, values?: object) => string} t
 * @param {{ intro: string, button: string, preset?: string | null, more?: HTMLElement | null, run: (decision: { rule: string, reason: string }) => Promise<void>, cancel: () => void, conflict?: string | null }} options
 *   more: weitere Felder. preset: die Regel, die schon gewählt ist. conflict: der Satz, wenn jemand schneller war
 * @returns {Promise<HTMLFormElement>}
 */
export async function ruleForm(t, { intro, button, preset = null, more = null, run, cancel, conflict = null }) {
  const rules = await rulesKnown();
  const reason = el("textarea", { maxlength: 1000, rows: 4 });
  const choice = ({ id, name, link }) =>
    el(
      "div",
      { class: "v-rule" },
      el(
        "label",
        { class: "p-check" },
        el("input", { type: "radio", name: "rule", value: id, checked: id === preset ? "" : null }),
        el("span", {}, name),
      ),
      el("a", { href: link, target: "_blank", rel: "noopener", "aria-label": t("regel.lesen_zu", { name }) }, t("regel.lesen")),
    );
  const form = el(
    "form",
    { class: "v-form", novalidate: "" },
    el("p", {}, intro),
    el(
      "fieldset",
      { class: "h-choices", dataset: { field: "rule" } },
      el("legend", { class: "h-label" }, t("regel.welche")),
      rules.map(choice),
      el("p", { class: "p-error", hidden: true }),
    ),
    field(t("regel.satz"), reason, { hint: t("regel.satz_hinweis"), name: "reason" }),
    more,
    el(
      "div",
      { class: "p-buttons" },
      el("button", { type: "submit", class: "p-danger" }, button),
      el("button", { type: "button", class: "knopf-leise", onclick: cancel }, t("fall.abbrechen")),
    ),
  );
  onSubmit(form, async () => {
    const rule = form.querySelector("[name=rule]:checked")?.value;
    const refuse = (name, sentence) => showError(form, new ApiError("invalid", { field: name }), sentence);
    if (!rule) return refuse("rule", t("regel.fehlt"));
    if (!reason.value.trim()) return refuse("reason", t("regel.satz_fehlt"));
    try {
      await run({ rule, reason: reason.value.trim() });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      showError(form, error, error.code === "conflict" && conflict ? conflict : (error.sentence ?? sentenceFor(t, error)));
    }
  });
  return form;
}
