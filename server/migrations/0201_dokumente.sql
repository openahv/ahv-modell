-- Dokumente: Vorschlag, eigene Grafik und Folien teilen sich alles. Hier liegt die private Arbeitsfassung.

CREATE TABLE document (
  id                 TEXT PRIMARY KEY CHECK (length(id) BETWEEN 20 AND 40), -- zufällig und schon im Browser erzeugt. Zweimal senden legt nichts doppelt an
  code               TEXT NOT NULL UNIQUE CHECK (length(code) = 6),
  kind               TEXT NOT NULL CHECK (kind IN ('proposal', 'chart', 'deck')),
  owner_id           TEXT NOT NULL REFERENCES member (id) ON DELETE CASCADE,
  title              TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 160),
  kb                 INTEGER NOT NULL GENERATED ALWAYS AS ((length(CAST(title AS BLOB)) + length(CAST(draft AS BLOB)) + 1023) / 1024) STORED, -- Grösse für den Platz im Konto (0203_platz.sql)
  draft              TEXT NOT NULL CHECK (json_valid(draft) AND length(draft) <= 200000), -- Arbeitsfassung
  revision           INTEGER NOT NULL DEFAULT 1,             -- steigt bei jedem Speichern. Eine alte Nummer gibt einen Konflikt
  share_token        TEXT UNIQUE,                            -- 128 Bit, NULL = kein Link. Im Klartext, damit die Person ihn wieder sieht. Wer hier lesen kann, liest auch den Entwurf
  public_edition     INTEGER,                                -- neuste öffentliche Fassung. Setzt nur die Datenbank selbst (edition_moves)
  hidden_at          TEXT,                                   -- verborgen seit. Vorläufig verborgen zeigt auch der geheime Link nichts (link_state). Bleibt stehen, wenn die Person danach alles zurücknimmt, bis das Team etwas zeigt oder freigibt. Setzt nur die Datenbank selbst (edition_moves, precaution_released)
  last_number        INTEGER NOT NULL DEFAULT 0,             -- höchste Nummer, die es je gab. Auch nach dem Löschen bekommt keine zweite Fassung dieselbe, sonst zeigte ein Zitat einen anderen Text
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  deleted_at         TEXT                                    -- Papierkorb. Alle Fassungen sind sofort endgültig weg, nur die Arbeitsfassung bleibt noch 30 Tage
) STRICT;
CREATE INDEX document_owner ON document (owner_id, kind, updated_at);
CREATE INDEX document_public ON document (kind, public_edition) WHERE public_edition IS NOT NULL;

-- Verlauf der Arbeitsfassung, höchstens 40 je Dokument. Benannte bleiben. Von den anderen fällt zuerst weg, was am selben Tag noch einen jüngeren hat.
CREATE TABLE document_snapshot (
  document_id        TEXT NOT NULL REFERENCES document (id) ON DELETE CASCADE,
  revision           INTEGER NOT NULL,
  name               TEXT NOT NULL DEFAULT '' CHECK (length(name) <= 80),
  kb                 INTEGER NOT NULL GENERATED ALWAYS AS ((length(CAST(content AS BLOB)) + 1023) / 1024) STORED, -- steht vor dem Inhalt, so liest ihn eine Summe nicht mit
  content            TEXT NOT NULL CHECK (json_valid(content) AND length(content) <= 200000),
  created_at         TEXT NOT NULL,
  PRIMARY KEY (document_id, revision)
) STRICT;

CREATE TRIGGER document_starts_private BEFORE INSERT ON document WHEN NEW.public_edition IS NOT NULL OR NEW.share_token IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'document: beginnt privat'); END;
-- Aus dem Papierkorb kommt etwas immer privat zurück. Darum entsteht dort auch kein Link (und keine Fassung, siehe edition_not_in_trash).
CREATE TRIGGER document_in_trash BEFORE UPDATE OF share_token ON document WHEN NEW.share_token IS NOT NULL AND NEW.deleted_at IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'document: liegt im Papierkorb'); END;

-- Ein eigenes Dokument mit seinem Stand, nur für die Person, der es gehört. Den Stand leitet einzig diese Sicht ab. Verborgen geht allem vor, denn solange
-- zeigt auch der geheime Link nichts. Danach zählt die neuste Fassung, falls sie wartet oder abgelehnt ist. Was sonst öffentlich ist, sagt public_edition.
-- Eine zurückgenommene Fassung, die nie erschien, hat niemand gesehen. Sie ändert am Stand nichts.
CREATE VIEW own_document AS
SELECT d.*,
       CASE WHEN d.hidden_at IS NOT NULL THEN 'hidden'
            WHEN n.withdrawn_at IS NULL AND n.state IN ('waiting', 'rejected') THEN n.state
            WHEN d.public_edition IS NOT NULL THEN 'public'
            WHEN EXISTS (SELECT 1 FROM edition e WHERE e.document_id = d.id AND e.published_at IS NOT NULL AND e.withdrawn_at IS NOT NULL) THEN 'withdrawn'
            WHEN d.share_token IS NOT NULL THEN 'link'
            ELSE 'private' END AS status,
       coalesce(n.title <> d.title OR n.content <> d.draft, 0) AS changed_since_edition
FROM document d
LEFT JOIN edition n ON n.document_id = d.id AND n.number = (SELECT max(number) FROM edition WHERE document_id = d.id);
