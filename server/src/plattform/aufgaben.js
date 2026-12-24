// Was von selbst läuft. Ein Baustein meldet seine Aufgabe einmal an, am Ende seiner index.js:
//
//   task("papierkorb", "night", async () => { … });
//
// Jede Aufgabe läuft für sich. Scheitert eine, laufen die anderen trotzdem, und die Verwaltung zeigt, welche es war (Tabelle job_run).
// Eine Aufgabe muss man zweimal ausführen können, ohne dass etwas doppelt geschieht. Cloudflare verspricht nur «mindestens einmal».

import { clock, db } from "./index.js";

/** Takt und Zeitplan bei Cloudflare, in UTC. Dieselben Zeilen stehen in wrangler.jsonc, ein Test vergleicht sie. */
export const SCHEDULE = { "5min": "*/5 * * * *", hour: "7 * * * *", copy: "37 * * * *", night: "13 2 * * *", evening: "40 23 * * *" };

const tasks = new Map();

/**
 * @param {string} name steht so in der Verwaltung, höchstens 40 Zeichen
 * @param {"5min" | "hour" | "copy" | "night" | "evening"} every «evening» ist kurz vor Mitternacht UTC, bevor neue Tagesmengen beginnen. «copy» ist
 *   stündlich und gehört allein der Sicherung
 * @param {() => Promise<void>} run
 */
export function task(name, every, run) {
  if (!(every in SCHEDULE)) throw new TypeError(`Unbekannter Takt ${every}`);
  if (tasks.has(name)) throw new TypeError(`Die Aufgabe ${name} gibt es schon`);
  tasks.set(name, { every, run });
}

export const taskNames = () => [...tasks.keys()];

// In einer Fehlermeldung kann eine Mail-Adresse, ein Anschluss oder ein Schlüssel stehen. In die Datenbank und ins Protokoll kommt nichts davon.
export function withoutPersons(text) {
  return String(text)
    .replace(/\S+@\S+/g, "<Adresse>")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b|\b[0-9a-f]{0,4}(?::[0-9a-f]{0,4}){3,7}\b/gi, "<Anschluss>")
    .replace(/[A-Za-z0-9_-]{24,}/g, "<Kennung>")
    .slice(0, 200);
}

/** Was von einem Fehler ins Protokoll darf. Ein SyntaxError zitiert den Text, den er nicht lesen konnte, darum bleibt davon nur die Art. */
export const reasonOf = (error) => (error instanceof SyntaxError ? "SyntaxError" : withoutPersons(`${error?.name}: ${error?.message}`));

/** Führt alle Aufgaben eines Takts aus. Gibt die Namen derer zurück, die scheiterten. */
export async function runTasks(every) {
  const failed = [];
  for (const [name, entry] of tasks) {
    if (entry.every !== every) continue;
    try {
      await entry.run();
      await db.run(
        "INSERT INTO job_run (name, last_ok_at) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET last_ok_at = excluded.last_ok_at",
        name,
        clock.now(),
      );
    } catch (error) {
      failed.push(name);
      const reason = reasonOf(error);
      console.error(JSON.stringify({ what: "task_failed", task: name, reason }));
      await db
        .run(
          "INSERT INTO job_run (name, last_error_at, last_error) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET last_error_at = excluded.last_error_at, last_error = excluded.last_error",
          name,
          clock.now(),
          reason,
        )
        .catch(() => {});
    }
  }
  return failed;
}

/**
 * Wann jede Aufgabe zuletzt gut ging und wann und woran sie zuletzt scheiterte, auch wenn sie noch nie lief. Dazu «sicherung», die letzte fertige Kopie.
 * Was ein Bau früher anmeldete und heute nicht mehr, fehlt. Sonst stünde es für immer als überfällig da.
 * @returns {Promise<{ name: string, every: string | null, last_ok_at: string | null, last_error_at: string | null, last_error: string }[]>}
 */
export async function lastRuns() {
  const rows = new Map((await db.all("SELECT name, last_ok_at, last_error_at, last_error FROM job_run")).map((row) => [row.name, row]));
  return [["sicherung", { every: null }], ...tasks].map(([name, { every }]) => ({
    name,
    every,
    ...(rows.get(name) ?? { last_ok_at: null, last_error_at: null, last_error: "" }),
  }));
}

/** Nur für Tests. */
export const clearTasks = () => tasks.clear();
