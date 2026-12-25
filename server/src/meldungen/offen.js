// Was andere Bausteine über Meldungen wissen dürfen.

import { namesOf } from "../konten/entscheide.js";
import { withoutNames } from "../konten/namen.js";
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

/**
 * Schritte, die den Namen der Person aus «Was wurde daraus?» nehmen, bevor diese Meldungen die Verbindung zu ihr verlieren. Der Satz stammt vom Team und
 * bleibt, auch öffentlich. Danach fände niemand mehr heraus, wessen Name darin steht. Er kann bei jeder Meldung desselben Falls stehen.
 * @param {string[]} tickets Kennungen der Meldungen
 */
export async function namesLeave(tickets) {
  const rows = await db.all(
    `SELECT o.id, o.outcome, t.reporter_name, coalesce(t.member_id, u.id) AS person FROM ticket t
     JOIN ticket o ON o.outcome <> '' AND (o.id = t.id OR o.case_key = t.case_key) LEFT JOIN auth_user u ON u.email = t.reply_email
     WHERE t.id IN (SELECT value FROM json_each(?))`,
    JSON.stringify(tickets),
  );
  const people = new Map(
    await Promise.all([...new Set(rows.map((row) => row.person))].map(async (id) => [id, id === null ? [] : await namesOf(id)])),
  );
  const found = new Map();
  for (const { id, outcome, reporter_name, person } of rows) {
    const names = [...(found.get(id)?.names ?? []), ...people.get(person), reporter_name].filter(Boolean);
    found.set(id, { outcome, names });
  }
  return [...found]
    .filter(([, { names }]) => names.length)
    .map(([id, { outcome, names }]) => ["UPDATE ticket SET outcome = ? WHERE id = ? AND outcome = ?", withoutNames(outcome, names), id, outcome]);
}

/** Dasselbe für alles, was jemand gemeldet hat, mit dem Konto oder nur mit derselben Adresse. Fürs Bündel, mit dem «konten» ein Konto löscht. */
export const nameLeavesOutcomes = async (memberId) =>
  namesLeave(
    (
      await db.all(
        "SELECT id FROM ticket WHERE member_id = ?1 OR (member_id IS NULL AND reply_email = (SELECT email FROM auth_user WHERE id = ?1) COLLATE NOCASE)",
        memberId,
      )
    ).map((row) => row.id),
  );

/** Mail-Adresse zu einer Meldung, nur für den Versand. Null, wenn keine angegeben oder schon gelöscht ist. */
export const contactOfTicket = (ticketId) =>
  db.value(
    "SELECT coalesce(t.reply_email, u.email) FROM ticket t LEFT JOIN auth_user u ON u.id = t.member_id WHERE t.id = ? AND t.wants_reply = 1",
    ticketId,
  );
