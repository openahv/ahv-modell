// Was neben einer eigenen Grafik steht. Titel, Auswahl und Satz gehören der Person. Diese Zeilen schreibt die Seite, und niemand kann sie abschalten:
// was gemessen wird, welche Jahre fehlen, mit welcher Einstellung das Modell gerechnet hat und ob ein anderer Beginn die Richtung dreht.

import { describeSettings } from "../../beschreibung.js";
import { loadData } from "../daten.js";
import { textsOf } from "../texte.js";
import { isProposal, isRun, turnedSeries } from "./regeln.js";
import { shownDay } from "./saetze.js";

const MOST_WORDS = 4; // so viele Einstellungen stehen ausgeschrieben da

/** Eine Einstellung in Worten: «BFS Referenz, Rentenalter 66». */
export async function settingWords(t, { scenario, values }) {
  const base = t(`bfs.${scenario}`);
  if (!Object.keys(values).length) return base;
  const { annahmen } = await (await import("../arbeitsplatz/hebel.js")).loadLevers(); // eine halbe MB, darum erst wenn es sie braucht
  const words = describeSettings(annahmen, values, scenario).map(({ text }) => text);
  const more = words.length - MOST_WORDS;
  return [base, ...words.slice(0, MOST_WORDS), ...(more > 0 ? [t("eigen.und_weitere", { zahl: more })] : [])].join(", ");
}

/** Jahre mit einer Zahl. Eine Stufe gilt bis `until`. */
const yearsOf = (list) =>
  list.flatMap(({ x, y, until }) => [...x.filter((_, index) => y[index] !== null).map(Math.floor), ...(until ? [until] : [])]);

/** Was gemessen wird, die gezeigten Jahre und ob es mehr davon gibt. Im Bild stehen neben den Linien nur kurze Namen, darum stehen hier die ganzen. */
export function measureOf(t, { content, whole }, axis) {
  const { from, to } = content.x;
  const all = yearsOf(Object.values(whole.series));
  const [first, last] = [Math.min(...all), Math.max(...all)];
  const unit = content.index_year === undefined ? t("eigen.einheit", { einheit: axis }) : t("eigen.index", { jahr: content.index_year });
  const shown = { von: Math.max(from, first), bis: Math.min(to, last) };
  const isPart = shown.von > first || shown.bis < last;
  const names = Object.values(whole.series).map(({ label }) => label);
  // Balken und Flächen haben keinen Namen neben sich. In Grau gedruckt sagt nur die Reihenfolge, welche welche ist.
  const order = names.length > 1 ? { bar: "eigen.gezeigt_balken", stacked: "eigen.gezeigt_flaechen" }[content.form] : null;
  const sentences = [t(order ?? "eigen.gezeigt", { reihen: names.join(" · ") }), t("eigen.mass", { mass: unit, ...shown })];
  if (isPart) sentences.push(t("eigen.auswahl", { von: first, bis: last }));
  return sentences.join(" ");
}

/**
 * Alles für drawChart() und chartFile(). `resolved` kommt aus stand.js.
 * @param {object} content der gespeicherte Inhalt, mit den Einstellungen
 * @param {{ content: object, values: object, whole: object }} resolved
 * @param {{ axis: string, author: string, address: string }} about axis: das Wort der Achse (regeln.js)
 */
export async function aroundOwn(content, resolved, { axis, author, address }) {
  const t = await textsOf("grafiken");
  const names = Object.values(resolved.whole.series).map(({ label }) => label);
  const notes = [];
  const runs = content.series.flatMap((one, index) => (isRun(one) ? [{ ...one, name: names[index] }] : []));
  // Heisst eine Reihe nach ihrem Szenario, genügt ein Satz für alle. Hat die Person sie benannt, steht dabei, was gerechnet ist.
  const plain = runs.filter(({ label, setting }) => !label && !Object.keys(setting.values).length);
  if (plain.length) notes.push(t("eigen.geltendes_recht"));
  for (const { name, setting } of runs.filter((one) => !plain.includes(one)))
    notes.push(t("eigen.gerechnet_mit", { name, worte: await settingWords(t, setting) }));
  const foreign = content.series.filter(isProposal);
  if (foreign.length) notes.push(t("eigen.vorschlaege_mit", { szenario: t(`bfs.${foreign[0].scenario ?? "base"}`) }));
  for (const { proposal } of Object.values(resolved.whole.series)) if (proposal) notes.push(...aboutProposal(t, proposal));
  if (Object.values(resolved.whole.series).some((one) => one.year_end)) notes.push(t("eigen.jahresende"));
  const last = (await loadData("laeufe")).model.last_year_of_bsv_comparison;
  if (runs.length + foreign.length && content.x.to > last) notes.push(t("eigen.nach_bsv", { jahr: last }));
  for (const index of turnedSeries(resolved.content, resolved.whole)) {
    const { x, y } = resolved.whole.series[`s${index + 1}`];
    const end = Math.min(content.x.to, Math.floor(x.at(-1)));
    const values = { name: names[index], von: Math.max(content.x.from, Math.ceil(x[0])), seit: Math.ceil(x[0]), bis: end };
    notes.push(t(isRising(x, y, content.x) ? "eigen.dreht_steigt" : "eigen.dreht_sinkt", values));
  }
  return { author, address, measure: measureOf(t, resolved, axis), note: notes.join(" ") };
}

/** Was die Seite des Vorschlags selbst auch sagt: zurückgezogen, berichtigt, schon eine neuere Fassung, anderes Modell. */
const aboutProposal = (t, { kennung, withdrawn, newest, corrected, isOther }) =>
  [
    withdrawn && t("eigen.vorschlag_zurueck", { kennung, tag: shownDay(withdrawn) }),
    corrected && t("eigen.vorschlag_berichtigt", { kennung, tag: shownDay(corrected) }),
    newest && t("eigen.vorschlag_neuer", { kennung, nummer: newest }),
    isOther && t("eigen.vorschlag_modell", { kennung }),
  ].filter(Boolean);

function isRising(x, y, { from, to }) {
  const shown = x.flatMap((year, index) => (year >= from && year <= to && y[index] !== null ? [y[index]] : []));
  return shown.at(-1) > shown[0];
}
