// Was mit dem eigenen Konto geschah: anmelden, neues Passwort, neuer Faktor. Sieht nur die Person selbst, ohne IP-Adresse, zwölf Monate lang.

import { clock } from "../plattform/index.js";

/**
 * Der Schritt, der ein Ereignis festhält. Gehört in dasselbe Bündel wie das, was geschah.
 * @param {string} memberId
 * @param {"sign_in" | "sign_in_failed" | "password_changed" | "email_changed" | "factor_added" | "factor_removed" | "codes_renewed" | "recovery_used" | "sessions_ended" | "exported"} kind
 * @param {string | null} [device] zum Beispiel «Firefox auf Windows»
 */
export const event = (memberId, kind, device = null) => [
  "INSERT INTO security_event (member_id, kind, at, device) VALUES (?, ?, ?, ?)",
  memberId,
  kind,
  clock.now(),
  device,
];
