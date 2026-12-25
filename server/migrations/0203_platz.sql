-- Platz je Konto. Arbeitsfassungen, Papierkorb, Verlauf und Notizen zählen zusammen, damit kein einzelnes Konto die Datenbank für alle füllt.
--
-- Gezählt wird in Kilobytes zu 1024 Bytes, jede Zeile aufgerundet. So kostet auch eine winzige Zeile etwas, und beim Tippen ändert sich die Zahl nur selten.
-- Zusammengerechnet wird beim Speichern nie: Jede Regel hier zählt dazu oder zieht ab, was sich gerade ändert. Ist ein Konto voll, sagt die Datenbank Nein,
-- egal welcher Teil des Servers schreibt und wie viele Anfragen zugleich kommen. Kleiner werden darf ein Konto immer.

CREATE TABLE space (
  owner_id           TEXT PRIMARY KEY REFERENCES member (id) ON DELETE CASCADE,
  used               INTEGER NOT NULL DEFAULT 0,             -- Kilobytes
  notes              INTEGER NOT NULL DEFAULT 0              -- Zeilen in «note», auch die leeren von gelöschten Notizen
) STRICT;

-- Wie viel einem Konto zusteht. Dieselben Zahlen stehen in schnittstelle.yaml unter x-space, dort auch die Rechnung dazu. Ein Test vergleicht beide.
-- Hat ein Mensch im Team die Person einmal bestätigt, bleibt ihr der grössere Platz. Sonst wäre ein Konto plötzlich übervoll, nur weil zwei Jahre um sind
-- oder jemand sein Handy verlor.
CREATE VIEW own_space AS
SELECT s.owner_id, s.used, s.notes, 1000 AS most_notes,
       CASE WHEN EXISTS (SELECT 1 FROM verification v WHERE v.member_id = s.owner_id AND v.status IN ('confirmed', 'expired', 'revoked')) THEN 10240 ELSE 1024 END AS allowed
FROM space s;

-- Von vorn gezählt. Damit stellt die nächtliche Aufgabe die Zahlen richtig, falls sie je abweichen, zum Beispiel nach dem Zurückspielen einer Kopie, die
-- entstand, während jemand schrieb.
CREATE VIEW counted_space AS
SELECT m.id AS owner_id,
       (SELECT coalesce(sum(d.kb), 0) FROM document d WHERE d.owner_id = m.id)
       + (SELECT coalesce(sum(s.kb), 0) FROM document d JOIN document_snapshot s ON s.document_id = d.id WHERE d.owner_id = m.id)
       + (SELECT coalesce(sum(n.kb), 0) FROM note n WHERE n.owner_id = m.id) AS used,
       (SELECT count(*) FROM note n WHERE n.owner_id = m.id) AS notes
FROM member m;

CREATE TRIGGER space_begins AFTER INSERT ON member
BEGIN INSERT INTO space (owner_id) VALUES (NEW.id); END;

CREATE TRIGGER space_document_added AFTER INSERT ON document
BEGIN UPDATE space SET used = used + NEW.kb WHERE owner_id = NEW.owner_id; END;
CREATE TRIGGER space_document_changed AFTER UPDATE OF title, draft ON document WHEN NEW.kb <> OLD.kb
BEGIN UPDATE space SET used = used + NEW.kb - OLD.kb WHERE owner_id = NEW.owner_id; END;
-- Mit dem Verlauf zusammen und davor. Danach ist das Dokument schon weg, und die Regel für den Verlauf fände nicht mehr, wem er gehörte.
CREATE TRIGGER space_document_gone BEFORE DELETE ON document
BEGIN UPDATE space SET used = used - OLD.kb - (SELECT coalesce(sum(kb), 0) FROM document_snapshot WHERE document_id = OLD.id) WHERE owner_id = OLD.owner_id; END;

CREATE TRIGGER space_state_added AFTER INSERT ON document_snapshot
BEGIN UPDATE space SET used = used + NEW.kb WHERE owner_id = (SELECT owner_id FROM document WHERE id = NEW.document_id); END;
CREATE TRIGGER space_state_gone AFTER DELETE ON document_snapshot
BEGIN UPDATE space SET used = used - OLD.kb WHERE owner_id = (SELECT owner_id FROM document WHERE id = OLD.document_id); END;

CREATE TRIGGER space_note_added AFTER INSERT ON note
BEGIN UPDATE space SET used = used + NEW.kb, notes = notes + 1 WHERE owner_id = NEW.owner_id; END;
CREATE TRIGGER space_note_changed AFTER UPDATE ON note WHEN NEW.kb <> OLD.kb
BEGIN UPDATE space SET used = used + NEW.kb - OLD.kb WHERE owner_id = NEW.owner_id; END;
CREATE TRIGGER space_note_gone AFTER DELETE ON note
BEGIN UPDATE space SET used = used - OLD.kb, notes = notes - 1 WHERE owner_id = OLD.owner_id; END;

CREATE TRIGGER space_full BEFORE UPDATE OF used ON space
WHEN NEW.used > OLD.used AND NEW.used > (SELECT allowed FROM own_space WHERE owner_id = NEW.owner_id)
BEGIN SELECT RAISE(ABORT, 'space: Konto voll'); END;
CREATE TRIGGER space_notes_full BEFORE UPDATE OF notes ON space
WHEN NEW.notes > OLD.notes AND NEW.notes > (SELECT most_notes FROM own_space WHERE owner_id = NEW.owner_id)
BEGIN SELECT RAISE(ABORT, 'space: zu viele Notizen'); END;
