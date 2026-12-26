// Grenzen je Konto, Anschluss und Adresse. Die Werte stehen in schnittstelle.yaml unter x-limits.
//
// Gezählt wird genau: In keiner Spanne von zum Beispiel zehn Minuten geht mehr durch als erlaubt, auch nicht über eine volle Zehnminute oder über
// Mitternacht hinweg. Was schon abgelehnt ist, zählt nicht mit. Sonst hielte jemand, der weiter probiert, die echte Person ewig draussen.

import { clock, db, keyedHash } from "../plattform/index.js";
import { LIMITS } from "../rahmen/aufrufe.js";
import { ApiError } from "../rahmen/fehler.js";
import { checkPuzzle, newPuzzle } from "./raetsel.js";

const nameOf = (limit, index, subject) => `${limit}:${index}:${subject}`;

// Nie steht hier eine Adresse oder ein Anschluss, nur ein Prüfwert, der jeden Tag anders entsteht. Reicht die Spanne in den Vortag, gelten beide.
async function namesOf(limit, index, rule, value) {
  const days = new Set([clock.day(), clock.plus({ seconds: -rule.seconds }).slice(0, 10)]);
  return Promise.all(
    [...days].map(async (day) => {
      const subject = rule.per === "all" ? "all" : (await keyedHash(`limit ${rule.per} ${day}`, String(value).toLowerCase())).slice(0, 32);
      return nameOf(limit, index, subject);
    }),
  );
}

/**
 * Zählt einmal gegen eine Grenze und wirft «too_many» oder «task_needed», wenn sie erreicht ist.
 * @param {string} limit Name aus x-limits
 * @param {{ connection?: string, member?: string | null, address?: string, code?: string, all?: boolean }} subject was gezählt wird.
 *   Regeln, zu denen nichts dasteht, gelten nicht. Eine Mail-Adresse wird nie so gespeichert, wie sie ist
 * @param {{ puzzle?: string | null }} [more] Lösung einer Rechenaufgabe, falls die Anfrage eine mitbringt
 * @returns {Promise<() => Promise<void>>} macht die Zählung rückgängig, zum Beispiel weil das Passwort stimmte und nur falsche zählen sollen
 */
export async function count(limit, subject, { puzzle = null } = {}) {
  if (!LIMITS[limit]) throw new TypeError(`Die Grenze ${limit} steht nicht in der Schnittstelle`);
  const counted = [];
  const giveBack = async () => {
    await db.batch(counted.splice(0).map((entry) => ["UPDATE counter SET value = value - 1 WHERE name = ? AND period = ? AND value > 0", ...entry]));
  };
  for (const [index, rule] of LIMITS[limit].rules.entries()) {
    const value = subject[rule.per];
    if (!value) continue;
    const [now, since] = [clock.now(), clock.plus({ seconds: -rule.seconds })];
    const [today, before = today] = await namesOf(limit, index, rule, value);
    const free = await db.value(
      `INSERT INTO counter (name, period, value)
       SELECT ?, ?, 1 WHERE (SELECT coalesce(sum(value), 0) FROM counter WHERE name IN (?, ?) AND period > ?) < ?
       ON CONFLICT (name, period) DO UPDATE SET value = value + 1 RETURNING value`,
      today,
      now,
      today,
      before,
      since,
      rule.max,
    );
    if (free !== null) {
      counted.push([today, now]);
      continue;
    }
    if (rule.then === "puzzle" && (await checkPuzzle(puzzle))) continue;
    await giveBack();
    if (rule.then === "puzzle") throw new ApiError("task_needed", { task: await newPuzzle() });
    const oldest = await db.value("SELECT min(period) FROM counter WHERE name IN (?, ?) AND period > ? AND value > 0", today, before, since);
    throw new ApiError("too_many", { retryAfter: Math.max(1, clock.secondsUntil(clock.plus({ seconds: rule.seconds }, oldest ?? now))) });
  }
  return giveBack;
}

/**
 * Der Schritt fürs Bündel, der eine Grenze für jemanden wieder ganz öffnet, zum Beispiel weil der Code aus der Mail benutzt ist.
 * @param {string} limit Name aus x-limits
 * @param {{ connection?: string, member?: string | null, address?: string, code?: string }} subject wie bei count()
 */
export async function reopen(limit, subject) {
  const names = [];
  for (const [index, rule] of LIMITS[limit].rules.entries())
    if (subject[rule.per]) names.push(...(await namesOf(limit, index, rule, subject[rule.per])));
  return ["UPDATE counter SET value = 0 WHERE name IN (SELECT value FROM json_each(?))", JSON.stringify(names)];
}

/**
 * Wie viel von den Mengen verbraucht ist, die für alle zusammen gelten, zum Beispiel die Mails eines Tages.
 * @param {string[]} limits Namen aus x-limits
 * @returns {Promise<{ name: string, used: number, of: number }[]>}
 */
export async function usage(limits) {
  const rules = limits.flatMap((limit) => LIMITS[limit].rules.map((rule, index) => ({ limit, index, ...rule }))).filter(({ per }) => per === "all");
  return Promise.all(
    rules.map(async ({ limit, index, max, seconds }) => ({
      name: limit,
      used: await db.value(
        "SELECT coalesce(sum(value), 0) FROM counter WHERE name = ? AND period > ?",
        nameOf(limit, index, "all"),
        clock.plus({ seconds: -seconds }),
      ),
      of: max,
    })),
  );
}
