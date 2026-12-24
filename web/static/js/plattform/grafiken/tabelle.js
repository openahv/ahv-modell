// Die Zahlen einer Grafik als Tabelle: auf der Seite und als Datei für Excel. Ohne Seite und ohne Browser, darum schreibt der Bau dieselbe Datei.

import { describe } from "./aufbau.js";
import { seriesOf, valueAt, valueText } from "./reihen.js";
import { badgesOf } from "./tafel.js";

const MONTHS = "Januar Februar März April Mai Juni Juli August September Oktober November Dezember".split(" ");

/** Ein Jahr, wie es in einer Tabelle steht. Eine Stufe mitten im Jahr nennt den Monat: 1975,5 ist «Juli 1975». */
export function yearText(year) {
  const whole = Math.floor(year);
  return whole === year ? String(year) : `${MONTHS[Math.round((year - whole) * 12)]} ${whole}`;
}

/** Die Reihen einer Grafik ungekürzt, auch jene, die nur in der Tabelle stehen. */
function columnsOf(content, values, columns) {
  const keys = columns ?? content.series.map((_, index) => `s${index + 1}`);
  const own = Object.fromEntries(keys.map((key, index) => [`s${index + 1}`, values.series[key]]));
  return seriesOf({ ...content, x: { from: -Infinity, to: Infinity }, series: keys.map(() => ({})) }, { series: own });
}
const yearsOf = (series) => [...new Set(series.flatMap((one) => one.points.map(([year]) => year)))].sort((a, b) => a - b);

/** Namen der Spalten, mit Einheit. */
export function headingsOf(content, values, t, columns = null) {
  const series = columnsOf(content, values, columns);
  return [t(content.form === "step" ? "tabelle.ab" : "tabelle.jahr"), ...series.map((one) => `${one.label} (${one.unit})`)];
}

/** Zeilen für die Seite, das neuste Jahr zuerst. null heisst: keine Zahl. */
export function rowsOf(content, values, columns = null) {
  const series = columnsOf(content, values, columns);
  return yearsOf(series)
    .reverse()
    .map((year) => [
      yearText(year),
      ...series.map((one) => {
        const value = valueAt(one, year, one.steps ? "step" : "line");
        return value === null ? null : valueText({ ...one, unit: one.unit === "Prozent" ? "Prozent" : "" }, value);
      }),
    ]);
}

// Zehn Stellen sind mehr, als jede Quelle hat. Ohne sie stünden Reste der Rechnung da.
const numberCell = (value) => (value === null || value === undefined ? "" : String(Number(value.toPrecision(10))));

/** Ein Feld der Datei. Was Excel für eine Formel halten könnte, verliert sein erstes Zeichen. */
function textCell(text) {
  const safe = String(text)
    .replace(/^[=+@\t\r-]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return /[;"]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/**
 * Die Tabelle als Datei für Excel in der Schweiz: Strichpunkte, Dezimalpunkte, Umlaute. Oben die Zahlen, das älteste Jahr zuerst. Darunter, nach einer
 * leeren Zeile, was zu ihnen gehört: Frage, Quelle, Stand, Erlaubnis und Adresse.
 * @param {import("./tafel.js").Card} card
 * @param {(key: string, values?: object) => string} t
 * @param {{ columns?: string[] | null, inputs?: { label: string, x: number[], y: number[] }[] }} [more] inputs: die amtlichen Zahlen, aus denen gerechnet wurde
 */
export function tableFile(card, t, { columns = null, inputs = [] } = {}) {
  const { content, values } = card;
  const series = columnsOf(content, values, columns);
  const raw = [...series.map((one) => new Map(one.points)), ...inputs.map(({ x, y }) => new Map(x.map((year, index) => [year, y[index]])))];
  const years = [...new Set(raw.flatMap((one) => [...one.keys()]))].sort((a, b) => a - b);
  const lines = [
    [...headingsOf(content, values, t, columns), ...inputs.map(({ label }) => label)].map(textCell),
    ...years.map((year) => [yearText(year), ...raw.map((one) => numberCell(one.get(year)))]),
    [],
    ...[
      [t("tabelle.frage"), content.title],
      [t("tabelle.gezeigt"), card.measure ?? describe(content)],
      [
        t("tabelle.art"),
        badgesOf(content, values, t, card.author)
          .map(([, text]) => text)
          .join(", "),
      ],
      ...card.sources.map((text) => [t("tabelle.quelle"), text]),
      [t("tabelle.stand"), card.as_of],
      ...(card.breaks ?? []).map(({ text }) => [t("tabelle.hinweis"), text]),
      [t("tabelle.erlaubnis"), card.author ? t("bild.nicht_von_uns", { name: card.author }) : t("bild.erlaubnis_lang")],
      [t("tabelle.adresse"), `https://${card.address}`],
    ].map((line) => line.map(textCell)),
  ];
  return `\ufeff${lines.map((line) => line.join(";")).join("\r\n")}\r\n`;
}
