-- Anmeldung: Tabellen der Bibliothek Better Auth. Nur src/konten/ und src/kern/ lesen hier.

CREATE TABLE auth_user (
  id                 TEXT PRIMARY KEY,
  name               TEXT NOT NULL DEFAULT '',               -- verlangt die Bibliothek, bleibt leer: der Name steht nur in profile
  email              TEXT NOT NULL COLLATE NOCASE UNIQUE,
  emailVerified      INTEGER NOT NULL DEFAULT 0,
  image              TEXT,                                   -- bleibt leer
  createdAt          TEXT NOT NULL,
  updatedAt          TEXT NOT NULL
);

CREATE TABLE auth_session (
  id                 TEXT PRIMARY KEY,
  expiresAt          TEXT NOT NULL,
  token              TEXT NOT NULL UNIQUE,                   -- liegt im Klartext, das Cookie ist zusätzlich signiert
  createdAt          TEXT NOT NULL,
  updatedAt          TEXT NOT NULL,
  ipAddress          TEXT CHECK (ipAddress IS NULL OR ipAddress = ''), -- nie füllen (disableIpTracking)
  userAgent          TEXT,                                   -- vor dem Speichern kürzen: «Firefox auf Windows»
  userId             TEXT NOT NULL REFERENCES auth_user (id) ON DELETE CASCADE,
  factorAt           TEXT,                                   -- eigenes Feld: wann in dieser Sitzung zuletzt ein Faktor gezeigt wurde. Leer = nur Vorstufe, die nichts lesen darf
  ownDevice          INTEGER NOT NULL DEFAULT 0 CHECK (ownDevice IN (0, 1)) -- eigenes Feld: «Das ist mein Gerät». Sonst endet die Sitzung mit dem Fenster, spätestens nach 12 Stunden
);
CREATE INDEX auth_session_user ON auth_session (userId);

CREATE TABLE auth_account (
  id                 TEXT PRIMARY KEY,
  accountId          TEXT NOT NULL,
  providerId         TEXT NOT NULL CHECK (providerId = 'credential'), -- nur Mail und Passwort, keine fremde Anmeldung
  userId             TEXT NOT NULL REFERENCES auth_user (id) ON DELETE CASCADE,
  accessToken        TEXT,
  refreshToken       TEXT,
  idToken            TEXT,
  accessTokenExpiresAt  TEXT,
  refreshTokenExpiresAt TEXT,
  scope              TEXT,
  password           TEXT,                                   -- «$argon2id$v=19$m=19456,t=2,p=1$…», Verfahren und Kosten stehen im Text
  createdAt          TEXT NOT NULL,
  updatedAt          TEXT NOT NULL
);
CREATE INDEX auth_account_user ON auth_account (userId);

CREATE TABLE auth_token (                                    -- heisst in der Bibliothek «verification»
  id                 TEXT PRIMARY KEY,
  identifier         TEXT NOT NULL,                          -- mit storeIdentifier: "hashed"
  value              TEXT NOT NULL,
  expiresAt          TEXT NOT NULL,
  createdAt          TEXT NOT NULL,
  updatedAt          TEXT NOT NULL
);
CREATE INDEX auth_token_identifier ON auth_token (identifier);

-- Der Code aus der App. Die einzige Tabelle hier, die nicht die Bibliothek füllt: Ihr eigener Teil dafür zählt falsche Codes nur vor der Anmeldung und
-- nimmt denselben Code zweimal an. Verschlüsselt und geprüft wird trotzdem mit ihren Funktionen.
CREATE TABLE auth_totp (
  id                 TEXT PRIMARY KEY,
  secret             TEXT NOT NULL,                          -- verschlüsselt mit unserem Geheimnis
  userId             TEXT NOT NULL REFERENCES auth_user (id) ON DELETE CASCADE,
  verified           INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)), -- erst nach dem ersten richtigen Code. Bis dahin gilt eine frühere App weiter
  createdAt          TEXT NOT NULL
);
CREATE INDEX auth_totp_user ON auth_totp (userId);

CREATE TABLE auth_passkey (
  id                 TEXT PRIMARY KEY,
  name               TEXT,
  publicKey          TEXT NOT NULL,
  userId             TEXT NOT NULL REFERENCES auth_user (id) ON DELETE CASCADE,
  credentialID       TEXT NOT NULL UNIQUE,
  counter            INTEGER NOT NULL,
  deviceType         TEXT NOT NULL,
  backedUp           INTEGER NOT NULL,
  transports         TEXT,
  createdAt          TEXT,
  aaguid             TEXT
);
CREATE INDEX auth_passkey_user ON auth_passkey (userId);
