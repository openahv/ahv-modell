// Meldungen als Fälle für den Eingang des Teams. Gleiche Meldungen sind ein Fall. Was auf die Person oder auf die Entwicklung wartet, steht nicht darin,
// bis es weitergeht.

import { beginningOf, FOR_ALL_TO_READ, minutesOf, URGENT, urgencyOf } from "../../../web/static/js/plattform/hilfe/arten.js";
import { displayNames } from "../konten/personen.js";
import { clock, db } from "../plattform/index.js";
import { shiftedByHolidays } from "../verwaltung/einstellungen.js";
import { reasonFor } from "../verwaltung/gruende.js";
import { draftIn, targetAmong, wasDeleted } from "./stelle.js";
import { messagesOf } from "./zugang.js";

/** So lange gilt ein Fall als offen bei jemandem. Danach darf ihn jede andere Person im Team nehmen. */
export const HELD = { minutes: 15 };
const heldSince = () => clock.plus({ minutes: -HELD.minutes });
export const MOST = 50; // so viele Meldungen zeigt ein Fall auf einmal, Dringendes zuerst, danach die ältesten
// Zum selben Inhalt kommen verschiedene Gründe zusammen. Den Fall bestimmt der dringendste, sonst steckte eine Drohung hinter einer harmlosen Meldung
const URGENT_KINDS = JSON.stringify([...URGENT]);

/** Alles, was auf das Team wartet, ein Eintrag je Fall. */
export async function cases() {
  const rows = await db.all(
    `SELECT * FROM (
       SELECT code, kind, subject, substr(coalesce(body, outcome), 1, 200) AS words, handled_by, handled_at, issue_closed, person_gone,
         count(*) OVER one AS count, min(due_at) OVER one AS due_at, sum(created_at > ?) OVER one AS today, max(updated_at) OVER one AS changed_at,
         max(wants_reply) OVER one AS wants_reply,
         (SELECT author FROM ticket_message m WHERE m.ticket_id = ticket.id ORDER BY created_at DESC, rowid DESC LIMIT 1) AS last_author,
         row_number() OVER (PARTITION BY coalesce(case_key, id) ORDER BY kind IN (SELECT value FROM json_each(?)) DESC, created_at, id) AS place
       FROM ticket WHERE state IN ('new', 'in_progress') WINDOW one AS (PARTITION BY coalesce(case_key, id))
     ) WHERE place = 1 ORDER BY due_at`,
    clock.plus({ hours: -24 }),
    URGENT_KINDS,
  );
  const [shift, names] = await Promise.all([shiftedByHolidays(), displayNames(new Set(rows.map((row) => row.handled_by).filter(Boolean)))]);
  return rows.map((row) => ({
    kind: "ticket",
    ref: row.code,
    title: beginningOf(row.words),
    urgency: urgencyOf(row.kind, row.today),
    due_at: URGENT.has(row.kind) ? row.due_at : shift(row.due_at),
    minutes: minutesOf(row.kind, row.count),
    count: row.count,
    open_with: row.handled_at > heldSince() ? (names.get(row.handled_by) ?? null) : null,
    checks: [],
    details: { kind: row.kind, subject: row.subject, reason: reasonOf(row), wants_reply: row.wants_reply === 1, changed_at: row.changed_at },
  }));
}

/** Warum der Fall gerade hier steht: neu, die Person hat geschrieben, oder die Entwicklung ist fertig. */
function reasonOf({ last_author: last, issue_closed: isIssueClosed }) {
  if (last === "sender") return "person_wrote";
  if (isIssueClosed === 1) return "issue_closed";
  return last === null ? "new" : "open";
}

/** Alle Meldungen, die zum selben Fall gehören und noch offen sind. owner_id: Wem das Dokument gehört, um das es geht, auch
 * wenn der Server es nicht bestätigt hat, zum Beispiel weil der Link zum Entwurf fehlte. Sonst sähe die Person, wer sie gemeldet hat. */
export const openInCase = (row, most = MOST) =>
  db.all(
    `SELECT *, (SELECT owner_id FROM document d WHERE d.id = ticket.document_id OR d.code = substr(ticket.subject, instr(ticket.subject, ':') + 1, 6)) AS owner_id FROM ticket
     WHERE state IN ('new', 'in_progress') AND coalesce(case_key, id) = ? ORDER BY kind IN (SELECT value FROM json_each(?)) DESC, created_at, id LIMIT ?`,
    row.case_key ?? row.id,
    URGENT_KINDS,
    most,
  );

/** Was es zur selben Stelle schon gibt: zuerst, woran die Entwicklung arbeitet, dann Beantwortetes. So antwortet das Team zweimal dasselbe. */
const alike = (row) =>
  row.subject && FOR_ALL_TO_READ.has(row.kind)
    ? db.all(
        `SELECT code, kind, state, iif(issue_closed = 1, NULL, github_issue) AS github_issue, result, outcome, outcome_public, fixed_version, closed_at,
           (SELECT body FROM ticket_message m WHERE m.ticket_id = t.id AND m.author = 'team' ORDER BY m.created_at DESC, m.rowid DESC LIMIT 1) AS answer
         FROM ticket t WHERE subject = ? AND kind IN ('feedback', 'wrong_number', 'wrong_answer', 'broken', 'barrier') AND state IN ('waiting', 'closed') AND id <> ?
         ORDER BY state = 'waiting' DESC, updated_at DESC LIMIT 3`,
        row.subject,
        row.id,
      )
    : [];

const reportOf = (row, messages) => ({
  code: row.code,
  kind: row.kind,
  subject: row.subject,
  body: row.body,
  context: JSON.parse(row.context),
  state: row.state,
  created_at: row.created_at,
  closed_at: row.closed_at,
  wants_reply: row.wants_reply === 1,
  has_contact: row.reporter_name !== null || row.reply_email !== null || row.member_id !== null,
  with_account: row.member_id !== null,
  person_gone: row.person_gone,
  messages,
});

/**
 * Einen Entwurf hat die Person nie veröffentlicht. Wer im Team einen Fall mit einer Kopie daraus öffnet, steht darum zuerst im Protokoll, dann erst kommt sie
 * heraus. Einmal je Person und Kopie genügt, sonst stünde bei jedem Neuladen eine Zeile da.
 */
const noteReading = ({ code }, by) =>
  db.run(
    `INSERT INTO audit_log (at, actor_id, action, object, reason) SELECT ?1, ?2, ?3, ?4, ?5
     WHERE NOT EXISTS (SELECT 1 FROM audit_log WHERE action = ?3 AND object = ?4 AND actor_id = ?2)`,
    clock.now(),
    by.id,
    "draft.read",
    `meldung:${code}`,
    reasonFor("draft.read"),
  );

/**
 * Ein Fall mit allen offenen Meldungen, dem Verlauf und dem, was es zur selben Stelle schon gibt. Eine erledigte Meldung zeigt nur sich selbst.
 * `seen` ist der Stand. Wer entscheidet, nennt ihn wieder, und der Entscheid gilt nur für Meldungen, die seither gleich geblieben sind.
 * @param {{ id: string }} by wer im Team liest
 */
export async function caseOf(kind, ref, by) {
  if (kind !== "ticket") return null;
  const row = await db.one("SELECT * FROM ticket WHERE code = ?", ref);
  if (!row) return null;
  const isOpen = ["new", "in_progress"].includes(row.state);
  const rows = isOpen ? await openInCase(row) : [row];
  const [talks, known, shift, count] = await Promise.all([
    messagesOf(rows.map(({ id }) => id)),
    alike(row),
    shiftedByHolidays(),
    isOpen ? db.value("SELECT count(*) FROM ticket WHERE state IN ('new', 'in_progress') AND coalesce(case_key, id) = ?", row.case_key ?? row.id) : 1,
  ]);
  const [first] = rows;
  const target = await targetAmong(rows);
  const told = rows.find((one) => one.outcome_public === 1) ?? first;
  const held = rows.find(({ handled_by, handled_at }) => handled_by !== null && handled_at > heldSince());
  const today = rows.filter(({ created_at }) => created_at > clock.plus({ hours: -24 })).length;
  const due = rows.map(({ due_at }) => due_at).sort()[0];
  const copy = rows.find(({ evidence }) => evidence !== null);
  if (copy && draftIn(copy.subject) !== null) await noteReading(copy, by);
  return {
    kind: "ticket",
    ref: first.code,
    title: beginningOf(first.body ?? first.outcome),
    urgency: urgencyOf(first.kind, today),
    due_at: URGENT.has(first.kind) ? due : shift(due),
    minutes: minutesOf(first.kind, count),
    count,
    open_with: held ? ((await displayNames([held.handled_by])).get(held.handled_by) ?? null) : null,
    checks: [],
    details: {
      kind: first.kind,
      subject: first.subject,
      state: row.state,
      reason: isOpen ? reasonOf({ last_author: talks.get(first.id).at(-1)?.author ?? null, issue_closed: first.issue_closed }) : "done",
      seen: rows
        .map(({ updated_at }) => updated_at)
        .sort()
        .at(-1),
      held_by: held?.handled_by ?? null,
      github_issue: first.github_issue,
      result: first.result,
      outcome: told.outcome,
      outcome_public: told.outcome_public === 1,
      // Ist die Person weg, um die es ging, darf hier nichts mehr über sie stehen, auch nichts Neues (W-41)
      may_publish: FOR_ALL_TO_READ.has(first.kind) && rows.every(({ person_gone }) => person_gone < 2),
      target, // worum es geht, mit dem Stand von heute
      deleted: target === null && rows.some(wasDeleted),
      evidence: JSON.parse(copy?.evidence ?? "null"), // die Kopie von damals
      reports: rows.map((one) => reportOf(one, talks.get(one.id))),
      alike: known.map(({ outcome_public, ...one }) => ({ ...one, outcome_public: outcome_public === 1 })),
    },
  };
}
