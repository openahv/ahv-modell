// Absichtliche Fehler bei Dokumenten, Verlauf und Papierkorb. Aufbau wie in fehler.js.

const mistakesIn = (file, test) => (name, from, to, only) => ({
  name: `Dokumente: ${name}`,
  file,
  from,
  to,
  tests: [`tests/dokumente/${test}.test.js`],
  only,
});

const part = mistakesIn("src/dokumente/index.js", "dokumente");
const seam = mistakesIn("src/dokumente/arbeitsfassung.js", "vorschlag");
const history = mistakesIn("src/dokumente/verlauf.js", "verlauf");
const saving = mistakesIn("src/dokumente/index.js", "verlauf");
const content = mistakesIn("src/dokumente/vorschlag.js", "vorschlag");
const room = mistakesIn("src/dokumente/platz.js", "platz");
const order = mistakesIn("src/dokumente/platz.js", "verlauf");
const roomInSaving = mistakesIn("src/dokumente/index.js", "platz");

const notes = (name, from, to, only) => ({
  name: `Notizen: ${name}`,
  file: "src/notizen/index.js",
  from,
  to,
  tests: ["tests/notizen/notizen.test.js"],
  only,
});

export const DOCUMENTS = [
  // ---- Notizen
  notes(
    "löschen trifft auch, was ein anderes Gerät eben schrieb",
    "if ((query.revision ?? known.revision) !== known.revision) return reply(409, view(known));",
    "",
    "altem Stand",
  ),
  notes(
    "genau dazwischen geschrieben und trotzdem gelöscht",
    "WHERE id = ? AND owner_id = ? AND revision = ? AND deleted_at IS NULL RETURNING id`",
    "WHERE id = ? AND owner_id = ? AND ? > 0 AND deleted_at IS NULL RETURNING id`",
    "altem Stand",
  ),
  notes("was weiterlebt, bleibt auf der Löschliste", 'await forgetGone(path.id, "erased");', "", "altem Stand"),
  // ---- Nur eigene
  part(
    "Fremdes lässt sich lesen",
    'db.one("SELECT * FROM own_document WHERE id = ? AND owner_id = ? AND',
    "db.one(\"SELECT * FROM own_document WHERE id = ? AND ? <> '' AND",
    "nur eigene",
  ),
  part("die Liste zeigt alle", "FROM own_document WHERE owner_id = ? AND", "FROM own_document WHERE ? <> '' AND", "nur eigene"),
  part(
    "eine fremde Kennung gibt das fremde Dokument zurück",
    'if (row && row.owner_id !== member.id) throw new ApiError("conflict");',
    "",
    "nur eigene",
  ),
  part(
    "Fremdes lässt sich zurückholen",
    'SET deleted_at = NULL WHERE id = ? AND owner_id = ?", path.id, member.id',
    'SET deleted_at = NULL WHERE id = ?", path.id',
    "nur eigene",
  ),
  // ---- Zwei Geräte und verlorene Antworten
  saving("ein Streit legt trotzdem etwas in den Verlauf", "if (row.revision === body.revision) {", "if (body.revision) {", "zusammengeführt"),
  part(
    "zwei zugleich überschreiben sich",
    "WHERE id = ? AND owner_id = ? AND revision = ? AND deleted_at IS NULL RETURNING",
    "WHERE id = ? AND owner_id = ? AND revision >= ? - 1 AND deleted_at IS NULL RETURNING",
    "selben Augenblick",
  ), // prettier-ignore
  part(
    "dasselbe nochmals ist ein Streit",
    "const isThere = row.title === body.title && row.draft === draft;",
    "const isThere = false;",
    "Antwort ging verloren",
  ),
  part("nochmals anlegen zählt als neues", "if (before) return before;", "", "ein einziges Konto"),
  saving("zusammengeführt liegt nur eine Fassung im Verlauf", "await keepSteps(row, { aside })", "await keepSteps(row)", "zusammengeführt"),
  saving("zusammengeführt fehlt die Fassung des anderen Geräts", "aside !== null || isDue(keptAt)", "isDue(keptAt)", "zusammengeführt"),
  saving("zusammengeführt steigt die Nummer nur um eins", "aside === null ? 1 : 2", "1", "zusammengeführt"),
  // ---- Was hineinkommt
  part("beim Anlegen prüft niemand den Inhalt", "    checkContent(body.kind, body.draft);\n", "", "was nicht stimmt"),
  part("beim Speichern prüft niemand den Inhalt", "    checkContent(row.kind, body.draft);\n", "", "was nicht stimmt"),
  saving("den eigenen Stand daneben prüft niemand", "if (body.aside) checkContent(row.kind, body.aside);", "", "zusammengeführt"),
  part("ein Konto füllt die Datenbank", ">= MOST_DOCUMENTS", ">= 1e9", "ein einziges Konto"),
  part(
    "ein Code eines gelöschten Vorschlags kommt wieder",
    "WHERE NOT EXISTS (SELECT 1 FROM tombstone WHERE code = ?)",
    "WHERE ? <> ''",
    "ein Code kommt nie",
  ),
  part("ein belegter Code ist das Ende", "tries < CODE_TRIES", "tries < 1", "ein Code kommt nie"),
  content("Kennungen dürfen doppelt vorkommen", "if (seen.has(id)) return field;", "", "eine Kennung"),
  content("beliebig viele andere Wege", 'if (others.length > MOST.alternatives) return "steps";', "", "nützlicher Zeit"),
  content("beliebig viele Marken", '.size > MOST.needs) return "steps";', '.size > 1e9) return "steps";', "nützlicher Zeit"),
  content("andere Wege mit riesiger Einstellung", "[content, ...others].some", "[content].some", "nützlicher Zeit"),
  seam("zu lange Texte scheitern erst an der Datenbank", "> MOST_LETTERS) throw", "> 1e9) throw", "200 000"),
  seam("ein Bildzeichen zählt doppelt", "[...JSON.stringify(content)].length", "JSON.stringify(content).length", "200 000"),
  // ---- Papierkorb
  part("der Papierkorb steht nicht auf der Löschliste", '    await rememberGone(path.id, "editions_erased");\n', "", "Papierkorb: Öffentliches"),
  part(
    "der Papierkorb leert sich nie",
    'await db.run("DELETE FROM document WHERE deleted_at < ? AND',
    'await db.run("DELETE FROM document WHERE deleted_at > ? AND',
    "nach dreissig Tagen",
  ), // prettier-ignore
  part("der Papierkorb leert sich sofort", "clock.plus({ days: -TRASH_DAYS })", "clock.now()", "nach dreissig Tagen"),
  part(
    "endgültig gelöscht, aber nicht auf der Löschliste",
    'await takeOver(old.map(({ id }) => ({ subject: id, what: "erased", at: clock.now() })));',
    "",
    "nach dreissig Tagen",
  ),
  part(
    "ein altes Gerät bringt Gelöschtes zurück",
    'if (await goneBefore(body.id, "erased")) throw new ApiError("conflict");',
    "",
    "nach dreissig Tagen",
  ),
  part("im letzten Augenblick zurückgeholt und trotzdem auf der Liste", 'await forgetGone(id, "erased");', "id;", "während sich der Papierkorb"),
  // ---- Verlauf
  history("jeder Stand kommt hinein", "keptAt === null || keptAt <= clock.plus(APART)", "true", "eine Stunde schreiben"),
  history("nur der erste Stand kommt hinein", "keptAt === null || keptAt <= clock.plus(APART)", "keptAt === null", "eine Stunde schreiben"),
  order(
    "Benannte fallen weg",
    'const oldest = states.filter(({ name }) => name === "").reverse();',
    "const oldest = [...states].reverse();",
    "was wegfällt",
  ),
  order(
    "die ältesten Tage fallen zuerst weg",
    "[...oldest.filter((state) => !last.has(state)), ...oldest.filter((state) => last.has(state))]",
    "oldest",
    "höchstens 40",
  ), // prettier-ignore
  history("der Verlauf wächst ohne Ende", "count > MOST.states || size > MOST.kb", "size > MOST.kb", "höchstens 40"),
  history("zu viel Text zählt nicht", "count > MOST.states || size > MOST.kb", "count > MOST.states", "was wegfällt"),
  history("beliebig viele Namen", "named.length >= MOST.named ||", "", "mehr Namen"),
  history("den jetzigen Stand kann niemand festhalten", "revision === document.revision &&", "false &&", "festhalten"),
  history(
    "bei einem Streit fällt ein alter Stand weg",
    "         AND EXISTS (SELECT 1 FROM document WHERE id = ?1 AND revision = ?3)`",
    "         AND ?3 > 0`",
    "ist der Verlauf voll",
  ), // prettier-ignore
  part(
    "endgültig löschen geht auch aus der Liste heraus",
    '"DELETE FROM document WHERE id = ? AND owner_id = ? AND deleted_at IS NOT NULL"',
    '"DELETE FROM document WHERE id = ? AND owner_id = ?"',
    "endgültig löschen",
  ),
  part("endgültig Gelöschtes kommt mit einer Sicherung zurück", '    await rememberGone(path.id, "erased");\n', "", "endgültig löschen"),
  part("was jemand noch zurückholt, bleibt auf der Löschliste", '    await forgetGone(path.id, "erased");\n', "", "endgültig löschen"),
  // ---- Platz im Konto
  room("ist das Konto voll, räumt niemand auf", "if (must > 0 && most < must) return null;", "return null;", "fallen alte Stände weg"),
  room("der lebende Verlauf fällt vor dem im Papierkorb", ".sort((a, b) => b.is_trashed - a.is_trashed)", "", "fallen alte Stände weg"),
  roomInSaving(
    "war ein anderes Gerät schneller, fällt alter Verlauf für nichts weg",
    ", still: stillAt(row.id, body.revision) }",
    " }",
    "war ein anderes Gerät schneller",
  ),
  room("was der Browser eben festhielt, fällt weg", "states.filter((state) => state !== newest)", "states", "eben festhielt"),
  room(
    "nach dem Zurückspielen bleibt die Zahl falsch",
    "AND (counted.used <> space.used OR counted.notes <> space.notes)",
    "AND false",
    "die nächste Nacht",
  ),
  room("ein Konto ohne Zeile zählt nie", 'WHERE id NOT IN (SELECT owner_id FROM space)"', 'WHERE false"', "die nächste Nacht"),
  roomInSaving(
    "ohne Platz für den Zwischenstand gibt es ein Nein",
    "{ must: growth, extra: states }",
    "{ must: () => growth() + states() }",
    "nicht grösser wird",
  ),
  roomInSaving(
    "nach einem Streit fehlt still ein Stand",
    ": { must: () => growth() + states() }",
    ": { must: growth, extra: states }",
    "nach einem Streit",
  ),
  {
    ...notes("gelöschte Notizen machen nie Platz", "if (!isFreed)", "if (true)", "mehr als tausend"),
    tests: ["tests/dokumente/platz.test.js"],
  },
];
