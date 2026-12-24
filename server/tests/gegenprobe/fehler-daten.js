// Absichtliche Fehler bei den eigenen Daten, den Fristen, der Sicherung und den Befehlen für den Betrieb. Aufbau wie in fehler.js.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: Hier stehen Ausschnitte aus dem Quelltext.

const mistakesIn = (file, test) => (name, from, to, only) => ({ name, file, from, to, tests: [`tests/${test}.test.js`], only });

const own = mistakesIn("src/konten/eigenes.js", "konten/eigenes");
const deadline = mistakesIn("src/konten/aufraeumen.js", "konten/aufraeumen");
const again = mistakesIn("src/konten/wiederherstellen.js", "konten/wiederherstellen");
const night = mistakesIn("src/konten/nachtkopie.js", "konten/wiederherstellen");
const list = mistakesIn("src/kern/loeschliste.js", "konten/wiederherstellen");
const copy = mistakesIn("src/kern/sicherung.js", "kern/sicherung");
const place = mistakesIn("src/plattform/ablage.js", "kern/sicherung");
const command = (file, ...more) => mistakesIn(`betrieb/${file}.js`, "betrieb/befehle")(...more);
const measuring = mistakesIn("betrieb/messen.js", "betrieb/messen");
const queue = mistakesIn("src/plattform/warteliste.js", "konten/mails");
const EACH = "jede Art fällt";

export const DATA = [
  // ---- Nachrichten
  queue("Nachrichten: ein Konto füllt das Postfach", "{ member: memberId, all: true }", "{ all: true }", "füllen das Postfach nie"),
  queue("Nachrichten: alle zusammen füllen es", "{ member: memberId, all: true }", "{ member: memberId }", "füllen das Postfach nie"),
  queue(
    "Nachrichten: über der Grenze gehen sie verloren",
    'db.run("UPDATE mail_queue SET next_try_at = ? WHERE id = ? AND next_try_at = ?", later, id, next_try_at)',
    'db.run("DELETE FROM mail_queue WHERE id = ?", id)',
    "füllen das Postfach nie",
  ),
  queue(
    "Nachrichten: auch gescheiterte zählen",
    "    } catch (error) {\n      await giveBack();\n",
    "    } catch (error) {\n",
    "ging eine Nachricht nicht hinaus",
  ),
  // ---- Herausgeben, löschen, zurückziehen
  own("Löschen: kommt nicht in die Löschliste", '  await rememberGone(memberId, "erased");\n', "", "Löschliste still"),
  own("Löschen: Codes aus Mails bleiben", '    ["DELETE FROM mail_code WHERE email = ?", email],\n', "", "nach dem Löschen"),
  own("Löschen: die Einladung behält die Adresse", '    ["DELETE FROM invitation WHERE email = ? COLLATE NOCASE", email],\n', "", "nach dem Löschen"),
  own("Löschen: die Firma mit dem Namen bleibt", "    ...domains,\n", "", "nach dem Löschen"),
  own(
    "Löschen: Meldungen ohne Anmeldung behalten die Adresse",
    '    ["UPDATE ticket SET reply_email = NULL, email_confirmed_at = NULL, wants_reply = 0 WHERE reply_email = ? COLLATE NOCASE", email],\n',
    "",
    "nach dem Löschen",
  ),
  own("Löschen: das Cookie bleibt", "{ cookies: [noCookie()] }", "{}", "nach dem Löschen"),
  own(
    "Herausgeben: die Kennung des Passkeys",
    "SELECT name, createdAt AS added_at",
    "SELECT name, credentialID, createdAt AS added_at",
    "herausgeben: alles",
  ),
  own(
    "Herausgeben: wer im Team entschied",
    "SELECT at, action, reason FROM audit_log",
    "SELECT at, actor_id, action, reason FROM audit_log",
    "herausgeben: alles",
  ),
  own("Herausgeben: ohne Mail an die Person", ', queueMail("exported", { member: member.id })', "", "herausgeben: alles"),
  own(
    "Einwilligung: gilt auch für fremde Vorschläge",
    "WHERE member_id = ?1 AND purpose = 'publish' AND withdrawn_at IS NULL AND (?2",
    "WHERE purpose = 'publish' AND withdrawn_at IS NULL AND (?2",
    "nie für fremde",
  ),
  own("Einwilligung: das Zurückziehen steht nicht auf der Liste", '      await rememberGone(id, "editions_erased");\n', "", "zurückziehen löscht"),

  // ---- Fristen
  deadline("Frist: zwei Mails in derselben Nacht", "[...REMIND.entries()].reverse()", "[...REMIND.entries()]", "nur eine Mail in einer Nacht"),
  deadline("Frist: je Beleg eine Mail", "GROUP BY v.member_id", "GROUP BY v.id", "zwei Belege"),
  deadline("Frist: Mails zur Bestätigung trotz Löschen", " AND m.unused_mails = 0", "", "wer nie mehr kam"),
  deadline("Frist: Ablauf-Mail trotz Löschen", "!unused_mails && onlyIf(", "onlyIf(", "geschieht es still"),
  deadline("Frist: läuft nie ab", "SET status = 'expired' WHERE", "SET status = 'confirmed' WHERE", "zwei Mails, dann"),
  deadline(
    "Frist: die Adresse der Organisation bleibt",
    "UPDATE verification SET pending_email = NULL WHERE pending_email IS NOT NULL",
    "UPDATE verification SET pending_email = NULL WHERE pending_email IS NULL",
    "Belege: Adressen",
  ),
  deadline("Frist: ein Nein bleibt für immer", "status = 'rejected' AND decided_at < ?", "status = 'nie' AND decided_at < ?", "Belege: Adressen"),
  deadline("Frist: Ereignisse bleiben für immer", "event: 365,", "event: 36500,", "Ereignisse nach zwölf"),
  deadline(
    "Frist: die Einladung behält die Adresse",
    "UPDATE invitation SET email = NULL",
    "UPDATE invitation SET email = email",
    "Ereignisse nach zwölf",
  ),
  deadline("Unbenutzt: die Frist in der Mail gilt nicht", "      dayOf(ago(sinceMail)),\n", "      clock.day(),\n", "nach einem langen Ausfall"),
  deadline("Unbenutzt: Öffentliches geht mit", "        NOTHING_PUBLIC,\n", '        "1 = 1",\n', "wer etwas Öffentliches"),
  deadline("Unbenutzt: auch das Team", "FROM member m WHERE m.role = 'member' AND", "FROM member m WHERE", "wer etwas Öffentliches"),
  deadline("Unbenutzt: wer auf neue Faktoren wartet", "last_seen_on IS NULL AND reset_from IS NULL", "last_seen_on IS NULL", "das nie fertig wurde"),
  {
    ...deadline("Nacht: zwei Läufe verdoppeln alles", '"WHERE", condition]', '"WHERE 1 = 1 OR", condition]', "zweimal zugleich"),
    tests: ["tests/konten/gleichzeitig.test.js"],
  },
  {
    ...deadline("Nacht: löscht trotz Besuch", 'BY_ITSELF.unused, "unused_mails = 2")', "BY_ITSELF.unused)", "im letzten Augenblick"),
    tests: ["tests/konten/gleichzeitig.test.js"],
  },
  {
    ...own("Löschen: wer bleibt, steht trotzdem auf der Liste", ' await forgetGone(memberId, "erased");', " await null;", "im letzten Augenblick"),
    tests: ["tests/konten/gleichzeitig.test.js"],
  },
  deadline(
    "Unbenutzt: die letzte Mail fehlt",
    'await mail.send({ to: email, template: "account_deleted", data: {} }).catch(() => {});',
    "",
    "24 Monate ohne",
  ),
  {
    ...deadline(
      "Unbenutzt: ein Besuch zählt nicht",
      "unused_mails = 0, unused_mailed_on = NULL",
      "unused_mails = unused_mails",
      "ein einziger Besuch",
    ),
    file: "src/kern/sitzung.js",
  },

  // ---- Zurückspielen
  again("Liste: Gelöschte sind wieder da", '      await eraseAccount(subject, "nach dem Zurückspielen");\n', "", EACH),
  again("Liste: gelöschte Notizen sind wieder da", '      ["DELETE FROM note WHERE id = ?", subject],\n', "", EACH),
  again("Liste: gelöschte Meldungen sind wieder da", '      ["DELETE FROM ticket WHERE id = ?", subject],\n', "", EACH),
  again(
    "Liste: die zurückgezogene Einwilligung gilt wieder",
    "UPDATE consent SET withdrawn_at = ?1 WHERE",
    "UPDATE consent SET withdrawn_at = ?1 WHERE 0 AND",
    "was seither gelöscht",
  ),
  again("Liste: Gesperrte sind wieder da", "UPDATE member SET status = 'blocked' WHERE", "UPDATE member SET status = 'blocked' WHERE 0 AND", EACH),
  again("Liste: Ehemalige sind wieder im Team", "UPDATE member SET role = 'member' WHERE", "UPDATE member SET role = 'member' WHERE 0 AND", EACH),
  again(
    "Liste: verborgene Vorschläge sind wieder da",
    "WHERE document_id = ?3 AND state = 'public' AND",
    "WHERE 0 AND document_id = ?3 AND state = 'public' AND",
    EACH,
  ),
  again(
    "Liste: verborgene Profile sind wieder da",
    "hidden_rule = ? WHERE member_id = ? AND hidden_at IS NULL",
    "hidden_rule = ? WHERE member_id = ? AND 0",
    EACH,
  ),
  again("Liste: Zurückgezogenes gilt wieder", "UPDATE edition SET withdrawn_at = ?1 WHERE", "UPDATE edition SET withdrawn_at = ?1 WHERE 0 AND", EACH),
  again(
    "Liste: Entzogenes gilt wieder",
    "decided_by = 'system' WHERE member_id = ?2 AND",
    "decided_by = 'system' WHERE 0 AND member_id = ?2 AND",
    EACH,
  ),
  again(
    "Liste: der alte Name steht wieder da",
    "UPDATE verification SET confirmed_name = ? WHERE",
    "UPDATE verification SET confirmed_name = confirmed_name WHERE ? <> '' AND",
    "ein neuer Name",
  ),
  again("Liste: ein neuer Name in der Kopie geht verloren", "    if (known) return [];\n", "", "ein neuer Name"),
  again(
    "Liste: der gestohlene Passkey gilt wieder",
    "DELETE FROM auth_passkey WHERE id = ?1 OR",
    "DELETE FROM auth_passkey WHERE ?1 = '' OR",
    "ein entfernter Passkey",
  ),
  again(
    "Liste: die alte App gilt wieder",
    "DELETE FROM auth_totp WHERE id = ?1 OR (userId = ?1 AND createdAt < ?2)",
    "DELETE FROM auth_totp WHERE id = ?1 OR ?2 = ''",
    EACH,
  ),
  again(
    "Liste: das alte Passwort gilt wieder",
    "DELETE FROM auth_account WHERE userId = ? AND updatedAt < ?",
    "DELETE FROM auth_account WHERE userId = ? AND updatedAt < ? AND 0",
    EACH,
  ),
  again(
    "Liste: alte Ersatzcodes gelten wieder",
    "DELETE FROM recovery_code WHERE member_id = ? AND",
    "DELETE FROM recovery_code WHERE 0 AND member_id = ? AND",
    EACH,
  ),
  again(
    "Liste: ein benutzter Ersatzcode gilt wieder",
    "UPDATE recovery_code SET used_at = ?1 WHERE",
    "UPDATE recovery_code SET used_at = ?1 WHERE 0 AND",
    EACH,
  ),
  again("Zurück: Sitzungen gelten weiter", '"DELETE FROM auth_session"', '"DELETE FROM auth_session WHERE 0"', "alle Sitzungen"),
  again("Zurück: wartende Mails gehen nochmals hinaus", '"DELETE FROM mail_queue"', '"DELETE FROM mail_queue WHERE 0"', "alle Sitzungen"),
  again("Zurück: geheime Links gehen weiter", "SET share_token = NULL WHERE", "SET share_token = share_token WHERE", "alle Sitzungen"),
  again("Zurück: ohne Faktor genügt die Mail", "  await protectOpenAccounts();\n", "", "wer das Gerät verlor"),

  // ---- Der nächtliche Vergleich
  list("Vergleich: gelöschte Meldungen fallen nicht auf", " UNION SELECT gone_id FROM entry JOIN ticket t ON t.id = gone_id", "", EACH),
  list("Vergleich: gelöschte Fassungen fallen nicht auf", "e.document_id = gone_id AND e.submitted_at <= gone_at", "0", EACH),
  list("Vergleich: Verborgenes fällt nicht auf", "AND e.published_at <= gone_at AND coalesce(e.decided_at, '') <= gone_at", "AND 0", EACH),
  list("Vergleich: Zurückgezogenes fällt nicht auf", "e.withdrawn_at IS NULL AND e.published_at <= gone_at", "0", EACH),
  list("Vergleich: ein gesperrtes Konto fällt nicht auf", "ON m.id = gone_id AND m.status = 'active'", "ON 0", EACH),
  list("Vergleich: ein Teamkonto fällt nicht auf", "ON m.id = gone_id AND m.role = 'team'", "ON 0", EACH),
  list("Vergleich: ein alter Name fällt nicht auf", "a.action = 'account.rename'", "a.action <> ''", EACH),
  list("Vergleich: ein altes Passwort fällt nicht auf", "a.userId = gone_id AND a.updatedAt < gone_at", "0", EACH),
  list("Vergleich: alte Ersatzcodes fallen nicht auf", "r.member_id = gone_id OR", "0 OR", EACH),
  {
    ...list("Vergleich: Rückgängiges bleibt stehen", ' AND at < ?", subject, what, at]', ' AND at < ? AND 0", subject, what, at]', "Rückgängig"),
    tests: ["tests/kern/loeschliste.test.js"],
  },

  // ---- Wann die Kopie entsteht
  night("Kopie: jede Stunde eine", " && !((await lastCopy()) > clock.plus(EVERY))", "", "einmal am Tag"),
  night(
    "Kopie: eine gescheiterte zählt als gemacht",
    "const copy = await writeCopy();",
    "const copy = await writeCopy().catch(() => {});",
    "einmal am Tag",
  ),
  night(
    "Alarm: jede Stunde eine Mail",
    "WHERE action = 'backup.missing' AND at > ?",
    "WHERE action = 'backup.missing' AND at > ? AND 0",
    "fehlt sie 36 Stunden",
  ),
  night(
    "Alarm: gab es nie eine, merkt es niemand",
    '(await lastCopy()) ?? (await db.value("SELECT min(created_at) FROM member"))',
    "await lastCopy()",
    "gab es noch nie",
  ),

  // ---- Die Kopie selbst
  copy("Kopie: Sitzungen sind dabei", "if (!WITHOUT_ROWS.has(table.name))", "if (true)", "steht nichts Lesbares"),
  copy(
    "Kopie: nur eine Person kann sie öffnen",
    "for (const { kid, key } of people) jwe",
    "for (const { kid, key } of people.slice(0, 1)) jwe",
    "hin und zurück",
  ),
  copy("Kopie: die Unterschrift zählt nicht", "!sameText(given, await signature(contents)) || ", "", "untergeschobene"),
  copy("Kopie: Beschädigtes zählt", "if (!sealed || (await hash(sealed)) !== piece.sha256)", "if (!sealed)", "untergeschobene"),
  copy("Kopie: eine Zeile je Stück fehlt", "last = rows.at(-1)", "last = 1 + rows.at(-1)", "grosse Tabellen"),
  copy("Kopie: kommt in eine volle Datenbank", "if ((await schemaOf(target)).length) throw", "if (false) throw", "nur in eine leere"),
  copy("Kopie: was in der Luft hängt, bleibt", "const loose = withoutLoose(parentsFirst);", "const loose = 0;", "löscht jemand während"),
  place("Speicher: ohne Sperre abgelegt", '"x-amz-object-lock-mode": "COMPLIANCE", ', "", "vier Wochen lang"),
  place("Speicher: die neuste Fassung gilt", 'field(version, "LastModified") < field(first, "LastModified")', "true", "vier Wochen lang"),
  place("Speicher: kein zweiter Versuch", "if (answer.status < 500 || attempt === 3) break;", "break;", "kurzer Aussetzer"),
  place("Speicher: eine abgebrochene Leitung zählt sofort", "if (attempt === 3) throw error;", "throw error;", "kurzer Aussetzer"),

  // ---- Befehle
  command(
    "konten",
    "Befehl: lädt ins Team ein, wer schon ein Konto hat",
    'if (await db.value("SELECT 1 FROM auth_user WHERE email = ?", email))',
    "if (false)",
    "das erste Teamkonto",
  ),
  command(
    "konten",
    "Befehl: die alte Einladung gilt weiter",
    "DELETE FROM invitation WHERE email = ? COLLATE NOCASE AND role = 'team'",
    "DELETE FROM invitation WHERE email = ? AND 0",
    "das erste Teamkonto",
  ),
  command(
    "konten",
    "Befehl: beendet ohne Ja",
    ').trim() !== "ja") throw new Refused("Nichts geändert.");',
    ").trim() === undefined) throw 0;",
    "eine Rolle im Team",
  ),
  command(
    "konten",
    "Befehl: das Ende der Rolle steht nicht auf der Liste",
    '      await rememberGone(id, "team_ended");\n',
    "",
    "eine Rolle im Team",
  ),
  command(
    "konten",
    "Befehl: nach dem Ende bleibt die Person angemeldet",
    '        ["DELETE FROM auth_session WHERE userId = ?", id],\n',
    "",
    "eine Rolle im Team",
  ),
  command(
    "konten",
    "Befehl: ohne Grund",
    'if (!reason) throw new Refused("Es fehlt der Grund. Er steht',
    'if (false) throw new Refused("Es fehlt der Grund. Er steht',
    "nur den Zugang",
  ),
  command(
    "sicherung",
    "Befehl: der Riegel geht auf, obwohl Gelöschtes wieder da ist",
    "      await compareLists().catch((error) => {",
    "      await Promise.resolve().catch((error) => {",
    "der Riegel",
  ),
  command(
    "sicherung",
    "Befehl: räumt bei offenem Riegel auf",
    "      await closedGate();\n      await cleanUp(tools);",
    "      await cleanUp(tools);",
    "der Riegel",
  ),
  command(
    "sicherung",
    "Befehl: spielt ohne Ja zurück",
    ').trim() !== "ja") throw new Refused("Nichts geändert.");',
    ").trim() === undefined) throw 0;",
    "üben auf dem Laptop",
  ),
  command(
    "sicherung",
    "Befehl: überschreibt die neuere Löschliste",
    "  const alone = await isEmpty(secondDb);",
    '  const alone = true;\n  await secondDb.batch([["DROP TABLE stop_list"], ["DROP TABLE gate"], ["DROP TABLE IF EXISTS d1_migrations"]]);',
    "mit der alten Löschliste",
  ),
  command(
    "sicherung",
    "Befehl: nimmt die Löschliste aus der alten Kopie",
    "list !== null && list.finished_at >= copy.finished_at",
    "false",
    "beide Datenbanken sind weg",
  ),
  command("sicherung", "Befehl: eine halbe Löschliste gilt", "if (!alone && !(await hasGate()))", "if (false)", "bricht mittendrin ab"),
  command(
    "sicherung",
    "Befehl: der Riegel steht zu früh da",
    '(entry.name === "gate" ? { ...entry, rows: [] } : entry)',
    "entry",
    "Weg B: Das Konto",
  ),
  command("sicherung", "Befehl: niemand weiss, wann die letzte Kopie war", "  await noteCopy(copy.finished_at);\n", "", "bricht mittendrin ab"),
  command(
    "sicherung",
    "Befehl: auch Gewünschtes kommt zurück",
    "Object.values(BY_ITSELF).includes(accounts.get(id))",
    "accounts.has(id)",
    "durch einen Fehler Konten",
  ),
  command(
    "sicherung",
    "Befehl: fragt nicht nach den Vorschlägen",
    'if (ids.length && (await ask(`${what} (ja/nein) `)).trim() === "ja") back.push(...ids);',
    "back.push(...ids);",
    "durch einen Fehler Konten",
  ),
  command(
    "sicherung",
    "Befehl: übt ohne die Löschliste",
    "  await cleanUp({ say });\n}",
    "  if (!local) await cleanUp({ say });\n}",
    "üben auf dem Laptop",
  ),
  command("sicherung", "Befehl: spielt in eine volle Datenbank", 'if (where !== "lokal" && !(await isEmpty(db)))', "if (false)", "Weg B: Das Konto"),
  copy(
    "Kopie: eine alte Liste unter neuem Datum gilt",
    " || contents.pieces.some((piece) => !piece.name.startsWith(`${folder}/`))",
    "",
    "auch allein",
  ),
  copy(
    "Kopie: die Liste enthält auch die Hauptdatenbank",
    "listOnly ? { second: secondDb } : { main: db, second: secondDb }",
    "{ main: db, second: secondDb }",
    "auch allein",
  ),
  copy("Kopie: die Liste zählt als ganze Kopie", '(listOnly ? LISTS : "") + started_at', "started_at", "auch allein"),
  night("Kopie: die Löschliste geht nie allein hinaus", "  await writeCopy({ listOnly: true });\n", "", "auf die Löschliste kommt"),
  night(
    "Kopie: die Löschliste geht alle fünf Minuten hinaus",
    "if (last && !(await changedSince(clock.plus({ minutes: -5 }, last)))) return;",
    "",
    "auf die Löschliste kommt",
  ),
  night("Kopie: ein Eintrag während des Laufs geht verloren", "clock.plus({ minutes: -5 }, last)", "clock.now()", "auf die Löschliste kommt"),
  measuring("Messen: läuft auf der echten Seite", 'if (where === "echt")', "if (false)", "nie auf der echten Seite"),
  measuring(
    "Messen: das Konto bleibt zurück",
    "  } finally {\n    await forgetAccount();\n  }",
    "  } finally {\n  }",
    "räumt auch nach einem Abbruch",
  ),
  measuring("Messen: ein fremdes Cookie fällt nicht auf", "check(!early.length,", "check(true,", "merkt ein fremdes Cookie"),
  measuring("Messen: eine andere Antwort fällt nicht auf", "check(answers.size === 1,", "check(true,", "merkt ein fremdes Cookie"),
  measuring("Messen: zu viel Rechenzeit fällt nicht auf", "Math.max(...all) < most / 2", "true", "merkt ein fremdes Cookie"),
  command("ablage", "Befehl: ein Speicher ohne Sperre gilt als gut", "if ((await attempt()).ok) throw", "if (false) throw", "der Speicher"),
  {
    ...command("konten", "Befehl: bestätigt eine Person", "? OPERATOR_MAY.has(decision.decision)", "? true", "eine Person bestätigen"),
    file: "src/konten/entscheide.js",
  },
];
