// Die Löschliste merkt sich, was nach dem Zurückspielen einer Sicherung nicht wiederkommen darf. Sie liegt in einer eigenen Datenbank, ohne Namen.
//
// Wer etwas löscht, verbirgt, zurückzieht, sperrt oder entzieht, ruft rememberGone() auf. Beim Löschen vorher, sonst gleich danach. Wer es rückgängig
// macht, ruft forgetGone() auf. Ging das einmal schief, holt compareLists() es in der Nacht nach.

import { clock, db, secondDb } from "../plattform/index.js";

/** Die älteste Sicherung ist 30 Tage alt. Danach braucht es einen Eintrag nicht mehr, 60 Tage lassen genug Spielraum. */
const KEEP_DAYS = 60;

const remember = (subject, what, at) => [
  "INSERT INTO stop_list (subject, what, at) VALUES (?, ?, ?) ON CONFLICT (subject, what) DO UPDATE SET at = excluded.at WHERE excluded.at > stop_list.at",
  subject,
  what,
  at,
];

/**
 * @param {string} subject Kennung des Kontos, Dokuments, Passkeys, der Notiz oder Meldung
 * @param {"erased" | "editions_erased" | "hidden" | "withdrawn" | "blocked" | "team_ended" | "revoked" | "renamed" | "factor_removed" | "password_gone" | "codes_gone"} what
 */
export const rememberGone = (subject, what) => secondDb.run(...remember(subject, what, clock.now()));

export const forgetGone = (subject, what) => secondDb.run("DELETE FROM stop_list WHERE subject = ? AND what = ?", subject, what);

// Was sich in der Hauptdatenbank noch ablesen lässt, mit dem Zeitpunkt. Was ganz gelöscht ist, sieht man dort nicht mehr. Darum steht es vorher hier.
const FROM_LOG =
  "SELECT substr(object, 7) AS subject, max(at) AS at FROM audit_log WHERE action = ? AND object LIKE 'konto:%' AND at > ? GROUP BY object";
const READABLE = {
  blocked: () => db.all("SELECT id AS subject, ? AS at FROM member WHERE status = 'blocked'", clock.now()),
  revoked: (since) =>
    db.all(
      "SELECT member_id AS subject, max(decided_at) AS at FROM verification WHERE status = 'revoked' AND decided_at > ? GROUP BY member_id",
      since,
    ),
  hidden: (since) =>
    db.all(
      `SELECT document_id AS subject, max(decided_at) AS at FROM edition WHERE state = 'hidden' AND decided_at > ? GROUP BY document_id
       UNION ALL SELECT member_id, hidden_at FROM profile WHERE hidden_at > ?`,
      since,
      since,
    ),
  withdrawn: (since) =>
    db.all(
      "SELECT document_id AS subject, max(withdrawn_at) AS at FROM edition WHERE published_at IS NOT NULL AND withdrawn_at > ? GROUP BY document_id",
      since,
    ),
  editions_erased: (since) =>
    db.all(
      `SELECT subject, max(at) AS at FROM (SELECT id AS subject, deleted_at AS at FROM document UNION ALL SELECT object, withdrawn_at FROM consent WHERE purpose = 'publish')
       WHERE at > ? GROUP BY subject`,
      since,
    ),
  erased: (since) => db.all("SELECT id AS subject, deleted_at AS at FROM note WHERE deleted_at > ?", since),
  team_ended: (since) => db.all(FROM_LOG, "account.end_team", since),
  renamed: (since) => db.all(FROM_LOG, "account.rename", since),
  factor_removed: (since) => db.all(FROM_LOG, "account.reset_factors", since),
};

// Steht etwas auf der Liste und ist in der Hauptdatenbank trotzdem wieder da, wurde eine Sicherung zurückgespielt, ohne die Liste anzuwenden.
const BACK_AGAIN = {
  erased: `SELECT 1 FROM entry JOIN member m ON m.id = subject UNION ALL SELECT 1 FROM entry JOIN document d ON d.id = subject
           UNION ALL SELECT 1 FROM entry JOIN note n ON n.id = subject AND n.deleted_at IS NULL`,
  blocked: "SELECT 1 FROM entry JOIN member m ON m.id = subject AND m.status = 'active'",
  team_ended: "SELECT 1 FROM entry JOIN member m ON m.id = subject AND m.role = 'team'",
  factor_removed: `SELECT 1 FROM entry JOIN auth_passkey p ON p.id = subject OR (p.userId = subject AND p.createdAt < at)
                   UNION ALL SELECT 1 FROM entry JOIN auth_totp t ON t.id = subject OR (t.userId = subject AND t.createdAt < at)`,
  password_gone: "SELECT 1 FROM entry JOIN auth_account a ON a.userId = subject AND a.updatedAt < at",
};
const ENTRIES = "WITH entry AS (SELECT value ->> 'subject' AS subject, value ->> 'at' AS at FROM json_each(?))";

/** Alle Einträge einer Art, der älteste zuerst. */
export const goneEntries = (what) => secondDb.all("SELECT subject, at FROM stop_list WHERE what = ? ORDER BY at, subject", what);

/**
 * Der nächtliche Vergleich: trägt nach, was in der Hauptdatenbank steht und hier fehlt, und streicht, was älter ist als jede Sicherung. Er nimmt nie
 * etwas anderes weg. Meldet einen Fehler, wenn Gelöschtes oder Gesperrtes wieder da ist, dann steht es in der Verwaltung.
 */
export async function compareLists() {
  const since = clock.plus({ days: -KEEP_DAYS });
  for (const [what, read] of Object.entries(READABLE)) {
    const rows = await read(since);
    for (let i = 0; i < rows.length; i += 50) await secondDb.batch(rows.slice(i, i + 50).map(({ subject, at }) => remember(subject, what, at)));
  }
  await secondDb.run("DELETE FROM stop_list WHERE at < ?", since);
  let back = 0;
  for (const [what, found] of Object.entries(BACK_AGAIN)) {
    const entries = await goneEntries(what);
    if (entries.length) back += (await db.all([ENTRIES, found].join(" "), JSON.stringify(entries))).length;
  }
  if (back) throw new Error(`${back} Einträge der Löschliste sind in der Hauptdatenbank wieder da. Siehe server/betrieb/zurueckspielen.md`);
}
