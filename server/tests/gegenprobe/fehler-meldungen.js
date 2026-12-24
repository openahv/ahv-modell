// Absichtliche Fehler bei Hilfe, Meldungen und Verwaltung. Aufbau wie in fehler.js. Zu jedem Muss aus dem Abnahmeplan steht hier mindestens einer.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: Hier stehen Ausschnitte aus dem Quelltext.

const server = (tests) => (name, file, from, to, only) => ({ name: `Meldung: ${name}`, file: `src/${file}.js`, from, to, tests: [tests], only });
const page = (tests) => (name, file, from, to, only) => ({
  name: `Hilfe: ${name}`,
  file: `../web/static/js/plattform/${file}.js`,
  from,
  to,
  tests: [tests],
  only,
});
const send = server("tests/meldungen/senden.test.js");
const talk = server("tests/meldungen/gespraech.test.js");
const cases = server("tests/meldungen/faelle.test.js");
const alone = server("tests/meldungen/aufgaben.test.js");
const admin = server("tests/verwaltung/verwaltung.test.js");
const help = page("tests/browser/hilfe.test.js");
const team = page("tests/browser/verwaltung.test.js");

export const REPORTS = [
  // ---- Senden und lesen
  send(
    "ein falscher Schlüssel öffnet sie",
    "meldungen/zugang",
    "code = ? AND (secret_hash = ? OR",
    "code = ? AND (secret_hash <> ? OR",
    "falschem Schlüssel",
  ),
  send(
    "nochmals gesendet entstehen zwei",
    "meldungen/eingang",
    "    client_key: body.client_key,\n",
    "    client_key: random.id(),\n",
    "nochmals gesendet",
  ),
  send("eine AHV-Nummer kommt durch", "meldungen/eingang", "if (hasAhvNumber(", "if (false && hasAhvNumber(", "AHV-Nummer"),
  send("die Notbremse hält auch Dringendes auf", "meldungen/eingang", "if (FOR_ALL_TO_READ.has(kind) && !", "if (!", "Notbremse"),
  talk(
    "zurückgezogen steht sie nicht in der Löschliste",
    "meldungen/gespraech",
    '  await rememberGone(row.id, "erased");\n',
    "",
    "zurückziehen löscht",
  ),
  talk("ein Beleg lässt sich jederzeit zurückziehen", "meldungen/gespraech", "if (LEGAL.has(row.kind) &&", "if (false &&", "Beleg lässt sich nicht"),
  // ---- Fälle und Entscheide
  cases(
    "gleiche Meldungen sind viele Fälle",
    "meldungen/zugang",
    "return words === null ? group :",
    "return words === null ? null :",
    "hundert Meldungen",
  ),
  cases(
    "die Antwort trägt einen Namen",
    "meldungen/gespraech",
    "viewOf(row, (await messagesOf([row.id])).get(row.id), await shiftFor(row))",
    "({ ...viewOf(row, (await messagesOf([row.id])).get(row.id), await shiftFor(row)), decided_by: row.decided_by })",
    "nur die genannten",
  ),
  cases("Ungelesenes schliesst mit", "meldungen/entscheide", "updated_at <= seen && (codes", "true && (codes", "nach dem Nachsehen"),
  cases("eine Nachricht geht unter", "meldungen/entscheide", "        unchanged(rows),\n", "", "zwischen dem Nachsehen"),
  cases("über Eigenes entscheiden", "meldungen/entscheide", "[row.member_id, row.not_by].includes(by.id)", "false", "eigene Meldung"),
  cases(
    "abschliessen ohne einen Satz",
    "meldungen/entscheide",
    '    if (!textOf(decision) && wantsAnswer(rows)) throw invalid("message");\n    const version',
    "    const version",
    "immer einen Satz",
  ),
  cases(
    "eine Sicherheitslücke geht an GitHub",
    "meldungen/entscheide",
    '    if (!rows.every(({ kind }) => FOR_ALL_TO_READ.has(kind))) throw invalid("number");',
    "",
    "nie an GitHub",
  ),
  cases(
    "Kontakt ohne Eintrag im Protokoll",
    "meldungen/entscheide",
    '  await db.batch([audit(by, "ticket.show_contact", `meldung:${code}`, PURPOSES[purpose])]);\n',
    "",
    "Kontaktangaben",
  ),
  cases("Kontakt ohne Grund", "verwaltung/index", "const contact = query.contact && (await", "const contact = (await", "Kontaktangaben"),
  cases(
    "in den Ferien ruht auch Dringendes",
    "meldungen/faelle",
    "due_at: URGENT.has(row.kind) ? row.due_at : shift(row.due_at)",
    "due_at: shift(row.due_at)",
    "in den Ferien",
  ),
  cases("zwei halten denselben Fall", "meldungen/entscheide", "over,\n      heldSince(),", "true,\n      heldSince(),", "zwei Personen"),
  cases(
    "eine neue Meldung lässt sich nicht zu Bekanntem an derselben Stelle legen",
    "meldungen/entscheide",
    "(!waits && (target.case_key",
    "((target.case_key",
    "zusammenlegen",
  ),
  // ---- Von selbst
  alone("Dringendes meldet sich nie", "meldungen/aufgaben", "  await tell(fresh, 1, await onDuty());\n", "", "nach fünf Minuten"),
  alone("die Vertretung erfährt nichts", "meldungen/aufgaben", "  await tell(late, 2, await dutyAndDeputy());\n", "", "sechs Stunden"),
  alone("ein Ansturm füllt das Postfach", "meldungen/aufgaben", '      await count("alarm", { member });\n', "", "Ansturm"),
  alone(
    "die Mail-Adresse bleibt",
    "meldungen/aufgaben",
    "reply_email IS NOT NULL AND closed_at < ?",
    "reply_email IS NOT NULL AND closed_at < '' AND ? <> ''",
    "dreissig Tagen",
  ),
  alone("der Text bleibt", "meldungen/aufgaben", "UPDATE ticket SET body = NULL, context", "UPDATE ticket SET context", "dreissig Tagen"),
  alone("eine Frage wartet ewig", "meldungen/aufgaben", "forgetOld(), closeUnanswered(), ", "forgetOld(), ", "vierzehn Tagen"),
  alone(
    "GitHub jede Stunde",
    "meldungen/aufgaben",
    '    giveBack = await count("issues", { all: true });\n',
    "    giveBack = () => {};\n",
    "höchstens einmal",
  ),
  // ---- Verwaltung auf dem Server
  admin(
    "die Anmeldung lässt sich hier öffnen",
    "verwaltung/stand",
    'if (path.name === "sign_in" && body.on)',
    "if (false)",
    "schliessen, aber nicht öffnen",
  ),
  admin("ein Schalter ohne Grund", "verwaltung/stand", "if (!reason) throw", "if (false) throw", "ohne Grund"),
  admin("Überfälliges fällt nicht auf", "verwaltung/stand", 'return good > since(run) ? "ok" : "overdue";', 'return "ok";', "was ausblieb"),
  admin("eine Einstellung nimmt alles", "verwaltung/einstellungen", "if (!(await SETTINGS[name].fits(value)))", "if (false)", "nimmt nur"),
  admin("jede Stunde eine Mail zur selben Menge", "verwaltung/aufgaben", "AND at > ?", "AND at > ? AND 1 = 0", "ab 80 Prozent"),
  // ---- Fenster «Hilfe»
  help(
    "Entferntes geht trotzdem mit",
    "hilfe/formular",
    "for (const row of rows.filter(isShown)) row.put(ticket);",
    "for (const row of rows) row.put(ticket);",
    "jede Zeile",
  ),
  help("etwas geht mit, das nicht dasteht", "hilfe/anhang", "model || knowledge ? part(", "false ? part(", "Antwort der KI"),
  help("nochmals gesendet ist es eine zweite", "hilfe/formular", "client_key: key,", "client_key: newId(),", "Server"),
  help("ohne Server ist der Text weg", "hilfe/formular", '      send.textContent = t("senden.nochmals");\n', '      body.value = "";\n', "Server"),
  // ---- Seite «Verwaltung»
  team("eine offene Klammer geht hinaus", "verwaltung/antworten", "if (hasGap(text)) {", "if (false) {", "offene Klammer"),
  team("die Vorlage löscht eigene Worte", "verwaltung/antworten", "own && own !== inserted ?", "false ?", "löscht nie"),
  team(
    "der Haken zählt nicht",
    "verwaltung/fall-meldung",
    "seen: found.details.seen, codes: [...picked] }",
    "seen: found.details.seen }",
    "Haken wegnimmt",
  ),
  team(
    "ein fremder offener Fall lässt sich entscheiden",
    "verwaltung/fall-meldung",
    'if (error.code === "conflict") return false;',
    'if (error.code === "conflict") return true;',
    "sieht man wer",
  ),
  team(
    "ein Satz aus der Meldung wird öffentlich",
    "verwaltung/antworten",
    'return words ? t("github.zitat", { worte: words }) : null;',
    "return null;",
    "eigenen Worten|eigener Satz",
  ),
  team("eine Mail-Adresse wird öffentlich", "verwaltung/antworten", "if (hasContact(text)) return", "if (false) return", "eigener Satz"),
  team(
    "stille Zeitpläne sehen aus wie viele Fehler",
    "verwaltung/schalter",
    'jobs.length > 0 && jobs.every(({ state }) => state === "overdue")',
    "false",
    "Zeitpläne still",
  ),
  team("sperren ohne Grund", "verwaltung/finden", 'if (!reason.value.trim()) return problem(t("person.grund_fehlt"));', "", "jemanden sperren"),

  // ---- Was drei Leser gefunden haben
  cases(
    "ab der einundfünfzigsten schliesst mit, was niemand sah",
    "meldungen/entscheide",
    "(codes === null ? place < MOST : codes.includes(code))",
    "(codes === null || codes.includes(code))",
    "mehr als fünfzig",
  ),
  cases(
    "eine Drohung versteckt sich hinter einer harmlosen Meldung",
    "meldungen/faelle",
    "ORDER BY kind IN (SELECT value FROM json_each(?)) DESC, created_at, id) AS place",
    "ORDER BY ? IS NULL, created_at, id) AS place",
    "versteckt sich nie",
  ),
  cases("Zurückziehen hebelt den Schutz aus", "meldungen/entscheide", "NULL, '' WHERE ? <> (", "NULL, '' WHERE 0 AND ? <> (", "genau dann zurück"),
  cases(
    "nach einer Nachfrage ist der Beleg weg",
    "meldungen/entscheide",
    "WHEN result = 'hidden' AND ?3 IS NOT 'kept' THEN result WHEN",
    "WHEN",
    "nach dem Verbergen",
  ),
  cases(
    "wer gemeldet ist, erfährt von wem",
    "meldungen/entscheide",
    'if (isAbout(row, by)) throw new ApiError("not_allowed");',
    "",
    "selbst gemeldet",
  ),
  cases(
    "der Name aus der Adresse steht in der Datenbank",
    "meldungen/eingang",
    'return { subject: "person", group',
    "return { subject, group",
    "nur die zufällige",
  ),
  alone(
    "eine neue Drohung in einem offenen Fall weckt niemanden",
    "meldungen/aufgaben",
    "min(iif(urgent = 1, alarms, NULL))",
    "max(alarms)",
    "neue Drohung",
  ),
  alone(
    "nach dem fertigen Eintrag springt der Fall immer zurück",
    "meldungen/aufgaben",
    "state = 'in_progress', issue_closed = 1, due_at",
    "state = 'in_progress', due_at",
    "danach zurück",
  ),
  help(
    "ein anderer Weg löscht den angefangenen Text",
    "hilfe/gemerkt",
    "a.what === b.what && a.spot === b.spot &&",
    "a.what !== null &&",
    "zwischendurch etwas anderes",
  ),
  help(
    "es geht hinaus, bevor alles dasteht",
    "hilfe/formular",
    "    if (loading) {\n      // Gesendet",
    "    if (loading === 0) {\n      // Gesendet",
    "schneller ist",
  ),
  team(
    "eine neue Meldung bekommt die Antwort mit",
    "verwaltung/fall-meldung",
    "before && codes.length > 1 ? codes.filter((one) => picked.has(one)) : codes",
    "codes",
    "kommt beim Schreiben",
  ),
  team("vom Gerät geht alles ins öffentliche GitHub", "verwaltung/antworten", "isOwnDevice(context.device) &&", "context.device &&", "vom Gerät nur"),
  send(
    "eine Lücke läuft als falsche Zahl weiter",
    "meldungen/eingang",
    "if (!replaced && !isSameBesidesText(first, row))",
    "if (false)",
    "eigene Meldung",
  ),
  cases("zu einem Fall stehen zwei Zeilen öffentlich", "meldungen/entscheide", "OPEN.has(rows[0].state) && [", "false && [", "höchstens eine Zeile"),
  cases(
    "öffentlich steht weiter «behoben»",
    "meldungen/entscheide",
    "WHEN ?5 IS NULL THEN coalesce(?3, result) END",
    "ELSE coalesce(?3, result) END",
    "steht es öffentlich als bekannt",
  ),
  team("eine Rückfrage schliesst den Fall", "verwaltung/antworten", 'draftOf(ref).set("after", value);', "", "bleibt eine Rückfrage"),
  team("wer den Fall übernahm, steht nirgends", "verwaltung/fall-meldung", "holder === null || holder === member.id", "true", "steht da, wer"),
  team(
    "ein Satz aus einer Meldung ohne Haken wird öffentlich",
    "verwaltung/antworten",
    "publicProblem(t, outcome, details.reports)",
    "publicProblem(t, outcome, [])",
    "ohne Haken geht kein Satz",
  ),
  team("vor den Ferien rutscht alles nach hinten", "verwaltung/schalter", "if (!from.value !== !until.value)", "if (false)", "Dienst, Ferien"),
  cases("Ferien ohne Anfang", "verwaltung/einstellungen", "from <= due.slice(0, 10) && ", "", "vor den Ferien fällig"),
];
