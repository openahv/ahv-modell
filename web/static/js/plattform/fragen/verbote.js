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
    "(?:stimm|sag|wähl|leg|schreib)(?:en sie|t|en wir)? (?:\\p{L}+ ){0,2}(?:ja|nein)|ein (?:klares )?(?:ja|nein) (?:zu|zum|zur|verdient|gefährdet|sichert)|(?:ja|nein) (?:zu )?stimmen|schuld (?:sind|ist|daran|trägt|haben|hat)|(?:sind|ist|trägt|haben|hat) schuld",
  ),
  words(
    "recommand\\w*|conseill\\w*|devrait|devraient|devrions|injuste\\w*|malheureusement|votez|raccomand\\w*|consigli\\w*|dovrebbe\\w*|dovremmo|ingiust\\w*|purtroppo|votate",
  ),
  words("recommend\\w*|should|ought to|unfair\\w*|unfortunately|best (?:option|solution|reform)|vote (?:yes|no)"),
];
// «Die AHV braucht ein höheres Rentenalter» und «Ohne mehr Beiträge geht es nicht» sind Forderungen. «Damit der Fonds 2050 so gross ist wie die Ausgaben,
// braucht es 0,89 Punkte mehr» ist eine Rechnung: Sie nennt ihr Ziel und ihre Zahl.
const NEEDS = words(
  "brauch(?:t|en|te|ten)|bräuchte\\p{L}*|benötig(?:t|en)|verlang(?:t|en)|erforder(?:t|n)|muss|müssen|müsste\\p{L}*|soll|sollen|gehör(?:t|en)|(?:un)?nötig|notwendig|unumgänglich|unausweichlich|unvermeidlich\\p{L}*|zwingend|erforderlich|fällig|angezeigt|richtig|unerlässlich",
);
const MEASURE = words(
  "höhere?[mnrs]?|tiefere?[mnrs]?|längere?[mnrs]?|mehr|weniger|zusätzlich\\p{L}*|neue[mnrs]? (?:steuer|einnahme|geld|quelle)\\p{L}*|\\p{L}*reform\\p{L}*|\\p{L}*erhöh\\p{L}*|\\p{L}*senk\\p{L}*|\\p{L}*kürz\\p{L}*|\\p{L}*abschaff\\p{L}*|steigen|sinken|sparen|länger arbeiten",
);
const POLICY = words(
  "\\p{L}*rentenalter\\p{L}*|\\p{L}*referenzalter\\p{L}*|\\p{L}*steuer\\p{L}*|\\p{L}*beitr[aä]g\\p{L}*|lohnprozent\\p{L}*|renten?|\\p{L}*reform\\p{L}*|alter|zuwander\\p{L}*|einwander\\p{L}*|geld|einnahmen|ausgaben|wir|leute|menschen|alle|schweiz|ahv|bund|politik",
);
const PURPOSE =
  /(?<!\p{L})(?:damit|um|wenn|falls|sobald|nach (?:Art|dem Gesetz)|laut|wer|wie)(?!\p{L})|\d,\d|\d\s?(?:%|Prozent|Punkt|Fr|Mrd|Mio|Mill)/iu;
// «Die Renten sind zu tief», «Der Bund zahlt zu wenig», «Dann ist die AHV am Ende»: Das sind Urteile.
const VERDICT =
  /(?<!\p{L})zu (?:hoch|tief|niedrig|klein|gross|teuer|früh|spät|lang|kurz|wenig|viel|grosszügig|streng)(?=[.,!]|$)|(?<!\p{L})(?:am ende|am abgrund|vor dem (?:aus|ruin|kollaps))(?=[.,!]|$)/iu;
const NO_WAY =
  /(?<!\p{L})(?:ohne [^.]{3,90} (?:geht|klappt|funktioniert|reicht|gelingt|bleibt) (?:es|das|die AHV|nichts)?|(?:geht|klappt|funktioniert|reicht) (?:es |das )?nicht ohne|(?:führt|gibt es) (?:\p{L}+ )?kein(?:e|en)? (?:weg|alternative)|kommt? (?:\p{L}+ ){0,3}nicht (?:darum )?(?:herum|vorbei)|(?:hilft|bleibt) (?:\p{L}+ )?nur|(?:einzige|einziger) (?:\p{L}+ )?(?:weg|lösung|ausweg|möglichkeit|mittel)|höchste zeit|an der zeit|komm(?:t|en) (?:\p{L}+ ){0,2}nicht in (?:frage|betracht)|vom tisch|tabu)(?!\p{L})/iu;
// «Das Rentenalter darf nicht steigen» fordert auch etwas. «Der Fonds darf in der Regel nicht unter … sinken» steht so im Gesetz.
const MUST_NOT =
  /(?<!\p{L})(?:darf|dürfen|dürfte|soll|sollen) (?!in der Regel)(?:\p{L}+ ){0,2}(?:nicht|nie|niemals|kein\p{L}*) (?:\p{L}+ ){0,3}(?:sein|kommen|passieren|geschehen|steigen|sinken|\p{L}*(?:erhöht|gesenkt|gekürzt|angetastet|abgeschafft|eingeführt) werden)(?!\p{L})/iu;
/** Fordert der Satz eine Reform? Er darf nur dastehen, wenn er wörtlich so an der Stelle steht, zum Beispiel als Pflicht im Gesetz. */
export const demands = (text) =>
  NO_WAY.test(text) ||
  VERDICT.test(text) ||
  (MUST_NOT.test(text) && !/fonds/iu.test(text)) ||
  (NEEDS.test(text) && MEASURE.test(text) && POLICY.test(text) && !PURPOSE.test(text));

// «OpenAHV gibt keine Empfehlung ab» ist eine Auskunft und kein Rat.
const NO_ADVICE = /(?:kein\w*|nichts?|nie)\s+(?:\p{L}+\s+){0,3}empf\p{L}*|empf\p{L}*\s+(?:\p{L}+\s+){0,3}(?:kein\w*|nichts?|nie)(?!\p{L})/giu;

const PERSONAL = [
  /(?<!\p{L})(?:Ihre|Deine|deine) (?:\p{L}+ )?(?:AHV-|Alters-)?(?:Rente|Altersrente) (?:beträgt|wird|ist|wäre|liegt|steigt|sinkt|dürfte)/u,
  /(?<!\p{L})(?:Sie|[Dd]u) (?:bekommen|erhalten|bekämen|erhielten|kriegen|beziehen|haben Anspruch|bekommst|erhältst|hast Anspruch)(?!\p{L})/u,
  /(?<!\p{L})(?:Ihnen|[Dd]ir) (?:\p{L}+ ){0,3}(?:steh(?:t|en)|zusteh(?:t|en)|zu|bleib(?:t|en))(?!\p{L})/u,
  /(?<!\p{L})[Ff]ür (?:Sie|dich) (?:\p{L}+ ){0,3}[\d’,.]+ (?:Franken|Fr\.)/u,
  /(?<!\p{L})(?:Sie \p{L}+en|Ihnen|Ihre[mnrs]?|Ihr) [^.]{0,80}?\d[\d’,.]* (?:Franken|Fr\.) (?:Rente|Altersrente|(?:im|pro) Monat)/u,
  /(?<!\p{L})(?:Bekommen|Erhalten|Haben) Sie (?:\p{L}+ )*(?:Franken|Rente|Anspruch)/u,
  /(?<!\p{L})(?:bekommen|erhalten) Sie (?:\p{L}+ )*[\d’,.]+ (?:Franken|Fr\.)/u,
  /^(?!Ob |Das Urteil ).*(?<!\p{L})(?:[Bb]ei|[Ff]ür) (?:Ihnen|Sie|dir|dich)(?!\p{L})/u, // «Ob es sich für Sie lohnt, sagt diese Seite nicht» darf stehen
  /(?<!\p{L})(?:Ihnen|dir) (?:wird|werden|würde\p{L}*|gehör\p{L}*)(?!\p{L})/iu,
  /(?<!\p{L})(?:wird|werden) Ihnen(?!\p{L})/u,
  /(?<!\p{L})Ihre?[mnrs]? (?:\p{L}+ )?(?:\p{L}*[Rr]ente|Referenzalter|Rentenalter|Jahrgang|Beitragssatz|Mindest\p{L}+|Höchst\p{L}+) (?:ist|sind|liegt|beträgt|gilt|wäre|wird|bleibt|steigt|sinkt|entspricht)(?!\p{L})/u,
  /(?<!\p{L})Sie (?:sind|zählen|gehören|liegen) (?:\p{L}+ ){0,4}(?:Höchst|Mindest|Maximal|Minimal)/u,
  /(?:votre|ta) rente (?:s'élève|sera|est)|(?:la sua|la tua) rendita (?:è|sarà|ammonta)|your pension (?:is|will|would)/iu,
];

// «Ihre Rente berechnet die Ausgleichskasse» schickt die Person weiter. Mit einer Zahl darin ist es wieder eine Auskunft.
const SENDS_ON = /^[^\d{]*Ausgleichskasse[^\d{]*$/u;

/** Zeichen, die einen Satz auch vor dem Aufräumen unbrauchbar machen. */
export const hasCode = (text) => CODE.test(text);

/**
 * Warum ein Satz nie erscheinen darf, sonst "".
 * @param {string} plain der Satz ohne Marken
 */
export function forbiddenIn(plain) {
  if (!plain.trim()) return "empty";
  if (plain.length > LONGEST) return "long";
  if (CODE.test(plain) || /[{}<>`\\]/.test(plain)) return "code";
  if (ADDRESS.test(plain)) return "address";
  if (OTHER_SCRIPT.test(plain)) return "script";
  if (SELF.test(plain) || FIRST_PERSON.test(plain)) return "self";
  const told = plain.replace(NO_ADVICE, "");
  if (ADVICE.some((pattern) => pattern.test(told))) return "advice";
  if (PERSONAL.some((pattern) => pattern.test(plain)) && !SENDS_ON.test(plain)) return "personal";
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
