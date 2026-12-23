// Riegel und Notbremsen. Beides fragt der Server bei jeder Anfrage, bevor er etwas liest oder schreibt.
//
// Der Riegel liegt in der zweiten Datenbank. Ist er zu, nimmt der Server gar nichts an, denn dann spielt gerade jemand eine Sicherung zurück.
// Die Notbremsen legt das Team in der Verwaltung um. Fehlt eine Zeile oder antwortet eine Datenbank nicht, gilt: zu.

import { db, secondDb } from "../plattform/index.js";
import { ApiError } from "./fehler.js";

const RETRY = 300; // Sekunden, bis die Seite es wieder versuchen soll

/** Wirft «paused», wenn der Riegel zu ist oder die zweite Datenbank nicht antwortet. */
async function gateOpen() {
  const open = await secondDb.value("SELECT is_open FROM gate WHERE id = 1").catch(() => 0);
  if (open !== 1) throw new ApiError("paused", { retryAfter: RETRY });
}

/** Alle Notbremsen als `{ platform: true, sign_in: true, … }`. Was fehlt, ist aus. */
export async function readSwitches() {
  const rows = await db.all("SELECT name, is_on FROM switch");
  const state = { platform: false, sign_in: false, registration: false, publishing: false, chat: false, tickets: false };
  for (const { name, is_on } of rows) state[name] = is_on === 1;
  return state;
}

/**
 * Prüft Riegel und Notbremsen für einen Aufruf.
 * @returns {Promise<{ signIn: boolean }>} `signIn: false` heisst, dass gerade alle Sitzungen ruhen
 */
export async function checkSwitches(call) {
  const [switches] = await Promise.all([readSwitches(), gateOpen()]);
  const paused = (!switches.platform && !call.whenPaused) || (call.switch !== null && !switches[call.switch]);
  if (paused) throw new ApiError("paused", { retryAfter: RETRY });
  return { signIn: switches.sign_in };
}
