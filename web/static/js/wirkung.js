// Wirkung der Einstellungen: die Tabelle «Wirkung Ihrer Einstellungen» im Rechner und die kleine Tabelle auf einer Karte.
// Die Zahlen rechnet das Modell (web_export.effects, Entscheid L-3.5): jede Einstellung allein gegen das
// Ausgangsszenario, dazu das Zusammenwirken und die Gesamtwirkung. Drei Dinge stehen getrennt: die Änderung in einem
// Jahr, die Änderung zusammengezählt seit dem ersten Jahr mit einer Wirkung und der Stand der Grösse, die auch die
// Grafik zeigt, ohne und mit der Einstellung. Diese Datei ordnet die Zahlen und schreibt sie als Text; sie rechnet nichts.

import { formatNumber, formatSigned, UNIT_FORMATS } from "./format.js";
import { el, laeufe, t } from "./kern.js";

// Die Zeilen je Block, mit dem Schlüssel ihres Textes; die letzte ist die Summe der Zeilen davor.
const PER_YEAR = [
  ["expenditure", "wirkung.zeile.expenditure"],
  ["revenue_excl_capital_income", "wirkung.zeile.revenue_excl_capital_income"],
  ["interest", "wirkung.zeile.interest"],
  ["result", "wirkung.zeile.result"],
];
const START = "sum_start"; // nur, wo eine Einstellung den Fonds im Basisjahr ändert
const ADDED_UP = [
  [START, "wirkung.zeile.sum_start"],
  ["sum_before_interest", "wirkung.zeile.sum_before_interest"],
  ["sum_interest", "wirkung.zeile.interest"],
  ["sum_result", "wirkung.zeile.sum_result"],
];

// Die Grösse der Grafik («ohne» und «mit» als Stand, keine Differenz).
export const LEVEL = "level";

// Die Zahlen zur Wahl in der Tabelle des Rechners, nach Blöcken.
const CHOICES = [
  ["wirkung.block.stand_kurz", [[LEVEL, "wirkung.wahl.level"]]],
  ["wirkung.block.jahr_kurz", [["result", "wirkung.zeile.result"], ["expenditure", "wirkung.zeile.expenditure"], ["revenue_excl_capital_income", "wirkung.zeile.revenue_excl_capital_income"], ["interest", "wirkung.zeile.interest"]]],
  ["wirkung.block.summe_kurz", [["sum_result", "wirkung.zeile.sum_result"]]],
];
const isSum = (name) => name.startsWith("sum_");

// Das Auswahlfeld der Tabelle des Rechners.
export function choiceSelect(chosen, onChange) {
  const select = el(
    "select",
    { "aria-label": t("wirkung.groesse") },
    CHOICES.map(([group, options]) => el("optgroup", { label: t(group) }, options.map(([name, key]) => el("option", { value: name, selected: name === chosen }, t(key))))),
  );
  select.addEventListener("change", () => onChange(select.value));
  return select;
}

const columnOf = (name, real) => (real ? `${name}_2025_prices` : name);
const at = (effects, years, values) => years.map((year) => values?.[effects.years.indexOf(year)] ?? null);

// Beträge einer Tabelle als Mrd. Franken mit Vorzeichen, alle mit gleich vielen Nachkommastellen: zwei, wenn alle klein sind.
function amountFormat(rows) {
  const largest = Math.max(0, ...rows.flat().filter((value) => value !== null).map((value) => Math.abs(value / 1000)));
  const decimals = largest < 10 ? 2 : 1;
  return (value) => (value === null ? "–" : formatSigned(value / 1000, decimals));
}

// Der Stand einer Grösse in ihrer Anzeigeeinheit, ohne Vorzeichen «+».
function levelFormat(quantity) {
  const [factor, decimals] = UNIT_FORMATS[laeufe.quantities[quantity].unit];
  return (value) => (value === null ? "–" : formatNumber(value * factor, decimals));
}

// Name der Grösse der Grafik, mit der Einheit, wo der Name sie nicht schon nennt («Ausgaben der AHV, in Mrd. Fr.»).
function levelName(quantity) {
  const name = t(`groesse.${quantity}`);
  const unit = t(`einheit.${laeufe.quantities[quantity].unit}`).replace("{zahl}", "").trim();
  return !unit || /Prozent|Mrd\.|Punkte/.test(name) ? name : t("wirkung.mit_einheit", { groesse: name, einheit: unit });
}

const cell = (text) => el("td", {}, text);
const row = (label, texts, cls = "") => el("tr", { class: cls }, el("th", { scope: "row" }, label), ...texts.map(cell));
const blockHead = (text, width) => el("tr", { class: "wirkung-block" }, el("th", { scope: "rowgroup", colspan: width }, text));

function head(first, years) {
  return el("thead", {}, el("tr", {}, el("th", { scope: "col" }, first), ...years.map((year) => el("th", { scope: "col" }, String(year)))));
}

// Der Satz über der Tabelle des Rechners: was ihre Zahlen sind.
export function describe(effects, name, real) {
  if (name === LEVEL) return t("wirkung.beschreibung_stand", { groesse: levelName(effects.quantity) });
  const words = { preise: t(real ? "wirkung.preise_real" : "wirkung.preise_nominal"), jahr: effects.total.since ?? laeufe.model.first_projection_year };
  return t(isSum(name) ? "wirkung.beschreibung_summe" : "wirkung.beschreibung_jahr", words);
}

// Die Tabelle des Rechners: eine Zeile je Hebel (Karte). Beträge: Änderung, dazu bei mehreren Hebeln das Zusammenwirken und
// die Summe. Stand: die Grösse der Grafik ohne Einstellungen, mit jeder allein und mit allen zusammen.
export function effectTable(effects, name, real, years, labelOf, scenario) {
  const { levers } = effects;
  const rows = [];
  if (name === LEVEL) {
    const text = levelFormat(effects.quantity);
    const texts = (level) => at(effects, years, level).map(text);
    rows.push(row(t("wirkung.ohne_alle", { szenario: scenario }), texts(effects.reference.level)));
    rows.push(...levers.map((lever) => row(el("span", {}, `${t(levers.length > 1 ? "wirkung.nur" : "wirkung.nur_eine")} `, labelOf(lever)), texts(lever.level))));
    if (levers.length > 1) rows.push(row(t("wirkung.gesamt"), texts(effects.total.level), "wirkung-summe"));
  } else {
    const column = columnOf(name, real);
    const numbers = [...levers.map((lever) => lever.effect), effects.together, effects.total.effect].map((effect) => at(effects, years, effect?.[column]));
    const text = amountFormat(numbers);
    rows.push(...levers.map((lever, i) => row(labelOf(lever), numbers[i].map(text))));
    if (levers.length > 1) rows.push(row(t("wirkung.zusammenwirken"), numbers.at(-2).map(text), "wirkung-rest"), row(t("wirkung.gesamt"), numbers.at(-1).map(text), "wirkung-summe"));
  }
  return el("table", { class: "wirkung-tabelle" }, el("caption", { class: "nur-vorlesen" }, t("wirkung.titel")), head(t("wirkung.kopf_einstellung"), years), el("tbody", {}, rows));
}

// Die kleine Tabelle einer Karte mit den drei Blöcken und davor ein Lesebeispiel mit den Zahlen eines Jahres.
export function cardEffect(effects, lever, real, years) {
  const since = lever.since;
  if (since === null) return [el("p", { class: "klein" }, t("wirkung.ohne_wirkung"))];
  const width = years.length + 1;
  const numbers = (name) => at(effects, years, lever.effect[columnOf(name, real)]);
  const otherStart = numbers(START).some((value) => value);
  const addedUp = ADDED_UP.filter(([name]) => name !== START || otherStart);
  const amount = amountFormat([...PER_YEAR, ...addedUp].map(([name]) => numbers(name)));
  const rows = (list) => list.map(([name, key], i) => row(t(key), numbers(name).map(amount), i === list.length - 1 ? "wirkung-summe" : ""));
  const level = levelFormat(effects.quantity);
  const without = at(effects, years, effects.reference.level);
  const own = at(effects, years, lever.level);
  const place = years[0] === since && years.length > 1 ? 1 : 0;
  const unit = laeufe.quantities[effects.quantity].unit;
  const withUnit = (value) => t(`einheit.${unit}`, { zahl: level(value) });
  const example = years[place] < since ? "" : t("wirkung.beispiel", {
    jahr: years[place],
    ergebnis: amount(numbers("result")[place]),
    seit: since,
    summe: amount(numbers("sum_result")[place]),
    zinsen: amount(numbers("sum_interest")[place]),
    start: otherStart ? t("wirkung.beispiel_start", { wert: amount(numbers(START)[place]) }) : "",
    grafik: withUnit(own[place]) === withUnit(without[place]) ? t("wirkung.beispiel_gleich") : t("wirkung.beispiel_grafik", { mit: withUnit(own[place]), ohne: withUnit(without[place]) }),
  });
  const below = effects.quantity.startsWith("fund") && [...without, ...own].some((value) => value !== null && value < 0);
  return [
    example ? el("p", { class: "klein wirkung-beispiel" }, example) : "",
    el(
      "div",
      { class: "wirkung-tabellenfeld" },
      el(
        "table",
        { class: "wirkung-tabelle klein" },
        el("caption", { class: "nur-vorlesen" }, t("wirkung.karte_titel")),
        head("", years),
        el("tbody", {}, blockHead(t("wirkung.block.jahr"), width), rows(PER_YEAR)),
        el("tbody", {}, blockHead(t("wirkung.block.summe", { jahr: since }), width), rows(addedUp)),
        el(
          "tbody",
          {},
          blockHead(t("wirkung.block.stand", { groesse: levelName(effects.quantity) }), width),
          row(t("wirkung.ohne"), without.map(level)),
          row(t("wirkung.mit"), own.map(level), "wirkung-summe"),
        ),
      ),
    ),
    el("p", { class: "klein" }, t(real ? "wirkung.zinsen_real" : "wirkung.zinsen_nominal"), below ? ` ${t("grafik.hinweis_unter_null")}` : ""),
  ];
}
