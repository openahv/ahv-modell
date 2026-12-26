// Aus einer Meldung wird ein Gespräch: Stand ansehen, Antworten lesen, etwas nachreichen, zurückziehen. Mit dem Link oder angemeldet.

import { hasAhvNumber } from "../../../web/static/js/plattform/hilfe/angaben.js";
import { dueAt, LEGAL, URGENT } from "../../../web/static/js/plattform/hilfe/arten.js";
import { rememberGone } from "../kern/loeschliste.js";
import { clock, db, hash, random } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { shiftedByHolidays } from "../verwaltung/einstellungen.js";
import { namesLeave } from "./offen.js";
import { messagesOf, ownTicket, viewOf } from "./zugang.js";

const PAGE = 50; // wie maxItems in der Schnittstelle

const shiftFor = async (row) => (URGENT.has(row.kind) ? (due) => due : shiftedByHolidays());
const view = async (row) => viewOf(row, (await messagesOf([row.id])).get(row.id), await shiftFor(row));

const cursorOf = ({ created_at, id }) => `${created_at}_${id}`;
function readCursor(cursor) {
  const [, time, id] = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)_(.+)$/.exec(cursor) ?? [];
  if (!id) throw new ApiError("invalid", { field: "cursor" });
  return [time, id];
}

/** Eigene Meldungen eines Kontos, die neuste zuerst. */
export async function listTickets({ query, member }) {
  const [time, id] = query.cursor === undefined ? ["9", ""] : readCursor(query.cursor);
  const rows = await db.all(
    "SELECT * FROM ticket WHERE member_id = ? AND (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT ?",
    member.id,
    time,
    id,
    PAGE + 1,
  );
  const shown = rows.slice(0, PAGE);
  const talks = await messagesOf(shown.map((row) => row.id));
  const shift = await shiftedByHolidays();
  const items = shown.map((row) => viewOf(row, talks.get(row.id), URGENT.has(row.kind) ? (due) => due : shift));
  return { items, next: rows.length > PAGE ? cursorOf(shown.at(-1)) : null };
}

/** Der Stand mehrerer Meldungen, die sich ein Browser gemerkt hat. Was es nicht gibt oder wozu der Schlüssel nicht passt, fehlt. */
export async function readTicketStates({ body }) {
  const wanted = await Promise.all(body.items.map(async ({ code, secret }) => ({ code, hash: await hash(secret) })));
  const items = await db.all(
    `SELECT t.code, t.state, EXISTS (SELECT 1 FROM ticket_message m WHERE m.ticket_id = t.id AND m.author = 'team' AND m.created_at > coalesce(t.read_at, '')) AS news
     FROM json_each(?) w JOIN ticket t ON t.code = w.value ->> 'code' AND t.secret_hash = w.value ->> 'hash'`,
    JSON.stringify(wanted),
  );
  return { items: items.map(({ code, state, news }) => ({ code, state, new_answer: news === 1 })), next: null };
}

/** Der ganze Verlauf. Danach gilt jede Antwort als gelesen. */
export async function readTicket({ path, body, member }) {
  const row = await ownTicket(path.code, { secret: body.secret, member });
  const ticket = await view(row);
  // Nur bis zur letzten Antwort, die eben mitging. Schreibt das Team genau jetzt, gilt das noch als neu
  if (ticket.new_answer) await db.run("UPDATE ticket SET read_at = ? WHERE id = ?", ticket.messages.at(-1).created_at, row.id);
  return ticket;
}

/**
 * Hängt eine Nachricht der Person an. War der Fall erledigt oder wartete er, ist er danach wieder offen, mit einer neuen Frist. Steht dasselbe schon
 * zuletzt da, geschieht nichts: Dann kam nur die Antwort nicht an, und der Browser sendet nochmals.
 */
export async function append({ id, kind }, text) {
  const message = random.id();
  await db.batch([
    [
      `INSERT INTO ticket_message (id, ticket_id, author, body, created_at) SELECT ?1, ?2, 'sender', ?3, ?4
       WHERE ?3 IS NOT (SELECT CASE author WHEN 'sender' THEN body END FROM ticket_message WHERE ticket_id = ?2 ORDER BY created_at DESC, rowid DESC LIMIT 1)`,
      message,
      id,
      text,
      clock.now(),
    ],
    [
      `UPDATE ticket SET due_at = CASE WHEN state IN ('waiting', 'closed') THEN ? ELSE due_at END, state = CASE state WHEN 'new' THEN 'new' ELSE 'in_progress' END,
         decided_by = NULL, closed_at = NULL, delete_on = NULL, alarms = iif(handled_at IS NULL, alarms, 0), updated_at = ?
       WHERE id = ? AND EXISTS (SELECT 1 FROM ticket_message WHERE id = ?)`,
      dueAt(kind, clock.now()),
      clock.now(),
      id,
      message,
    ],
  ]);
}

export async function answerTicket({ path, body, member }) {
  const row = await ownTicket(path.code, { secret: body.secret, member });
  const text = body.body.trim();
  if (!text || hasAhvNumber(text)) throw new ApiError("invalid", { field: "body" });
  if (row.body === null) throw new ApiError("conflict"); // Text und Verlauf sind gelöscht. Dann beginnt man neu
  await append(row, text);
  return view(await db.one("SELECT * FROM ticket WHERE id = ?", row.id));
}

/**
 * Zurückziehen und löschen. Was als Beleg dient, bleibt, solange der Fall offen ist, und nach dem Verbergen bis zum Löschtag. Steht dazu schon eine Zeile
 * in «Was wurde daraus?», bleibt nur diese, denn sie stammt vom Team. Den Namen der Person verliert sie.
 */
export async function withdrawTicket({ path, body, member }) {
  const row = await ownTicket(path.code, { secret: body.secret, member });
  if (LEGAL.has(row.kind) && (row.state !== "closed" || row.result === "hidden")) throw new ApiError("conflict");
  await db.batch(await namesLeave([row.id]));
  const { outcome } = await db.one("SELECT outcome FROM ticket WHERE id = ?", row.id);
  await rememberGone(row.id, "erased");
  // Die Zeile bekommt eine neue Kennung, denn die alte steht jetzt in der Löschliste und darf nie wieder auftauchen
  const id = random.id();
  await db.batch([
    ["DELETE FROM ticket WHERE id = ?", row.id],
    row.outcome_public === 1 && [
      `INSERT INTO ticket (id, code, secret_hash, client_key, kind, subject, wants_reply, state, due_at, decided_by, github_issue, fixed_version, result, outcome,
         issue_closed, outcome_public, created_at, updated_at, closed_at, delete_on) VALUES (?, ?, 'gelöscht', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      id,
      row.code,
      id,
      row.kind,
      row.subject,
      row.state,
      row.due_at,
      row.decided_by,
      row.github_issue,
      row.fixed_version,
      row.result,
      outcome,
      row.issue_closed,
      row.created_at,
      row.updated_at,
      row.closed_at,
      row.delete_on,
    ],
  ]);
}

// ---- Für andere Bausteine -------------------------------------------------------------------------------------------------------------------

/** Eigene Meldungen, für «Meine Daten». */
export async function exportFor(memberId) {
  const rows = await db.all("SELECT * FROM ticket WHERE member_id = ? ORDER BY created_at, id", memberId);
  const talks = await messagesOf(rows.map((row) => row.id));
  return {
    tickets: rows.map((row) => ({
      ...viewOf(row, talks.get(row.id), (due) => due),
      reporter_name: row.reporter_name,
      reply_email: row.reply_email,
    })),
  };
}

/** Hinweise nach dem Anmelden: Zu diesen Meldungen gibt es eine Antwort, die noch niemand gelesen hat. */
export const noticesFor = async (memberId) =>
  (
    await db.all(
      `SELECT code FROM ticket t WHERE member_id = ? AND EXISTS (
         SELECT 1 FROM ticket_message m WHERE m.ticket_id = t.id AND m.author = 'team' AND m.created_at > coalesce(t.read_at, '')) ORDER BY updated_at DESC LIMIT 20`,
      memberId,
    )
  ).map(({ code }) => ({ kind: "ticket_answered", code }));
