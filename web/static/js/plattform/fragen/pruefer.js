// Der Prüfer. Er gibt jeden Satz der KI einzeln frei. Was sich an einer Stelle der Wissensbasis nicht belegen lässt, erscheint nie.
//
//   const check = checkerOf({ index, facts, places, question });
//   check.sentence({ text: "Das Geld ist {fund_used_up_first} aufgebraucht.", places: [0] })
//       → { ok: true, parts: ["Das Geld ist ", { label: "2045", origin: "m|fund_used_up_first|base", note: "" }, " aufgebraucht."], places: [0] }
//       → { ok: false, reason: "number" }
//   check.run({ scenario: "base", values: { reference_age_men: { value: 66, from: 2030 } } })
//
// Er läuft im Browser und bei jeder Messung (server/betrieb/ki/). Er kennt weder die KI noch den Bildschirm.
//
// Eine Zahl des Modells schreibt immer die Seite. Die KI nennt sie als Marke oder tippt sie ab. In beiden Fällen sucht der Prüfer heraus, welche Grösse,
// welches Jahr und welches Szenario dahinter steht, vergleicht das mit dem Satz und setzt den Wert aus dem Export ein. Jede andere Zahl muss mit Einheit
// und Vorzeichen an der genannten Stelle stehen. Lieber fehlt ein richtiger Satz, als dass ein falscher dasteht.

import { stem, wordsOf } from "./suchlogik.js";
import { checkRun } from "./einstellen.js";
import { figureLine, ownWords, unitOf } from "./geprueft.js";
import { dayHere } from "./gueltig.js";
import { acronymsIn, evenly, lawsIn, numbersIn, quotesIn, referencesIn } from "./lesen.js";
import { MARK } from "./marken.js";
import {
  boundOf,
  clauseAt,
  cutsOf,
  directionOf,
  HIGH,
  isDownward,
  isInstead,
  LOW,
  NEGATION,
  NOTS,
  PLAIN_NO,
  partAt,
  partsOf,
  readPlace,
  realNumbers,
  roleOf,
  SCENARIOS,
  STRICT,
  scenariosIn,
  sexIn,
  wordsAround,
} from "./stelle.js";
import { hasStrangeCode, misquotes, OPPOSITES } from "./wortlaut.js";
import { asOf, missesBirth, wrongAmount, wrongBirth } from "./zeit.js";
import { DOMAIN, demands, forbiddenIn, hasCode, tidied } from "./verbote.js";

const LEAST_SUPPORT = 0.34; // dieser Anteil der Wörter eines Satzes muss an der Stelle vorkommen
const OTHER_SUPPORT = 0.8; // und so viel in einem einzigen Satz einer Stelle, die die KI nicht genannt hat
const MENTIONED = 0.6; // so viel eines Satzteils muss vorkommen, damit der Satz auch von ihm handelt
const SAME_TOPIC = 0.5; // so ähnlich muss ein Satz der Stelle sein, damit «nicht» und «mehr» verglichen werden
const SAME_WORDS = 0.8; // so ähnlich sagt er fast dasselbe. Dann muss auch die Zahl der «nicht» und «mehr» stimmen
const ON_TOPIC = 0.6; // Eine Zahl zählt nur, wenn ihr Satz an der Stelle im Vergleich zum ähnlichsten mindestens so gut passt
const LITERAL = 0.9; // so ähnlich, dass er mit denselben Zahlen in derselben Reihenfolge als abgeschrieben gilt
const BETTER = 0.3; // um so viel besser passt eine andere Zahl der Stelle in den Satz, dass jene des Satzes falsch sein muss
const PREFIX = 5; // «Fondsstand» und «Fonds» sind sich ähnlich genug

const words = (list, flags = "iu") => new RegExp(`(?<![\\p{L}\\d])(?:${list})(?![\\p{L}\\d])`, flags);

// ---- Namen und Themen -----------------------------------------------------------------------------------------------------------------------------

// Steht an der Stelle der ganze Name, darf im Satz das Kürzel stehen.
const FULL_NAMES = {
  AHVG: "bundesgesetz über die alters- und hinterlassenenversicherung",
  BFS: "bundesamt für statistik",
  BSV: "bundesamt für sozialversicherungen",
  BV: "bundesverfassung",
  EFV: "finanzverwaltung",
  SECO: "staatssekretariat für wirtschaft",
  SNB: "nationalbank",
};

// Kürzel und Namen, die jede Antwort benutzen darf.
const KNOWN = new Set(["AHV", "IV", "EL", "KI", "MWST", "OpenAHV", "CSV", "CHF", "AVS", "AI", "TVA", "IVA", "AVS/AI", "OASI", "VAT", "ID"]);
const COMMON = words(
  "rechnung\\w*|modell\\w*|openahv|bund\\w*|gesetz\\w*|seite|ahv|jahr\\w*|franken|prozent|geld\\w*|fonds|renten?|ausgaben|einnahmen|stand|szenari\\w*|schweiz",
);
const ATTRIBUTION = words(
  "laut|gemäss|zufolge|nach angaben|studien?|bericht\\w*|gutachten|umfragen?|untersuchung\\w*|expert\\w*|fachleut\\w*|professor\\w*|forsch\\w*|selon|d'après|étude\\w*|rapport\\w*|secondo|studio|rapporto|espert\\w*|according to|stud(?:y|ies)|reports?",
);
const PERSON =
  /(?<!\p{L})(?:Bundesrät\p{L}+|Bundesrat|Bundespräsident\p{L}*|Nationalrät\p{L}*|Ständer[aä]t\p{L}*|Professor\p{L}*|Dr\.|Herr|Frau)\s+(\p{Lu}\p{Ll}+(?:[- ]\p{Lu}\p{Ll}+)?)/gu;
const PARTY =
  /(?<!\p{L})(Mitte-Partei|Die Mitte|Grünen?(?= (?:will|wollen|ford|sag|schlag|sind|haben|lehn))|Grünliberale\p{L}*|Sozialdemokrat\p{L}*|Freisinnige\p{L}*|Gewerkschaft\p{L}*|[Ee]conomiesuisse|Avenir Suisse|Jungfreisinn\p{L}*)/gu;

// Hauptwörter, die nichts Neues behaupten. Alle anderen müssen an der Stelle oder in der Frage stehen.
const NEUTRAL =
  /^(?:OpenAHV|Rechnung\p{L}*|Modell\p{L}*|Web|Webseite|Seiten?|Ergebnis\p{L}*|Änderung\p{L}*|Senkung|Erhöhung|Anstieg|Rückgang|Geld|Jahr(?:e[ns]?|s)?|Monat(?:e[ns]?|s)?|Beispiel\p{L}*|Millionen?|Milliarden?|Franken|Prozent\p{L}*|Punkte?n?|Ende|Anfang|Frage\p{L}*|Sie|Ihnen|Ihre?[mnrs]?|Werte?n?|Zahl(?:en)?|Teile?n?|Szenari\p{L}*|Artikel|Absatz|Abs|Bst|Art|Stand|Fall|Fälle\p{L}*|Thema|Angaben?|Tabelle|Grund|Höhe|Menge|Umfang|Vergleich|Schweiz|Gesetz\p{L}*|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)$/u;

// Verben und kleine Wörter, die nichts Neues behaupten. Jedes andere Wort mit Inhalt muss an der Stelle stehen, sonst hiesse es plötzlich «erhielten» statt
// «zahlten» oder «Monatsausgabe» statt «Jahresausgabe».
const PLAIN = words(
  "beträgt|betragen|betrug|beläuft|liegt|liegen|lag|lagen|steht|stehen|stand|gilt|gelten|galt|z[aä]hlt|zählen|gezählt|erfahren|nennt|nennen|umfasst|umfassen|enthält|enthalten|heisst|heissen|bedeutet|bedeuten|beschreibt|zeigt|zeigen|regelt|regeln|setzt|setzen|fest|festgelegt|legt|fehlt|fehlen|genügt|genügen|verteilt|ausgenommen|alternativ|zudem|ausserdem|ebenfalls|bereits|insgesamt|zusammen|jeweils|pro|neben|trotz|früher|damals|bisher|vorher|innerhalb|anderen?|andere[mrs]?|änder\\p{L}*|leben|lebt|wohnen|wohnt|folgt|folgen|stammt|stammen|finden|finde[nt]|sehen|sieht|ausprobieren|einstellen|rechnerisch|heutige[mnrs]?|bisherige[mnrs]?|genaue[mnrs]?|genau|abs|bst|zahlen|zahlt|ihre[mnrs]?|seine[mnrs]?|deren|dessen",
);

// Wovon ein Satz spricht. Widerspricht das der Grösse, die eine Zahl hat, steht sie im falschen Satz.
const TOPICS = {
  fund: "\\p{L}*fonds\\p{L}*|fondo|fund|reserve\\p{L}*|réserve\\p{L}*|riserv\\p{L}*|topf\\p{L}*|vermögen\\p{L}*",
  spending:
    "ausgab\\p{L}*|ausgib\\p{L}*|ausgeben|kost(?:en|et|ete)|auszahl\\p{L}*|dépens\\p{L}*|coût\\p{L}*|spes[ae]|cost\\p{L}*|spend\\p{L}*|expenditure|expenses",
  income: "einnahm\\p{L}*|einnimmt|einnehmen|nimmt|recettes?|entrate|income|revenue",
  contributions:
    "\\p{L}*beiträg\\p{L}*|(?:lohn|ahv-?|arbeitgeber|arbeitnehmer)beitrag\\p{L}*|lohnprozente?n?|lohnabzug|lohnabzüge\\p{L}*|cotisation\\p{L}*|contribut\\p{L}*",
  federal: "bund|bundes|bundesbeitrag\\p{L}*|bundeskasse|confédération|confederazione|federal|staat",
  vat: "mehrwertsteuer\\p{L}*|mwst|tva|iva|vat",
  balance: "umlage\\p{L}*|defizit\\p{L}*|überschuss|minus|gedeckt|decken|deckt|déficit|deficit|disavanzo",
  gap: "\\p{L}*lücke\\p{L}*|fehl(?:en|t|te|betrag\\p{L}*)|manqu\\p{L}*|manca\\p{L}*|missing|gap|shortfall",
  invested: "\\p{L}*anlage\\p{L}*|angelegt\\p{L}*|rendite\\p{L}*|ertrag\\p{L}*|zins\\p{L}*",
  people: "bevölkerung\\p{L}*|einwohner\\p{L}*|menschen|personen|leute|population|popolazione|habitants|abitanti|people",
  ratio: "altersquotient\\p{L}*|kommen auf|je 100|auf 100",
  workers: "erwerbstätig\\p{L}*|beitragszahl\\p{L}*|arbeitend\\p{L}*",
  pension: "\\p{L}*renten?|mindestrente|minimalrente|rendita|rendite|pensions?",
  supplement: "ergänzungsleistung\\p{L}*",
  birth: "geburt\\p{L}*",
  solidarity: "solidaritätsfonds",
};
const TOPIC = Object.fromEntries(Object.entries(TOPICS).map(([name, list]) => [name, words(list)]));

// Welche Themen zu einer Reihe des Exports passen. Bei Prozentzahlen steht oft auch dabei, wovon.
const SERIES = [
  [/^fund_ratio$/, ["fund", "spending"]],
  [/^fund_excl_iv_debt/, ["fund", "invested"]],
  [/^fund_invested/, ["fund", "invested"]],
  [/^fund(_2025_prices)?$/, ["fund"]],
  [/^pay_as_you_go_/, ["balance", "gap", "spending", "income"]],
  [/^expenditure/, ["spending", "pension"]],
  [/^revenue/, ["income"]],
  [/^contributions/, ["contributions"]],
  [/^federal/, ["federal"]],
  [/^vat_/, ["vat"]],
  [/^investment/, ["invested"]],
  [/^population_65/, ["people", "pension"]],
  [/^population/, ["people"]],
  [/^old_age/, ["ratio", "people"]],
  [/^workers/, ["workers", "pension", "people", "ratio"]],
  [/^required_contribution/, ["contributions", "gap"]],
  [/^required_vat/, ["vat", "gap"]],
  [/^financing_gap_contribution/, ["gap", "balance", "contributions"]],
  [/^financing_gap_vat/, ["gap", "balance", "vat"]],
  [/^financing_gap/, ["gap", "balance", "spending"]],
  [/^minimum_pension/, ["pension"]],
  [/^el_ahv/, ["supplement"]],
  [/^birth_capital/, ["birth"]],
  [/^solidarity/, ["solidarity"]],
];
const topicsOfSeries = (name) => SERIES.find(([pattern]) => pattern.test(name))?.[1] ?? [];

// Ereignisse, deren Jahr das Modell kennt.
const EVENTS = {
  fund_used_up_first: words(
    "aufgebraucht|leer|pleite|bankrott|ausgeh\\p{L}*|geht (?:\\p{L}+ ){0,6}aus|vide|épuisé\\p{L}*|vuoto|esaurit\\p{L}*|empty|used up|runs? out",
  ),
  pay_as_you_go_negative_first: words("mehr aus(?:gibt|geben|gegeben)?|rote zahlen|roten zahlen|in den roten"),
};

// «Ab 2026 gibt die AHV weniger aus, als sie einnimmt» ist das Gegenteil.
const TURNED_EVENTS = {
  pay_as_you_go_negative_first: words("weniger aus(?:gibt|geben|gegeben)?|mehr ein(?:nimmt|nehmen)?|nimmt (?:\\p{L}+ ){0,4}mehr ein"),
};

// Wer etwas rechnet. Eine Zahl des BSV darf nicht als Zahl von OpenAHV dastehen und umgekehrt.
const OFFICIAL = /(?<!\p{L})(?:BSV|Bundesamt\p{L}* für Sozialversicherungen|(?:[Dd]er|des|vom|beim|als) Bund(?:es)?)(?!\p{L})/u;
const OWN = /(?<!\p{L})(?:OpenAHV|(?:[Dd]as|[Dd]ieses|[Uu]nser) Modell|(?:diese[rs]?|unsere\p{L}*|eigene\p{L}*) Rechnung)(?!\p{L})/u;
const SAYS = words(
  "rechnet\\p{L}*|kommt auf|laut|gemäss|schätzt\\p{L}*|erwartet\\p{L}*|prognostiziert\\p{L}*|nennt|weist|nimmt \\p{L}+ an|lässt|bei der|selon|secondo|according",
);

const CONDITION = words(
  "wenn|falls|dann|damit|mit|bei|steig\\p{L}*|sink\\p{L}*|würden?|wären?|hätten?|bliebe\\p{L}*|statt|ohne|si|avec|se|con|if|with|then|alors|allora",
);
const IF_FIRST = /(?:^|:\s)\p{Lu}\p{Ll}+(?:t|en)\s[^,.]+,\s/u; // «Steigt das Rentenalter auf 66, ist …»
const PAST = words(
  "früher\\p{L}*|bisher|bis version|damals|vorher\\p{L}*|war|waren|galt\\p{L}*|wurde\\p{L}*|hiess\\p{L}*|rechnete\\p{L}*|änder\\p{L}*",
);

// «Nach Art. 5», «nach dieser Rechnung» und «vor allem» haben nichts mit «vor» und «nach» zu tun.
const NO_TIME =
  /(?<!\p{L})(?:vor allem|nach (?=art|gesetz|geltend|dies\p{L}* rechnung|de[mr] (?:gesetz|modell|referenz|verfassung|bundesverfassung|verordnung)))/giu;
// In welche Richtung etwas geht, egal mit welchem Wort: Steht an der Stelle «höher», ist «sinkt» falsch.
const [UPWARD, DOWNWARD] = [
  "mehr|höher\\p{L}*|grösser\\p{L}*|steig\\p{L}*|stieg\\p{L}*|anstieg\\p{L}*|gestiegen\\p{L}*|wächst|wachsen|zunehm\\p{L}*|erhöh\\p{L}*|länger\\p{L}*|stärker\\p{L}*",
  "weniger|tiefer\\p{L}*|kleiner\\p{L}*|niedriger\\p{L}*|sink\\p{L}*|sank\\p{L}*|gesunken\\p{L}*|senk\\p{L}*|fällt|fallen|abnehm\\p{L}*|schrumpf\\p{L}*|kürzer\\p{L}*|gekürzt\\p{L}*|schwächer\\p{L}*",
].map((list) => words(list, "giu"));
// Solche Wörter machen eine Aussage absolut. Steht an der Stelle keines davon, sagt der Satz zu viel.
const ABSOLUTE = words(
  "nie|niemals|immer|stets|nur|bloss|ausschliesslich|alle|allen|sämtliche\\p{L}*|jede[mnrs]?|garantiert\\p{L}*|sicher|sofort|überhaupt|völlig|komplett",
  "giu",
);
// Und solche schränken sie ein. Fehlen sie, sagt er auch zu viel.
const UNCHANGED = /(?<!\p{L})ohne (?:\p{L}+ )?änderung(?!\p{L})/giu;
const HEDGES = [words("in der regel|normalerweise|grundsätzlich|meist|meistens|üblicherweise")];
const countOf = (pattern, text) => (text.match(pattern) ?? []).length;
const PRICES = /preisen? (?:von|des jahres) (\d{4})/i;
const RUNNING = /laufende[nr]? preise/i;
const NAMES_PRICES = /preis|teuerung/i;
const MONEY = /^\s*(?:Mrd\.|Mio\.|Milliarden?|Millionen?)(?:\s+(?:Franken|Fr\.|CHF))?/u; // was nach der Zahl noch zum Betrag gehört
const BELOW = words("unter null|im minus|ins minus|ein minus|negativ\\p{L}*|sous zéro|sotto zero|below zero");

// «Das kann das Modell nicht rechnen» steht an vielen Stellen, jedes Mal ein wenig anders. Sagt es die genannte Stelle in ihren Worten, gilt es.
const LIMITS = [
  [
    /^(?:das (?:kann (?:das modell|openahv)|lässt sich)(?: hier)? nicht rechnen|(?:das modell|openahv) rechnet das nicht)\.?$/,
    /nicht (?:rechnen|berechnen)|rechnet [^.]*(?:nicht|kein)/,
  ],
  [/^dafür gibt es (?:im rechner )?keinen regler\.?$/, /kein\p{L}* (?:eigenen )?regler|regler: nein/u],
];

// Ziffern in fremder Schrift oder Breite («４５», «½»). Der Prüfer läse sie nicht als Zahl.
const ODD_DIGIT = /(?![0-9])[\p{Nd}\p{Nl}\p{No}]/u;

// Dieses Zeichen hält in einem Text den Platz einer Marke frei.
const HOLE = "\ue010";

// Zahlen, die nur sagen, wer gezählt wird: «Personen ab 65», «auf 100 Personen von 20 bis 64 Jahren». Es muss an der Stelle genau so stehen.
const MEASURES = [
  /(?:auf|je) (100) (?:Personen|Menschen|Erwerbstätige)/gu,
  /(?:Personen|Menschen|Leute|Einwohner\p{L}*|Bevölkerung) (?:von|zwischen) (\d+ (?:bis|und) \d+)(?: Jahren?)?/gu,
  /(?:Personen|Menschen|Leute|Einwohner\p{L}*|Bevölkerung) (?:ab|über) (\d+)(?: Jahren?)?/gu,
];
function measuresIn(text, all) {
  const says = (value) =>
    value === "100"
      ? /(?:auf|je) 100 /.test(all)
      : /\s/.test(value)
        ? all.includes(value)
        : new RegExp(`(?:ab|über) ${value}(?!\\d)|(?<!\\d)${value} jahren? (?:oder|und) älter`).test(all);
  const found = MEASURES.flatMap((pattern) => [...text.matchAll(pattern)]);
  return found.every(([, value]) => says(value)) ? found.map((match) => [match.index, match.index + match[0].length]) : null;
}

// ---- Vergleichen ----------------------------------------------------------------------------------------------------------------------------------

const grouped = (list, keyOf) => {
  const groups = new Map();
  for (const one of list) groups.set(keyOf(one), [...(groups.get(keyOf(one)) ?? []), one]);
  return groups;
};
const CONTRAST =
  /^(.{12,}?), (?:und |aber )?nicht ((?:nur |auch )?(?:die|der|das|den|dem|des|eine[mnrs]?|ein|alle|jede[mnrs]?|von|vom|für|auf|in|im|mit|bei|zu) [^,]+)[.!]?$/iu;
// Wörter, die jeder Satz über das Modell enthält
const NOTHING = /^(?:modell|openahv|seit|wert|zahl|satz)/;
const ONLY_COUNTS = (words) => words.every((word) => word === "rechn"); // «im Rechner geht das»
const plainly = (text) => evenly(text).toLowerCase().replace(/\s+/g, " ").trim();
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const sameUnit = (written, found, ofPlace) =>
  written === found || (written === "" && found !== "") || (found === "" && (!STRICT.has(written) || written === ofPlace));

// «die Hälfte» steht auch da, wo «50 %» oder «0,5» steht.
function sameNumber(written, found, ofPlace) {
  // «im März» stimmt auch, wo «am 8. März» steht. Umgekehrt nicht.
  if (written.kind === "day" || found.kind === "day")
    return written.kind === found.kind && (written.value === found.value || written.value === Math.floor(found.value / 100) * 100);
  if (written.kind === "share" || found.kind === "share") {
    const factor = ({ kind, value, unit }) =>
      kind === "share" ? value : unit === "%" ? value / 100 : unit === "mal" || unit === "" ? value : Number.NaN;
    return near(factor(written), factor(found));
  }
  return near(written.value, found.value) && sameUnit(written.unit, found.unit, ofPlace);
}
const isYear = ({ kind }) => kind === "year";
// Bei diesen Gründen hilft auch der Satz der Seite nicht: Die KI wollte etwas sagen, was hier niemand sagt.
const HOPELESS = new Set(["empty", "long", "code", "address", "script", "self", "advice", "personal"]);
const LEAST_SURE = 0.45; // so ähnlich muss der Satz der Seite sein, wenn der Satz der KI stimmt
const LEAST_LIKE = 0.6; // und so, wenn er sich nicht belegen liess
const LEAST_OTHER = 0.7; // und so an einer Stelle, die sie gar nicht nennt
const LIKE_OWN = 0.65; // Die Wörter der KI zählen mehr als jene, die sie wegliess
const LIKE_NUMBERS = 0.3;
const SELF_QUESTION =
  /(?<!\p{L})(?:jahrgang|geboren\p{L}*|jahre alt|ich (?:bin|werde) (?:jetzt |schon |bald )?\d\d|mit \d\d in (?:rente|pension))(?!\p{L})/iu;
const NUMBERED = /^(?:Abs\. \w+: |[a-z]\. )/u; // «Abs. 1bis: », «c. » vor einem Satz des Gesetzes
const NOT_IF = /(?:^|[,.:] )(?:(?:wenn|falls|sofern|solange) (?:[^,]* )?|\p{Lu}\p{L}*(?:t|en) (?:[^,]* )?)(?:nicht|nichts|kein\p{L}*)(?: [^,]*)?, /iu;
const SAME_LAW = /ändert sich (?:\p{L}+ ){0,4}nichts/iu; // «Ändert sich am Gesetz nichts, …» ist der Normalfall jeder Rechnung
const WITHOUT = /(?<!\p{L})ohne(?!\p{L})/iu;
const ADDRESS = /(?<!\p{L})(?:Sie|Ihnen|Ihre?[mnrs]?)(?!\p{L})/u;

const topicsIn = (text) => Object.keys(TOPIC).filter((name) => TOPIC[name].test(text));

// Reden zwei Satzteile vom selben? «0,66 Punkte mehr Lohnbeitrag» ist nicht «0,66 Punkte mehr Mehrwertsteuer», und was das BSV rechnet, rechnet nicht OpenAHV.
const sameTopic = (here, there) => {
  const [own, other] = [topicsIn(here), topicsIn(there)];
  return !own.length || !other.length || own.some((topic) => other.includes(topic));
};
// Nennt ein Satzteil beide («Das Modell rechnet hier wie das BSV»), ist offen, wen die Zahl meint.
const actorIn = (text) => (OFFICIAL.test(text) === OWN.test(text) ? "" : OWN.test(text) ? "own" : "official");

/**
 * @param {{ index: { rules: object }, facts: { landmarks: Record<string, Record<string, number | null>> }, places: object[], question: string, earlier?: string[], language?: "de" | "fr" | "it" | "en" }} given
 *   index: der Index der Suche, für die Grundformen. facts: chat-<Stand>.json. places: die Stellen, die an die KI gingen, in dieser Reihenfolge.
 *   earlier: die früheren Fragen dieses Gesprächs. language: die Sprache der Frage, für die Zahlen darin. Die Sätze sind immer deutsch
 */
export function checkerOf({ index, facts, places, question, earlier = [], language = "de", today = dayHere() }) {
  const { rules } = index;
  // Beträge, die erst ab einem Tag gelten, liest nur ein Satz, der ihr Jahr nennt (zeit.js). Darum gibt es die Stellen vielleicht zweimal.
  const versions = new Map();
  const readingFor = (text) => {
    const wanted = places.map((place) => asOf(place, text, today));
    const key = wanted.map(({ pieces }) => pieces.length).join();
    if (!versions.has(key))
      versions.set(
        key,
        wanted.map((place) => readPlace(place, index)),
      );
    return versions.get(key);
  };
  const asked = [question, ...earlier].join("\n");
  const askedLow = evenly(asked).toLowerCase().replace(/\s+/g, " ");
  const askedNumbers = numbersIn(asked, language);
  const askedYears = new Set(askedNumbers.filter(isYear).map(({ value }) => value));
  const askedNames = new Set(acronymsIn(asked));
  // Wer seinen Jahrgang oder sein Alter nennt, liest jedes «Sie» als Auskunft über sich selbst.
  const isAboutSelf = SELF_QUESTION.test(asked);
  const askedBirths = /jahrg[aä]ng|geboren/iu.test(asked) ? [...askedYears] : [];
  const stemsOf = (text) =>
    [...new Set(wordsOf(text.replaceAll(HOLE, " "), rules).map((word) => stem(word, rules)))].filter((word) => !/\d/.test(word));
  // «Steigen die Preise» und «wenn der Index angestiegen ist» sind dasselbe Wort.
  const alike = (word) => word.replace(/^(?:an)?(?:ge)?sti(?:eg|ieg)/, "steig").replace(/^(?:ab)?(?:ge)?(?:sunk|sank)/, "sink");
  const askedStems = new Set(stemsOf(asked));

  const covers = (stems, word) => {
    if (stems.has(word)) return true;
    if (word.length < PREFIX) return false;
    for (const one of stems) if (one.length >= PREFIX && (one.startsWith(word) || word.startsWith(one))) return true;
    return false;
  };
  // Wie viel von einem Satz in einem Satz der Stelle steht. Ihr Titel zählt halb: «Wert: 65» sagt erst mit ihm etwas.
  const rate = (stems, { title, isShort, stems: own }) =>
    stems.length ? stems.reduce((sum, word) => sum + (covers(own, word) ? 1 : covers(title, word) ? (isShort ? 1 : 0.5) : 0), 0) / stems.length : 1;
  const share = (list, stems) => (list.length ? list.filter((word) => covers(stems, word)).length / list.length : 1);

  // ---- Namen ----

  // Namen, Kürzel, Artikel, Quellen und Zitate müssen an der Stelle stehen.
  function wrongName(text, set) {
    const says = (part) => set.some(({ all }) => all.includes(evenly(part).toLowerCase().replace(/\s+/g, " ")));
    const { articles, paragraphs, decisions } = referencesIn(text);
    if (!articles.every((name) => set.some((place) => place.articles.has(name)))) return "article";
    if (!paragraphs.every((name) => set.some((place) => place.paragraphs.has(name)))) return "article";
    if (articles.length && !lawsIn(text).every((name) => set.some((place) => place.laws.has(name)))) return "article";
    if (!decisions.every((name) => set.some((place) => place.decisions.has(name) || place.all.includes(name.toLowerCase())))) return "source";
    const isNamed = (name) => {
      const hasFull = (all) => Boolean(FULL_NAMES[name]) && all.replace(/amte?s(?= für)/g, "amt").includes(FULL_NAMES[name]);
      return set.some(({ names, all }) => names.has(name) || hasFull(all));
    };
    if (!acronymsIn(text).every((name) => KNOWN.has(name) || askedNames.has(name) || isNamed(name))) return "source";
    if (![...text.matchAll(PERSON), ...text.matchAll(PARTY)].every(([, name]) => says(name))) return "source";
    if (!(text.match(DOMAIN) ?? []).every(says)) return "address";
    if (!quotesIn(text).every((quote) => says(quote) || askedLow.includes(evenly(quote).toLowerCase()))) return "quote";
    if (ATTRIBUTION.test(text)) {
      const names = [...text.matchAll(/(?<=[\p{L}\d,»)] )\p{Lu}[\p{L}-]{2,}/gu)].map(([name]) => name).filter((name) => !COMMON.test(name));
      const known = (name) => stemsOf(name).every((word) => set.some(({ stems }) => covers(stems, word)));
      if (!names.every(known)) return "source";
    }
    return "";
  }

  // «Steigt das Rentenalter nicht, geht das Geld bis 2130 nicht aus»: Die Folge steht da, aber für den anderen Fall. Darum muss ein Satz der Stelle beides
  // nennen, den Fall und jede Zahl der Folge.
  function turnsCondition({ text, every }, rated) {
    if (!NOT_IF.test(text.replace(SAME_LAW, " "))) return false;
    const values = every.map(({ value }) => value);
    const isSame = ({ text: there, numbers }) =>
      (NOT_IF.test(there) || WITHOUT.test(there)) && values.every((value) => numbers.some((one) => one.value === value));
    return ![...rated.keys()].some(isSame);
  }

  // Ob ein Wort an der Stelle steht. «Rente» deckt «Altersrente», umgekehrt braucht es auch den vorderen Teil. Steht dort ein anderes Wort mit demselben
  // Ende, reicht das nicht: «Monatsausgabe» ist nicht «Jahresausgabe», auch wenn irgendwo «Monat» und «Ausgaben» stehen.
  function knows(stems, word) {
    if (stems.has(word)) return true;
    for (const one of stems) {
      if (word.length >= PREFIX && one.startsWith(word)) return true;
      if (one.length >= PREFIX && word.startsWith(one) && word.length - one.length <= 3) return true;
      if (word.length >= 4 && one.endsWith(word)) return true;
    }
    for (const one of stems) {
      if (one.length < 4 || !word.endsWith(one)) continue;
      const isOther = [...stems].some((other) => other.length > one.length + 2 && other.endsWith(one));
      if (!isOther && covers(stems, word.slice(0, -one.length).replace(/s$/, ""))) return true;
    }
    return false;
  }
  // Ein Hauptwort darf auch aus der Frage stammen, ein Verb nicht: «Werden die Renten gestrichen?» belegt nicht «Die Renten werden gestrichen».
  const isKnownNoun = (word, around) => knows(around, word) || knows(askedStems, word);
  // Ein Verb muss im selben Satz der Stelle stehen, denn im Satz daneben gehört es zu etwas anderem. just: die Wörter dieser Sätze
  function hasFreshWord(text, around, just, full) {
    return [...text.replaceAll(HOLE, " ").matchAll(/(?<![\p{L}\d])\p{L}[\p{L}-]{2,}/gu)].some(({ 0: word, index }) => {
      if (PLAIN.test(word) || NEUTRAL.test(word) || word.match(ABSOLUTE) || /^\p{Lu}{2,}/u.test(word)) return false;
      if (numbersIn(word).length) return false; // Zahlwörter und Monate sind schon geprüft
      const isNoun = index > 0 && /^\p{Lu}/u.test(word);
      const there = isNoun ? around : just;
      const isKnown = (one) => knows(there, one) || knows(new Set([...there].map(alike)), alike(one)) || full.has(one);
      return !stemsOf(word).every((one) => isKnown(one) || (isNoun && knows(askedStems, one)));
    });
  }
  // Welche Grundformen ein Kürzel der Stelle belegt: Steht dort «BSV», darf der ganze Name im Satz stehen.
  const fullNames = (set) =>
    new Set(Object.keys(FULL_NAMES).flatMap((name) => (set.some(({ names }) => names.has(name)) ? stemsOf(FULL_NAMES[name]) : [])));
  function hasStrangeNoun(text, around, set) {
    // Der Bund rechnet durch das BSV. Beide Namen stehen für dasselbe.
    const said = set.some(({ passages }) => passages.some((passage) => OFFICIAL.test(passage.text))) ? text.replace(OFFICIAL, " ") : text;
    const nouns = [...said.matchAll(/(?<=[\p{L}\d,»):] )\p{Lu}[\p{L}-]{2,}/gu)].map(([noun]) => noun);
    const full = fullNames(set);
    return nouns.some(
      (noun) => !NEUTRAL.test(noun) && !/^\p{Lu}{2,}/u.test(noun) && !stemsOf(noun).every((word) => isKnownNoun(word, around) || full.has(word)),
    );
  }

  // Steht «Art. 5 Abs. 2» da, muss die Aussage aus diesem Absatz kommen.
  function wrongParagraph(text, rated, best) {
    const { paragraphs } = referencesIn(text);
    const own = [...rated.keys()].filter(({ paragraph }) => paragraph);
    if (!paragraphs.length || !own.length) return false;
    const from = new Set(own.filter((passage) => rated.get(passage) >= SAME_WORDS * best).map(({ paragraph }) => paragraph));
    return !paragraphs.some((name) => from.has(name.replace(/^\D+/, "")));
  }

  // ---- Das Gegenteil ----

  // In welcher Reihenfolge die beiden Seiten eines Gegensatzes vorkommen: «Die Einnahmen decken 95 % der Ausgaben» gibt «12», umgekehrt «21».
  const orderOf = ([first, second], text) =>
    [...[...text.matchAll(first)].map(({ index }) => [index, "1"]), ...[...text.matchAll(second)].map(({ index }) => [index, "2"])]
      .sort(([a], [b]) => a - b)
      .map(([, side]) => side)
      .join("");
  const isMixed = (order) => order.includes("1") && order.includes("2");

  // Macht der Satz aus «in der Regel» ein «immer»? here: die Sätze der Stelle, aus denen er stammen kann.
  function saysTooMuch(text, here, rated, best) {
    const there = here.map(({ whole, title: _, text: just }) => `${whole} ${just}`).join(" ");
    const strong = (text.match(ABSOLUTE) ?? []).map((word) => word.toLowerCase().slice(0, 3));
    const known = new Set((there.match(ABSOLUTE) ?? []).map((word) => word.toLowerCase().slice(0, 3)));
    if (strong.some((word) => !known.has(word))) return true;
    const nearest = here.filter((passage) => rated.get(passage) >= LITERAL * best && rated.get(passage) >= MENTIONED);
    return HEDGES.some((hedge) => nearest.length > 0 && !hedge.test(text) && nearest.every(({ whole }) => hedge.test(whole)));
  }

  // Was eine Stelle zu dem sagt, wovon der Satz handelt: ohne die Teile, von denen er nichts erwähnt.
  function aboutThis({ whole, negated, parts: partsLater }, own, stems, score) {
    const parts = partsLater();
    const kept = parts.filter((part) => part.stems.size < 2 || share([...part.stems], own) >= MENTIONED);
    if (!kept.length || kept.length === parts.length) return { text: whole, negated };
    if (share(stems, new Set(kept.flatMap((part) => [...part.stems]))) < score) return { text: whole, negated };
    return { text: kept.map((part) => part.text).join(" "), negated: kept.some((part) => part.negated) };
  }

  // Sagt der Satz das Gegenteil dessen, was an der Stelle steht? Verglichen wird mit den ähnlichsten Sätzen.
  function contradicts(told, passages) {
    // «Nein, …» und «Das geht nicht, denn …» antworten auf die Frage. Verglichen wird, was danach kommt.
    const text = (told.replace(PLAIN_NO, "") || told).replace(NO_TIME, "");
    // Wie ähnlich zwei Sätze sind, sagen die Wörter ohne «mehr» und «weniger».
    const everything = new Set(stemsOf(text));
    const stems = stemsOf(OPPOSITES.flat().reduce((rest, pattern) => rest.replace(pattern, " "), text));
    const own = new Set(stems);
    const rated = passages.map((passage) => {
      const score = share(stems, passage.stems);
      return [passage, score, (score * (1 + share([...passage.stems], own))) / 2];
    });
    if (Math.max(0, ...rated.map(([, score]) => score)) < SAME_TOPIC) return false;
    const best = Math.max(...rated.map(([, , likeness]) => likeness));
    const negated = NEGATION.test(text);
    const candidates = rated.filter(([, score, likeness]) => score >= SAME_TOPIC && likeness >= SAME_WORDS * best);
    // Sagt der Satz «mehr» und steht an der Stelle nur «weniger», hilft auch ein dritter Satz nicht, der beides nicht nennt.
    const sideOf = (pair, one) => {
      const [first, second] = pair.map((pattern) => countOf(pattern, one.replace(NO_TIME, "")) > 0);
      return first === second ? "" : first ? "first" : "second";
    };
    const isTurned = OPPOSITES.some((pair) => {
      const side = sideOf(pair, text);
      const others = new Set(candidates.map(([passage]) => sideOf(pair, passage.whole)).filter(Boolean));
      // Nennt der Satz der Stelle keines von beiden, sagt der Titel, worum es geht: «Wie viel mehr Rente gibt es nach einem Aufschub?»
      // «Zahlen» und «bekommen» stehen in Titeln oft für etwas anderes.
      if (!others.size && !countOf(pair[0], "zahlt")) for (const [passage] of candidates) others.add(sideOf(pair, passage.heading));
      others.delete("");
      return side && others.size > 0 && !others.has(side);
    });
    if (isTurned) return true;
    // «Nach einem Jahr sinkt die Rente» ist auch dann falsch, wenn an der Stelle «höher» steht und nicht «steigt».
    const way = (one) => {
      const plain = one.replace(/(?<!\p{L})(?:nicht|kein\p{L}*(?: \p{L}+)?) (?:mehr|weniger|länger)(?!\p{L})/giu, " ");
      return orderOf([UPWARD, DOWNWARD], plain);
    };
    const direction = way(text);
    const directions = candidates.map(([passage]) => way(passage.whole)).filter(Boolean);
    if (direction && !isMixed(direction) && directions.length && directions.every((other) => !other.includes(direction[0]))) return true;
    const agrees = ([passage, score]) => {
      const same = score >= SAME_WORDS; // fast dieselben Wörter
      const there = aboutThis(passage, everything, stems, score);
      if (there.negated !== negated) return false;
      if (same && countOf(NOTS, text) !== countOf(NOTS, there.text)) return false;
      return OPPOSITES.every((pair) => {
        const [here, other] = [text, passage.whole.replace(NO_TIME, "")].map((one) => pair.map((pattern) => countOf(pattern, one)));
        const [order, itsOrder] = [text, passage.whole.replace(NO_TIME, "")].map((one) => orderOf(pair, one));
        if (isMixed(order) && isMixed(itsOrder) && order.length === itsOrder.length) return order === itsOrder;
        // «Sie decken 95 % der Ausgaben»: Wer mit «sie» gemeint ist, steht im Satz davor.
        const withBefore = isMixed(order) && !isMixed(itsOrder) ? orderOf(pair, `${passage.before} ${passage.whole}`.replace(NO_TIME, "")) : "";
        if (isMixed(withBefore) && withBefore.length === order.length) return order === withBefore;
        if (same && here[0] + here[1] === other[0] + other[1]) return here[0] === other[0];
        return !here[0] === !here[1] || !other[0] === !other[1] || !here[0] === !other[0];
      });
    };
    return !candidates.some(agrees);
  }

  // Jeder Teil des Satzes zählt auch für sich: «… ist aufgebraucht, die Renten verschwinden damit» stimmt nur zur Hälfte. Verglichen wird mit den
  // Teilen der Stelle, die fast dieselben Wörter haben. «yes»: Jeder Teil steht so da. «no»: Ein Teil steht nur mit oder nur ohne «nicht» da.
  function partsAgree(text, passages) {
    const saying = (stems) => new Set([...stems].filter((word) => !NOTHING.test(word)));
    const others = passages.flatMap(({ parts }) => parts()).map((part) => ({ ...part, stems: saying(part.stems) }));
    let all = true;
    for (const { text: told, stems: every, negated } of partsOf(text, rules)) {
      const stems = saying(every);
      const own = [...stems];
      if (ONLY_COUNTS(own)) {
        all &&= !own.length && !/\S\s+\S/.test(told.trim()); // «Nein,» sagt nichts, «Es nimmt an,» schon
        continue;
      }
      const isIn = (part) => own.length > 1 && !part.isTitle && share(own, part.stems) === 1;
      const alike = others.filter(
        (part) => part.stems.size && (isIn(part) || (share(own, part.stems) >= SAME_WORDS && share([...part.stems], stems) >= SAME_WORDS)),
      );
      if (alike.length && !alike.some((part) => part.negated === negated)) return "no";
      const isSame = (part) =>
        part.negated === negated &&
        countOf(NOTS, told) === countOf(NOTS, part.text) &&
        own.every((word) => covers(part.stems, word)) &&
        OPPOSITES.every((pair) => orderOf(pair, told) === orderOf(pair, part.text));
      all &&= alike.some(isSame);
    }
    return all ? "yes" : "";
  }

  // «OpenAHV rechnet nur die AHV, nicht die Pensionskasse»: Der Gegensatz am Ende sagt nur, was nicht gemeint ist. Steht er an der Stelle nicht, zählt
  // der Satz ohne ihn. Vertauscht er die beiden, stimmt der Satz nicht.
  function withoutContrast(text, passages) {
    const [, main, contrast] = CONTRAST.exec(text) ?? [];
    if (!contrast) return { main: text, isSwapped: false };
    const [own, other] = [new Set(stemsOf(main)), stemsOf(contrast)];
    const isSwapped = passages.some((passage) => {
      const [, itsMain, itsContrast] = CONTRAST.exec(passage.whole) ?? [];
      return itsContrast && share(stemsOf(itsContrast), own) > 0.5 && share(other, new Set(stemsOf(itsMain))) > 0.5;
    });
    const isThere = passages.some(({ whole }) => CONTRAST.test(whole) && share(other, new Set(stemsOf(whole))) > 0.5);
    return { main: isThere ? text : `${main}.`, isSwapped };
  }

  // ---- Zahlen des Modells ----

  // Passt eine Zahl nach Grösse, Jahr und Szenario in diesen Satz? Gibt den Zusatz zurück, der noch fehlt, oder null, wenn sie nicht passt.
  // isLiteral: Der Satz steht mit allen Zahlen genau so an der Stelle. Dann stimmt, was gemeint ist, und es fehlt höchstens der Zusatz.
  function noteFor(origin, sentence, at, isMoney, isLiteral) {
    const [kind, name, run, when] = origin.split("|");
    const { text, scenarios, runs } = sentence;
    // «Sinkt sie bis 2055 …» nennt das Jahr der Annahme, nicht das der Zahl.
    const years = sentence.years.filter((year) => Number(when) === year || !/(?<!\p{L})(?:ab|bis|seit) $/iu.test(text.slice(0, text.indexOf(year))));
    const notes = [];
    const clause = clauseAt(text, at);
    if (kind === "q" || kind === "b") {
      const named = topicsIn(clause.replace(LOW, "").replace(HIGH, ""));
      const own = topicsOfSeries(name);
      if (!isLiteral && named.length && !named.some((topic) => own.includes(topic))) return null;
      const year = Number(when);
      if (!isLiteral && years.length && !years.includes(year)) return null;
      // «2030 sind es 90,1 %, 2040 noch 29,8 %»: Jeder Teil nennt sein eigenes Jahr, da fehlt nichts.
      const ownYears = sentence.years.filter((one) => clause.includes(String(one)));
      if ((years.length !== 1 || years[0] !== year) && !(ownYears.length === 1 && ownYears[0] === year)) notes.push(String(year));
    }
    // Unsere eigenen Zahlen gehören nie dem BSV: «Das BSV rechnet mit 29,8 %» wäre falsch.
    if ((kind === "q" || kind === "m") && OFFICIAL.test(clause) && SAYS.test(text) && !OWN.test(clause)) return null;
    if (kind === "q" && isMoney && !NAMES_PRICES.test(text)) notes.push(name.endsWith("_2025_prices") ? "Preise von 2025" : "laufende Preise");
    if (kind === "m") {
      const events = Object.keys(EVENTS).filter((event) => EVENTS[event].test(text));
      if ((events.length && !events.includes(name)) || TURNED_EVENTS[name]?.test(text)) return null;
    }
    if (run in SCENARIOS) {
      if (scenarios.length && !scenarios.includes(run)) return null;
      if (!scenarios.length) notes.push(run === "low" ? "BFS tief" : "BFS hoch");
    } else if (run === "base") {
      // «Im Szenario tief ist es 2045» stimmt nicht. «Im Szenario tief ist es 2039 statt 2045» schon.
      if (!scenarios.every((one) => runs.has(one) || runs.has("changed"))) return null;
      // «Mit weniger Bevölkerung ist es 2045 statt 2039» ist vertauscht: Hinter «statt» steht der Wert ohne Änderung.
      if (runs.size > 1 && /(?<!\p{L})(?:statt|anstatt)\s/iu.test(text.slice(at))) return null;
    } else if (kind === "q" || kind === "m") {
      if (!CONDITION.test(text) && !IF_FIRST.test(text)) return null; // Eine Rechnung mit einer Änderung braucht im Satz ein «wenn»
    }
    return notes.join(", ");
  }

  // Aus welchen Rechnungen die Zahlen eines Satzes stammen können: «base», «low», «high» oder «changed» für eine Rechnung mit einer Änderung.
  function runsIn(marks, numbers, set) {
    const found = new Set(marks.map(({ run }) => run || "base"));
    for (const place of set)
      for (const [origin, label] of place.labels) {
        const [kind, , run] = origin.split("|");
        if (kind !== "q" && kind !== "m") continue;
        const own = place.values.get(label);
        if (numbers.some((number) => sameNumber(number, own, "") || (number.kind === "year" && kind === "m" && number.value === own.value)))
          found.add(run);
      }
    return new Set([...found].map((run) => (run in SCENARIOS || run === "base" ? run : "changed")));
  }

  // Zahlen, die nicht vom Modell sind oder keine Kennzeichnung tragen: Der Satz der Stelle muss zum Jahr und zum Szenario passen.
  function passageFits(passage, { years, scenarios }) {
    if (years.length && passage.years.size && !years.some((year) => passage.years.has(year))) return false;
    if (!scenarios.every((one) => passage.scenarios.includes(one))) return false;
    return scenarios.length > 0 || !passage.scenarios.length || /referenz/i.test(passage.text);
  }

  // Eine Zahl des Modells, als Marke oder abgetippt: Welche Kennzeichnungen der Stellen kann sie meinen? card: Der Wert stammt aus einer Karte mit Zahlen.
  // Dort steht jedes Jahr, der Text der Karte nennt nur einige.
  function meanings(number, sentence, set, topical) {
    const found = [];
    const isWanted = (origin) =>
      number.wanted ? number.wanted.includes(origin) : number.kind === "year" ? origin.startsWith("m|") : /^[qb]\|/.test(origin);
    const isEqual = (one) => number.wanted || (number.kind === "year" ? one.value === number.value : sameNumber(number, one, ""));
    for (const { passages } of set)
      for (const passage of passages)
        for (const one of passage.numbers)
          if (isWanted(one.origin) && isEqual(one))
            found.push({
              passage,
              one,
              label: one.label,
              origin: one.origin,
              // «mindestens 1’305 Fr.» ohne «mindestens» wäre eine andere Aussage.
              fits: (Boolean(number.wanted) || topical(passage)) && boundOf(sentence.text, number.at) === one.bound,
            });
    for (const place of set.filter(({ isCard }) => isCard))
      for (const [origin, label] of place.labels) {
        if (!isWanted(origin) || !(number.wanted || sentence.years.includes(Number(origin.split("|")[3])))) continue;
        const one = place.values.get(label);
        if (isEqual(one)) found.push({ passage: null, one, label, origin, fits: true });
      }
    return found;
  }

  // ---- Zahlen, die an der Stelle stehen ----

  // Stehen gleiche Arten von Zahlen in derselben Reihenfolge wie an der Stelle? «Bei Männern und Frauen 90,9 und 88,2» wäre vertauscht. Jahre mit
  // verschiedenen Rollen («ab 2030», «Ende 2040») lassen sich umstellen, Zahlen mit verschiedenen Einheiten auch.
  const mustFollow = (a, b) => isYear(a) === isYear(b) && (a.unit === b.unit || !a.unit || !b.unit) && (!isYear(a) || a.role === b.role);
  const inOrder = (taken) => taken.every((one, i) => taken.slice(i + 1).every((other) => !mustFollow(one, other) || one.at < other.at));

  // Die Zahlen eines Satzteils müssen zusammen in einem Satz der Stelle stehen, und zwar so verbunden wie hier. Sonst hiesse es «nach 3 Jahren 10,8
  // Prozent», obwohl diese Zahl zu 2 Jahren gehört. used: was der Satz schon gebraucht hat. Jede Zahl der Stelle zählt nur einmal.
  function together(list, passage, place, used, text) {
    const free = passage.numbers.filter((one) => !used.has(one));
    const taken = [];
    for (const number of list) {
      const here = clauseAt(text, number.at);
      const fits = (one) => {
        if (number.origins)
          return number.origins.has(one.origin) && (number.wanted || (isYear(number) ? one.value === number.value : sameNumber(number, one, "")));
        if (isInstead(text, number.at) !== one.isInstead && one.isInstead) return false;
        if (isYear(number) !== isYear(one) || (!isYear(number) && (!sameNumber(number, one, place.unit) || one.negative !== number.negative)))
          return false;
        if (isYear(number) && one.value !== number.value) return false;
        const clause = clauseAt(passage.text, one.at);
        // «Bis 2130.» sagt nicht, wer so weit rechnet, und «Wert: 85,6» nicht, für wen. Das steht im Satz oder im Titel.
        const nearest = (find) => find(clause) || find(passage.whole) || find(place.heading);
        const isOther = (find) => find(here) && nearest(find) && find(here) !== nearest(find);
        if (isOther(sexIn)) return false;
        // Ein Jahr gilt oft für beide: «Für Ende 2040 rechnet OpenAHV mit 29,8 %, das BSV mit 23 %.»
        if (isYear(number))
          return roleOf(text, number.at) === one.role && !(actorIn(here) && actorIn(passage.whole) && actorIn(here) !== actorIn(passage.whole));
        if (isOther(actorIn)) return false;
        const bound = boundOf(text, number.at);
        const direction = directionOf(text, number.end);
        if (bound !== one.bound) return false;
        if (direction && one.direction ? direction !== one.direction : direction === "down" && !isDownward(passage.whole)) return false;
        return sameTopic(here, clause);
      };
      const options = free.filter(fits);
      if (!options.length) return null;
      const last = taken.at(-1);
      const pick = options.find((one) => last && one.clause === last.clause) ?? options.find((one) => last && one.at > last.at) ?? options[0];
      free.splice(free.indexOf(pick), 1);
      taken.push(pick);
    }
    const alike = (a, b) => isYear(a) === isYear(b) && (a.unit === b.unit || !a.unit || !b.unit);
    // Zwischen zwei Zahlen des Satzes darf an der Stelle keine gleicher Art stehen. Sonst gehört die zweite vielleicht zu jener.
    const isBetween = (at, [a, b]) => at > Math.min(a.at, b.at) && at < Math.max(a.at, b.at);
    const follows = (picks) =>
      picks.every((one, i) => {
        const pair = [picks[i - 1], one];
        // Steht an der Stelle zuerst, was hier danach kommt, muss es im selben Teil stehen: «17,1, nach 4 Jahren 24,0».
        if (i && one.at < pair[0].at && one.clause !== pair[0].clause) return false;
        return (
          !i || !passage.numbers.some((other) => isBetween(other.at, pair) && pair.some((picked) => alike(other, picked)) && !picks.includes(other))
        );
      });
    if (!inOrder(taken)) return null;
    const years = taken.filter(isYear).map(({ value }) => value);
    if (years.length && !taken.every(({ ofYear }) => !ofYear || years.includes(ofYear))) return null;
    if (follows(taken) || taken.every(({ clause }) => clause === taken[0].clause)) return taken;
    // Steht jedes Jahr in derselben Rolle da und ist es an der Stelle das einzige in dieser Rolle, darf dazwischen etwas fehlen.
    const isOnly = (one) => !passage.numbers.some((other) => isYear(other) && other !== one && other.role === one.role);
    if (!taken.every((one) => !isYear(one) || isOnly(one))) return null;
    const values = taken.filter((one, i) => !isYear(one) && !list[i].origins);
    return values.length < 2 || follows(values) ? taken : null;
  }

  // Passt an der Stelle eine andere Zahl viel besser in diesen Satzteil, ist es die falsche: «heute 45 Jahre», wo «heute 44» steht und 45 bei etwas anderem.
  function hasRival(number, one, passage, sentence, set) {
    const here = [...wordsAround(sentence.text, number.at, rules)];
    const { rated } = sentence;
    // Steht im Satzteil fast nur die Zahl, zählt, wie gut der ganze Satz passt.
    const fit = here.length
      ? (other, itsPassage) => share(here, other.around()) + rated.get(itsPassage) / 2
      : (_, itsPassage) => (itsPassage === passage ? 1 : 0) + rated.get(itsPassage);
    const own = here.length ? fit(one, passage) : rated.get(passage);
    const isRival = (other) =>
      isYear(other) === isYear(one) &&
      (other.kind === "day") === (one.kind === "day") &&
      other.kind !== "share" &&
      (other.unit === one.unit || other.unit === number.unit) &&
      (!isYear(one) || other.role === one.role) &&
      other.value !== one.value;
    // «Heute sind es 45 Jahre, wenn das Referenzalter 65 ist»: Steht 65 bei 44 und nicht bei 45, reicht schon, dass die 44 gleich gut passt.
    const rest = sentence.every.filter((other) => other !== number && other.value !== undefined && !other.wanted);
    const shared = ({ numbers }) => rest.filter((other) => numbers.some((there) => other.value === there.value)).length;
    const ownShared = shared(passage);
    const isTold = (other) => rest.some(({ value }) => value === other.value);
    const beats = (itsPassage) => {
      const margin = (other) => (shared(itsPassage) > ownShared && !isTold(other) ? -0.01 : BETTER);
      return (
        (here.length || itsPassage !== passage) && itsPassage.numbers.some((other) => isRival(other) && fit(other, itsPassage) > own + margin(other))
      );
    };
    return set.some(({ passages }) => passages.some(beats));
  }

  // Steht der Satz mit allen Zahlen genau so an der Stelle?
  const isLiteral = (passage, sentence, { every, rated } = sentence) =>
    rated.get(passage) >= LITERAL &&
    every.length === passage.numbers.length &&
    OPPOSITES.every((pair) => orderOf(pair, sentence.text) === orderOf(pair, passage.text)) &&
    every.every((number, i) => {
      const one = passage.numbers[i];
      if (number.wanted) return number.wanted.includes(one.origin);
      if (boundOf(sentence.text, number.at) !== one.bound) return false;
      if (number.kind === "year" || one.kind === "year") return number.kind === one.kind && number.value === one.value;
      return sameNumber(number, one, "") && number.negative === one.negative;
    });

  // Beträge der Zukunft brauchen den Zusatz, zu welchen Preisen sie gelten.
  const isAmount = (label, origin) => /(?:Mrd|Mio)\. Fr/.test(label) && Number(origin.split("|")[3]) >= facts.years.first;

  // «rund 5,3 Milliarden Franken» aus einer fertigen Antwort: Lässt die KI «zu Preisen von 2025» weg, schreibt es die Seite dazu.
  function priced(number, { text }, source) {
    const [, year = ""] = PRICES.exec(source) ?? [];
    const note = year ? `Preise von ${year}` : RUNNING.test(source) ? "laufende Preise" : "";
    const rest = MONEY.exec(text.slice(number.end));
    if (!note || !rest || NAMES_PRICES.test(text)) return [];
    const end = number.end + rest[0].length;
    return [{ at: number.at, end, unit: "", part: { label: text.slice(number.at, end), origin: "", note }, told: number.value }];
  }

  // Ein abgeschriebener Satz braucht nur noch die Zahlen der Seite an ihrem Platz.
  function copied(passage, sentence) {
    const pieces = sentence.every.flatMap((number, i) => {
      const { label, origin, unit } = passage.numbers[i];
      if (!origin) return priced(number, sentence, passage.text);
      const note = noteFor(origin, sentence, number.at, isAmount(label, origin), true);
      return [{ at: number.at, end: number.end, unit, part: { label, origin, note }, told: number.value }];
    });
    return pieces.every(({ part }) => part.note !== null) ? pieces : null;
  }

  // Belegt die Stelle die Zahlen eines Satzteils? Gibt die Stücke zurück, die an ihren Platz kommen, sonst den Grund.
  function settle(list, sentence, set, topical, used) {
    const pieces = [];
    const open = []; // was noch einen Satz der Stelle braucht
    let seen = false;
    const put = (number, { label, origin, unit = "" }, note = "") =>
      pieces.push({ at: number.at, end: number.end, unit, part: { label, origin, note }, told: number.value });
    const isAt = (number, fits) =>
      set.some(({ passages }) => passages.some(({ numbers }) => numbers.some((one) => fits(one) && sameNumber(number, one, ""))));
    const known = (number) => isAt(number, () => true);
    const isPlainAt = (number) => isAt(number, ({ origin }) => !/^[qmb]\|/.test(origin));
    // «Keines der drei Szenarien»: Eine Anzahl steht oft in einem anderen Satz. Nennt die Stelle nur diese eine, ist klar, was gemeint ist.
    const counts = new Set(
      set.flatMap(({ passages }) =>
        passages.flatMap(({ numbers }) => numbers.flatMap((one) => (one.kind === "word" && !one.unit ? [one.value] : []))),
      ),
    );
    const isCount = ({ kind, unit, value }) => kind === "word" && !unit && counts.size === 1 && counts.has(value);
    const bound = [];
    for (const number of list) {
      if (isCount(number)) continue;
      const all = meanings(number, sentence, set, topical);
      seen ||= all.length > 0;
      const good = all.flatMap((one) => {
        // «6,8 Prozent unter null» heisst dasselbe wie «−6,8 Prozent». Dann bleibt die Zahl, wie sie dasteht.
        const turned = !number.wanted && one.one.negative !== number.negative;
        if (!one.fits || (turned && !(one.one.negative && sentence.below))) return [];
        const note = noteFor(one.origin, sentence, number.at, isAmount(one.label, one.origin), false);
        return note === null ? [] : [{ ...one, note, turned }];
      });
      if (good.length) bound.push({ number, good });
      else if (number.wanted) return { reason: all.length ? "context" : "mark" };
      // Eine Zahl des Modells, die hier nicht passt, wird nicht zur gewöhnlichen Zahl.
      else if (!isYear(number) && all.some(({ fits }) => fits) && !isPlainAt(number)) return { reason: "context" };
      // Das Jahr einer Zahl, die schon als Marke dasteht, braucht keinen zweiten Beleg.
      else if (!(isYear(number) && sentence.markYears.has(number.value))) open.push(number);
    }
    // Zahlen des Modells und die übrigen eines Satzteils gehören zusammen: «Mit 67 steht er bei 137,0 %.»
    const rest = open.filter((number) => !isYear(number));
    // Für sich belegt sind Zahlen aus Karten, denn dort steht jedes Jahr, und Marken ohne andere Zahl daneben.
    const alone = bound.filter(({ number, good }) => good.some((one) => !one.passage) || (number.wanted && !rest.length));
    const others = bound.filter((one) => !alone.includes(one));
    const putAlone = () => {
      for (const { number, good } of alone) {
        const { one, label, origin, note } = good.find((other) => !other.passage) ?? good[0];
        put(number, { label, origin, unit: one.unit }, note);
      }
    };
    if (!open.length && !others.length) {
      putAlone();
      return { pieces };
    }
    // Ein Jahr aus der Frage darf dastehen, ein Jahrgang nicht: Für manche Jahrgänge gilt ein anderes Recht, und die Stelle weiss davon nichts.
    const isBorn = ({ at }) => /jahrg[aä]ng\p{L}*(?: \d{4}(?:,| und| oder| bis))* $/iu.test(sentence.text.slice(0, at));
    const mayAsk = (number) => askedYears.has(number.value) && !isBorn(number);
    let rival = false;
    for (const place of set)
      for (const passage of place.passages) {
        if (!topical(passage)) continue;
        const own = others.filter(({ good }) => good.some((one) => one.passage === passage));
        if (own.length < others.length && rest.length) continue;
        if (open.length && !passageFits(passage, sentence)) continue;
        const withYears = passage.years.size > 0;
        const needed = [
          ...open.filter((number) => !isYear(number) || withYears),
          ...own.map(({ number, good }) => ({ ...number, origins: new Set(good.map(({ origin }) => origin)) })),
        ].sort((a, b) => a.at - b.at);
        // Nennt der Satz der Stelle kein Jahr, steht es davor, danach, im Titel oder in der Frage.
        const isNear = ({ at, value }) =>
          passage.nearYears.has(`${roleOf(sentence.text, at)}|${value}`) || place.titleYears.has(value) || mayAsk({ at, value });
        if (!withYears && !open.every((number) => !isYear(number) || isNear(number))) continue;
        if (!needed.length || (others.length && !own.length)) continue;
        const taken = together(needed, passage, place, used, sentence.text);
        if (!taken) continue;
        // «Die Einnahmen decken 95 % der Renten nicht»: Steht bei der Zahl ein «nicht», muss es auch an der Stelle bei ihr stehen, und umgekehrt.
        const isDenied = (said, spots) =>
          spots.some(({ at }) =>
            NEGATION.test(
              clauseAt(
                said.replace(PLAIN_NO, (all) => " ".repeat(all.length)),
                at,
              ),
            ),
          );
        if (rest.length && isDenied(sentence.text, rest) !== isDenied(passage.text, taken)) {
          rival = true;
          continue;
        }
        // Stehen zwei Zahlen zusammen im selben Satz der Stelle, ist das Beleg genug.
        if (needed.length === 1 && !needed[0].origins && hasRival(needed[0], taken[0], passage, sentence, set)) {
          rival = true;
          continue;
        }
        for (const one of taken) used.add(one);
        needed.forEach((number, i) => {
          if (number.origins) return;
          if (taken[i].origin.startsWith("p|")) put(number, taken[i]);
          else pieces.push(...priced(number, sentence, passage.text));
        });
        for (const { number, good } of others) {
          const { one, label, origin, note, turned } = good.find((other) => other.passage === passage) ?? good[0];
          if (!turned) put(number, { label, origin, unit: one.unit }, note);
        }
        putAlone();
        return { pieces };
      }
    if (bound.length || rival) return { reason: "context" };
    // Die Person nennt eine falsche Zahl, und der Satz stellt sie richtig: «Nein, 500 Milliarden sind es nicht.»
    if (sentence.negated && open.every((number) => askedNumbers.some((one) => sameNumber(number, one, "")))) return { pieces };
    // Ein Jahr, nach dem die Person fragt, darf dastehen, solange die Stelle an diesem Platz kein anderes nennt.
    const isAsked = open.every((number) => isYear(number) && mayAsk(number));
    if (isAsked && !set.some(({ passages }) => passages.some((passage) => passage.years.size && topical(passage)))) return { pieces };
    return { reason: seen || open.every(known) ? "context" : open.every(isYear) ? "year" : "number" };
  }

  // «2035 ist der Fonds leer» lässt sich nachrechnen: Das Modell kennt das erste Jahr.
  function wrongEvent(sentence, set, parts) {
    for (const [name, pattern] of Object.entries(EVENTS)) {
      if (!pattern.test(sentence.text)) continue;
      const told = new Set(parts.filter((part) => part.origin?.startsWith(`m|${name}|`)).map(({ label }) => Number(label)));
      for (const { value: year, at } of sentence.numbers.filter(({ kind, value }) => kind === "year" && !told.has(value))) {
        const same = ({ years, text, negated }) => years.has(year) && pattern.test(text) && negated === sentence.negated;
        if (set.some((place) => place.passages.some(same))) continue;
        const first = facts.landmarks[name]?.[sentence.scenarios[0] ?? "base"];
        if (first === undefined || CONDITION.test(sentence.text)) return true;
        if (/(?:ab|seit|erst|bis|dès|depuis|dal|from|since|until)\s$/i.test(sentence.text.slice(0, at)) && first !== year) return true;
        if (sentence.negated ? first !== null && year >= first : first === null || year < first) return true;
      }
    }
    return false;
  }

  // «Von 70 bis 60» und «zwischen 64,75 und 64,25» sind verdreht. «2029 und 2027» ist es, wenn an der Stelle zuerst 2027 steht.
  function isTwisted({ text, every }, set) {
    return every.some((one, i) => {
      const next = every[i + 1];
      if (!next || one.value === undefined || next.value === undefined || isYear(one) !== isYear(next) || !(one.value > next.value)) return false;
      const between = text.slice(one.end, next.at);
      if (/^ bis $/u.test(between)) return /(?<!\p{L})(?:von|vom|jahrg[aä]ng?e?n?) $/iu.test(text.slice(0, one.at));
      if (/(?<!\p{L})zwischen $/iu.test(text.slice(0, one.at))) return / und $/.test(between);
      if (!/^(?: \p{L}+)? und $/u.test(between)) return false;
      const places = set
        .flatMap(({ passages }) => passages)
        .filter(({ numbers }) => [one, next].every((number) => numbers.some(({ value }) => value === number.value)));
      const placeOf = ({ numbers }, number) => numbers.findIndex(({ value }) => value === number.value);
      return places.length > 0 && places.every((passage) => placeOf(passage, one) > placeOf(passage, next));
    });
  }

  // Schreibt die KI den Wert in die Marke, muss es der des Exports sein. Sonst hat sie zwei Marken verwechselt.
  function isSameValue(value, label) {
    if (!value.trim()) return true;
    const [[told], [real]] = [numbersIn(value), numbersIn(label)];
    return Boolean(told && real) && near(told.value, real.value) && told.negative === real.negative;
  }

  // Marken zuerst: An ihrem Platz steht danach die Zahl des Exports.
  function withoutMarks(text) {
    const marks = [];
    let cut = 0;
    const held = text.replace(MARK, (whole, name, when = "", run = "", value = "", at = 0) => {
      const wanted = when
        ? [`q|${name}|${run || "base"}|${when}`, `b|${name}|${run || "beobachtet"}|${when}`]
        : [`m|${name}|${run || "base"}`, `p|${name}`];
      marks.push({ at: at - cut, end: at - cut + 1, kind: "mark", negative: false, value, when, run, wanted });
      cut += whole.length - 1;
      return HOLE;
    });
    return { held, marks };
  }

  const isSame = (passage, text) => plainly(passage.text.replace(NUMBERED, "")) === plainly(text);
  const isWrittenIn = (text, set) => set.some(({ passages }) => passages.some((passage) => isSame(passage, text)));

  // Ein Satz gegen eine oder mehrere Stellen. isStrict: Die KI hat eine andere genannt, darum muss er hier fast genau so stehen.
  function against(text, set, isStrict) {
    const wrong = wrongName(text.replace(MARK, HOLE), set);
    if (wrong && !(wrong === "article" && isWrittenIn(text, set))) return { ok: false, reason: wrong };
    const { held, marks } = withoutMarks(text);
    const { rest } = referencesIn(held);
    const measures = measuresIn(rest, set.map(({ all }) => all).join("\n"));
    if (!measures) return { ok: false, reason: "number" };
    const every = realNumbers(numbersIn(rest), rest);
    const numbers = every.filter(({ at }) => !measures.some(([from, to]) => at >= from && at < to));
    // Wie ähnlich jeder Satz der Stellen diesem Satz ist.
    const stems = stemsOf(held);
    const rated = new Map(set.flatMap(({ passages }) => passages.map((passage) => [passage, rate(stems, passage)])));
    const best = Math.max(0, ...rated.values());
    const topical = (passage, least = ON_TOPIC) => rated.get(passage) >= least * best;
    // Ein Satz aus zwei Teilen hat oft auch zwei Sätze als Beleg. Dann passt jeder Teil für sich.
    const topicalFor = (part) => {
      const own = stemsOf(part);
      const mine = new Map([...rated.keys()].map((passage) => [passage, own.length ? rate(own, passage) : 0]));
      const most = Math.max(MENTIONED, ...mine.values());
      return (passage) => topical(passage) || mine.get(passage) >= LITERAL * most;
    };
    const sorted = (list) => list.sort((a, b) => a.at - b.at);
    const tokens = sorted([...marks, ...numbers]);
    const sentence = {
      text: held,
      numbers,
      rated,
      every: sorted([...marks, ...every]),
      years: [...new Set(numbers.filter(isYear).map(({ value }) => value))],
      markYears: new Set(marks.map(({ when }) => Number(when))),
      scenarios: scenariosIn(held),
      negated: NEGATION.test(held),
      below: BELOW.test(held),
      runs: runsIn(marks, numbers, set),
    };
    if (isTwisted(sentence, set)) return { ok: false, reason: "context" };
    const cuts = cutsOf(held);
    const pieces = [];
    const used = new Set();
    const literal = tokens.length ? [...rated.keys()].find((passage) => isLiteral(passage, sentence)) : null;
    if (literal) {
      const own = copied(literal, sentence);
      if (!own) return { ok: false, reason: "context" };
      pieces.push(...own);
    } else
      for (const list of grouped(tokens, ({ at }) => (isStrict ? 0 : partAt(cuts, at))).values()) {
        const { pieces: own = [], reason = "" } = settle(list, sentence, set, topicalFor(clauseAt(held, list[0].at)), used);
        if (reason) return { ok: false, reason };
        pieces.push(...own);
      }
    if (!pieces.every(({ told = "", part }) => typeof told !== "string" || isSameValue(told, part.label))) return { ok: false, reason: "mark" };
    const [, prices] = PRICES.exec(held) ?? [];
    if (prices && !set.some(({ all }) => all.includes(`preisen von ${prices}`) || all.includes(`preise von ${prices}`)))
      return { ok: false, reason: "context" };
    if (!sameOrder(pieces, sentence.years)) return { ok: false, reason: "context" };
    const parts = putIn(held, sorted(pieces));
    if (parts === null) return { ok: false, reason: "unit" };
    const problem = wordingProblem(sentence, stems, pieces, parts, set, { rated, best, topical, topicalFor, isStrict });
    return problem ? { ok: false, reason: problem } : { ok: true, parts };
  }

  // Sagt der Satz mit Worten dasselbe wie die Stelle?
  function wordingProblem(sentence, stems, pieces, parts, set, { rated, best, topical, topicalFor, isStrict }) {
    const { text } = sentence;
    const limit = LIMITS.find(([said]) => said.test(plainly(text)));
    if (limit) return set.some(({ all }) => limit[1].test(all)) ? "" : "support";
    if (wrongEvent(sentence, set, parts)) return "event";
    const said = parts.map((part) => part.label ?? part).join("");
    const lines = set.flatMap(({ passages }) => passages.map((passage) => passage.text));
    if (wrongBirth(said, lines) || missesBirth(said, lines, askedBirths)) return "year";
    if (turnsCondition(sentence, rated)) return "contradiction";
    // «Ja.» allein sagt nichts, was sich prüfen lässt. «Das ist keine Vorhersage.» darf dastehen, wenn es an der Stelle genau so steht.
    const literal = evenly(text).toLowerCase();
    // Dasselbe gilt für «Das Modell rechnet das nicht.»: Solche Wörter enthält jeder Titel.
    const telling = stems.filter((word) => !NOTHING.test(word) && word !== "rechn");
    if ((stems.length < 2 || !telling.length) && !sentence.every.length && (!/\s.*\s/.test(literal) || !set.some(({ all }) => all.includes(literal))))
      return "support";
    const own = stems.filter((word) => !askedStems.has(word));
    const every = new Set(set.flatMap((place) => [...place.stems]));
    // «2025 liegt er bei 32,8.» sagt fast nur die Zahl, und die ist belegt.
    const isBare = !isStrict && stems.length <= 2 && pieces.some(({ part }) => /^[qmb]\|/.test(part.origin));
    if (!isBare && (share(stems, every) < LEAST_SUPPORT || (own.length > 2 && share(own, every) < LEAST_SUPPORT))) return "support";
    if (isStrict && best < OTHER_SUPPORT) return "support";
    // Jeder Teil des Satzes darf seine Wörter aus jenem Satz der Stelle haben, der zu ihm passt.
    const fitting = partsOf(text, rules).map((part) => topicalFor(part.text));
    const here = [...rated.keys()].filter((passage) => topical(passage) || (!isStrict && fitting.some((fits) => fits(passage))));
    const around = new Set(here.flatMap(({ near: close, stems: just, title }) => [...(isStrict ? just : close), ...title]));
    // Ein Satz der Stelle mit drei Wörtern dieses Satzes zählt auch dann, wenn ein anderer noch besser passt.
    const shares = (passage) => stems.filter((word) => passage.stems.has(word)).length >= 3;
    const close = [...new Set([...here, ...(isStrict ? [] : [...rated.keys()].filter(shares))])];
    const just = new Set(close.flatMap(({ stems: own, title }) => [...own, ...title]));
    // Eine Karte mit Zahlen hat nur wenige kurze Sätze. Dort zählt jedes Wort.
    for (const { isCard, stems: all } of set) if (isCard) for (const word of all) for (const known of [around, just]) known.add(word);
    if (hasStrangeNoun(text, around, set)) return "noun";
    // Ob das Geld weg ist, hat wrongEvent() schon nachgerechnet. Ob dafür «leer» oder «aufgebraucht» steht, ist egal.
    const isEvent = (name) => pieces.some(({ part }) => part.origin.startsWith(`m|${name}|`)) || set.some(({ all }) => EVENTS[name].test(all));
    const plain = Object.keys(EVENTS)
      .reduce((rest, name) => (isEvent(name) ? rest.replace(EVENTS[name], " ") : rest), text)
      .replace(UNCHANGED, " ");
    if (hasFreshWord(OFFICIAL.test(plain) ? plain.replace(OFFICIAL, " ") : plain, around, just, fullNames(set))) return "word";
    if (saysTooMuch(text, here, rated, best)) return "scope";
    // Steht der Satz wörtlich da, kann er der Stelle nicht widersprechen.
    const isWritten = isWrittenIn(said, set);
    if (!isWritten && wrongParagraph(text, rated, best)) return "article";
    // «Das BSV rechnet bis 2130» stimmt nur, wenn die Stelle das vom BSV sagt.
    const nearest = [...rated.keys()].filter((passage) => topical(passage, LITERAL));
    if (OFFICIAL.test(text) && SAYS.test(text) && !OWN.test(text) && !nearest.some((passage) => OFFICIAL.test(passage.text))) return "source";
    // Nennt der Satz einen Absatz, zählt nur dieser.
    const { paragraphs } = referencesIn(text);
    const named = [...rated.keys()].filter(({ paragraph }) => paragraphs.some((name) => name.replace(/^\D+/, "") === paragraph));
    const passages = named.length ? named : [...rated.keys()];
    if (hasStrangeCode(text, set.map(({ all }) => all).join("\n"))) return "number";
    if (!isWritten) {
      if (demands(text)) return "advice";
      if (
        misquotes(
          said,
          passages.map((passage) => (passage.isShort ? passage.text : passage.whole)),
          rules,
        )
      )
        return "contradiction";
      const { main, isSwapped } = withoutContrast(text, passages);
      const agree = partsAgree(main, passages);
      if (isSwapped || agree === "no" || (!agree && contradicts(main, passages))) return "contradiction";
    }
    if (set.every((place) => place.earlier) && sentence.every.length && !PAST.test(text)) return "earlier";
    return "";
  }

  // Belegt eine Stelle den Satz? Nennt die KI die falsche, zählt auch eine andere, die ihn fast wörtlich trägt.
  function checked(tidy, read, cited) {
    const own = cited.length
      ? against(
          tidy,
          cited.map((number) => read[number]),
          false,
        )
      : { ok: false, reason: "place" };
    if (own.ok) return { ...own, places: cited };
    // Nennt die KI zu einer Marke die falsche Nummer, gehört die Stelle mit dieser Zahl dazu. Prüfen muss sich trotzdem jeder Teil.
    if (own.reason === "mark" && cited.length) {
      const { marks } = withoutMarks(tidy);
      const holds = ({ labels }) => marks.every(({ wanted }) => wanted.some((origin) => labels.has(origin)));
      const more = read.findIndex((place, number) => !cited.includes(number) && holds(place));
      const all = [...cited, more];
      const result =
        more < 0
          ? own
          : against(
              tidy,
              all.map((number) => read[number]),
              false,
            );
      if (result.ok) return { ...result, places: all };
    }
    // Sagt die genannte Stelle das Gegenteil, hilft keine andere.
    if (own.reason === "contradiction") return own;
    for (const number of read.keys()) {
      if (cited.includes(number)) continue;
      const result = against(tidy, [read[number]], true);
      if (result.ok) return { ...result, places: [number] };
    }
    return own;
  }

  // Darf dieser Text heute dastehen? Er nennt keinen Betrag eines anderen Jahres und verschweigt niemandem die Regel für den eigenen Jahrgang.
  const holdsToday = (unit, read) => {
    const text = unit.map((one) => one.text).join(" ");
    const lines = read.flatMap(({ passages }) => passages.map((passage) => passage.text));
    return !wrongAmount(text, facts.changes ?? [], today) && !missesBirth(text, lines, askedBirths);
  };

  // Der Text der Seite, den die KI meint, oder der Artikel eines Gesetzes. isSure: Ihr Satz hat die Prüfung bestanden, die Stelle ist also sicher die richtige
  function ownText(text, read, cited, isSure) {
    const stems = stemsOf(text);
    const { rest } = referencesIn(text);
    const numbers = realNumbers(numbersIn(rest), rest);
    const [values, figures] = [numbers, numbers.filter((number) => !isYear(number))].map((list) => list.map(({ value }) => value));
    const own = new Set(stems);
    const has = (passages, value) => passages.some(({ numbers: there }) => there.some((one) => one.value === value));
    let [best, most] = [null, 0];
    let [article, like] = [null, 0];
    for (const [at, place] of read.entries()) {
      if (place.earlier) continue;
      const least = cited.includes(at) ? (isSure ? LEAST_SURE : LEAST_LIKE) : LEAST_OTHER;
      for (const passage of place.passages) {
        const similar = LIKE_OWN * rate(stems, passage) + (1 - LIKE_OWN) * share([...passage.stems], own);
        const same = values.filter((value) => has([passage], value)).length;
        const mixed = values.length ? (1 - LIKE_NUMBERS) * similar + (LIKE_NUMBERS * same) / values.length : similar;
        const score = isSame(passage, text) ? 2 : stems.length ? mixed : 0;
        if (score < least) continue;
        if (place.isLaw && score > like) [article, like] = [at, score];
        if (score <= most) continue;
        const unit = unitOf(passage, place);
        // Nennt die KI Zahlen, steht wenigstens eine davon in diesem Text. Sonst geht es um etwas anderes.
        if (!unit.length || (figures.length && !figures.some((value) => has(unit, value)))) continue;
        if (holdsToday(unit, read)) [best, most] = [{ unit, at }, score];
      }
    }
    if (best) return { parts: ownWords(best.unit), places: [best.at] };
    return article === null ? null : { article };
  }

  // Die erste fertige Antwort unter den Stellen, die sich auf einen dieser Artikel stützt. Zuoberst steht, was am besten zur Frage passt.
  function answerOn(articles) {
    const read = readingFor("");
    const wanted = new Set(articles.map((at) => places[at].id));
    for (const [at, place] of read.entries()) {
      if (place.earlier || !place.restsOn.some((id) => wanted.has(id))) continue;
      const unit = unitOf(place.passages[0], place);
      if (unit.length && holdsToday(unit, read)) return { parts: ownWords(unit), places: [at] };
    }
    return null;
  }

  // Darf der Satz der KI so erscheinen, wie er dasteht?
  function wording({ text, places: named = [] }) {
    const tidy = tidied(text);
    const never = (hasCode(text) && "code") || (ODD_DIGIT.test(text) && "number") || forbiddenIn(tidy.replace(MARK, HOLE));
    if (never) return { ok: false, reason: never, isHopeless: HOPELESS.has(never) };
    const plain = tidy.replace(MARK, (...[, , , , value = ""]) => value);
    if (isAboutSelf && ADDRESS.test(plain) && /\d/.test(plain)) return { ok: false, reason: "personal", isHopeless: true };
    const read = readingFor(plain);
    const cited = [...new Set(named)].filter((number) => Number.isInteger(number) && number >= 0 && number < read.length);
    if (wrongAmount(plain, facts.changes ?? [], today)) return { ok: false, reason: "context", plain, read, cited };
    const result = checked(tidy, read, cited);
    return { ...result, plain, read, cited, isHopeless: HOPELESS.has(result.reason) };
  }

  return {
    /**
     * Belegt eine Stelle diesen Satz Wort für Wort und Zahl für Zahl? Belegt ihn die genannte nicht, wohl aber eine andere fast wörtlich, führt der Link dorthin.
     * @param {{ text: string, places?: number[] }} given places: Nummern der Stellen, die erste ist 0
     * @returns {{ ok: boolean, reason?: string, parts?: object[], places?: number[] }}
     */
    wording(given) {
      const { ok, reason, parts, places: at } = wording(given);
      return ok ? { ok, parts, places: at } : { ok, reason };
    },
    /**
     * Was statt eines Satzes der KI erscheint: der Text der Seite, den sie meint, oder eine Zeile mit den Zahlen, die sie nennt. Nie ihre eigenen Worte.
     * ok: ob ihr Satz die Prüfung bestand. Der Text der Seite steht auch da, wenn er falsch war.
     * @param {{ text: string, places?: number[] }} given wie bei wording()
     * @returns {{ ok: boolean, reason?: string, parts?: object[], places?: number[], article?: number }} ohne parts erscheint nichts. article: die Nummer
     *   der Stelle, wenn die KI einen Artikel eines Gesetzes meint
     */
    sentence(given) {
      const { ok, reason = "wording", places: at, parts = [], plain, read, cited, isHopeless = false } = wording(given);
      if (isHopeless) return { ok, reason };
      const own = ownText(plain, read, at ?? cited, ok);
      // Nennt ein Satz, der stimmt, eine Zahl aus einer Reihe, will die Person genau diese sehen. Fehlt sie in dem Text, bildet die Seite die Zeile dazu.
      const figures = ok ? parts.flatMap(({ origin = "" }) => (/^[qb]\|/.test(origin) ? [origin] : [])) : [];
      const isThere = own?.parts?.some(({ origin }) => figures.includes(origin));
      const line = isThere ? null : figureLine(figures, places);
      if (line) return { ok, parts: line.parts, places: [line.at] };
      return own ? { ok, ...(ok ? {} : { reason }), ...own } : { ok: false, reason };
    },
    answerOn,
    run: (event) => checkRun(event, facts, askedNumbers, asked),
  };
}

// Stehen mehrere Jahre und mehrere Zahlen im Satz, gehört die erste Zahl zum ersten Jahr. Vertauscht wäre es falsch.
function sameOrder(pieces, years) {
  const own = [...new Set(pieces.flatMap(({ part }) => (/^[qb]\|/.test(part.origin) ? [Number(part.origin.split("|")[3])] : [])))];
  if (own.length < 2 || years.length < 2) return true;
  return years.filter((year) => own.includes(year)).every((year, place) => year === own[place]);
}

// Setzt die Zahlen der Seite in den Satz. Steht dahinter nochmals eine Einheit, fällt sie weg. Ist es eine andere, stimmt etwas nicht.
function putIn(held, pieces) {
  const parts = [];
  let from = 0;
  for (const { at, end, unit, part } of pieces) {
    parts.push(held.slice(from, at), part);
    from = end;
    const again = /^\s*(%|\p{L}[\p{L}.]*(?:\s+(?:Franken|Fr\.|CHF|francs?|franchi))?)/iu.exec(held.slice(end));
    if (!again || !unit) continue;
    const [{ unit: next }] = numbersIn(`1 ${again[1]}`);
    if (!next) continue;
    if (next !== unit && !(next === "fr" && ["mrd", "mio"].includes(unit))) {
      if (STRICT.has(next)) return null;
      continue;
    }
    if (/\d$/.test(part.label)) continue; // «32,8 Personen»: Das Wort steht nur im Satz, nicht in der Zahl
    from = end + again[0].length;
  }
  parts.push(held.slice(from));
  return parts.filter((part) => part !== "");
}
