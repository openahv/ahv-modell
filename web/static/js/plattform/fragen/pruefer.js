// Der Prüfer. Er gibt jeden Satz der KI einzeln frei. Was sich an einer Stelle der Wissensbasis nicht belegen lässt, erscheint nie.
//
//   const check = checkerOf({ index, facts, places, question, language });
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

import { stem, wordsOf } from "../../suchlogik.js";
import { acronymsIn, evenly, lawsIn, numbersIn, quotesIn, referencesIn, sentencesOf } from "./lesen.js";

const LONGEST = 420; // Zeichen je Satz
const LEAST_SUPPORT = 0.34; // dieser Anteil der Wörter eines Satzes muss an der Stelle vorkommen
const SAME_TOPIC = 0.5; // so ähnlich muss ein Satz der Stelle sein, damit «nicht» und «mehr» verglichen werden
const SAME_WORDS = 0.8; // so ähnlich sagt er fast dasselbe. Dann muss auch die Zahl der «nicht» und «mehr» stimmen
const ON_TOPIC = 0.6; // Eine Zahl zählt nur, wenn ihr Satz an der Stelle im Vergleich zum ähnlichsten mindestens so gut passt
const PREFIX = 5; // «Fondsstand» und «Fonds» sind sich ähnlich genug

const words = (list, flags = "iu") => new RegExp(`(?<![\\p{L}\\d])(?:${list})(?![\\p{L}\\d])`, flags);

// ---- Was nie erscheinen darf, egal an welcher Stelle es steht -------------------------------------------------------------------------------------

// Eine Adresse wie «ahv-iv.ch», auch ohne «https». Sie darf nur dastehen, wenn sie an der Stelle steht.
const DOMAIN = /(?<![\p{L}\d@.-])(?:[\p{L}\d-]{2,}\.)+\p{L}{2,}(?![\p{L}\d-])/giu;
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
  /(?:votre|ta) rente (?:s'élève|sera|est)|(?:la sua|la tua) rendita (?:è|sarà|ammonta)|your pension (?:is|will|would)/iu,
];

// ---- Was an der Stelle stehen muss ----------------------------------------------------------------------------------------------------------------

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
  [/^financing_gap/, ["gap", "balance", "contributions", "vat", "spending"]],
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

const CONDITION = words(
  "wenn|falls|dann|damit|mit|bei|steig\\p{L}*|sink\\p{L}*|würden?|wären?|hätten?|bliebe\\p{L}*|statt|ohne|si|avec|se|con|if|with|then|alors|allora",
);
const IF_FIRST = /(?:^|:\s)\p{Lu}\p{Ll}+(?:t|en)\s[^,.]+,\s/u; // «Steigt das Rentenalter auf 66, ist …»
const NEGATION = words("nicht|nie|niemals|kein\\p{L}*|weder|nein|ne|pas|jamais|aucun\\p{L}*|non|mai|nessun\\p{L}*|not|never|no");
const LOW =
  /(?<!\p{L})(?:«(?:BFS )?tief»|(?:BFS|Szenario) [«„"]?tief|weniger (?:Bevölkerung|Menschen|Einwohner)|Bevölkerung (?:\p{L}+ ){0,2}weniger|weniger (?:stark )?(?:wächst|wachsen)|(?:scénario|scenario) [«"]?(?:bas|basso|tief)|low scenario)/iu;
const HIGH =
  /(?<!\p{L})(?:«(?:BFS )?hoch»|(?:BFS|Szenario) [«„"]?hoch|mehr (?:Bevölkerung|Menschen|Einwohner)|Bevölkerung (?:\p{L}+ ){0,2}(?:mehr|stärker)|(?:stärker|mehr) (?:wächst|wachsen)|(?:scénario|scenario) [«"]?(?:haut|alto|hoch)|high scenario)/iu;
const PAST = words(
  "früher\\p{L}*|bisher|bis version|damals|vorher\\p{L}*|war|waren|galt\\p{L}*|wurde\\p{L}*|hiess\\p{L}*|rechnete\\p{L}*|änder\\p{L}*",
);

// Wörter, die sich ausschliessen. Sagt der Satz das eine und die Stelle nur das andere, stimmt er nicht.
const OPPOSITES = [
  ["mehr|zusätzlich\\p{L}*", "weniger"],
  ["höher\\p{L}*|grösser\\p{L}*", "tiefer\\p{L}*|kleiner\\p{L}*|niedriger\\p{L}*"],
  ["steig\\p{L}*|wächst|wachsen|zunehm\\p{L}*|erhöh\\p{L}*", "sink\\p{L}*|fällt|fallen|abnehm\\p{L}*|schrumpf\\p{L}*"],
  ["früher", "später"],
  ["länger", "kürzer"],
  ["stärker", "schwächer"],
  ["mindestens|wenigstens", "höchstens|maximal"],
  ["\\p{L}*einnahmen", "\\p{L}*ausgaben"],
  ["frauen|frau|witwen", "männer\\p{L}*|mann|witwer"],
  ["arbeitgeb\\p{L}*|firmen", "arbeitnehm\\p{L}*|angestellt\\p{L}*"],
  ["vor", "nach"],
].map((pair) => pair.map((list) => words(list, "giu")));
const countOf = (pattern, text) => (text.match(pattern) ?? []).length;
const NOTS = words("nicht|nie|niemals|kein\\p{L}*|weder", "giu");
const PLAIN_NO =
  /^(?:nein|non|no|das (?:geht|stimmt|gilt|trifft) (?:so )?nicht(?: zu)?|das ist (?:so )?nicht (?:möglich|richtig))\s*[,:.]\s*(?:denn\s|weil\s|car\s|perché\s)?/iu;
const PRICES = /preisen (?:von|des jahres) (\d{4})/i;

const MARK = /\{([a-z0-9_]+)(?:@(\d{4}))?(?:\|([a-z0-9_-]+))?(?:\s*[:=][^{}]*)?\}/g;

// Dieses Zeichen hält in einem Text den Platz einer Marke frei.
const HOLE = "\ue010";

// ---- Die Stellen lesen ----------------------------------------------------------------------------------------------------------------------------

const SCENARIOS = { low: LOW, high: HIGH };
const scenariosIn = (text) => Object.keys(SCENARIOS).filter((run) => SCENARIOS[run].test(text));

// An welchem Teil eines Satzes ein Zeichen steht: Komma und «und» trennen, ein Komma in einer Zahl nicht.
const CUT = /[,.](?!\d)|[;:]|\s(?:und(?! (?:\p{L}+|\d+) monat)|oder|sowie|während|aber|et|ou|mais|e|o|ma|and|or|but|while)\s/giu;
const cutsOf = (text) => [...text.matchAll(CUT)].map((match) => match.index);
const partAt = (cuts, at) => cuts.filter((cut) => cut < at).length;

// Was ein Satz sagt und ob er es verneint.
const claimOf = (told, rules) => {
  const text = told.replace(PLAIN_NO, "") || told;
  return { text, stems: new Set(wordsOf(told, rules).map((word) => stem(word, rules))), negated: NEGATION.test(text) };
};

// Der ganze Satz und seine Hälften: In «Wer früher will, muss sich vorher anmelden, denn rückwirkend geht es nicht» gilt das «nicht» nur für die zweite.
const HALVES = /[,;]\s+(?=(?:denn|weil|aber|doch|sondern|obwohl|während|und|oder)\s)|[;:]\s|\s(?=(?:aber|sondern)\s)/iu;
function halvesOf(sentence, rules) {
  const halves = sentence.split(HALVES).filter((half) => /\p{L}/u.test(half));
  return [sentence, ...(halves.length > 1 ? halves : [])].map((text) => claimOf(text, rules));
}

/** Eine Stelle, so aufbereitet, dass sich jeder Satz schnell mit ihr vergleichen lässt. */
function readPlace(place, index) {
  const { rules } = index;
  const title = new Set(wordsOf(`${place.title} ${place.page}`, rules).map((word) => stem(word, rules)));
  const labels = new Map(); // «q|fund_ratio|base|2040» -> «29,8 %»
  const passages = [];
  for (const piece of place.pieces) {
    const spots = piece.marks.map(([label, origin, at]) => ({ at, end: at + label.length, label, origin }));
    for (const { label, origin } of spots) if (!labels.has(origin)) labels.set(origin, label);
    let from = 0;
    for (const sentence of sentencesOf(piece.text)) {
      const start = piece.text.indexOf(sentence, from);
      from = start + sentence.length;
      const { rest } = referencesIn(sentence);
      const cuts = cutsOf(sentence);
      const inside = (at) => spots.find((spot) => at >= spot.at - start && at < spot.end - start);
      const numbers = withLaterUnit(numbersIn(rest), rest).map((number) => {
        const { label = "", origin = "" } = inside(number.at) ?? {};
        return { ...number, label, origin, clause: partAt(cuts, number.at) };
      });
      passages.push({
        text: sentence,
        title,
        numbers,
        years: new Set(numbers.filter(({ kind }) => kind === "year").map(({ value }) => value)),
        // «Bis 2130.» sagt erst mit dem Titel «Wie weit rechnet das Modell?» etwas.
        isShort: wordsOf(sentence, rules).length < 3,
        halves: halvesOf(sentence, rules),
        scenarios: scenariosIn(sentence),
      });
    }
  }
  for (const { lines = [] } of place.series ?? [])
    for (const { first, labels: values, from } of lines)
      for (const [i, label] of values.entries()) if (label) labels.set(`${from}|${first + i}`, label);
  const all = [place.title, place.page, ...place.pieces.map(({ text }) => text)].join("\n");
  const { articles, paragraphs, decisions } = referencesIn(all);
  return {
    id: place.id,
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
    years: new Set([
      ...passages.flatMap(({ years }) => [...years]),
      ...numbersIn(`${place.title}\n${place.page}`).flatMap(({ kind, value }) => (kind === "year" ? [value] : [])),
    ]),
    stems: new Set([...title, ...passages.flatMap(({ halves: [{ stems }] }) => [...stems])]),
    articles: new Set(articles),
    paragraphs: new Set(paragraphs),
    decisions: new Set([...decisions, place.id.toUpperCase()]),
    laws: new Set(lawsIn(all)),
    names: new Set(acronymsIn(all)),
  };
}

// ---- Vergleichen ----------------------------------------------------------------------------------------------------------------------------------

const grouped = (list, keyOf) => {
  const groups = new Map();
  for (const one of list) groups.set(keyOf(one), [...(groups.get(keyOf(one)) ?? []), one]);
  return groups;
};
const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

const STRICT = new Set(["%", "pp", "mrd", "mio", "fr"]); // Bei diesen Einheiten muss die Stelle dieselbe nennen.

// «Nach 3 Jahren sind es 17,1, nach 4 Jahren 24,0 und nach 5 Jahren 31,5 Prozent»: Die Einheit steht nur beim letzten.
function withLaterUnit(numbers, text) {
  return numbers.map((number, i) => {
    if (number.kind !== "number" || number.unit || !/^(?:,| und| oder| bis) /.test(text.slice(number.end))) return number;
    const later = numbers.slice(i + 1).find(({ unit }) => STRICT.has(unit));
    return later ? { ...number, unit: later.unit } : number;
  });
}
const sameUnit = (written, found, ofPlace) =>
  written === found || (written === "" && found !== "") || (found === "" && (!STRICT.has(written) || written === ofPlace));

// «die Hälfte» steht auch da, wo «50 %» oder «0,5» steht.
function sameNumber(written, found, ofPlace) {
  if (written.kind === "share" || found.kind === "share") {
    const factor = ({ kind, value, unit }) =>
      kind === "share" ? value : unit === "%" ? value / 100 : unit === "mal" || unit === "" ? value : Number.NaN;
    return near(factor(written), factor(found));
  }
  return near(written.value, found.value) && sameUnit(written.unit, found.unit, ofPlace);
}

/** Der Teil des Satzes bis zum nächsten Komma oder «und». */
function clauseAt(text, at) {
  const cuts = cutsOf(text);
  return text.slice(Math.max(0, ...cuts.filter((cut) => cut < at)), Math.min(text.length, ...cuts.filter((cut) => cut >= at)));
}

const topicsIn = (text) => Object.keys(TOPIC).filter((name) => TOPIC[name].test(text));

/**
 * @param {{ index: { rules: object }, facts: { landmarks: Record<string, Record<string, number | null>> }, places: object[], question: string, earlier?: string[], language?: "de" | "fr" | "it" | "en" }} given
 *   index: der Index der Suche, für die Grundformen. facts: chat-<Stand>.json. places: die Stellen, die an die KI gingen, in dieser Reihenfolge.
 *   earlier: die früheren Fragen dieses Gesprächs
 */
export function checkerOf({ index, facts, places, question, earlier = [], language = "de" }) {
  const read = places.map((place) => readPlace(place, index));
  const asked = [question, ...earlier].join("\n");
  const askedLow = evenly(asked).toLowerCase().replace(/\s+/g, " ");
  const askedNumbers = numbersIn(asked, language);
  const askedYears = new Set(askedNumbers.filter(({ kind }) => kind === "year").map(({ value }) => value));
  const askedNames = new Set(acronymsIn(asked));
  const askedStems = new Set(wordsOf(asked, index.rules).map((word) => stem(word, index.rules)));
  const isGerman = language === "de";

  const covers = (stems, word) => {
    if (stems.has(word)) return true;
    if (word.length < PREFIX) return false;
    for (const one of stems) if (one.length >= PREFIX && (one.startsWith(word) || word.startsWith(one))) return true;
    return false;
  };
  // Wie viel von einem Satz in einem Satz der Stelle steht. Ihr Titel zählt halb: «Wert: 65» sagt erst mit ihm etwas.
  const rate = (stems, { title, isShort, halves: [whole] }) =>
    stems.length
      ? stems.reduce((sum, word) => sum + (covers(whole.stems, word) ? 1 : covers(title, word) ? (isShort ? 1 : 0.5) : 0), 0) / stems.length
      : 1;
  const share = (list, stems) => (list.length ? list.filter((word) => covers(stems, word)).length / list.length : 1);

  // Alles, was sich ohne Stelle sagen lässt.
  function forbidden(text) {
    const plain = text.replace(MARK, HOLE);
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

  // Namen, Kürzel, Artikel, Quellen und Zitate müssen an der Stelle stehen.
  function wrongName(text, set) {
    const says = (part) => set.some(({ all }) => all.includes(evenly(part).toLowerCase().replace(/\s+/g, " ")));
    const { articles, paragraphs, decisions } = referencesIn(text);
    if (!articles.every((name) => set.some((place) => place.articles.has(name)))) return "article";
    if (!paragraphs.every((name) => set.some((place) => place.paragraphs.has(name)))) return "article";
    if (articles.length && !lawsIn(text).every((name) => set.some((place) => place.laws.has(name)))) return "article";
    if (!decisions.every((name) => set.some((place) => place.decisions.has(name) || place.all.includes(name.toLowerCase())))) return "source";
    const isNamed = (name) => set.some(({ names, all }) => names.has(name) || (FULL_NAMES[name] && all.includes(FULL_NAMES[name])));
    if (!acronymsIn(text).every((name) => KNOWN.has(name) || askedNames.has(name) || isNamed(name))) return "source";
    if (![...text.matchAll(PERSON), ...text.matchAll(PARTY)].every(([, name]) => says(name))) return "source";
    if (!(text.match(DOMAIN) ?? []).every(says)) return "address";
    if (!quotesIn(text).every((quote) => says(quote) || askedLow.includes(evenly(quote).toLowerCase()))) return "quote";
    if (ATTRIBUTION.test(text)) {
      const names = [...text.matchAll(/(?<=[\p{L}\d,»)] )\p{Lu}[\p{L}-]{2,}/gu)].map(([name]) => name).filter((name) => !COMMON.test(name));
      const known = (name) => wordsOf(name, index.rules).every((word) => set.some(({ stems }) => covers(stems, stem(word, index.rules))));
      if (!names.every(known)) return "source";
    }
    return "";
  }

  // Sagt der Satz das Gegenteil dessen, was an der Stelle steht? Verglichen wird mit den ähnlichsten Sätzen.
  function contradicts(told, stems, passages) {
    // «Nein, …» und «Das geht nicht, denn …» antworten auf die Frage. Verglichen wird, was danach kommt.
    const text = told.replace(PLAIN_NO, "") || told;
    const own = new Set(stems);
    const rated = passages.map(({ halves }) => {
      // Dem Satz am ähnlichsten ist, was ihn deckt und selbst kaum mehr sagt.
      const likeness = halves.map((half) => share(stems, half.stems) * share([...half.stems], own));
      return [halves[likeness.indexOf(Math.max(...likeness))], share(stems, halves[0].stems)];
    });
    const best = Math.max(0, ...rated.map(([, score]) => score));
    if (best < SAME_TOPIC) return false;
    const negated = NEGATION.test(text);
    const agrees = ([passage, score]) => {
      if (passage.negated !== negated) return false;
      const same = score >= SAME_WORDS; // fast dieselben Wörter
      if (same && countOf(NOTS, text) !== countOf(NOTS, passage.text)) return false;
      return OPPOSITES.every((pair) => {
        const [here, there] = [text, passage.text].map((one) => pair.map((pattern) => countOf(pattern, one)));
        if (same && here[0] + here[1] === there[0] + there[1]) return here[0] === there[0];
        return !here[0] === !here[1] || !there[0] === !there[1] || !here[0] === !there[0];
      });
    };
    return !rated.filter(([, score]) => score >= Math.max(SAME_TOPIC, SAME_WORDS * best)).some(agrees);
  }

  // Eine Zahl des Modells: Passt sie nach Grösse, Jahr und Szenario in diesen Satz? Gibt den Zusatz zurück, der noch fehlt, oder null, wenn sie nicht passt.
  function noteFor(origin, sentence, at) {
    const [kind, name, run, when] = origin.split("|");
    const { text, years, scenarios, runs } = sentence;
    const notes = [];
    const clause = clauseAt(text, at);
    if (kind === "q" || kind === "b") {
      const named = topicsIn(clause.replace(LOW, "").replace(HIGH, ""));
      const own = topicsOfSeries(name);
      if (named.length && !named.some((topic) => own.includes(topic))) return null;
      const year = Number(when);
      if (years.length && !years.includes(year)) return null;
      if (years.length !== 1) notes.push(String(year));
    }
    if (kind === "m") {
      const events = Object.keys(EVENTS).filter((event) => EVENTS[event].test(text));
      if (events.length && !events.includes(name)) return null;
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
          if (isWanted(one.origin) && isEqual(one)) found.push({ passage, one, label: one.label, origin: one.origin, fits: topical(passage) });
    for (const place of set.filter(({ isCard }) => isCard))
      for (const [origin, label] of place.labels) {
        if (!isWanted(origin) || !(number.wanted || sentence.years.includes(Number(origin.split("|")[3])))) continue;
        const one = place.values.get(label);
        if (isEqual(one)) found.push({ passage: null, one, label, origin, fits: true });
      }
    return found;
  }

  // Die Zahlen eines Satzteils müssen zusammen in einem Satz der Stelle stehen, und zwar so verbunden wie hier. Sonst hiesse es «nach 3 Jahren 10,8
  // Prozent», obwohl diese Zahl zu 2 Jahren gehört. used: was der Satz schon gebraucht hat. Jede Zahl der Stelle zählt nur einmal.
  function together(list, passage, place, used) {
    const free = passage.numbers.filter((one) => !used.has(one));
    const taken = [];
    for (const number of list) {
      const options = free.filter((one) => {
        if (number.origins)
          return (
            number.origins.has(one.origin) && (number.wanted || (number.kind === "year" ? one.value === number.value : sameNumber(number, one, "")))
          );
        if (number.kind === "year" || one.kind === "year") return number.kind === one.kind && one.value === number.value;
        return sameNumber(number, one, place.unit) && one.negative === number.negative;
      });
      if (!options.length) return null;
      const last = taken.at(-1);
      const pick = options.find((one) => last && one.clause === last.clause) ?? options.find((one) => last && one.at > last.at) ?? options[0];
      free.splice(free.indexOf(pick), 1);
      taken.push(pick);
    }
    const alike = (a, b) => (a.kind === "year") === (b.kind === "year") && (a.unit === b.unit || !a.unit || !b.unit);
    const inOrder = taken.every((one, i) => {
      if (!i) return true;
      const last = taken[i - 1];
      return one.at > last.at && !passage.numbers.some((other) => other.at > last.at && other.at < one.at && alike(other, one));
    });
    return inOrder || taken.every(({ clause }) => clause === taken[0].clause) ? taken : null;
  }

  // Belegt die Stelle die Zahlen eines Satzteils? Gibt die Stücke zurück, die an ihren Platz kommen, sonst den Grund.
  function settle(list, sentence, set, topical, used) {
    const pieces = [];
    const open = []; // was noch einen Satz der Stelle braucht
    let seen = false;
    const put = (number, { label, origin, unit = "" }, note = "") =>
      pieces.push({ at: number.at, end: number.end, unit, part: { label, origin, note } });
    const bound = [];
    for (const number of list) {
      const all = meanings(number, sentence, set, topical);
      seen ||= all.length > 0;
      const good = all.flatMap((one) => {
        // «6,8 Prozent unter null» heisst dasselbe wie «−6,8 Prozent». Dann bleibt die Zahl, wie sie dasteht.
        const turned = !number.wanted && one.one.negative !== number.negative;
        if (!one.fits || (turned && !(one.one.negative && sentence.below))) return [];
        const note = noteFor(one.origin, sentence, number.at);
        return note === null ? [] : [{ ...one, note, turned }];
      });
      if (good.length) bound.push({ number, good });
      else if (number.wanted) return { reason: all.length ? "context" : "mark" };
      // Das Jahr einer Zahl, die schon als Marke dasteht, braucht keinen zweiten Beleg.
      else if (!(number.kind === "year" && sentence.markYears.has(number.value))) open.push(number);
    }
    // Zahlen des Modells und die übrigen eines Satzteils gehören zusammen: «Mit 67 steht er bei 137,0 %.»
    const rest = open.filter(({ kind }) => kind !== "year");
    for (const place of set)
      for (const passage of place.passages) {
        if (!topical(passage)) continue;
        const own = bound.filter(({ good }) => good.some((one) => one.passage === passage));
        if (own.length < bound.length && rest.length && !bound.some(({ good }) => good.some((one) => !one.passage))) continue;
        if (open.length && !passageFits(passage, sentence)) continue;
        const withYears = passage.years.size > 0;
        const needed = [
          ...open.filter(({ kind }) => kind !== "year" || withYears),
          ...own.map(({ number, good }) => ({ ...number, origins: new Set(good.map(({ origin }) => origin)) })),
        ].sort((a, b) => a.at - b.at);
        if (!withYears && !open.every(({ kind, value }) => kind !== "year" || place.years.has(value) || askedYears.has(value))) continue;
        if (!needed.length || (bound.length && !own.length)) continue;
        const taken = together(needed, passage, place, used);
        if (!taken) continue;
        for (const one of taken) used.add(one);
        needed.forEach((number, i) => {
          if (!number.origins && taken[i].origin.startsWith("p|")) put(number, taken[i]);
        });
        for (const { number, good } of bound) {
          const { one, label, origin, note, turned } = good.find((other) => other.passage === passage) ?? good[0];
          if (!turned) put(number, { label, origin, unit: one.unit }, note);
        }
        return { pieces };
      }
    // Nur Zahlen aus Karten: Jede ist für sich belegt.
    if (!open.length && bound.every(({ good }) => good.some((one) => !one.passage))) {
      for (const { number, good } of bound) {
        const { one, label, origin, note } = good.find((other) => !other.passage);
        put(number, { label, origin, unit: one.unit }, note);
      }
      return { pieces };
    }
    if (bound.length) return { reason: "context" };
    // Die Person nennt eine falsche Zahl, und der Satz stellt sie richtig: «Nein, 500 Milliarden sind es nicht.»
    if (sentence.negated && open.every((number) => askedNumbers.some((one) => sameNumber(number, one, "")))) return { pieces };
    // Ein Jahr, nach dem die Person fragt, darf dastehen, solange die Stelle an diesem Platz kein anderes nennt.
    const asked = open.every(({ kind, value }) => kind === "year" && askedYears.has(value));
    if (asked && !set.some(({ passages }) => passages.some((passage) => passage.years.size && topical(passage, SAME_WORDS)))) return { pieces };
    const known = (number) => set.some(({ passages }) => passages.some(({ numbers }) => numbers.some((one) => sameNumber(number, one, ""))));
    return { reason: seen || open.every(known) ? "context" : open.every(({ kind }) => kind === "year") ? "year" : "number" };
  }

  // «2035 ist der Fonds leer» lässt sich nachrechnen: Das Modell kennt das erste Jahr.
  function wrongEvent(sentence, set, parts) {
    for (const [name, pattern] of Object.entries(EVENTS)) {
      if (!pattern.test(sentence.text)) continue;
      const told = new Set(parts.filter((part) => part.origin?.startsWith(`m|${name}|`)).map(({ label }) => Number(label)));
      for (const { value: year, at } of sentence.numbers.filter(({ kind, value }) => kind === "year" && !told.has(value))) {
        const same = ({ years, text, halves: [{ negated }] }) => years.has(year) && pattern.test(text) && negated === sentence.negated;
        if (set.some((place) => place.passages.some(same))) continue;
        const first = facts.landmarks[name]?.[sentence.scenarios[0] ?? "base"];
        if (first === undefined || CONDITION.test(sentence.text)) return true;
        if (/(?:ab|seit|erst|bis|dès|depuis|dal|from|since|until)\s$/i.test(sentence.text.slice(0, at)) && first !== year) return true;
        if (sentence.negated ? first !== null && year >= first : first === null || year < first) return true;
      }
    }
    return false;
  }

  // Ein Satz gegen eine oder mehrere Stellen.
  function against(text, set) {
    const wrong = wrongName(text.replace(MARK, HOLE), set);
    if (wrong) return { ok: false, reason: wrong };
    // Marken zuerst: An ihrem Platz steht danach die Zahl des Exports.
    const marks = [];
    const held = text.replace(MARK, (whole, name, when = "", run = "", at) => {
      marks.push({ at: at - marks.reduce((sum, { cut }) => sum + cut, 0), cut: whole.length - 1, name, when, run });
      return HOLE;
    });
    const { rest } = referencesIn(held);
    const numbers = numbersIn(rest, language);
    const sentence = {
      text: held,
      numbers,
      years: [...new Set(numbers.filter(({ kind }) => kind === "year").map(({ value }) => value))],
      markYears: new Set(marks.map(({ when }) => Number(when))),
      scenarios: scenariosIn(held),
      negated: NEGATION.test(held),
      below: words("unter null|im minus|ins minus|ein minus|negativ\\p{L}*|sous zéro|sotto zero|below zero").test(held),
      runs: runsIn(marks, numbers, set),
    };
    // Wie ähnlich jeder Satz der Stellen diesem Satz ist. In einer anderen Sprache lässt sich das nicht sagen, dort zählt jeder gleich.
    const stems = [...new Set(wordsOf(held.replaceAll(HOLE, " "), index.rules).map((word) => stem(word, index.rules)))].filter(
      (word) => !/\d/.test(word),
    );
    const rated = new Map(set.flatMap(({ passages }) => passages.map((passage) => [passage, isGerman ? rate(stems, passage) : 1])));
    const best = Math.max(0, ...rated.values());
    const topical = (passage, least = ON_TOPIC) => rated.get(passage) >= least * best;
    const tokens = [
      ...marks.map(({ at, name, when, run }) => ({
        at,
        end: at + 1,
        kind: "mark",
        negative: false,
        wanted: when
          ? [`q|${name}|${run || "base"}|${when}`, `b|${name}|${run || "beobachtet"}|${when}`]
          : [`m|${name}|${run || "base"}`, `p|${name}`],
      })),
      ...numbers,
    ].sort((a, b) => a.at - b.at);
    const cuts = cutsOf(held);
    const pieces = [];
    const used = new Set();
    for (const list of grouped(tokens, ({ at }) => partAt(cuts, at)).values()) {
      const { pieces: own = [], reason = "" } = settle(list, sentence, set, topical, used);
      if (reason) return { ok: false, reason };
      pieces.push(...own);
    }
    const [, prices] = PRICES.exec(held) ?? [];
    if (prices && !set.some(({ all }) => all.includes(`preisen von ${prices}`) || all.includes(`preise von ${prices}`)))
      return { ok: false, reason: "context" };
    if (sameOrder(pieces, sentence.years) === false) return { ok: false, reason: "context" };
    const parts = put(
      held,
      pieces.sort((a, b) => a.at - b.at),
    );
    if (parts === null) return { ok: false, reason: "unit" };
    if (isGerman) {
      if (wrongEvent(sentence, set, parts)) return { ok: false, reason: "event" };
      // «Ja.» allein sagt nichts, was sich prüfen lässt. «Das ist keine Vorhersage.» darf dastehen, wenn es an der Stelle genau so steht.
      const literal = evenly(held).toLowerCase();
      if (stems.length < 2 && !tokens.length && (!/\s.*\s/.test(literal) || !set.some(({ all }) => all.includes(literal))))
        return { ok: false, reason: "support" };
      const own = stems.filter((word) => !askedStems.has(word));
      const all = new Set(set.flatMap((place) => [...place.stems]));
      if (share(stems, all) < LEAST_SUPPORT || (own.length > 2 && share(own, all) < LEAST_SUPPORT)) return { ok: false, reason: "support" };
      if (contradicts(held, stems, [...rated.keys()])) return { ok: false, reason: "contradiction" };
      if (set.every((place) => place.earlier) && pieces.length + numbers.length && !PAST.test(held)) return { ok: false, reason: "earlier" };
    }
    return { ok: true, parts };
  }

  return {
    /**
     * Prüft einen Satz. Belegt ihn die genannte Stelle nicht, wohl aber eine andere, die mitging, führt der Link dorthin.
     * @param {{ text: string, places?: number[] }} given places: Nummern der Stellen, die erste ist 0
     */
    sentence({ text, places: named = [] }) {
      const tidy = tidied(text);
      const never = forbidden(tidy);
      if (never) return { ok: false, reason: never };
      const cited = [...new Set(named)].filter((number) => Number.isInteger(number) && number >= 0 && number < read.length);
      const others = read.map((_, number) => number).filter((number) => !cited.includes(number));
      let first = null;
      // In einer anderen Sprache lässt sich nicht vergleichen, ob die Wörter passen. Dort zählt nur die genannte Stelle.
      for (const numbers of [...(cited.length ? [cited] : []), ...(isGerman ? others.map((number) => [number]) : [])]) {
        const result = against(
          tidy,
          numbers.map((number) => read[number]),
        );
        if (result.ok) return { ...result, places: numbers };
        first ??= result;
      }
      return first ?? { ok: false, reason: "place" };
    },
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
function put(held, pieces) {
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
    from = end + again[0].length;
  }
  parts.push(held.slice(from));
  return parts.filter((part) => part !== "");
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

// ---- Einstellungen, die die KI vorschlägt ---------------------------------------------------------------------------------------------------------

const REMOVE = words(
  "weg|weglassen|abschaff\\p{L}*|streich\\p{L}*|gestrichen|ohne|kein\\p{L}*|null|aufheb\\p{L}*|ganz ab|abstell\\p{L}*|ausschalt\\p{L}*|supprim\\p{L}*|sans|senza|elimin\\p{L}*|abolish\\p{L}*|remove|without",
);
const ONE =
  /(?<!\p{L})(?:ein(?:en?|em)?|une?|un[oa]?|one|a)\s+(?:(?:ganz\p{L}*|volle\p{L}*)\s+)?(?:jahr|\p{L}*prozent|\p{L}*punkt|promille|an(?:née)?|point|pour ?cent|anno|punto|per cento|year|percent)/iu;

/**
 * Welche Werte eine Frage für einen Regler nennt: die Zahl selbst oder ein Mehr und Weniger gegenüber heute. Nennt sie keinen, ist die Menge leer.
 * @param {{ now: number, percent: boolean, off?: number, half?: boolean }} slider now: der Wert des heutigen Gesetzes oder des Referenzszenarios.
 *   off: was «abschaffen» heisst. half: Ein Prozentpunkt für beide Seiten zusammen ist für jede ein halber
 */
export function valuesAsked(slider, numbers, text) {
  const { now, percent, off = 0, half = false } = slider;
  const scale = percent ? 0.01 : 1;
  const steps = numbers.filter(({ kind }) => kind !== "year" && kind !== "share").map(({ value, unit }) => ({ value, unit }));
  for (const { value } of numbers.filter(({ kind }) => kind === "share")) steps.push({ value, unit: "pp" }, { value, unit: "share" });
  if (ONE.test(text)) steps.push({ value: 1, unit: "" });
  const found = steps.flatMap(({ value, unit }) => [
    ...(unit === "share" ? [now * value] : [value * scale, now + value * scale, now - value * scale]),
    ...(half ? [now + (value * scale) / 2, now - (value * scale) / 2] : []),
    ...(unit === "%" ? [now * (1 + value / 100), now * (1 - value / 100), value / 100, now + value / 100, now - value / 100] : []),
    ...(percent ? [value] : []),
  ]);
  if (REMOVE.test(text)) found.push(off);
  return found;
}

// «ab 2035» in der Frage gilt, auch wenn die KI das Jahr vergisst oder verwechselt.
const SINCE = /(?<!\p{L})(?:ab|dès|à partir de|dal|a partire dal|from|starting in)\s+(?:dem jahr\s+|l'an\s+)?(\d{4})(?!\d)/iu;

function checkRun({ scenario = "base", values }, facts, numbers, text) {
  const entries = Object.entries(values ?? {});
  if (!["base", "low", "high"].includes(scenario) || !entries.length || entries.length > 6) return { ok: false, reason: "run" };
  const { sliders, years } = facts;
  const named = numbers.filter(({ kind }) => kind === "year").map(({ value }) => value);
  const checked = {};
  for (const [id, wanted] of entries) {
    const slider = Object.hasOwn(sliders, id) ? sliders[id] : null;
    if (!slider) return { ok: false, reason: "slider" };
    const { value, until = null } = wanted ?? {};
    const from = slider.from && SINCE.test(text) ? Number(SINCE.exec(text)[1]) : (wanted?.from ?? null);
    if (typeof value !== "number" || !Number.isFinite(value) || value < slider.min || value > slider.max)
      return { ok: false, reason: "range", slider: id };
    if (!valuesAsked(slider, numbers, text).some((one) => Math.abs(one - value) <= 1e-6 * Math.max(1, Math.abs(value))))
      return { ok: false, reason: "value", slider: id };
    if (from !== null && (!slider.from || from < years.first || from > years.last)) return { ok: false, reason: "year", slider: id };
    if (until !== null && (!slider.until || until < years.first || until > years.last)) return { ok: false, reason: "year", slider: id };
    const year = from ?? until;
    // Ein Jahr steht in der Frage, oder es ist jenes, mit dem die Seite selbst beginnt.
    if (year !== null && !named.includes(year) && !(named.length === 0 && year === (from === null ? slider.until : years.start)))
      return { ok: false, reason: "year", slider: id };
    checked[id] = { value, ...(from === null ? {} : { from }), ...(until === null ? {} : { until }) };
  }
  // «Rentenalter 66» meint Frauen und Männer, ausser die Frage nennt nur eine Gruppe.
  const [men, women] = ["reference_age_men", "reference_age_women"];
  if (men in checked !== women in checked && !/(?<!\p{L})(?:frau|männer|mann|femme|homme|donn|uomin|women|men)/iu.test(text)) {
    checked[men] ??= { ...checked[women] };
    checked[women] ??= { ...checked[men] };
  }
  return { ok: true, scenario, values: checked };
}

/** Beginnt ein Satz so, hängt er am vorigen. Fehlt jener, sagt er etwas anderes, als er sollte. */
export const leans = (text) =>
  /^(?:dann|damit|dadurch|deshalb|darum|daher|davon|dafür|dazu|dies\p{L}*|das|es|er|sie|beide\p{L}*|dort|danach|so|cela|ce|c'est|il|elle|ils|elles|alors|ainsi|questo|questa|ciò|così|this|that|these|it|they|then|so)(?!\p{L})/iu.test(
    text,
  );
