// Eigene Grafiken und Folien: Form, Grenzen, Kennungen und was zusammenpasst. Diese Datei zeichnet nichts und lädt nichts.
//
// Die Form steht in der Schnittstelle (ChartContent, DeckContent). Dieselben Regeln prüft der Server (server/src/grafiken/pruefen.js), ein Test
// vergleicht beide. So schreibt niemand etwas, das der Server nachher ablehnt.

/** Wie viel in eine Grafik und in einen Vortrag passt. */
export const MOST = { series: 6, marks: 6, slides: 60, points: 7, runs: 12 };

/** Wie viele Zeichen in jedes Feld passen, das die Person schreibt. */
export const LENGTH = { title: 160, statement: 240, label: 60, mark: 120, opinion: 1200, text: 600, source: 240, point: 160, notes: 4000 };

const LETTER = { series: "r", marks: "p", slides: "f" };

/**
 * Eine neue Kennung, zum Beispiel «r48213». Zufällig statt der Reihe nach: Zwei Geräte ohne Verbindung vergeben so nie dieselbe. Die einer Reihe ist kurz,
 * denn sie steht in den Marken im Satz: {r48213@2040}. So zeigt eine Marke auch nach dem Umordnen auf dieselbe Reihe.
 * @param {"series" | "marks" | "slides"} list
 * @param {{ id: string }[]} [taken] was es in dieser Liste schon gibt
 */
export function newPart(list, taken = []) {
  const [first, span] = list === "series" ? [1000, 99_000] : [100_000, 899_900_000];
  for (;;) {
    const id = `${LETTER[list]}${first + (crypto.getRandomValues(new Uint32Array(1))[0] % span)}`;
    if (!taken.some((one) => one.id === id)) return id;
  }
}

export const emptyChart = () => ({ format: 1, form: "line", x: { from: 1990, to: 2025 }, series: [], marks: [] });

/** Was auf einer neuen Folie steht, je Vorlage. */
export function newSlide(layout) {
  const more = { chart: { chart: null }, two_charts: { charts: [null, null] }, text: { points: [""] }, title: { text: "" } }[layout];
  return { id: newPart("slides"), layout, title: "", notes: "", ...more };
}
const isOwn = (chart) => chart !== null && typeof chart === "object";
/** Auf einer Folie steht nie eine Deutung unter der Grafik. Blieb in ihr eine liegen, geht sie nicht mit. */
const withoutOpinion = (chart) => (isOwn(chart) ? (({ opinion: _opinion, ...rest }) => rest)(chart) : chart);

/** Folien ohne Notizen. So geht ein Vortrag an andere. Was von einer früheren Vorlage liegen blieb, fehlt darin auch. */
export function withoutNotes(content) {
  const FIELDS = {
    title: ["text", "source"],
    chart: ["text", "source", "chart"],
    two_charts: ["source", "charts"],
    number: ["text", "source", "number"],
    text: ["text", "source", "points"],
    sources: ["source"],
  };
  const shown = (slide, name) =>
    name === "chart" ? withoutOpinion(slide.chart) : name === "charts" ? slide.charts.map(withoutOpinion) : slide[name];
  return {
    ...content,
    slides: content.slides.map((slide) =>
      Object.fromEntries(
        ["id", "layout", "title", ...FIELDS[slide.layout]].filter((name) => name in slide).map((name) => [name, shown(slide, name)]),
      ),
    ),
  };
}
export const emptyDeck = () => ({ format: 1, slides: [newSlide("title")] });

// ---- Zusammenführen zweier Geräte (arbeitsplatz/zusammenfuehren.js) ---------------------------------------------------------------------------------

const WHOLE = new Set(["x", "setting", "chart", "charts", "number", "points"]);
/** Was ein Stück ist: der Zeitraum, eine Einstellung, eine ganze Grafik auf einer Folie. Halb von hier und halb von dort ergäbe etwas, das niemand wollte. */
export const rules = { whole: (path) => WHOLE.has(path.at(-1)), quiet: () => false };

// ---- Reihen, die man wählen kann (daten/fakten/reihen.json) -------------------------------------------------------------------------------------------

/**
 * @typedef {object} Offer eine Reihe zur Wahl
 * @property {string} ref «fakt:<name>/<reihe>», «lauf:<grösse>» oder «vorschlag:<kennung>/<fassung>»
 * @property {string} name steht für sich, ohne die Grafik, aus der sie stammt
 * @property {string} axis nur Reihen mit demselben Wort teilen sich eine Achse
 * @property {number} from
 * @property {number} to
 * @property {{ name: string, title: string, group: string, form: string } | null} fact null bei einer Grösse des Modells
 */

/** @returns {Map<string, Offer>} */
export function offersOf({ facts, model }, { from, to }) {
  const offers = new Map();
  for (const { series, ...fact } of facts)
    for (const { id, alone, alone_short: short, ...one } of series)
      offers.set(`fakt:${fact.name}/${id}`, { ref: `fakt:${fact.name}/${id}`, name: alone, short, ...one, fact });
  for (const { id, alone, alone_short: short, ...one } of model)
    offers.set(`lauf:${id}`, { ref: `lauf:${id}`, name: alone, short, ...one, from, to, fact: null });
  return offers;
}

const PROPOSAL = /^vorschlag:([2-9A-HJKMNP-TV-Z]{6})\/([1-9]\d{0,3})$/;
const LAST_YEAR = 2070; // so weit reichen die abgelegten Zahlen eines Vorschlags
export const isRun = ({ ref }) => ref.startsWith("lauf:");
export const isProposal = ({ ref }) => ref.startsWith("vorschlag:");
/** @returns {{ code: string, edition: string }} */
export const proposalOf = ({ ref }) => {
  const [, code, edition] = PROPOSAL.exec(ref);
  return { code, edition };
};

/** Der Fonds in Monaten. Ihn zeigt eine Reihe aus einem Vorschlag. @returns {Offer} */
export const fundOf = (offers) => [...offers.values()].find(({ column }) => column === "fund_ratio");
/** Was es zu einer Reihe gibt. Ein Vorschlag steht nie in der Auswahl. Er hat dieselbe Achse wie der Fonds im Modell, so kommen beide in ein Bild. */
export function offerOf(offers, ref) {
  if (!PROPOSAL.test(ref)) return offers.get(ref);
  const fund = fundOf(offers);
  return { ...fund, ref, to: Math.min(fund.to, LAST_YEAR) };
}
const known = (content, offers) => content.series.map(({ ref }) => offerOf(offers, ref)).filter(Boolean);

/** Die Wörter für die Achse. Mehr als eines heisst: So geht es nicht in ein Bild, ausser als Index. */
export const axesOf = (content, offers) => [...new Set(known(content, offers).map(({ axis }) => axis))];

/** Stehen hier Reihen, die zusammen ein Ganzes sind? Nur die darf man stapeln, sonst zeigte die Höhe etwas, das es nicht gibt. */
export function canStack(content, offers) {
  const list = known(content, offers);
  return list.length > 1 && list.every(({ fact }) => fact?.form === "stacked" && fact.name === list[0].fact.name);
}

/** Der ganze Zeitraum, für den es zu den gewählten Reihen Zahlen gibt. */
export function spanOf(content, offers) {
  const list = known(content, offers);
  return list.length ? { from: Math.min(...list.map(({ from }) => from)), to: Math.max(...list.map(({ to }) => to)) } : null;
}

/**
 * Warum sich diese Grafik nicht zeichnen lässt. Hier ist die Grenze fest: Es gibt kein Bild, bis es behoben ist.
 * @returns {null | "empty" | "axes" | "stack" | "index" | "years"}
 */
export function blockedBy(content, offers) {
  if (!content.series.length) return "empty";
  if (content.x.from >= content.x.to) return "years";
  if (content.form === "stacked" && !canStack(content, offers)) return "stack";
  if (axesOf(content, offers).length > 1 && content.index_year === undefined) return "axes";
  const { index_year: year } = content;
  if (year !== undefined && known(content, offers).some(({ from, to }) => year < from || year > to)) return "index";
  return null;
}

// ---- Hinweise ----------------------------------------------------------------------------------------------------------------------------------------

const NUMBER = /(?<!\w)\d+(?:[.,’']\d+)*(?!\w)/g;
const MONTH = "Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember";
// Marken wie {1@2040}, ein Tag wie «3.12.2026» oder «25. Januar» und der Name «13. Altersrente»
const NO_NUMBER = [
  /\{[a-z0-9_-]+@\d{4}\}/g,
  new RegExp(`\\b\\d{1,2}\\.\\s?(?:\\d{1,2}\\.\\s?\\d{4}|(?:${MONTH})\\b)`, "g"),
  /\b13\.\s(?=\S*[Rr]ente\b)/g,
];
/** Zahlen, die jemand von Hand in einen Satz schrieb. Jahre sind keine. */
export function typedNumbers(text) {
  const plain = NO_NUMBER.reduce((rest, pattern) => rest.replace(pattern, " "), text ?? "");
  return (plain.match(NUMBER) ?? []).filter((number) => !/^(?:1[89]|2[01])\d\d$/.test(number));
}

// Heisst eine Linie «Rentenalter 66» und rechnet das Modell mit 66, hat die Zahl eine Quelle
const typedInName = ({ label, setting }) =>
  typedNumbers(label).filter((number) => !JSON.stringify(setting?.values ?? {}).includes(number.replaceAll(/[’']/g, "").replace(",", ".")));

/**
 * Dasselbe für alles, was auf dieser Folie zu lesen ist, jede Zahl einmal. Titel und Satz einer fertigen Grafik stammen von uns, sie zählen nicht.
 * @param {string} [deckTitle] er steht auf einer Titelfolie ohne eigenen Titel
 */
export function typedOn(slide, deckTitle = "") {
  const { layout, title, text } = slide;
  const [first] = [slide.chart].filter((one) => layout === "chart" && isOwn(one));
  const two = layout === "two_charts" ? (slide.charts ?? []).filter(isOwn) : [];
  const texts = [
    title || first?.title || (layout === "title" ? deckTitle : ""),
    ["sources", "two_charts"].includes(layout) ? "" : text || first?.statement,
    ...(layout === "text" ? (slide.points ?? []) : []),
    ...two.map((chart) => chart.title), // für den Satz unter dem Titel hat es neben einer zweiten Grafik keinen Platz
    ...[first, ...two].flatMap((chart) => chart?.marks.map((mark) => mark.text) ?? []),
  ];
  const named = [...[first, ...two].flatMap((chart) => chart?.series ?? []), ...(layout === "number" && slide.number ? [slide.number.series] : [])];
  return [...new Set([...texts.flatMap(typedNumbers), ...named.flatMap(typedInName)])];
}

/** Wie viele Läufe des Modells und fremde Vorschläge ein Vortrag braucht. Der Server nimmt höchstens MOST.runs (pruefen.js). */
export function runsIn({ slides }) {
  const charts = slides.flatMap(({ chart, charts: two = [] }) => [chart, ...two]).filter((one) => one && isOwn(one));
  const series = [...charts.flatMap((chart) => chart.series), ...slides.flatMap(({ number }) => (number ? [number.series] : []))];
  return new Set(series.filter((one) => isRun(one) || isProposal(one)).map((one) => (isRun(one) ? JSON.stringify(one.setting) : one.ref))).size;
}

const pointsIn = ({ x, y }, from, to) =>
  x.map((year, index) => [year, y[index]]).filter(([year, value]) => value !== null && year >= from && year <= to);
const changeOf = (points) => (points.length > 1 ? points.at(-1)[1] - points[0][1] : 0);
const LITTLE = 0.02; // so wenig Unterschied nennt niemand steigen oder sinken

/**
 * Ein anderer Beginn kann aus einem Anstieg einen Rückgang machen. Das sagt die Seite, bevor es jemand anderes merkt.
 * @returns {number[]} Nummern der Reihen, bei denen der gewählte Ausschnitt in die andere Richtung zeigt als der ganze Zeitraum bis zum selben Jahr
 */
export function turnedSeries(content, values) {
  return content.series.flatMap((_, index) => {
    const one = values.series[`s${index + 1}`];
    const all = pointsIn(one, -Infinity, content.x.to);
    const [chosen, whole] = [changeOf(pointsIn(one, content.x.from, content.x.to)), changeOf(all)];
    const size = Math.max(...all.map(([, value]) => Math.abs(value)), 0);
    return Math.sign(chosen) === -Math.sign(whole) && Math.min(Math.abs(chosen), Math.abs(whole)) > size * LITTLE ? [index] : [];
  });
}

/** Reihen, die neben der grössten so klein sind, dass man ihre Bewegung nicht sieht. @returns {number[]} */
export function flatSeries(content, values) {
  const { from, to } = content.x;
  const sizes = content.series.map((_, index) =>
    Math.max(...pointsIn(values.series[`s${index + 1}`], from, to).map(([, value]) => Math.abs(value)), 0),
  );
  const largest = Math.max(...sizes);
  return sizes.flatMap((size, index) => (size > 0 && size < largest / 25 ? [index] : []));
}
