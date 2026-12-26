// Die Bibliothek Better Auth. Nur diese Datei kennt sie.
//
// Von ihr stammt alles, was mit Verschlüsselung zu tun hat: Passwort prüfen, Passkey prüfen, Schlüssel der App verwahren, Links zum Zurücksetzen,
// Token der Sitzungen. Ihre eigenen Adressen (/api/auth/…) gibt es bei uns nicht. Unser Server ruft ihre Funktionen auf, nachdem der Kern Herkunft,
// Recht und Grenzen geprüft hat.
//
// Ab Werk gilt bei ihr eine Sitzung, sobald das Passwort stimmt. Bei uns zählt sie erst mit gezeigtem Faktor (Feld «factorAt»). Sonst käme jemand mit
// Zugriff auf das Postfach über «Passwort vergessen» in ein Konto, das nur einen Passkey hat.

import { passkey } from "@better-auth/passkey";
import { createOTP } from "@better-auth/utils/otp";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { generateRandomString, symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { rememberGone } from "../kern/loeschliste.js";
import { COOKIE, cookieIn, endOf, sessionSecret } from "../kern/sitzung.js";
import { clock, db } from "../plattform/index.js";
import { hashPassword, verifyPassword } from "../plattform/passwort.js";

/** So lange gilt der Link aus «Passwort vergessen», in Minuten. */
export const RESET_MINUTES = 10;
const APP = { issuer: "OpenAHV", digits: 6, period: 30 };
const CHALLENGE = `${COOKIE}.aufgabe`; // Cookie für die Aufgabe an das Gerät. Entsteht nach einem Klick auf «Anmelden» und gilt fünf Minuten

// Die Bibliothek spricht D1. Dieselben vier Zeilen genügen für SQLite in Node, denn beide stecken hinter unserem «db».
const database = {
  prepare: (sql) => ({
    bind: (...values) => ({
      async all() {
        const [{ rows, changed }] = await db.batch([[sql, ...values]]);
        return { results: rows, meta: { changes: changed ? 1 : 0 } };
      },
    }),
  }),
  batch: () => Promise.reject(new Error("Die Bibliothek braucht hier kein Bündel")),
  exec: () => Promise.reject(new Error("Die Bibliothek ändert keine Tabellen")),
};

const build = (origin, secret) =>
  betterAuth({
    baseURL: origin,
    trustedOrigins: [origin],
    secret,
    database,
    telemetry: { enabled: false },
    logger: { disabled: true }, // Ihre Meldungen könnten eine Mail-Adresse enthalten
    rateLimit: { enabled: false }, // zählt mit der IP-Adresse. Bei uns zählt der Kern
    user: { modelName: "auth_user" },
    account: { modelName: "auth_account" },
    session: { modelName: "auth_session", cookieCache: { enabled: false } },
    verification: { modelName: "auth_token", storeIdentifier: "hashed", disableCleanup: true }, // aufräumen tut forgetOldTokens()
    emailAndPassword: {
      enabled: true,
      disableSignUp: true, // Konten legt eroeffnen.js an, erst nach Einwilligung und Code
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: 8,
      maxPasswordLength: 256,
      revokeSessionsOnPasswordReset: true,
      password: { hash: hashPassword, verify: ({ hash, password }) => verifyPassword(hash, password) },
    },
    advanced: {
      // «__Host-» verlangt Secure, Path=/ und keine Domain. Mit useSecureCookies setzte die Bibliothek ihren eigenen Anfang davor.
      useSecureCookies: false,
      defaultCookieAttributes: { secure: true, httpOnly: true, sameSite: "lax", path: "/" },
      cookiePrefix: COOKIE,
      cookies: { session_token: { name: COOKIE } },
      ipAddress: { disableIpTracking: true },
    },
    plugins: [
      passkey({
        rpID: new URL(origin).hostname,
        rpName: "OpenAHV",
        origin,
        authenticatorSelection: { residentKey: "required", userVerification: "required" }, // immer mit Finger, Gesicht oder PIN
        advanced: { webAuthnChallengeCookie: "aufgabe" },
        schema: { passkey: { modelName: "auth_passkey" } },
        // Wer den Passkey einrichtet, sagt unser Kern und nicht das Cookie: `context` ist die Kennung der Person
        registration: {
          requireSession: false,
          resolveUser: async ({ context }) => {
            const email = await db.value("SELECT email FROM auth_user WHERE id = ?", context);
            return { id: context, name: email, displayName: email };
          },
          afterVerification: async ({ ctx: { headers }, user }) => {
            if (user.id !== headers.get("x-person")) throw new APIError("UNAUTHORIZED"); // Die Aufgabe war für jemand anderen
          },
        },
      }),
    ],
  });

// Aufbauen kostet rund 250 Millisekunden, danach hält es. Gemerkt werden nur wenige, weil in der Vorschau jede Adresse möglich ist.
const built = new Map();
async function library(origin) {
  const secret = await sessionSecret();
  const key = `${origin} ${secret}`;
  if (!built.has(key)) {
    const auth = build(origin, secret);
    await auth.$context; // erst merken, wenn es fertig ist: Bei Cloudflare darf keine Anfrage auf die Arbeit einer anderen warten
    if (built.size >= 4) built.delete(built.keys().next().value);
    built.set(key, auth);
  }
  return built.get(key);
}
const adapterOf = async (origin) => (await (await library(origin)).$context).internalAdapter;

// Der Bibliothek geben wir von der Anfrage nur, was sie braucht: das Cookie mit der Aufgabe. Weder Sitzung noch Anschluss noch Browser.
function headersFor(origin, { cookie = null, person = null } = {}) {
  const challenge = cookieIn(cookie, CHALLENGE);
  return new Headers({
    origin,
    ...(challenge ? { cookie: `${CHALLENGE}=${challenge}` } : {}),
    ...(person ? { "x-person": person } : {}),
  });
}
const challengeFrom = (headers) => headers.getSetCookie().filter((entry) => entry.startsWith(`${CHALLENGE}=`));
const noChallenge = `${CHALLENGE}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax`;

// Sagt die Bibliothek Nein, ist das ihre Antwort (APIError mit Status 4xx) und keine Störung.
function refused(error) {
  if (error?.name === "APIError" && error.statusCode < 500) return null;
  throw error;
}

// ---- Sitzungen ------------------------------------------------------------------------------------------------------------------------------

/**
 * Macht aus einer Sitzung der Bibliothek eine von uns: mit Gerät in Worten, richtigem Ende und dem Zeitpunkt des Faktors.
 * @param {string} token
 * @param {{ factor: boolean, device: string, ownDevice: boolean }} more factor: Hat die Person eben einen Faktor gezeigt?
 */
async function takeOver(token, { factor, device, ownDevice }) {
  const now = clock.now();
  const row = await db.one("SELECT s.id, m.id AS member, m.role FROM auth_session s JOIN member m ON m.id = s.userId WHERE s.token = ?", token);
  const factorAt = factor ? now : null;
  await db.run(
    "UPDATE auth_session SET createdAt = ?, updatedAt = ?, expiresAt = ?, userAgent = ?, factorAt = ?, ownDevice = ? WHERE id = ?",
    now,
    now,
    endOf({ role: row.role, factorAt, ownDevice, createdAt: now }),
    device,
    factorAt,
    ownDevice,
    row.id,
  );
  return { token, id: row.id, member: row.member };
}

/** Legt eine neue Sitzung an. */
export async function openSession(origin, memberId, more) {
  const { token } = await (await adapterOf(origin)).createSession(memberId);
  return takeOver(token, more);
}

/** Die Sitzung, wie die Bibliothek sie sieht. Nur für den Test, der sie mit unserer eigenen Prüfung vergleicht. */
export async function sessionInLibrary(origin, cookie) {
  const auth = await library(origin);
  return auth.api.getSession({ headers: new Headers({ cookie }), query: { disableRefresh: true } });
}

// ---- Passwort -------------------------------------------------------------------------------------------------------------------------------

/** Diese Adressen kennt die Bibliothek. Mit einer anderen könnte sich später niemand mit Passwort anmelden. */
export const mailWorks = (email) => /^(?!\.)(?!.*\.\.)[\w'+.-]*[\w+-]@(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/i.test(email);

/** Prüft Mail und Passwort. Gibt die neue Sitzung im ersten Schritt zurück oder null. Dauert gleich lang, ob es das Konto gibt oder nicht. */
export async function passwordSignIn(origin, { email, password, device, ownDevice }) {
  const auth = await library(origin);
  const answer = await auth.api.signInEmail({ body: { email, password: password.normalize("NFKC") }, headers: headersFor(origin) }).catch(refused);
  return answer && takeOver(answer.token, { factor: false, device, ownDevice });
}

/** Setzt oder ersetzt das Passwort einer Person. */
export async function setPassword(origin, memberId, password) {
  const adapter = await adapterOf(origin);
  const hash = await hashPassword(password);
  await rememberGone(memberId, "password_gone"); // Mit einer alten Sicherung käme sonst das alte wieder
  if (await adapter.findCredentialAccount(memberId)) await adapter.updatePassword(memberId, hash);
  else await adapter.createAccount({ userId: memberId, providerId: "credential", accountId: memberId, password: hash });
  await stampPassword(memberId);
}

// Die Bibliothek führt die Zeit beim Ändern nicht nach. Daran erkennt die Löschliste, ob ein Passwort älter ist als die letzte Änderung.
const stampPassword = (memberId) => db.run("UPDATE auth_account SET updatedAt = ? WHERE userId = ?", clock.now(), memberId);

const resetName = (token) => `reset-password:${token}`; // so nennt ihn die Bibliothek, und sie löst ihn auch ein

/** Legt den geheimen Teil eines Links zum Zurücksetzen an. In der Datenbank steht nur ein Prüfwert davon. */
export async function newResetToken(origin, memberId) {
  const token = generateRandomString(32);
  const [createdAt, expiresAt] = [clock.now(), clock.plus({ minutes: RESET_MINUTES })].map((time) => new Date(time));
  await (await adapterOf(origin)).createVerificationValue({
    identifier: resetName(token),
    value: memberId,
    createdAt,
    updatedAt: createdAt,
    expiresAt,
  });
  return token;
}

/** Für welche Person ist dieser Link? Null, wenn er benutzt oder abgelaufen ist. */
export async function readResetToken(origin, token) {
  const found = await (await adapterOf(origin)).findVerificationValue(resetName(token));
  return found && found.expiresAt.toISOString() > clock.now() ? found.value : null;
}

/** Kein Platz mehr für eine Mail: Die Links der letzten Stunde gelten dafür wieder zehn Minuten. */
export const renewResets = (memberId) =>
  db.run(
    "UPDATE auth_token SET expiresAt = ? WHERE value = ? AND createdAt > ?",
    clock.plus({ minutes: RESET_MINUTES }),
    memberId,
    clock.plus({ hours: -1 }),
  );

/** Setzt das Passwort und verbraucht den Link. Alle Sitzungen enden. Gibt false zurück, wenn der Link inzwischen nicht mehr gilt. */
export async function resetWithToken(origin, memberId, token, password) {
  const auth = await library(origin);
  const body = { token, newPassword: password.normalize("NFKC") };
  await rememberGone(memberId, "password_gone");
  const done = (await auth.api.resetPassword({ body, headers: headersFor(origin) }).catch(refused)) !== null;
  await stampPassword(memberId); // Auch wenn ein zweiter Klick schneller war: Sein Passwort gilt, und der Eintrag eben meinte nur das alte
  return done;
}

/** Räumt stündlich auf: Links zum Zurücksetzen und Aufgaben für Passkeys. */
export const forgetOldTokens = () => db.run("DELETE FROM auth_token WHERE createdAt < ?", clock.plus({ hours: -1 }));

// ---- Passkey --------------------------------------------------------------------------------------------------------------------------------

/** Aufgabe zum Anmelden. `cookies` gehört in die Antwort. */
export async function startPasskeySignIn(origin) {
  const auth = await library(origin);
  const { response, headers } = await auth.api.generatePasskeyAuthenticationOptions({ headers: headersFor(origin), returnHeaders: true });
  return { options: response, cookies: challengeFrom(headers) };
}

/**
 * Prüft die Antwort des Geräts. Gibt die neue, ganze Sitzung zurück oder null.
 * @param {string | null} cookie Kopfzeile Cookie der Anfrage, darin steht, welche Aufgabe gestellt war
 */
export async function finishPasskeySignIn(origin, cookie, response, { device, ownDevice }) {
  const auth = await library(origin);
  const answer = await auth.api.verifyPasskeyAuthentication({ body: { response }, headers: headersFor(origin, { cookie }) }).catch(refused);
  return answer && { ...(await takeOver(answer.session.token, { factor: true, device, ownDevice })), cookies: [noChallenge] };
}

/** Aufgabe zum Einrichten eines Passkeys für diese Person. */
export async function startPasskeySetup(origin, memberId) {
  const auth = await library(origin);
  const { response, headers } = await auth.api.generatePasskeyRegistrationOptions({
    query: { context: memberId },
    headers: headersFor(origin),
    returnHeaders: true,
  });
  return { options: response, cookies: challengeFrom(headers) };
}

/** Prüft und speichert einen neuen Passkey. Gibt seine Kennung zurück oder null. */
export async function finishPasskeySetup(origin, cookie, response, { memberId, name }) {
  const auth = await library(origin);
  const answer = await auth.api
    .verifyPasskeyRegistration({ body: { response, name }, headers: headersFor(origin, { cookie, person: memberId }) })
    .catch(refused);
  if (!answer) return null;
  await db.run("UPDATE auth_passkey SET aaguid = NULL, createdAt = ? WHERE id = ?", clock.now(), answer.id); // Das Modell des Geräts geht uns nichts an
  return { id: answer.id, cookies: [noChallenge] };
}

// ---- Code aus der App -----------------------------------------------------------------------------------------------------------------------

/** Neuer Schlüssel für die App. Verwahrt wird er verschlüsselt. */
export async function newAppSecret(email) {
  const secret = generateRandomString(32);
  const uri = createOTP(secret, APP).url(APP.issuer, email);
  return { stored: await symmetricEncrypt({ key: await sessionSecret(), data: secret }), uri, shown: new URL(uri).searchParams.get("secret") };
}

/** Stimmt der Code? Gilt auch eine halbe Minute zu früh oder zu spät, weil Uhren abweichen. */
export async function appCodeMatches(stored, code) {
  const secret = await symmetricDecrypt({ key: await sessionSecret(), data: stored });
  return createOTP(secret, APP).verify(code, { window: 1 });
}
