// Eine Meldung kommt an. Es geht ohne Konto und ohne Mail. Gespeichert wird genau, was in der Anfrage steht, und das ist genau, was die Person vor dem
// Senden gesehen hat. Ist jemand angemeldet, steht das nur dabei, wenn die Zeile «Ihr Konto» noch da war.

import { hasAhvNumber } from "../../../web/static/js/plattform/hilfe/angaben.js";
import { ABOUT_CONTENT, dueAt, FOR_ALL_TO_READ, LEGAL, MAY_PAUSE, URGENT } from "../../../web/static/js/plattform/hilfe/arten.js";
import { clock, db, hash, random } from "../plattform/index.js";
import { DbError } from "../plattform/db.js";
import { ApiError } from "../rahmen/fehler.js";
import { readSwitches } from "../rahmen/schalter.js";
import { shiftedByHolidays } from "../verwaltung/einstellungen.js";
import { askToConfirm } from "./bestaetigen.js";
import { appealAgainst } from "./einspruch.js";
import { append } from "./gespraech.js";
import { aboutOf, evidenceOf } from "./stelle.js";
import { caseKey, secretOf } from "./zugang.js";

const LONGEST_CONTEXT = 20_000; // Zeichen, wie in der Datenbank
const TRIES = 5; // so oft zieht der Server eine neue Kennung, falls es sie schon gibt

const invalid = (field) => new ApiError("invalid", { field });

/** Was keiner Person, keinen Daten und nicht der Sicherheit gilt, wartet, solange das Team die Notbremse gezogen hat. */
async function checkBrake(kind) {
  if (FOR_ALL_TO_READ.has(kind) && !(await readSwitches()).tickets) throw new ApiError("paused", { retryAfter: 3600 });
}

/** Hundert Meldungen zum selben Inhalt brauchen dieselbe Kopie nicht hundertmal. Es zählt nur eine, die niemand zurückziehen kann (LEGAL). */
const newEvidence = async (evidence, key, clientKey) =>
  evidence &&
  (await db.value(
    `SELECT 1 FROM ticket WHERE case_key = ? AND evidence = ? AND client_key <> ? AND state <> 'closed' AND kind IN (SELECT value FROM json_each(?)) LIMIT 1`,
    key,
    evidence,
    clientKey,
    JSON.stringify([...LEGAL]),
  )) === null
    ? evidence
    : null;

async function rowOf(body, member) {
  const { kind, subject: spot = "", context, wants_reply = true, reporter_name = null, reply_email = null, with_account = false } = body;
  const text = body.body.trim();
  if (!text) throw invalid("body");
  if (reporter_name && !ABOUT_CONTENT.has(kind)) throw invalid("reporter_name");
  const attached = JSON.stringify(context);
  if (attached.length > LONGEST_CONTEXT) throw new ApiError("too_large");
  for (const [field, value] of Object.entries({ body: text, context: attached, reporter_name: reporter_name ?? "" }))
    if (hasAhvNumber(value)) throw invalid(field);
  const isAppeal = kind === "appeal";
  const about = isAppeal ? await appealAgainst(spot, member) : await aboutOf(spot, body.share_token);
  const { subject, group, document, person } = about;
  const key = await caseKey({ kind, subject: group, body: text, context, wants_reply });
  return {
    kind,
    subject,
    document_id: document,
    about_id: person,
    context: attached,
    body: text,
    evidence: await newEvidence(await evidenceOf(kind, about), key, body.client_key),
    wants_reply,
    reporter_name: reporter_name?.trim() || null,
    reply_email: reply_email?.trim().toLowerCase() || null,
    member_id: with_account || isAppeal ? (member?.id ?? null) : null,
    case_key: key,
    not_by: about.not_by ?? null, // nur beim Einspruch
    client_key: body.client_key,
  };
}

// Was die Person geschrieben hat, in der Reihenfolge der Spalten unten.
const valuesOf = (row) => [
  row.kind,
  row.subject,
  row.document_id,
  row.about_id,
  row.context,
  row.body,
  row.evidence,
  row.wants_reply,
  row.reporter_name,
  row.reply_email,
  row.member_id,
  row.case_key,
  row.not_by,
  clock.now(),
];

async function insert(row) {
  const id = random.id();
  await db.run(
    `INSERT INTO ticket (kind, subject, document_id, about_id, context, body, evidence, wants_reply, reporter_name, reply_email, member_id, case_key, not_by, updated_at,
       id, code, secret_hash, client_key, due_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ...valuesOf(row),
    id,
    random.code(),
    await hash(await secretOf(id)),
    row.client_key,
    dueAt(row.kind, clock.now()),
    clock.now(),
  );
}

const known = (clientKey) =>
  db.one(
    "SELECT id, code, kind, subject, document_id, about_id, context, body, wants_reply, reporter_name, reply_email, email_confirmed_at, member_id, due_at FROM ticket WHERE client_key = ?",
    clientKey,
  );

/** Ist ausser dem Text alles gleich? Sonst stünde in der ersten Meldung etwas anderes, als die Person jetzt vor sich sieht. */
const isSameBesidesText = (first, row) =>
  ["kind", "subject", "about_id", "context", "reporter_name", "reply_email", "member_id"].every((name) => first[name] === row[name]) &&
  (first.wants_reply === 1) === row.wants_reply;

/**
 * Dieselbe Meldung kommt nochmals: Die Antwort ging unterwegs verloren. Hat die Person inzwischen weitergeschrieben, gilt, was jetzt dasteht. Hat das
 * Team den ersten Text schon offen gehabt, bleibt der stehen, und der neue folgt als Nachricht. Hat sie auch etwas anderes geändert, zum Beispiel die Art
 * oder ihre Adresse, ist es eine eigene Meldung. Eine Lücke darf nicht als «falsche Zahl» weiterlaufen, nur weil die erste Antwort verloren ging.
 *
 * Was etwas vorläufig verbergen kann, ersetzt nie eine Meldung zu etwas anderem. Sonst machte jemand aus einer alten Rückmeldung eine Drohung, und die 24
 * Stunden wären schon vorbei. Und worauf ein Verbergen beruht, ändert sich nicht mehr. Sonst bliebe es zu, ohne dass der Fall noch davon handelt.
 */
async function again(first, row) {
  const isNewReason = MAY_PAUSE.has(row.kind) && !["kind", "subject", "document_id", "about_id"].every((name) => first[name] === row[name]);
  const replaced = isNewReason
    ? 0
    : await db.run(
        `UPDATE ticket SET kind = ?, subject = ?, document_id = ?, about_id = ?, context = ?, body = ?, evidence = ?, wants_reply = ?, reporter_name = ?, reply_email = ?, member_id = ?,
       case_key = ?, not_by = ?, updated_at = ?, email_confirmed_at = iif(reply_email IS ?, email_confirmed_at, NULL), due_at = ?
     WHERE id = ? AND state = 'new' AND handled_at IS NULL AND NOT EXISTS (SELECT 1 FROM ticket_message WHERE ticket_id = ticket.id)
       AND NOT EXISTS (SELECT 1 FROM precaution WHERE ticket_id = ticket.id)`,
        ...valuesOf(row),
        row.reply_email,
        first.kind === row.kind ? first.due_at : dueAt(row.kind, clock.now()),
        first.id,
      );
  if (!replaced && !isSameBesidesText(first, row)) return store({ ...row, client_key: `${row.client_key}+` });
  if (!replaced && row.body !== first.body) await append(first, row.body);
  return known(row.client_key);
}

async function store(row) {
  for (let round = 0; round < TRIES; round += 1) {
    const first = await known(row.client_key);
    if (first) return again(first, row);
    try {
      await insert(row);
      return await known(row.client_key);
    } catch (error) {
      // «client_key»: Dieselbe Anfrage lief zweimal zugleich. «code»: Diese Kennung gibt es schon
      if (!(error instanceof DbError) || error.kind !== "unique") throw error;
    }
  }
  throw new ApiError("unavailable", { retryAfter: 30 });
}

export async function createTicket({ body, member, connection, later }) {
  await checkBrake(body.kind);
  const row = await rowOf(body, member);
  const stored = await store(row);
  const { id, code, due_at, member_id: account } = stored;
  const asks = await askToConfirm(stored, { connection, later });
  const shift = URGENT.has(body.kind) ? (due) => due : await shiftedByHolidays();
  // Ist die Anmeldung beim Schreiben abgelaufen, hängt die Meldung an keinem Konto. Das muss die Person wissen, sonst sucht sie die Antwort am falschen Ort
  return { code, secret: await secretOf(id), due_at: shift(due_at), with_account: account !== null, asks_code: asks };
}
