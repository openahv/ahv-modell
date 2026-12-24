// Was die Verwaltung von selbst tut: Sie erinnert das Team, wenn eine Frist abläuft.

import { audit } from "../kern/index.js";
import { clock, db, queueMail, task } from "../plattform/index.js";
import { allCases } from "../rahmen/bausteine.js";
import { onDuty } from "./dienst.js";

const lately = (action, object, span) =>
  db.value("SELECT 1 FROM audit_log WHERE action = ? AND object = ? AND at > ? LIMIT 1", action, object, clock.plus(span));

/** Höchstens einmal am Tag: Läuft eine Frist heute ab oder ist sie vorbei, bekommt der Dienst eine Mail mit der Zahl. Dringendes meldet sich schon selbst. */
export async function remindOfDue() {
  const due = (await allCases()).filter((one) => one.urgency !== "now" && one.due_at.slice(0, 10) <= clock.day()).length;
  if (!due || (await lately("inbox.due", "eingang", { hours: -20 }))) return;
  const ids = await onDuty();
  await db.batch([audit("system", "inbox.due", "eingang", String(due)), ...ids.map((id) => queueMail("team_due", { member: id }, { count: due }))]);
}

task("erinnern", "night", remindOfDue);
