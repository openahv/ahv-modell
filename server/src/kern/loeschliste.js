// Die Löschliste merkt sich, was nach dem Zurückspielen einer Sicherung nicht wiederkommen darf. Sie liegt in einer eigenen Datenbank, ohne Namen.
//
// Wer etwas löscht, verbirgt, zurückzieht, sperrt oder entzieht, ruft rememberGone() auf. Beim Löschen vorher, sonst gleich danach. Wer es rückgängig
// macht, ruft forgetGone() auf. Ging das einmal schief, holt compareLists() es in der Nacht nach.

import { clock, db, secondDb } from "../plattform/index.js";

/** Die älteste Sicherung ist 30 Tage alt. Danach braucht es einen Eintrag nicht mehr, 60 Tage lassen genug Spielraum. */
export const KEEP_DAYS = 60;

/**
 * So endet die Adresse eines Kontos, wenn nach dem Zurückspielen niemand mehr die richtige kennt. An «.invalid» geht nie eine Mail. Die Person trägt ihre
 * neue unter /konto ein, und wer nicht mehr hineinkommt, meldet sich beim Team.
 */
export const NO_MAIL = "@fehlt.invalid";

const remember = (subject, what, at) => [
  "INSERT INTO stop_list (subject, what, at) VALUES (?, ?, ?) ON CONFLICT (subject, what) DO UPDATE SET at = excluded.at WHERE excluded.at > stop_list.at",
  subject,
  what,
  at,
];

/**
 * @param {string} subject Kennung des Kontos, Dokuments, Passkeys, der Notiz oder Meldung
 * @param {"erased" | "editions_erased" | "hidden" | "withdrawn" | "link_closed" | "blocked" | "team_ended" | "revoked" | "renamed" | "factor_removed" | "password_gone" | "codes_gone" | "mail_changed"} what
 */
export const rememberGone = (subject, what) => secondDb.run(...remember(subject, what, clock.now()));

export const forgetGone = (subject, what) => secondDb.run("DELETE FROM stop_list WHERE subject = ? AND what = ?", subject, what);

/** Steht das schon auf der Liste? Fragt, wer unter einer Kennung aus dem Browser etwas neu anlegt. Sonst käme Gelöschtes durch ein altes Gerät zurück. */
export const goneBefore = async (subject, what) =>
  (await secondDb.value("SELECT 1 FROM stop_list WHERE subject = ? AND what = ?", subject, what)) !== null;

/** Nimmt Einträge aus einer früheren Liste auf. Steht einer schon da, gilt der spätere Zeitpunkt. @param {{ subject: string, what: string, at: string }[]} entries */
export async function takeOver(entries) {
  for (let i = 0; i < entries.length; i += 50)
    await secondDb.batch(entries.slice(i, i + 50).map(({ subject, what, at }) => remember(subject, what, at)));
}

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
  // Am Vorschlag steht es auch dann noch, wenn die Person danach alle Fassungen zurückgenommen hat
  hidden: (since) =>
    db.all(
      `SELECT subject, max(at) AS at FROM (SELECT document_id AS subject, decided_at AS at FROM edition WHERE state = 'hidden'
         UNION ALL SELECT id, hidden_at FROM document UNION ALL SELECT member_id, hidden_at FROM profile)
       WHERE at > ? GROUP BY subject`,
      since,
    ),
  withdrawn: (since) =>
    db.all(
      "SELECT document_id AS subject, max(withdrawn_at) AS at FROM edition WHERE published_at IS NOT NULL AND withdrawn_at > ? GROUP BY document_id",
      since,
    ),
  link_closed: (since) => db.all("SELECT document_id AS subject, closed_at AS at FROM link_gate WHERE closed_at > ?", since),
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
  mail_changed: (since) =>
    db.all("SELECT member_id AS subject, max(at) AS at FROM security_event WHERE kind = 'email_changed' AND at > ? GROUP BY member_id", since),
};

// Rückgängig gemacht, und das Streichen hier ging schief. Das Protokoll weiss, was zuletzt galt.
const inLog = (action) => (since) => db.all(FROM_LOG, action, since);
const UNDONE = {
  blocked: inLog("account.unblock"),
  hidden: inLog("account.show"),
  revoked: inLog("account.confirm"),
  // Bei einem Entwurf steht im Protokoll die Kennung aus der Adresse, in der Liste die innere
  link_closed: (since) =>
    db.all(
      `SELECT d.id AS subject, max(a.at) AS at FROM audit_log a JOIN document d ON d.code = substr(a.object, 9)
       WHERE a.action = 'draft.open' AND a.object LIKE 'entwurf:%' AND a.at > ? GROUP BY d.id`,
      since,
    ),
};

// Steht etwas auf der Liste und ist in der Hauptdatenbank trotzdem wieder da, wurde eine Sicherung zurückgespielt, ohne die Liste anzuwenden. Es zählt nur,
// was älter ist als der Eintrag. Was jemand seither neu eingereicht, freigegeben oder eingerichtet hat, darf da sein.
const BACK_AGAIN = {
  erased: `SELECT gone_id FROM entry JOIN member m ON m.id = gone_id UNION SELECT gone_id FROM entry JOIN document d ON d.id = gone_id
           UNION SELECT gone_id FROM entry JOIN note n ON n.id = gone_id AND n.deleted_at IS NULL UNION SELECT gone_id FROM entry JOIN ticket t ON t.id = gone_id`,
  editions_erased: "SELECT gone_id FROM entry WHERE EXISTS (SELECT 1 FROM edition e WHERE e.document_id = gone_id AND e.submitted_at <= gone_at)",
  hidden: `SELECT gone_id FROM entry JOIN profile p ON p.member_id = gone_id AND p.hidden_at IS NULL UNION SELECT gone_id FROM entry WHERE EXISTS (
             SELECT 1 FROM edition e WHERE e.document_id = gone_id AND e.state = 'public' AND e.published_at <= gone_at AND coalesce(e.decided_at, '') <= gone_at)`,
  withdrawn: `SELECT gone_id FROM entry WHERE EXISTS (
                SELECT 1 FROM edition e WHERE e.document_id = gone_id AND e.state = 'public' AND e.withdrawn_at IS NULL AND e.published_at <= gone_at)`,
  link_closed:
    "SELECT gone_id FROM entry JOIN document d ON d.id = gone_id WHERE NOT EXISTS (SELECT 1 FROM link_gate g WHERE g.document_id = gone_id)",
  blocked: "SELECT gone_id FROM entry JOIN member m ON m.id = gone_id AND m.status = 'active'",
  team_ended: "SELECT gone_id FROM entry JOIN member m ON m.id = gone_id AND m.role = 'team'",
  revoked: `SELECT gone_id FROM entry WHERE EXISTS (
              SELECT 1 FROM verification v WHERE v.member_id = gone_id AND v.status IN ('confirmed', 'expired') AND v.decided_at <= gone_at)`,
  // Der Entscheid steht im Protokoll, kurz bevor der Eintrag hier entsteht. Fehlt er dort, gilt wieder der alte Name
  renamed: `SELECT gone_id FROM entry WHERE EXISTS (
              SELECT 1 FROM verification v WHERE v.member_id = gone_id AND v.status IN ('confirmed', 'expired') AND v.decided_at <= gone_at)
            AND NOT EXISTS (SELECT 1 FROM audit_log a WHERE a.object = 'konto:' || gone_id AND a.action = 'account.rename'
                            AND a.at >= strftime('%Y-%m-%dT%H:%M:%fZ', gone_at, '-5 minutes'))`,
  factor_removed: `SELECT gone_id FROM entry JOIN auth_passkey p ON p.id = gone_id OR (p.userId = gone_id AND p.createdAt < gone_at)
                   UNION SELECT gone_id FROM entry JOIN auth_totp t ON t.id = gone_id OR (t.userId = gone_id AND t.createdAt < gone_at)`,
  password_gone: "SELECT gone_id FROM entry JOIN auth_account a ON a.userId = gone_id AND a.updatedAt < gone_at",
  // Das Ereignis entsteht mit der neuen Adresse, kurz bevor der Eintrag hier entsteht. Fehlt es, gilt wieder die alte
  mail_changed: `SELECT gone_id FROM entry JOIN auth_user u ON u.id = gone_id AND u.email NOT LIKE '%@fehlt.invalid'
                 WHERE NOT EXISTS (SELECT 1 FROM security_event e WHERE e.member_id = gone_id AND e.kind = 'email_changed'
                                   AND e.at >= strftime('%Y-%m-%dT%H:%M:%fZ', gone_at, '-1 minutes'))`,
  codes_gone: `SELECT gone_id FROM entry WHERE EXISTS (SELECT 1 FROM recovery_code r WHERE r.created_at < gone_at
                 AND (r.member_id = gone_id OR (r.member_id || '#' || r.number = gone_id AND r.used_at IS NULL)))`,
};
const ENTRIES = "WITH entry AS (SELECT value ->> 'subject' AS gone_id, value ->> 'at' AS gone_at FROM json_each(?))";

/** Die Nummer der letzten Änderung, oder null, wenn die Liste im Speicher noch stimmt. */
export const changeToCopy = () => secondDb.value("SELECT number FROM list_change WHERE id = 1 AND number <> copied");
/** Merkt sich, bis zu welcher Änderung die Liste im Speicher liegt. Was währenddessen dazukam, geht mit der nächsten hinaus. */
export const noteCopied = (number) => secondDb.run("UPDATE list_change SET copied = ? WHERE id = 1", number);

/** Alle Einträge einer Art, der älteste zuerst. */
export const goneEntries = (what) => secondDb.all("SELECT subject, at FROM stop_list WHERE what = ? ORDER BY at, subject", what);

/**
 * Der nächtliche Vergleich: trägt nach, was in der Hauptdatenbank steht und hier fehlt, und streicht, was älter ist als jede Sicherung oder was laut
 * Protokoll nicht mehr gilt. Er nimmt nie etwas anderes weg. Meldet einen Fehler, wenn etwas von der Liste wieder da ist, dann steht es in der Verwaltung.
 */
export async function compareLists() {
  const since = clock.plus({ days: -KEEP_DAYS });
  for (const [what, read] of Object.entries(UNDONE)) {
    const rows = await read(since);
    for (let i = 0; i < rows.length; i += 50)
      await secondDb.batch(
        rows.slice(i, i + 50).map(({ subject, at }) => ["DELETE FROM stop_list WHERE subject = ? AND what = ? AND at < ?", subject, what, at]),
      );
  }
  for (const [what, read] of Object.entries(READABLE)) {
    const rows = await read(since);
    for (let i = 0; i < rows.length; i += 50) await secondDb.batch(rows.slice(i, i + 50).map(({ subject, at }) => remember(subject, what, at)));
  }
  await secondDb.run("DELETE FROM stop_list WHERE at < ?", since);
  let back = 0;
  for (const [what, found] of Object.entries(BACK_AGAIN)) {
    const entries = await goneEntries(what);
    // In Stücken, denn ein Wert darf höchstens 2 MB gross sein
    for (let i = 0; i < entries.length; i += 5000)
      back += (await db.all([ENTRIES, found].join(" "), JSON.stringify(entries.slice(i, i + 5000)))).length;
  }
  if (back) throw new Error(`${back} Einträge der Löschliste sind in der Hauptdatenbank wieder da. Siehe server/betrieb/zurueckspielen.md`);
}
