// Wann die Kopie entsteht und was geschieht, wenn sie ausbleibt. Wie sie entsteht, steht in ../kern/sicherung.js.
//
// Einmal am Tag. Scheitert ein Lauf, versucht es der Server jede Stunde wieder. Fehlt die Kopie 36 Stunden, bekommt das ganze Team jeden Tag eine Mail.
// Die Löschliste ist klein und geht nach jeder Änderung hinaus, spätestens fünf Minuten später.

import { audit } from "../kern/index.js";
import { changedSince } from "../kern/loeschliste.js";
import { writeCopy } from "../kern/sicherung.js";
import { clock, db, queueMail, secret, task } from "../plattform/index.js";

const EVERY = { minutes: -(23 * 60 + 30) }; // der stündliche Lauf trifft so jeden Tag dieselbe Stunde
const ALARM = { hours: -36 };

/** Ohne Speicher gibt es keine Kopie, zum Beispiel in der Vorschau. Die echte Seite lässt sich ohne ihn gar nicht ausliefern. */
function hasStorage() {
  try {
    return Boolean(secret("OPENAHV_ABLAGE"));
  } catch {
    return false;
  }
}

/** Wann die letzte vollständige Kopie fertig war, oder null. */
export const lastCopy = () => db.value("SELECT last_ok_at FROM job_run WHERE name = 'sicherung'");

export const noteCopy = (at) =>
  db.run("INSERT INTO job_run (name, last_ok_at) VALUES ('sicherung', ?) ON CONFLICT (name) DO UPDATE SET last_ok_at = excluded.last_ok_at", at);

/** Macht jetzt eine Kopie und merkt sich, wann. */
export async function copyNow() {
  const copy = await writeCopy();
  await noteCopy(clock.now());
  return copy;
}

export async function copyIfDue() {
  if (hasStorage() && !((await lastCopy()) > clock.plus(EVERY))) await copyNow();
}

export async function warnIfMissing() {
  if (!hasStorage()) return;
  // Gab es noch nie eine, zählt der Tag, an dem das erste Konto entstand
  const last = (await lastCopy()) ?? (await db.value("SELECT min(created_at) FROM member"));
  if (!last || last > clock.plus(ALARM)) return;
  if (await db.value("SELECT 1 FROM audit_log WHERE action = 'backup.missing' AND at > ? LIMIT 1", clock.plus({ minutes: -(23 * 60 + 30) }))) return;
  const team = await db.all("SELECT id FROM member WHERE role = 'team' AND status = 'active'");
  await db.batch([audit("system", "backup.missing", "sicherung"), ...team.map(({ id }) => queueMail("backup_missing", { member: id }, { last }))]);
}

const LIST_TASK = "loeschliste-kopie";
export async function copyListIfChanged() {
  if (!hasStorage()) return;
  const last = await db.value("SELECT last_ok_at FROM job_run WHERE name = ?", LIST_TASK);
  // Ein Eintrag kann entstanden sein, während der letzte Lauf schon las. Darum zählen fünf Minuten davor mit, lieber eine Kopie zu viel
  if (last && !(await changedSince(clock.plus({ minutes: -5 }, last)))) return;
  await writeCopy({ listOnly: true });
}

task(LIST_TASK, "5min", copyListIfChanged);
task("sicherung-lauf", "hour", copyIfDue);
task("sicherung-wache", "hour", warnIfMissing);
