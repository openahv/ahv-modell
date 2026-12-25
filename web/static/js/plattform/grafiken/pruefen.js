// Dieselbe Prüfung wie auf dem Server (server/src/grafiken/pruefen.js), für den nachgestellten Server der Vorschau. Ein Test gibt beiden dieselben Fälle.
// problemsOf und FORMS bringt der Aufrufer mit, denn die echte Seite braucht beides nie.

const MOST = { runs: 12, settings: 20_000 };

const isRun = ({ ref }) => ref.startsWith("lauf:");
const isFact = ({ ref }) => ref.startsWith("fakt:");
const factOf = ({ ref }) => ref.slice("fakt:".length).split("/")[0];

function problemInSeries(one) {
  if (!isRun(one)) return "label" in one ? "label" : "setting" in one ? "setting" : null;
  if (!("setting" in one)) return "setting";
  return JSON.stringify(one.setting).length > MOST.settings ? "setting" : null;
}

// Auch ein fremder Vorschlag zählt: Jeden holt der Browser einzeln
const runsIn = (series) => series.filter((one) => !isFact(one)).map((one) => (isRun(one) ? JSON.stringify(one.setting) : one.ref));

// Der Weg zum ersten Feld einer Grafik, das nicht stimmt. Die Form stimmt schon.
function problemInRules({ form, x, index_year: indexYear, series, marks }) {
  for (const [index, one] of series.entries()) {
    const field = problemInSeries(one);
    if (field) return `series.${index}.${field}`;
  }
  if (x.from >= x.to) return "x.to";
  if (indexYear !== undefined && form !== "line") return "index_year";
  // Übereinander steht nur, was zusammen ein Ganzes ist. Das wissen wir nur bei Reihen aus derselben Faktengrafik.
  if (form === "stacked" && series.some((one) => !isFact(one) || factOf(one) !== factOf(series[0]))) return "form";
  for (const [list, entries] of Object.entries({ series, marks })) {
    const ids = entries.map(({ id }) => id);
    const twice = ids.findIndex((id, index) => ids.indexOf(id) !== index);
    if (twice >= 0) return `${list}.${twice}.id`;
  }
  return null;
}

/** Der Weg zum ersten Feld, das nicht stimmt, zum Beispiel «series.0.setting». Null, wenn alles gut ist. */
export function problemInChart(content, problemsOf, FORMS) {
  const [wrong] = problemsOf(FORMS.ChartContent, content);
  if (wrong) return wrong.field || "format";
  return problemInRules(content) ?? (new Set(runsIn(content.series)).size > MOST.runs ? "series" : null);
}

const isOwn = (chart) => chart !== null && typeof chart === "object";

// Alle eigenen Grafiken einer Folie mit dem Weg dorthin, auch jene, die nur noch da liegen, weil die Vorlage gewechselt hat.
const chartsOf = ({ chart = null, charts = [] }) =>
  [["chart", chart], ...charts.map((one, index) => [`charts.${index}`, one])].filter(([, one]) => isOwn(one));

/** Wie problemInChart(), für Folien. */
export function problemInDeck(content, problemsOf, FORMS) {
  const [wrong] = problemsOf(FORMS.DeckContent, content);
  if (wrong) return wrong.field || "format";
  const seen = new Set();
  const runs = new Set();
  for (const [index, slide] of content.slides.entries()) {
    if (seen.has(slide.id)) return `slides.${index}.id`;
    seen.add(slide.id);
    for (const [place, chart] of chartsOf(slide)) {
      const field = problemInRules(chart);
      if (field) return `slides.${index}.${place}.${field}`;
      for (const run of runsIn(chart.series)) runs.add(run);
    }
    if (slide.number) {
      const field = problemInSeries(slide.number.series);
      if (field) return `slides.${index}.number.series.${field}`;
      for (const run of runsIn([slide.number.series])) runs.add(run);
    }
    if (runs.size > MOST.runs) return `slides.${index}`;
  }
  return null;
}
