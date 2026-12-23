// VORLÄUFIG, gehört dem Baustein «meldungen». Namen und Bedeutung bleiben.

import { db } from "../plattform/index.js";

/** Ist zu diesem Dokument oder zu dieser Person eine dringende Meldung offen? Dann erscheint keine Fassung ohne Freigabe. */
export const urgentOpen = async ({ document = null, member = null }) =>
  (await db.value(
    "SELECT 1 FROM ticket WHERE (document_id = ? OR about_id = ?) AND state <> 'closed' AND kind IN ('threat', 'private_data', 'identity') LIMIT 1",
    document,
    member,
  )) === 1;

/** Mail-Adresse zu einer Meldung, nur für den Versand. Null, wenn keine angegeben oder schon gelöscht ist. */
export const contactOfTicket = (ticketId) =>
  db.value(
    "SELECT coalesce(t.reply_email, u.email) FROM ticket t LEFT JOIN auth_user u ON u.id = t.member_id WHERE t.id = ? AND t.wants_reply = 1",
    ticketId,
  );
