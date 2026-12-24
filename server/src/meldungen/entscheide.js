// Was das Team mit einer Meldung tut: antworten, zurückfragen, abschliessen, zusammenlegen, an die Entwicklung geben.
//
// Ein Entscheid gilt für alle Meldungen des Falls oder nur für die genannten, und immer nur für die, die das Team so gesehen hat (`seen`). Schreibt
// jemand im selben Moment noch etwas, bleibt diese Meldung offen. Alles geschieht in einem Bündel mit dem Eintrag ins Protokoll. Niemand entscheidet über
// Eigenes, und über einen Einspruch entscheidet nie, wer den ersten Entscheid traf.

import { hasAhvNumber } from "../../../web/static/js/plattform/hilfe/angaben.js";
import { deleteOn, dueAt, FOR_ALL_TO_READ, KEPT_LONGER, URGENT } from "../../../web/static/js/plattform/hilfe/arten.js";
import { audit } from "../kern/index.js";
import { displayNames } from "../konten/personen.js";
import { clock, db, queueMail, random } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { shiftedByHolidays } from "../verwaltung/einstellungen.js";
import { HELD, openInCase } from "./faelle.js";
import { messagesOf, secretOf, viewOf } from "./zugang.js";

const AT_ONCE = 200; // so viele Meldungen schliesst ein Entscheid höchstens. Der Rest bleibt als derselbe Fall offen
const ROUNDS = 3; // so oft versucht er es nochmals, wenn genau dazwischen jemand schreibt

const invalid = (field) => new ApiError("invalid", { field });
const conflict = () => new ApiError("conflict");
const heldSince = () => clock.plus({ minutes: -HELD.minutes });
const idsOf = (rows) => JSON.stringify(rows.map(({ id }) => id));

async function rowOf(code) {
  const row = await db.one("SELECT * FROM ticket WHERE code = ?", code);
  if (!row) throw new ApiError("not_found");
  return row;
}

/** «Ich habe diesen Fall offen.» Alles andere, was dieselbe Person offen hatte, wird frei. */
async function take(row, { over = false }, by) {
  const [theCase, now] = [row.case_key ?? row.id, clock.now()];
  const [mine] = await db.batch([
    [
      `UPDATE ticket SET handled_by = ?1, handled_at = ?2 WHERE state IN ('new', 'in_progress') AND coalesce(case_key, id) = ?3 AND (?4 = 1 OR NOT EXISTS (
         SELECT 1 FROM ticket h WHERE h.state IN ('new', 'in_progress') AND coalesce(h.case_key, h.id) = ?3 AND h.handled_by <> ?1 AND h.handled_at > ?5))`,
      by.id,
      now,
      theCase,
      over,
      heldSince(),
    ],
    ["UPDATE ticket SET handled_by = NULL WHERE handled_by = ? AND coalesce(case_key, id) <> ?", by.id, theCase],
  ]);
  if (!mine.changed) throw conflict();
}

/** Über Eigenes entscheidet niemand: nicht über die eigene Meldung, nicht über eine zur eigenen Person, nicht über den Einspruch gegen den eigenen Entscheid. */
const isOwn = (row, by) => [row.member_id, row.about_id, row.not_by].includes(by.id);

/** Die Meldungen, für die der Entscheid gilt. */
async function chosenFrom(row, { seen, codes = null }, by) {
  const open = await openInCase(row, AT_ONCE);
  if (open.some(({ handled_by, handled_at }) => handled_by !== null && handled_by !== by.id && handled_at > heldSince())) throw conflict();
  const same = open.filter(({ code, updated_at }) => updated_at <= seen && (codes === null || codes.includes(code)));
  if (!same.length) throw conflict();
  const others = same.filter((one) => !isOwn(one, by));
  if (!others.length) throw new ApiError("not_allowed");
  return others;
}

/**
 * Die erste Zeile jedes Bündels. Hat sich eine der Meldungen seit dem Nachsehen geändert, bleibt `updated_at` leer. Das nimmt die Datenbank nicht an,
 * und das ganze Bündel fällt dahin.
 */
const unchanged = (rows, seen) => [
  `UPDATE ticket SET updated_at = CASE WHEN ? = (SELECT count(*) FROM ticket WHERE id IN (SELECT value FROM json_each(?)) AND updated_at <= ?
     AND state IN ('new', 'in_progress')) THEN updated_at END WHERE id = ?`,
  rows.length,
  idsOf(rows),
  seen,
  rows[0].id,
];

const messageStep = (rows, text) => [
  "INSERT INTO ticket_message (id, ticket_id, author, body, created_at) SELECT value || '-' || ?, value, 'team', ?, ? FROM json_each(?)",
  random.id(),
  text,
  clock.now(),
  idsOf(rows),
];

/** Eine Mail nur an die, die eine Antwort wünschen und eine Adresse oder ein Konto haben. Darin steht der Link, nie der Text. */
const mailSteps = (rows, template) =>
  Promise.all(
    rows
      .filter((row) => row.wants_reply === 1 && (row.reply_email !== null || row.member_id !== null))
      .map(async ({ id, code }) => queueMail(template, { ticket: id }, { code, secret: await secretOf(id) })),
  );

/** «Was wurde daraus?» gehört zum Fall. Öffentlich steht es nur einmal, bei der ältesten Meldung. */
function outcomeStep(rows, { outcome, outcome_public: isPublic }) {
  if (outcome === undefined && isPublic === undefined) return null;
  const text = outcome?.trim();
  if (isPublic && !(text ?? rows[0].outcome)) throw invalid("outcome");
  if (text && hasAhvNumber(text)) throw invalid("outcome");
  const allowed = rows.every(({ kind, person_gone }) => FOR_ALL_TO_READ.has(kind) && person_gone < 2);
  if (!allowed && (text || isPublic)) throw invalid("outcome");
  return [
    `UPDATE ticket SET outcome = coalesce(?1, outcome), outcome_public = CASE WHEN id = ?2 THEN coalesce(?3, outcome_public) ELSE 0 END
     WHERE id IN (SELECT value FROM json_each(?4))`,
    text ?? null,
    rows[0].id,
    isPublic ?? null,
    idsOf(rows),
  ];
}

/** Was sich an den Meldungen selbst ändert. state «open» heisst: Arbeitet die Entwicklung daran, wartet die Meldung wieder auf sie. */
const changeStep = (rows, { state, due = null, result = null, version = null, issue = null, by = null }) => [
  `UPDATE ticket SET state = CASE ?1 WHEN 'open' THEN iif(github_issue IS NULL, 'in_progress', 'waiting') ELSE ?1 END, due_at = coalesce(?2, due_at),
     result = coalesce(?3, result), fixed_version = coalesce(?4, fixed_version), github_issue = coalesce(?5, github_issue), decided_by = ?6,
     closed_at = iif(?1 = 'closed', ?7, NULL), delete_on = CASE WHEN ?1 <> 'closed' THEN NULL WHEN kind IN (SELECT value FROM json_each(?8)) THEN ?9 ELSE ?10 END,
     handled_by = NULL, handled_at = ?7, updated_at = ?7
   WHERE id IN (SELECT value FROM json_each(?11))`,
  state,
  due,
  result,
  version,
  issue,
  by?.id ?? null,
  clock.now(),
  JSON.stringify([...KEPT_LONGER]),
  deleteOn("insult", clock.now()),
  deleteOn("feedback", clock.now()),
  idsOf(rows),
];

// ---- Die Entscheide -------------------------------------------------------------------------------------------------------------------------

const wantsAnswer = (rows) => rows.some((row) => row.wants_reply === 1);
const textOf = (decision) => {
  const text = decision.message?.trim() ?? "";
  if (hasAhvNumber(text)) throw invalid("message");
  return text;
};
const RESULTS = {
  fixed: "behoben",
  explained: "erklärt",
  as_intended: "bewusst so",
  hidden: "verborgen",
  kept: "bleibt sichtbar",
  no_action: "ohne Folge",
};
const howMany = (rows, word = "") => [word, rows.length > 1 ? `${rows.length} Meldungen` : ""].filter(Boolean).join(", ");

// Jeder gibt zurück, was sich ändert, welche Mail hinausgeht und was als Grund im Protokoll steht.
const DECISIONS = {
  /** Schreiben, der Fall bleibt offen. Ohne Text geht nur eine Zeile für «Was wurde daraus?». */
  answer(rows, decision) {
    if (!textOf(decision) && decision.outcome === undefined) throw invalid("message");
    return { change: { state: "open", due: dueAt(rows[0].kind, clock.now()) }, mail: "ticket_answered", reason: howMany(rows) };
  },
  /** Zurückfragen. Ohne Antwort schliesst sich der Fall nach vierzehn Tagen von selbst. */
  ask(rows, decision) {
    if (!textOf(decision)) throw invalid("message");
    if (!wantsAnswer(rows)) throw invalid("do");
    return { change: { state: "waiting" }, mail: "ticket_question", reason: howMany(rows) };
  },
  /** Abschliessen. Wer eine Antwort wünscht, bekommt immer einen Satz mit dem Grund. */
  close(rows, decision, by) {
    if (!decision.result) throw invalid("result");
    if (!textOf(decision) && wantsAnswer(rows)) throw invalid("message");
    const version = decision.fixed_version?.trim() || null;
    return {
      change: { state: "closed", result: decision.result, version, by },
      mail: "ticket_answered",
      reason: howMany(rows, RESULTS[decision.result]),
    };
  },
  /** An die Entwicklung. Der Fall wartet, bis der Eintrag auf GitHub geschlossen ist. */
  issue(rows, decision) {
    if (!rows.every(({ kind }) => FOR_ALL_TO_READ.has(kind))) throw invalid("number"); // Personen, Daten und Sicherheit gehören nie ins öffentliche GitHub
    if (!textOf(decision) && wantsAnswer(rows) && rows.some((row) => row.github_issue === null)) throw invalid("message");
    return { change: { state: "waiting", issue: decision.number }, mail: "ticket_answered", reason: howMany(rows, `Eintrag ${decision.number}`) };
  },
};

/** Führt einen Entscheid ganz oder gar nicht aus. */
async function decide(row, name, decision, by) {
  if (!decision.seen) throw invalid("seen");
  const text = textOf(decision);
  for (let round = 0; round < ROUNDS; round += 1) {
    const rows = await chosenFrom(row, decision, by);
    const { change, mail, reason } = DECISIONS[name](rows, decision, by);
    try {
      return await db.batch([
        unchanged(rows, decision.seen),
        text && messageStep(rows, text),
        outcomeStep(rows, decision),
        changeStep(rows, change),
        ...(text ? await mailSteps(rows, mail) : []),
        audit(by, `ticket.${name}`, `meldung:${rows[0].code}`, reason),
      ]);
    } catch (error) {
      if (error.detail !== "ticket.updated_at") throw error; // Sonst hat genau dazwischen jemand geschrieben. Nochmals, ohne diese Meldung
    }
  }
  throw conflict();
}

/**
 * Legt Meldungen zu einem anderen Fall. Danach gilt für sie dasselbe wie für diesen: Arbeitet die Entwicklung schon daran, warten auch sie. Dokument und
 * Person des Falls gehen mit, sonst bliebe ihr Text stehen, wenn die Person ihr Konto löscht (W-41).
 */
async function merge(row, decision, by) {
  if (!decision.seen) throw invalid("seen");
  const target = await db.one("SELECT * FROM ticket WHERE code = ? AND state <> 'closed'", decision.into ?? "");
  const waits = target?.state === "waiting" && target.github_issue !== null;
  // Arbeitet die Entwicklung schon an derselben Stelle, liegt jener Fall nicht mehr im Eingang, und dies ist eine neue Meldung dazu. Sonst sind es dieselben
  if (!target || (!waits && (target.case_key ?? target.id) === (row.case_key ?? row.id))) throw invalid("into");
  if (FOR_ALL_TO_READ.has(target.kind) !== FOR_ALL_TO_READ.has(row.kind)) throw invalid("into"); // Fristen und Folgen sind zu verschieden
  const text = textOf(decision);
  const rows = await chosenFrom(row, decision, by);
  try {
    await db.batch([
      unchanged(rows, decision.seen),
      text && messageStep(rows, text),
      changeStep(rows, waits ? { state: "waiting", issue: target.github_issue } : { state: "in_progress" }),
      [
        `UPDATE ticket SET case_key = ?, document_id = coalesce(document_id, ?), about_id = coalesce(about_id, ?), due_at = min(due_at, ?)
         WHERE id IN (SELECT value FROM json_each(?))`,
        target.case_key ?? target.id,
        target.document_id,
        target.about_id,
        target.due_at,
        idsOf(rows),
      ],
      ...(text ? await mailSteps(rows, "ticket_answered") : []),
      audit(by, "ticket.merge", `meldung:${rows[0].code}`, howMany(rows, `zu ${target.code}`)),
    ]);
  } catch (error) {
    throw error.detail === "ticket.updated_at" ? conflict() : error;
  }
}

const teamView = async (code) => {
  const row = await rowOf(code);
  return viewOf(row, (await messagesOf([row.id])).get(row.id), URGENT.has(row.kind) ? (due) => due : await shiftedByHolidays());
};

/** Jeder Entscheid des Teams über eine Meldung, Form TicketDecision. */
export async function decideTicket(code, decision, by) {
  const row = await rowOf(code);
  if (decision.do === "take") await take(row, decision, by);
  else if (decision.do === "merge") await merge(row, decision, by);
  else await decide(row, decision.do, decision, by);
  return teamView(code);
}

/** Vermerkt den Eintrag, den ein Mensch auf GitHub angelegt hat, und schreibt im selben Schritt der Person. */
export const linkIssue = async (code, body, by) => decide(await rowOf(code), "issue", body, by);

const PURPOSES = { question: "Rückfrage", identity: "Identität klären", law: "Rechtsfall", data: "Auskunft oder Löschen" };

/**
 * Name, Adresse und Konto zu einer Meldung. Zuerst steht es mit Person, Zeit und Grund im Protokoll, dann erst kommt es heraus.
 * @returns {Promise<{ name: string | null, email: string | null, account: { id: string, name: string } | null }>}
 */
export async function showContact(code, purpose, by) {
  const row = await rowOf(code);
  await db.batch([audit(by, "ticket.show_contact", `meldung:${code}`, PURPOSES[purpose])]);
  const account = row.member_id && { id: row.member_id, name: (await displayNames([row.member_id])).get(row.member_id) ?? "" };
  return { name: row.reporter_name, email: row.reply_email, account: account || null };
}
