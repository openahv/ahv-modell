// Sechs Ziffern per Mail und die zehn Ersatzcodes auf Papier.
//
// Ein Code aus der Mail beweist nur, dass jemand das Postfach lesen kann. Allein öffnet er nie ein Konto, das einmal einen Faktor hatte.

import { count, reopen } from "../kern/index.js";
import { rememberGone } from "../kern/loeschliste.js";
import { withoutPersons } from "../plattform/aufgaben.js";
import { clock, db, keyedHash, mail, random, sameText, setup } from "../plattform/index.js";
import { hashPassword, verifyPassword } from "../plattform/passwort.js";
import { ApiError } from "../rahmen/fehler.js";

/** So lange gilt ein Code aus einer Mail, in Minuten. */
export const CODE_MINUTES = 10;
/** So lange lässt sich der letzte Code wieder gültig machen, danach verschwindet er. */
export const KEEP_CODES = { hours: -1 };
/**
 * So viele falsche Eingaben verträgt ein Code, alle Anschlüsse zusammen. Danach gilt auch der richtige nicht mehr.
 *   own    Nur der eigene Browser oder das eigene Konto kann es versuchen. Eine enge Grenze schadet dort niemandem
 *   opens  Alle können es versuchen, und der Code allein öffnet ein Konto. Mit mehr liesse er sich erraten, mit weniger sperrte jemand die Person aus
 *   helps  Alle können es versuchen, aber der Code allein öffnet nichts. Eine Grenze nützte nur jemandem, der die Person aussperren will
 */
export const MOST_WRONG = { own: 10, opens: 50, helps: Infinity };

export const cleanMail = (text) => text.trim().toLowerCase();

const hashOf = (email, code) => keyedHash("mail_code", `${email} ${code}`);

/**
 * An eine Adresse gehen höchstens drei Mails in der Stunde, egal wer worum bittet, denn es gibt drei Plätze. Mit drei fremden Bitten sperrte sonst jemand die
 * echte Person aus. Darum ist einer für einen Code zum eigenen Konto da und einer für einen Link zum neuen Passwort. Den dritten nimmt, was zuerst kommt.
 *   code   eröffnet oder öffnet das Konto zu dieser Adresse
 *   link   setzt dort ein neues Passwort, oder sagt, dass es zu diesem Konto keines gibt
 *   other  alles andere: ein Hinweis oder ein Code, um den ein fremdes Konto bittet
 *   guest  dasselbe an eine Adresse ohne Konto. Einen Link braucht dort niemand
 */
const PLACES = { code: ["code", "free"], link: ["link", "free"], other: ["free"], guest: ["free", "link"] };
const placeOf = (place, email) => ({ address: `${place} ${email}` });

/** Der Schritt, der den Platz wieder frei macht, weil jemand den Code oder den Link benutzt hat. Sonst käme danach eine Stunde lang keiner mehr. */
export const freePlace = (kind, email) => reopen("mail_place", placeOf(PLACES[kind][0], email));

// Gibt zurück, was den Platz wieder frei macht, oder null, wenn keiner mehr da ist.
async function takePlace(kind, email) {
  for (const place of PLACES[kind])
    try {
      return await count("mail_place", placeOf(place, email));
    } catch (error) {
      if (error.code !== "too_many") throw error;
    }
  return null;
}

/**
 * Darf dieser Anschluss heute noch um eine Mail bitten? Wirft sonst «too_many». Mehr erfährt niemand: Ob es zur Adresse ein Konto gibt und ob noch ein Platz
 * frei ist, schaut der Server erst nach der Antwort nach. So ist sie immer gleich und immer gleich schnell.
 * @param {{ purpose: string, email: string, connection: string, later: (promise: Promise<unknown>) => void }} request purpose: steht im Protokoll, wenn etwas schiefgeht
 * @returns {Promise<(choose: () => Promise<null | { kind: keyof typeof PLACES, send: () => Promise<unknown>, renew?: () => Promise<unknown> }>) => void>}
 *   Damit geht sie los. choose sagt, welche Mail es ist, oder null, wenn es niemanden gibt. renew: was gilt, wenn kein Platz mehr frei ist
 */
export async function allowMail({ purpose, email, connection, later }) {
  await count("mail", { connection });
  const undo = [await count("mail", { all: true })];
  const work = async (choose) => {
    try {
      const chosen = await choose();
      if (!chosen) return;
      const leave = await takePlace(chosen.kind, email);
      if (!leave) {
        await chosen.renew?.();
        return;
      }
      undo.push(leave);
      await chosen.send();
      undo.length = 0; // Erst jetzt zählt sie. Sonst wartete jemand nach einer Störung eine Stunde lang auf die nächste
    } catch (error) {
      if (error.onItsWay) undo.length = 0;
      console.error(JSON.stringify({ what: "mail_failed", purpose, reason: withoutPersons(`${error?.name}: ${error?.message}`) }));
      if (setup().strict) throw error;
    } finally {
      for (const giveBack of undo) await giveBack();
    }
  };
  return (choose) => later(work(choose));
}
export const askForMail = async (request, choose) => (await allowMail(request))(choose);

/** Eine Mail, die nur etwas sagt. Gibt es zum Konto kein Passwort, nimmt sie den Platz, den dann nie ein Link braucht. */
export const hint = (to, template, data = {}) => ({
  kind: template === "account_exists" ? "other" : "link",
  send: () => mail.send({ to, template, data }),
});

/**
 * Erzeugt einen Code und schickt ihn. Frühere gelten weiter, bis einer benutzt ist. Sonst machte jemand anderes mit einer zweiten Bitte den Code wertlos,
 * den die Person gerade abtippt.
 * @param {{ purpose: "signup" | "unlock" | "recovery" | "change_email", email: string, memberId?: string | null, data?: object, id?: string }} what
 */
export async function sendCode({ purpose, email, memberId = null, data = {}, id = random.id() }) {
  const code = random.digits(6);
  await db.run(
    "INSERT INTO mail_code (id, purpose, email, member_id, code_hash, data, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    id,
    purpose,
    email,
    memberId,
    await hashOf(email, code),
    JSON.stringify(data),
    clock.now(),
    clock.plus({ minutes: CODE_MINUTES }),
  );
  try {
    await mail.send({ to: email, template: "code", data: { code, purpose, minutes: CODE_MINUTES } });
  } catch (error) {
    if (!error.onItsWay) await db.run("DELETE FROM mail_code WHERE id = ?", id); // Diesen Code kennt niemand. Er verdrängte sonst einen, der ankam
    throw error;
  }
}

/**
 * Kein Platz mehr für eine Mail: Die Codes der letzten Stunde zu diesem Konto gelten dafür wieder zehn Minuten, und zwar für jeden Weg hinein. Vielleicht
 * hat jemand anderes die Mails mit Bitten um den anderen Weg ausgelöst.
 */
export const renewCodes = (email, memberId) =>
  db.run(
    "UPDATE mail_code SET purpose = 'access', expires_at = ? WHERE email = ? AND member_id = ? AND created_at > ?",
    clock.plus({ minutes: CODE_MINUTES }),
    email,
    memberId,
    clock.plus(KEEP_CODES),
  );

/** Dasselbe für eine begonnene Registrierung: Der Code aus der letzten Mail gilt auch für diese, denn wer die früheren begann, war vielleicht jemand anderes. */
export const reuseLastCode = ({ id, email, data }) =>
  db.run(
    `INSERT INTO mail_code (id, purpose, email, code_hash, data, created_at, expires_at)
     SELECT ?, purpose, email, code_hash, ?, created_at, ? FROM mail_code
     WHERE email = ? AND purpose = 'signup' AND member_id IS NULL AND created_at > ? ORDER BY rowid DESC LIMIT 1`,
    id,
    JSON.stringify(data),
    clock.plus({ minutes: CODE_MINUTES }),
    email,
    clock.plus(KEEP_CODES),
  );

/**
 * Prüft einen Code und gibt die Zeile dazu zurück. Verbraucht ist er erst mit useCode() im Bündel mit dem, was er auslöst.
 * Wirft «code_wrong», «code_expired» (nur, wenn er sonst stimmt) oder «too_many».
 * @param {{ purpose: string, code: string, connection: string, most: number, id?: string | null, email?: string | null, memberId?: string | null, field?: string }} what
 *   most: aus MOST_WRONG. id: nur beim Eröffnen, die Kennung aus dem Browser. memberId: wer den Code verlangt hat, sonst das Konto zu dieser Adresse.
 *   field: So heisst der Code in der Anfrage. Die Seite zeigt den Fehler bei diesem Feld
 */
export async function checkCode({ purpose, code, connection, most, id = null, email = null, memberId = null, field = "code" }) {
  await count("code", { code: `${purpose} ${id ?? email} ${connection}` });
  const rows = await db.all(
    `SELECT * FROM mail_code WHERE purpose IN (?1, 'access') AND ((?2 IS NOT NULL AND id = ?2)
       OR (?2 IS NULL AND email = ?3 AND member_id = coalesce(?4, (SELECT id FROM auth_user WHERE email = ?3)))) ORDER BY rowid DESC LIMIT 3`,
    purpose,
    id,
    email,
    memberId,
  );
  // Auch ohne Zeile wird gerechnet und geschrieben. So verrät die Dauer nicht, ob es etwas zu prüfen gab.
  const given = await hashOf(rows[0]?.email ?? "", code);
  const row = rows.find((entry) => sameText(given, entry.code_hash) && entry.wrong < most);
  if (!row) {
    // Eine falsche Eingabe zählt bei jedem Code, zu dem sie hätte passen können. Sonst blieben die älteren zum Raten offen
    await db.run(
      "UPDATE mail_code SET wrong = min(wrong + 1, 50) WHERE id IN (SELECT value FROM json_each(?))",
      JSON.stringify(rows.map((entry) => entry.id)),
    );
    throw new ApiError("code_wrong", { field });
  }
  if (row.expires_at <= clock.now()) throw new ApiError("code_expired", { field });
  return { ...row, data: JSON.parse(row.data) };
}

/** Danach gilt kein Code mehr, der zum selben Konto an dieselbe Adresse ging. */
export const useCode = ({ email, member_id }) => ["DELETE FROM mail_code WHERE email = ? AND member_id IS ?", email, member_id];

/** Räumt stündlich auf. Eine Adresse, die nie bestätigt wurde, ist so nach spätestens zwei Stunden weg. */
export const forgetOldCodes = () => db.run("DELETE FROM mail_code WHERE created_at < ?", clock.plus(KEEP_CODES));

// ---- Ersatzcodes ----------------------------------------------------------------------------------------------------------------------------

const LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; // dieselben Zeichen wie in Adressen, ohne 0, O, 1, I, L, U
const HOW_MANY = 10;

/**
 * Zehn neue Ersatzcodes, zum Beispiel «3-K7M2Q-9TR4W». Die Nummer vorn sagt, welcher gemeint ist, sonst müsste der Server zehnmal rechnen.
 * @returns {Promise<{ codes: string[], made_at: string, steps: [string, ...unknown[]][] }>} steps ersetzt alle alten. An made_at erkennt man die zehn wieder
 */
export async function newRecoveryCodes(memberId) {
  await rememberGone(memberId, "codes_gone"); // Mit einer alten Sicherung kämen sonst die alten wieder
  const codes = [];
  const madeAt = clock.now();
  const steps = [["DELETE FROM recovery_code WHERE member_id = ?", memberId]];
  for (let number = 1; number <= HOW_MANY; number += 1) {
    const secret = Array.from({ length: 10 }, () => LETTERS[random.int(0, LETTERS.length - 1)]).join("");
    codes.push(`${number}-${secret.slice(0, 5)}-${secret.slice(5)}`);
    steps.push([
      "INSERT INTO recovery_code (member_id, number, code_hash, created_at) VALUES (?, ?, ?, ?)",
      memberId,
      number,
      await hashPassword(secret),
      madeAt,
    ]);
  }
  return { codes, made_at: madeAt, steps };
}

/**
 * Stimmt der Ersatzcode, und ist er noch frei? Gibt seine Nummer zurück oder null.
 * @param {string} text wie abgetippt, mit oder ohne Striche, gross oder klein
 */
export async function checkRecoveryCode(memberId, text) {
  const [, number, secret] = /^(10|[1-9])([2-9A-HJKMNP-TV-Z]{10})$/.exec(text.toUpperCase().replace(/[\s–-]/g, "")) ?? [];
  if (!number) return null;
  const stored = await db.value(
    "SELECT code_hash FROM recovery_code WHERE member_id = ? AND number = ? AND used_at IS NULL",
    memberId,
    Number(number),
  );
  return stored !== null && (await verifyPassword(stored, secret)) ? Number(number) : null;
}
