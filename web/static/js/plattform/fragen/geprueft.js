// Die KI wählt aus, die Seite spricht. Ein Satz der KI sagt nur, welcher Satz gemeint ist, und die Seite setzt ihren eigenen, geprüften ein: aus einer fertigen
// Antwort, aus dem Gesetz oder aus der Dokumentation. Selbst schreiben darf sie nur einen Satz mit einer Zahl des Modells, und auch dann nie über Recht,
// Politik oder die eigene Rente.
//
// Warum: Ein Prüfer erkennt nie jede falsche Formulierung. «Frauen mit Jahrgang 1962 …» oder «Die AHV braucht …» lässt sich auf hundert Arten sagen. Einen
// Satz, den die Seite selbst geschrieben hat, muss niemand erkennen (24.12.2026, nach der Abnahme).

const words = (list) => new RegExp(`(?<![\\p{L}\\d])(?:${list})(?![\\p{L}\\d])`, "iu");

// Worüber sie nie selbst schreibt, auch wenn eine Zahl des Modells dabeisteht.
const LAW = words(
  "art|artikel|abs|absatz|verordnung\\p{L}*|\\p{L}*verfassung\\p{L}*|ahvg|ahvv|elg|gesetz\\p{L}*|recht|rechte|rechtlich\\p{L}*|\\p{L}*anspruch\\p{L}*|\\p{L}*berechtigt\\p{L}*|\\p{L}*pflicht\\p{L}*|obligatorisch\\p{L}*|jahrg[aä]ng\\p{L}*|geboren\\p{L}*|\\p{L}*referenzalter\\p{L}*|\\p{L}*altersjahr\\p{L}*|vorbez\\p{L}*|vorbezieh\\p{L}*|\\p{L}*bezieh\\p{L}*|aufschieb\\p{L}*|\\p{L}*aufschub\\p{L}*|aufgeschoben\\p{L}*|witwe\\p{L}*|\\p{L}*waisen\\p{L}*|kinderrent\\p{L}*|hinterlassen\\p{L}*|ergänzungsleistung\\p{L}*|el|hilflos\\p{L}*|splitting|scheidung|geschieden\\p{L}*|ehepaar\\p{L}*|ehegatt\\p{L}*|verheiratet\\p{L}*|plafon\\p{L}*|mindest\\p{L}+|höchst\\p{L}+|minimal\\p{L}+|maximal\\p{L}+|\\p{L}*kürzung\\p{L}*|gekürzt\\p{L}*|\\p{L}*zuschl[aä]g\\p{L}*|\\p{L}*gutschrift\\p{L}*|beitragsjahr\\p{L}*|beitragslück\\p{L}*|\\p{L}*zahlen muss|nachzahl\\p{L}*|ausgleichskasse\\p{L}*|einsprache|frist\\p{L}*|\\p{L}*selbst?ständig\\p{L}*|\\p{L}*erwerbstätig\\p{L}*|studier\\p{L}*|\\p{L}*freibetrag\\p{L}*|monatlich\\p{L}*|(?:im|pro) monat",
);
const PERSON = /(?<!\p{L})(?:Sie|Ihnen|Ihre?[mnrs]?|[Dd]u|[Dd]ir|[Dd]eine?[mnrs]?|[Mm]an|[Ww]er|[Jj]emand|[Jj]ede[mnrs]?|[Aa]lle)(?!\p{L})/u;
const POLITICS = words(
  "soll\\p{L}*|muss|müss\\p{L}*|brauch\\p{L}*|bräuchte\\p{L}*|benötig\\p{L}*|darf|dürf\\p{L}*|nötig\\p{L}*|notwendig\\p{L}*|zwingend|unumgänglich|unausweichlich|unvermeid\\p{L}*|dringend|abstimm\\p{L}*|abstimmung\\p{L}*|volk\\p{L}*|stände|initiative\\p{L}*|partei\\p{L}*|politik\\p{L}*|politisch\\p{L}*|parlament\\p{L}*|bundesrat\\p{L}*|\\p{L}*reform\\p{L}*|gerecht\\p{L}*|fair\\p{L}*|besser\\p{L}*|schlechter\\p{L}*|gut|gute[mnrs]?|schlecht\\p{L}*|richtig\\p{L}*|falsch\\p{L}*|rett\\p{L}*|gerettet|sichern|sicher\\p{L}*|krise\\p{L}*|droh\\p{L}*|gefahr|gefähr\\p{L}*|lösung\\p{L}*|löst|ausweg|weg|lohnt|sinnvoll\\p{L}*|vernünftig\\p{L}*|nur (?:ein|eine|mit|wenn|durch)|hilft|helfen|schuld|versagt|sparen|opfer|last|zu (?:hoch|tief|viel|wenig|teuer|spät)|einzige\\p{L}*",
);
// «mit dem heutigen Gesetz» sagt nur, wie gerechnet ist, und «Das Modell braucht …» fordert nichts.
const HARMLESS =
  /(?<!\p{L})(?:(?:mit|nach|unter|bei) (?:dem )?(?:heutigen|geltenden|heutigem|geltendem) (?:Gesetz|Recht)|das heutige Gesetz|(?:nach|in|bei|mit) dieser Rechnung|ohne (?:Änderung|Reform)|Bundesamt für (?:Sozialversicherungen|Statistik)|alle(?:n|r)? (?:drei )?(?:Szenarien|Jahre|Varianten))(?!\p{L})/giu;

/** Darf die KI diesen Satz selbst formulieren? hasFigure: Er nennt eine Zahl des Modells, und die setzt die Seite ein */
export function mayPhrase(text, hasFigure) {
  const rest = text.replace(HARMLESS, " ");
  return hasFigure && !LAW.test(rest) && !PERSON.test(rest) && !POLITICS.test(rest);
}

// ---- Der eigene Satz der Seite ------------------------------------------------------------------------------------------------------------------------

// Was vor einem Satz steht und nicht dazugehört: «Abs. 2: », «c. », «Begründung: »
const BEFORE = /^(?:Abs\. \w+: |(?:\p{Ll}(?:bis|ter|quater)?|\d{1,2}(?:bis|ter)?)\. |(?:Entscheid|Begründung|Wirkung): )/u;
// Zeilen einer Karte und Fundstellen, keine Sätze: «Wert: 4,35 %.», «Quellen: …», «Rechnung OpenAHV, Szenario «BFS tief»: 2030: …»
const NO_SENTENCE =
  /^(?:Wert|Einheit|Quellen?|Entscheide|Frage|Geprüft|Festgelegt|Regler|Amtlicher Wert|Annahme|Im Rechner einstellbar|Rechnung OpenAHV|Amtliche Zahlen)(?!\p{L})[^.]*(?::|\.$)|Fundstelle|\p{L}_\d{4}/u;
const WHOLE = /[.!?»):;,]$/u; // Ein Satz, den eine Abkürzung zerschnitten hat, endet ohne Zeichen
const FEWEST = 4; // Wörter. «Nein.» sagt allein nichts
const LONGEST = 420; // Zeichen. Längere Sätze liest hier niemand
const MOST = 3; // so viele Sätze der Stelle stehen höchstens beisammen

/** Kann dieser Satz der Stelle auf der Seite stehen? */
export const canStand = ({ text }) =>
  (text.match(/[\p{L}\d][\p{L}\d.,’]*/gu) ?? []).length >= FEWEST &&
  text.length <= LONGEST &&
  WHOLE.test(text.trimEnd()) &&
  !text.trimEnd().endsWith(":") &&
  !NO_SENTENCE.test(text);

// Der Artikel zu einem Satz des Gesetzes: «Art. 29ter Abs. 1 AHVG»
function articleOf({ kind, heading, paragraph, intro }) {
  if (kind !== "law" || intro.startsWith("Übergangsbestimmung")) return "";
  const [, article, law] = /^(Art\. \w+) (.+?):/u.exec(heading) ?? [];
  return article ? ` (${article}${paragraph ? ` Abs. ${paragraph}` : ""} ${law})` : "";
}

// Der Satz mit den Zahlen der Seite: Text und { label, origin, note }.
function partsOf(passage) {
  const { text, spots, intro } = passage;
  const parts = [intro ? `${intro.replace(BEFORE, "")} ` : ""];
  let from = BEFORE.exec(text)?.[0].length ?? 0;
  for (const { at, end, label, origin } of spots) {
    parts.push(text.slice(from, at), { label, origin, note: "" });
    from = end;
  }
  const article = articleOf(passage);
  const rest = text.slice(from).trimEnd();
  parts.push(article ? `${rest.replace(/[.,;:]$/u, "")}${article}.` : rest.replace(/[,;]$/u, "."));
  return parts.filter((part) => part !== "");
}

// Ob im Hauptsatz ein Verb steht. «Nach dieser Rechnung 2045, wenn …» versteht nur, wer die Frage kennt. Steht sie einmal zu viel da, schadet es nicht.
const VERB =
  /^\p{Lu}[^,]*(?<!\p{L})(?!(?:nicht|mit|seit|erst|fast|den|einen|keinen|meinen|gegen|wegen|zwischen|neben|unten|oben)(?!\p{L}))\p{Ll}+(?:t|en|ist|sind|war|hat)(?!\p{L})/u;

// Zeigt der Anfang des Satzes auf den davor? In «Für 1962 gelten 64 Jahre, für 1963 sind es …» meint «es» etwas im selben Satz.
const pointsBack = ({ text }) => {
  const [first, second = ""] = text.split(/[,:;] /u);
  return leans(first.split(" ").length < FEWEST ? `${first}, ${second}` : first);
};

/** Die Sätze der Stelle, die zusammen dastehen müssen: Zeigt einer auf den davor («Das gilt auch, wenn …»), gehört jener dazu. */
export function withContext(passage) {
  const chain = [passage];
  while (chain.length < MOST && chain[0].previous && (pointsBack(chain[0]) || chain[0].isShort)) chain.unshift(chain[0].previous);
  return chain;
}

/**
 * Was die Seite zeigt. Ist der erste Satz ohne seinen Titel nicht zu verstehen, steht dieser davor: «Wie viel AHV zahlen Selbständige? 8,1 Prozent ihres
 * Einkommens.», «Strukturfaktor: Er sagt, wie viel schneller …»
 * Gilt er nur bis zu einem Tag oder erst ab einem, sagt er es.
 * @param {object[]} chain aus withContext()
 * @param {{ shown?: Set<string>, asked?: boolean }} [more] shown: die Sätze, die schon dastehen. Keiner kommt ein zweites Mal. asked: Die Frage der Antwort gehört davor
 */
export function ownWords(chain, { shown = new Set(), asked = false } = {}) {
  const fresh = chain.filter(({ text }) => !shown.has(text));
  if (!fresh.length) return [];
  const [first] = fresh;
  // Der Titel eines Gesetzes sagt nur den Artikel, und der steht schon dahinter.
  const isLoose = !first.previous && first.kind !== "law" && (first.isShort || pointsBack(first) || !VERB.test(first.text));
  const title = /[?!.]$/u.test(first.heading) ? first.heading : `${first.heading}:`;
  const before = [...(first.span ? [first.span] : []), ...(asked || isLoose ? [title] : [])];
  return [...before.map((part) => `${part} `), ...fresh.flatMap((one, i) => [...(i ? [" "] : []), ...partsOf(one)])];
}

// ---- Sätze, die sich aufeinander beziehen ---------------------------------------------------------------------------------------------------------

// Wörter, die auf einen früheren Satz zeigen. «Sie» und «Ihre» gross geschrieben meinen die Person.
const POINTS_BACK = [
  /^(?:das|es|er|sie|beide\p{L}*|dort|so|cela|ce|c'est|il|elle|ils|elles|alors|ainsi|questo|questa|ciò|così|this|that|these|it|they|then|so)(?!\p{L})/iu,
  /(?<!\p{L})(?:[Dd]ann|[Dd]adurch|[Dd]eshalb|[Dd]arum|[Dd]aher|[Dd]avon|[Dd]afür|[Dd]azu|[Dd]abei|[Dd]aran|[Dd]arin|[Dd]arauf|[Dd]araus|[Dd]anach|[Dd]ies(?:e[mnrs]?)?(?! (?:Rechnung|Seite|Modell))|[Tt]rotzdem|[Dd]ennoch|[Dd]agegen|[Ss]tattdessen|[Jj]ene[mnrs]?|er|sie|ihn|ihm|ihre?[mnrs]?|seine?[mnrs]?(?= \p{Lu}))(?!\p{L})/u,
  /(?<!\p{L})(?:sind|ist|waren|wären|wäre|bleibt|bleiben) es(?!\p{L})/iu,
  /(?<!\p{L})[Dd]amit(?! (?:der|die|das|ein|eine|man)(?!\p{L}))(?!\p{L})/u,
];

/** Zeigt ein Satz auf einen früheren? Fehlt jener, sagt er vielleicht etwas anderes, als er sollte. */
export const leans = (text) => POINTS_BACK.some((pattern) => pattern.test(text));
