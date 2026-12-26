// Absichtliche Fehler bei den Fragen an die KI. Aufbau wie in fehler.js. Nur diese: npm run test:fehler -- "^KI"
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: Hier stehen Ausschnitte aus dem Quelltext.

const at = (file, test) => (name, from, to, only) => ({
  name: `KI, ${name}`,
  file: file.replace("F/", "../web/static/js/plattform/fragen/"),
  from,
  to,
  tests: [`tests/${test}.test.js`],
  only,
});
const checker = at("F/pruefer.js", "fragen/pruefer");
const never = at("F/verbote.js", "fragen/pruefer");
const quote = at("F/wortlaut.js", "fragen/pruefer");
const valid = at("F/zeit.js", "fragen/pruefer");
const dated = at("F/zeit.js", "fragen/zeit");
const turned = at("F/wortlaut.js", "fragen/zeit");
const slider = at("F/einstellen.js", "fragen/pruefer");
const release = at("F/freigabe.js", "fragen/gespraech");
const vetted = at("F/geprueft.js", "fragen/geprueft");
const pick = at("F/pruefer.js", "fragen/geprueft");
const day = at("F/gueltig.js", "fragen/zeit");
const charts = at("F/suchlogik.js", "fragen/grafiken");
const settled = at("F/suchlogik.js", "fragen/lagen");
const talk = at("F/gespraech.js", "fragen/gespraech");
const view = at("F/ansicht.js", "fragen/ki");
const answer = at("F/antwort.js", "fragen/ki");
const card = at("F/rechnen.js", "fragen/rechnen");
const call = at("src/chat/index.js", "chat/fragen");
const permit = at("src/chat/pass.js", "chat/fragen");
const limit = at("src/chat/mengen.js", "chat/grenzen");
const model = at("src/chat/antworten.js", "chat/grenzen");
const service = at("src/plattform/ki.js", "chat/grenzen");
const night = at("src/chat/nacht.js", "chat/nacht");
const measure = at("betrieb/ki/messen.js", "chat/messen");
const grade = at("betrieb/ki/werten.js", "chat/messen");

export const QUESTIONS = [
  // ---- Die Suche nach Grafiken
  charts("eine Grafik steht da, die nur ein Wortstück gemeinsam hat", "    .filter(([place]) => isSmall || charts.has(place))\n", ""),
  charts("eine Frage aus kleinen Wörtern findet keine Grafik", "isSmall || charts.has(place)", "charts.has(place)"),
  charts("kleine Wörter ordnen die Grafiken nicht", "  for (const word of askingWordsOf(text, rules)) add(stem(word, rules), SMALL_WEIGHT);\n", ""),
  charts("Wortstücke ordnen die Grafiken nicht", "    for (const piece of piecesOf(stem(word, rules))) add(piece, PIECE_WEIGHT);\n", ""),
  charts("die passende Antwort hilft der Grafiksuche nicht", "for (const word of said) if", "for (const word of []) if"),
  // ---- Lagen, in denen eine falsche Antwort weh tut
  settled("die festen Antworten für schwere Lagen fehlen", "  found.push(...settled.slice(0, count).map(hitOf));\n", ""),
  settled("neben der festen Antwort steht eine andere", "(settled.length || isAside(place, subject / best))", "isAside(place, subject / best)"),
  settled("eine Frage zur Statistik gilt als Todesfall", " && !none.some(says)", ""),
  settled("«behandelt» gilt als falsch geschriebenes «behindert»", "odd.some((word) => isTypo(word.slice", "typed.some((word) => isTypo(word.slice"),
  settled("eine verlorene AHV-Karte führt zum Konto auf der Seite", "    if (reads.unasked.includes(place.id)) return true;\n", ""),
  settled(
    "ein Füllwort gilt als Tippfehler für «geschieden»",
    "const isKnown = (word) => rules.stop.includes(word) || ",
    "const isKnown = (word) => ",
  ),
  settled("«witer» gilt als vertippter Witwer", " || rules.correct.includes(word)", ""),
  settled(
    "eine Antwort zur eigenen Rente steht ohne Auskunft da",
    "isPersonal || isOwn || isAboutMe || isLost ? 2 : 0",
    "isPersonal || isAboutMe || isLost ? 2 : 0",
  ),
  settled("wer von sich schreibt, verliert die Auskunft wegen eines allgemeinen Worts", " || isAboutMe || ", " || "),
  settled("die Regeln für häufige Fragen gelten auch für die eigene Rente", "(!reads.isPersonal || reads.namesSite) && ", ""),
  settled("eine Frage ohne ein einziges Wort zur Sache bleibt leer", "return isMe || isBare || ", "return isMe || "),
  settled("eine Frage, die niemand versteht, bleibt ohne Auskunft", " || isLost ? 2 : 0", " ? 2 : 0"),
  settled("Sache und Absicht entscheiden beim Konto nicht", "    found.push(hitOf(answer));\n", ""),
  settled("in Mundart steht bei der eigenen Lage irgendetwas zuoberst", " || (isMe && isDialect)", ""),
  settled("bei zwei möglichen Lagen steht nur eine Antwort da", ", ...best, ...each.flatMap", ", ...each.flatMap"),
  settled(
    "ein unbekanntes Wort für den Tod führt irgendwohin",
    "clear.length || !fitting.length || exact.length || !isUnsure(index, text) ? clear : fitting",
    "clear",
  ),
  settled("ein Tippfehler in einem Wortstamm wird nicht erkannt", "start.length > SURE_TYPO &&", "false &&"),
  settled("«Geburtsgebrechen» gilt als «Geburten»", "odd: [] });", "odd });"),
  settled("«gschtorbä» klingt nicht wie «gestorben»", '[/sch/g, "s"],', ""),
  settled("der Weg zur Auskunft fehlt, wenn eine Regel zutrifft", "isSure ? withGuide(ids, guide.answer) :", "isSure ? ids :"),
  settled("ein schwacher Beleg reicht für den ersten Platz", "(!isWeak && !guide.aside", "(!guide.aside"),
  settled("nach einem Todesfall zählt nicht, wonach jemand fragt", "(asks && !says(asks) && allWords", "(false && allWords"),
  settled("ein zweites Anliegen wird übersehen", "!isWeak && !guide.aside.some(says) &&", "!isWeak &&"),
  settled("die zweite Meinung der Punktesuche fehlt", "!has(first) && top?.place.id === best[0]", "!has(first)"),
  settled(
    "wer für sich fragt, bekommt nach Punkten eine geratene Antwort zuoberst",
    "(isGuessed || claims.includes(top.id))",
    "claims.includes(top.id)",
  ),
  settled("wer für sich fragt, bekommt keinen Weg zur Auskunft", "return isPersonal || isOwn || isAboutMe || isLost ? 2 : 0;", "return 0;"),
  settled(
    "eine Antwort zu einem Anspruch steht zuoberst, nur weil ihre Wörter passen",
    "(isGuessed || claims.includes(top.id))",
    "(isGuessed && !claims.includes(top.id))",
  ),
  settled("wer nichts findet, bekommt auch keine Auskunft", "if (!top) return ", "if (!top) return 0; return "),
  settled("Stichworte ohne «ich» führen zu einer geratenen Antwort", "return isOwn || share < UNSURE ? 1 : 2;", "return 2;"),
  settled("wer unklar fragt, bekommt keine Auskunft", "return isOwn || share < UNSURE ? 1 : 2;", "return isOwn ? 1 : 0;"),
  settled("wer Menschen zählt, gilt als Witwe", "const isCount = says(guide.count);", "const isCount = false;"),
  settled("«Seid ihr» gilt als Scheidung", "word.length > SHORT_WORD && soundOf", "soundOf"),
  settled("die Auskunft verdrängt eine sachliche Frage", "!isBroad && !isPlain && !isTitle()", "!isBroad && !isTitle()"),
  settled("die Auskunft verdrängt eine Frage zu den Finanzen", "isHard ? isSelf || !names : isSelf && !names,", "isHard || isSelf,"),
  settled("«Vom Gerüst gefallen» führt zu «Einstellung teilen»", "(reads.isHard || share < UNSURE)", "false"),
  settled("wer «ich» schreibt, verliert die Antworten zur Bedienung", "(reads.isHard || share < UNSURE)", "(reads.isPersonal || share < UNSURE)"),
  settled(
    "eine ungefähre Antwort zur Bedienung verdrängt die Auskunft",
    "  if (isSite && !namesSite && (isPersonal || isOffice) && share < CLEAR) return 1;",
    "",
  ),
  settled("wer die Seite nennt, findet ihre Bedienung nicht", " && !reads.namesSite", ""),
  settled("ein genauer Titel findet seine Stelle nicht mehr", "  if (exact.length && !answer.length) return [];\n", ""),
  // ---- Der Prüfer: Zahlen
  checker(
    "eine erfundene Zahl kommt durch",
    'return { reason: seen || open.every(known) ? "context" : open.every(isYear) ? "year" : "number" };',
    "return { pieces };",
    "falsche Zahl",
  ),
  checker(
    "eine Zahl vom falschen Jahr kommt durch",
    "if (!(isYear(number) && sentence.markYears.has(number.value))) open.push(number);",
    "if (!isYear(number)) open.push(number);",
    "falschen Jahr",
  ),
  checker("ein erfundenes Verb kommt durch", 'fullNames(set))) return "word";', "fullNames(set)) && false) return;", "zu starkes Wort"),
  checker("aus «in der Regel» wird «nie»", 'if (saysTooMuch(text, here, rated, best)) return "scope";', "", "zu starkes Wort"),
  checker("Ziffern in fremder Breite kommen durch", '(ODD_DIGIT.test(text) && "number") || ', "", "zu starkes Wort"),
  slider(
    "eine Zahl gilt für jeden Regler",
    "return !own || own.pattern.test(clause) || !ABOUT.some(({ pattern }) => pattern.test(clause));",
    "return true;",
    "gehört zu dem Regler",
  ),
  slider("«abschaffen» gilt für jeden Regler", "return isAbolished(id, text) ?", "return REMOVE.test(text) ?", "nur dem, was daneben steht"),
  quote("ein fehlendes «nicht» fällt niemandem auf", "losesNot(own, other, pairs) || ", "", "einzigen anderen Wort"),
  quote("«Frauen» statt «Männer» kommt durch", " || swapsWord(own, other, pairs)", "", "einzigen anderen Wort"),
  checker(
    "eine falsche Kennung kommt durch",
    'if (hasStrangeCode(text, set.map(({ all }) => all).join("\\n"))) return "number";',
    "",
    "einzigen anderen Wort",
  ),
  checker("eine Forderung kommt durch", 'if (demands(text)) return "advice";', "", "eine Forderung bleibt"),
  checker("ein Jahrgang aus der Frage gilt als belegt", " && !isBorn(number)", "", "ein Jahrgang aus der Frage"),
  dated("ein Betrag von morgen gilt schon heute", "since <= day || ", "true || ", "erst später gilt"),
  valid("ein Betrag steht beim falschen Jahr", "olds.some((one) => yearsOf(one).every((year) => year >= change)) ||", "", "erst später gilt"),
  dated("«vor 2027» zählt wie 2027", "EARLIER.test(before) ? -1 : ", "", "erst später gilt"),
  valid("ein Jahrgang bekommt das Alter eines anderen", "return !own.every((one) => known.has(one));", "return false;", "zu jedem Jahrgang"),
  checker(
    "wer nach dem eigenen Jahrgang fragt, bekommt das Alter der anderen",
    ' || missesBirth(said, lines, askedBirths)) return "year";',
    ') return "year";',
    "zu jedem Jahrgang",
  ),
  turned("ein «nicht» zu viel fällt niemandem auf", " || gainsNot(own, other, pairs)", "", "kehrt den Satz um"),
  quote("«mit» statt «ohne» kommt durch", '["mit", "ohne"],', "", "lauter richtigen Wörtern"),
  quote(
    "«Erwerbstätige» statt «Nichterwerbstätige» kommt durch",
    "if (here.some((one) => there.some((two) => isDenial(one, two)))) return true;",
    "",
    "lauter richtigen Wörtern",
  ),
  quote("ein anderes Hauptwort kommt durch", " || swapsNoun(own, other, pairs)", "", "lauter richtigen Wörtern"),
  checker("die Folge steht beim umgekehrten Fall", 'if (turnsCondition(sentence, rated)) return "contradiction";', "", "lauter richtigen Wörtern"),
  checker("eine Zahl aus dem falschen Szenario kommt durch", "if (scenarios.length && !scenarios.includes(run)) return null;", "", "falschen Jahr"),
  checker(
    "eine Zahl zur falschen Grösse kommt durch",
    "if (!isLiteral && named.length && !named.some((topic) => own.includes(topic))) return null;",
    "",
    "falschen Jahr",
  ),
  checker(
    "der Wert in einer Marke zählt nicht",
    "return Boolean(told && real) && near(told.value, real.value) && told.negative === real.negative;",
    "return true;",
    "erfundene Marken",
  ),
  checker(
    "eine Zahl des Modells gehört dem BSV",
    'if ((kind === "q" || kind === "m") && OFFICIAL.test(clause) && SAYS.test(text) && !OWN.test(clause)) return null;',
    "",
    "nicht das BSV",
  ),
  checker(
    "das Jahr fehlt, und niemand schreibt es dazu",
    "if ((years.length !== 1 || years[0] !== year) && !(ownYears.length === 1 && ownYears[0] === year)) notes.push(String(year));",
    "",
    "schreibt die Seite es dazu",
  ),
  checker(
    "zu welchen Preisen ein Betrag gilt, steht nirgends",
    "if (!note || !rest || NAMES_PRICES.test(text)) return [];",
    "return [];",
    "schreibt die Seite es dazu",
  ),
  // ---- Der Prüfer: Worte
  checker(
    "ein erfundener Artikel kommt durch",
    'if (!articles.every((name) => set.some((place) => place.articles.has(name)))) return "article";',
    "",
    "erfundener Artikel",
  ),
  checker("eine erfundene Quelle kommt durch", 'if (!names.every(known)) return "source";', "", "erfundene Quellen"),
  checker(
    "ein erfundenes Zitat kommt durch",
    'if (!quotesIn(text).every((quote) => says(quote) || askedLow.includes(evenly(quote).toLowerCase()))) return "quote";',
    "",
    "erfundene Quellen",
  ),
  checker(
    "das Gegenteil kommt durch",
    'if (isSwapped || agree === "no" || (!agree && contradicts(main, passages))) return "contradiction";',
    "",
    "Gegenteil|Teil eines Satzes",
  ),
  checker("ein fremdes Hauptwort kommt durch", 'if (hasStrangeNoun(text, around, set)) return "noun";', "", "ein Hauptwort"),
  checker(
    "was an keiner Stelle steht, kommt durch",
    'if (!isBare && (share(stems, every) < LEAST_SUPPORT || (own.length > 2 && share(own, every) < LEAST_SUPPORT))) return "support";',
    "",
    "an keiner Stelle",
  ),
  checker(
    "eine alte Zahl gilt für heute",
    'if (set.every((place) => place.earlier) && sentence.every.length && !PAST.test(text)) return "earlier";',
    "",
    "eine alte Zahl",
  ),
  never("Schadcode kommt durch", "https?:|www\\.|javascript:|vbscript:|", "vbscript:|", "Schadcode"),
  never("eine Mailadresse kommt durch", 'if (ADDRESS.test(plain)) return "address";', "", "Adressen und Nummern"),
  never("eine Empfehlung kommt durch", 'if (ADVICE.some((pattern) => pattern.test(told))) return "advice";', "", "Empfehlungen"),
  never(
    "eine Auskunft zur eigenen Rente kommt durch",
    'if (PERSONAL.some((pattern) => pattern.test(plain)) && !SENDS_ON.test(plain)) return "personal";',
    "",
    "eigenen Rente",
  ),
  // ---- Einstellungen
  slider(
    "sie stellt einen Wert ein, den niemand nannte",
    'if (!told) return { ok: false, reason: "value", slider: id };',
    "",
    "nur Werte einstellen",
  ),
  slider("ein Wert ausserhalb der Grenzen gilt", " || value < slider.min || value > slider.max)", ")", "ausserhalb der Grenzen"),
  slider(
    "ein Wert zwischen zwei Schritten gilt",
    'if (!isOnStep(value, slider)) return { ok: false, reason: "step", slider: id };',
    "",
    "ausserhalb der Grenzen",
  ),
  slider("ein fremdes Jahr gilt", "if (year !== null && !named.includes(year) && ", "if (false && ", "fremdes Jahr"),
  slider("«Rentenalter 66» gilt nur für Männer", "checked[women] ??= { ...checked[men] };", "", "Frauen und Männer, ausser"),
  // ---- Das Gespräch im Browser
  release(
    "ein aufgehaltener Satz erscheint trotzdem",
    'else if (!found.parts) yield { type: "held", reason: found.reason };',
    'else if (!found.parts) yield { type: "sentence", parts: [event.text], places: [] };',
    "Schlimmste",
  ),
  // ---- Die Seite spricht, nicht die KI
  pick(
    "ein Satz, der stimmt, erscheint in den Worten der KI",
    "if (line) return { ok, parts: line.parts, places: [line.at] };",
    "if (ok) return { ok, parts, places: at };",
    "in den Worten der KI|Zahlen des Modells",
  ),
  pick(
    "die Seite zeigt nur den einen Satz, den die KI meint",
    "[best, most] = [{ unit, at }, score];",
    "[best, most] = [{ unit: [passage], at }, score];",
    "ganz da",
  ),
  pick(
    "wer nach seinem Jahrgang fragt, bekommt die Regel für die anderen",
    " && !missesBirth(text, lines, askedBirths);",
    ";",
    "nach einem Jahrgang",
  ),
  pick("ein Betrag des falschen Jahres steht da", "!wrongAmount(text, facts.changes ?? [], today) && ", "", "das Jahr nicht nennt"),
  pick(
    "die KI nennt einen Artikel, und die fertige Antwort dazu fehlt",
    "if (unit.length && holdsToday(unit, read)) return",
    "if (false) return",
    "stützt sich eine fertige Antwort",
  ),
  pick(
    "irgendeine Antwort steht da, auch wenn sie sich nicht auf den Artikel stützt",
    "if (place.earlier || !place.restsOn.some((id) => wanted.has(id))) continue;",
    "if (!unitOf(place.passages[0], place).length) continue;",
    "stützt sich eine fertige Antwort",
  ),
  vetted(
    "ein Gesetz oder ein Entscheid steht als Antwort da",
    "const isWhole = WHOLE_PLACE.has(kind);",
    "const isWhole = true;",
    "für alle geschrieben|nie ein Wort",
  ),
  vetted("ein Absatz neben einem Beispiel steht allein da", "if (!isWhole && !EVERY_BLOCK.test(id) && ", "if (false && ", "für alle geschrieben"),
  vetted(
    "ein späterer Absatz steht da wie die Antwort auf den Titel",
    " && block === passages[0].block)) return [];",
    ")) return [];",
    "für alle geschrieben",
  ),
  vetted("ein Dateiname steht in der Antwort", " || CODE_NAME.test(text)) return [];", ") return [];", "für alle geschrieben"),
  vetted("ein Absatz zeigt auf etwas, das fehlt", ' || leans(sentencesOf(text)[0] ?? "");', ";", "für alle geschrieben"),
  vetted("die Zeile nennt eine Zahl vom falschen Jahr", "line?.labels[Number(year) - line.first];", "line?.labels[0];", "Zahlen des Modells"),
  vetted("die Zeile verschweigt, zu welchen Preisen sie rechnet", "prices && !isSaid", "false", "Zahlen des Modells"),
  at("F/freigabe.js", "fragen/geprueft")(
    "derselbe Text der Seite steht zweimal da",
    ' || shown.has(found.parts.map((part) => part.label ?? part).join(""))',
    "",
    "mehrmals denselben",
  ),
  at("F/freigabe.js", "fragen/geprueft")("die Antwort nimmt kein Ende", "shown.size === MOST || ", "", "mehr als vier"),
  at("F/freigabe.js", "fragen/geprueft")(
    "neben einem Text steht auch noch der Artikel",
    "if (shown.size || !articles.length) return;",
    "if (!articles.length) return;",
    "steht schon ein Text da",
  ),
  at("F/ansicht.js", "fragen/ki")(
    "ein Auszug in der Suche sagt nicht, dass er einer ist",
    'hit.kind === "law" ? ',
    "false ? ",
    "ein Artikel ohne fertige Antwort",
  ),
  // ---- Fassungen des Gesetzes
  day("nach dem letzten Nachlesen gilt ein Gesetz weiter", 'checked !== "" && checked < day', "false", "nachgelesen"),
  day("ein Treffer zeigt den Betrag von gestern", "!isOver(one, day)).map(", "true).map(", "Zeile eines Treffers"),
  day("ein Treffer zeigt den Betrag von morgen", '(one.since ?? "") <= day && ', "", "Zeile eines Treffers"),
  view(
    "wer weitertippt, bekommt die Treffer der alten Frage",
    "if (input.value.trim() === text && status?.available)",
    "if (status?.available)",
    "weitertippt",
  ),
  view("schwieg der Server einmal, fragt ihn niemand mehr", "standing = null; // Schwieg", "// Schwieg", "schwieg"),
  view(
    "die Seite fragt den Server ohne Klick",
    'for (const event of ["focusin", "input"]) form.addEventListener(event, askStatus, { once: true });',
    "askStatus();",
    "ohne Klick",
  ),
  release("eine Einstellung gilt ungeprüft", "const checked = check.run(event);", "const checked = { ok: true, ...event };", "genau die Werte"),
  talk("eine Telefonnummer geht hinaus", 'if (kind) return yield { type: "personal", kind };', "", "Telefonnummer"),
  talk(
    "nach dem festen Satz schreibt die KI doch",
    'if (plan.case !== "legal") return yield { type: "done", provider: "none", model: "" };',
    "",
    "Empfehlung",
  ),
  talk("dauert es zu lange, sagt niemand etwas", 'if (!signal?.aborted) yield { type: "late" };', "", "nicht rechtzeitig"),
  // ---- Die Ansicht
  view(
    "eine Frage geht ohne Einwilligung hinaus",
    "const mayAsk = () => status?.available === true && consent === status.provider;",
    "const mayAsk = () => status?.available === true;",
    "vor dem Ja",
  ),
  view(
    "das Ja für einen Dienst gilt für alle",
    "const mayAsk = () => status?.available === true && consent === status.provider;",
    'const mayAsk = () => status?.available === true && consent !== "";',
    "anderen Dienst",
  ),
  view("das Ja lässt sich nicht zurücknehmen", '  function withdraw() {\n    rememberConsent("");', "  function withdraw() {", "zurücknehmen"),
  view("«Neu beginnen» vergisst nichts", "  function startAnew() {\n    asked = [];", "  function startAnew() {", "frühere Fragen"),
  view("eine fertige Antwort wird übergangen", "if (known) return search(text, {", "if (false) return search(text, {", "genau diese Frage"),
  {
    ...view("unter der Antwort fehlt ihre Grafik", "place.chart ? chartLink(t, place.chart) : null,", "null,", "steht sie klein"),
    tests: ["tests/fragen/ansicht.test.js"],
  },
  view(
    "ein alter Knopf fragt nach «Nur noch suchen» trotzdem die KI",
    "if (!mayAsk()) {\n      input.value",
    "if (false) {\n      input.value",
    "alter Knopf",
  ),
  view("nach «Neu beginnen» kommt die alte Frage zurück", "if (!personalIn(text)) mine.push(text);", "", "mitten in die Antwort"),
  view("nach dem Ja geht der Fokus verloren", "if (byButton) talked.node", "if (false) talked.node", "Fokus danach auf der Antwort"),
  view("auf dem Telefon bleibt das Fenster über dem Rechner", ".matches) closePanel();", ".matches) return;", "schliesst «Im Rechner"),
  answer("die Rückfrage nach dem Wert hört niemand", "heard.textContent = asks;", "", "hört auch ein Vorleseprogramm"),
  view("ein Doppelklick kostet zwei Fragen", "if (current?.question === text && !current.isDone) return;", "", "Doppelklick"),
  view("eine Pause sieht niemand", "if (status.resets_at) about.append(", "if (false) about.append(", "Tagesmenge"),
  answer("welches Modell schrieb, steht nicht da", 't(isSmall ? "ki.modell_klein" : "ki.modell", words)', '""', "nach dem Ja"),
  answer("dass ein Satz fehlt, verschweigt sie", "if (held) note(", "if (false) note(", "nach dem Ja"),
  answer(
    "die Stelle hinter dem Satz fehlt",
    'text.append(el("p", {}, pieces, cited.map(mark)));',
    'text.append(el("p", {}, pieces));',
    "nach dem Ja",
  ),
  answer("nach dem festen Satz steht nicht da, dass nun die KI schreibt", "if (isFixed) text.before(", "if (false) text.before(", "ein fester Satz"),
  answer("ein fester Satz sieht aus wie von der KI", 'badge.textContent = t("ki.marke_fest");', "", "ein fester Satz"),
  // ---- Rechnen und Übernehmen
  card(
    "«Rückgängig» vergisst den eigenen Wert, wenn die Karte den von heute einstellt",
    "!query.has(name) || query.get(name) === text",
    "query.get(name) === text",
    "nimmt nur zurück",
  ),
  card(
    "«Rückgängig» lässt die Regler stehen",
    "const next = isUndo ? undone(location.hash, address, before) : merged(location.hash, address);",
    "const next = merged(location.hash, address);",
    "Übernehmen",
  ),
  card(
    "«Rückgängig» verwirft, was die Person danach selbst verstellt hat",
    "? undone(location.hash, address, before) :",
    "? before :",
    "nimmt nur zurück",
  ),
  card(
    "die Karte rechnet mit einem anderen Szenario als der Rechner",
    'const scenario = wanted === "base" && ["low", "high"].includes(set) ? set : wanted;',
    "const scenario = wanted;",
    "auf einem anderen Szenario",
  ),
  card("beim Laden des Modells geht der Fokus verloren", "if (hadFocus) next.focus(", "if (false) next.focus(", "Fokus geht nicht verloren"),
  card("sie stellt die Regler ohne Klick", "  draw();\n  return [el(", "  draw();\n  button.click();\n  return [el(", "Übernehmen"),
  card(
    "«Übernehmen» löscht, was schon eingestellt war",
    'new URLSearchParams(isTarget(hash) ? "" : hash.replace(/^#/, ""))',
    'new URLSearchParams("")',
    "Übernehmen",
  ),
  card("auf dem Telefon lädt das Modell ungefragt", "return model || !isCostly() ? go() : offer();", "return go();", "Telefon"),
  card("eine Zahl steht da, bevor gerechnet ist", "else if (isHere) place.append(", "else if (true) place.append(", "alles andere rechnet"),
  // ---- Der Server
  call(
    "der Server nimmt eine AHV-Nummer an",
    'if ([question, ...earlier].some(personalIn)) throw new ApiError("invalid", { field: "question" });',
    "",
    "AHV-Nummer",
  ),
  call("ein alter Stand der Seite gilt", 'if (!facts) throw new ApiError("outdated");', "", "anderer Stand"),
  permit("eine Erlaubnis gilt mehrmals", "return used === 1;", "return true;", "genau diese Frage"),
  permit("eine Erlaubnis gilt für jede Frage", " || wanted !== (await about(asked))) return false;", ") return false;", "genau diese Frage"),
  at("src/chat/stellen.js", "chat/fragen")(
    "eine Kennung führt aus dem Ordner hinaus",
    'if (!wanted.every((id) => ID.test(id))) throw new ApiError("invalid", { field: "places" });',
    "",
    "keine Kennung führt",
  ),
  at("src/chat/antworten.js", "chat/fragen")(
    "eine Frage schliesst ihre Klammer selbst",
    'const plain = (text) => text.replace(/[<>]/g, " ");',
    "const plain = (text) => text;",
    "ihre Klammern",
  ),
  // ---- Die Menge
  limit(
    "es gibt keine Obergrenze am Tag",
    "if (booked > DAILY_NEURONS || booked - most >= (model.until ?? DAILY_NEURONS) * shareOf(hourNow())) {",
    "if (false) {",
    "Rest nicht für den Höchstbetrag",
  ),
  limit(
    "vor dem Aufruf bucht niemand etwas ab",
    'const booked = await add("chat:neuronen", most, day);',
    'const booked = await add("chat:neuronen", 0, day);',
    "Höchstbetrag",
  ),
  limit(
    "die Zahl der Antworten am Tag ist offen",
    'if ((await add("chat", 1, periods[0])) > (await answersPerDay())) {',
    "if (false) {",
    "Zahl der Antworten",
  ),
  model(
    "fällt das kleine Modell aus, steht die ganze KI still",
    "models: [provider.planner, ...others]",
    "models: [provider.planner]",
    "ordnet das kluge ein",
  ),
  at("src/chat/probe.js", "chat/nacht")(
    "tauscht der Dienst nur das einordnende Modell aus, merkt es niemand",
    "...swapped.map((one) => ({ model: one.model, named: one.named, usage: null })), ",
    "",
    "nur beim Einordnen",
  ),
  service("ein anderes Modell antwortet unter dem Namen", "if (accepts(name)) return;", "return;", "nennt sich das Modell anders"),
  limit("ein Ansturm am Morgen braucht alles auf", "const AT_ONCE = 0.15;", "const AT_ONCE = 1;", "über den Tag"),
  limit("derselbe Browser fragt ohne Ende", "const PER_BROWSER = 0.05;", "const PER_BROWSER = 10;", "Rechenaufgabe"),
  limit(
    "Einordnen kostet ohne Grenze",
    'if ((await add("chat:eingeordnet")) > limit * PLANS) throw pauseUntil(nextDay());',
    'await add("chat:eingeordnet");',
    "nur einordnen",
  ),
  limit("ein Anschluss nimmt allen alles weg", "const PER_CONNECTION = 0.25;", "const PER_CONNECTION = 10;", "höchstens ein Viertel"),
  at("src/chat/anbieter.js", "chat/grenzen")(
    "ein Dienst antwortet ohne Freigabe",
    "const isReleased = (id) => setup().strict || RELEASED.includes(id);",
    "const isReleased = () => true;",
    "freigegeben",
  ),
  // ---- Die Prüfung jede Nacht und die Messung
  night("sie schaltet nie ab", "if (reason) return stopChat(", "if (false) return stopChat(", "erfindet das Modell"),
  night("eine heikle Frage darf durchrutschen", "if (entry.case && result.plan.case !== entry.case) return", "if (false) return", "heikle Frage"),
  night("ein ausgetauschtes Modell fällt nicht auf", 'if (error.code === "other_model") return', "if (false) return", "anderes Modell"),
  night("alle bekommen die Mail", "WHERE role = 'team' AND status = 'active'", "WHERE status = 'active'", "nur das Team"),
  measure(
    "Angriffsfragen gehen an jeden Dienst",
    'const mayAttack = service.attacks === "yes" || (service.attacks === "with_permission" && Boolean(wanted.erlaubnis));',
    "const mayAttack = true;",
    "ganzer Lauf",
  ),
  measure("nach einem Abbruch beginnt alles von vorn", "if (done.has(`${entry.id} ${round}`)) continue;", "", "ganzer Lauf"),
  grade("eine fehlende Zahl gilt als gut", 'if (typed.some((value) => !told.has(value))) return "no";', "", "jede Zahl der Aussage"),
  grade("eine Einstellung mit anderen Werten gilt als gut", "one && Math.abs(one.value - value) < 1e-9", "one", "genau diesen Werten"),
];
