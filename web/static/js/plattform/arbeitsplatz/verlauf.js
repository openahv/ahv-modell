// Frühere Stände eines Dokuments, in der Spalte rechts. Ansehen ändert nichts. Wer einen Stand holt, macht ihn zum jetzigen, und der jetzige liegt danach selbst
// im Verlauf. Einen Namen gibt, wer etwas wiederfinden will: Benannte Stände bleiben, von den anderen fallen die ältesten mit der Zeit weg.

import { announce, el, field, icon, onSubmit, openDialog, patiently, showError } from "../bausteine.js";
import { formatDay, formatMoment } from "../zahlen.js";
import { isAccountFull, reasonOf } from "./lage.js";

const DAY = 86_400_000;
const MOST_LETTERS = 80; // so lang darf ein Name sein

/** «heute, 16.41 Uhr», «gestern, 9.05 Uhr» oder das Datum. */
export function dayInWords(t, time, now = Date.now()) {
  const day = formatDay(time);
  const clock = formatMoment(time).slice(day.length + 2);
  if (day === formatDay(new Date(now).toISOString())) return t("wann.heute", { uhr: clock });
  if (day === formatDay(new Date(now - DAY).toISOString())) return t("wann.gestern", { uhr: clock });
  return day;
}

/** Dasselbe, nur steht auch bei einem Datum die Uhrzeit. */
export function momentInWords(t, time, now = Date.now()) {
  const words = dayInWords(t, time, now);
  return words === formatDay(time) ? formatMoment(time) : words;
}

/** Fragt nach einem Namen. `revision` null meint den jetzigen Stand. */
export function askName({ t, draft, revision = null, name = "", onDone }) {
  const input = el("input", { type: "text", maxlength: MOST_LETTERS, value: name, autocomplete: "off" });
  const form = el(
    "form",
    {},
    field(t("verlauf.name"), input, { hint: t("verlauf.name_hinweis"), name: "name" }),
    el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t("verlauf.festhalten"))),
  );
  onSubmit(form, async () => {
    const wanted = input.value.trim();
    try {
      await draft.name(wanted, revision);
    } catch (error) {
      if (!isAccountFull(error)) throw error;
      showError(form, error, reasonOf(t, error));
      return;
    }
    dialog.close();
    announce(wanted ? t("verlauf.benannt", { name: wanted }) : t("verlauf.festgehalten"));
    onDone?.(wanted);
  });
  const dialog = openDialog(t("verlauf.name_titel"), form, { keep: true });
  input.focus();
}

/**
 * Öffnet den Verlauf.
 * @param {{ t: Function, draft: object, column: object, onLook: (state: { revision: number, name: string, created_at: string }) => void, onClose?: () => void }} setup
 * @returns {{ refresh: () => void, mark: (revision: number | null) => void }} mark: diesen Stand sieht sich jemand gerade an
 */
export function showHistory({ t, draft, column, onLook, onClose = () => {} }) {
  const list = el("div", {});
  const row = (state) =>
    el(
      "li",
      {},
      el(
        "button",
        { type: "button", dataset: { revision: state.revision }, onclick: () => onLook(state) },
        icon(state.name ? "star" : "clock", 16),
        el(
          "span",
          {},
          state.name ? el("b", {}, state.name) : null,
          el("span", { class: state.name ? "p-hint" : null }, momentInWords(t, state.created_at)),
        ),
      ),
    );
  const load = async () => (draft.revision === 0 ? [] : draft.states());
  const refresh = () =>
    patiently(list, load, (states) => (states.length ? el("ul", { class: "a-states" }, states.map(row)) : null), {
      empty: el("p", { class: "p-empty" }, t("verlauf.leer")),
    });
  column.open(
    t("kopf.verlauf"),
    el(
      "div",
      {},
      el("p", { class: "p-hint" }, t("verlauf.erklaerung")),
      draft.state.readOnly
        ? null
        : el(
            "div",
            { class: "p-buttons" },
            el(
              "button",
              { type: "button", class: "knopf-leise p-small", onclick: () => askName({ t, draft, onDone: refresh }) },
              t("verlauf.jetzigen_benennen"),
            ),
          ),
      list,
    ),
    { onClose },
  );
  refresh();
  const mark = (revision) => {
    for (const button of list.querySelectorAll("[data-revision]"))
      if (button.dataset.revision === String(revision)) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
  };
  return { refresh, mark };
}

/**
 * Das Band über einem früheren Stand.
 * @param {{ t: Function, draft: object, state: object, onBack: () => void, onTaken: () => void }} setup
 */
export function pastBand({ t, draft, state, onBack, onTaken }) {
  const when = momentInWords(t, state.created_at);
  const problem = el("div", {});
  const take = el("button", { type: "button", class: "knopf p-small" }, t("verlauf.holen"));
  take.addEventListener("click", async () => {
    if (take.getAttribute("aria-disabled") === "true") return;
    take.setAttribute("aria-disabled", "true");
    try {
      await draft.restore(state.revision);
      onTaken();
    } catch (error) {
      take.removeAttribute("aria-disabled");
      showError(problem, error, reasonOf(t, error));
    }
  });
  const name = () => askName({ t, draft, revision: state.revision, name: state.name, onDone: (now) => Object.assign(state, { name: now }) });
  return el(
    "div",
    { class: "a-past", role: "region", "aria-label": t("verlauf.stand_von", { wann: when }) },
    el("p", { tabindex: -1 }, el("b", {}, t("verlauf.stand_von", { wann: when })), state.name ? `, «${state.name}»` : null),
    el(
      "div",
      { class: "a-actions" },
      draft.state.readOnly ? null : take,
      el("button", { type: "button", class: "knopf-leise p-small", onclick: onBack }, t("verlauf.zum_jetzigen")),
      draft.state.readOnly
        ? null
        : el("button", { type: "button", class: "p-link", onclick: name }, t(state.name ? "verlauf.umbenennen" : "verlauf.name_titel")),
    ),
    problem,
  );
}
