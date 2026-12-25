-- Rückmeldungen und Meldungen.

CREATE TABLE ticket (
  id                 TEXT PRIMARY KEY,
  code               TEXT NOT NULL UNIQUE CHECK (length(code) = 6),   -- öffentlich, steht auch in CHANGELOG.md
  secret_hash        TEXT NOT NULL,                                   -- Prüfwert des Schlüssels im Link. Den Schlüssel selbst (128 Bit) leitet der Server aus «id» und seinem Geheimnis ab. In der Datenbank steht er nur, solange eine Mail damit wartet
  client_key         TEXT NOT NULL UNIQUE,                            -- vom Browser. Nochmaliges Senden legt nichts doppelt an
  kind               TEXT NOT NULL CHECK (kind IN (
                       'feedback',                                    -- Idee, Lob, Kritik, Frage ans Team
                       'wrong_number', 'wrong_answer', 'broken', 'barrier', -- Zahl oder Aussage, Antwort der KI (falsch oder fehlt), Anzeige, Bedienung
                       'insult', 'threat', 'private_data', 'identity', 'rule', 'unlawful', -- Gründe auf Vorschlägen, Grafiken, Folien, Profilen
                       'data_request', 'security', 'appeal')),
  subject            TEXT NOT NULL DEFAULT '',                        -- «seite:rechner», «vorschlag:K7M2QX/2», «entwurf:K7M2QX» (nie der geheime Link). Bei einer Person nur «person», wer es ist, steht in about_id
  document_id        TEXT REFERENCES document (id) ON DELETE SET NULL, -- worum es geht, falls ein Dokument
  about_id           TEXT REFERENCES member (id) ON DELETE SET NULL,  -- um wen es geht. Zufällige Kennung, nie der Name
  context            TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(context) AND length(context) <= 20000), -- nur, was die Person vor dem Senden sah
  body               TEXT CHECK (body IS NULL OR length(body) BETWEEN 1 AND 4000), -- NULL, sobald der Text gelöscht ist
  evidence           TEXT CHECK (evidence IS NULL OR length(evidence) <= 20000), -- Kopie der gemeldeten Stelle, holt der Server beim Eingang. Sonst fehlt der Beleg, wenn jemand ändert oder löscht. Aus einem Entwurf nur, wenn die Meldung den gültigen geheimen Link mitschickt
  wants_reply        INTEGER NOT NULL DEFAULT 1 CHECK (wants_reply IN (0, 1)),
  member_id          TEXT REFERENCES member (id) ON DELETE SET NULL,
  reporter_name      TEXT CHECK (reporter_name IS NULL OR length(reporter_name) <= 80), -- nur bei Gründen, die eine Person betreffen
  reply_email        TEXT,                                            -- freiwillig, 30 Tage nach dem Abschluss gelöscht
  email_confirmed_at TEXT,                                            -- Voraussetzung für das vorläufige Verbergen nach 24 Stunden
  state              TEXT NOT NULL DEFAULT 'new' CHECK (state IN ('new', 'in_progress', 'waiting', 'closed')),
  due_at             TEXT NOT NULL,                                   -- 24 Stunden, 2 Arbeitstage, 7 oder 14 Tage (Einspruch 14)
  case_key           TEXT CHECK (case_key IS NULL OR length(case_key) BETWEEN 1 AND 260), -- Meldungen mit demselben Wert sind ein Fall. NULL = ein Fall für sich
  handled_by         TEXT,                                            -- wer den Fall gerade offen hat, verfällt nach 15 Minuten
  handled_at         TEXT,                                            -- wann das Team sie zuletzt offen hatte oder etwas entschied
  alarms             INTEGER NOT NULL DEFAULT 0 CHECK (alarms IN (0, 1, 2)), -- Dringendes: 1 = Mail an den Dienst, 2 = nach 6 Stunden auch an die Vertretung
  decided_by         TEXT,                                            -- wer den Fall abgeschlossen hat
  not_by             TEXT,                                            -- nur beim Einspruch: wer den ersten Entscheid traf («system» bei automatischen)
  github_issue       INTEGER,
  issue_closed       INTEGER NOT NULL DEFAULT 0 CHECK (issue_closed IN (0, 1)), -- dort nicht mehr offen. Dann wartet der Fall nicht mehr auf die Entwicklung
  fixed_version      TEXT,
  result             TEXT CHECK (result IS NULL OR result IN ('fixed', 'explained', 'as_intended', 'hidden', 'kept', 'no_action')),
  outcome            TEXT NOT NULL DEFAULT '' CHECK (length(outcome) <= 600), -- «Was wurde daraus?», in Worten des Teams
  outcome_public     INTEGER NOT NULL DEFAULT 0 CHECK (outcome_public IN (0, 1)),
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,                                   -- wann sich zuletzt etwas änderte, das lesen muss, wer entscheidet
  read_at            TEXT,                                            -- wann die Person zuletzt die Antworten gelesen hat
  closed_at          TEXT,
  delete_on          TEXT,                                            -- Text und Verlauf: 12 Monate nach dem Abschluss, Rechtsfälle 3 Jahre
  person_gone        INTEGER NOT NULL DEFAULT 0 CHECK (person_gone IN (0, 1, 2)), -- Konto gelöscht hat: 1 = wer gemeldet hat, 2 = um wen es geht
  CHECK (state <> 'closed' OR (result IS NOT NULL AND decided_by IS NOT NULL AND closed_at IS NOT NULL AND delete_on IS NOT NULL)),
  -- Über einen Einspruch entscheidet eine andere Person
  CHECK ((kind = 'appeal') = (not_by IS NOT NULL)),
  CHECK (kind <> 'appeal' OR decided_by IS NULL OR decided_by <> not_by),
  -- Ist die Person weg, um die es ging, steht auch in «Was wurde daraus?» nichts mehr über sie, auch nichts Neues
  CHECK (person_gone < 2 OR (outcome = '' AND outcome_public = 0)),
  -- Meldungen zu Personen, Daten und Sicherheit stehen nie einzeln in der öffentlichen Liste
  CHECK (outcome_public = 0 OR kind IN ('feedback', 'wrong_number', 'wrong_answer', 'broken', 'barrier'))
) STRICT;
-- «ticket_state»: was offen ist oder wartet, alle fünf Minuten gefragt. D1 nimmt nach dem Strichpunkt keine Bemerkung an
CREATE INDEX ticket_state ON ticket (state, updated_at);
CREATE INDEX ticket_document ON ticket (document_id) WHERE document_id IS NOT NULL;
CREATE INDEX ticket_about ON ticket (about_id) WHERE about_id IS NOT NULL;
CREATE INDEX ticket_subject ON ticket (subject, kind);
CREATE INDEX ticket_case ON ticket (case_key) WHERE case_key IS NOT NULL;
CREATE INDEX ticket_member ON ticket (member_id) WHERE member_id IS NOT NULL;
CREATE INDEX ticket_issue ON ticket (github_issue) WHERE github_issue IS NOT NULL AND state <> 'closed';
CREATE INDEX ticket_outcome ON ticket (updated_at) WHERE outcome_public = 1;
-- Auch ohne «body»: Ist der Text schon weg, kann noch Verlauf da sein
CREATE INDEX ticket_delete ON ticket (delete_on) WHERE delete_on IS NOT NULL;

CREATE TABLE ticket_message (
  id                 TEXT PRIMARY KEY,
  ticket_id          TEXT NOT NULL REFERENCES ticket (id) ON DELETE CASCADE,
  author             TEXT NOT NULL CHECK (author IN ('sender', 'team')), -- die Person sieht immer nur «Team OpenAHV»
  body               TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  created_at         TEXT NOT NULL,
  goes_with_person   INTEGER NOT NULL DEFAULT 0 CHECK (goes_with_person IN (0, 1)) -- stand schon da, als jemand sein Konto löschte
) STRICT;
CREATE INDEX ticket_message_ticket ON ticket_message (ticket_id, created_at);

-- Löscht jemand das Konto, verschwindet aus Meldungen von dieser Person und über sie alles, was ein Mensch geschrieben hat, denn darin kann ihr Name stehen.
-- Das gilt auch für Meldungen zu ihren Vorschlägen und für die Antwort des Teams dazu. Nur in Rechtsfällen, die noch offen sind oder mit Verbergen endeten,
-- bleiben Text und Beleg, nur fürs Team und bis zum Löschtag. Endet ein offener Fall später anders, verschwinden sie dann (W-41). Was das Team danach noch
-- schreibt, bleibt: Wer gemeldet hat, wartet darauf.
CREATE TRIGGER member_gone BEFORE DELETE ON member
BEGIN
  UPDATE ticket SET reporter_name = NULL, reply_email = NULL, email_confirmed_at = NULL, wants_reply = 0 WHERE member_id = OLD.id;
  UPDATE ticket_message SET goes_with_person = 1
    WHERE ticket_id IN (SELECT id FROM ticket WHERE member_id = OLD.id OR about_id = OLD.id OR document_id IN (SELECT id FROM document WHERE owner_id = OLD.id));
  UPDATE ticket SET person_gone = 2, outcome = '', outcome_public = 0 WHERE about_id = OLD.id OR document_id IN (SELECT id FROM document WHERE owner_id = OLD.id);
  UPDATE ticket SET person_gone = max(person_gone, 1) WHERE member_id = OLD.id;
END;
CREATE TRIGGER ticket_emptied AFTER UPDATE OF person_gone, state, result ON ticket
WHEN NEW.person_gone > 0 AND NOT (NEW.kind IN ('insult', 'threat', 'private_data', 'identity', 'unlawful') AND (NEW.state <> 'closed' OR NEW.result = 'hidden'))
BEGIN
  DELETE FROM ticket_message WHERE ticket_id = NEW.id AND goes_with_person = 1;
  UPDATE ticket SET body = NULL, context = '{}' WHERE id = NEW.id;
END;
-- Die Kopie der Stelle gehört dem ganzen Fall, denn Meldungen im selben Fall teilen sich eine. Aus einem Rechtsgrund bleibt sie, solange im Fall etwas offen
-- ist, und wenn etwas mit Verbergen endete. Sonst geht sie, sobald das Konto oder der Vorschlag weg ist. Im selben Fall können verschiedene Gründe stehen,
-- darum zählt der Grund der Meldung mit der Kopie, nicht der gerade geänderten. Verschwindet nur der Vorschlag, leert document_gone, was schon zu ist.
CREATE TRIGGER ticket_copy_gone AFTER UPDATE OF person_gone, state, result ON ticket
BEGIN
  UPDATE ticket SET evidence = NULL WHERE evidence IS NOT NULL
    AND (case_key = coalesce(NEW.case_key, NEW.id) OR id = NEW.id OR (id = NEW.case_key AND case_key IS NULL))
    AND (person_gone > 0 OR (document_id IS NULL AND substr(subject, 1, instr(subject, ':')) IN ('vorschlag:', 'grafik:', 'folien:', 'entwurf:')))
    AND NOT (kind IN ('insult', 'threat', 'private_data', 'identity', 'unlawful') AND EXISTS (SELECT 1 FROM ticket t
      WHERE (t.case_key = coalesce(NEW.case_key, NEW.id) OR t.id = NEW.id OR (t.id = NEW.case_key AND t.case_key IS NULL))
        AND (t.state <> 'closed' OR t.result = 'hidden')));
END;

-- Der geheime Link zu einem Entwurf, den das Team nach einer Meldung abgeschaltet hat, oder vorläufig die Seite («system»). Solange die Zeile da ist, zeigt der
-- Link nichts, und es gibt keinen neuen. document.hidden_at taugt dafür nicht, denn das setzt und löscht jede Fassung.
CREATE TABLE link_gate (
  document_id        TEXT PRIMARY KEY REFERENCES document (id) ON DELETE CASCADE,
  closed_at          TEXT NOT NULL,
  closed_by          TEXT NOT NULL,
  rule               TEXT NOT NULL,                                   -- Kennung aus /regeln
  reason             TEXT CHECK (length(reason) <= 1000)              -- Satz an die Person, sieht nur sie und das Team
) STRICT;

-- Vorläufig verborgen: höchstens einmal je Fassung, Profil oder Entwurf. Beim Entwurf geht nur der geheime Link zu, und als Nummer steht 0. Nach «bleibt sichtbar» (released_at) verbirgt die Seite dasselbe nie mehr von selbst.
CREATE TABLE precaution (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id        TEXT REFERENCES document (id) ON DELETE CASCADE,
  number             INTEGER,
  member_id          TEXT REFERENCES member (id) ON DELETE CASCADE,   -- bei einem Profil
  ticket_id          TEXT REFERENCES ticket (id) ON DELETE SET NULL,
  hidden_at          TEXT,                                            -- NULL = das Team hat vorher entschieden
  released_at        TEXT,
  CHECK ((document_id IS NULL) = (number IS NULL) AND (document_id IS NULL) <> (member_id IS NULL)),
  UNIQUE (document_id, number),
  UNIQUE (member_id)
) STRICT;
-- «Bleibt sichtbar», nachdem die Person schon alles zurückgenommen hat: Es gibt keine Fassung mehr, die das Team wieder zeigen könnte. Der geheime Link soll
-- trotzdem wieder gehen, denn an der Meldung war nichts dran.
-- Beim Link zu einem Entwurf (number = 0) ist es ein anderer Entscheid. Er öffnet nichts, was an einer Fassung verborgen ist.
CREATE TRIGGER precaution_released AFTER UPDATE OF released_at ON precaution WHEN NEW.released_at IS NOT NULL AND NEW.number > 0
BEGIN
  UPDATE document SET hidden_at = NULL WHERE id = NEW.document_id AND NOT EXISTS (SELECT 1 FROM edition WHERE document_id = NEW.document_id AND state = 'hidden');
END;
