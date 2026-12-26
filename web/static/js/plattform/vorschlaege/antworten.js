// Die vier Antworten zu einem Vorschlag: Was? Wirkung? Wer zahlt? Was braucht es? Alles kommt aus dem Ergebnis (Form Result), gerechnet wird nichts ausser
// der Umrechnung in Monate. Fehlt ein Wert, steht «nicht gerechnet», nie 0. Vorher muss startPage() oder ready() gelaufen sein.
//
//   const ctx = { t: await textsOf("vorschlag"), words: await textsOf("begruendung") };
//   fourAnswers(ctx, { summary, content, result, known })

import { wordsOf } from "../arbeitsplatz/teile.js";
import { el, monthsInWords } from "../bausteine.js";
import { formatNumber } from "../../format.js";
import { formatMonths, monthsOf, PAYERS, PERIODS } from "../zahlen.js";
import { shorten } from "./kuerzen.js";

export const ANSWER_YEARS = [2050, 2070];
const NOTABLE = 0.05; // Milliarden im Jahr, darunter rundet es auf null
const WAYS = ["ordinance", "law", "constitution"]; // aufsteigend, der höchste zählt

/** Monate im Fonds Ende eines Jahres, oder null. run: «base», «low», «high» oder «own». law: mit geltendem Recht. */
export function fundMonths(result, year, run = "base", { law = false } = {}) {
  const series = (law ? result?.without : result?.runs)?.[run];
  const ratio = series?.yearly.fund_ratio[year - series.years.from];
  return ratio === null || ratio === undefined ? null : monthsOf(ratio);
}

/** «reicht für 12 Monate», «es fehlen 3 Monate» oder «nicht gerechnet». */
export const monthsText = (t, months) => (months === null ? t("vorschlag.nicht_gerechnet") : monthsInWords(months));

/** Der höchste Weg ins Recht aus allen Massnahmen, dazu ob etwas nicht geklärt ist. null: nicht gerechnet. */
export function legalPath(result) {
  const list = (result?.effects ?? []).flatMap(({ legal }) => (legal ? [legal] : []));
  if (!list.length) return null;
  const highest = Math.max(...list.map(({ path }) => WAYS.indexOf(path)));
  return { path: WAYS[highest] ?? "unclear", unclear: list.some(({ path, unclear }) => unclear || path === "unclear") };
}

// Jahre, in denen die Stufen einer Einstellung beginnen. 0: gilt sofort
const startsOf = (setting) => (setting?.reform ? [setting.reform, ...(setting.reform.then ?? [])].map((stage) => stage.start ?? 0) : [0]);

/**
 * Wann die Massnahmen beginnen: first ist die früheste, last die späteste Stufe. null, wenn keine Massnahme da ist.
 * @param {object} known daten/recht/regler.json
 */
export function startYears(content, known) {
  const years = Object.entries(content.settings.values)
    .filter(([id]) => known.levers[id]?.measure === true)
    .flatMap(([, setting]) => startsOf(setting));
  return years.length ? { first: Math.min(...years), last: Math.max(...years) } : null;
}

/** Der Satz dazu, wenn etwas erst nach dem letzten gezeigten Jahr beginnt, sonst null. */
export function lateNote(t, content, known) {
  const starts = startYears(content, known);
  const end = ANSWER_YEARS.at(-1);
  if (!starts || starts.last <= end) return null;
  const key = starts.first > end ? "spaet.alles" : "spaet.teil";
  return el("p", { class: "v-late" }, t(key, { jahr: starts.first > end ? starts.first : starts.last, ende: end }));
}

const whatAnswer = ({ words }, summary, result) => el("p", { class: "r-words" }, wordsOf({ t: words, result }, summary));

/** Der Fonds in Monaten, mit und ohne Vorschlag, dazu wie weit es je nach Bevölkerung auseinandergeht. */
export function effectAnswer({ t }, result) {
  const number = (months) => (months === null ? t("vorschlag.nicht_gerechnet") : formatMonths(months));
  const row = (key, cell, more = {}) =>
    el(
      "tr",
      more,
      el("th", { scope: "row" }, t(key)),
      ANSWER_YEARS.map((year) => el("td", {}, cell(year))),
    );
  return el(
    "table",
    { class: "v-effect" },
    el("caption", {}, t("wirkung.fonds")),
    el(
      "thead",
      {},
      el(
        "tr",
        {},
        el("td", { class: "klein" }, t("wirkung.einheit")),
        ANSWER_YEARS.map((year) => el("th", { scope: "col" }, t("wirkung.ende", { jahr: year }))),
      ),
    ),
    el(
      "tbody",
      {},
      row("wirkung.mit", (year) => el("strong", {}, number(fundMonths(result, year)))),
      row(
        "wirkung.spanne",
        (year) => t("wirkung.bis", { tief: number(fundMonths(result, year, "low")), hoch: number(fundMonths(result, year, "high")) }),
        { class: "klein" },
      ),
      row("wirkung.ohne", (year) => number(fundMonths(result, year, "base", { law: true }))),
    ),
  );
}

/** Alle Gruppen eines Zeitraums als [Name, Milliarden pro Jahr]. */
function groupsOf(t, entry) {
  const groups = [...PAYERS, "other"].map((name) => [t(`traeger.${name}`), entry[name]]);
  for (const name of ["federal", "cantons"]) if (entry.outside) groups.push([t(`traeger.outside_${name}`), entry.outside[name]]);
  return groups;
}

/** Wer in einem Zeitraum mehr trägt und wer entlastet wird, je das Grösste zuerst. Beides steht immer da, sonst fehlte die halbe Antwort. */
export function payersText(t, entry) {
  const list = (groups) => groups.map(([name, value]) => `${name} ${formatNumber(Math.abs(value), 1)}`).join(", ");
  let groups = groupsOf(t, entry);
  // Tragen beide gleich viel, wie es die Verfassung verlangt, genügt eine Zahl
  const { employees, employers } = entry;
  if (Math.abs(employees) >= NOTABLE && formatNumber(employees, 1) === formatNumber(employers, 1))
    groups = [[t("last.beide"), employees], ...groups.slice(2)];
  const more = groups.filter(([, value]) => value >= NOTABLE).sort((a, b) => b[1] - a[1]);
  const less = groups.filter(([, value]) => value <= -NOTABLE).sort((a, b) => a[1] - b[1]);
  if (!more.length) return less.length ? t("last.entlastet", { liste: list(less) }) : t("last.niemand");
  return [t("last.mehr", { liste: list(more) }), less.length ? t("last.weniger", { liste: list(less) }) : null].filter(Boolean).join(" ");
}

/**
 * Beide Zeiträume untereinander. Auf dem Handy steht nur der erste sicher auf dem ersten Bildschirm. Ist der zweite anders, sagt es dort ein Satz,
 * sonst sähe es aus, als bliebe es dabei.
 */
export function payAnswer({ t }, whoPays) {
  const texts = PERIODS.map((period) => (whoPays ? payersText(t, whoPays[period]) : t("vorschlag.nicht_gerechnet")));
  const later = PERIODS[1].split("_")[0];
  const more = texts[0] === texts[1] ? null : [" ", el("a", { class: "v-later", href: `#ab-${later}` }, t("last.spaeter", { jahr: later }))];
  return [
    el("p", { class: "klein" }, t("last.einheit")),
    PERIODS.map((period, index) =>
      el("p", index ? { id: `ab-${later}` } : {}, el("strong", {}, `${t(`traeger.${period}`)}: `), texts[index], index ? null : more),
    ),
    el("p", { class: "klein" }, t("last.preise")),
  ];
}

export function needAnswer({ t }, result) {
  const way = legalPath(result);
  if (!way) return el("p", {}, t("vorschlag.nicht_gerechnet"));
  return [el("p", {}, t(`brauchtes.${way.path}`)), way.unclear && way.path !== "unclear" ? el("p", {}, t("brauchtes.offen")) : null];
}

/** Die vier Antworten als Liste. */
export function fourAnswers(ctx, { summary, content, result, known }) {
  const { t } = ctx;
  const one = (key, ...body) => el("div", { class: `v-${key}` }, el("dt", {}, t(`frage.${key}`)), el("dd", {}, body));
  const what = one("was", whatAnswer(ctx, summary, result));
  shorten(what, [t("kurz.mehr"), t("kurz.zusammenfassung")], (button) => what.lastElementChild.append(button));
  return el(
    "dl",
    { class: "v-answers" },
    what,
    one("wirkung", el("div", { class: "v-slide" }, effectAnswer(ctx, result)), lateNote(t, content, known)),
    one("zahlt", payAnswer(ctx, result?.who_pays ?? null)),
    one("braucht", needAnswer(ctx, result)),
  );
}
