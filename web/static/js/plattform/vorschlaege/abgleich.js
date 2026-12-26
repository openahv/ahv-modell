// Wer einen Vorschlag selbst weiterrechnet, prüft damit auch uns: Kommt sein Browser mit demselben Modell auf andere Zahlen als die abgelegten, ist etwas
// falsch, hier oder in der Datenbank. Dann steht es da, und ein Klick meldet es.

import { formatNumber } from "../../format.js";
import { call, isPreview, newId } from "../api.js";
import { announce, clear, el, errorText } from "../bausteine.js";
import { currentModel } from "../modell.js";
import { textsOf } from "../texte.js";
import { monthsOf, ratioOf } from "../zahlen.js";
import { ANSWER_YEARS } from "./antworten.js";
import { isMeasure } from "./worte.js";

const TOLERANCE = 1e-9; // relativ, wie bei der Eichung
const ROUNDED = 1e-4; // Die Beispiele der Vorschau sind auf vier Stellen gerundet, damit sie klein bleiben

const isNear = (one, other, tolerance) =>
  one === other || (one !== null && other !== null && Math.abs(one - other) <= tolerance * Math.max(1, Math.abs(other)));
const fundIn = (run, year) => run?.yearly.fund_ratio?.[year - run.years.from] ?? null;

/** Die erste Zahl, die abweicht. Reihen, die nur auf einer Seite stehen, zählen nicht, denn das Ergebnis behält weniger als der Rechner. */
export function firstDifference(run, kept, tolerance = TOLERANCE) {
  const shift = kept.years.from - run.years.from;
  let compared = 0;
  for (const [quantity, values] of Object.entries(kept.yearly)) {
    const own = run.yearly[quantity];
    if (!own) continue;
    for (const [index, stored] of values.entries()) {
      const here = own[index + shift];
      if (here === undefined) continue;
      compared += 1;
      if (!isNear(here, stored, tolerance)) return { quantity, year: kept.years.from + index, here, stored };
    }
  }
  if (!compared) throw new TypeError("compareWithStored: der Lauf hat keine Reihe des Ergebnisses");
  return null;
}

/**
 * Die Läufe, die jede gezeigte Zahl zum Fonds prüfen: die Massnahmen in allen drei Verläufen, und mit eigenen Annahmen der Lauf der Person.
 * @returns {[name: string, scenario: string, values: object][]}
 */
export function runsToCheck(known, { scenario, values }) {
  const measures = Object.fromEntries(Object.entries(values).filter(([id]) => isMeasure(known, id)));
  const hasOwn = Object.keys(measures).length < Object.keys(values).length;
  return [...(hasOwn ? [["own", scenario, values]] : []), ...["base", "low", "high"].map((name) => [name, name, measures])];
}

// Was auf der Karte und in den vier Antworten zu diesem Lauf steht
const ON_CARD = {
  base: (card, year) => card.fund_months[year],
  low: (card, year) => card.fund_low_high[year][0],
  high: (card, year) => card.fund_low_high[year][1],
};

function differenceIn(name, run, { runs, card, scenario, tolerance }) {
  // Ändert die eigene Annahme gar nichts, liegt kein eigener Lauf da. Dann ist es jener im Szenario, das die Person gewählt hat
  const kept = runs[name] ?? (name === "own" ? runs[scenario] : null) ?? null;
  const found = run && kept ? firstDifference(run, kept, tolerance) : null;
  if (found) return found;
  // Eine Reihe, die zu kurz ist oder ganz fehlt, ist auch ein Unterschied. Verweigert das Modell ein Szenario, fehlt sie auf beiden Seiten
  for (const year of ANSWER_YEARS) {
    const [here, stored] = [fundIn(run, year), fundIn(kept, year)];
    if (!isNear(here, stored, tolerance)) return { quantity: "fund_ratio", year, here, stored };
    if (!card || !ON_CARD[name]) continue;
    const months = ON_CARD[name](card, year); // die Karte zählt in Monaten
    if (!isNear(here === null ? null : monthsOf(here), months, tolerance))
      return { quantity: "fund_ratio", year, here, stored: months === null ? null : ratioOf(months) };
  }
  return null;
}

/**
 * Vergleicht Läufe im Rechner mit dem, was zu einem veröffentlichten Vorschlag abgelegt ist, samt den Fondszahlen auf der Karte.
 * @param {string} code Kennung des Vorschlags, «K7M2QX» oder mit Fassung «K7M2QX/2»
 * @param {Record<string, null | { years: { from: number }, yearly: Record<string, (number | null)[]> }>} mine die Läufe aus runsToCheck, nach Namen.
 *   null: Das Modell verweigert dieses Szenario
 * @returns {Promise<{ same: boolean, sameModel: boolean, difference: object | null, model: object | null, edition: number }>}
 *   difference: die erste Zahl, die abweicht, mit dem Namen des Laufs. sameModel: false heisst, das Modell ist seither ein anderes. Dann darf es abweichen
 * @throws {ApiError} wenn man den Vorschlag nicht mehr sieht oder das Netz fehlt
 */
export async function compareWithStored(code, mine) {
  const [id, number] = code.split("/");
  const [document, today] = await Promise.all([call("GET", `/public/documents/${id}${number ? `?edition=${number}` : ""}`), currentModel()]);
  const { content, edition } = document;
  const all = [
    { result: document.result_now, card: document.card_now },
    { result: document.result, card: document.card },
  ].filter(({ result }) => result);
  const { result, card } = all.find((one) => one.result.model.fingerprint === today.fingerprint) ?? all[0] ?? {};
  if (!result) return { same: false, sameModel: false, difference: null, model: null, edition };
  const about = { runs: result.runs, card, scenario: content.settings.scenario, tolerance: isPreview() ? ROUNDED : TOLERANCE };
  let difference = null;
  for (const [name, run] of Object.entries(mine)) {
    const found = differenceIn(name, run, about);
    if (found) {
      difference = { ...found, run: name };
      break;
    }
  }
  return { same: difference === null, sameModel: result.model.fingerprint === today.fingerprint, difference, model: result.model, edition };
}

const named = ({ version, commit }) => `${version} (${commit.slice(0, 7)})`;

// In Monaten, sonst genau. Sieht man gerundet keinen Unterschied, steht die ganze Zahl da.
function shown(t, { quantity, here, stored }) {
  const pair = [here, stored];
  const months = pair.map((value) => (value === null ? "" : formatNumber(monthsOf(value), 2)));
  const inMonths = quantity === "fund_ratio" && months[0] !== months[1];
  return pair.map((value, index) => {
    if (value === null) return t("abgleich.keine");
    return inMonths ? t("abgleich.monate", { zahl: months[index] }) : String(value);
  });
}

/** Der Vergleich ging nicht. Ob die Zahlen stimmen, bleibt offen, und niemand muss etwas melden. */
export async function sayNotCompared(host, why = "") {
  const t = await textsOf("vorschlaege");
  clear(host).append(el("p", { class: "p-hint", role: "status" }, t("abgleich.geht_nicht"), why ? ` ${why}` : null));
}

/**
 * Vergleicht und zeigt an, was herauskommt. Scheitert der Vergleich, rechnet die Person trotzdem weiter und liest, dass er fehlt.
 * @param {HTMLElement} host leerer Platz im Rechner
 * @param {string} code wie bei compareWithStored
 * @param {object} mine
 */
export async function showComparison(host, code, mine) {
  const [t, { version: today, commit }] = await Promise.all([textsOf("vorschlaege"), currentModel()]);
  let found = null;
  try {
    found = await compareWithStored(code, mine);
  } catch (error) {
    return sayNotCompared(host, errorText(error));
  }
  const { same, sameModel, difference, model, edition } = found;
  if (same || !sameModel) {
    const other = model ? t("abgleich.neues_modell", { alt: named(model), neu: named({ version: today, commit }) }) : t("abgleich.ohne");
    const text = same ? t("abgleich.gleich") : other;
    clear(host).append(el("p", { class: "p-hint", role: "status" }, text));
    return;
  }
  const [hier, dort] = shown(t, difference);
  const values = { jahr: difference.year, hier, dort };
  const ticket = {
    client_key: newId(), // bleibt beim nochmaligen Versuch, so entsteht nichts doppelt
    kind: "wrong_number",
    subject: `vorschlag:${code.split("/")[0]}/${edition}`,
    body: t("abgleich.meldung", {
      ...values,
      groesse: `${difference.quantity}/${difference.run}`,
      hier: String(difference.here),
      dort: String(difference.stored),
    }),
    context: { page: "rechner", model_version: `${today}, ${commit.slice(0, 7)}` },
    wants_reply: false,
  };
  const status = el("p", { role: "status" });
  const button = el("button", { type: "button", class: "knopf-leise p-small", onclick: report }, t("abgleich.melden"));
  async function report() {
    button.disabled = true;
    status.textContent = "";
    try {
      const { code: number } = await call("POST", "/tickets", ticket);
      button.remove();
      status.textContent = t("abgleich.gemeldet", { nummer: number });
      announce(status.textContent);
    } catch (error) {
      button.disabled = false;
      status.textContent = errorText(error);
    }
  }
  clear(host).append(
    el(
      "div",
      { class: "hinweis wichtig", role: "alert" },
      el(
        "p",
        {},
        el("strong", {}, t("abgleich.anders")),
        " ",
        t(difference.quantity === "fund_ratio" ? "abgleich.fonds" : "abgleich.andere", values),
      ),
      el(
        "details",
        {},
        el("summary", {}, t("abgleich.was_mitgeht")),
        el("p", {}, ticket.body),
        el("p", {}, `${ticket.subject}, ${ticket.context.model_version}`),
      ),
      button,
      status,
    ),
  );
}
