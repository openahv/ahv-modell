// Liest aus einem Satz heraus, was sich nachprüfen lässt: Zahlen mit Einheit und Vorzeichen, Jahre, Zahlwörter, Gesetzesartikel, Kürzel und Zitate.
// Der Prüfer (pruefer.js) vergleicht damit, was die KI schreibt, mit den Stellen der Wissensbasis. Hier entscheidet nichts, hier wird nur gelesen.
//
// Die Stellen sind deutsch. Die KI antwortet deutsch, aber eine Frage kann auch französisch, italienisch oder englisch sein. Darum kennt diese Datei ihre Zahlwörter.

// Jede Einheit bekommt einen kurzen Namen. Die Reihenfolge zählt: «Prozentpunkte» vor «Prozent», «Mrd. Fr.» vor «Fr.».
const UNITS = [
  ["pp", /^(?:prozentpunkte?n?|punkte?n?\b|points? de pourcentage|points?\b|punt[oi] percentual[ei]|percentage points?)/],
  ["%", /^(?:%|prozent\w*|pour ?cent|per ?cento|percento|per ?cent)/],
  ["mrd", /^(?:mrd\b\.?|milliarden?|milliards?|miliard[oi]|billions?(?!en))/],
  ["mio", /^(?:mio\b\.?|million(?:en)?|millions?|milion[ei])/],
  ["fr", /^(?:franken|fr\b\.?|chf|francs?|franch?[oi]\b|swiss francs)/],
  ["jahr", /^(?:-?jährige\w*|jahre?n?|altersjahre?s?|beitragsjahre?n?|ans?\b|années?|ann[oi]\b|years?)/],
  ["monat", /^(?:monate?n?|monatsausgaben|mois|mes[ei]\b|months?)/],
  ["tag", /^(?:tage?n?\b|jours?|giorn[oi]|days?)/],
  ["person", /^(?:personen|menschen|leute|einwohner\w*|versicherte\w*|erwerbstätige\w*|personnes|persone|people)/],
  ["mal", /^(?:-?mal\b|-?fache?n?r?s?\b|fois|volte|times)/],
];
const MONEY_BEFORE = /(?:\bchf|\bfr\.?)\s*$/;

// Die deutschen Zahlwörter von zwei bis 99, dazu hundert, zweihundert, tausend: «vierundvierzig» setzt sich aus «vier» und «vierzig» zusammen.
function germanWords() {
  const ones = ["ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun"];
  const tens = ["zwanzig", "dreissig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"];
  const teens = ["zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn", "achtzehn", "neunzehn"];
  return Object.fromEntries([
    ...ones.slice(1).map((word, i) => [word, i + 2]),
    ...teens.map((word, i) => [word, i + 10]),
    ...tens.flatMap((word, i) => [[word, (i + 2) * 10], ...ones.map((one, k) => [`${one}und${word}`, (i + 2) * 10 + k + 1])]),
    ["hundert", 100],
    ["einhundert", 100],
    ...ones.slice(1).map((word, i) => [`${word}hundert`, (i + 2) * 100]),
    ["tausend", 1000],
    ["eintausend", 1000],
  ]);
}
// Was wie ein Zahlwort endet und hier nicht vorkommt («hundertzwanzig»), ist eine Zahl, die niemand kennt. Sie stimmt mit keiner überein.
const LIKE_WORD = /(?:zwanzig|dreissig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig|hundert|tausend)$/;

// Ganze Zahlwörter ab zwei. «ein» fehlt mit Absicht, es ist fast immer ein Artikel. Ebenso «neuf» (auch «neu») und «sei» (auch «du bist»).
const WORDS = {
  de: germanWords(),
  fr: {
    deux: 2,
    trois: 3,
    quatre: 4,
    cinq: 5,
    six: 6,
    sept: 7,
    huit: 8,
    dix: 10,
    onze: 11,
    douze: 12,
    quinze: 15,
    vingt: 20,
    trente: 30,
    quarante: 40,
    cinquante: 50,
    cent: 100,
  },
  it: {
    due: 2,
    tre: 3,
    quattro: 4,
    cinque: 5,
    sette: 7,
    otto: 8,
    nove: 9,
    dieci: 10,
    undici: 11,
    dodici: 12,
    quindici: 15,
    venti: 20,
    trenta: 30,
    quaranta: 40,
    cinquanta: 50,
    cento: 100,
  },
  en: {
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    fifteen: 15,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    hundred: 100,
  },
}; // prettier-ignore

// Anteile und Vielfache. Der Wert ist ihr Faktor.
const SHARES = [
  [0.5, /^(?:hälfte|halb\w*|moitié|demi\w*|metà|mezz[oai]|half|halv\w+)$/],
  [1 / 3, /^(?:drittel\w*|tiers|terz[oi]|thirds?)$/],
  [0.25, /^(?:viertel\w*|quarts?|quart[oi]|quarters?)$/],
  [0.2, /^(?:fünftel\w*)$/],
  [0.1, /^(?:zehntel\w*)$/],
  [1 / 12, /^(?:zwölftel\w*)$/],
  [2, /^(?:doppelt\w*|verdoppel\w*|zweifach\w*|zweimal|doubl\w+|doppi\w+|raddoppi\w+|twice)$/],
  [3, /^(?:dreifach\w*|verdreifach\w*|dreimal|tripl\w+)$/],
];

// Monate. Ein Tag wird zu einer Zahl: Der 8. März ist 308, der März allein 300.
export const MONTHS = {
  de: "januar februar märz april mai juni juli august september oktober november dezember".split(" "),
  fr: "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(" "),
  it: "gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split(" "),
  en: "january february march april may june july august september october november december".split(" "),
};
// «8. März», «1er janvier», «März». Auf Englisch heisst «may» auch «darf», darum braucht der Monat dort einen Tag oder ein Jahr neben sich.
const DATES = Object.fromEntries(
  Object.entries(MONTHS).map(([language, months]) => {
    const one = months.join("|");
    const alone = language === "en" ? "(?= \\d{4})" : "";
    return [language, new RegExp(`(?<![\\p{L}\\d.,])(?:(\\d{1,2})(?:\\.|er|st|nd|rd|th)? ?(${one})|(${one})${alone})(?!\\p{L})`, "gu")];
  }),
);

const YEARS = [1850, 2300]; // vier Ziffern dazwischen sind ein Jahr, wenn keine Einheit folgt

// Damit jedes Zeichen an seinem Platz bleibt, wird nur ersetzt, nie gekürzt.
export const evenly = (text) =>
  text
    .replace(/[\u00a0\u202f\u2009]/g, " ")
    .replace(/[\u2212\u2010-\u2015]/g, "-")
    .replace(/[\u2018\u02bc]/g, "’");

const blank = (text, from, to) => text.slice(0, from) + " ".repeat(to - from) + text.slice(to);

const unitAt = (rest) => UNITS.find(([, pattern]) => pattern.test(rest))?.[0] ?? "";

// Eine Ziffernfolge mit Tausendern und Nachkommastellen. Auf Englisch trennt das Komma die Tausender.
const DIGITS_EN = /(?<![\p{L}\d.,’'])(-\s?)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(?!\d)/gu;
const DIGITS = /(?<![\p{L}\d.,’'])(-\s?)?(\d{1,3}(?:[’' ]\d{3}(?!\d))+|\d+)(?:[.,](\d+))?(?!\d)/gu;

/**
 * Alle Zahlen eines Textes in ihrer Reihenfolge, auch ausgeschriebene.
 * @param {string} text
 * @param {"de" | "fr" | "it" | "en"} [language]
 * @returns {{ at: number, end: number, value: number, unit: string, kind: "year" | "day" | "number" | "word" | "share", negative: boolean }[]}
 *   Ein Datum gibt zwei: den Tag (kind «day», value 308 für den 8. März) und das Jahr
 */
export function numbersIn(text, language = "de") {
  const found = [];
  const day = (match, month, date) => {
    found.push({
      at: match.index,
      end: match.index + match[0].trimEnd().length,
      value: month * 100 + Number(date || 0),
      unit: "",
      kind: "day",
      negative: false,
    });
    return " ".repeat(match[0].length);
  };
  const months = MONTHS[language] ?? MONTHS.de;
  const even = evenly(text)
    .toLowerCase()
    .replace(/(?<![\d.])(\d{1,2})\. ?(\d{1,2})\. ?(?=\d{4}(?!\d))/g, (whole, date, month, index) => day({ 0: whole, index }, Number(month), date))
    .replace(DATES[language] ?? DATES.de, (whole, date, month, only, index) => day({ 0: whole, index }, months.indexOf(month ?? only) + 1, date));
  for (const match of even.matchAll(language === "en" ? DIGITS_EN : DIGITS)) {
    const [whole, minus = "", integer, decimals = ""] = match;
    const at = match.index;
    let end = at + whole.length;
    const rest = even.slice(end);
    const gap = /^\s?/.exec(rest)[0].length;
    let unit = unitAt(rest.slice(gap));
    if (!unit && MONEY_BEFORE.test(even.slice(0, at))) unit = "fr";
    const value = Number(`${integer.replace(/\D/g, "")}.${decimals || 0}`);
    // «2030er-Jahre» und «2030» sind Jahre, «2030 Franken» nicht.
    const isYear = !decimals && !minus && integer.length === 4 && value >= YEARS[0] && value <= YEARS[1] && (!unit || unit === "jahr");
    // Ein Strich zwischen zwei Zahlen («2025-2040», «63 - 65») ist kein Minus, «2040 -6,8 %» schon.
    const before = even.slice(0, at);
    const written = minus !== "" && !/\d$/.test(before) && !(minus.length > 1 && /\d\s$/.test(before));
    const negative = written || /(?<!\p{L})(?:minus|moins|meno)\s$/u.test(before);
    if (unit === "%" && rest[gap] === "%") end += gap + 1;
    found.push({ at, end, value, unit: isYear ? "" : unit, kind: isYear ? "year" : "number", negative });
  }
  const own = WORDS[language] ?? WORDS.de;
  for (const match of even.matchAll(/(?<!\p{L})\p{L}{2,}(?!\p{L})/gu)) {
    const [word] = match;
    const at = match.index;
    const end = at + word.length;
    const share = SHARES.find(([, pattern]) => pattern.test(word));
    if (share) found.push({ at, end, value: share[0], unit: "", kind: "share", negative: false });
    else if (Object.hasOwn(own, word))
      found.push({ at, end, value: own[word], unit: unitAt(even.slice(end).trimStart()), kind: "word", negative: false });
    else if (language === "de" && LIKE_WORD.test(word))
      found.push({ at, end, value: Number.NaN, unit: unitAt(even.slice(end).trimStart()), kind: "word", negative: false });
    else {
      const times = /^(\p{L}+?)(?:mal|fache?[nrs]?)$/u.exec(word); // «zwölfmal», «fünfzigfache»
      if (times && Object.hasOwn(own, times[1])) found.push({ at, end, value: own[times[1]], unit: "mal", kind: "word", negative: false });
    }
  }
  return found.sort((a, b) => a.at - b.at);
}

/** Nur die Jahre eines Textes, jedes einmal. */
export const yearsIn = (text) => [...new Set(numbersIn(text).flatMap(({ kind, value }) => (kind === "year" ? [value] : [])))];

// ---- Gesetzesartikel und Entscheide --------------------------------------------------------------------------------------------------------------

// Ein Gesetz kann mit dem Kürzel oder mit dem Namen dastehen.
const LAWS = [
  ["AHVV", /\bahvv\b|ahv-verordnung|verordnung über die alters/],
  ["AHVG", /\bahvg\b|\blavs\b|ahv-gesetz|bundesgesetz über die alters/],
  ["BV", /\bbv\b|\bcst\b|bundesverfassung|verfassung|constitution|costituzione/],
  ["ELG", /\belg\b|\blpc\b|ergänzungsleistungsgesetz/],
  ["MWSTG", /\bmwstg\b|\bltva\b|mehrwertsteuergesetz/],
  ["FONDSG", /ausgleichsfondsgesetz|ausgleichsfonds-gesetz/],
  ["DBG", /\bdbg\b|bundesgesetz über die direkte/],
  ["ATSG", /\batsg\b|\blpga\b/],
  ["BVG", /\bbvg\b|\blpp\b/],
  ["IVG", /\bivg\b|\blai\b/],
  ["OR", /\bor\b(?= )|obligationenrecht/],
  ["ZGB", /\bzgb\b|zivilgesetzbuch/],
];
const LATIN = "(?:bis|ter|quater|quinquies|sexies|septies|octies|novies|decies)";
const ARTICLE = new RegExp(`(?:\\bart(?:ikeln?|ikels|icles?|icol[oi])?\\.?)\\s*(\\d+\\s?(?:[a-z](?![a-z]))?${LATIN}?)(?![a-z])`, "g");
const PARAGRAPH = new RegExp(`(?:\\babs(?:\\.|atz(?:es)?)|\\bal(?:\\.|inéa)|\\bcpv\\.?|\\bcapoverso|\\bpara(?:\\.|graph))\\s*(\\d+${LATIN}?)`, "g");
const DECISION = /(?<![\w-])([A-Z]-\d+(?:\.\d+)?)(?![\w.-]*\d)/g;

/** Welche Gesetze ein Text nennt, als Kürzel. */
export const lawsIn = (text) => {
  const even = evenly(text).toLowerCase();
  return LAWS.flatMap(([name, pattern]) => (pattern.test(even) ? [name] : []));
};

const spans = (even, pattern) =>
  [...even.matchAll(pattern)].map((match) => ({ at: match.index, end: match.index + match[0].length, name: match[1].replace(/\s/g, "") }));

/**
 * Artikel, Absätze und Entscheide eines Textes, dazu der Text ohne sie. Dort sucht danach niemand mehr nach Zahlen.
 * @returns {{ articles: string[], paragraphs: string[], decisions: string[], rest: string }}
 */
export function referencesIn(text) {
  const even = evenly(text);
  const low = even.toLowerCase();
  const [articles, paragraphs, decisions] = [spans(low, ARTICLE), spans(low, PARAGRAPH), spans(even, DECISION)];
  let rest = text;
  for (const { at, end } of [...articles, ...paragraphs, ...decisions]) rest = blank(rest, at, end);
  const names = (list) => [...new Set(list.map(({ name }) => name))];
  return { articles: names(articles), paragraphs: names(paragraphs), decisions: names(decisions), rest };
}

// ---- Namen und Zitate ----------------------------------------------------------------------------------------------------------------------------

/** Kürzel wie «BSV» oder «MWST», ohne die Bezeichnungen der Artikel. */
export const acronymsIn = (text) => [...new Set(evenly(text).match(/(?<![\p{L}\d-])\p{Lu}{2,}\p{L}*(?![\p{L}\d])/gu) ?? [])];

/** Was in Anführungszeichen steht. */
export const quotesIn = (text) =>
  [...text.matchAll(/«([^«»]{2,})»|„([^„“”]{2,})[“”]|“([^“”]{2,})”|"([^"]{2,})"/g)].map((match) => match.slice(1).find(Boolean));

// Abkürzungen mit Punkt: Hier endet kein Satz.
const ABBREVIATION =
  /(?:\b(?:[Aa]rt|[Ll]et|Abs|Bst|Ziff|Nr|S|Fr|Mrd|Mio|bzw|ca|vgl|inkl|usw|Dr|Prof|St|al|cpv|resp|approx)|\b[zdu]\. ?[a-zB]|\b\p{L}|(?<![\d.,])\d{1,2})\.$/u;

// Nach einem Betrag oder einem Alter («44,8 Mrd. Fr.», «ab 62.») endet der Satz doch, wenn danach eines dieser Wörter gross dasteht.
const AMOUNT = /(?:\b(?:Fr|Mio|Mrd)|\d)\.$/u;
const STARTER =
  /^\s+(?:Alle[rs]?|Als|Am|An|Auch|Auf|Aus|Beide|Beim?|Bis|Da(?:bei|durch|für|mit|nach|ran|rin|rum|von|zu|nn|s|sselbe)|De[mnrs]|Dies\p{L}*|Die|Dort|Eine?[mnrs]?|Ende|E[rs]|Fällt|Folgen|Für|Heute|Im|In|Jede[rs]?|Kein\p{L}*|Man|Mit|Nach|Nicht|Noch|Nur|Ob|Ohne|Seit|Sie|Sink\p{L}+|So|Steig\p{L}+|Trotzdem|Über|Um|Unter|Vo[mnr]|Wann|Was|Weil|Wenn|Wer|Wie|Wir|Wird|Wirklich|Wo|Zahlt|Zu[mr]?)\s/u;

/** Teilt einen Text in Sätze. Zeilen trennen immer. Am Ende kann auch eine Marke stehen: «{fund@2040: 22,4 Mrd. Fr.} Darin steckt …». */
export function sentencesOf(text) {
  const sentences = [];
  for (const line of text.split(/\n+/)) {
    let from = 0;
    for (const match of line.matchAll(/[.!?…]+[»”")\]}]*(?=\s+(?:[«„“"(]\s?)?[\p{Lu}\d{])/gu)) {
      const end = match.index + match[0].length;
      const sentence = line.slice(from, end);
      const bare = sentence.replace(/\}$/, "");
      if (/^\.\}?$/.test(match[0]) && ABBREVIATION.test(bare) && !(AMOUNT.test(bare) && STARTER.test(line.slice(end)))) continue;
      sentences.push(sentence.trim());
      from = end;
    }
    sentences.push(line.slice(from).trim());
  }
  return sentences.filter(Boolean);
}
