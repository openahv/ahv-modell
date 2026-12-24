// Bereitet eine Stelle der Wissensbasis so auf, dass der Prüfer jeden Satz der KI schnell mit ihr vergleichen kann.

import { dayHere, withoutPast } from "./gueltig.js";
import { stem, wordsOf } from "./suchlogik.js";
import { acronymsIn, evenly, lawsIn, MONTHS, numbersIn, referencesIn, sentencesOf } from "./lesen.js";

const words = (list, flags = "iu") => new RegExp(`(?<![\\p{L}\\d])(?:${list})(?![\\p{L}\\d])`, flags);

// ---- Verneinung und Szenario ----------------------------------------------------------------------------------------------------------------------

export const NEGATION = words("nicht|nie|niemals|kein\\p{L}*|weder|nein|ne|pas|jamais|aucun\\p{L}*|non|mai|nessun\\p{L}*|not|never|no");
export const NOTS = words("nicht|nie|niemals|kein\\p{L}*|weder", "giu");
export const PLAIN_NO =
  /^(?:nein|non|no|das (?:geht|stimmt|gilt|trifft) (?:so )?nicht(?: zu)?|das ist (?:so )?nicht (?:möglich|richtig))\s*[,:.]\s*(?:denn\s|weil\s|car\s|perché\s)?/iu;

export const LOW =
  /(?<!\p{L})(?:«(?:BFS )?tief»|(?:BFS|Szenario) [«„"]?tief|weniger (?:Bevölkerung|Menschen|Einwohner)|Bevölkerung (?:\p{L}+ ){0,2}weniger|weniger (?:stark )?(?:wächst|wachsen)|(?:scénario|scenario) [«"]?(?:bas|basso|tief)|low scenario)/iu;
export const HIGH =
  /(?<!\p{L})(?:«(?:BFS )?hoch»|(?:BFS|Szenario) [«„"]?hoch|mehr (?:Bevölkerung|Menschen|Einwohner)|Bevölkerung (?:\p{L}+ ){0,2}(?:mehr|stärker)|(?:stärker|mehr) (?:wächst|wachsen)|(?:scénario|scenario) [«"]?(?:haut|alto|hoch)|high scenario)/iu;
export const SCENARIOS = { low: LOW, high: HIGH };
// «Mit weniger Bevölkerung sind es 9, mit mehr 11»: Beim zweiten Mal fehlt das Wort.
const SHORT = { low: /(?<!\p{L})mit weniger(?! \p{L})/iu, high: /(?<!\p{L})mit mehr(?! \p{L})/iu };
export const scenariosIn = (text) => {
  const named = Object.keys(SCENARIOS).filter((run) => SCENARIOS[run].test(text));
  return named.length ? Object.keys(SCENARIOS).filter((run) => named.includes(run) || SHORT[run].test(text)) : [];
};

// ---- Teile eines Satzes ---------------------------------------------------------------------------------------------------------------------------

// An welchem Teil eines Satzes ein Zeichen steht: Komma und «und» trennen, ein Komma in einer Zahl nicht. Auch der Punkt in «13. Altersrente», «vom
// 1. Januar» und «Mrd. Fr.» trennt nichts, jener in «Wert: 44. Einheit: Jahre» schon.
const BREAK = "[,;](?!\\d)|(?<!(?<!\\d)\\d{1,2}|Mrd|Mio|Fr|Art|Abs|Bst|Nr|bzw|ca)\\.(?!\\d)|\\.(?=\\s\\p{Lu}\\p{L}+:)";
const CUT = new RegExp(`${BREAK}|:|\\s(?:und(?! (?:\\p{L}+|\\d+) monat)|oder|sowie|während|aber|et|ou|mais|e|o|ma|and|or|but|while)\\s`, "giu");
export const cutsOf = (text) => [...text.matchAll(CUT)].map((match) => match.index);
export const partAt = (cuts, at) => cuts.filter((cut) => cut < at).length;

/** Der Teil des Satzes bis zum nächsten Komma oder «und». */
export function clauseAt(text, at) {
  const cuts = cutsOf(text);
  return text.slice(Math.max(0, ...cuts.filter((cut) => cut < at)), Math.min(text.length, ...cuts.filter((cut) => cut >= at)));
}

// Was ein Satz sagt und ob er es verneint.
const claimOf = (told, rules) => {
  const text = told.replace(PLAIN_NO, "") || told;
  return { text, stems: new Set(wordsOf(told, rules).map((word) => stem(word, rules))), negated: NEGATION.test(text) };
};

// Die Teile eines Satzes: In «Wer früher will, muss sich vorher anmelden, denn rückwirkend geht es nicht» gilt das «nicht» nur für den letzten.
export const partsOf = (sentence, rules) =>
  sentence
    .split(/(?<=[,;:])\s|\s(?=(?:aber|sondern)\s)/iu)
    .filter((part) => /\p{L}/u.test(part))
    .map((part) => claimOf(part, rules));

const DAY_BEFORE = new RegExp(`(?:\\d{1,2}\\. ?(?:\\d{1,2}\\.|${MONTHS.de.join("|")})?|(?:${MONTHS.de.join("|")})) ?$`, "iu");
// Wofür ein Jahr gilt, sagt das Wort davor: «ab 2030», «bis 2055», sonst einfach in diesem Jahr. Ein Tag dazwischen ändert nichts.
export function roleOf(text, at) {
  const before = text.slice(0, at).replace(DAY_BEFORE, "");
  if (/(?<!\p{L})(?:von|zwischen) \d{4} (?:und|bis) $/iu.test(before)) return "to";
  if (
    /(?<!\p{L})(?:ab|seit|vom?|zwischen|auf den)(?: dem| ende| anfang| mitte| jahrgang)? $/iu.test(before) ||
    /^\d{4} bis \d{4}/.test(text.slice(at))
  )
    return "from";
  return /(?<!\p{L})bis(?: zum| ende| anfang| mitte| jahrgang)? $/iu.test(before) ? "to" : "at";
}

// «mindestens 44», «höchstens fünf»: Ohne dieses Wort oder mit dem anderen stimmt die Zahl nicht mehr.
const SMALL = "(?: (?:aber|um|rund|noch|nur|auf|bei|etwa))*";
const [AT_LEAST, AT_MOST] = ["mindestens|wenigstens|über|mehr als", "höchstens|maximal|unter|weniger als|bis zu"].map(
  (list) => new RegExp(`(?<!\\p{L})(?:${list})${SMALL} $`, "iu"),
);
export function boundOf(text, at) {
  const before = text.slice(0, at);
  return AT_LEAST.test(before) ? "min" : AT_MOST.test(before) ? "max" : "";
}

// «0,89 Prozentpunkte mehr», «5,2 Prozent höher»: in welche Richtung eine Zahl zeigt.
const UNIT_AFTER = "(?:\\s?(?:%|prozentpunkte?|punkte?|prozent|milliarden franken|mrd\\. fr\\.|franken|jahre?))?";
const [UP, DOWN] = ["mehr|höher|länger|später|stärker", "weniger|tiefer|kürzer|früher|schwächer|kleiner"].map(
  (list) => new RegExp(`^${UNIT_AFTER}\\s(?:${list})(?!\\p{L})`, "iu"),
);
export function directionOf(text, end) {
  const after = text.slice(end);
  return UP.test(after) ? "up" : DOWN.test(after) ? "down" : "";
}

const DOWNWARD =
  /(?<!\p{L})(?:weniger|tiefer|kürz|senk|sink|sank|fäll|fiel|unter|minus|schrumpf|abn[ae]hm|nimmt ab|früher|kleiner|schwächer)|[-−–]\d/iu;
/** «0,89 Prozentpunkte weniger»: Steht an der Stelle nichts davon, dass etwas sinkt, stimmt es nicht. */
export const isDownward = (text) => DOWNWARD.test(text);

/** Von wem ein Satzteil spricht, wenn er nur Frauen oder nur Männer nennt. */
export function sexIn(text) {
  const [women, men] = [
    /(?<!\p{L})(?:frau|witwen|mütter|weiblich)/iu.test(text),
    /(?<!\p{L})(?:männer|mann(?!\p{L})|witwer|väter|männlich)/iu.test(text),
  ];
  return women === men ? "" : women ? "women" : "men";
}

/** «25 Prozent statt 20,2»: Die zweite Zahl ist jene von heute, nicht die der Änderung. */
export const isInstead = (text, at) => /(?<!\p{L})(?:statt|anstatt|gegenüber|heute|bisher|heutigen|als)\s+(?:\p{L}+\s+)?$/iu.test(text.slice(0, at));

// ---- Zahlen ---------------------------------------------------------------------------------------------------------------------------------------

// Was wie eine Zahl aussieht und keine Aussage ist: «zu Preisen von 2025» sagt, wie gerechnet ist, und «13. Altersrente» ist ein Name.
export const realNumbers = (numbers, text) =>
  numbers.filter(({ kind, value, at }) => {
    if (kind === "year") return !/preisen? (?:von|des jahres) $/i.test(text.slice(0, at));
    return value !== 13 || !/^13(?:\.|e|a|th)? (?:AHV-|Alters|Monats|monatlich\p{L}* )?(?:[Rr]ente|rendita|pension)/u.test(text.slice(at));
  });

/** Bei diesen Einheiten muss die Stelle dieselbe nennen. */
export const STRICT = new Set(["%", "pp", "mrd", "mio", "fr"]);

// «Nach 3 Jahren sind es 17,1, nach 4 Jahren 24,0 und nach 5 Jahren 31,5 Prozent»: Die Einheit steht nur beim letzten.
function withLaterUnit(numbers, text) {
  return numbers.map((number, i) => {
    if (number.kind !== "number" || number.unit || !/^(?:,| und| oder| bis) /.test(text.slice(number.end))) return number;
    const later = numbers.slice(i + 1).find(({ unit }) => STRICT.has(unit));
    return later ? { ...number, unit: later.unit } : number;
  });
}

// Die Wörter rund um eine Zahl, dazu ein Zeichen, wenn dort «nicht» oder «kein» steht. Daran erkennt der Prüfer, ob eine andere Zahl besser passt.
// «0 heisst: keine 13. Altersrente» gehört dabei zusammen. «Wert» und «Zahl» sagen nichts.
const EMPTY = /^(?:wert|zahl)/;
const AROUND = new RegExp(`${BREAK}|\\s(?:und|oder|sowie|während|aber)\\s`, "giu");
export function wordsAround(text, at, rules) {
  const cuts = [...text.matchAll(AROUND)].map((match) => match.index);
  const part = text.slice(Math.max(0, ...cuts.filter((cut) => cut < at)), Math.min(text.length, ...cuts.filter((cut) => cut >= at)));
  const found = new Set(
    wordsOf(part, rules)
      .map((word) => stem(word, rules))
      .filter((word) => !/\d/.test(word) && !EMPTY.test(word)),
  );
  return NEGATION.test(part) ? found.add("nicht") : found;
}

// ---- Die Stelle -----------------------------------------------------------------------------------------------------------------------------------

// Eine Zeile einer Aufzählung: «a. wenn …». Was darüber steht, gehört dazu, zum Beispiel «Nicht angerechnet werden:».
const ITEM = /^(?:\p{Ll}(?:bis|ter|quater)?|\d{1,2}(?:bis|ter)?)\.\s/u;

function later(make) {
  let value;
  return () => {
    value ??= make();
    return value;
  };
}

// «Verschwinden die Renten? Nein.» heisst, dass sie nicht verschwinden.
const answered = (heading, sentence) => `${heading}: ${/^nein(?!\p{L})/iu.test(sentence) ? sentence.replace(/^nein/iu, "nicht") : sentence}`;

function passagesOf(piece, { title: heading, kind }, title, rules) {
  const spots = piece.marks.map(([label, origin, at]) => ({ at, end: at + label.length, label, origin }));
  const passages = [];
  let from = 0;
  let intro = "";
  let paragraph = "";
  for (const line of piece.text.split("\n")) {
    const sentences = sentencesOf(line);
    const isItem = ITEM.test(line);
    if (!isItem) intro = "";
    if (kind === "law") paragraph = /^Abs\. (\d+\p{L}*)/u.exec(line)?.[1] ?? paragraph;
    for (const sentence of sentences) {
      const start = piece.text.indexOf(sentence, from);
      from = start + sentence.length;
      const { rest } = referencesIn(sentence);
      const cuts = cutsOf(sentence);
      const numbers = withLaterUnit(realNumbers(numbersIn(rest), rest), rest).map((number) => {
        const { label = "", origin = "" } = spots.find((spot) => number.at >= spot.at - start && number.at < spot.end - start) ?? {};
        return {
          ...number,
          label,
          origin,
          clause: partAt(cuts, number.at),
          role: roleOf(sentence, number.at),
          bound: boundOf(sentence, number.at),
          direction: directionOf(sentence, number.end),
          // In «2040: 0,3 %, 2041: 0,408 %» gehört jeder Wert zu seinem Jahr.
          ofYear: Number(/(\d{4}): $/.exec(sentence.slice(0, number.at))?.[1] ?? 0),
          isInstead: isInstead(sentence, number.at),
          // Beides braucht der Prüfer selten. Darum rechnet er es erst, wenn er es liest.
          around: later(() => wordsAround(sentence, number.at, rules)),
        };
      });
      // «Bis 2130.» sagt erst mit dem Titel «Wie weit rechnet das Modell?» etwas.
      const isShort = wordsOf(sentence, rules).length < 3;
      const whole = intro ? `${intro} ${sentence}` : isShort ? answered(heading, sentence) : sentence;
      const { stems } = claimOf(intro ? whole : sentence, rules);
      const { negated } = claimOf(whole, rules);
      passages.push({
        text: sentence,
        whole,
        title,
        paragraph,
        numbers,
        stems,
        negated,
        parts: later(() => (isShort ? [claimOf(sentence, rules), { ...claimOf(whole, rules), isTitle: true }] : partsOf(whole, rules))),
        years: new Set(numbers.filter(({ kind }) => kind === "year").map(({ value }) => value)),
        isShort,
        scenarios: scenariosIn(sentence),
      });
    }
    if (line.trimEnd().endsWith(":")) intro = sentences.at(-1) ?? "";
  }
  return passages;
}

// ---- Was erst später gilt oder bald nicht mehr -----------------------------------------------------------------------------------------------------------

const yearOf = (day) => Number(day.slice(0, 4));
const yearsOf = (text) => numbersIn(text).flatMap(({ kind, value }) => (kind === "year" ? [value] : []));

/** Die Stelle, so wie dieser Satz sie lesen darf: Was erst ab 2027 gilt, zählt vorher nur, wenn er 2027 oder ein späteres Jahr nennt. */
export function asOf(place, text, day = dayHere()) {
  const years = yearsOf(text);
  const { pieces } = withoutPast(place, day);
  return { ...place, pieces: pieces.filter(({ since = "" }) => since <= day || years.some((year) => year >= yearOf(since))) };
}

const PART = /[,;:]\s|\s(?:und|aber|statt|danach|dann)\s/giu;
function partAround(text, at) {
  const cuts = [...text.matchAll(PART)].map(({ index }) => index);
  return text.slice(Math.max(0, ...cuts.filter((cut) => cut < at)), Math.min(text.length, ...cuts.filter((cut) => cut >= at)));
}

/**
 * Steht ein Betrag beim falschen Jahr? «Er beträgt 435 Franken, ab 2027 sind es 444» stimmt, «2027 beträgt er 435 Franken» nicht.
 * @param {string} text der Satz mit den eingesetzten Zahlen
 */
export function wrongTime(text, places) {
  const pieces = places.flatMap((place) => place.pieces.map((piece) => ({ ...piece, numbers: numbersIn(piece.text) })));
  if (!pieces.some(({ since, until }) => since || until)) return false;
  const holds = (one, { numbers }) =>
    numbers.some(({ value, unit, kind }) => kind !== "year" && kind !== "day" && value === one.value && unit === one.unit);
  return numbersIn(text).some((one) => {
    if (one.kind === "year" || one.kind === "day") return false;
    const from = pieces.filter((piece) => holds(one, piece));
    // Kommt der Betrag auch vorher oder nachher vor, sagt er nichts über die Zeit.
    if (!from.length || (!from.every(({ since }) => since) && !from.every(({ until }) => until))) return false;
    const near = yearsOf(partAround(text, one.at));
    const years = near.length ? near : yearsOf(text);
    const [since, until] = [from[0].since ? yearOf(from[0].since) : 0, from[0].until ? yearOf(from[0].until) : Number.POSITIVE_INFINITY];
    if (since) return years.length > 0 && !years.some((year) => year >= since);
    // Nennt derselbe Satz auch den späteren Betrag, gehört das Jahr zu jenem.
    const hasLater = numbersIn(text).some((other) => pieces.some((piece) => piece.since && holds(other, piece) && !holds(other, from[0])));
    return years.length > 0 && years.every((year) => year > until) && (near.length > 0 || !hasLater);
  });
}

// ---- Die Stelle zum Vergleichen ---------------------------------------------------------------------------------------------------------------------

/** Eine Stelle, so aufbereitet, dass sich jeder Satz schnell mit ihr vergleichen lässt. */
export function readPlace(place, { rules }) {
  const title = new Set(wordsOf(`${place.title} ${place.page}`, rules).map((word) => stem(word, rules)));
  const labels = new Map(); // «q|fund_ratio|base|2040» -> «29,8 %»
  for (const { marks } of place.pieces) for (const [label, origin] of marks) if (!labels.has(origin)) labels.set(origin, label);
  // Bei einer Karte mit Zahlen sagen die Titel der Reihen, was sie zeigt.
  const names = (place.series ?? []).map((one) => ({ text: one.title, marks: [] }));
  const passages = [...place.pieces, ...names].flatMap((piece) => passagesOf(piece, place, title, rules));
  // «Wert: 4,35 %.» versteht nur, wer weiss, wovon: Das sagt der erste Satz.
  if (place.kind === "parameter")
    for (const passage of passages.slice(1))
      if (/^Wert/.test(passage.text)) passage.stems = new Set([...passage.stems, ...title, ...passages[0].stems]);
  // Ein Satz versteht sich oft erst mit dem davor und dem danach.
  for (const [i, passage] of passages.entries()) {
    const near = passages.slice(Math.max(0, i - 1), i + 2);
    passage.before = passages[i - 1]?.text ?? "";
    passage.heading = place.title;
    passage.near = new Set([...title, ...near.flatMap(({ stems }) => [...stems])]);
    // «to|2055»: das Jahr mit seiner Rolle
    passage.nearYears = new Set(
      near.flatMap(({ numbers }) => numbers.flatMap(({ kind, role, value }) => (kind === "year" ? [`${role}|${value}`] : []))),
    );
  }
  for (const { lines = [] } of place.series ?? [])
    for (const { first, labels: values, from } of lines)
      for (const [i, label] of values.entries()) if (label) labels.set(`${from}|${first + i}`, label);
  const all = [place.title, place.page, ...[...place.pieces, ...names].map(({ text }) => text)].join("\n");
  const { articles, paragraphs, decisions } = referencesIn(all);
  return {
    id: place.id,
    heading: `${place.title} ${place.page}`,
    earlier: Boolean(place.earlier),
    isCard: place.kind === "number",
    all: evenly(all).toLowerCase().replace(/\s+/g, " "),
    passages,
    labels,
    values: new Map(
      [...new Set(labels.values())].map((label) => [label, numbersIn(label)[0] ?? { value: Number.NaN, unit: "", kind: "number", negative: false }]),
    ),
    // Bei einem Parameter steht die Einheit für sich: «Wert: 1,4. Einheit: Prozentpunkte des Normalsatzes.»
    unit: numbersIn(`1 ${/Einheit: ([^.]+)/.exec(all)?.[1] ?? ""}`)[0].unit,
    titleYears: new Set(numbersIn(`${place.title}\n${place.page}`).flatMap(({ kind, value }) => (kind === "year" ? [value] : []))),
    stems: new Set([...title, ...passages.flatMap(({ stems }) => [...stems])]),
    articles: new Set(articles),
    paragraphs: new Set(paragraphs),
    decisions: new Set([...decisions, place.id.toUpperCase()]),
    laws: new Set(lawsIn(all)),
    names: new Set(acronymsIn(all)),
  };
}
