// VORLÄUFIG, gehört dem Baustein «konten». Namen und Bedeutung bleiben.
//
// Die Rechenaufgabe gegen Massen (ALTCHA). Der Browser rechnet rund eine Sekunde, der Server prüft in weniger als einer Millisekunde. Kein fremder
// Dienst, kein Cookie, nichts zum Ankreuzen. count() verlangt sie von selbst, wenn eine Grenze es sagt, und api.js im Browser löst sie von selbst.

import { createChallenge, verifySolution } from "altcha-lib";
import { deriveKey } from "altcha-lib/algorithms/web/pbkdf2";
import { db, keyedHash, random } from "../plattform/index.js";

const ALGORITHM = "PBKDF2/SHA-256";
const COST = 1000; // Durchläufe je Versuch
const TRIES = { from: 1000, to: 3000 }; // so viele Versuche braucht der Browser
const MINUTES = 20;

const keys = async () => ({ hmacSignatureSecret: await keyedHash("puzzle", "signature"), hmacKeySignatureSecret: await keyedHash("puzzle", "key") });

/** Eine neue Aufgabe als Text. Sie steht im Feld «task» des Fehlers «task_needed». */
export async function newPuzzle() {
  const challenge = await createChallenge({
    algorithm: ALGORITHM,
    cost: COST,
    counter: random.int(TRIES.from, TRIES.to),
    deriveKey,
    expiresAt: Math.floor(Date.now() / 1000) + MINUTES * 60,
    ...(await keys()),
  });
  return JSON.stringify(challenge);
}

/**
 * Stimmt die Lösung, und war sie noch nie da?
 * @param {string | null} text JSON mit `{ challenge, solution: { counter, derivedKey } }`
 */
export async function checkPuzzle(text) {
  if (!text) return false;
  let payload;
  try {
    payload = JSON.parse(text);
    if (payload.challenge.parameters.algorithm !== ALGORITHM || payload.challenge.parameters.cost !== COST) return false;
    const { verified } = await verifySolution({ challenge: payload.challenge, solution: payload.solution, deriveKey, ...(await keys()) });
    if (!verified) return false;
  } catch {
    return false;
  }
  // Jede Lösung gilt einmal. Sonst genügte eine einzige für tausend Meldungen.
  const used = await db.value(
    "INSERT INTO counter (name, period, value) VALUES (?, ?, 1) ON CONFLICT (name, period) DO UPDATE SET value = value + 1 RETURNING value",
    `puzzle:${payload.challenge.signature.slice(0, 40)}`,
    new Date(payload.challenge.parameters.expiresAt * 1000).toISOString().slice(0, 16),
  );
  return used === 1;
}
