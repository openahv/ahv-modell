// Wirkung der Einstellungen: die Tabelle «Wirkung je Einstellung» im Rechner und die kleine Tabelle auf einer Karte.
// Die Zahlen rechnet das Modell (web_export.effects, Entscheid L-3.5): jede Einstellung allein gegen das
// Ausgangsszenario, dazu das Zusammenwirken und die Gesamtwirkung. Diese Datei ordnet sie in Zeilen und schreibt sie
// als Text; sie rechnet nichts.

import { formatSigned } from "./format.js";
import { el, t } from "./kern.js";

// Die Grössen zur Wahl in der Tabelle des Rechners, mit dem Schlüssel ihres Textes.
export const CHOICES = [
  ["pay_as_you_go_result", "wirkung.wahl.pay_as_you_go_result"],
  ["expenditure", "wirkung.wahl.expenditure"],
  ["revenue_excl_capital_income", "wirkung.wahl.revenue_excl_capital_income"],
  ["fund", "wirkung.wahl.fund"],
  ["fund_ratio", "wirkung.wahl.fund_ratio"],
];

// Die Zeilen der kleinen Tabelle auf einer Karte.
const CARD_ROWS = [
  ["expenditure", "wirkung.zeile.expenditure"],
  ["revenue_excl_capital_income", "wirkung.zeile.revenue_excl_capital_income"],
  ["pay_as_you_go_result", "wirkung.zeile.pay_as_you_go_result"],
  ["fund_ratio", "wirkung.zeile.fund_ratio"],
];

// Die Spalte der Jahrestabelle: Beträge zu Preisen von 2025 oder laufend, der Fonds in Prozent ohne Preise.
export const columnOf = (name, real) => (name === "fund_ratio" || !real ? name : `${name}_2025_prices`);

// Eine Zahl der Wirkung: Mio. Franken als Mrd. Franken mit Vorzeichen, Prozentpunkte mit einer Stelle.
export function effectNumber(name, value) {
  if (value === null || value === undefined) return "–";
  if (name === "fund_ratio") return formatSigned(value, 1);
  const billions = value / 1000;
  const size = Math.abs(billions);
  return formatSigned(billions, size < 1 ? 2 : size < 100 ? 1 : 0);
}

const cells = (effect, name, real, years) => (effect ? effect[columnOf(name, real)].map((value) => effectNumber(name, value)) : years.map(() => "–"));

function row(label, texts, cls = "") {
  return el("tr", { class: cls }, el("th", { scope: "row" }, label), ...texts.map((text) => el("td", {}, text)));
}

function head(first, years) {
  return el("thead", {}, el("tr", {}, el("th", { scope: "col" }, first), ...years.map((year) => el("th", { scope: "col" }, String(year)))));
}

// Der Satz über der Tabelle: was die Zahlen sind (Grösse, Einheit, Preise).
export function unitText(name, real) {
  if (name === "fund_ratio") return t("wirkung.einheit.fund_ratio");
  const unit = t(name === "fund" ? "wirkung.einheit.fund" : "wirkung.einheit.amount");
  return `${unit}, ${t(real ? "wirkung.preise_real" : "wirkung.preise_nominal")}`;
}

// Die Tabelle des Rechners: eine Zeile je Hebel (Karte), dazu bei mehreren das Zusammenwirken und die Summe.
export function effectTable(effects, name, real, labelOf) {
  const years = effects.years;
  const rows = effects.levers.map((lever) => row(labelOf(lever), cells(lever.effect, name, real, years)));
  if (effects.levers.length > 1) {
    rows.push(
      effects.together ? row(t("wirkung.zusammenwirken"), cells(effects.together, name, real, years), "wirkung-rest") : row(t("wirkung.zusammenwirken"), years.map(() => "–"), "wirkung-rest"),
      row(t("wirkung.gesamt"), cells(effects.total, name, real, years), "wirkung-summe"),
    );
  }
  return el("table", { class: "wirkung-tabelle" }, el("caption", { class: "nur-vorlesen" }, t("wirkung.titel")), head(t("wirkung.kopf_einstellung"), years), el("tbody", {}, rows));
}

// Die kleine Tabelle einer Karte: die Wirkung dieser Einstellung allein auf Ausgaben, Einnahmen, Jahresergebnis und
// den Fonds in Prozent.
export function cardTable(effects, lever, real) {
  const years = effects.years;
  const rows = CARD_ROWS.map(([name, key]) => row(t(key), cells(lever.effect, name, real, years)));
  return el("table", { class: "wirkung-tabelle klein" }, el("caption", { class: "nur-vorlesen" }, t("wirkung.karte_titel")), head("", years), el("tbody", {}, rows));
}
