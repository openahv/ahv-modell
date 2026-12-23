// Leiste der Vorschau, ganz oben auf jeder Seite. Es gibt sie nur mit «plattform: vorschau». Hier wählt man, als wer man die Seite ansieht und welche
// Störung gerade gespielt wird. Danach lädt die Seite neu.

import { el } from "../kern.js";
import { preview } from "./attrappe.js";
import { ACCOUNTS } from "./beispiele.js";
import { ready } from "./bausteine.js";

const TROUBLES = ["offline", "paused", "too_many", "unavailable"];

const t = await ready();
const choice = (label, options, value, change) => {
  const choose = () => {
    change(select.value);
    location.reload();
  };
  const select = el(
    "select",
    { onchange: choose },
    options.map(([key, text]) => el("option", { value: key, selected: key === value }, text)),
  );
  return el("label", {}, label, select);
};
const reset = () => {
  preview.reset();
  location.reload();
};

document.body.prepend(
  el(
    "aside",
    { class: "p-preview", "aria-label": t("vorschau.titel") },
    el(
      "div",
      { class: "breite" },
      el("p", {}, t("vorschau.band")),
      choice(t("vorschau.sein"), [["", t("vorschau.besuch")], ...ACCOUNTS.map(({ id, name, what }) => [id, `${name}, ${what}`])], preview.who, (id) =>
        preview.be(id),
      ),
      choice(t("vorschau.stoerung"), [["", t("vorschau.keine")], ...TROUBLES.map((code) => [code, t(`vorschau.${code}`)])], preview.trouble, (code) =>
        preview.break(code),
      ),
      el("button", { type: "button", onclick: reset }, t("vorschau.neu")),
    ),
  ),
);
