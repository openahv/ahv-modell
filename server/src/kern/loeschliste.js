// VORLÄUFIG, gehört dem Baustein «konten». Namen und Bedeutung bleiben.
//
// Die Löschliste merkt sich, was nach dem Zurückspielen einer Sicherung nicht wiederkommen darf. Wer etwas löscht, verbirgt, zurückzieht, sperrt
// oder entzieht, ruft rememberGone() auf. Beim Löschen vorher, sonst gleich danach. Wer es rückgängig macht, ruft forgetGone() auf.

import { clock, secondDb } from "../plattform/index.js";

/**
 * @param {string} subject Kennung des Kontos, Dokuments, Passkeys, der Notiz oder Meldung
 * @param {"erased" | "editions_erased" | "hidden" | "withdrawn" | "blocked" | "team_ended" | "revoked" | "renamed" | "factor_removed"} what
 */
export const rememberGone = (subject, what) =>
  secondDb.run(
    "INSERT INTO stop_list (subject, what, at) VALUES (?, ?, ?) ON CONFLICT (subject, what) DO UPDATE SET at = excluded.at",
    subject,
    what,
    clock.now(),
  );

export const forgetGone = (subject, what) => secondDb.run("DELETE FROM stop_list WHERE subject = ? AND what = ?", subject, what);
