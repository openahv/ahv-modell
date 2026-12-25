-- Konto, Profil, Bestätigung der Person, Einwilligung. Alle anderen Bausteine kennen nur member.id, role und status.

CREATE TABLE member (
  id                 TEXT PRIMARY KEY REFERENCES auth_user (id) ON DELETE CASCADE,
  status             TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')), -- blocked: Anmelden geht noch, aber nur zum Herausgeben und Löschen. Alles Öffentliche der Person ist zu
  role               TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'team')),
  created_at         TEXT NOT NULL,
  notice_seen        TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(notice_seen)), -- welche Hinweise schon weggeklickt sind («Ihr Vorschlag ergibt neu …»). Setzt PUT /account/notices
  reset_from         TEXT,                                   -- das Team hat alle Faktoren entfernt. Ab dann genügt der Code aus der Mail, um neue einzurichten, vorher nichts. Leer, sobald wieder einer da ist
  last_seen_on       TEXT,                                   -- nur der Tag. Nach 24 Monaten ohne Besuch und nach zwei Mails löscht die nächtliche Aufgabe Konten, von denen nichts öffentlich ist
  unused_mails       INTEGER NOT NULL DEFAULT 0 CHECK (unused_mails BETWEEN 0 AND 2), -- wie viele dieser zwei Mails schon gingen. Der nächste Besuch stellt es auf 0
  unused_mailed_on   TEXT
) STRICT;

-- Öffentliche Angaben zur Person. Name, Tätigkeit und «spricht für» hat ein Mensch im Team angesehen, bevor sie jemand liest.
CREATE TABLE profile (
  member_id             TEXT PRIMARY KEY REFERENCES member (id) ON DELETE CASCADE,
  handle                TEXT UNIQUE CHECK (handle IS NULL OR (handle GLOB '[a-z]*' AND handle NOT GLOB '*[^a-z0-9-]*' AND length(handle) BETWEEN 3 AND 40)), -- Adresse /person/<handle>. Bildet der Server aus dem bestätigten Namen, niemand wählt sie. NULL = noch nicht bestätigt
  link_code             TEXT UNIQUE CHECK (link_code IS NULL OR length(link_code) = 6), -- Adresse für den «Link zurück», /person/<CODE>. Führt zum Profil, sobald man es sieht. Vorher dieselbe Antwort wie bei einer unbekannten Adresse
  display_name          TEXT NOT NULL CHECK (length(display_name) BETWEEN 2 AND 80),
  headline              TEXT NOT NULL DEFAULT '' CHECK (length(headline) <= 120),     -- Tätigkeit in einer Zeile. Steht immer mit dem Zusatz «eigene Angabe»
  speaks_for            TEXT NOT NULL DEFAULT '' CHECK (length(speaks_for) <= 120),   -- leer = «in eigenem Namen». Gleicher Text = gemeinsamer Platz im Los
  speaks_for_confirmed_at TEXT,                              -- die Organisation hat bestätigt, dass diese Person für sie spricht. Das gilt für die Person, nicht für einen einzelnen Vorschlag
  pending               TEXT CHECK (pending IS NULL OR (json_valid(pending) AND length(pending) <= 1000)), -- neuer Name, neue Tätigkeit oder neues «spricht für», wartet auf das Team. Bis dahin gilt das alte
  pending_since         TEXT,
  answer                TEXT CHECK (answer IS NULL OR (json_valid(answer) AND length(answer) <= 1500)), -- was das Team abgelehnt hat und warum. Sieht nur die Person, bis sie wieder etwas ändert
  about                 TEXT NOT NULL DEFAULT '' CHECK (length(about) <= 1200),       -- eigene Worte, erscheint sofort und wird nachher angeschaut
  website               TEXT CHECK (website IS NULL OR website LIKE 'https://%'),
  text_changed_at       TEXT,                                -- «about», «website» oder Interessen neu und noch nicht angeschaut. Jede Änderung wird so ein Fall
  interests             TEXT CHECK (interests IS NULL OR (json_valid(interests) AND json_type(interests) = 'array' AND length(interests) <= 8000)), -- NULL = noch nicht beantwortet, [] = «keine», bewusst gewählt. Erscheint sofort, ausser nach Ablauf der Bestätigung
  interests_updated_at  TEXT,
  visible               INTEGER NOT NULL DEFAULT 0 CHECK (visible IN (0, 1)),
  hidden_at             TEXT,                                -- vom Team verborgen, oder vorläufig von der Seite
  hidden_by             TEXT,                                -- member.id des Teams oder «system»
  hidden_rule           TEXT,
  hidden_reason         TEXT CHECK (hidden_reason IS NULL OR (hidden_at IS NOT NULL AND length(hidden_reason) <= 1000)), -- Satz des Teams an die Person, sieht nur sie. NULL = vorläufig verborgen
  revision              INTEGER NOT NULL DEFAULT 1,
  updated_at            TEXT NOT NULL,
  CHECK ((speaks_for = '') = (speaks_for_confirmed_at IS NULL)), -- unbestätigt steht es nur in «pending»
  CHECK ((pending IS NULL) = (pending_since IS NULL)),
  CHECK ((hidden_at IS NULL) = (hidden_by IS NULL) AND (hidden_at IS NULL) = (hidden_rule IS NULL)),
  CHECK (hidden_by IS NULL OR hidden_by <> member_id)
) STRICT;
CREATE INDEX profile_pending ON profile (pending_since) WHERE pending IS NOT NULL;

-- Ausdrückliche Einwilligung (Art. 6 Abs. 7 DSG). «account» beim Eröffnen, «publish» einmal je Dokument, vor der ersten Fassung.
CREATE TABLE consent (
  id                 TEXT PRIMARY KEY,
  member_id          TEXT NOT NULL REFERENCES member (id) ON DELETE CASCADE,
  purpose            TEXT NOT NULL CHECK (purpose IN ('account', 'publish')),
  object             TEXT,                                   -- bei «publish» die Kennung des Dokuments
  text_version       TEXT NOT NULL,                          -- welcher Wortlaut galt
  given_at           TEXT NOT NULL,
  withdrawn_at       TEXT,
  CHECK ((purpose = 'publish') = (object IS NOT NULL)),
  CHECK (purpose = 'publish' OR withdrawn_at IS NULL)        -- wer die Einwilligung fürs Konto zurückzieht, löscht das Konto. Dazwischen gibt es nichts
) STRICT;
CREATE INDEX consent_member ON consent (member_id, purpose);

-- Zehn Ersatzcodes, gleich für alle Konten. Die der Bibliothek hängen am App-Code und helfen nicht, wenn jemand nur einen Passkey hat.
-- Anzeige: «3-K7M2Q-9TR4W», die Nummer vorn erspart zehn Prüfungen.
CREATE TABLE recovery_code (
  member_id          TEXT NOT NULL REFERENCES member (id) ON DELETE CASCADE,
  number             INTEGER NOT NULL CHECK (number BETWEEN 1 AND 10),
  code_hash          TEXT NOT NULL CHECK (code_hash LIKE '$argon2id$%'), -- geschützt wie ein Passwort, weil weniger als 112 Bit Zufall (ASVS 6.5.2)
  created_at         TEXT NOT NULL,
  used_at            TEXT,
  kept               INTEGER NOT NULL DEFAULT 0 CHECK (kept IN (0, 1)), -- 1, sobald die Person sagt, dass sie die zehn abgelegt hat
  PRIMARY KEY (member_id, number)
) STRICT;

-- Sechs Ziffern per Mail: Konto eröffnen, nach zu vielen Versuchen wieder hinein, Gerät verloren, neue Adresse. Ein Code gilt zehn Minuten und einmal.
-- Eine begonnene Registrierung legt noch kein Konto an. Kommt der Code nie, ist die Adresse nach spätestens zwei Stunden weg.
CREATE TABLE mail_code (
  id                 TEXT PRIMARY KEY,                       -- beim Eröffnen kennt sie nur der Browser, der begonnen hat
  purpose            TEXT NOT NULL CHECK (purpose IN ('signup', 'unlock', 'recovery', 'change_email', 'access')), -- «access»: Es ging keine Mail mehr hinaus, darum gilt dieser Code für jeden Weg zurück ins Konto
  email              TEXT NOT NULL COLLATE NOCASE,
  member_id          TEXT REFERENCES member (id) ON DELETE CASCADE, -- beim Eröffnen leer, bis der Code ein Konto ergeben hat
  code_hash          TEXT NOT NULL,                          -- Prüfwert mit unserem Geheimnis. Sechs Ziffern liessen sich sonst durchprobieren
  data               TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(data) AND length(data) <= 400), -- Wortlaut der Einwilligung, Einladung
  wrong              INTEGER NOT NULL DEFAULT 0 CHECK (wrong BETWEEN 0 AND 50), -- falsche Eingaben, alle Anschlüsse zusammen
  created_at         TEXT NOT NULL,
  expires_at         TEXT NOT NULL,
  CHECK (purpose = 'signup' OR member_id IS NOT NULL)
) STRICT;
CREATE INDEX mail_code_email ON mail_code (email, purpose, created_at);
CREATE INDEX mail_code_age ON mail_code (created_at);

-- Domains von Organisationen, von einem Menschen einmal angesehen. Danach geht die nächste Person derselben Organisation schneller.
CREATE TABLE org_domain (
  domain             TEXT PRIMARY KEY CHECK (domain = lower(domain) AND domain NOT GLOB '*[^a-z0-9.-]*' AND domain LIKE '%_._%'),
  organisation       TEXT NOT NULL CHECK (length(organisation) BETWEEN 2 AND 120),
  audience           TEXT NOT NULL CHECK (audience IN ('staff', 'students', 'alumni', 'mixed')), -- steht so im öffentlichen Satz
  staff_page         TEXT CHECK (staff_page IS NULL OR staff_page LIKE 'https://%'),
  checked_by         TEXT NOT NULL,
  checked_at         TEXT NOT NULL
) STRICT;

-- Die Wege vouch, signature, edu_id und e_id gehören zum Ausbau. Sie stehen schon da, weil sich eine solche Liste später nur mit Aufwand ändern lässt.
CREATE TABLE verification (
  id                 TEXT PRIMARY KEY,
  member_id          TEXT NOT NULL REFERENCES member (id) ON DELETE CASCADE,
  method             TEXT NOT NULL CHECK (method IN ('org_email', 'back_link', 'call', 'vouch', 'signature', 'edu_id', 'e_id')),
  place              TEXT CHECK (place IS NULL OR place IN ('org_page', 'own_site', 'linkedin', 'orcid', 'other')), -- nur bei back_link
  strength           TEXT NOT NULL CHECK (strength IN ('strong', 'weak')),
  status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'rejected', 'expired', 'revoked')),
  confirmed_name     TEXT,                                   -- der bestätigte Name. Nur unter ihm erscheint etwas
  pending_email      TEXT,                                   -- Adresse der Organisation, nur bis zum Entscheid, höchstens 30 Tage (nächtliche Aufgabe)
  code_hash          TEXT,                                   -- Prüfwert des Codes aus der Mail, 10 Minuten gültig, 5 Versuche. Leer = die Adresse gehört der Person
  code_expires_at    TEXT,
  code_attempts      INTEGER NOT NULL DEFAULT 0 CHECK (code_attempts BETWEEN 0 AND 5),
  proof_domain       TEXT CHECK (proof_domain IS NULL OR length(proof_domain) <= 253),
  proof_url          TEXT CHECK (proof_url IS NULL OR (proof_url LIKE 'https://%' AND length(proof_url) <= 500)), -- die nächtliche Aufgabe leert sie, sobald die Bestätigung nicht mehr gilt
  public_label       TEXT NOT NULL DEFAULT '' CHECK (length(public_label) <= 240), -- «Person bestätigt über …»
  requested_at       TEXT NOT NULL,
  submitted_at       TEXT,                                   -- dem Team vorgelegt, von da an läuft die Frist. Leer = die Person ist noch dran
  findings           TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(findings) AND length(findings) <= 1000), -- was die Seite selbst geprüft hat, zum Beispiel «Link gefunden». Nur für die Prüfkarte
  reason             TEXT CHECK (reason IS NULL OR length(reason) <= 1000), -- Grund bei einem Nein oder einem Entzug. Sieht nur die Person
  decided_at         TEXT,
  decided_by         TEXT,
  expires_at         TEXT,
  reminded           INTEGER NOT NULL DEFAULT 0 CHECK (reminded BETWEEN 0 AND 2), -- wie viele Mails vor dem Ablauf schon gingen
  CHECK (method = 'back_link' OR place IS NULL),
  -- Nach dem Entscheid bleibt von der Mail nur die Domain
  CHECK (status = 'pending' OR (pending_email IS NULL AND code_hash IS NULL)),
  -- Bestätigt ist nur, was ein anderer Mensch bestätigt hat
  CHECK (status <> 'confirmed' OR (decided_by IS NOT NULL AND decided_by <> member_id AND decided_at IS NOT NULL
         AND confirmed_name IS NOT NULL AND public_label <> '' AND expires_at IS NOT NULL))
) STRICT;
CREATE INDEX verification_member ON verification (member_id, status);
CREATE INDEX verification_waiting ON verification (submitted_at) WHERE status = 'pending';

-- Einladung für die ersten Fachleute. Das Team schreibt an eine Adresse, die auf der Webseite der Organisation steht. Wer sie einlöst, hat den
-- Beleg «Mail der Organisation» schon erbracht. Beim Einlösen kommt zusätzlich der sechsstellige Code an dieselbe Adresse, ein weitergeleiteter
-- Link allein genügt also nicht. So braucht der kleine Test keine offene Registrierung.
CREATE TABLE invitation (
  id                 TEXT PRIMARY KEY,                       -- für die Liste «offene Einladungen» in der Verwaltung
  token_hash         TEXT NOT NULL UNIQUE,                   -- nie der Token selbst
  email              TEXT,                                   -- nach dem Einlösen oder Ablauf leer
  org_domain         TEXT NOT NULL,
  organisation       TEXT NOT NULL CHECK (length(organisation) BETWEEN 2 AND 120),
  invited_by         TEXT NOT NULL,                          -- «befehl» beim ersten Konto des Teams
  role               TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'team')), -- «team» setzt nur der Befehl in server/betrieb/, nie die Schnittstelle
  created_at         TEXT NOT NULL,
  expires_at         TEXT NOT NULL,                          -- 14 Tage
  used_at            TEXT,
  CHECK (used_at IS NULL OR email IS NULL)
) STRICT;

-- Was mit dem eigenen Konto geschah. Sieht die Person selbst. Ohne IP-Adresse. Die nächtliche Aufgabe löscht nach 12 Monaten.
CREATE TABLE security_event (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id          TEXT NOT NULL REFERENCES member (id) ON DELETE CASCADE,
  kind               TEXT NOT NULL CHECK (kind IN ('sign_in', 'sign_in_failed', 'password_changed', 'email_changed',
                       'factor_added', 'factor_removed', 'codes_renewed', 'recovery_used', 'sessions_ended', 'exported')),
  at                 TEXT NOT NULL,
  device             TEXT CHECK (device IS NULL OR length(device) <= 60)
) STRICT;
CREATE INDEX security_event_member ON security_event (member_id, at);

-- Nach Ablauf erscheint nichts Neues, auch keine eigenen Worte, keine Webseite und keine Interessen. Vor der ersten Bestätigung liest sie ohnehin niemand.
CREATE TRIGGER profile_words_need_person BEFORE UPDATE OF about, website, interests ON profile
WHEN OLD.handle IS NOT NULL AND (NEW.about IS NOT OLD.about OR NEW.website IS NOT OLD.website OR NEW.interests IS NOT OLD.interests)
 AND NOT EXISTS (SELECT 1 FROM verification v WHERE v.member_id = NEW.member_id AND v.status = 'confirmed')
BEGIN SELECT RAISE(ABORT, 'profile: zuerst neu bestätigen'); END;
