// Die KI wählt aus, die Seite spricht. Kein Wort der KI erscheint. Ihr Satz sagt nur, welcher Text gemeint ist, und die Seite zeigt diesen ganz: eine fertige
// Antwort mit ihrer Frage, einen Absatz des Gesetzes mit seinem Artikel, einen Abschnitt dieser Seite oder eine Zeile mit den Zahlen des Modells.
//
// Warum: Ein Prüfer erkennt nie jede falsche Formulierung. «Frauen mit Jahrgang 1962 …», «Die AHV braucht …» oder «Ab 2045 …» lässt sich auf hundert Arten
// sagen, und jede Zahl darin kann stimmen (24.12.2026, nach der Abnahme und zwei Runden Gegenlesen). Und warum ganz: Ein Satz allein verliert seine
// Bedingung. Geprüft hat die Texte jemand als Ganzes.

import { sentencesOf } from "./lesen.js";

// Diese Texte sind für alle geschrieben. Entscheide, Quellen, Regler und Tabellen sind es für Fachleute, dorthin führt nur der Link.
const WHOLE_PLACE = new Set(["answer", "term", "office", "uncertain"]); // ganz
// Von diesen Seiten stehen nur Absätze da, die allein zu verstehen sind. Auf den anderen beschreibt ein Absatz oft, was gerade eingestellt ist: «Der Fonds
// bleibt in jedem Jahr über null» steht auf der Startseite neben einem Beispiel mit einer Reform.
const FIRST_BLOCK = /^(?:grafiken|fragen)\.(?!nur-rentenalter)/u; // die Antwort auf den Titel. Danach kommen Einzelheiten, Quellen und Tabellen
const EVERY_BLOCK = /^grenzen\.(?:annahmen|gesetze|pruefung|vereinfachungen)/u;
const LONGEST = 1100; // Zeichen. Mehr liest hier niemand
const CODE_NAME = /\p{Ll}_\p{Ll}|\.(?:py|js|yaml|csv)(?!\p{L})/u; // «bfs_ahv_renten», «financing.py»
const ENDS = /[.!?»)]$/u;

const letterOf = ({ text }) => /^(\p{Ll}|\d{1,2})(?:bis|ter|quater)?\.\s/u.exec(text)?.[1] ?? "";
const placeOf = (letter) => (/\d/.test(letter) ? Number(letter) : letter.charCodeAt(0) - 96);

// Von einem Gesetz stehen hier nur Auszüge. Fehlt der Anfang einer Liste, eine Zeile oder das Ende, sagt der Rest etwas anderes als das Gesetz.
function isCut(unit) {
  return [...new Set(unit.map(({ block }) => block))].some((block) => {
    const lines = unit.filter((one) => one.block === block);
    const letters = lines.map(letterOf).filter(Boolean).map(placeOf);
    return !ENDS.test(lines.at(-1).text.trimEnd()) || letters.some((letter, i) => letter !== i + 1 && letter !== letters[i - 1]);
  });
}

// Eine Zeile, die ohne die davor nicht zu verstehen ist oder die selbst nur etwas ankündigt.
const isFragment = (text) => !/^[\p{Lu}\d«]/u.test(text) || !ENDS.test(text.trimEnd()) || leans(sentencesOf(text)[0] ?? "");

/**
 * Der ganze Text, zu dem dieser Satz gehört, als Sätze der Stelle. Leer, wenn er nicht für alle geschrieben oder allein nicht zu verstehen ist.
 * Ein Artikel steht nur da, wenn ihn jemand dafür freigegeben hat (alone), und dann ganz. Was ihn einschränkt, steht oft in einem ausgelassenen Absatz oder
 * in einer Verordnung. Die anderen erklärt nur eine fertige Antwort.
 */
export function unitOf(passage, { id, passages, alone = false }) {
  const { kind, span, block } = passage;
  const same = passages.filter((one) => one.block === block && one.text !== span);
  let unit = [];
  if (WHOLE_PLACE.has(kind)) unit = passages;
  else if (kind === "law" && alone) unit = span ? same : passages.filter((one) => !one.span);
  else if (EVERY_BLOCK.test(id) || (FIRST_BLOCK.test(id) && block === passages[0].block)) unit = same;
  const text = unit.map((one) => one.text).join(" ");
  if (!text || text.length > LONGEST || CODE_NAME.test(text)) return [];
  if (kind === "law" ? isCut(unit) : kind === "page" && isFragment(text)) return [];
  return unit;
}

const isOneParagraph = (unit) => new Set(unit.map(({ block }) => block)).size === 1;

// «Art. 24 AHVG: Besondere Bestimmungen» und Absatz 1 geben «Art. 24 Abs. 1 AHVG, Besondere Bestimmungen:».
function titleOf(unit) {
  const [{ kind, heading, paragraph }] = unit;
  if (kind !== "law") return /[?!.]$/u.test(heading) ? heading : `${heading}:`;
  const [, article, law, about] = /^(Art\. \w+) (.+?): (.+)$/u.exec(heading) ?? [];
  return article ? `${article}${paragraph && isOneParagraph(unit) ? ` Abs. ${paragraph}` : ""} ${law}, ${about}:` : `${heading}:`;
}

// Der Satz mit den Zahlen der Seite: Text und { label, origin, note }. skips: so viele Zeichen am Anfang stehen schon im Titel
function partsOf({ text, spots }, skips) {
  const parts = [];
  let from = skips;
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
  const skipped = isOneParagraph(unit) ? (/^Abs\. \w+: /u.exec(first.text)?.[0].length ?? 0) : 0;
  const body = unit.flatMap((one, i) => [...(i ? [" "] : []), ...partsOf(one, i ? 0 : skipped)]);
  return [title(titleOf(unit)), " ", ...(first.span ? [`${first.span} `] : []), ...body];
}

const RUN = { low: " (wenn die Bevölkerung weniger wächst)", high: " (wenn die Bevölkerung mehr wächst)", beobachtet: " (gemessen)" };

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
      // Zu welchen Preisen gerechnet ist, sagt sonst nur der Name der Grösse.
      const [, prices] = /_(\d{4})_prices\|/u.exec(found[0].part.origin) ?? [];
      const isSaid = /preise/iu.test(`${heading} ${about}`);
      const name = `${heading}. ${about}${prices && !isSaid ? `, zu Preisen von ${prices}` : ""}:`;
      return { at, parts: [title(name), " ", ...parts, ...(parts.at(-1).label.endsWith(".") ? [] : ["."])] };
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
