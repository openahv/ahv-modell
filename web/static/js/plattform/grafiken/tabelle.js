// Die Zahlen einer Grafik als Tabelle: auf der Seite und als Datei für Excel. Ohne Seite und ohne Browser, darum schreibt der Bau dieselbe Datei.

import { describe } from "./aufbau.js";
import { seriesOf, valueAt, valueText, yearText } from "./reihen.js";
import { badgesOf } from "./tafel.js";

/** Die Reihen einer Grafik ungekürzt, auch jene, die nur in der Tabelle stehen. Sie heissen wie im Bild. */
function columnsOf(content, values, columns) {
  const keys = columns ?? content.series.map((_, index) => `s${index + 1}`);
  const own = Object.fromEntries(keys.map((key, index) => [`s${index + 1}`, values.series[key]]));
  return seriesOf(
    { ...content, x: { from: -Infinity, to: Infinity }, series: keys.map((key) => ({ label: content.series[Number(key.slice(1)) - 1]?.label })) },
    { series: own },
  );
}
const yearsOf = (series) => [...new Set(series.flatMap((one) => one.points.map(([year]) => year)))].sort((a, b) => a - b);

/** Namen der Spalten, mit Einheit. Nennt eine Stufe nur die Jahre, in denen sich etwas ändert, steht in der ersten «gilt ab». */
export function headingsOf(content, values, t, columns = null) {
  const series = columnsOf(content, values, columns);
  const years = yearsOf(series);
  const changes = content.form === "step" && years.some((year, index) => index > 0 && year - years[index - 1] > 1);
  return [t(changes ? "tabelle.ab" : "tabelle.jahr"), ...series.map((one) => (one.unit ? `${one.label} (${one.unit})` : one.label))];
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

/** Ein Feld der Datei. Excel hält für eine Formel, was mit =, + oder @ beginnt. Ein Leerzeichen davor macht Text daraus, und nichts geht verloren. */
function textCell(text) {
  const plain = String(text).replace(/\s+/g, " ").trim().replace(/^-/, "−");
  const safe = /^[=+@]/.test(plain) ? ` ${plain}` : plain;
  return /[;"]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Das Jahr in der Datei. «Juli 1975» hielte Excel für ein Datum und schriebe «Jul 75». */
const yearCell = (year) => (Number.isInteger(year) ? String(year) : yearText(year).replace(/^(\S+) (\d{4})$/, "$2 ($1)"));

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
    ...years.map((year) => [yearCell(year), ...raw.map((one) => numberCell(one.get(year)))]),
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
      ...(card.as_of ? [[t("tabelle.abgerufen"), card.as_of]] : []),
      ...(card.computed ? [[t("tabelle.gerechnet"), card.computed]] : []),
      ...(card.breaks ?? []).map(({ text }) => [t("tabelle.hinweis"), text]),
      [t("tabelle.erlaubnis"), card.author ? t("bild.nicht_von_uns", { name: card.author }) : t("bild.erlaubnis_lang")],
      [t("tabelle.adresse"), `https://${card.address}`],
    ].map((line) => line.map(textCell)),
  ];
  return `\ufeff${lines.map((line) => line.join(";")).join("\r\n")}\r\n`;
}
