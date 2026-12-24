// Wer einen Vorschlag selbst weiterrechnet, prüft damit auch uns: Kommt sein Browser mit demselben Modell auf andere Zahlen als die abgelegten, ist etwas
// falsch, hier oder in der Datenbank. Dann steht es da, und ein Klick meldet es.

import { formatNumber } from "../../format.js";
import { call, isPreview, newId } from "../api.js";
import { announce, clear, el, errorText } from "../bausteine.js";
import { currentModel } from "../modell.js";
import { textsOf } from "../texte.js";
import { monthsOf } from "../zahlen.js";

const TOLERANCE = 1e-9; // relativ, wie bei der Eichung
const ROUNDED = 1e-4; // Die Beispiele der Vorschau sind auf vier Stellen gerundet, damit sie klein bleiben

/** Die erste Zahl, die abweicht. Reihen, die nur auf einer Seite stehen, zählen nicht, denn das Ergebnis behält weniger als der Rechner. */
export function firstDifference(run, kept, tolerance = TOLERANCE) {
  const isClose = (one, other) =>
    one === other || (one !== null && other !== null && Math.abs(one - other) <= tolerance * Math.max(1, Math.abs(other)));
  const shift = kept.years.from - run.years.from;
  let compared = 0;
  for (const [quantity, values] of Object.entries(kept.yearly)) {
    const own = run.yearly[quantity];
    if (!own) continue;
    for (const [index, stored] of values.entries()) {
      const here = own[index + shift];
      if (here === undefined) continue;
      compared += 1;
      if (!isClose(here, stored)) return { quantity, year: kept.years.from + index, here, stored };
    }
  }
  if (!compared) throw new TypeError("compareWithStored: der Lauf hat keine Reihe des Ergebnisses");
  return null;
}

/**
 * Vergleicht einen Lauf im Rechner mit dem, was zu einem veröffentlichten Vorschlag abgelegt ist.
 * @param {string} code Kennung des Vorschlags, «K7M2QX» oder mit Fassung «K7M2QX/2»
 * @param {{ years: { from: number }, yearly: Record<string, (number | null)[]> }} run Lauf mit der unveränderten Einstellung des Vorschlags (Form Run)
 * @returns {Promise<{ same: boolean, stored: object | null, sameModel: boolean, difference: object | null, model: object | null, edition: number }>}
 *   stored: der abgelegte Lauf mit derselben Einstellung. sameModel: false heisst, das Modell ist seither ein anderes. Dann darf es abweichen
 * @throws {ApiError} wenn man den Vorschlag nicht mehr sieht oder das Netz fehlt
 */
export async function compareWithStored(code, run) {
  const [id, number] = code.split("/");
  const [{ result, result_now, edition }, today] = await Promise.all([
    call("GET", `/public/documents/${id}${number ? `?edition=${number}` : ""}`),
    currentModel(),
  ]);
  const kept = [result_now, result].find((one) => one?.model.fingerprint === today.fingerprint) ?? result_now ?? result;
  // Mit eigenen Annahmen der Person steht ihr eigener Lauf im Rechner, sonst der mit den Annahmen des Bundesrats
  const stored = kept?.runs.own ?? kept?.runs.base ?? null;
  if (!stored) return { same: false, stored: null, sameModel: false, difference: null, model: null, edition };
  const difference = firstDifference(run, stored, isPreview() ? ROUNDED : TOLERANCE);
  return { same: difference === null, stored, sameModel: kept.model.fingerprint === today.fingerprint, difference, model: kept.model, edition };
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

/**
 * Vergleicht und zeigt an, was herauskommt. Scheitert der Vergleich, rechnet die Person trotzdem weiter und liest, dass er fehlt.
 * @param {HTMLElement} host leerer Platz im Rechner
 * @param {string} code wie bei compareWithStored
 * @param {object} run
 */
export async function showComparison(host, code, run) {
  const [t, { version: today, commit }] = await Promise.all([textsOf("vorschlaege"), currentModel()]);
  let found = null;
  try {
    found = await compareWithStored(code, run);
  } catch (error) {
    clear(host).append(el("p", { class: "p-hint", role: "status" }, t("abgleich.geht_nicht"), " ", errorText(error)));
    return;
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
    body: t("abgleich.meldung", { ...values, groesse: difference.quantity, hier: String(difference.here), dort: String(difference.stored) }),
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
