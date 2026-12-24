// VORLÄUFIG, gehört dem Baustein «konten». Namen und Bedeutung bleiben, der Inhalt wird vollständig.
// Andere Bausteine greifen nie selbst in member, profile, verification oder consent. Dafür gibt es diese Funktionen.

import { clock, db, random } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

/**
 * Name, Tätigkeit, «spricht für» und Interessen, wie sie jetzt bestätigt sind. So frieren sie mit einer Fassung ein.
 * @returns {Promise<null | { name: string, headline: string, speaksFor: string, interests: object[] | null }>}
 *   null: nicht bestätigt. interests null: noch nicht beantwortet
 */
export async function authorDetails(memberId) {
  const row = await db.one(
    `SELECT v.confirmed_name AS name, p.headline, p.speaks_for, p.interests FROM verification v JOIN profile p ON p.member_id = v.member_id
     WHERE v.member_id = ? AND v.status = 'confirmed' ORDER BY v.decided_at DESC LIMIT 1`,
    memberId,
  );
  return (
    row && { name: row.name, headline: row.headline, speaksFor: row.speaks_for, interests: row.interests === null ? null : JSON.parse(row.interests) }
  );
}

/**
 * Hält das ausdrückliche Ja zum Veröffentlichen fest. Gibt die Kennung und den Schritt zurück, der ins Bündel mit der Fassung gehört.
 * @returns {Promise<{ id: string, step: null | [string, ...unknown[]] }>} step null: Das Ja zu diesem Dokument und Wortlaut gibt es schon
 */
export async function giveConsent(memberId, documentId, textVersion) {
  const known = await db.value(
    "SELECT id FROM consent WHERE member_id = ? AND purpose = 'publish' AND object = ? AND text_version = ? AND withdrawn_at IS NULL",
    memberId,
    documentId,
    textVersion,
  );
  if (known) return { id: known, step: null };
  const id = random.id();
  return {
    id,
    step: [
      "INSERT INTO consent (id, member_id, purpose, object, text_version, given_at) VALUES (?, ?, 'publish', ?, ?, ?)",
      id,
      memberId,
      documentId,
      textVersion,
      clock.now(),
    ],
  };
}

/** Personen nach Name oder Adresse des Profils, für die Verwaltung. Nie nach Mail. Höchstens 50. */
export async function findPeople(text) {
  // instr() statt LIKE, denn D1 nimmt dort höchstens 50 Bytes an
  return db.all(
    `SELECT m.id, p.display_name AS name, p.handle, m.status FROM member m JOIN profile p ON p.member_id = m.id
     WHERE instr(lower(p.display_name), lower(?)) > 0 OR instr(p.handle, lower(?)) > 0 ORDER BY p.display_name LIMIT 50`,
    text,
    text,
  );
}

/** Mail-Adresse eines Kontos. Nur für den Versand von Mails, nie für eine Antwort des Servers. Null, wenn es das Konto nicht mehr gibt. */
export const contactOf = (memberId) => db.value("SELECT email FROM auth_user WHERE id = ?", memberId);

/**
 * Jeder Entscheid des Teams über ein Konto, eine Bestätigung oder ein Profil. Prüft selbst, dass niemand über sich entscheidet, schreibt ins Protokoll
 * und in die Löschliste.
 * @param {string} id member.id
 * @param {object} decision Form Decision: confirm, reject, revoke, approve, hide, show, block, unblock, end_sessions, reset_factors, text_ok
 * @param {{ id: string }} by wer entscheidet
 */
export async function decidePerson(id, decision, by) {
  if (id === by.id) throw new ApiError("not_allowed");
  throw new ApiError("unavailable", { headers: { "X-Kommt-Noch": `decidePerson ${decision.decision}` } });
}
