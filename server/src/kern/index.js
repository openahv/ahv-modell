// Der Kern: die eine Stelle für Rechte, Grenzen und Protokoll. Alle Bausteine bauen darauf auf. tests/kern/vertrag.test.js hält fest, was er verspricht.
//
//   who(request)                      wer fragt? Eine Person oder null
//   may(member, call)                 darf sie das? Wirft sonst den richtigen Fehler
//   count(limit, { connection, … })   zählt gegen eine Grenze aus x-limits. Wirft, wenn sie erreicht ist
//   audit(member, action, object, …)  ein Schritt fürs Protokoll. Gehört in dasselbe Bündel wie die Handlung selbst
//   isService(request)                der kleine Rechner für die Sicherung, mit eigenem Schlüssel
//
// Daneben: loeschliste.js (was nach dem Zurückspielen nicht wiederkommen darf) und raetsel.js (die Rechenaufgabe bei Andrang).

import { clock, hash, sameText, secret } from "../plattform/index.js";

export { count } from "./grenzen.js";
export { may, who } from "./rechte.js";
export { COOKIE, signed } from "./sitzung.js";

/**
 * Der Schritt, der eine Handlung ins Protokoll schreibt. Nie allein ausführen, immer im Bündel mit der Handlung.
 * @param {{ id: string } | "system"} actor
 * @param {string} action zum Beispiel «edition.approve»
 * @param {string} object zum Beispiel «vorschlag:K7M2QX/1» oder «konto:<Kennung>». Nie ein Name
 * @param {string} [reason] Kennung der Regel oder ein Satz ohne Namen
 */
export function audit(actor, action, object, reason = "") {
  return [
    "INSERT INTO audit_log (at, actor_id, action, object, reason) VALUES (?, ?, ?, ?, ?)",
    clock.now(),
    actor === "system" ? "system" : actor.id,
    action,
    object,
    reason,
  ];
}

/** Der kleine Rechner für die Sicherung weist sich mit einem eigenen Schlüssel aus, der sonst nichts darf. */
export async function isService(request) {
  const [, given] = /^Bearer ([\w-]{20,200})$/.exec(request.headers.get("Authorization") ?? "") ?? [];
  return Boolean(given) && sameText(await hash(given), await hash(secret("OPENAHV_SICHERUNG")));
}
