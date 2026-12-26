// Löst die Rechenaufgabe, die der Server bei Andrang verlangt (ALTCHA). Der Browser rechnet rund eine Sekunde, ohne Cookie und ohne fremden Dienst.
// Gesucht ist die Zahl, bei der der Prüfwert so beginnt, wie der Server es vorgibt. Der Server prüft mit der Bibliothek, ein Test vergleicht beide.

const TOGETHER = 16; // so viele Versuche rechnet der Browser gleichzeitig
const MOST = 200_000;

const bytesOf = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
const hexOf = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * @param {string} task Aufgabe aus dem Fehler «task_needed»
 * @returns {Promise<string>} Lösung für das Feld «task» der nächsten Anfrage
 */
export async function solvePuzzle(task) {
  const challenge = JSON.parse(task);
  const { algorithm, cost, keyLength, keyPrefix, nonce, salt } = challenge.parameters;
  if (algorithm !== "PBKDF2/SHA-256") throw new Error(`Unbekannte Rechenaufgabe ${algorithm}`);
  const start = bytesOf(nonce);
  const settings = { name: "PBKDF2", salt: bytesOf(salt), iterations: cost, hash: "SHA-256" };
  const attempt = async (counter) => {
    const password = new Uint8Array(start.length + 4);
    password.set(start);
    new DataView(password.buffer).setUint32(start.length, counter);
    const key = await crypto.subtle.importKey("raw", password, "PBKDF2", false, ["deriveBits"]);
    return hexOf(await crypto.subtle.deriveBits(settings, key, keyLength * 8));
  };
  for (let first = 0; first < MOST; first += TOGETHER) {
    const keys = await Promise.all(Array.from({ length: TOGETHER }, (_, index) => attempt(first + index)));
    const hit = keys.findIndex((key) => key.startsWith(keyPrefix));
    if (hit >= 0) return JSON.stringify({ challenge, solution: { counter: first + hit, derivedKey: keys[hit] } });
  }
  throw new Error("Rechenaufgabe nicht gelöst");
}
