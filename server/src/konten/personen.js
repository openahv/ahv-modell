// Was andere Bausteine über Personen wissen oder tun dürfen. Sie greifen nie selbst in member, profile, verification oder consent.

import { NO_MAIL } from "../kern/loeschliste.js";
import { db, random } from "../plattform/index.js";
import { checkWording, consentStep } from "./einwilligung.js";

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
 * Wirft «consent_missing», wenn das Ja nicht zum heutigen Wortlaut gehört.
 * @returns {Promise<{ id: string, step: null | [string, ...unknown[]] }>} step null: Das Ja zu diesem Dokument und Wortlaut gibt es schon
 */
export async function giveConsent(memberId, documentId, textVersion) {
  checkWording("publish", textVersion);
  const known = await db.value(
    "SELECT id FROM consent WHERE member_id = ? AND purpose = 'publish' AND object = ? AND text_version = ? AND withdrawn_at IS NULL",
    memberId,
    documentId,
    textVersion,
  );
  if (known) return { id: known, step: null };
  const id = random.id();
  return { id, step: consentStep({ id, memberId, purpose: "publish", object: documentId, textVersion }) };
}

/** Personen nach Name oder Adresse des Profils, für die Verwaltung. Nie nach Mail. Höchstens 50. */
export async function findPeople(text) {
  // instr() statt LIKE, denn D1 nimmt dort höchstens 50 Bytes an
  return db.all(
    `SELECT m.id, p.display_name AS name, p.handle, m.status, (SELECT v.public_label FROM verification v WHERE v.member_id = m.id AND v.status = 'confirmed' LIMIT 1) AS verification
     FROM member m JOIN profile p ON p.member_id = m.id
     WHERE instr(lower(p.display_name), lower(?)) > 0 OR instr(p.handle, lower(?)) > 0 ORDER BY p.display_name LIMIT 50`,
    text,
    text,
  );
}

/** Die Adresse des Profils zur Kennung aus dem «Link zurück», oder null. Ob man das Profil sieht, sagt nur die Sicht visible_profile. */
export const handleOfLink = (code) => db.value("SELECT handle FROM profile WHERE link_code = ?", code);

/** Mail-Adresse eines Kontos. Nur für den Versand von Mails, nie für eine Antwort des Servers. Null, wenn es das Konto nicht mehr gibt. */
export async function contactOf(memberId) {
  const email = await db.value("SELECT email FROM auth_user WHERE id = ?", memberId);
  return email?.endsWith(NO_MAIL) ? null : email;
}

/** Gehört dieses Konto zum Team? Nur für den Versand von Mails. Was jemand darf, sagt may(). */
export const isTeam = async (memberId) => (await db.value("SELECT 1 FROM member WHERE id = ? AND role = 'team'", memberId)) === 1;

/** Kennungen aller, die gerade im Team arbeiten, für eine Mail an das ganze Team. */
export const teamIds = async () => (await db.all("SELECT id FROM member WHERE role = 'team' AND status = 'active' ORDER BY id")).map(({ id }) => id);

/** Alle im Team mit Namen, auch wer gerade gesperrt ist. Für die Verwaltung. */
export const teamMembers = () =>
  db.all(
    "SELECT m.id, p.display_name AS name, m.status FROM member m JOIN profile p ON p.member_id = m.id WHERE m.role = 'team' ORDER BY p.display_name, m.id",
  );

/** Namen zu Kennungen, nur fürs Anzeigen in der Verwaltung. Wer kein Konto mehr hat, fehlt. @returns {Promise<Map<string, string>>} */
export const displayNames = async (ids) =>
  new Map(
    (await db.all("SELECT member_id, display_name FROM profile WHERE member_id IN (SELECT value FROM json_each(?))", JSON.stringify([...ids]))).map(
      (row) => [row.member_id, row.display_name],
    ),
  );

export { decidePerson } from "./entscheide.js";
