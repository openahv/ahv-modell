// Der Kern: die eine Stelle für Rechte, Grenzen und Protokoll. Alle Bausteine bauen darauf auf. tests/kern/vertrag.test.js hält fest, was er verspricht.
//
//   who(request)                      wer fragt? Eine Person oder null
//   may(member, call)                 darf sie das? Wirft sonst den richtigen Fehler
//   count(limit, { connection, … })   zählt gegen eine Grenze aus x-limits. Wirft, wenn sie erreicht ist
//   reopen(limit, { address, … })     ein Schritt fürs Bündel, der sie für jemanden wieder öffnet
//   usage([limit, …])                 wie viel davon alle zusammen schon verbraucht haben
//   audit(member, action, object, …)  ein Schritt fürs Protokoll. Gehört in dasselbe Bündel wie die Handlung selbst
//
// Daneben: loeschliste.js (was nach dem Zurückspielen nicht wiederkommen darf) und raetsel.js (die Rechenaufgabe bei Andrang).

import { clock } from "../plattform/index.js";

export { count, reopen, usage } from "./grenzen.js";
export { may, who } from "./rechte.js";
export { COOKIE, signed } from "./sitzung.js";

/**
 * Der Schritt, der eine Handlung ins Protokoll schreibt. Nie allein ausführen, immer im Bündel mit der Handlung.
 * @param {{ id: string } | "system"} actor
 * @param {string} action zum Beispiel «edition.approve»
 * @param {string} object zum Beispiel «vorschlag:K7M2QX/1» oder «konto:<Kennung>». Nie ein Name
 * @param {string} reason Kennung der Regel oder ein Satz ohne Namen. Feste Sätze stehen in verwaltung/gruende.js
 */
export function audit(actor, action, object, reason) {
  if (!reason?.trim()) throw new Error(`Im Protokoll fehlt der Grund: ${action}`);
  return [
    "INSERT INTO audit_log (at, actor_id, action, object, reason) VALUES (?, ?, ?, ?, ?)",
    clock.now(),
    actor === "system" ? "system" : actor.id,
    action,
    object,
    reason,
  ];
}
