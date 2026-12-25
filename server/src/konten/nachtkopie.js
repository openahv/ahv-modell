// Wann die Kopie entsteht und was geschieht, wenn sie ausbleibt. Wie sie entsteht, steht in ../kern/sicherung.js.
//
// Einmal am Tag. Scheitert ein Lauf, versucht es der Server jede Stunde wieder. Fehlt die Kopie 36 Stunden, bekommt das ganze Team jeden Tag eine Mail.
// Die Löschliste ist klein und geht nach jeder Änderung hinaus, spätestens fünf Minuten später.
//
// Die Kopie hat ihren eigenen Takt. Reicht die Rechenzeit einmal nicht, bricht Cloudflare den ganzen Lauf ab, und dann soll weder der Alarm noch sonst
// eine Aufgabe mit untergehen.

import { audit } from "../kern/index.js";
import { changeToCopy, noteCopied } from "../kern/loeschliste.js";
import { writeCopy } from "../kern/sicherung.js";
import { clock, db, queueMail, secret, task } from "../plattform/index.js";
import { teamIds } from "./personen.js";

const EVERY = { minutes: -(23 * 60 + 30) }; // der stündliche Lauf trifft so jeden Tag dieselbe Stunde
const ALARM = { hours: -36 };

/** Steht dort «keine», gibt es absichtlich keine Kopie, zum Beispiel in der Testumgebung. Fehlt die Angabe, hat sie jemand vergessen, und dann kommt der Alarm. */
function storageSetting() {
  try {
    return secret("OPENAHV_ABLAGE");
  } catch {
    return null;
  }
}
const hasStorage = () => ![null, "keine"].includes(storageSetting());
/** Hier gibt es absichtlich keine Kopie. Dann ist auch keine überfällig. */
export const isWithoutCopies = () => storageSetting() === "keine";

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
  if (storageSetting() === "keine") return;
  // Gab es noch nie eine, zählt der Tag, an dem das erste Konto entstand
  const last = (await lastCopy()) ?? (await db.value("SELECT min(created_at) FROM member"));
  if (!last || last > clock.plus(ALARM)) return;
  if (await db.value("SELECT 1 FROM audit_log WHERE action = 'backup.missing' AND at > ? LIMIT 1", clock.plus({ minutes: -(23 * 60 + 30) }))) return;
  const team = await teamIds();
  await db.batch([
    audit("system", "backup.missing", "sicherung", "die letzte ist zu alt"),
    ...team.map((id) => queueMail("backup_missing", { member: id }, { last })),
  ]);
}

export async function copyListIfChanged() {
  const change = hasStorage() ? await changeToCopy() : null;
  if (change === null) return;
  await writeCopy({ listOnly: true });
  await noteCopied(change);
}

task("loeschliste-kopie", "5min", copyListIfChanged);
task("sicherung-wache", "hour", warnIfMissing);
task("sicherung-lauf", "copy", copyIfDue);
