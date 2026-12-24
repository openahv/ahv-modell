// Was andere Bausteine über Meldungen wissen dürfen.

import { db } from "../plattform/index.js";

/** Ist zu diesem Dokument oder zu dieser Person eine dringende Meldung offen? Dann erscheint keine Fassung ohne Freigabe. */
export const urgentOpen = async ({ document = null, member = null }) =>
  (await db.value(
    "SELECT 1 FROM ticket WHERE (document_id = ? OR about_id = ?) AND state <> 'closed' AND kind IN ('threat', 'private_data', 'identity') LIMIT 1",
    document,
    member,
  )) === 1;

/**
 * Schritte fürs Bündel, mit dem «konten» ein Konto löscht: Meldungen, die ohne Anmeldung, aber mit derselben Antwortadresse kamen, werden so leer wie jene
 * mit dem Konto. Darin kann der Name stehen. In einem offenen Rechtsfall bleibt der Text wie dort, siehe «ticket_emptied» in 0601_meldungen.sql.
 * Kam eine Meldung mit einem anderen Konto und nur die Antwort sollte an diese Adresse, geht allein die Adresse. Text und Antwort gehören jenem Konto.
 */
export const emptyTicketsFrom = (email) => [
  [
    "UPDATE ticket_message SET goes_with_person = 1 WHERE ticket_id IN (SELECT id FROM ticket WHERE reply_email = ? COLLATE NOCASE AND member_id IS NULL)",
    email,
  ],
  [
    `UPDATE ticket SET person_gone = max(person_gone, 1), reporter_name = NULL, reply_email = NULL, email_confirmed_at = NULL, wants_reply = 0
     WHERE reply_email = ? COLLATE NOCASE AND member_id IS NULL`,
    email,
  ],
  ["UPDATE ticket SET reply_email = NULL, email_confirmed_at = NULL WHERE reply_email = ? COLLATE NOCASE", email],
];

/** Mail-Adresse zu einer Meldung, nur für den Versand. Null, wenn keine angegeben oder schon gelöscht ist. */
export const contactOfTicket = (ticketId) =>
  db.value(
    "SELECT coalesce(t.reply_email, u.email) FROM ticket t LEFT JOIN auth_user u ON u.id = t.member_id WHERE t.id = ? AND t.wants_reply = 1",
    ticketId,
  );
