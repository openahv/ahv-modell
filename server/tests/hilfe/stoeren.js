// Etwas geschieht genau dann, wenn es stört. Zwischen zwei Fragen an die Datenbank kann alles geschehen, denn jede geht über das Netz.
//
//   await everywhere(async (k) => {
//     const server = await newServer();
//     const { answer, hit } = await interrupted(server, k, () => arbeit(), () => stoerung());
//     …prüfen…
//     return hit;                      // so geht es Frage für Frage weiter, bis es keine mehr gibt
//   });

import assert from "node:assert/strict";

/**
 * Führt `work` aus, und genau vor der k-ten Frage an die Hauptdatenbank geschieht `intrude`.
 * @param {(sql: string) => boolean} [counts] welche Fragen zählen. Ohne Angabe alle
 * @returns {Promise<{ answer: unknown, hit: boolean }>} hit: false, wenn es so viele Fragen gar nicht gab
 */
export async function interrupted(server, k, work, intrude, counts = () => true) {
  const { driver } = server.environment;
  const { query, batch } = driver;
  let [left, hit] = [k, false];
  const before = async (steps) => {
    if (!steps.some(({ sql }) => counts(sql))) return;
    left -= 1;
    if (left !== 0) return;
    hit = true;
    Object.assign(driver, { query, batch }); // Was stört, stellt selbst Fragen
    await intrude();
  };
  driver.query = (step) => before([step]).then(() => query(step));
  driver.batch = (steps) => before(steps).then(() => batch(steps));
  try {
    return { answer: await work(), hit };
  } finally {
    Object.assign(driver, { query, batch });
  }
}

/** Ruft `round(k)` auf, bis es keine k-te Frage mehr gibt. */
export async function everywhere(round) {
  for (let k = 1; k < 200; k += 1) if (!(await round(k))) return assert.ok(k > 3, `nur ${k - 1} Stellen`);
  assert.fail("kein Ende");
}
