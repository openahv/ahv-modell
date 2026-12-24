-- Betrieb: Notbremsen, Zähler, Warteliste für Mails, Läufe von selbst.
-- Alle Bausteine benutzen diese Tabellen nur über src/plattform/ und src/kern/.

-- Notbremsen, die das Team ohne neuen Bau umlegt. «sign_in» ist für eine Lücke in der Anmeldung: Niemand kommt mehr hinein, alle Sitzungen ruhen,
-- lesen geht weiter. Weil dann auch das Team draussen ist, öffnet ihn nur ein Befehl in server/betrieb/ wieder.
CREATE TABLE switch (
  name               TEXT PRIMARY KEY CHECK (name IN ('platform', 'sign_in', 'registration', 'publishing', 'chat', 'tickets')),
  is_on              INTEGER NOT NULL CHECK (is_on IN (0, 1)),
  changed_at         TEXT NOT NULL,
  changed_by         TEXT                                    -- NULL = automatisch, zum Beispiel nach einem harten Fehler der KI
) STRICT;
-- Fehlt eine Zeile, gilt der Schalter als aus. Die KI beginnt aus, sie öffnet erst nach bestandener Messung.
INSERT INTO switch (name, is_on, changed_at) VALUES
  ('platform', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), ('sign_in', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), ('registration', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('publishing', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), ('chat', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), ('tickets', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

-- Zähler für Grenzen: Versuche bei der Anmeldung, Mails, Meldungen, Kontingent der KI. Nach 24 Stunden gelöscht.
-- «name» enthält nie eine IP-Adresse, höchstens einen Prüfwert mit täglich neuem Zusatz.
CREATE TABLE counter (
  name               TEXT NOT NULL CHECK (length(name) <= 120),
  period             TEXT NOT NULL,                           -- «2027-03-01» oder «2027-03-01T10»
  value              INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (name, period)
) STRICT;
CREATE INDEX counter_period ON counter (period);

-- Mails, die nicht sofort gehen müssen (Freigabe, Antwort, dringender Fall). Fällt der Maildienst aus, versucht es der nächste Lauf wieder.
-- Hier steht nie eine Adresse und nie ein Inhalt, nur welche Vorlage an wen. Codes für die Anmeldung gehen direkt und stehen nie hier.
CREATE TABLE mail_queue (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  template           TEXT NOT NULL,
  member_id          TEXT REFERENCES member (id) ON DELETE CASCADE,
  ticket_id          TEXT REFERENCES ticket (id) ON DELETE CASCADE,
  data               TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(data) AND length(data) <= 1000), -- Kennung und Datum, kein Name
  created_at         TEXT NOT NULL,
  attempts           INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 8),
  next_try_at        TEXT NOT NULL,
  CHECK ((member_id IS NULL) <> (ticket_id IS NULL))         -- genau ein Empfänger. Nach dem Versand wird die Zeile gelöscht
) STRICT;
CREATE INDEX mail_queue_next ON mail_queue (next_try_at);

-- Lief die Aufgabe? Steht in der Verwaltung («Letzte Sicherung heute 03.12 Uhr»). Bei «sicherung» zählt, wann die letzte vollständige Kopie beim
-- zweiten Anbieter lag. Ist das mehr als 36 Stunden her, geht jeden Tag eine Mail ans Team.
CREATE TABLE job_run (
  name               TEXT PRIMARY KEY,                        -- «sicherung», «aufraeumen», «fristen», «ki-pruefung»
  last_ok_at         TEXT,
  last_error_at      TEXT,
  last_error         TEXT NOT NULL DEFAULT '' CHECK (length(last_error) <= 200)
) STRICT;
