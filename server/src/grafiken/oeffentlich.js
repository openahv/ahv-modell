// Was andere von einer eigenen Grafik oder einem Vortrag bekommen. Der Baustein «oeffentlich» (131) ruft das auf, bevor er eine Fassung ablegt und bevor
// er einen geheimen Link beantwortet.

/** Welche Felder eine Folie je Vorlage zeigt. Alles andere bleibt bei der Person, auch was von einer früheren Vorlage liegen blieb. */
const SHOWN = {
  title: ["text"],
  chart: ["text", "chart"],
  two_charts: ["charts"],
  number: ["text", "number"],
  text: ["text", "points"],
  sources: [],
};
const pick = (from, names) => Object.fromEntries(names.filter((name) => name in from).map((name) => [name, from[name]]));

/**
 * Der Inhalt ohne alles Private. Notizen zu Folien sieht nie jemand anderes.
 * @param {"proposal" | "chart" | "deck"} kind
 * @param {object} content geprüfter Inhalt
 */
export function forOthers(kind, content) {
  if (kind !== "deck") return content;
  return { format: content.format, slides: content.slides.map((slide) => pick(slide, ["id", "layout", "title", ...SHOWN[slide.layout]])) };
}
