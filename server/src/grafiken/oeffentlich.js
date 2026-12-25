// Was andere von einer eigenen Grafik oder einem Vortrag bekommen. Der Baustein «oeffentlich» (131) ruft das auf, bevor er eine Fassung ablegt und bevor
// er einen geheimen Link beantwortet.

/** Welche Felder eine Folie je Vorlage zeigt. Alles andere bleibt bei der Person, auch was von einer früheren Vorlage liegen blieb. */
const SHOWN = {
  title: ["text", "source"],
  chart: ["text", "source", "chart"],
  two_charts: ["source", "charts"],
  number: ["text", "source", "number"],
  text: ["text", "source", "points"],
  sources: ["source"],
};
// Auf einer Folie steht nie eine Deutung unter der Grafik. Blieb in ihr eine liegen, sieht sie auch niemand.
const withoutOpinion = (chart) => (chart !== null && typeof chart === "object" ? (({ opinion: _opinion, ...rest }) => rest)(chart) : chart);
const CLEANED = { chart: withoutOpinion, charts: (charts) => charts.map(withoutOpinion) };
const pick = (from, names) =>
  Object.fromEntries(names.filter((name) => name in from).map((name) => [name, CLEANED[name]?.(from[name]) ?? from[name]]));

/**
 * Der Inhalt ohne alles Private. Notizen zu Folien sieht nie jemand anderes.
 * @param {"proposal" | "chart" | "deck"} kind
 * @param {object} content geprüfter Inhalt
 */
export function forOthers(kind, content) {
  if (kind !== "deck") return content;
  return { format: content.format, slides: content.slides.map((slide) => pick(slide, ["id", "layout", "title", ...SHOWN[slide.layout]])) };
}
