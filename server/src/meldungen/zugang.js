// Wer eine Meldung lesen darf, und wie sie für die Person aussieht, die sie geschrieben hat.
//
// Ein Konto braucht es nicht. Wer meldet, bekommt einen Link mit einem Schlüssel. Der Server leitet ihn aus der Kennung und seinem Geheimnis ab und
// speichert nur den Prüfwert. So kann er denselben Link nochmals geben, wenn eine Antwort unterwegs verloren ging. In der Datenbank steht der Schlüssel nur,
// solange eine Mail mit dem Link auf den Versand wartet.

import { caseOf, MAY_PAUSE } from "../../../web/static/js/plattform/hilfe/arten.js";
import { db, hash, keyedHash } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

/** Der Schlüssel im Link zu einer Meldung, 128 Bit. */
export const secretOf = async (id) => (await keyedHash("ticket link", id)).slice(0, 32);

/** Meldungen mit demselben Wert sind ein Fall. Vom Text steht darin nur ein Prüfwert. */
export async function caseKey(ticket) {
  const { group = null, words = null } = caseOf(ticket) ?? {};
  return words === null ? group : `${group} ${(await hash(words)).slice(0, 32)}`;
}

/** Die Meldung zu einer Kennung, wenn der Schlüssel stimmt oder wenn sie mit diesem Konto gesendet ist. Sonst sieht es aus, als gäbe es sie nicht. */
export async function ownTicket(code, { secret = "", member = null }) {
  const row = await db.one(
    "SELECT * FROM ticket WHERE code = ? AND (secret_hash = ? OR (member_id IS NOT NULL AND member_id = ?))",
    code,
    await hash(secret),
    member?.id ?? null,
  );
  if (!row) throw new ApiError("not_found");
  return row;
}

/** Der Verlauf mehrerer Meldungen auf einmal. @returns {Promise<Map<string, { author: string, body: string, created_at: string }[]>>} */
export async function messagesOf(ids) {
  const rows = await db.all(
    "SELECT ticket_id, author, body, created_at FROM ticket_message WHERE ticket_id IN (SELECT value FROM json_each(?)) ORDER BY created_at, rowid",
    JSON.stringify(ids),
  );
  const talks = new Map(ids.map((id) => [id, []]));
  for (const { ticket_id, ...message } of rows) talks.get(ticket_id).push(message);
  return talks;
}

export const isNews = (row, messages) => messages.some(({ author, created_at }) => author === "team" && created_at > (row.read_at ?? ""));

/** Könnte ein bestätigter Code hier noch etwas bewirken? Wer angemeldet meldet, braucht keinen, die Adresse des Kontos ist schon bestätigt. */
export const needsCode = (row) =>
  MAY_PAUSE.has(row.kind) &&
  row.state !== "closed" &&
  row.member_id === null &&
  Boolean(row.reply_email && row.reporter_name) &&
  !row.email_confirmed_at;

/** Form Ticket. Wer im Team entschieden hat, steht nie darin. */
export const viewOf = (row, messages, shift) => ({
  code: row.code,
  kind: row.kind,
  subject: row.subject,
  body: row.body,
  context: JSON.parse(row.context),
  state: row.state,
  due_at: shift(row.due_at),
  wants_reply: row.wants_reply === 1,
  new_answer: isNews(row, messages),
  result: row.result,
  outcome: row.outcome,
  github_issue: row.issue_closed === 1 ? null : row.github_issue, // die Entwicklung ist fertig, jetzt ist wieder das Team dran
  fixed_version: row.fixed_version,
  delete_on: row.delete_on,
  asks_code: needsCode(row),
  created_at: row.created_at,
  messages,
});
