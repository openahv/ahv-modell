-- Verwaltung: Protokoll und Einstellungen des Teams.

-- Jede Handlung des Teams und jede automatische. Drei Jahre lang unveränderlich. actor_id = «system» bei automatischen. Ohne Inhalt der Meldung.
CREATE TABLE audit_log (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  at                 TEXT NOT NULL,
  actor_id           TEXT NOT NULL,
  action             TEXT NOT NULL,                                   -- «edition.approve», «ticket.show_contact», «switch.set»
  object             TEXT NOT NULL,                                   -- «vorschlag:K7M2QX/1», «konto:<member.id>», «meldung:<code>». Nie ein Name
  reason             TEXT NOT NULL CHECK (trim(reason) <> '')         -- Kennung der Regel oder ein Satz ohne Namen. Ohne Grund kein Eintrag, und ohne Eintrag geschieht nichts
) STRICT;
CREATE INDEX audit_log_action ON audit_log (action, object, at);
-- «INSERT OR REPLACE» löscht die alte Zeile, ohne dass eine der Regeln unten greift
CREATE TRIGGER audit_log_no_replace BEFORE INSERT ON audit_log WHEN EXISTS (SELECT 1 FROM audit_log WHERE id = NEW.id)
BEGIN SELECT RAISE(ABORT, 'audit_log: unveränderlich'); END;
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log: unveränderlich'); END;
CREATE TRIGGER audit_log_no_early_delete BEFORE DELETE ON audit_log
WHEN OLD.at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-3 years')
BEGIN SELECT RAISE(ABORT, 'audit_log: erst nach drei Jahren'); END;

-- Werte, die kein Ja oder Nein sind: Ferien, Dienst, Vertretung, neue Personen pro Woche, Tagesmenge und Anbieter der KI.
CREATE TABLE setting (
  name               TEXT PRIMARY KEY CHECK (name IN ('away_from', 'away_until', 'on_duty', 'deputy', 'new_publishers_per_week', 'chat_per_day', 'chat_provider')),
  value              TEXT NOT NULL,
  changed_at         TEXT NOT NULL,
  changed_by         TEXT NOT NULL,
  CHECK (name <> 'chat_per_day' OR (value NOT GLOB '*[^0-9]*' AND CAST(value AS INTEGER) BETWEEN 0 AND 120)) -- feste Obergrenze gegen eine hohe Rechnung
) STRICT;
