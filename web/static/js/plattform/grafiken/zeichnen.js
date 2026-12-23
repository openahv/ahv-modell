// VORLÄUFIG (132): zeigt die Werte als Tabelle. Die endgültige Fassung zeichnet.

import { clear, el } from "../bausteine.js";
import { formatNumber } from "../../format.js";

/**
 * Zeichnet eine Grafik.
 * @param {HTMLElement} host
 * @param {object} content Inhalt in der Form Content, Art «chart»
 * @param {object} values Werte in der Form ChartValues
 * @param {{ small?: boolean, onSpot?: (spot: string) => void }} [options]
 */
export function drawChart(host, _content, values, _options = {}) {
  clear(host).append(
    el(
      "div",
      { class: "tabellenrahmen" },
      el(
        "table",
        { class: "tabelle-daten" },
        Object.entries(values.series).map(([name, { x, y }]) =>
          el(
            "tr",
            {},
            el("th", { scope: "row" }, name),
            x.map((year, index) => el("td", {}, `${year}: ${y[index] === null ? "" : formatNumber(y[index], 1)}`)),
          ),
        ),
      ),
    ),
  );
}

/**
 * Dieselbe Grafik als Datei.
 * @param {"png" | "svg" | "csv"} _type
 * @returns {Promise<Blob>}
 */
export async function chartFile(_content, values, _type) {
  const rows = Object.entries(values.series).flatMap(([name, { x, y }]) => x.map((year, index) => [name, year, y[index] ?? ""].join(";")));
  return new Blob([["Reihe;Jahr;Wert", ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
}
