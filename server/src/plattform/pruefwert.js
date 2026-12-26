// Prüfwerte. Nur bekannte Verfahren aus der Laufzeit (SHA-256, HMAC). Passwörter gehören nicht hierher, dafür gibt es Argon2id (konten).

import { secret } from "./index.js";

const encoder = new TextEncoder();
const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

/** SHA-256 als 64 Zeichen. Für zufällige Schlüssel mit mindestens 80 Bit und für die Grundlage einer Fassung. */
export const hash = async (text) => hex(await crypto.subtle.digest("SHA-256", encoder.encode(text)));

/**
 * Prüfwert mit unserem Geheimnis. Für alles, was sich sonst erraten liesse (Mail-Adresse, Anschluss, sechs Ziffern).
 * @param {string} purpose wofür, damit derselbe Text an zwei Orten nie denselben Prüfwert hat
 */
export async function keyedHash(purpose, text) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret("OPENAHV_GEHEIMNIS")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(`${purpose}\n${text}`)));
}

/** Vergleicht zwei Texte, ohne dass die Dauer verrät, wie viele Zeichen stimmen. */
export function sameText(first, second) {
  const a = encoder.encode(String(first));
  const b = encoder.encode(String(second));
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i += 1) difference |= a[i] ^ (b[i % Math.max(1, b.length)] ?? 0);
  return difference === 0;
}
