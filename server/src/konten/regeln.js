// Was ein gutes Passwort ist: mindestens acht Zeichen, sonst frei. Kein Zwang zu Ziffern oder Sonderzeichen, denn der macht Passwörter nicht besser.
// Abgelehnt wird nur, was Angreifer zuerst probieren: häufige und schon einmal gestohlene.

import { outside } from "../plattform/abruf.js";
import { ApiError } from "../rahmen/fehler.js";
import { isCommon } from "./haeufig.js";

const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");

// Have I Been Pwned kennt über eine Milliarde gestohlene Passwörter. Unser Server schickt nur die ersten fünf Zeichen eines Prüfwerts und bekommt
// rund tausend mögliche Enden zurück. Welches Passwort gemeint war und wer fragt, erfährt der Dienst nicht. SHA-1 ist hier vorgegeben und schützt nichts.
async function isStolen(password) {
  const digest = hex(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password))).toUpperCase();
  try {
    const answer = await outside(`https://api.pwnedpasswords.com/range/${digest.slice(0, 5)}`, {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(2500),
    });
    if (!answer.ok) return false;
    return (await answer.text()).split("\n").some((line) => {
      const [end, times] = line.trim().split(":");
      return end === digest.slice(5) && Number(times) > 0;
    });
  } catch {
    return false; // Ist der Dienst weg, gilt die eigene Liste. Niemand soll deswegen kein Konto bekommen
  }
}

/**
 * Wirft «invalid» mit dem Feld «password», wenn es häufig, gestohlen oder die eigene Mail-Adresse ist.
 * @param {string} password schon auf 8 bis 256 Zeichen geprüft (Schnittstelle)
 */
export async function checkPassword(password, email) {
  const plain = password.normalize("NFKC").toLowerCase();
  const own = email.toLowerCase();
  const tooEasy =
    isCommon(password) ||
    plain === own ||
    plain === own.split("@")[0] ||
    /openahv/.test(plain.replace(/[^a-z]/g, "")) ||
    (await isStolen(password.normalize("NFKC")));
  if (tooEasy) throw new ApiError("invalid", { field: "password" });
}
