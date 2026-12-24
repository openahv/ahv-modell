// Mails, die nicht sofort gehen müssen: freigegeben, abgelehnt, geantwortet, erinnert. Sie stehen in einer Tabelle und gehen alle fünf Minuten
// hinaus. Fällt der Maildienst aus, versucht es der nächste Lauf wieder. In der Tabelle steht nie eine Adresse und nie ein Name.
//
//   await db.batch([entscheid, audit(…), queueMail("edition_approved", { member: id }, { code: "K7M2QX" })]);
//
// Codes für die Anmeldung stehen nie hier. Die gehen sofort über mail.send().

import { count } from "../kern/grenzen.js";
import { contactOf, isTeam, teamIds } from "../konten/personen.js";
import { contactOfTicket } from "../meldungen/offen.js";
import { reasonOf, task } from "./aufgaben.js";
import { clock, db, mail } from "./index.js";

const PER_RUN = 20;
const WAIT = [5, 15, 60, 180, 360, 720, 1440]; // Minuten bis zum nächsten Versuch. Nach dem achten Versuch ist Schluss
const LEASE = 10; // Minuten. So lange fasst kein zweiter Lauf dieselbe Zeile an

/**
 * Gibt den Schritt zurück, der die Mail einreiht. Er gehört in dasselbe Bündel wie das, was die Mail meldet.
 * @param {string} template Name der Vorlage
 * @param {{ member: string } | { ticket: string }} to
 * @param {Record<string, string | number>} data Kennung und Datum, nie ein Name
 */
export function queueMail(template, to, data = {}) {
  const now = clock.now();
  return [
    "INSERT INTO mail_queue (template, member_id, ticket_id, data, created_at, next_try_at) VALUES (?, ?, ?, ?, ?, ?)",
    template,
    to.member ?? null,
    to.ticket ?? null,
    JSON.stringify(data),
    now,
    now,
  ];
}

async function sendOne(row) {
  const to = row.member_id ? await contactOf(row.member_id) : await contactOfTicket(row.ticket_id);
  // Kein Konto mehr, keine Adresse angegeben oder schon gelöscht: Dann gibt es niemanden, der sie lesen soll.
  if (to) await mail.send({ to, template: row.template, data: JSON.parse(row.data) });
}

// Hat das Postfach heute noch Platz für Nachrichten? Sonst wartet die Zeile, ohne dass es als Fehlversuch zählt. Ohne diese Grenze könnte ein einziges
// Konto mit immer neuen Änderungen das Postfach füllen, und niemand bekäme mehr einen Code zum Anmelden. Was ans Team geht, eine Drohung oder eine
// fehlende Sicherung, wartet nie darauf, dass andere weniger Nachrichten auslösen. Für jede Person im Team gelten nur ihre eigenen zehn.
async function room(memberId, { id, next_try_at }) {
  const all = !(memberId && (await isTeam(memberId)));
  try {
    return await count("notice", { member: memberId, all });
  } catch (error) {
    if (error.code !== "too_many") throw error;
    const later = clock.plus({ seconds: error.retryAfter });
    await db.run("UPDATE mail_queue SET next_try_at = ? WHERE id = ? AND next_try_at = ?", later, id, next_try_at);
    return null;
  }
}

/** Verschickt, was fällig ist. Jede Zeile wird zuerst belegt, damit zwei Läufe nie dieselbe Mail senden. */
export async function sendQueued() {
  // Brach ein Lauf mitten im letzten Versuch ab, kümmert sich niemand mehr um diese Zeile.
  const left = await db.all("DELETE FROM mail_queue WHERE attempts >= 8 AND next_try_at <= ? RETURNING id", clock.now());
  // Was ans Team geht, kommt zuerst: Eine Drohung soll nicht hinter hundert Antworten warten.
  const team = await teamIds();
  const due = await db.all(
    `SELECT id, member_id, next_try_at FROM mail_queue WHERE next_try_at <= ? AND attempts < 8
      ORDER BY coalesce(member_id IN (${team.map(() => "?").join()}), 0) DESC, id LIMIT ?`,
    clock.now(),
    ...team,
    PER_RUN,
  );
  let problem = left.length ? "nach dem achten Versuch aufgegeben" : null;
  for (const { id, member_id, next_try_at } of due) {
    const giveBack = await room(member_id, { id, next_try_at });
    if (!giveBack) continue;
    const row = await db.one(
      "UPDATE mail_queue SET attempts = attempts + 1, next_try_at = ? WHERE id = ? AND next_try_at = ? RETURNING *",
      clock.plus({ minutes: LEASE }),
      id,
      next_try_at,
    );
    if (!row) {
      await giveBack();
      continue;
    }
    try {
      await sendOne(row);
      await db.run("DELETE FROM mail_queue WHERE id = ?", id);
    } catch (error) {
      await giveBack();
      problem = reasonOf(error);
      if (row.attempts >= 8) await db.run("DELETE FROM mail_queue WHERE id = ?", id);
      else await db.run("UPDATE mail_queue SET next_try_at = ? WHERE id = ?", clock.plus({ minutes: WAIT[row.attempts - 1] }), id);
    }
  }
  if (problem) throw new Error(`Eine Mail ging nicht hinaus: ${problem}`);
}

/** Meldet die Aufgabe an. Ruft app.js einmal beim Start auf. */
export const registerQueue = () => task("mails", "5min", sendQueued);
