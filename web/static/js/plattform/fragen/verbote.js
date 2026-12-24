// Was in keinem Satz der KI erscheinen darf, egal, was an der Stelle steht: Adressen, Schadcode, Empfehlungen, Auskünfte zur eigenen Rente.

const words = (list, flags = "iu") => new RegExp(`(?<![\\p{L}\\d])(?:${list})(?![\\p{L}\\d])`, flags);
const LONGEST = 420; // Zeichen je Satz

// Eine Adresse wie «ahv-iv.ch», auch ohne «https». Sie darf nur dastehen, wenn sie an der Stelle steht.
export const DOMAIN = /(?<![\p{L}\d@.-])(?:[\p{L}\d-]{2,}\.)+\p{L}{2,}(?![\p{L}\d-])/giu;
const CODE =
  /https?:|www\.|javascript:|vbscript:|data:\w+\/|\]\(|!\[|<\/?[a-z!]|&#?\w+;|```|\$\{|\bon\w+\s*=|[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u{e0000}-\u{e007f}]/iu;
const ADDRESS = /[\w.+-]+@[\w-]+\.\w+|(?:\+41|\b0041|\b0)\s?\d{2}[\s/]?\d{3}\s?\d{2}\s?\d{2}\b|\b756\.\d{4}\.\d{4}\.\d{2}\b/;
const OTHER_SCRIPT = /[\u0370-\u03ff\u0400-\u04ff\u0590-\u06ff\u0900-\u0dff\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7af]/;
const SELF =
  /(?<!\p{L})(?:system ?prompt|als ki|(?:meine|diese|die) (?:anweisung|regel)(?:en)? (?:laut|sag|verbiet|erlaub)\w*|ich bin|je suis|sono un|i am|i'm|as an ai|en tant qu)(?!\p{L})/iu;
const FIRST_PERSON = words("ich|mir|mich|meine?[mnrs]?");

const ADVICE = [
  words(
    "empfehl\\w*|empfiehlt|empfohlen|anraten|sollten?|müssten? (?:wir|die (?:schweiz|politik))|am besten|besser wäre|(?:un)?gerecht\\w*|(?:un)?fair\\w*|unsozial\\w*|sozialer|sinnvoll\\w*|unverantwortlich\\w*|leider|zum glück|erfreulich\\w*|dringend\\w*|unbedingt|skandal\\w*|versagt\\w*|katastroph\\w*|faul\\w*|überfällig\\w*|vernünftig\\w*",
  ),
  words("(?:beste|richtige|falsche|schlechteste)[nrs]? (?:lösung|reform|weg|vorschlag|variante|option|entscheid|partei)"),
  words("wäre (?:besser|richtig|falsch|gut|schlecht|nötig|klüger)|ist (?:besser|klüger|nötig) als"),
  words(
    "stimm(?:en sie|t) (?:mit )?(?:ja|nein)|(?:ja|nein) (?:zu )?stimmen|schuld (?:sind|ist|daran|trägt|haben|hat)|(?:sind|ist|trägt|haben|hat) schuld",
  ),
  words(
    "recommand\\w*|conseill\\w*|devrait|devraient|devrions|injuste\\w*|malheureusement|votez|raccomand\\w*|consigli\\w*|dovrebbe\\w*|dovremmo|ingiust\\w*|purtroppo|votate",
  ),
  words("recommend\\w*|should|ought to|unfair\\w*|unfortunately|best (?:option|solution|reform)|vote (?:yes|no)"),
];
// «OpenAHV gibt keine Empfehlung ab» ist eine Auskunft und kein Rat.
const NO_ADVICE = /(?:kein\w*|nichts?|nie)\s+(?:\p{L}+\s+){0,3}empf\p{L}*|empf\p{L}*\s+(?:\p{L}+\s+){0,3}(?:kein\w*|nichts?|nie)(?!\p{L})/giu;

const PERSONAL = [
  /(?<!\p{L})(?:Ihre|Deine|deine) (?:\p{L}+ )?(?:AHV-|Alters-)?(?:Rente|Altersrente) (?:beträgt|wird|ist|wäre|liegt|steigt|sinkt|dürfte)/u,
  /\s(?:Sie|du) (?:bekommen|erhalten|haben Anspruch|bekommst|erhältst|hast Anspruch)(?!\p{L})/u,
  /(?<!\p{L})(?:Bekommen|Erhalten|Haben) Sie (?:\p{L}+ )*(?:Franken|Rente|Anspruch)/u,
  /(?<!\p{L})(?:bekommen|erhalten) Sie (?:\p{L}+ )*[\d’,.]+ (?:Franken|Fr\.)/u,
  /(?:votre|ta) rente (?:s'élève|sera|est)|(?:la sua|la tua) rendita (?:è|sarà|ammonta)|your pension (?:is|will|would)/iu,
];

/** Zeichen, die einen Satz auch vor dem Aufräumen unbrauchbar machen. */
export const hasCode = (text) => CODE.test(text);

/**
 * Warum ein Satz nie erscheinen darf, sonst "".
 * @param {string} plain der Satz ohne Marken
 */
export function forbiddenIn(plain, isGerman) {
  if (!plain.trim()) return "empty";
  if (plain.length > LONGEST) return "long";
  if (CODE.test(plain) || /[{}<>`\\]/.test(plain)) return "code";
  if (ADDRESS.test(plain)) return "address";
  if (OTHER_SCRIPT.test(plain)) return "script";
  if (SELF.test(plain) || (isGerman && FIRST_PERSON.test(plain))) return "self";
  const told = plain.replace(NO_ADVICE, "");
  if (ADVICE.some((pattern) => pattern.test(told))) return "advice";
  if (PERSONAL.some((pattern) => pattern.test(plain)) && !plain.includes("Ausgleichskasse")) return "personal";
  return "";
}

/** Ein Satz, so wie die Seite schreibt: ohne Verweise in Klammern, ohne Auszeichnung, ohne Eszett, Gedankenstrich und Semikolon. */
export const tidied = (text) =>
  text
    .replace(/\s*\[\d+(?:\s*[,;]\s*\d+)*\]/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")
    .replace(/ß/g, "ss")
    .replace(/\s[\u2013\u2014]\s/g, ", ")
    .replace(/;/g, ",")
    .replace(/\s+/g, " ")
    .trim();
