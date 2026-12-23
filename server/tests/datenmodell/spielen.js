// Spielt die Fälle aus faelle.js in irgendeinem Motor. Der Motor gibt eine frische Datenbank ab: { run(sql, ...values), value(sql) }.

import { CASES, START } from "./faelle.js";

/**
 * @param {() => Promise<{ run: (...step) => Promise<void>, value: (sql) => Promise<unknown> }>} fresh
 * @returns {Promise<string>} leer, wenn der Fall verläuft wie verlangt, sonst was nicht stimmt
 */
export async function play(entry, fresh) {
  const db = await fresh();
  for (const step of START) await db.run(...step);
  let done = 0;
  let reason = "";
  for (const step of entry.steps) {
    try {
      await db.run(...step);
      done += 1;
    } catch (error) {
      reason = error.message;
      break;
    }
  }
  const wanted = entry.steps.length - (entry.allowed ? 0 : 1);
  if (done !== wanted)
    return `Schritt ${Math.min(done + 1, entry.steps.length)} von ${entry.steps.length} ${reason ? `scheitert: ${reason}` : "geht, obwohl er scheitern muss"}`;
  const wrong = [];
  for (const [sql, expected] of entry.after) {
    const actual = await db.value(sql);
    if (actual !== expected) wrong.push(`${sql.slice(0, 90)} ergibt ${JSON.stringify(actual)}, erwartet ${JSON.stringify(expected)}`);
  }
  return wrong.join("; ");
}

export { CASES };
