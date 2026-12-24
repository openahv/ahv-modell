// Die Karte zu einer Einstellung, die in einer Frage steht: was sie verstellt, was das Modell dazu rechnet und der Knopf «Übernehmen».
//
// Die KI hat die Regler nur aus der Frage gelesen, und der Prüfer hat jeden Wert mit der Frage verglichen. Gerechnet wird im Browser, mit demselben Modell
// wie auf der Seite «Selbst einstellen». Namen, Sätze und Tabellen kommen von dort. Verstellt wird erst auf einen Klick.

import { describeSettings, idOfSetting } from "../../beschreibung.js";
import { isTarget, settingOfPoints, settingOfStages, writeSettings } from "../../einstellung.js";
import { formatQuantity, formatSigned } from "../../format.js";
import { laeufe, numberButton, stand, texts, t as words } from "../../kern.js";
import { Rechenkern } from "../../rechenkern.js";
import { enoughSentence } from "../../reicht.js";
import { readResult, resultKey, writeResult } from "../../speicher.js";
import { createPrepared } from "../../vorab.js";
import { SHORT_RANGE } from "../../zeitraum.js";
import { clear, closePanel, el, icon } from "../bausteine.js";
import { loadData } from "../daten.js";
import { loadSite } from "./modell.js";
import { linkTo } from "./suchlogik.js";

const STEPS = ["laufzeit", "pakete", "modell", "prueft"]; // so meldet rechen-worker.js, wie weit es ist
const MOST_YEARS = 4;
// Diese Regler ändern sich schrittweise, um 3 Monate pro Jahr, wie in den Beispielen der Seite (web/beispiele.yaml) und bei der Reform AHV 21.
const STEPWISE = { reference_age_men: 0.25, reference_age_women: 0.25, full_pension_contribution_years: 0.25 };

// ---- Das Modell ------------------------------------------------------------------------------------------------------------------------------------

let model = null; // Es lädt einmal und bleibt, solange die Seite offen ist: { core, ready, stop, stopped }
let onStep = () => {};

function startModel() {
  if (model) return model;
  const core = new Rechenkern((step) => onStep(step), stand.bytecode);
  let stop;
  const stopped = new Promise((resolve) => {
    stop = () => {
      core.worker?.terminate();
      model = null;
      resolve(null);
    };
  });
  model = { core, ready: core.start(), stop, stopped };
  model.ready.catch(() => {
    model = null;
  });
  return model;
}

// Auf dem Telefon, im Sparmodus und an einer langsamen Leitung fragt die Seite zuerst.
function isCostly() {
  const { saveData = false, effectiveType = "4g" } = navigator.connection ?? {};
  return saveData || effectiveType !== "4g" || globalThis.matchMedia?.("(max-width: 48rem)").matches === true;
}

/**
 * Rechnet etwas mit dem Modell. In «place» steht solange, was geschieht, danach das Ergebnis. Abbrechen und nochmals versuchen geht immer.
 * Verschwindet dabei der Knopf, auf dem jemand gerade steht, geht der Fokus auf den nächsten oder auf das Ergebnis.
 * @param {{ megabytes: number, compute: (core: Rechenkern) => Promise<object>, show: (answer: object) => unknown[], onShown?: () => void }} work
 */
function calculate(t, place, { megabytes, compute, show, onShown = () => {} }) {
  place.tabIndex = -1;
  const swap = (content, next = place) => {
    const hadFocus = place.contains(document.activeElement);
    clear(place).append(...content);
    if (hadFocus) next.focus({ preventScroll: true });
  };
  const button = (label, run) => el("button", { type: "button", class: "knopf-leise p-small", onclick: run }, label);
  const offer = () => {
    const load = button(t("lauf.laden_knopf"), go);
    swap([el("p", { class: "klein" }, t("lauf.laden", { zahl: megabytes })), load], load);
  };
  const failed = (text, detail = "") => {
    const again = button(t("laden.nochmals"), go);
    swap([el("p", { class: "hinweis", role: "alert" }, text, detail ? ` ${detail}` : ""), again], again);
  };
  async function go() {
    const { core, ready, stop, stopped } = startModel();
    const status = el("p", { class: "q-busy", role: "status" }, t("lauf.rechnet"));
    onStep = (step) => {
      status.textContent = t("lauf.laedt", { zahl: STEPS.indexOf(step) + 1, von: STEPS.length });
    };
    const cancel = button(t("fenster.abbrechen"), stop);
    swap([status, cancel], cancel);
    const work = async () => {
      await ready;
      status.textContent = t("lauf.rechnet");
      return compute(core);
    };
    try {
      const answer = await Promise.race([work(), stopped]);
      if (!answer) return offer();
      if (!answer.ok) return failed(t("lauf.geht_nicht"), answer.message);
      swap(show(answer));
      onShown();
    } catch (error) {
      console.error(error);
      failed(t("lauf.startet_nicht"));
    }
  }
  return model || !isCostly() ? go() : offer();
}

// ---- Einstellung und Ergebnis ----------------------------------------------------------------------------------------------------------------------

// Die Werte der Frage in der Form des Rechners (einstellung.js): eine Stufe für ein Gesetz, ein Punkt für eine Entwicklung, sonst eine blosse Zahl.
function settingsOf(values, parameters) {
  const { first_projection_year: first, reform_start: usual } = laeufe.model;
  const formOf = (id, { value, from = null, until = null }) => {
    const { reform, support_year: year } = parameters[id].slider;
    if (reform) return settingOfStages([{ value, start: from ?? usual, per_year: STEPWISE[id] ?? null }], first);
    return year ? settingOfPoints([{ year: until ?? year, level: value }], year) : value;
  };
  return Object.fromEntries(Object.entries(values).map(([id, wanted]) => [id, formOf(id, wanted)]));
}

const table = (caption, columns, rows) =>
  el(
    "table",
    { class: "q-table" },
    caption,
    el(
      "thead",
      {},
      el(
        "tr",
        {},
        el("td", {}),
        columns.map((name) => el("th", { scope: "col" }, name)),
      ),
    ),
    el(
      "tbody",
      {},
      rows.map(([name, cells]) => el("tr", {}, el("th", { scope: "row" }, name), cells)),
    ),
  );

// Der Fonds ohne und mit der Änderung, und wann das Geld aufgebraucht ist. Jede Zahl führt zu ihrer Herkunft.
function comparison(t, { scenario, result, years }) {
  const runs = [
    [laeufe.runs[scenario], scenario, undefined],
    [result, "eigen", { run: result }],
  ];
  const { unit } = laeufe.quantities.fund_ratio;
  const share = (year) =>
    runs.map(([run, id, extra]) => {
      const value = run.yearly.fund_ratio[year - laeufe.model.base_year];
      return el("td", {}, numberButton(formatQuantity(value, unit, texts), `q|fund_ratio|${id}|${year}`, extra && { ...extra, value }));
    });
  const usedUp = runs.map(([run, id, extra]) => {
    const { fund_used_up_first: empty, fund_debt_interest_first: borrowing } = run.landmarks;
    const never = words(borrowing === null ? "zahl.nie" : "rechner.kachel_nie_ganz", { jahr: laeufe.model.last_year });
    const note = empty === null && borrowing !== null ? words("rechner.kachel_nichts_angelegt", { jahr: borrowing }) : null;
    return el(
      "td",
      {},
      numberButton(empty === null ? never : String(empty), `m|fund_used_up_first|${id}`, extra),
      note && el("span", { class: "q-where" }, note),
    );
  });
  return table(
    el("caption", { class: "nur-vorlesen" }, t("lauf.tabelle")),
    [t("lauf.ohne"), t("lauf.mit")],
    [...years.map((year) => [words("kachel.fund_ratio", { jahr: year }), share(year)]), [words("kachel.fund_used_up_first"), usedUp]],
  );
}

// Was die Einstellung im Jahr und zusammengezählt in Franken ausmacht. Alle Regler der Frage zählen dabei als einer.
async function effectsOf(core, scenario, values) {
  const [name, ...others] = Object.keys(values);
  const request = { based_on: scenario, values, groups: { [name]: [name, ...others] }, quantity: "fund_ratio" };
  let steps = 1;
  for (let step = 0; step < steps; step += 1) {
    const answer = await core.wirkung({ ...request, step });
    if (!answer.ok) return answer;
    steps = answer.steps;
  }
  return core.wirkung(request);
}

// Die Zeilen dazu: Name im Modell und Satz der Seite «Selbst einstellen» (wirkung.js)
const AMOUNTS = ["expenditure", "revenue_excl_capital_income", "interest", "result", "sum_result"];
function amounts(t, { years: known, total }, years) {
  const cellsOf = (name) =>
    years.map((year) => {
      const value = total.effect[`${name}_2025_prices`]?.[known.indexOf(year)] ?? null;
      return el("td", {}, value === null ? "–" : formatSigned(value / 1000, 1));
    });
  return table(
    el("caption", {}, t("lauf.franken_satz")),
    years.map(String),
    AMOUNTS.map((name) => [
      name.startsWith("sum_") ? t("lauf.franken_summe", { jahr: total.since ?? years[0] }) : words(`wirkung.zeile.${name}`),
      cellsOf(name),
    ]),
  );
}

// ---- Übernehmen ------------------------------------------------------------------------------------------------------------------------------------

const paramsOf = (hash) => new URLSearchParams(isTarget(hash) ? "" : hash.replace(/^#/, ""));

/** Die Adresse des Rechners mit den Reglern der Frage. Alles andere, was dort schon eingestellt ist, bleibt. */
export function merged(hash, address) {
  const query = paramsOf(hash);
  for (const [name, text] of new URLSearchParams(address)) query.set(name, text);
  return query.toString();
}

/** Die Adresse nach «Rückgängig»: Was die Karte verstellt hat, ist wieder wie vorher. Was die Person seither selbst verstellt hat, bleibt. */
export function undone(hash, address, before) {
  const [query, old] = [paramsOf(hash), paramsOf(before)];
  if (query.toString() === merged(before, address)) return before;
  for (const [name, text] of new URLSearchParams(address)) {
    // Stellte die Karte einen Regler auf den Wert von heute, lässt ihn der Rechner aus der Adresse weg. Auch dann kommt der eigene Wert zurück.
    const isAsSet = !query.has(name) || query.get(name) === text;
    if (name === "v" ? query.has(name) : !isAsSet) continue;
    if (old.has(name)) query.set(name, old.get(name));
    else query.delete(name);
  }
  return query.toString();
}

// Auf der Seite des Rechners: stellt genau diese Regler, und «Rückgängig» nimmt genau das zurück.
function applyButton(t, address) {
  const said = el("p", { class: "klein", role: "status" });
  const button = el("button", { type: "button", class: "knopf" });
  const seen = el("button", { type: "button", class: "p-link q-phone", hidden: true, onclick: closePanel }, t("lauf.zum_rechner"));
  let before = null; // die Adresse vor dem Klick, solange sich etwas rückgängig machen lässt
  const draw = () => {
    clear(button).append(icon(before === null ? "check" : "back"), t(before === null ? "lauf.uebernehmen" : "meldung.rueckgaengig"));
    seen.hidden = before === null;
  };
  button.addEventListener("click", () => {
    const isUndo = before !== null;
    const next = isUndo ? undone(location.hash, address, before) : merged(location.hash, address);
    before = isUndo ? null : location.hash;
    location.hash = next;
    said.textContent = t(isUndo ? "lauf.wie_vorher" : "lauf.eingestellt");
    draw();
  });
  draw();
  return [el("div", { class: "p-buttons" }, button, seen), said];
}

/**
 * Die Karte zu einer geprüften Einstellung.
 * @param {(key: string, values?: object) => string} t
 * @param {{ scenario: string, values: object }} run wie checkRun() in einstellen.js sie freigibt
 * @param {{ page?: string, years?: number[], megabytes?: number }} more page: wo die Person ist. years: Jahre aus der Frage. megabytes: so gross ist das Modell
 * @returns {Promise<{ node: HTMLElement, setting: { scenario: string, values: object } }>} setting: dieselbe Einstellung in der Form des Rechners
 */
export async function runCard(t, { scenario: wanted, values }, { page = "", years = [], megabytes = 0 } = {}) {
  await loadSite();
  const [loaded, regler, uncertain] = await Promise.all(["annahmen", "regler", "unsicher"].map(loadData));
  const annahmen = { ...loaded, uncertain };
  const settings = settingsOf(values, annahmen.parameters);
  const isHere = page.replace(/\.html$/, "") === "rechner";
  // Steht der Rechner auf «tief» oder «hoch» und nennt die Frage kein Szenario, rechnet auch die Karte damit. Sonst zeigte er nach «Übernehmen» etwas anderes.
  const set = isHere ? paramsOf(location.hash).get("s") : null;
  const scenario = wanted === "base" && ["low", "high"].includes(set) ? set : wanted;
  const address = writeSettings(annahmen, scenario, settings, stand.version);

  const { first_projection_year: first, last_year: last, last_year_of_bsv_comparison: soon } = laeufe.model;
  const named = years.filter((year) => year >= first && year <= last && !Object.values(values).some(({ from, until }) => year === (from ?? until)));
  const shown = [...new Set([soon, SHORT_RANGE, ...named])].slice(0, MOST_YEARS).sort((a, b) => a - b);

  const place = el("div", { class: "q-result" });
  const heard = el("p", { class: "nur-vorlesen", role: "status" }); // Ein Vorleseprogramm erfährt so, dass das Ergebnis da ist
  const show = (result) => {
    const effects = el("div", {});
    const more = el("details", { class: "q-more-numbers" }, el("summary", {}, t("lauf.franken")), effects);
    const since = Math.min(...Object.values(settings).map((one) => one?.reform?.start ?? first));
    more.addEventListener(
      "toggle",
      () =>
        calculate(t, effects, {
          megabytes,
          compute: (core) => effectsOf(core, scenario, settings),
          show: ({ effects: all }) => [amounts(t, all, [...new Set([since, soon, SHORT_RANGE])])],
        }),
      { once: true },
    );
    const enough = enoughSentence(result, settings);
    for (const link of enough?.querySelectorAll("a") ?? []) link.href = linkTo(link.getAttribute("href")); // gilt auch von einer Seite in einem Ordner aus
    return [
      comparison(t, { scenario, result, years: shown }),
      enough,
      el("p", { class: "klein" }, t("lauf.gerechnet", { szenario: words(`lauf.${scenario}`), version: stand.version })),
      isHere || !stand.runtime_available ? null : more,
    ].filter(Boolean);
  };

  // Vieles hat der Bau schon gerechnet, und was dieser Browser einmal gerechnet hat, weiss er noch.
  const prepared = createPrepared({
    annahmen,
    scenarios: laeufe.model.official,
    listed: regler.prepared,
    idOf: (one, set) => idOfSetting(annahmen, one, set),
    load: loadData,
  });
  const key = resultKey(stand, scenario, settings);
  const known = (await prepared(scenario, settings)) ?? (await readResult(key));
  if (known) place.append(...show(known));
  else if (isHere) place.append(el("p", {}, t("lauf.zeigt_rechner")));
  else if (stand.runtime_available)
    calculate(t, place, {
      megabytes,
      compute: (core) => core.nebenbei(scenario, settings),
      show: ({ result }) => {
        writeResult(key, result);
        return show(result);
      },
      onShown: () => {
        heard.textContent = t("lauf.fertig");
      },
    });

  // Im Rechner ist vielleicht schon etwas verstellt. Diese Rechnung zählt nur, was in der Frage steht.
  const others =
    isHere && !isTarget(location.hash) ? [...new URLSearchParams(location.hash.slice(1)).keys()].filter((id) => id !== "v" && !(id in settings)) : [];
  const isStepwise = Object.keys(settings).some((id) => id in STEPWISE);
  const node = el(
    "section",
    { class: "q-run", "aria-label": t("lauf.titel") },
    el("p", { class: "q-label" }, t("lauf.titel")),
    el(
      "ul",
      {},
      describeSettings(annahmen, settings, scenario).map(({ text }) => el("li", {}, text)),
    ),
    isStepwise ? el("p", { class: "klein" }, t("lauf.schritte")) : null,
    others.length ? el("p", { class: "klein" }, t("lauf.nur_diese")) : null,
    place,
    heard,
    isHere
      ? applyButton(t, address)
      : el(
          "p",
          {},
          el(
            "a",
            { class: "knopf-leise p-small", href: `${document.body.dataset.root ?? ""}rechner.html#${address}` },
            icon("sliders"),
            t("fragen.im_rechner"),
          ),
        ),
  );
  return { node, setting: { scenario, values: settings } };
}
