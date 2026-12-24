// Riegel und Notbremsen. Beides fragt der Server bei jeder Anfrage, bevor er etwas liest oder schreibt.
//
// Der Riegel liegt in der zweiten Datenbank. Ist er zu, nimmt der Server gar nichts an, denn dann spielt gerade jemand eine Sicherung zurück.
// Die Notbremsen legt das Team in der Verwaltung um. Fehlt eine Zeile oder antwortet eine Datenbank nicht, gilt: zu.

import { reasonOf } from "../plattform/aufgaben.js";
import { clock, db, secondDb } from "../plattform/index.js";
import { ApiError } from "./fehler.js";

const RETRY = 300; // Sekunden, bis die Seite es wieder versuchen soll

/** Ist der Riegel offen? Antwortet die zweite Datenbank nicht, gilt er als zu. Das steht im Protokoll, sonst ruhte alles, und niemand wüsste warum. */
export async function isGateOpen() {
  const found = await secondDb.value("SELECT is_open FROM gate WHERE id = 1").catch((error) => error ?? new Error("unbekannt"));
  if (found !== 0 && found !== 1)
    console.error(JSON.stringify({ what: "gate_unreadable", reason: found === null ? "Die Zeile fehlt" : reasonOf(found) }));
  return found === 1;
}

/** Alle Notbremsen als `{ platform: true, sign_in: true, … }`. Was fehlt, ist aus. */
export async function readSwitches() {
  const rows = await db.all("SELECT name, is_on FROM switch");
  const state = { platform: false, sign_in: false, registration: false, publishing: false, chat: false, tickets: false };
  for (const { name, is_on } of rows) state[name] = is_on === 1;
  return state;
}

/**
 * Der Schritt, der eine Notbremse umlegt. Er gehört in dasselbe Bündel wie der Eintrag ins Protokoll.
 * @param {string} name @param {boolean} isOn
 * @param {string | null} by Kennung der Person im Team. null heisst, es geschah von selbst
 */
export const switchStep = (name, isOn, by = null) => [
  `INSERT INTO switch (name, is_on, changed_at, changed_by) VALUES (?, ?, ?, ?)
   ON CONFLICT (name) DO UPDATE SET is_on = excluded.is_on, changed_at = excluded.changed_at, changed_by = excluded.changed_by`,
  name,
  isOn,
  clock.now(),
  by,
];

/**
 * Prüft Riegel und Notbremsen für einen Aufruf.
 * @returns {Promise<{ signIn: boolean }>} `signIn: false` heisst, dass gerade alle Sitzungen ruhen
 */
export async function checkSwitches(call) {
  const [switches, open] = await Promise.all([readSwitches(), isGateOpen()]);
  const paused = !open || (!switches.platform && !call.whenPaused) || (call.switch !== null && !switches[call.switch]);
  if (paused) throw new ApiError("paused", { retryAfter: RETRY });
  return { signIn: switches.sign_in };
}
