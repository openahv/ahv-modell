// Absichtliche Fehler bei Fassungen: einreichen, entscheiden, Ergebnis ablegen, öffentlich lesen, Los, Abgleich. Aufbau wie in fehler.js.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: Hier stehen Ausschnitte aus dem Quelltext.

const script = (path, test) => (name, from, to, only) => ({
  name: `Fassungen: ${name}`,
  file: path,
  from,
  to,
  tests: [`tests/vorschlaege/${test}.test.js`],
  only,
});
const submit = script("src/oeffentlich/einreichen.js", "fassungen");
const decide = script("src/oeffentlich/entscheide.js", "fassungen");
const editions = script("src/oeffentlich/fassungen.js", "fassungen");
const input = script("src/oeffentlich/grundlage.js", "fassungen");
const queue = script("src/oeffentlich/reihe.js", "fassungen");
const store = script("src/ergebnisse/index.js", "ablegen");
const read = script("src/oeffentlich/lesen.js", "lesen");
const notes = (name, from, to, only) => ({
  ...script("src/oeffentlich/lesen.js", "lesen")(name, from, to, only),
  tests: ["tests/grafiken/geheim.test.js"],
});
const link = script("src/oeffentlich/link.js", "link");
const allowed = script("src/oeffentlich/einreichen.js", "link");
const side = script("../web/static/js/plattform/vorschlaege/vergleich.js", "liste");
const single = script("../web/static/js/plattform/vorschlaege/vorschlag.js", "vorschlag");
const onward = script("../web/static/js/plattform/vorschlaege/weiterrechnen.js", "weiterrechnen");
const answers = script("../web/static/js/plattform/vorschlaege/antworten.js", "vorschlag");
const preview = script("src/oeffentlich/seiten.js", "lesen");
const compare = script("../web/static/js/plattform/vorschlaege/abgleich.js", "abgleich");
const approval = script("../web/static/js/plattform/vorschlaege/freigabe.js", "freigabe");
const form = script("../web/static/js/plattform/vorschlaege/einreichen.js", "einreichen");

// Nicht hier, weil zwei Stellen dasselbe verhindern und die zweite allein genügt: veralteter Stand, sofort erscheinen, altes Fenster, Eigenes entscheiden
// und Eigenes ablegen fängt auch die Datenbank ab, und das Formular setzt die Wahl der Organisation beim Zeichnen nochmals zurück.
export const EDITIONS = [
  // ---- Einreichen
  submit("fremde Dokumente lassen sich einreichen", 'if (draft?.ownerId !== member.id) throw new ApiError("not_found");', "", "fremdes Dokument"),
  submit("das Team veröffentlicht selbst", 'if (member.role === "team") throw new ApiError("not_allowed"); // W-50', "", "im Team ist"),
  submit(
    "ohne Antwort zu den Interessen erscheint es",
    'if (author.interests === null) throw new ApiError("interests_missing", { field: "interests" });',
    "",
    "Interessen erscheint nichts",
  ),
  submit(
    "jemand spricht für eine Organisation, die es nicht bestätigt hat",
    'if (body.on_behalf && !author.speaksFor) throw new ApiError("invalid", { field: "on_behalf" });',
    "",
    "fassungen|Interessen|bestätigt|Stimme",
  ),
  submit("unmögliche Werte gehen durch", "if (wrong) throw", "if (false) throw", "Fälschungen"),
  submit("eine verlorene Antwort gibt zwei Fassungen", "isSame(newest, wanted)", "false", "verlorene Antwort"),
  submit(
    "nach dem Zurückziehen fehlt der Eintrag in der Löschliste",
    'if (after.published_at !== null) await rememberGone(id, "withdrawn");',
    "",
    "zurückziehen",
  ),
  submit("der alte geheime Link gilt nach dem Erneuern weiter", "(renew ? null : shareToken)", "shareToken", "geheime Link"),
  notes("Notizen zu Folien stehen im geheimen Link", "forOthers(row.kind, JSON.parse(row.draft))", "JSON.parse(row.draft)", "geheime Link zeigt"),
  // ---- Entscheiden
  decide("freigeben geht ohne Ergebnis", 'throw new ApiError("result_missing");', "null;", "erst mit Ergebnis|früheren Stand"),
  decide(
    "freigeben geht mit dem Ergebnis eines alten Modells",
    'number = ? AND model_fingerprint = ?",\n        document_id,\n        number,\n        model.fingerprint,',
    'number = ?",\n        document_id,\n        number,',
    "früheren Stand",
  ),
  decide(
    "neue Personen lassen sich vorziehen",
    'if ((await (await placesOfNew())(edition.owner_id)) !== null) throw new ApiError("too_many");',
    "",
    "neue Personen",
  ),
  decide("die Seite selbst gibt frei", 'if (by === "system" && decision.decision !== "hide") throw new ApiError("not_allowed");', "", "Seite selbst"),
  decide("verborgen steht nicht in der Löschliste", '    await rememberGone(edition.document_id, "hidden");\n', "", "verbergen"),
  decide("wieder gezeigt bleibt in der Löschliste", '    await forgetGone(edition.document_id, "hidden");\n', "", "verbergen"),
  decide("ablehnen geht ohne Regel", 'if (!rule) throw new ApiError("invalid", { field: "rule" });', "", "."),
  decide("die Mail zum vorläufigen Verbergen nennt einen Entscheid", 'by === "system" ? tell("edition_paused", edition) : ', "", "."),
  // ---- Was die Person erfährt
  editions("ein neuer Titel erscheint ungelesen", 'if (last.title !== wanted.title) reasons.push("title");', "", "sonst neu"),
  editions("neue Zahlen erscheinen ungelesen", 'if (last.basis !== wanted.basis) reasons.push("numbers");', "", "sonst neu"),
  editions("nach einem Verbergen erscheint Neues sofort", 'if (refused) reasons.push("after_decision");\n  else if', "if", "nach einem Ablehnen"),
  editions("eine dringende Meldung hält nichts auf", 'reasons.push("open_report");', "null;", "dringenden Meldung"),
  editions("gegen das vorläufige Verbergen steht eine Einspruchsfrist", ' && row.decided_by !== "system"', "", "Seite selbst"),
  input(
    "eine Marke in der Zusammenfassung zählt nicht",
    "marksIn(JSON.stringify(content), summary)",
    "marksIn(JSON.stringify(content))",
    "Marke in der",
  ),
  input(
    "Zahlen in fremden Feldern gehen durch",
    "isObject(value) && Object.keys(value).every((key) => keys.includes(key))",
    "isObject(value)",
    "Fälschungen",
  ),
  input("Werte ausserhalb des Bereichs gehen durch", "isNumber(value) && value >= low && value <= high", "isNumber(value)", "Fälschungen"),
  queue(
    "wer später kommt, ist zuerst dran",
    "ORDER BY min(e.submitted_at), d.owner_id",
    "ORDER BY max(e.submitted_at) DESC, d.owner_id",
    "neue Personen",
  ),
  // ---- Ergebnis ablegen
  store(
    "ein neuer Commit macht alle Ergebnisse alt",
    "const fingerprints = await todaysFingerprints();",
    'const fingerprints = [(await siteModel()).commit, (await siteModel("chart")).commit];',
    "gleiches Modell",
  ),
  store("der Browser bestimmt, welcher Commit dasteht", "JSON.stringify(one && { ...one, model })", "JSON.stringify(one)", "glaubt der Server"),
  store(
    "ein Browser mit einer alten Seite legt ab",
    'if (model_fingerprint !== model.fingerprint) throw new ApiError("outdated");',
    "",
    "nicht zur Seite",
  ),
  store("Zahlen einer andern Einstellung gehen durch", 'if (basis !== edition.basis) throw new ApiError("conflict");', "", "nicht zur Seite"),
  store("ohne Eichung geht es auch", "if (!(await isCalibrated(calibration)))", "if (false)", "nicht zur Seite"),
  store("eine andere Zahl ersetzt die alte still", 'if (!isSame) throw new ApiError("conflict");', "", "dasselbe nochmals"),
  store("eine Berichtigung braucht keinen Grund", 'if (!reason) throw new ApiError("invalid", { field: "correction" });', "", "dasselbe nochmals"),
  store(
    "eine Berichtigung steht nicht im Protokoll",
    'audit(member, "result.correct", objectOf(edition), ',
    'audit(member, "result.x", objectOf(edition), ',
    "dasselbe nochmals",
  ),
  store(
    "wer mitgerechnete Zahlen ablegt, steht nicht im Protokoll",
    "AND ? IN (r.number, r.copied_from)",
    "AND ? = r.number",
    "im Protokoll steht zu jeder Fassung",
  ),
  store("neu gerechnet sieht aus wie zum ersten Mal", "'neu ', '')", "'', '')", "im Protokoll steht zu jeder Fassung"),
  // ---- Öffentlich lesen
  read(
    "die Liste zeigt auch alte Fassungen",
    "FROM visible_edition v WHERE v.is_current = 1 AND v.kind = ? ORDER BY v.code`",
    "FROM visible_edition v WHERE v.kind = ? ORDER BY v.code`",
    "dieselbe Reihenfolge|neu ist ein Vorschlag",
  ),
  read("Verborgenes ist einfach weg", 'if (closed) return { state: "hidden", kind: closed.kind, rule: closed.rule };', "", "Lebenslauf"),
  read("Gelöschtes gibt es angeblich nie", '  return erased ? { state: "gone"', '  return false ? { state: "gone"', "Lebenslauf"),
  read(
    "eine Person mit vielen Vorschlägen hat viele Plätze",
    "const personOf = (row) => `person:${row.handle ?? row.author_name}`;",
    "const personOf = (row) => `person:${row.code}`;",
    "Platz|fair",
  ),
  read("ein Verband hat so viele Plätze wie Personen", "    if (!row.author_speaks_for) continue;", "    continue;", "Platz|fair"),
  read("das Los bevorzugt den Anfang des Alphabets", "await hash(`${lot}:${name}`)", "`${name}`", "fair|Los"),
  read("die Losnummer fehlt in der Antwort", "query.lot ?? random.int(1, LOTS)", "1", "Liste"),
  read(
    "das neue Ergebnis ersetzt jenes von der Freigabe",
    "rows.find(({ computed_at }) => computed_at <= published_at) ?? rows.at(-1)",
    "rows[0]",
    "altes und neues",
  ),
  read("gleiche Zahlen gelten als neues Ergebnis", "!sameNumbers(result, today)", "true", "altes und neues"),
  read("ein Name mit Link auf ein privates Profil", 'open.has(row.handle) ? row.handle : ""', "row.handle", "Profil"),
  read(
    "eine abgelaufene Bestätigung gilt noch",
    "verified_until: isOver(row) ? row.expires_at : null,\n});",
    "verified_until: null,\n});",
    "abgelaufen",
  ),
  preview("beim Teilen fehlt, dass es nicht von OpenAHV ist", ", nicht von OpenAHV. ", ". ", "beim Teilen"),
  preview("beim Teilen beginnt der Titel nicht mit der Person", "Vorschlag von ${name}: ${title}", "${title}", "beim Teilen"),
  preview(
    "Verborgenes verrät beim Teilen den Titel",
    'if (found.state === "hidden") return CLOSED;',
    'if (found.state === "hidden") return { ...CLOSED, title: "Beispielperson" };',
    "beim Teilen",
  ),
  read(
    "eine gestrichene Zusammenfassung bleibt öffentlich",
    "content: shownContent(row),",
    "content: JSON.parse(row.content),",
    "erst beim Einreichen kürzt",
  ),
  read("ein neues Komma macht einen Vorschlag wieder neu", "row.first_published_at >= since", "true", "neu ist ein Vorschlag"),
  decide("vorläufig Verborgenes bleibt für immer vorläufig", 'edition.decided_by === "system" && by !== "system"', "false", "endgültig"),
  decide(
    "zwei verbergen endgültig, und beides steht im Protokoll",
    " AND decided_by IS ?) THEN",
    " AND coalesce(?, 1) IS NOT NULL) THEN",
    "endgültig",
  ),
  decide(
    "der endgültige Entscheid lässt eine neuere Fassung stehen",
    "document_id = ? AND state = 'public')`",
    "document_id = ? AND state = 'none')`",
    "auch sie",
  ),
  // ---- Der geheime Link
  allowed("ein gesperrter Stand bekommt sofort wieder einen Link", 'if (on && (await linkOf(id)).state === "barred")', "if (false)", "."),
  link("zurückgeändert zeigt ein neuer Link wieder den gesperrten Text", " || (await barOn(row))) return null;", ") return null;", "geht zu"),
  link(
    "eine Kopie in einem neuen Dokument umgeht die Sperre",
    "WHERE o.owner_id = (SELECT owner_id FROM document WHERE id = ?)",
    "WHERE o.id = ?",
    "geht zu",
  ),
  link("ein Komma macht aus dem gesperrten Text einen neuen", 'value.toLowerCase().replace(/[\\s\\p{P}\\p{S}]+/gu, "")', "value", "geht zu"),
  link("nach einem Entscheid des Teams bleibt der alte Link offen", '["UPDATE document SET share_token = NULL WHERE id = ?", id],', "", "."),
  link("jeder Grund schliesst den Link", "if (!RULES.includes(rule)) return [];", "", "anderen Grund"),
  link("der Entwurf von heute ist nicht gesperrt", "[...rows, draft].map(sealOf)", "rows.map(sealOf)", "."),
  link(
    "wieder gezeigt, und der Stand bleibt gesperrt",
    "document_id = ? AND because = 'hidden'\"",
    "document_id = ? AND because = 'keiner'\"",
    "zeigt das Team",
  ),
  link(
    "doch freigegeben, und der Stand bleibt gesperrt",
    "WHERE seal = ? AND document_id IN",
    "WHERE seal = 'x' || ? AND document_id IN",
    "zeigt das Team",
  ),
  link("eine abgelaufene Bestätigung hält den Link bis in die Nacht offen", "row.verified_to <= clock.now()", "false", "abgelaufene"),
  // ---- Im Browser
  approval(
    "eine getippte Zahl in einer Antwort fällt nicht auf",
    "partsToMark(host)) markTyped",
    'partsToMark(host.querySelector(".r-words"))) markTyped',
    "überall umrandet",
  ),
  compare(
    "ein Unterschied fällt nicht auf",
    "if (!isNear(here, stored, tolerance)) return { quantity, year",
    "if (false) return { quantity, year",
    "nur die Karte",
  ),
  compare("ohne gemeinsame Reihe heisst es «gleich»", "if (!compared) throw", "if (false) throw", "ohne gemeinsame"),
  compare("er vergleicht verschobene Jahre", "own[index + shift]", "own[index]", "andern Jahr"),
  compare("eine falsche Karte fällt beim Weiterrechnen nicht auf", "if (!card || !ON_CARD[name]) continue;", "continue;", "nur die Karte"),
  compare("er vergleicht immer mit dem mittleren Verlauf", "runs[scenario]", "runs.base", "anderes Szenario"),
  compare("er rechnet nur die Einstellung der Person", '...["base", "low", "high"].map(', "...[].map(", "anderes Szenario"),
  store("die Karte darf etwas anderes sagen als das Ergebnis", "const wrong = card && wrongOnCard(card, result);", "const wrong = null;", "."),
  side("im Vergleich fehlen Bund und Kantone neben der AHV", '"other", "outside_federal", "outside_cantons"', '"other"', "Topf"),
  side("der Vergleich verspricht immer dasselbe Modell", "shown.some((entry) => isFromOther(law, entry))", "false", "andere Fassung"),
  side(
    "der Vergleich schaut nur auf die erste Spalte",
    "shown.some((entry) => isFromOther(law, entry))",
    "isFromOther(law, shown[0])",
    "andere Fassung",
  ),
  side("der Vergleich warnt nur, wenn alle abweichen", "shown.some((entry) => isFromOther", "shown.every((entry) => isFromOther", "andere Fassung"),
  single(
    "niemand erfährt, dass ein Vorschlag noch nicht nachgerechnet ist",
    "doc.result.model.fingerprint !== ctx.today.fingerprint",
    "false",
    "noch nicht gerechnet",
  ),
  onward(
    "eine abgebrochene Rechnung gilt als Unterschied",
    "if (!answer.ok && !answer.problems) return sayNotCompared(place);",
    "",
    "bricht die Rechnung ab",
  ),
  answers("niemand erfährt oben, dass nach 2050 andere zahlen", "texts[0] === texts[1] ? null", "true ? null", "folgt gleich auf die Wirkung"),
  compare("ein neues Modell gilt als Fehler", "if (same || !sameModel) {", "if (same) {", "neueres Modell"),
  approval("das Team legt ab, ohne den Browser zu eichen", "const calibration = await calibrate({ signal });", "const calibration = [];", "."),
  form(
    "ohne Häkchen geht es weiter",
    'if (!consent.input.checked) return stop("consent", errorText({ name: "ApiError", code: "consent_missing" }));',
    "",
    "Häkchen",
  ),
];
