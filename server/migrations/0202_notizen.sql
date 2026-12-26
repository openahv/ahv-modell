-- Notizen. Privat, kein anderer Mensch liest sie, auch das Team nicht.

CREATE TABLE note (
  id                 TEXT PRIMARY KEY CHECK (length(id) BETWEEN 20 AND 40), -- im Browser erzeugt
  owner_id           TEXT NOT NULL REFERENCES member (id) ON DELETE CASCADE,
  document_id        TEXT REFERENCES document (id) ON DELETE CASCADE, -- NULL = Notiz zum Modell, nicht zu einem Vorschlag
  kb                 INTEGER NOT NULL GENERATED ALWAYS AS (CASE WHEN deleted_at IS NOT NULL THEN 0 ELSE (length(CAST(anchor AS BLOB)) + coalesce(length(CAST(anchor_detail AS BLOB)), 0)
                       + length(CAST(anchor_label AS BLOB)) + length(CAST(body AS BLOB)) + coalesce(length(CAST(seen AS BLOB)), 0) + length(CAST(model_version AS BLOB))
                       + length(CAST(model_commit AS BLOB)) + 1023) / 1024 END) STORED, -- Grösse für den Platz im Konto (0203_platz.sql). Gelöscht braucht sie keinen mehr. Hier muss jedes Feld stehen, dessen Länge aus dem Browser kommt
  anchor             TEXT NOT NULL CHECK (length(anchor) <= 200),     -- «regler:reference_age_men», «jahr:fund_ratio@2045», «quelle:…», «entscheid:C-2.1», «fakt:…»
  anchor_detail      TEXT CHECK (anchor_detail IS NULL OR json_valid(anchor_detail)), -- Textstelle mit Umgebung, zum Wiederfinden
  anchor_label       TEXT NOT NULL DEFAULT '' CHECK (length(anchor_label) <= 200), -- was dort stand, falls es den Anker nicht mehr gibt
  body               TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 4000),
  seen               TEXT CHECK (seen IS NULL OR (json_valid(seen) AND length(seen) <= 400)), -- was damals dastand. Einzige Modellzahl aus einem Browser, bleibt privat
  model_version      TEXT NOT NULL CHECK (length(model_version) <= 40),
  model_commit       TEXT NOT NULL CHECK (length(model_commit) <= 64),
  revision           INTEGER NOT NULL DEFAULT 1,
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  deleted_at         TEXT,                                   -- bleibt 30 Tage, damit andere Geräte vom Löschen erfahren
  CHECK (deleted_at IS NULL OR (body = ' ' AND anchor = '' AND anchor_detail IS NULL AND anchor_label = '' AND seen IS NULL AND model_version = '' AND model_commit = '')) -- und bis dahin ist sie wirklich leer
) STRICT;
CREATE INDEX note_owner ON note (owner_id, updated_at);
CREATE INDEX note_document ON note (document_id);
