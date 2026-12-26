// Die Frage nach den Interessen, für alle dieselbe: fünf Gruppen wie bei den Mitgliedern des Parlaments (Art. 11 ParlG), dazu Partei, Kandidatur und Geld.
// Drei Jahre zurück. Wer nichts hat, sagt auch das ausdrücklich. Die Namen der Gruppen stehen in konten.yaml unter «interessen.gruppe».

import { el, field, switcher } from "../bausteine.js";
import { linkButton, quietButton } from "./teile.js";

export const GROUPS = ["job", "board", "federal_expert", "interest_group", "federal_commission", "party", "candidacy", "funding"];

/** Eine Angabe in Worten, zum Beispiel «Beispiel-Verein, Vorstand, ehrenamtlich, bis 2026». */
export const interestInWords = (t, { organisation, role, paid, until }) =>
  [organisation, role, t(paid ? "interessen.bezahlt" : "interessen.ehrenamtlich"), until ? t("interessen.bis", { jahr: until }) : ""]
    .filter(Boolean)
    .join(", ");

/**
 * Die Frage mit Ja und Nein und, bei Ja, einer Liste zum Ausfüllen.
 * @param {(key: string, values?: object) => string} t
 * @param {object[] | null} given Form Interest. null heisst noch nicht beantwortet
 * @returns {{ node: HTMLElement, read: () => object[] | null }}
 */
export function interestsQuestion(t, given) {
  let answer = given === null ? null : given.length ? "yes" : "no";
  const rows = new Set();
  const list = el("div", {});
  const more = quietButton(t("interessen.noch_eine"), () => addRow().focus());
  const details = el("div", {}, list, more);

  function addRow(entry = {}) {
    const group = el(
      "select",
      {},
      GROUPS.map((name) => el("option", { value: name, selected: name === entry.group }, t(`gruppe.${name}`))),
    );
    const organisation = el("input", { maxlength: 120, value: entry.organisation ?? "" });
    const role = el("input", { maxlength: 120, required: true, value: entry.role ?? "" });
    // Ein vergessener Haken stünde öffentlich als «ehrenamtlich» da. Darum wählt die Person eines von beiden
    const answers = { "": "waehlen", yes: "bezahlt", no: "ehrenamtlich" };
    const paid = el(
      "select",
      { required: true },
      Object.entries(answers).map(([value, name]) => el("option", { value }, t(`interessen.${name}`))),
    );
    paid.value = entry.paid === undefined ? "" : entry.paid ? "yes" : "no";
    const until = el("input", { inputmode: "numeric", pattern: "[0-9]{4}", maxlength: 4, value: entry.until ?? "" });
    const node = el(
      "fieldset",
      { class: "p-card p-interest" },
      el("legend", { class: "p-only-read" }, t("interessen.eine")),
      field(t("interessen.art"), group),
      field(t("interessen.organisation"), organisation),
      field(t("interessen.rolle"), role, { hint: t("interessen.rolle_hinweis") }),
      field(t("interessen.ist_bezahlt"), paid),
      field(t("interessen.beendet"), until, { hint: t("interessen.beendet_hinweis") }),
      linkButton(t("interessen.entfernen"), () => {
        rows.delete(row);
        node.remove();
        more.focus();
      }),
    );
    const row = {
      read: () => ({
        group: group.value,
        organisation: organisation.value.trim(),
        role: role.value.trim(),
        paid: paid.value === "yes",
        until: until.value.trim() || null,
      }),
    };
    rows.add(row);
    list.append(node);
    return group;
  }
  for (const entry of given ?? []) addRow(entry);
  const choose = (value) => {
    answer = value;
    details.hidden = value !== "yes";
    if (value === "yes" && rows.size === 0) addRow();
    // Unsichtbare Pflichtfelder liessen das Formular ohne ein Wort stehen
    for (const box of list.querySelectorAll("input, select")) box.disabled = value !== "yes";
  };
  const node = el(
    "div",
    { class: "p-field", dataset: { field: "interests" } },
    el("p", { class: "p-label" }, t("interessen.frage")),
    el("p", { class: "p-hint" }, t("interessen.hinweis")),
    switcher(
      [
        ["yes", t("interessen.ja")],
        ["no", t("interessen.nein")],
      ],
      answer,
      choose,
      t("interessen.frage"),
    ),
    details,
    el("p", { class: "p-error", hidden: true }),
  );
  if (answer === null) details.hidden = true;
  else choose(answer);
  return { node, read: () => (answer === null ? null : answer === "no" ? [] : [...rows].map((row) => row.read())) };
}
