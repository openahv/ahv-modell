// Was mit Meldungen von selbst geschieht: Dringendes meldet sich beim Team, eine Frage ohne Antwort schliesst sich, Texte verschwinden nach ihrer Frist,
// und einmal am Tag schaut der Server nach, was die Entwicklung erledigt hat. Dieselben Fristen stehen in /datenschutz, ein Test vergleicht sie.

import { ALARMING, dueAt, KEEP, KEPT_LONGER, UNANSWERED, URGENT } from "../../../web/static/js/plattform/hilfe/arten.js";
import { count } from "../kern/index.js";
import { outside } from "../plattform/abruf.js";
import { clock, db, files, queueMail, task } from "../plattform/index.js";
import { dutyAndDeputy, onDuty } from "../verwaltung/dienst.js";
import { namesLeave } from "./offen.js";

const ESCALATE = { hours: -6 };
const ago = (days) => clock.plus({ days: -days });

// ---- Dringendes -----------------------------------------------------------------------------------------------------------------------------

/**
 * Offene dringende Fälle. level: wer schon eine Mail dazu hat, siehe ticket.alarms. Kommt eine neue Drohung in einen Fall, der schon offen ist, zählt sie wie
 * ein neuer. Weitere Meldungen zur selben Störung wecken dagegen niemanden nochmals. since: seit wann niemand hineingeschaut hat, sonst null
 */
const urgentCases = () =>
  db.all(
    `SELECT id, iif(max(urgent) = 1, min(iif(urgent = 1, alarms, NULL)), max(alarms)) AS level,
       min(iif(handled_at IS NULL OR handled_at < updated_at, updated_at, NULL)) AS since
     FROM (SELECT coalesce(case_key, id) AS id, kind, kind IN (SELECT value FROM json_each(?)) AS urgent, alarms, handled_at, updated_at, created_at
           FROM ticket WHERE state IN ('new', 'in_progress'))
     GROUP BY id HAVING max(urgent) = 1 OR (max(kind = 'broken') = 1 AND sum(created_at > ?) >= ?)`,
    JSON.stringify([...URGENT]),
    ago(1),
    ALARMING,
  );

/** Eine Mail an alle, bei denen es die Grenze noch zulässt. Leer heisst: im Moment bei niemandem. */
async function alarmsFor(ids, data) {
  const steps = [];
  for (const member of ids)
    try {
      await count("alarm", { member });
      steps.push(queueMail("team_alarm", { member }, data));
    } catch (error) {
      if (error.code !== "too_many") throw error;
    }
  return steps;
}

/**
 * Meldet Dringendes per Mail: zuerst dem Dienst und nach sechs Stunden, in denen niemand hineingeschaut hat, auch der Vertretung. Die Mail nennt nur, wie
 * viele dringende Fälle offen sind. Lässt die Grenze gerade keine zu, gilt der Fall als noch nicht gemeldet, und ein späterer Lauf holt es nach.
 */
export async function wakeTeam() {
  const open = await urgentCases();
  const late = open.filter(({ level, since }) => level === 1 && since !== null && since < clock.plus(ESCALATE));
  const fresh = open.filter(({ level }) => level === 0);
  const tell = async (cases, level, ids) => {
    if (!cases.length) return;
    const mails = await alarmsFor(ids, { count: open.length });
    if (!mails.length) return;
    await db.batch([
      ...mails,
      [
        "UPDATE ticket SET alarms = ? WHERE state IN ('new', 'in_progress') AND coalesce(case_key, id) IN (SELECT value FROM json_each(?))",
        level,
        JSON.stringify(cases.map(({ id }) => id)),
      ],
    ]);
  };
  await tell(late, 2, await dutyAndDeputy());
  await tell(fresh, 1, await onDuty());
}

// ---- Fristen --------------------------------------------------------------------------------------------------------------------------------

/**
 * Schliesst, was auf eine Antwort der Person wartet und seit vierzehn Tagen keine bekam. Schreibt sie später doch, ist die Meldung wieder offen. Was noch bei
 * der Entwicklung liegt, bleibt, und über einen Einspruch entscheidet immer ein Mensch.
 */
export const closeUnanswered = () =>
  db.batch([
    [
      `INSERT INTO audit_log (at, actor_id, action, object, reason) SELECT ?, 'system', 'ticket.close', 'meldung:' || code, 'keine Antwort auf unsere Frage'
       FROM ticket WHERE state = 'waiting' AND (github_issue IS NULL OR issue_closed = 1) AND kind <> 'appeal' AND updated_at < ?`,
      clock.now(),
      ago(UNANSWERED),
    ],
    [
      `UPDATE ticket SET state = 'closed', result = iif(result = 'hidden', result, 'no_action'), decided_by = 'system', closed_at = ?, updated_at = ?,
         delete_on = iif(kind IN (SELECT value FROM json_each(?)), ?, ?) WHERE state = 'waiting' AND (github_issue IS NULL OR issue_closed = 1) AND kind <> 'appeal' AND updated_at < ?`,
      clock.now(),
      clock.now(),
      JSON.stringify([...KEPT_LONGER]),
      clock.plus({ days: KEEP.legal }).slice(0, 10),
      clock.plus({ days: KEEP.other }).slice(0, 10),
      ago(UNANSWERED),
    ],
  ]);

/**
 * Ein Einspruch, zu dem die Person nichts mehr sagt, kommt zurück in den Eingang. Ebenso eine Meldung zu etwas, das die Seite vorläufig verborgen hat: Schlösse
 * sie sich von selbst, bliebe es zu, und kein Mensch hätte je entschieden.
 */
export const bringBackUndecided = () =>
  db.run(
    `UPDATE ticket SET state = 'in_progress', due_at = iif(kind = 'appeal', ?, ?), updated_at = ? WHERE state = 'waiting' AND updated_at < ? AND (kind = 'appeal'
       OR EXISTS (SELECT 1 FROM edition e WHERE e.document_id = ticket.document_id AND e.state = 'hidden' AND e.decided_by = 'system')
       OR EXISTS (SELECT 1 FROM precaution p WHERE p.ticket_id = ticket.id AND p.number = 0 AND p.released_at IS NULL)
       OR EXISTS (SELECT 1 FROM profile p WHERE p.member_id = ticket.about_id AND p.hidden_by = 'system'))`,
    dueAt("appeal", clock.now()),
    dueAt("threat", clock.now()),
    clock.now(),
    ago(UNANSWERED),
  );

/** Die Adresse geht dreissig Tage nach dem Abschluss, Text und Verlauf am Löschtag. Eine Zeile in «Was wurde daraus?» stammt vom Team und bleibt, ohne Namen. */
export async function forgetOld() {
  const last = await db.all(
    `SELECT id FROM ticket WHERE (delete_on <= ? AND coalesce(member_id, reply_email, reporter_name) IS NOT NULL)
       OR (member_id IS NULL AND reply_email IS NOT NULL AND closed_at < ?)`,
    clock.day(),
    ago(KEEP.email),
  );
  await db.batch([
    ...(await namesLeave(last.map((row) => row.id))), // Danach weiss niemand mehr, von wem die Meldung kam
    ["UPDATE ticket SET reply_email = NULL, email_confirmed_at = NULL WHERE reply_email IS NOT NULL AND closed_at < ?", ago(KEEP.email)],
    ["DELETE FROM ticket WHERE delete_on <= ? AND outcome_public = 0", clock.day()],
    ["DELETE FROM ticket_message WHERE ticket_id IN (SELECT id FROM ticket WHERE delete_on <= ?)", clock.day()],
    [
      `UPDATE ticket SET body = NULL, context = '{}', evidence = NULL, case_key = NULL, reporter_name = NULL, reply_email = NULL, email_confirmed_at = NULL, wants_reply = 0,
         member_id = NULL, secret_hash = 'gelöscht' WHERE delete_on <= ?`,
      clock.day(),
    ],
  ]);
}

// ---- GitHub ---------------------------------------------------------------------------------------------------------------------------------

const PER_PAGE = 100;
const PAGES = 5;

/** Die Nummern aller offenen Einträge. Der Server fragt ohne Schlüssel, und in der Anfrage steht nichts aus einer Meldung. */
async function openIssues(repo) {
  const open = new Set();
  for (let page = 1; page <= PAGES; page += 1) {
    const answer = await outside(`https://api.github.com/repos${new URL(repo).pathname}/issues?state=open&per_page=${PER_PAGE}&page=${page}`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "server" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!answer.ok) throw new Error(`GitHub antwortet mit ${answer.status}`);
    const found = await answer.json();
    for (const { number } of found) open.add(number);
    if (found.length < PER_PAGE) return open;
  }
  throw new Error("Auf GitHub sind mehr Einträge offen, als der Server liest");
}

/** Was bei der Entwicklung lag und dort nicht mehr offen ist, kommt zurück in den Eingang. Dann schreibt das Team der Person, was daraus wurde. */
export async function lookAtIssues() {
  const waiting = await db.all(
    "SELECT DISTINCT github_issue AS number FROM ticket WHERE state = 'waiting' AND github_issue IS NOT NULL AND issue_closed = 0",
  );
  const site = await files.json("daten/seite.json");
  if (!waiting.length || !site?.quellcode_oeffentlich) return;
  let giveBack;
  try {
    giveBack = await count("issues", { all: true });
  } catch (error) {
    if (error.code === "too_many") return; // heute schon nachgeschaut
    throw error;
  }
  try {
    const open = await openIssues(site.repo_url);
    const done = JSON.stringify(waiting.map(({ number }) => number).filter((number) => !open.has(number)));
    await db.batch([
      [
        `INSERT INTO audit_log (at, actor_id, action, object, reason) SELECT ?, 'system', 'ticket.issue_closed', 'meldung:' || code, 'Eintrag ' || github_issue
         FROM ticket WHERE state = 'waiting' AND issue_closed = 0 AND github_issue IN (SELECT value FROM json_each(?))`,
        clock.now(),
        done,
      ],
      [
        `UPDATE ticket SET state = 'in_progress', issue_closed = 1, due_at = iif(kind = 'feedback', ?, ?), updated_at = ?
         WHERE state = 'waiting' AND issue_closed = 0 AND github_issue IN (SELECT value FROM json_each(?))`,
        dueAt("feedback", clock.now()),
        dueAt("wrong_number", clock.now()),
        clock.now(),
        done,
      ],
    ]);
  } catch (error) {
    await giveBack(); // in der nächsten Stunde nochmals
    throw error;
  }
}

task("dringendes", "5min", wakeTeam);
task("eintraege", "hour", lookAtIssues);
task("meldungen", "night", async () => {
  // Scheitert das eine, geschieht das andere trotzdem. Eine Löschfrist hängt nie an etwas anderem
  const failed = (await Promise.allSettled([forgetOld(), bringBackUndecided().then(closeUnanswered)])).find(({ status }) => status === "rejected");
  if (failed) throw failed.reason;
});
