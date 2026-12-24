-- Dokumente: Vorschlag, eigene Grafik und Folien teilen sich alles. Hier liegt die private Arbeitsfassung.

CREATE TABLE document (
  id                 TEXT PRIMARY KEY CHECK (length(id) BETWEEN 20 AND 40), -- zufällig und schon im Browser erzeugt. Zweimal senden legt nichts doppelt an
  code               TEXT NOT NULL UNIQUE CHECK (length(code) = 6),
  kind               TEXT NOT NULL CHECK (kind IN ('proposal', 'chart', 'deck')),
  owner_id           TEXT NOT NULL REFERENCES member (id) ON DELETE CASCADE,
  title              TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 160),
  draft              TEXT NOT NULL CHECK (json_valid(draft) AND length(draft) <= 200000), -- Arbeitsfassung
  revision           INTEGER NOT NULL DEFAULT 1,             -- steigt bei jedem Speichern. Eine alte Nummer gibt einen Konflikt
  share_token        TEXT UNIQUE,                            -- 128 Bit, NULL = kein Link. Im Klartext, damit die Person ihn wieder sieht. Wer hier lesen kann, liest auch den Entwurf
  public_edition     INTEGER,                                -- neuste öffentliche Fassung. Setzt nur die Datenbank selbst (edition_moves)
  hidden_at          TEXT,                                   -- verborgen seit. Solange zeigt auch der geheime Link nichts. Bleibt stehen, wenn die Person danach alles zurücknimmt, bis das Team etwas zeigt oder freigibt. Setzt nur die Datenbank selbst (edition_moves, precaution_released)
  last_number        INTEGER NOT NULL DEFAULT 0,             -- höchste Nummer, die es je gab. Auch nach dem Löschen bekommt keine zweite Fassung dieselbe, sonst zeigte ein Zitat einen anderen Text
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  deleted_at         TEXT                                    -- Papierkorb. Alle Fassungen sind sofort endgültig weg, nur die Arbeitsfassung bleibt noch 30 Tage
) STRICT;
CREATE INDEX document_owner ON document (owner_id, kind, updated_at);
CREATE INDEX document_public ON document (kind, public_edition) WHERE public_edition IS NOT NULL;

-- Verlauf der Arbeitsfassung, höchstens 40 je Dokument. Benannte bleiben, die ältesten unbenannten fallen zuerst weg.
CREATE TABLE document_snapshot (
  document_id        TEXT NOT NULL REFERENCES document (id) ON DELETE CASCADE,
  revision           INTEGER NOT NULL,
  name               TEXT NOT NULL DEFAULT '' CHECK (length(name) <= 80),
  content            TEXT NOT NULL CHECK (json_valid(content) AND length(content) <= 200000),
  created_at         TEXT NOT NULL,
  PRIMARY KEY (document_id, revision)
) STRICT;

CREATE TRIGGER document_starts_private BEFORE INSERT ON document WHEN NEW.public_edition IS NOT NULL OR NEW.share_token IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'document: beginnt privat'); END;
-- Aus dem Papierkorb kommt etwas immer privat zurück. Darum entsteht dort auch kein Link (und keine Fassung, siehe edition_not_in_trash).
CREATE TRIGGER document_in_trash BEFORE UPDATE OF share_token ON document WHEN NEW.share_token IS NOT NULL AND NEW.deleted_at IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'document: liegt im Papierkorb'); END;
