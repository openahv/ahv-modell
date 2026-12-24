// Wann die Kopie entsteht und was geschieht, wenn sie ausbleibt. Wie sie entsteht, steht in ../kern/sicherung.js.
//
// Einmal am Tag. Scheitert ein Lauf, versucht es der Server jede Stunde wieder. Fehlt die Kopie 36 Stunden, bekommt das ganze Team jeden Tag eine Mail.

import { audit } from "../kern/index.js";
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

export async function copyIfDue() {
  if (!hasStorage() || (await lastCopy()) > clock.plus(EVERY)) return;
  await writeCopy();
  await db.run(
    "INSERT INTO job_run (name, last_ok_at) VALUES ('sicherung', ?) ON CONFLICT (name) DO UPDATE SET last_ok_at = excluded.last_ok_at",
    clock.now(),
  );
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

task("sicherung-lauf", "hour", copyIfDue);
task("sicherung-wache", "hour", warnIfMissing);
