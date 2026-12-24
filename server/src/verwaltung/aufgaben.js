// Was die Verwaltung von selbst tut: Sie erinnert das Team, wenn eine Frist abläuft, und warnt, bevor eine Menge aufgebraucht ist.

import { audit } from "../kern/index.js";
import { clock, db, queueMail, task } from "../plattform/index.js";
import { allAmounts, allCases } from "../rahmen/bausteine.js";
import { onDuty } from "./dienst.js";

const NEARLY = 0.8;
// Bei der KI ist eine volle Tagesmenge kein Unfall: Danach antwortet die Suche. Eine Mail in der Woche genügt.
const ONCE_A_WEEK = /^(?:chat|question)/;

const lately = (action, object, span) =>
  db.value("SELECT 1 FROM audit_log WHERE action = ? AND object = ? AND at > ? LIMIT 1", action, object, clock.plus(span));

/** Höchstens einmal am Tag: Läuft eine Frist heute ab oder ist sie vorbei, bekommt der Dienst eine Mail mit der Zahl. Dringendes meldet sich schon selbst. */
export async function remindOfDue() {
  const due = (await allCases()).filter((one) => one.urgency !== "now" && one.due_at.slice(0, 10) <= clock.day()).length;
  if (!due || (await lately("inbox.due", "eingang", { hours: -20 }))) return;
  const ids = await onDuty();
  await db.batch([audit("system", "inbox.due", "eingang", String(due)), ...ids.map((id) => queueMail("team_due", { member: id }, { count: due }))]);
}

/** Ab 80 Prozent geht eine Mail an den Dienst, zu jeder Menge höchstens eine am Tag. Kommen mehrere zusammen, stehen sie in derselben Mail. */
export async function warnOfAmounts() {
  const near = [];
  for (const { name, used, of } of await allAmounts()) {
    if (used < of * NEARLY) continue;
    const span = ONCE_A_WEEK.test(name) ? { days: -7 } : { hours: -23 };
    if (!(await lately("limit.warn", `menge:${name}`, span))) near.push({ name, used: Math.round(used), of });
  }
  if (!near.length) return;
  const ids = await onDuty();
  await db.batch([
    ...near.map(({ name, used, of }) => audit("system", "limit.warn", `menge:${name}`, `${used} von ${of}`)),
    ...ids.map((id) => queueMail("team_amounts", { member: id }, { amounts: near.map(({ name, used, of }) => `${name}:${used}:${of}`).join(",") })),
  ]);
}

task("erinnern", "night", remindOfDue);
task("mengen", "hour", warnOfAmounts);
