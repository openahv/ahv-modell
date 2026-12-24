// Drei Fenster zum Auswählen beim Schreiben: das Ziel, ein Beleg und eine Zahl des Modells. Nichts davon ist Pflicht, und nichts davon rät zu etwas.

import { search } from "../../suchlogik.js";
import { announce, clear, el, field, openDialog, switcher } from "../bausteine.js";
import { loadData } from "../daten.js";
import { monthsOf } from "../zahlen.js";
import { attachEvidence, add, setTests } from "./bearbeiten.js";
import { LENGTH, MOST, needsOf, splitMarks } from "./inhalt.js";
import { markText } from "./werte.js";
import { nameOfEvidence } from "./teile.js";

const YEARS = { first: 2026, last: 2130 };
const number = (value, more = {}) => {
  const input = el("input", { type: "number", inputmode: "decimal", ...more });
  input.value = value ?? "";
  return input;
};
const numberIn = (input) => (input.value.trim() === "" ? null : Number(input.value.replace(",", ".")));
const button = (label, run, kind = "knopf") => el("button", { type: "button", class: kind, onclick: run }, label);

// ---- Das Ziel --------------------------------------------------------------------------------------------------------------------------------------

export const fundTest = (year = 2050, months = 12) => ({ quantity: "fund_ratio", year, min: (months / 12) * 100 });
export const neverTest = (year = YEARS.last) => ({ landmark: "fund_used_up_first", never_until: year });

/** Das Fenster «Ziel»: was sich nachrechnen lässt. Der Satz dazu steht im Bild, den schreibt die Person selbst. */
export function chooseGoal(write, content) {
  const { t } = write;
  let tests = structuredClone(content.goal.tests);
  const list = el("ul", { class: "r-choices" });
  const lineOf = (test) => {
    if (test.quantity === "fund_ratio") {
      const year = number(test.year, { min: YEARS.first, max: YEARS.last, step: 1 });
      const months = number(test.min === null ? null : Number(monthsOf(test.min).toFixed(1)), { min: 0, max: 1200, step: 0.5 });
      year.addEventListener("change", () => {
        test.year = numberIn(year) === null ? null : Math.min(YEARS.last, Math.max(YEARS.first, Math.round(numberIn(year))));
        year.value = test.year ?? "";
      });
      months.addEventListener("change", () => {
        test.min = numberIn(months) === null ? null : (Math.min(1200, Math.max(0, numberIn(months))) / 12) * 100;
      });
      return [field(t("ziel.jahr"), year), field(t("ziel.monate"), months)];
    }
    const until = number(test.never_until, { min: YEARS.first, max: YEARS.last, step: 1 });
    until.addEventListener("change", () => {
      test.never_until = numberIn(until) === null ? null : Math.min(YEARS.last, Math.max(YEARS.first, Math.round(numberIn(until))));
      until.value = test.never_until ?? "";
    });
    return field(t("ziel.nie_bis"), until);
  };
  const draw = () => {
    clear(list).append(
      ...tests.map((test) =>
        el(
          "li",
          {},
          el("div", { class: "r-fields" }, lineOf(test)),
          button(
            t("ziel.weg"),
            () => {
              tests = tests.filter((one) => one !== test);
              draw();
            },
            "p-link",
          ),
        ),
      ),
    );
    more.hidden = tests.length >= MOST.tests;
  };
  const another = (test) => () => {
    tests.push(test);
    draw();
  };
  const more = el(
    "div",
    { class: "p-buttons" },
    button(t("ziel.fonds_dazu"), another(fundTest()), "knopf-leise p-small"),
    button(t("ziel.nie_dazu"), another(neverTest()), "knopf-leise p-small"),
  );
  draw();
  const dialog = openDialog(
    t("ziel.aendern"),
    [
      el("p", {}, t("ziel.erklaerung")),
      list,
      more,
      el(
        "div",
        { class: "p-buttons" },
        button(t("ziel.fertig"), () => {
          dialog.close();
          write.change((now) => setTests(now, tests));
        }),
        button(t("fenster.abbrechen"), () => dialog.close(), "knopf-leise"),
      ),
    ],
    { keep: true },
  );
}

// ---- Ein Beleg -------------------------------------------------------------------------------------------------------------------------------------

/** Ein Gesetz erkennt man an der Nummer der Systematischen Rechtssammlung. Ob eine Quelle amtlich ist, sagt die Suche nicht. */
const kindOf = ({ a, t: title }) => (a === "entscheid" ? "model" : /\bSR \d/.test(title) ? "law" : "other"); // prettier-ignore

/** Aus einem Eintrag der Suche: der Anker, den auch eine Notiz benutzt. */
const anchorOf = ({ a, u, t: title }) => (a === "quelle" ? `quelle:${u.split("#q-")[1]}` : `entscheid:${title.split(" ")[0]}`);

/**
 * Das Fenster «Beleg dazu»: einer, der im Vorschlag schon steht, eine Quelle oder ein Entscheid von OpenAHV, oder etwas Eigenes.
 * @param {string} owner wohin der Beleg gehört, zum Beispiel «m1» oder «goal»
 */
export async function chooseEvidence(write, say, content, owner) {
  const { t } = write;
  const here = new Set(
    (owner === "goal" ? content.goal : [...content.steps, ...content.objections, ...content.side_effects].find(({ id }) => id === owner))?.evidence,
  );
  const take = (more) => {
    dialog.close();
    let id = null;
    write.change((now) => {
      id = more.id ?? add(now, "evidence", more);
      if (id) attachEvidence(now, owner, id);
    });
    if (!id) announce(t("schreiben.kein_platz"));
    else if (!more.id) write.goTo(`${id}.says`);
  };
  const choice = (title, hint, run) =>
    el("li", {}, el("button", { type: "button", onclick: run }, el("b", {}, title), hint ? el("span", { class: "p-hint" }, hint) : null));

  const own = content.evidence.filter(({ id }) => !here.has(id));
  const hits = el("ul", { class: "r-choices" });
  const status = el("p", { class: "p-hint", role: "status" }, t("beleg.suchen_hinweis"));
  const words = el("input", { type: "search", autocomplete: "off", spellcheck: "false" });
  let index = null;
  words.addEventListener("input", async () => {
    try {
      index ??= await loadData("suche");
    } catch {
      status.textContent = t("beleg.suchen_offline");
      return;
    }
    const found = search(index, words.value)
      .filter(({ a }) => a === "quelle" || a === "entscheid")
      .slice(0, 12); // prettier-ignore
    status.textContent = words.value.trim() ? (found.length ? "" : t("beleg.kein_treffer")) : t("beleg.suchen_hinweis");
    clear(hits).append(
      ...found.map((entry) =>
        choice(entry.t, entry.s, () => take({ ref: anchorOf(entry), short: entry.t.slice(0, LENGTH.evidence.short), kind: kindOf(entry) })),
      ),
    );
  });

  const link = el("input", { type: "url", inputmode: "url", placeholder: "https://", maxlength: LENGTH.evidence.url });
  const name = el("input", { type: "text", maxlength: LENGTH.evidence.short });
  const problem = el("p", { class: "p-error", role: "alert", hidden: true });
  const takeOwn = () => {
    const url = link.value.trim();
    problem.hidden = url === "" || /^https:\/\/\S+$/.test(url);
    problem.textContent = problem.hidden ? "" : t("beleg.link_falsch");
    if (problem.hidden) take({ ref: "text", short: name.value.trim(), kind: "other", ...(url ? { url } : {}) });
  };

  const parts = {
    site: [field(t("beleg.suchen"), words), status, hits],
    known: el(
      "ul",
      { class: "r-choices" },
      own.map((one) => choice(nameOfEvidence(say, one), one.says, () => take({ id: one.id }))),
    ),
    own: [
      field(t("beleg.name"), name),
      field(t("beleg.link"), link, { hint: t("beleg.link_hinweis") }),
      problem,
      el("div", { class: "p-buttons" }, button(t("beleg.nehmen"), takeOwn)),
    ], // prettier-ignore
  };
  const place = el("div", {});
  const show = (which) => clear(place).append(...[parts[which]].flat());
  const options = [["site", t("beleg.von_uns")], ...(own.length ? [["known", t("beleg.schon_da")]] : []), ["own", t("beleg.eigener")]];
  show("site");
  const dialog = openDialog(t("beleg.dazu"), [switcher(options, "site", show, t("beleg.woher")), place], { keep: true });
  words.focus();
}

// ---- Eine Zahl des Modells ----------------------------------------------------------------------------------------------------------------------------

// Was sich einfügen lässt. `year`: Es braucht ein Jahr. Die Einheit schreibt das Fenster als gewöhnliches Wort dahinter.
const NUMBERS = [
  { key: "fonds", mark: (run, year) => `q fund_ratio ${run} ${year}`, year: true },
  { key: "leer", mark: (run) => `m fund_used_up_first ${run}`, year: false },
  { key: "mehrwertsteuer", mark: (run, year) => `need vat_points ${run} ${year}`, year: true, need: true },
  { key: "lohnbeitrag", mark: (run, year) => `need contribution_points ${run} ${year}`, year: true, need: true },
  { key: "rente", mark: (run, year) => `q mean_pension_2025_prices ${run} ${year}`, year: true },
  { key: "ausgaben", mark: (run, year) => `q expenditure_2025_prices ${run} ${year}`, year: true },
  { key: "ergebnis", mark: (run, year) => `q pay_as_you_go_result_2025_prices ${run} ${year}`, year: true },
];

/** Das Fenster «Zahl einfügen». Die Zahl ändert sich mit dem Vorschlag, eine getippte bliebe stehen. */
export function chooseNumber(write, say, content, result) {
  const { t } = write;
  const what = el(
    "select",
    {},
    NUMBERS.map(({ key }) => el("option", { value: key }, t(`zahl.${key}`))),
  ); // prettier-ignore
  const run = el(
    "select",
    {},
    el("option", { value: "alles" }, say("zeile.mit")),
    el("option", { value: "ohne" }, say("zeile.ohne")),
    content.steps.map(({ id, title }) => el("option", { value: id }, t("zahl.nur", { titel: title || say("luecke.titel") }))),
  );
  const year = number(2050, { min: YEARS.first, max: YEARS.last, step: 1 });
  const when = field(t("zahl.jahr"), year);
  const preview = el("p", { class: "p-computed", role: "status" });
  const chosen = () => {
    const kind = NUMBERS.find(({ key }) => key === what.value);
    const at = Math.min(YEARS.last, Math.max(YEARS.first, Math.round(numberIn(year) ?? 2050)));
    const mark = kind.mark(run.value, at);
    const [part] = splitMarks(`[[${mark}]]`);
    return { kind, mark, text: markText(part, result, say("lesen.nie")), unit: t(`einheit.${kind.key}`) };
  };
  const draw = () => {
    const { kind, text, unit } = chosen();
    when.hidden = !kind.year;
    preview.textContent = text === null ? t("zahl.kommt") : t("zahl.heute", { zahl: `${text} ${unit}`.trim() });
  };
  for (const input of [what, run, year]) input.addEventListener("input", draw);
  draw();
  const dialog = openDialog(
    t("zahl.titel"),
    [
      el("p", {}, t("zahl.erklaerung")),
      field(t("zahl.was"), what),
      field(t("zahl.fall"), run),
      when,
      preview,
      el(
        "div",
        { class: "p-buttons" },
        button(t("zahl.einfuegen"), () => {
          const { kind, mark, unit } = chosen();
          dialog.close();
          if (kind.need && !JSON.stringify(content).includes(`[[${mark}]]`) && needsOf(content) >= MOST.needs)
            announce(t("zahl.zu_viele", { zahl: MOST.needs }));
          else write.insert(mark, unit);
        }),
        button(t("fenster.abbrechen"), () => dialog.close(), "knopf-leise"),
      ),
    ],
    { keep: true },
  );
}
