// VORLÄUFIG (132): eine erfundene Reihe, die mit keiner echten Zahl zu verwechseln ist.

import { currentModel } from "../modell.js";

/**
 * Die gezeigten Werte einer Grafik oder von Folien, je Reihe. Die Freigabe legt sie ab, damit eine Fassung bleibt, wie sie war.
 * @param {object} _content Inhalt in der Form Content, Art «chart» oder «deck»
 * @returns {Promise<object>} Form ChartValues
 */
export async function computeValues(_content) {
  return {
    model: await currentModel(),
    series: { beispiel: { x: [2025, 2030, 2035, 2040], y: [1, 2, 3, 4], unit: "Beispiel" } },
    computed_at: new Date().toISOString(),
  };
}
