-- Zweite, eigene Datenbank mit Löschliste und Riegel.
-- Sie darf nie zusammen mit der Hauptdatenbank zurückgespielt werden. Sonst käme wieder, was Menschen gelöscht und das Team verborgen hat.
-- Nur zufällige Kennungen, kein Name und keine Mail. Einträge fallen nach 60 Tagen weg, denn die älteste Sicherung ist 30 Tage alt.
--
-- Eintragen: nur über rememberGone() und forgetGone() aus src/kern/loeschliste.js. Beim Löschen zuerst hier, dann in der Hauptdatenbank. Bei allem
-- anderen gleich danach. Jede Nacht vergleicht eine Aufgabe beide und trägt nach, was in der Hauptdatenbank noch zu sehen ist. Einen gelöschten
-- privaten Entwurf sieht sie dort nicht mehr. Darum zählt bei «erased» die Reihenfolge: ohne Eintrag hier kein Löschen dort.
-- Zurückspielen: 1. Riegel zu. 2. Zurückspielen. 3. Alle Sitzungen, geheimen Links und Einladungen löschen. 4. Diese Liste anwenden. 5. Stichprobe. 6. Riegel auf.
-- Jeder Schritt ist ein Befehl, server/betrieb/zurueckspielen.md führt hindurch. Was ein Eintrag dabei bewirkt, steht in src/konten/wiederherstellen.js.

CREATE TABLE stop_list (
  subject            TEXT NOT NULL,                          -- member.id, document.id, note.id, ticket.id oder die Kennung eines Passkeys oder einer App
  what               TEXT NOT NULL CHECK (what IN (
                       'erased',                             -- Konto, Dokument, Notiz oder eigene Meldung gelöscht
                       'editions_erased',                    -- Einwilligung widerrufen oder im Papierkorb: alle Fassungen bis zu diesem Zeitpunkt weg
                       'hidden', 'withdrawn',                -- alle erschienenen Fassungen verborgen oder zurückgezogen
                       'link_closed',                        -- geheimer Link zu einem gemeldeten Entwurf geschlossen. Was erschienen ist, bleibt sichtbar
                       'blocked', 'team_ended',              -- Konto gesperrt, Rolle im Team beendet
                       'revoked',                            -- Bestätigung der Person entzogen
                       'renamed',                            -- neuer Name. Den Namen kennt die Liste nicht, darum bleibt nach dem Zurückspielen alles zu, bis das Team ihn neu einträgt
                       'factor_removed',                     -- Passkey oder App entfernt, zum Beispiel nach einem Diebstahl. Mit member.id: alle zusammen
                       'password_gone',                      -- Passwort geändert oder entfernt
                       'mail_changed',                       -- neue Mail-Adresse. Die neue kennt die Liste nicht, und die alte gehört vielleicht jemand anderem
                       'codes_gone')),                       -- Ersatzcodes erneuert. Mit «#3» am Ende: nur dieser eine, weil benutzt
  at                 TEXT NOT NULL,
  PRIMARY KEY (subject, what)                                -- «wieder zeigen» und «entsperren» löschen den Eintrag
) STRICT;
CREATE INDEX stop_list_at ON stop_list (at);

-- Zählt jede Änderung an der Liste, auch das Streichen. Daran sieht der Server, ob die Liste im Speicher noch stimmt.
CREATE TABLE list_change (
  id                 INTEGER PRIMARY KEY CHECK (id = 1),
  number             INTEGER NOT NULL DEFAULT 0,
  copied             INTEGER NOT NULL DEFAULT -1             -- bis zu dieser Änderung liegt sie im Speicher
) STRICT;
INSERT INTO list_change (id) VALUES (1);
CREATE TRIGGER stop_list_added AFTER INSERT ON stop_list BEGIN UPDATE list_change SET number = number + 1 WHERE id = 1; END;
CREATE TRIGGER stop_list_moved AFTER UPDATE ON stop_list BEGIN UPDATE list_change SET number = number + 1 WHERE id = 1; END;
CREATE TRIGGER stop_list_struck AFTER DELETE ON stop_list BEGIN UPDATE list_change SET number = number + 1 WHERE id = 1; END;

-- Der Riegel liegt hier, weil das Zurückspielen ihn in der Hauptdatenbank mitnähme. Ist er zu, zeigt der Server nur die gebauten Seiten und nimmt nichts an.
CREATE TABLE gate (
  id                 INTEGER PRIMARY KEY CHECK (id = 1),
  is_open            INTEGER NOT NULL CHECK (is_open IN (0, 1)),
  reason             TEXT NOT NULL DEFAULT '' CHECK (length(reason) <= 200),
  changed_at         TEXT NOT NULL
) STRICT;

-- Eine neue Datenbank beginnt offen. Fehlt diese Zeile oder antwortet die Datenbank nicht, bleibt alles zu.
INSERT INTO gate (id, is_open, changed_at) VALUES (1, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
