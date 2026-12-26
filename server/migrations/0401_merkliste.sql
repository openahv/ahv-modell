-- Merkliste. Privat wie die Notizen.

CREATE TABLE shelf (
  member_id          TEXT NOT NULL REFERENCES member (id) ON DELETE CASCADE,
  ref                TEXT NOT NULL CHECK (length(ref) <= 120), -- «fakt:<name>», «grafik:<code>», «vorschlag:<code>»
  position           INTEGER NOT NULL,                       -- die Reihenfolge wird zur Reihenfolge der Folien
  added_at           TEXT NOT NULL,
  PRIMARY KEY (member_id, ref)
) STRICT;
