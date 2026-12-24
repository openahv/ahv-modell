// Die Sitzung: ein geheimer Text im Cookie, unterschrieben mit unserem Geheimnis. Angelegt wird sie beim Anmelden (konten), geprüft wird sie bei jeder
// Anfrage hier, mit einer einzigen Frage an die Datenbank. Die Form ist die der Bibliothek Better Auth, und ein Test zeigt, dass beide gleich antworten.
//
// Ein erster Schritt (Passwort oder Code aus der Mail) ist noch keine Anmeldung: Solange «factorAt» leer ist, darf die Sitzung nichts lesen.

import { clock, db, keyedHash } from "../plattform/index.js";

export const COOKIE = "__Host-openahv";

/** So lange gilt eine Sitzung ohne Nutzung («idle») und höchstens («most»). Wer nichts ankreuzt, sitzt an einem fremden Gerät. */
export const LIFE = {
  first: { idle: { minutes: 60 }, most: { minutes: 60 } },
  foreign: { idle: { hours: 2 }, most: { hours: 12 } },
  own: { idle: { days: 7 }, most: { days: 30 } },
  team: { idle: { hours: 1 }, most: { hours: 12 } },
};
const lifeOf = ({ role, factorAt, ownDevice }) => LIFE[factorAt === null ? "first" : role === "team" ? "team" : ownDevice ? "own" : "foreign"];

/**
 * Wann endet eine Sitzung, die jetzt benutzt wird?
 * @param {{ role: string, factorAt: string | null, ownDevice: boolean | 0 | 1, createdAt: string }} session
 */
export function endOf(session) {
  const { idle, most } = lifeOf(session);
  return [clock.plus(idle), clock.plus(most, session.createdAt)].sort()[0]; // was früher kommt
}

// ---- Cookie ---------------------------------------------------------------------------------------------------------------------------------

/** Schlüssel für alles, was die Bibliothek unterschreibt und verschlüsselt. Er entsteht aus unserem Geheimnis und dient nur dafür. */
export const sessionSecret = () => keyedHash("sitzung", "better-auth");

let known = { secret: null, key: null };
async function signingKey() {
  const secret = await sessionSecret();
  if (known.secret !== secret) {
    const bytes = new TextEncoder().encode(secret);
    known = { secret, key: await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]) };
  }
  return known.key;
}

/** Der Wert des Cookies zu einem Token: `<Token>.<Unterschrift>`. */
export async function signed(token) {
  const signature = await crypto.subtle.sign("HMAC", await signingKey(), new TextEncoder().encode(token));
  return encodeURIComponent(`${token}.${btoa(String.fromCharCode(...new Uint8Array(signature)))}`);
}

async function verified(value) {
  try {
    const text = decodeURIComponent(value);
    const cut = text.lastIndexOf(".");
    const [token, signature] = [text.slice(0, cut), text.slice(cut + 1)];
    if (cut < 1 || token.length > 200 || !/^[A-Za-z0-9+/]{43}=$/.test(signature)) return null;
    const bytes = Uint8Array.from(atob(signature), (sign) => sign.charCodeAt(0));
    return (await crypto.subtle.verify("HMAC", await signingKey(), bytes, new TextEncoder().encode(token))) ? token : null;
  } catch {
    return null; // kein gültiger Text
  }
}

/** @param {string | null} header Kopfzeile Cookie */
export function cookieIn(header, name) {
  for (const entry of (header ?? "").split(";")) {
    const [key, ...rest] = entry.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

/** Das Token aus dem Cookie, wenn die Unterschrift stimmt. */
export async function tokenOf(request) {
  const value = cookieIn(request.headers.get("Cookie"), COOKIE);
  return value ? verified(value) : null;
}

const SAFE = "Path=/; Secure; HttpOnly; SameSite=Lax";

/** Kopfzeile Set-Cookie. Auf einem fremden Gerät endet das Cookie mit dem Fenster. */
export async function sessionCookie(token, { ownDevice = false } = {}) {
  const days = LIFE.own.most.days;
  return `${COOKIE}=${await signed(token)}; ${ownDevice ? `Max-Age=${days * 86_400}; ` : ""}${SAFE}`;
}

export const noCookie = () => `${COOKIE}=; Max-Age=0; ${SAFE}`;

// ---- Prüfen ---------------------------------------------------------------------------------------------------------------------------------

/** Die gültige Sitzung zu einem Token mit allem, was über die Person zu wissen ist, oder null. */
export async function readSession(token) {
  if (!token) return null;
  const row = await db.one(
    `SELECT s.id AS session, s.createdAt, s.expiresAt, s.factorAt, s.ownDevice, m.id, m.role, m.status, m.last_seen_on,
            EXISTS (SELECT 1 FROM verification v WHERE v.member_id = m.id AND v.status = 'confirmed') AS verified,
            NOT EXISTS (SELECT 1 FROM auth_passkey p WHERE p.userId = m.id) AND NOT EXISTS (SELECT 1 FROM auth_totp t WHERE t.userId = m.id AND t.verified = 1) AS no_factor
     FROM auth_session s JOIN member m ON m.id = s.userId
     WHERE s.token = ? AND s.expiresAt > ?`,
    token,
    clock.now(),
  );
  if (row) await keepAlive(row);
  return row;
}

// Wer arbeitet, bleibt angemeldet. Geschrieben wird erst, wenn es sich lohnt, sonst kostete jede Anfrage eine Zeile.
const WORTH = 12; // ein Zwölftel der Zeit ohne Nutzung, also 5 Minuten im Team und 14 Stunden auf dem eigenen Gerät
async function keepAlive(row) {
  const end = endOf(row);
  const { idle } = lifeOf(row);
  const step = (Date.parse(clock.plus(idle)) - Date.parse(clock.now())) / WORTH;
  const today = clock.day();
  await db.batch([
    Date.parse(end) - Date.parse(row.expiresAt) >= step && [
      "UPDATE auth_session SET expiresAt = ?, updatedAt = ? WHERE id = ?",
      end,
      clock.now(),
      row.session,
    ],
    // Nur der Tag. Daran merkt die nächtliche Aufgabe, dass ein Konto noch gebraucht wird.
    row.factorAt !== null &&
      row.last_seen_on !== today && ["UPDATE member SET last_seen_on = ?, unused_mails = 0, unused_mailed_on = NULL WHERE id = ?", today, row.id],
  ]);
}
