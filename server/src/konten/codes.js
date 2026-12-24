// Sechs Ziffern per Mail und die zehn Ersatzcodes auf Papier.
//
// Ein Code aus der Mail beweist nur, dass jemand das Postfach lesen kann. Allein öffnet er nie ein Konto, das einmal einen Faktor hatte.

import { count } from "../kern/index.js";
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

const hashOf = (purpose, email, code) => keyedHash("mail_code", `${purpose} ${email} ${code}`);

/**
 * Eine Bitte um eine Mail. Die Antwort ist immer gleich und immer gleich schnell, denn ob es zur Adresse ein Konto gibt, schaut der Server erst danach nach.
 * @param {{ purpose: string, email: string, connection: string, later: (promise: Promise<unknown>) => void }} request purpose: je Adresse und Zweck drei in der Stunde
 * @param {{ send: () => Promise<boolean>, renew: () => Promise<unknown> }} steps
 *   send: verschickt die Mail oder gibt false zurück, wenn es niemanden gibt. renew: was gilt, wenn die drei Mails verbraucht sind
 */
export async function askForMail({ purpose, email, connection, later }, { send, renew }) {
  await count("mail", { connection });
  const giveBack = await count("mail", { all: true });
  const work = async () => {
    let sent = false;
    try {
      await count("mail", { address: `${purpose} ${email}` });
      sent = await send();
    } catch (error) {
      if (error.code === "too_many") await renew();
      else {
        console.error(JSON.stringify({ what: "mail_failed", purpose, reason: withoutPersons(`${error?.name}: ${error?.message}`) }));
        if (setup().strict) throw error;
      }
    } finally {
      if (!sent) await giveBack(); // Der Vorrat des Tages zählt nur Mails, die hinausgingen
    }
  };
  later(work());
}

/**
 * Erzeugt einen Code und schickt ihn. Frühere für denselben Zweck gelten weiter, bis einer benutzt ist. Sonst machte jemand anderes mit einer zweiten
 * Bitte den Code wertlos, den die Person gerade abtippt.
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
    await hashOf(purpose, email, code),
    JSON.stringify(data),
    clock.now(),
    clock.plus({ minutes: CODE_MINUTES }),
  );
  await mail.send({ to: email, template: "code", data: { code, purpose, minutes: CODE_MINUTES } });
}

/** Sind die drei Mails der Stunde verbraucht, geht keine mehr hinaus. Ihre Codes gelten dafür wieder zehn Minuten. */
export const renewCodes = (purpose, email) =>
  db.run(
    "UPDATE mail_code SET expires_at = ? WHERE email = ? AND purpose = ? AND created_at > ?",
    clock.plus({ minutes: CODE_MINUTES }),
    email,
    purpose,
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
 *   most: aus MOST_WRONG. id: nur beim Eröffnen, die Kennung aus dem Browser. memberId: nur bei der neuen Adresse, sonst genügt die Adresse.
 *   field: So heisst der Code in der Anfrage. Die Seite zeigt den Fehler bei diesem Feld
 */
export async function checkCode({ purpose, code, connection, most, id = null, email = null, memberId = null, field = "code" }) {
  await count("code", { code: `${purpose} ${id ?? email} ${connection}` });
  const rows = await db.all(
    `SELECT * FROM mail_code WHERE purpose = ?1 AND ((?2 IS NOT NULL AND id = ?2) OR (?2 IS NULL AND email = ?3 AND (?4 IS NULL OR member_id = ?4)))
     ORDER BY rowid DESC LIMIT 3`,
    purpose,
    id,
    email,
    memberId,
  );
  // Auch ohne Zeile wird gerechnet und geschrieben. So verrät die Dauer nicht, ob es etwas zu prüfen gab.
  const given = await hashOf(purpose, rows[0]?.email ?? "", code);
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

/** Danach gilt kein Code mehr, der für dasselbe hinausging. */
export const useCode = ({ purpose, email, member_id }) => [
  "DELETE FROM mail_code WHERE purpose = ? AND email = ? AND member_id IS ?",
  purpose,
  email,
  member_id,
];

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
