// Fenster zum Auswählen: eine Reihe für eine eigene Grafik oder eine ganze Faktengrafik für eine Folie. Mit Suche und nach Themen geordnet.

import { clear, el, openDialog } from "../bausteine.js";
import { loadData } from "../daten.js";

const wordsIn = (text) => text.toLowerCase().split(/\s+/).filter(Boolean);
const fits = (text, words) => words.every((word) => text.toLowerCase().includes(word));

/**
 * @param {string} title
 * @param {{ group: string, name: string, more: string, search: string, value: any, isOff?: boolean }[]} entries
 * @returns {Promise<any>} null, wenn die Person das Fenster schliesst
 */
function choose(t, title, entries, { hint = "" } = {}) {
  return new Promise((resolve) => {
    let answer = null;
    const input = el("input", { type: "search", "aria-label": t("wahl.suchen"), placeholder: t("wahl.suchen"), autocomplete: "off" });
    const list = el("div", { class: "gw-choices" });
    const count = el("p", { class: "nur-vorlesen", role: "status" });
    const take = (value) => {
      answer = value;
      dialog.close();
    };
    const draw = () => {
      const words = wordsIn(input.value);
      const found = entries.filter(({ search }) => fits(search, words));
      const groups = [...new Set(found.map(({ group }) => group))];
      count.textContent = t("wahl.gefunden", { zahl: found.length });
      clear(list).append(
        ...groups.map((group) =>
          el(
            "section",
            {},
            el("h3", {}, group),
            el(
              "ul",
              {},
              found
                .filter((entry) => entry.group === group)
                .map(({ name, more, value }) =>
                  el("li", {}, el("button", { type: "button", onclick: () => take(value) }, el("b", {}, name), el("span", {}, more))),
                ),
            ),
          ),
        ),
        found.length ? "" : el("p", { class: "p-empty" }, t("wahl.nichts")),
      );
    };
    input.addEventListener("input", draw);
    draw();
    const dialog = openDialog(title, [hint ? el("p", { class: "p-hint" }, hint) : null, input, count, list], { onClose: () => resolve(answer) });
    dialog.classList.add("gw-dialog");
    input.focus();
  });
}

/**
 * Eine Reihe wählen.
 * @param {{ offers: Map<string, object>, axis: string | null, taken: Set<string> }} setup axis: Diese Achse hat die Grafik schon. Was passt, steht zuerst
 * @returns {Promise<string | null>} der Verweis
 */
export function pickSeries(t, { offers, axis, taken }) {
  const entries = [...offers.values()]
    .filter(({ ref, fact }) => !fact || !taken.has(ref)) // eine Grösse des Modells geht mehrmals, jedes Mal mit einer anderen Einstellung
    .map(({ ref, name, axis: own, from, to, fact }) => ({
      value: ref,
      name,
      more: fact ? t("wahl.reihe", { einheit: own, von: from, bis: to, titel: fact.title }) : t("wahl.reihe_modell", { einheit: own, bis: to }),
      search: `${name} ${fact?.title ?? t("wahl.modell")} ${fact?.group ?? ""}`,
      group: fact?.group ?? t("wahl.modell"),
      fits: axis === null || own === axis,
    }));
  const near = entries.filter((entry) => entry.fits);
  const far = entries.filter((entry) => !entry.fits).map((entry) => ({ ...entry, group: t("wahl.andere_einheit") }));
  return choose(t, t("wahl.reihe_titel"), [...near, ...far], { hint: axis === null ? "" : t("wahl.passt", { einheit: axis }) });
}

/** Eine Faktengrafik wählen. @returns {Promise<string | null>} ihr Name */
export async function pickFact(t) {
  const [{ facts }, offer] = await Promise.all([loadData("fakten/verzeichnis"), loadData("fakten/reihen")]);
  const groups = new Map(offer.facts.map(({ name, group }) => [name, group]));
  const entries = facts.map(({ name, title, statement, measure }) => ({
    value: name,
    name: title,
    more: statement,
    search: `${title} ${statement} ${measure}`,
    group: groups.get(name),
  }));
  return choose(t, t("wahl.fakt_titel"), entries);
}
