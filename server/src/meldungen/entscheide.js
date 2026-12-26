// Was das Team mit einer Meldung tut: antworten, zurückfragen, abschliessen, zusammenlegen, an die Entwicklung geben.
//
// Ein Entscheid gilt für die genannten Meldungen des Falls, und immer nur so, wie das Team sie gesehen hat (`seen`). Schreibt jemand im selben Moment noch
// etwas, bleibt diese Meldung offen. Von denen, die der Fall nicht mehr zeigt, kommen nur jene mit, die dasselbe sagen. Alles geschieht in einem Bündel mit dem Eintrag ins Protokoll. Niemand entscheidet über
// Eigenes, und über einen Einspruch entscheidet nie, wer den ersten Entscheid traf.

import { hasAhvNumber } from "../../../web/static/js/plattform/hilfe/angaben.js";
import {
  ABOUT_CONTENT,
  APPEAL_RESULTS,
  deleteOn,
  dueAt,
  FOR_ALL_TO_READ,
  KEPT_LONGER,
  URGENT,
} from "../../../web/static/js/plattform/hilfe/arten.js";
import { audit } from "../kern/index.js";
import { displayNames } from "../konten/personen.js";
import { clock, db, queueMail, random } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { shiftedByHolidays } from "../verwaltung/einstellungen.js";
import { HELD, MOST, openInCase } from "./faelle.js";
import { targetAmong, targetOf, wasDeleted } from "./stelle.js";
import { release } from "./vorsorge.js";
import { messagesOf, secretOf, viewOf } from "./zugang.js";

const AT_ONCE = 200; // so viele Meldungen schliesst ein Entscheid höchstens. Der Rest bleibt als derselbe Fall offen
const ROUNDS = 3; // so oft versucht er es nochmals, wenn genau dazwischen jemand schreibt

const invalid = (field) => new ApiError("invalid", { field });
const conflict = () => new ApiError("conflict");
const heldSince = () => clock.plus({ minutes: -HELD.minutes });
const idsOf = (rows) => JSON.stringify(rows.map(({ id }) => id));

async function rowOf(code) {
  const row = await db.one(
    "SELECT *, (SELECT owner_id FROM document d WHERE d.id = ticket.document_id OR d.code = substr(ticket.subject, instr(ticket.subject, ':') + 1, 6)) AS owner_id FROM ticket WHERE code = ?",
    code,
  );
  if (!row) throw new ApiError("not_found");
  return row;
}

/** «Ich habe diesen Fall offen.» Alles andere, was dieselbe Person offen hatte, wird frei. Wer ihn nur nochmals lädt, steht nicht nochmals im Protokoll. */
async function take(row, { over = false }, by) {
  if (await isForOthers(row.code, by)) return; // Wer hier nichts entscheiden darf, hält auch niemanden auf
  const [theCase, now] = [row.case_key ?? row.id, clock.now()];
  const [, mine] = await db.batch([
    // Vor dem Nehmen, solange noch dasteht, wer ihn bisher hatte
    [
      `INSERT INTO audit_log (at, actor_id, action, object, reason)
       SELECT ?1, ?2, iif(theirs, 'ticket.take_over', 'ticket.take'), ?3, iif(theirs, 'war bei jemand anderem offen', 'zum Bearbeiten geöffnet')
       FROM (SELECT count(*) AS open, coalesce(max(handled_by = ?2 AND handled_at > ?4), 0) AS mine, coalesce(max(handled_by <> ?2 AND handled_at > ?4), 0) AS theirs
             FROM ticket WHERE state IN ('new', 'in_progress') AND coalesce(case_key, id) = ?5)
       WHERE open > 0 AND mine = 0 AND (theirs = 0 OR ?6 = 1)`,
      now,
      by.id,
      `meldung:${row.code}`,
      heldSince(),
      theCase,
      over,
    ],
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

/** Geht es in der Meldung um diese Person oder um ihr Dokument? */
const isAbout = (row, by) => [row.about_id, row.owner_id].includes(by.id);
/** Über Eigenes entscheidet niemand: nicht über die eigene Meldung, nicht über eine zur eigenen Person, nicht über den Einspruch gegen den eigenen Entscheid. */
const isOwn = (row, by) => isAbout(row, by) || [row.member_id, row.not_by].includes(by.id);

/** Entscheidet darüber eine andere Person im Team? Dann zeigt die Verwaltung keine Knöpfe. */
export async function isForOthers(code, by) {
  const row = await rowOf(code);
  const rows = OPEN.has(row.state) ? await openInCase(row, AT_ONCE) : [row];
  return rows.every((one) => isOwn(one, by));
}

const wordsOf = ({ body }) => (body ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/** Die Meldungen, für die der Entscheid gilt. Ohne `codes` sind es die, die der Fall zeigt. */
async function chosenFrom(row, { seen, codes = null }, by) {
  const open = await openInCase(row, AT_ONCE);
  if (open.some(({ handled_by, handled_at }) => handled_by !== null && handled_by !== by.id && handled_at > heldSince())) throw conflict();
  const chosen = open.filter(({ code, updated_at }, place) => updated_at <= seen && (codes === null ? place < MOST : codes.includes(code)));
  // Hundertmal derselbe Text braucht nicht zwei Runden. Aber was anders lautet oder schon weitergeht, liest das Team zuerst
  const said = new Set(chosen.map(wordsOf));
  const same = open
    .slice(MOST)
    .filter((one) => !chosen.includes(one) && one.updated_at <= one.created_at && one.body !== null && said.has(wordsOf(one)));
  if (!chosen.length) throw conflict();
  const others = [...chosen, ...same].filter((one) => !isOwn(one, by));
  if (!others.length) throw new ApiError("not_allowed");
  return others;
}

/** Hat sich seit dem Nachsehen eine der Meldungen geändert, oder ist eine weg, nimmt die Datenbank diese Zeile nicht an, und das ganze Bündel fällt dahin. */
const unchanged = (rows) => [
  `INSERT INTO ticket_message (id, ticket_id, author, body, created_at) SELECT '', '', 'team', NULL, '' WHERE ? <> (
     SELECT count(*) FROM json_each(?) w JOIN ticket t ON t.id = w.value ->> 'id' AND t.updated_at = w.value ->> 'at' WHERE t.state IN ('new', 'in_progress'))`,
  rows.length,
  JSON.stringify(rows.map(({ id, updated_at: at }) => ({ id, at }))),
];
const isChanged = (error) => error.detail === "ticket_message.body";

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

const OPEN = new Set(["new", "in_progress"]);

/** «Was wurde daraus?» gehört zum Fall. Öffentlich steht es nur einmal, bei der ältesten Meldung, für die der Entscheid gilt. */
function outcomeSteps(rows, { outcome, outcome_public: isPublic }) {
  if (outcome === undefined && isPublic === undefined) return [];
  const text = outcome?.trim();
  if (isPublic && !(text ?? rows[0].outcome)) throw invalid("outcome");
  if (text && hasAhvNumber(text)) throw invalid("outcome");
  const allowed = rows.every(({ kind, person_gone }) => FOR_ALL_TO_READ.has(kind) && person_gone < 2);
  if (!allowed && (text || isPublic)) throw invalid("outcome");
  return [
    // Stand die Zeile bisher bei einer Meldung ohne Haken, wandert sie oder geht mit. Was von einem früheren Fall ist, bleibt
    isPublic !== undefined &&
      OPEN.has(rows[0].state) && [
        "UPDATE ticket SET outcome_public = 0 WHERE outcome_public = 1 AND state IN ('new', 'in_progress') AND coalesce(case_key, id) = ?",
        rows[0].case_key ?? rows[0].id,
      ],
    [
      `UPDATE ticket SET outcome = coalesce(?1, outcome), outcome_public = CASE WHEN id = ?2 THEN coalesce(?3, outcome_public) ELSE 0 END
       WHERE id IN (SELECT value FROM json_each(?4))`,
      text ?? null,
      rows[0].id,
      isPublic ?? null,
      idsOf(rows),
    ],
  ];
}

/**
 * Was sich an den Meldungen selbst ändert. state «open» heisst: Arbeitet die Entwicklung noch daran, wartet die Meldung wieder auf sie. Was verborgen ist,
 * bleibt es, ausser das Team zeigt es wieder («kept»). Sonst verlöre eine spätere Nachfrage den Beleg. Geht etwas an die Entwicklung, gilt ein früheres
 * «behoben» nicht mehr, auch nicht in «Was wurde daraus?».
 */
const changeStep = (rows, { state, due = null, result = null, version = null, issue = null, by = null }) => [
  `UPDATE ticket SET state = CASE ?1 WHEN 'open' THEN iif(github_issue IS NULL OR issue_closed = 1, 'in_progress', 'waiting') ELSE ?1 END,
     due_at = coalesce(?2, due_at), result = CASE WHEN result = 'hidden' AND ?3 IS NOT 'kept' THEN result WHEN ?5 IS NULL THEN coalesce(?3, result) END,
     fixed_version = iif(?1 = 'closed' OR ?5 IS NOT NULL, ?4, fixed_version),
     issue_closed = iif(?5 IS NULL, issue_closed, 0), github_issue = coalesce(?5, github_issue), decided_by = ?6,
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
  no_action: "nichts zu tun",
};
const OF_APPEAL = { fixed: "Einspruch gutgeheissen", as_intended: "der Entscheid bleibt" };
const howMany = (rows, word = "") => [word, rows.length > 1 ? `${rows.length} Meldungen` : ""].filter(Boolean).join(", ");

// Jeder gibt zurück, was sich ändert, welche Mail hinausgeht und was als Grund im Protokoll steht.
const DECISIONS = {
  /** Schreiben, der Fall bleibt offen. Ohne Text geht nur eine Zeile für «Was wurde daraus?». */
  answer(rows, decision) {
    if (!textOf(decision) && decision.outcome === undefined) throw invalid("message");
    return {
      change: { state: "open", due: dueAt(rows[0].kind, clock.now()) },
      mail: "ticket_answered",
      reason: howMany(rows, "der Fall bleibt offen"),
    };
  },
  /** Zurückfragen. Ohne Antwort schliesst sich der Fall nach vierzehn Tagen von selbst. */
  ask(rows, decision) {
    if (!textOf(decision)) throw invalid("message");
    if (!wantsAnswer(rows)) throw invalid("do");
    // Arbeitet die Entwicklung noch daran, schliesst sich nichts von selbst. Dann verspricht die Mail es auch nicht
    const isInWork = rows.some((row) => row.github_issue !== null && row.issue_closed === 0);
    return { change: { state: "waiting" }, mail: isInWork ? "ticket_answered" : "ticket_question", reason: howMany(rows, "wartet auf die Person") };
  },
  /** Abschliessen. Wer eine Antwort wünscht, bekommt immer einen Satz mit dem Grund. */
  close(rows, decision, by) {
    const isAppeal = rows[0].kind === "appeal";
    if (!decision.result || (isAppeal && !APPEAL_RESULTS.has(decision.result))) throw invalid("result");
    if (!textOf(decision) && wantsAnswer(rows)) throw invalid("message");
    const version = decision.fixed_version?.trim() || null;
    return {
      change: { state: "closed", result: decision.result, version, by },
      mail: "ticket_answered",
      reason: howMany(rows, (isAppeal ? OF_APPEAL : RESULTS)[decision.result]),
    };
  },
  /** An die Entwicklung. Der Fall wartet, bis der Eintrag auf GitHub geschlossen ist. */
  issue(rows, decision) {
    if (!rows.every(({ kind }) => FOR_ALL_TO_READ.has(kind))) throw invalid("number"); // Personen, Daten und Sicherheit gehören nie ins öffentliche GitHub
    if (!textOf(decision) && wantsAnswer(rows) && rows.some((row) => row.github_issue === null)) throw invalid("message");
    return { change: { state: "waiting", issue: decision.number }, mail: "ticket_answered", reason: howMany(rows, `Eintrag ${decision.number}`) };
  },
};

/**
 * Endet eine Meldung über einen Inhalt oder eine Person, steht fest, ob er sichtbar bleibt. «Verborgen» gilt erst, wenn ein Mensch ihn wirklich verborgen
 * hat. Ist er endgültig gelöscht, hat niemand etwas verborgen, und sichtbar bleibt auch nichts. Bei jedem anderen Ende bleibt er sichtbar, auch wenn die
 * Seite ihn vorläufig verborgen hatte.
 */
async function settleContent(rows, { result }, by) {
  // Ein Einspruch ist erst gutgeheissen, wenn wieder zu sehen ist, was verborgen war, und wenn die Sperre weg ist
  if (rows[0].kind === "appeal" && result === "fixed" && ["hidden", "blocked"].includes((await targetOf(rows[0]))?.state)) throw invalid("result");
  const isHidden = (target) => target?.state === "hidden" && !target.paused; // von einem Menschen
  const places = new Map(rows.filter(({ kind }) => ABOUT_CONTENT.has(kind)).map((row) => [`${row.about_id} ${row.document_id} ${row.subject}`, row]));
  if (result === "hidden" && !isHidden(await targetAmong(rows))) throw invalid("result");
  for (const row of places.values()) {
    const target = await targetOf(row);
    if (result === "hidden" ? target && !isHidden(target) : result === "kept" && (target ? isHidden(target) : wasDeleted(row)))
      throw invalid("result");
    if (result !== "hidden") await release(row, by);
  }
}

/** Führt einen Entscheid ganz oder gar nicht aus. */
async function decide(row, name, decision, by) {
  if (!decision.seen) throw invalid("seen");
  const text = textOf(decision);
  if (name === "close") {
    const rows = await chosenFrom(row, decision, by);
    DECISIONS.close(rows, decision, by); // Zuerst prüfen, ob er überhaupt gilt
    await settleContent(rows, decision, by);
  }
  for (let round = 0; round < ROUNDS; round += 1) {
    const rows = await chosenFrom(row, decision, by);
    const { change, mail, reason } = DECISIONS[name](rows, decision, by);
    try {
      return await db.batch([
        unchanged(rows),
        text && messageStep(rows, text),
        ...outcomeSteps(rows, decision),
        changeStep(rows, change),
        ...(text ? await mailSteps(rows, mail) : []),
        audit(by, `ticket.${name}`, `meldung:${rows[0].code}`, reason),
      ]);
    } catch (error) {
      if (!isChanged(error)) throw error; // Sonst hat genau dazwischen jemand geschrieben. Nochmals, ohne diese Meldung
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
  const waits = target?.state === "waiting" && target.github_issue !== null && target.issue_closed === 0;
  // Arbeitet die Entwicklung schon an derselben Stelle, liegt jener Fall nicht mehr im Eingang, und dies ist eine neue Meldung dazu. Sonst sind es dieselben
  if (!target || (!waits && (target.case_key ?? target.id) === (row.case_key ?? row.id))) throw invalid("into");
  if ([target.kind, row.kind].includes("appeal")) throw invalid("into"); // sonst entschiede am Ende, wer zuerst entschied
  if (FOR_ALL_TO_READ.has(target.kind) !== FOR_ALL_TO_READ.has(row.kind)) throw invalid("into"); // Fristen und Folgen sind zu verschieden
  const text = textOf(decision);
  const rows = await chosenFrom(row, decision, by);
  try {
    await db.batch([
      unchanged(rows),
      text && messageStep(rows, text),
      changeStep(rows, waits ? { state: "waiting", issue: target.github_issue } : { state: "in_progress" }),
      [
        `UPDATE ticket SET case_key = ?, document_id = coalesce(document_id, ?), about_id = coalesce(about_id, ?), due_at = min(due_at, ?),
           person_gone = iif(? = 2, 2, person_gone) WHERE id IN (SELECT value FROM json_each(?))`,
        target.case_key ?? target.id,
        target.document_id,
        target.about_id,
        target.due_at,
        target.person_gone,
        idsOf(rows),
      ],
      ...(text ? await mailSteps(rows, "ticket_answered") : []),
      audit(by, "ticket.merge", `meldung:${rows[0].code}`, howMany(rows, `zu ${target.code}`)),
    ]);
  } catch (error) {
    throw isChanged(error) ? conflict() : error;
  }
}

/** Ändert die Zeile in «Was wurde daraus?» oder nimmt sie weg. Das geht auch, wenn der Fall längst zu ist. Vielleicht steht ein Name darin. */
async function changeOutcome(row, decision, by) {
  if (isOwn(row, by)) throw new ApiError("not_allowed");
  if (decision.outcome === undefined && decision.outcome_public === undefined) throw invalid("outcome");
  await db.batch([
    ...outcomeSteps([row], decision),
    audit(by, "ticket.outcome", `meldung:${row.code}`, decision.outcome_public === false ? "nicht mehr öffentlich" : "neuer Satz"),
  ]);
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
  else if (decision.do === "outcome") await changeOutcome(row, decision, by);
  else await decide(row, decision.do, decision, by);
  return teamView(code);
}

/** Vermerkt den Eintrag, den ein Mensch auf GitHub angelegt hat, und schreibt im selben Schritt der Person. */
export const linkIssue = async (code, body, by) => decide(await rowOf(code), "issue", body, by);

const PURPOSES = { question: "Rückfrage", identity: "Identität klären", law: "Rechtsfall", data: "Auskunft oder Löschen" };

/**
 * Name, Adresse und Konto zu einer Meldung. Zuerst steht es mit Person, Zeit und Grund im Protokoll, dann erst kommt es heraus. Wer gemeldet ist, erfährt
 * hier nie, von wem.
 * @returns {Promise<{ name: string | null, email: string | null, account: { id: string, name: string } | null }>}
 */
export async function showContact(code, purpose, by) {
  const row = await rowOf(code);
  if (isAbout(row, by)) throw new ApiError("not_allowed");
  await db.batch([audit(by, "ticket.show_contact", `meldung:${code}`, PURPOSES[purpose])]);
  const account = row.member_id && { id: row.member_id, name: (await displayNames([row.member_id])).get(row.member_id) ?? "" };
  return { name: row.reporter_name, email: row.reply_email, account: account || null };
}
