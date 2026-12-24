// Die Grafik auf der Seite, ohne Titel und Quelle, die dort als Text stehen. Der Bau zeichnet sie in zwei Breiten in die Seite, damit sie sofort da ist.
// Danach zeichnet der Browser dieselbe in seiner Breite.

import { buildMini, buildPlot, describe } from "./aufbau.js";
import { shape } from "./knoten.js";
import { boundaryTexts } from "./tafel.js";

const NARROW = 520;

/**
 * @param {object} content Form Content, Art «chart»
 * @param {object} values Form ChartValues
 * @param {number} width Breite in Pixel
 * @param {(key: string, values?: object) => string} t Sätze aus grafiken.yaml
 * @param {{ height?: number, size?: number, measure?: string }} [more]
 * @returns {{ svg: object, plot: object, width: number, height: number }}
 */
export function pagePlot(content, values, width, t, { height = null, size = null, measure = "" } = {}) {
  const narrow = width < NARROW;
  const tall = height ?? Math.round(narrow ? Math.max(230, width * 0.72) : Math.min(430, width * 0.52));
  const plot = buildPlot(content, values, {
    width,
    height: tall,
    size: size ?? (narrow ? 12.5 : 13.5),
    notes: !narrow,
    texts: { boundary: (year, kind) => boundaryTexts(year, kind, t) },
  });
  const svg = shape(
    "svg",
    { viewBox: `0 0 ${width} ${tall}`, width, height: tall, role: "img", "aria-label": describe(content, measure) },
    plot.shapes,
  );
  return { svg, plot, width, height: tall };
}

/** Die kleine Fassung für eine Karte. Sie ist nur Beigabe, die Frage steht als Titel daneben. */
export function cardPlot(content, values) {
  const { shapes, width, height } = buildMini(content, values);
  return shape("svg", { viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true", preserveAspectRatio: "none" }, shapes);
}
