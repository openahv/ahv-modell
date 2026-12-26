// Was das Ergebnis eines Vorschlags für die Begründung hergibt, in Monaten und in der Reihenfolge, in der es dasteht. Gerechnet hat das Modell. Diese Datei
// liest ab, zieht zwei Stände voneinander ab, damit die Balken lückenlos aneinanderschliessen, und vergleicht mit dem Ziel. Fehlt etwas, steht null.

import { formatNumber } from "../../format.js";
import { formatMonths, monthsOf, OTHER_FROM, PAYERS, PERIODS } from "../zahlen.js";

const YEARS = [2050, 2070]; // für diese Jahre rechnet das Modell jede Massnahme einzeln, dazu für das Zieljahr
const NOISE = 1e-9; // zwei gleiche Rechnungen dürfen sich in der letzten Stelle unterscheiden

const isKnown = (value) => value !== null && value !== undefined;
const months = (ratio) => (isKnown(ratio) ? monthsOf(ratio) : null);
const minus = (one, other) => (one === null || other === null ? null : one - other);

/** Stand des Fonds Ende eines Jahres, in Prozent einer Jahresausgabe. */
const ratioIn = (run, year) => run?.yearly.fund_ratio[year - run.years.from] ?? null;

/** «Ende 2050 mindestens 100 Prozent», sobald Jahr und Wert dastehen. */
const isFundTest = ({ quantity, year, min }) => quantity === "fund_ratio" && isKnown(year) && isKnown(min);

function checkTest(test, run) {
  if (test.quantity === "fund_ratio") {
    if (!isFundTest(test)) return { test, state: "open" };
    const ratio = ratioIn(run, test.year);
    if (ratio === null) return { test, state: "unknown" };
    const met = ratio >= test.min - NOISE;
    // 99,8 Prozent heissen gerundet auch «12 Monate». Ohne das Wort «knapp» läse sich «12 von 12, verfehlt» wie ein Fehler.
    const close = !met && formatNumber(monthsOf(ratio), 1) === formatNumber(monthsOf(test.min), 1);
    return { test, state: met ? "met" : "missed", months: monthsOf(ratio), ratio, close };
  }
  if (!isKnown(test.never_until)) return { test, state: "open" };
  const used = run?.landmarks[test.landmark];
  if (used === undefined) return { test, state: "unknown" };
  return { test, state: used === null || used > test.never_until ? "met" : "missed", used };
}

// Der tiefste Stand bis 2070 und die Jahre, in denen der Fonds unter dem Richtwert des Gesetzes liegt, einer ganzen Jahresausgabe.
function courseOf(run) {
  if (!run) return null;
  const years = [];
  for (let year = 2026; year <= YEARS.at(-1); year += 1) if (ratioIn(run, year) !== null) years.push({ year, ratio: ratioIn(run, year) });
  if (!years.length) return null;
  const lowest = years.reduce((low, one) => (one.ratio < low.ratio ? one : low));
  const below = years.filter(({ ratio }) => ratio < 100 - NOISE).map(({ year }) => year);
  const [from, to] = [below[0] ?? null, below.at(-1) ?? null];
  return { lowest: { year: lowest.year, months: monthsOf(lowest.ratio) }, below: { from, to, count: below.length }, last: years.at(-1).year };
}

// Die Stufen vom geltenden Recht zum Vorschlag, eine je Massnahme. Was am Schluss fehlt, entsteht erst, weil die Massnahmen zusammen wirken.
function stepsOf(content, effects, starts, ends, year, others) {
  const names = [...content.steps.map(({ id }) => id), ...(effects.has("other") ? ["other"] : [])];
  let at = starts[year];
  const rows = names.map((id) => {
    const effect = effects.get(id) ?? null;
    const value = months(effect?.by_year[year]);
    const row = {
      id,
      months: value,
      later: others.map((other) => ({ year: other, months: months(effect?.by_year[other]) })),
      from: at,
      to: value === null || at === null ? at : at + value,
      whoPays: effect?.who_pays ?? null,
      legal: effect?.legal ?? null,
    };
    at = row.to;
    return row;
  });
  const known = rows.filter((row) => row.months !== null);
  const rest = (when) => {
    const sum = known.reduce((total, { id }) => total + (months(effects.get(id).by_year[when]) ?? 0), 0);
    const change = minus(ends[when], starts[when]);
    return change === null ? null : change - sum;
  };
  const together = rest(year);
  return {
    rows,
    together:
      together === null || (known.length < 2 && Math.abs(together) < 0.05)
        ? null
        : { months: together, later: others.map((other) => ({ year: other, months: rest(other) })), from: at, to: ends[year] },
  };
}

/**
 * Alles, was die Ansichten aus dem Ergebnis brauchen.
 * @param {object} content Form ProposalContent
 * @param {object | null} result Form Result, null solange nichts gerechnet ist
 */
export function readResult(content, result) {
  const run = result?.runs.base ?? null;
  const law = result?.without?.base ?? null;
  const effects = new Map((result?.effects ?? []).map((effect) => [effect.step, effect]));
  const goal = content.goal.tests.find(isFundTest) ?? null;
  const hasYear = (year) => [...effects.values()].some(({ by_year }) => year in by_year);
  const year = goal && hasYear(goal.year) ? goal.year : YEARS[0];
  const others = YEARS.filter((one) => one !== year);
  const at = (one) => Object.fromEntries([year, ...others].map((when) => [when, months(ratioIn(one, when))]));
  const [starts, ends] = [at(law), at(run)];
  const cases = Object.entries(result?.turning_points ?? {}).map(([ref, values]) => {
    const list = Object.entries(values).map(([name, by]) => ({ name, months: months(by[year]) }));
    const all = [...list.map((one) => one.months), ends[year]].filter(isKnown);
    return { ref, values: list, low: Math.min(...all), high: Math.max(...all), isKnown: list.some((one) => one.months !== null) };
  });
  return {
    isComputed: run !== null,
    year,
    others,
    target: goal && goal.year === year ? monthsOf(goal.min) : null,
    law: { months: starts, usedUp: law?.landmarks.fund_used_up_first, last: law?.years.to ?? null },
    whole: { months: ends, usedUp: run?.landmarks.fund_used_up_first, last: run?.years.to ?? null, course: courseOf(run) },
    own: result?.runs.own ? months(ratioIn(result.runs.own, year)) : null,
    ...stepsOf(content, effects, starts, ends, year, others),
    tests: content.goal.tests.map((test) => checkTest(test, run)),
    whoPays: result?.who_pays ?? null,
    alternative: (id) => months(result?.alternatives?.[id]?.[year]),
    cases: cases.sort((one, other) => other.high - other.low - (one.high - one.low)),
    model: result?.model ?? null,
  };
}

/** Wer wegen einer Massnahme mehr oder weniger zahlt: { name, values } je Zeitraum, in Milliarden pro Jahr. Wer kaum etwas merkt, fehlt. */
export function payersOf(whoPays) {
  const rows = [...PAYERS, "other"].map((name) => ({ name, values: PERIODS.map((period) => whoPays[period][name]) }));
  for (const name of ["federal", "cantons"])
    rows.push({ name: `outside_${name}`, values: PERIODS.map((period) => whoPays[period].outside?.[name] ?? 0) });
  return rows.filter(({ values }) => values.some((value) => Math.abs(value) >= OTHER_FROM));
}

const perMark = {
  fund_ratio: (value) => formatMonths(monthsOf(value)),
  mean_pension_2025_prices: (value) => formatNumber(value),
};
const inBillions = (value) => formatNumber(value / 1000, 1);

// Den Stand des Fonds und die Eckjahre enthalten schon die ganzen Läufe. So zeigt eine frisch eingefügte Zahl ihren Wert, bevor das Modell nachgerechnet hat.
function fromRuns({ kind, what, run, year }, result) {
  const whole = { alles: result?.runs?.base, ohne: result?.without?.base }[run];
  if (!whole) return undefined;
  if (kind === "m") return whole.landmarks[what];
  return kind === "q" && what === "fund_ratio" ? (ratioIn(whole, year) ?? undefined) : undefined;
}

/**
 * Der Text einer Zahl des Modells mitten im Satz, ohne Einheit. Die schreibt die Person dazu: der Fonds in Monaten, Renten in Franken, das übrige Geld in
 * Milliarden, was noch fehlt, in Punkten.
 * @param {{ mark: string, kind: "q" | "m" | "need", what: string, run: string }} part aus splitMarks()
 * @param {object | null} result
 * @param {string} never Wort für ein Jahr, das nie kommt
 * @returns {string | null} null, wenn das Modell dafür keine Zahl hat
 */
export function markText({ mark, kind, what, run, year }, result, never) {
  const known = result?.placeholders ?? {};
  const value = mark in known ? known[mark] : fromRuns({ kind, what, run, year }, result);
  if (value === undefined) return null;
  if (value === null) {
    // Bei einem Jahr heisst «keines»: Es kommt nie. Rechnet das Modell die Massnahme allein aber gar nicht, weiss das niemand.
    const alone = result.effects.find(({ step }) => step === run);
    return kind === "m" && (!alone || Object.values(alone.by_year).some(isKnown)) ? never : null;
  }
  if (kind === "m") return String(value);
  if (kind === "need") return formatNumber(value, 2);
  if (what in perMark) return perMark[what](value);
  return what.endsWith("_2025_prices") ? inBillions(value) : formatNumber(value, 1);
}
