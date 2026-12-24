// Was das Team über ein Konto, eine Bestätigung oder ein Profil entscheidet. Jeder Entscheid läuft gleich: Er gilt ganz oder gar nicht, steht mit Grund
// im Protokoll, und die Person erfährt davon per Mail. Niemand entscheidet über sich selbst.

import { audit } from "../kern/index.js";
import { forgetGone, rememberGone } from "../kern/loeschliste.js";
import { clock, db, queueMail } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { event } from "./ereignisse.js";

/**
 * Zeit zwischen «Faktoren zurücksetzen» und dem neuen Einrichten. So lange kann die echte Person noch melden, dass sie das nie verlangt hat.
 */
export const RESET_WAIT = { hours: 72 };

const TEAM = "Team OpenAHV"; // steht statt eines Geräts bei Ereignissen, die das Team ausgelöst hat
const endSessions = (id) => ["DELETE FROM auth_session WHERE userId = ?", id];
const log = (by, action, id, decision) =>
  audit(by, `account.${action}`, `konto:${id}`, [decision.rule, decision.reason?.trim()].filter(Boolean).join(": "));

const DECISIONS = {
  /** Sperren wirkt sofort: Alle Geräte sind abgemeldet, alles Öffentliche ist zu. Anmelden geht noch, aber nur zum Herausgeben und Löschen. */
  async block(person, decision, by) {
    if (person.status === "blocked") throw new ApiError("conflict");
    await db.batch([
      ["UPDATE member SET status = 'blocked' WHERE id = ?", person.id],
      endSessions(person.id),
      event(person.id, "sessions_ended", TEAM),
      log(by, "block", person.id, decision),
      queueMail("account_blocked", { member: person.id }, { rule: decision.rule ?? "" }),
    ]);
    await rememberGone(person.id, "blocked");
  },

  async unblock(person, decision, by) {
    if (person.status !== "blocked") throw new ApiError("conflict");
    await db.batch([
      ["UPDATE member SET status = 'active' WHERE id = ?", person.id],
      log(by, "unblock", person.id, decision),
      queueMail("account_unblocked", { member: person.id }),
    ]);
    await forgetGone(person.id, "blocked");
  },

  async end_sessions(person, decision, by) {
    await db.batch([
      endSessions(person.id),
      event(person.id, "sessions_ended", TEAM),
      log(by, "end_sessions", person.id, decision),
      queueMail("sessions_ended", { member: person.id }),
    ]);
  },

  /**
   * Nimmt dem Konto jeden Weg hinein: Passkeys, App, Passwort, Ersatzcodes, Sitzungen. Nötig nach einem Diebstahl oder wenn jemand alles verloren hat
   * und das Team die Person neu erkannt hat. Neue Faktoren richtet sie nach 72 Stunden mit dem Code aus der Mail ein.
   */
  async reset_factors(person, decision, by) {
    if (person.reset_from !== null) throw new ApiError("conflict");
    const from = clock.plus(RESET_WAIT);
    await db.batch([
      ["DELETE FROM auth_passkey WHERE userId = ?", person.id],
      ["DELETE FROM auth_totp WHERE userId = ?", person.id],
      ["DELETE FROM auth_account WHERE userId = ?", person.id],
      ["UPDATE auth_user SET twoFactorEnabled = 0 WHERE id = ?", person.id],
      ["DELETE FROM recovery_code WHERE member_id = ?", person.id],
      endSessions(person.id),
      ["UPDATE member SET reset_from = ? WHERE id = ?", from, person.id],
      event(person.id, "factor_removed", TEAM),
      event(person.id, "sessions_ended", TEAM),
      log(by, "reset_factors", person.id, decision),
      queueMail("factors_reset", { member: person.id }, { from }),
    ]);
    await rememberGone(person.id, "factor_removed");
  },
};

// Bei diesen steht immer ein Grund im Protokoll, sonst wüsste nach drei Jahren niemand mehr, warum.
const NEEDS_REASON = new Set(["block", "unblock", "end_sessions", "reset_factors"]);

// Diese kommen mit der Bestätigung der Person.
const STILL_TO_COME = new Set(["confirm", "reject", "revoke", "approve", "hide", "show", "text_ok"]);

/**
 * Jeder Entscheid des Teams über ein Konto, eine Bestätigung oder ein Profil. Prüft selbst, dass niemand über sich entscheidet, schreibt ins Protokoll
 * und in die Löschliste. Ist schon entschieden, was verlangt wird, kommt «conflict».
 * @param {string} id member.id
 * @param {object} decision Form Decision: confirm, reject, revoke, approve, hide, show, block, unblock, end_sessions, reset_factors, text_ok
 * @param {{ id: string }} by wer entscheidet
 */
export async function decidePerson(id, decision, by) {
  if (id === by.id) throw new ApiError("not_allowed");
  const person = await db.one("SELECT id, role, status, reset_from FROM member WHERE id = ?", id);
  if (!person) throw new ApiError("not_found");
  if (STILL_TO_COME.has(decision.decision)) throw new ApiError("unavailable", { headers: { "X-Kommt-Noch": `decidePerson ${decision.decision}` } });
  if (!Object.hasOwn(DECISIONS, decision.decision)) throw new ApiError("invalid", { field: "decision" });
  if (NEEDS_REASON.has(decision.decision) && !decision.reason?.trim() && !decision.rule) throw new ApiError("invalid", { field: "reason" });
  await DECISIONS[decision.decision](person, decision, by);
}
