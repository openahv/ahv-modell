// Was von selbst geschieht: Bestätigungen laufen ab, Belege und Ereignisse verschwinden nach ihrer Frist, unbenutzte Konten auch.
// Dieselben Fristen stehen in der Datenschutzerklärung (/datenschutz), ein Test vergleicht sie.

import { audit } from "../kern/index.js";
import { clock, db, mail, queueMail, task } from "../plattform/index.js";
import { eraseAccount } from "./eigenes.js";

/** Fristen in Tagen. */
export const KEEP = {
  proof: 30, // Adresse der Organisation und angefangene Belege
  refused: 365, // ein Nein mit Grund, auch wenn es erst später kam
  event: 365, // Anmeldungen und Änderungen am Konto
  invitation: 60, // die Adresse darin nur, solange die Einladung gilt
  unfinished: 30, // Konto ohne Passkey und ohne App
  unused: 730, // Konto ohne Besuch, wenn nichts davon öffentlich ist
  log: 3 * 365 + 2, // Handlungen des Teams. Früher als nach drei Jahren lässt die Datenbank nichts davon löschen
};
/** So viele Tage vor dem Ablauf kommen die zwei Mails. */
export const REMIND = [30, 7];
// Ein Lauf darf bei Cloudflare höchstens 1000 Schritte in der Datenbank machen, und ein Konto zu löschen braucht vierzehn. Bei 40 neuen Konten am Tag
// genügt das vielfach.
const PER_HOUR = 5;
/** Mit welchem Grund das im Protokoll steht. Daran erkennt «loeschungen-zuruecknehmen» nach einem Fehler, was niemand gewünscht hatte. */
export const BY_ITSELF = { unfinished: "nie fertig eingerichtet", unused: "24 Monate nicht benutzt" };

const ago = (days) => clock.plus({ days: -days });
const dayOf = (time) => time.slice(0, 10);
/** Derselbe Schritt, aber nur unter einer Bedingung. Laufen zwei Läufe zugleich, findet der zweite sie nicht mehr erfüllt. */
const onlyIf = ([sql, ...values], condition, ...more) => [
  sql.replace(/VALUES \(([?, ]+)\)$/, (_all, marks) => ["SELECT", marks, "WHERE", condition].join(" ")),
  ...values,
  ...more,
];

// ---- Bestätigung ----------------------------------------------------------------------------------------------------------------------------

/**
 * Zwei Mails, dann läuft sie ab. Öffentliches bleibt danach stehen, Neues erscheint nicht mehr, und geheime Links gehen nicht mehr auf (W-46). Wer schon
 * Mails bekommt, weil das Konto bald gelöscht wird, bekommt diese hier nicht auch noch.
 */
export async function expireConfirmations() {
  // Die dringendere Mail zuerst. Fiel der Lauf lange aus, bekommt niemand zwei in derselben Nacht
  for (const [index, days] of [...REMIND.entries()].reverse()) {
    const due = await db.all(
      `SELECT v.member_id AS id, min(v.expires_at) AS until FROM verification v JOIN member m ON m.id = v.member_id AND m.unused_mails = 0
       WHERE v.status = 'confirmed' AND v.expires_at > ? AND v.expires_at <= ? AND v.reminded <= ? GROUP BY v.member_id`,
      clock.now(),
      clock.plus({ days }),
      index,
    );
    for (const { id, until } of due)
      await db.batch([
        onlyIf(
          queueMail("person_expires", { member: id }, { until }),
          "EXISTS (SELECT 1 FROM verification WHERE member_id = ? AND status = 'confirmed' AND reminded <= ?)",
          id,
          index,
        ),
        ["UPDATE verification SET reminded = ? WHERE member_id = ? AND status = 'confirmed'", index + 1, id],
      ]);
  }
  const over = await db.all(
    "SELECT DISTINCT m.id, m.unused_mails FROM verification v JOIN member m ON m.id = v.member_id WHERE v.status = 'confirmed' AND v.expires_at <= ?",
    clock.now(),
  );
  for (const { id, unused_mails } of over) {
    const still = ["EXISTS (SELECT 1 FROM verification WHERE member_id = ? AND status = 'confirmed' AND expires_at <= ?)", id, clock.now()];
    await db.batch([
      onlyIf(audit("system", "account.expire", `konto:${id}`, "die zwei Jahre sind um"), ...still),
      !unused_mails && onlyIf(queueMail("person_expired", { member: id }), ...still),
      ["UPDATE verification SET status = 'expired' WHERE member_id = ? AND status = 'confirmed' AND expires_at <= ?", id, clock.now()],
    ]);
  }
}

// ---- Fristen --------------------------------------------------------------------------------------------------------------------------------

export const forgetOldProofs = () =>
  db.batch([
    ["DELETE FROM verification WHERE status = 'pending' AND submitted_at IS NULL AND requested_at < ?", ago(KEEP.proof)],
    // Vorgelegt und nach 30 Tagen noch nicht entschieden: Der Fall bleibt, die Adresse geht
    ["UPDATE verification SET pending_email = NULL WHERE pending_email IS NOT NULL AND requested_at < ?", ago(KEEP.proof)],
    [
      "UPDATE verification SET proof_url = NULL, findings = '{}' WHERE status NOT IN ('pending', 'confirmed') AND (proof_url IS NOT NULL OR findings <> '{}')",
    ],
    ["DELETE FROM verification WHERE status = 'rejected' AND decided_at < ?", ago(KEEP.refused)],
    ["UPDATE verification SET reason = NULL WHERE status = 'revoked' AND reason IS NOT NULL AND decided_at < ?", ago(KEEP.refused)],
    ["DELETE FROM security_event WHERE at < ?", ago(KEEP.event)],
    ["UPDATE invitation SET email = NULL WHERE email IS NOT NULL AND expires_at <= ?", clock.now()],
    ["DELETE FROM invitation WHERE created_at < ? AND expires_at <= ?", ago(KEEP.invitation), clock.now()],
    ["DELETE FROM audit_log WHERE at < ?", ago(KEEP.log)],
  ]);

// ---- Konten ---------------------------------------------------------------------------------------------------------------------------------

const NOTHING_PUBLIC =
  "NOT EXISTS (SELECT 1 FROM document d JOIN edition e ON e.document_id = d.id WHERE d.owner_id = m.id AND e.published_at IS NOT NULL)";
const NEVER_FINISHED = `last_seen_on IS NULL AND reset_from IS NULL AND NOT EXISTS (SELECT 1 FROM auth_passkey p WHERE p.userId = member.id)
  AND NOT EXISTS (SELECT 1 FROM auth_totp t WHERE t.userId = member.id AND t.verified = 1)`;
// Der letzte Besuch, sonst der Tag des Eröffnens
const SEEN = "coalesce(m.last_seen_on, substr(m.created_at, 1, 10))";

/**
 * Löscht, was niemand mehr braucht: Konten, die nie fertig wurden, und solche ohne Besuch seit 24 Monaten. Vorher kommen zwei Mails. Wer sich meldet,
 * beginnt von vorn. Ist etwas öffentlich, bleibt das Konto, und Konten des Teams löscht nur ein Mensch (W-34).
 */
export async function eraseUnused() {
  const unfinished = await db.all(
    ["SELECT id FROM member WHERE created_at < ? AND", NEVER_FINISHED, "LIMIT ?"].join(" "),
    ago(KEEP.unfinished),
    PER_HOUR,
  );
  for (const { id } of unfinished) await eraseAccount(id, BY_ITSELF.unfinished, { onlyIf: NEVER_FINISHED, wished: false });

  // Beide Mails nennen eine Frist, und die gilt. Darum zählt auch, wann die letzte Mail ging, falls ein Lauf ausfiel
  const unused = (days, mails, sinceMail) =>
    db.all(
      [
        "SELECT m.id FROM member m WHERE m.role = 'member' AND",
        SEEN,
        "<= ? AND m.unused_mails = ? AND coalesce(m.unused_mailed_on, '') <= ? AND",
        NOTHING_PUBLIC,
        "LIMIT ?",
      ].join(" "),
      dayOf(ago(days)),
      mails,
      dayOf(ago(sinceMail)),
      PER_HOUR,
    );
  const [first, second] = REMIND;
  for (const { id } of await unused(KEEP.unused, 2, second)) {
    const email = await eraseAccount(id, BY_ITSELF.unused, { onlyIf: "unused_mails = 2", wished: false }); // jeder Besuch stellt es auf 0
    if (email) await mail.send({ to: email, template: "account_deleted", data: {} }).catch(() => {});
  }
  const remind = (id, number, days) =>
    db.batch([
      onlyIf(
        queueMail("account_unused", { member: id }, { days }),
        "EXISTS (SELECT 1 FROM member WHERE id = ? AND unused_mails = ?)",
        id,
        number - 1,
      ),
      ["UPDATE member SET unused_mails = ?, unused_mailed_on = ? WHERE id = ? AND unused_mails = ?", number, clock.day(), id, number - 1],
    ]);
  for (const { id } of await unused(KEEP.unused - second, 1, first - second)) await remind(id, 2, second);
  for (const { id } of await unused(KEEP.unused - first, 0, 0)) await remind(id, 1, first);
}

task("unbenutzte-konten", "hour", eraseUnused);
task("bestaetigungen", "night", expireConfirmations);
task("fristen", "night", forgetOldProofs);
