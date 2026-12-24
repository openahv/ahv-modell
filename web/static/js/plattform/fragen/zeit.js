// Was wann gilt: Beträge, die sich auf einen Tag ändern, und das Referenzalter je Jahrgang. Steht so etwas beim falschen Jahr, stimmt der Satz nicht, auch
// wenn jede Zahl an einer Stelle steht.

import { dayHere, withoutPast } from "./gueltig.js";
import { numbersIn } from "./lesen.js";

const yearOf = (day) => Number(day.slice(0, 4));

// «vor 2027» und «bis 2027» meinen die Zeit davor, «nach 2026» die danach.
const EARLIER = /(?<!\p{L})(?:vor|bis)(?: (?:dem|zum))?(?: Jahr)?(?: 1\. Januar)? $/iu;
const LATER = /(?<!\p{L})nach(?: (?:dem))?(?: Jahr)?(?: 31\. Dezember)? $/iu;
const BORN = /jahrg[aä]ng\p{L}* (?:(?:von )?\d{4} (?:und|bis|oder) )?$/iu; // Ein Jahrgang sagt nicht, von wann der Satz spricht
const RELATIVE = [
  [/(?<!\p{L})(?:(?:nächste[mnrs]?|kommende[mnrs]?) Jahr|(?:zu)?künftig\p{L}*|in Zukunft|demnächst|bald)(?!\p{L})/iu, 1],
  [/(?<!\p{L})(?:heut(?:e|ig\p{L}*)|derzeit\p{L}*|aktuell\p{L}*|zurzeit|momentan|gegenwärtig|jetzt|diese[ms] Jahr)(?!\p{L})/iu, 0],
  [/(?<!\p{L})(?:(?:letzte[mnrs]?|vergangene[mnrs]?|vorige[mnrs]?) Jahr|bisher\p{L}*|früher|vorher)(?!\p{L})/iu, -1],
];

/** Von welchen Jahren ein Text spricht, auch mit Worten: «nächstes Jahr», «heute», «vor 2027». */
export function yearsIn(text, day) {
  const named = numbersIn(text).flatMap(({ kind, value, at }) => {
    const before = text.slice(0, at);
    if (kind !== "year" || BORN.test(before)) return [];
    return [value + (EARLIER.test(before) ? -1 : LATER.test(before) ? 1 : 0)];
  });
  return [...named, ...RELATIVE.flatMap(([pattern, by]) => (pattern.test(text) ? [yearOf(day) + by] : []))];
}

/** Die Stelle, so wie dieser Satz sie lesen darf: Was erst ab 2027 gilt, zählt vorher nur, wenn er 2027 oder ein späteres Jahr nennt. */
export function asOf(place, text, day = dayHere()) {
  const { pieces } = withoutPast(place, day);
  if (!pieces.some(({ since = "" }) => since > day)) return { ...place, pieces };
  const years = yearsIn(text, day);
  return { ...place, pieces: pieces.filter(({ since = "" }) => since <= day || years.some((year) => year >= yearOf(since))) };
}

const NEXT = 40; // Zeichen. So nah stehen zwei Beträge, die der Satz vergleicht
const PART = /[,;:]\s|(?<=\p{L}{2}[.!?])\s|\s(?:und|aber|statt|danach|dann)\s/giu;
function partAround(text, at) {
  const cuts = [...text.matchAll(PART)].map(({ index }) => index);
  const from = Math.max(0, ...cuts.filter((cut) => cut < at));
  return { from, part: text.slice(from, Math.min(text.length, ...cuts.filter((cut) => cut >= at))) };
}

/**
 * Steht ein Betrag, der sich ändert, beim falschen Jahr? «Er beträgt 435 Franken, ab 2027 sind es 444» stimmt, «2027 beträgt er 435 Franken» nicht. Ohne
 * Jahr meint der Satz heute.
 * @param {string} text der Satz mit den eingesetzten Zahlen
 * @param {{ since: string, old: number, new: number }[]} changes die Beträge aus web/wissen/aussen.yaml
 */
export function wrongAmount(text, changes, day = dayHere()) {
  const amounts = numbersIn(text).filter(({ kind, unit }) => kind === "number" && (unit === "fr" || unit === ""));
  if (!amounts.some(({ unit }) => unit === "fr")) return false;
  return changes.some(({ since, old, new: late }) => {
    const [olds, lates] = [old, late].map((value) => amounts.filter((one) => one.value === value));
    if (!olds.length && !lates.length) return false;
    const change = yearOf(since);
    const [before, after] = [olds[0], lates[0]];
    if (before && after) {
      // «von 1260 auf 1280 Franken» und «1280 statt 1260 Franken» brauchen kein Jahr, umgekehrt sind sie falsch.
      const between = text.slice(Math.min(before.end, after.end), Math.max(before.at, after.at));
      const isBefore = before.at < after.at;
      if (between.length < NEXT && /(?<!\p{L})auf(?!\p{L})/iu.test(between)) return !isBefore;
      if (between.length < NEXT && /(?<!\p{L})(?:statt|gegenüber|anstelle von)(?!\p{L})/iu.test(between)) return isBefore;
    }
    const yearsOf = (one) => {
      const near = yearsIn(partAround(text, one.at).part, day);
      if (near.length) return near;
      const all = before && after ? [] : yearsIn(text, day);
      return all.length ? all : [yearOf(day)];
    };
    return olds.some((one) => yearsOf(one).every((year) => year >= change)) || lates.some((one) => yearsOf(one).every((year) => year < change));
  });
}

// ---- Jahrgänge ---------------------------------------------------------------------------------------------------------------------------------------

const BIRTH = /(?:(?<!\p{L})(bis und mit|bis|ab|seit|vor|nach) (?:dem |den |der )?)?jahrg[aä]ng\p{L}* (\d{4}(?: bis \d{4})?)/giu;
const AGE =
  /(?<![\d’.,]|AHV )(\d{2}(?:,\d)?)(?:\.? ?(?:Jahre?n?|Altersjahr\p{L}*)(?: und (\p{L}+|\d+) Monate?n?)?)?(?![\d’.,]*\d)(?! ?(?:%|Prozent|Fr|Franken|Punkt|Mrd|Mio))/giu;
const BOUND = { "bis und mit": "bis", bis: "bis", ab: "ab", seit: "ab", vor: "vor", nach: "nach" };
const MONTHS = "ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf".split("|");

// Welches Alter ein Text zu welchem Jahrgang nennt: «mit|1962|64|6». Lässt es sich nicht zuordnen, steht nur der Jahrgang da.
function agesByBirth(text) {
  const births = [...text.matchAll(BIRTH)];
  if (!births.length) return [];
  const ages = [...text.replace(BIRTH, (all) => " ".repeat(all.length)).matchAll(AGE)].map(([, age, months = ""]) => {
    const count = /^\d/.test(months) ? Number(months) : MONTHS.findIndex((word) => months.toLowerCase().startsWith(word)) + 1;
    return `${age}|${count}`;
  });
  return births.flatMap(([, bound = "", years], i) => {
    const birth = `${BOUND[bound.toLowerCase()] ?? "mit"}|${years}`;
    if (ages.length === births.length) return [`${birth}|${ages[i]}`];
    return ages.length ? ages.map((age) => `${birth}|${age}`) : [birth];
  });
}

// «Für diesen Jahrgang liegt das Referenzalter …», «Jahrgang 62», «neunzehnhundertzweiundsechzig»: Ob das stimmt, lässt sich nicht vergleichen.
const UNCLEAR =
  /(?<!\p{L})(?:diese[mnrs]?|jene[mnrs]?|Ihre?[mnrs]?|deine?[mnrs]?|Euer|unser\p{L}*) Jahrg[aä]ng|Jahrg[aä]ng\p{L}* ’?\d{2}(?!\d)|neunzehnhundert|zweitausend\p{L}+/iu;

const AGED = /\d{2} Jahre/u;
const RETIRES = /referenzalter|rentenalter|altersjahr|altersrente|in (?:die )?(?:rente|pension)/iu;

/** Nennt der Satz zu einem Jahrgang ein anderes Alter als die Stelle? Für die Frauen mit Jahrgang 1961 bis 1963 ist es ein eigenes. */
export function wrongBirth(text, passages) {
  if (UNCLEAR.test(text) && (RETIRES.test(text) || AGED.test(text))) return true;
  const own = agesByBirth(text).filter((one) => one.split("|").length > 2);
  if (!own.length) return false;
  const known = new Set(passages.flatMap(agesByBirth));
  return !own.every((one) => known.has(one));
}

/**
 * Nennt der Satz das Alter der anderen, obwohl für den Jahrgang aus der Frage ein eigenes gilt? Dann hilft er dieser Person nicht, auch wenn er stimmt.
 * @param {number[]} asked die Jahrgänge aus der Frage
 */
export function missesBirth(text, passages, asked) {
  if (!asked.length || !RETIRES.test(text) || /jahrg[aä]ng/iu.test(text)) return false;
  const special = passages.flatMap(agesByBirth).flatMap((one) => (asked.some((year) => one.startsWith(`mit|${year}|`)) ? [one.split("|")[2]] : []));
  return special.length > 0 && [...text.matchAll(AGE)].some(([, age]) => !special.includes(age));
}
