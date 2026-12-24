// Die KI wählt aus, die Seite spricht. Kein Wort der KI erscheint. Ihr Satz sagt nur, welcher Text gemeint ist, und die Seite zeigt diesen ganz: eine fertige
// Antwort mit ihrer Frage, einen Absatz des Gesetzes mit seinem Artikel, einen Abschnitt dieser Seite oder eine Zeile mit den Zahlen des Modells.
//
// Warum: Ein Prüfer erkennt nie jede falsche Formulierung. «Frauen mit Jahrgang 1962 …», «Die AHV braucht …» oder «Ab 2045 …» lässt sich auf hundert Arten
// sagen, und jede Zahl darin kann stimmen (24.12.2026, nach der Abnahme und zwei Runden Gegenlesen). Und warum ganz: Ein Satz allein verliert seine
// Bedingung. Geprüft hat die Texte jemand als Ganzes.

import { sentencesOf } from "./lesen.js";

// Diese Texte sind für alle geschrieben. Entscheide, Quellen, Regler und Tabellen sind es für Fachleute, dorthin führt nur der Link.
const WHOLE_PLACE = new Set(["answer", "term", "office", "uncertain"]); // ganz
const BY_BLOCK = new Set(["law", "page", "method", "chart"]); // ein Absatz, bei einer Grafik nur der erste. Danach kommen Quellen und Tabellen
// Nur diese Seiten erklären etwas, Absatz für Absatz. Auf den anderen beschreibt ein Absatz oft, was gerade eingestellt ist: «Der Fonds bleibt in jedem
// Jahr über null» steht auf der Startseite neben einem Beispiel mit einer Reform.
const PAGES = /^(?:fragen|grenzen|methode\.einfach)(?:\.|$)/u;
const LONGEST = 1100; // Zeichen. Mehr liest hier niemand
const CODE_NAME = /\p{Ll}_\p{Ll}|\.(?:py|js|yaml|csv)(?!\p{L})/u; // «bfs_ahv_renten», «financing.py»

// Eine Zeile, die ohne die davor nicht zu verstehen ist oder die selbst nur etwas ankündigt.
const isFragment = (text) => !/^[\p{Lu}\d«]/u.test(text) || !/[.!?»)]$/u.test(text.trimEnd()) || leans(sentencesOf(text)[0] ?? "");

/** Der ganze Text, zu dem dieser Satz gehört, als Sätze der Stelle. Leer, wenn er nicht für alle geschrieben oder allein nicht zu verstehen ist. */
export function unitOf(passage, { id, passages }) {
  const { kind, span } = passage;
  if (!WHOLE_PLACE.has(kind) && !BY_BLOCK.has(kind)) return [];
  if (["page", "method"].includes(kind) && !PAGES.test(id)) return [];
  if (kind === "chart" && passage.block !== passages[0].block) return [];
  const unit = (WHOLE_PLACE.has(kind) ? passages : passages.filter(({ block }) => block === passage.block)).filter(({ text }) => text !== span);
  const text = unit.map((one) => one.text).join(" ");
  if (!text || text.length > LONGEST || CODE_NAME.test(text)) return [];
  return ["page", "method"].includes(kind) && isFragment(text) ? [] : unit;
}

// «Art. 24 AHVG: Besondere Bestimmungen» und Absatz 1 geben «Art. 24 Abs. 1 AHVG, Besondere Bestimmungen:». Eine Übergangsbestimmung steht am Schluss des
// Gesetzes, nicht in diesem Artikel.
function titleOf({ kind, heading, paragraph, text }) {
  if (kind !== "law") return /[?!.]$/u.test(heading) ? heading : `${heading}:`;
  const [, article, law, about] = /^(Art\. \w+) (.+?): (.+)$/u.exec(heading) ?? [];
  if (!article) return `${heading}:`;
  if (text.startsWith("Übergangsbestimmung")) return `${law}:`;
  return `${article}${paragraph ? ` Abs. ${paragraph}` : ""} ${law}, ${about}:`;
}

// Der Satz mit den Zahlen der Seite: Text und { label, origin, note }.
function partsOf({ text, spots }) {
  const parts = [];
  let from = /^Abs\. \w+: /u.exec(text)?.[0].length ?? 0;
  for (const { at, end, label, origin } of spots) {
    parts.push(text.slice(from, at), { label, origin, note: "" });
    from = end;
  }
  parts.push(text.slice(from));
  return parts.filter((part) => part !== "");
}

const title = (label) => ({ label, origin: "", note: "", isTitle: true });

/** Was die Seite zeigt: der Titel, dann der ganze Text. Gilt er nur bis zu einem Tag oder erst ab einem, sagt er es. */
export function ownWords(unit) {
  const [first] = unit;
  const body = unit.flatMap((one, i) => [...(i ? [" "] : []), ...partsOf(one)]);
  return [title(titleOf(first)), " ", ...(first.span ? [`${first.span} `] : []), ...body];
}

const RUN = { low: " (wenn die Bevölkerung weniger wächst)", high: " (wenn die Bevölkerung mehr wächst)" };

/**
 * Eine Zeile mit Zahlen, die die Seite selbst bildet: «Ausgaben der AHV. Zu Preisen von 2025: 2030: 63,5 Mrd. Fr., 2040: 75,4 Mrd. Fr.»
 * @param {string[]} origins die Zahlen, die die KI nennt, zum Beispiel «q|expenditure|base|2040»
 * @param {object[]} places die Stellen, wie sie aus der Datei kommen
 * @returns {{ parts: object[], at: number } | null} at: die Nummer der Stelle
 */
export function figureLine(origins, places) {
  for (const [at, { title: heading, series = [] }] of places.entries())
    for (const { title: about, lines = [] } of series) {
      const found = [...new Set(origins)].flatMap((origin) => {
        const [, , run, year] = origin.split("|");
        const line = lines.find((one) => one && `${one.from}|${year}` === origin);
        const label = line?.labels[Number(year) - line.first];
        return label ? [{ year, run, part: { label, origin, note: "" } }] : [];
      });
      if (!found.length) continue;
      const parts = found.sort((a, b) => a.year - b.year).flatMap(({ year, run, part }, i) => [`${i ? ", " : ""}${year}${RUN[run] ?? ""}: `, part]);
      const isSaid = heading.startsWith(about.split(" ")[0]); // «Finanzierungslücke der AHV pro Jahr» und «Finanzierungslücke pro Jahr (Mrd. Franken)»
      return { at, parts: [title(`${isSaid ? "" : `${heading}. `}${about}:`), " ", ...parts, ...(parts.at(-1).label.endsWith(".") ? [] : ["."])] };
    }
  return null;
}

// ---- Sätze, die sich aufeinander beziehen -------------------------------------------------------------------------------------------------------------

// Wörter, die auf einen früheren Satz zeigen. «Sie» und «Ihre» gross geschrieben meinen die Person.
const POINTS_BACK = [
  /^(?:das|es|er|sie|beide\p{L}*|dort|so|cela|ce|c'est|il|elle|ils|elles|alors|ainsi|questo|questa|ciò|così|this|that|these|it|they|then|so)(?!\p{L})/iu,
  /(?<!\p{L})(?:[Dd]ann|[Dd]adurch|[Dd]eshalb|[Dd]arum|[Dd]aher|[Dd]avon|[Dd]afür|[Dd]azu|[Dd]abei|[Dd]aran|[Dd]arin|[Dd]arauf|[Dd]araus|[Dd]anach|[Dd]ies(?:e[mnrs]?)?(?! (?:Rechnung|Seite|Modell))|[Tt]rotzdem|[Dd]ennoch|[Dd]agegen|[Ss]tattdessen|[Jj]ene[mnrs]?|er|sie|ihn|ihm|ihre?[mnrs]?|seine?[mnrs]?(?= \p{Lu}))(?!\p{L})/u,
  /(?<!\p{L})(?:sind|ist|waren|wären|wäre|bleibt|bleiben) es(?!\p{L})/iu,
  /(?<!\p{L})[Dd]amit(?! (?:der|die|das|ein|eine|man)(?!\p{L}))(?!\p{L})/u,
];

/** Zeigt ein Satz auf einen früheren? Fehlt jener, sagt er vielleicht etwas anderes, als er sollte. */
export const leans = (text) => POINTS_BACK.some((pattern) => pattern.test(text));
