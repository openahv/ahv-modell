// Nach dem Zurückspielen einer Sicherung steht die Hauptdatenbank, wie sie einmal war. Was seither gelöscht, verborgen, gesperrt, entzogen, umbenannt oder
// ausgewechselt wurde, wäre wieder da. Diese Datei nimmt es nochmals weg. Woran sie es erkennt, steht in der zweiten Datenbank, ohne Namen (W-42).
//
// Jeder Eintrag nennt den Zeitpunkt, an dem es geschah. Er betrifft nur, was älter ist. War die Sicherung jünger, ändert er darum nichts.

import { audit } from "../kern/index.js";
import { goneEntries, NO_MAIL } from "../kern/loeschliste.js";
import { clock, db, queueMail, random } from "../plattform/index.js";
import { hashPassword } from "../plattform/passwort.js";
import { eraseAccount } from "./eigenes.js";
import { NEW_NAME } from "./eroeffnen.js";
import { event } from "./ereignisse.js";
import { RESET_WAIT } from "./entscheide.js";

const RESTORED = "zurueckgespielt"; // steht als Regel, bis das Team neu entscheidet. Die richtige kennt die Liste nicht
const RENAMED =
  "Wir mussten eine ältere Kopie der Datenbank einspielen, und Ihr neuer Name fehlt darin. Tragen Sie ihn bitte nochmals ein und bestätigen Sie sich neu.";

/**
 * Was ein Eintrag bewirkt, je Art. Gibt die Schritte für das Bündel zurück. Die Reihenfolge zählt: zuerst löschen, dann verbergen, dann alles andere.
 * Verborgen kommt vor den Fassungen, denn an ihnen sieht man, ob das Team den Vorschlag seither wieder gezeigt hat.
 */
const AGAIN = {
  async erased(subject) {
    if (await db.value("SELECT 1 FROM member WHERE id = ?", subject)) {
      await eraseAccount(subject, "nach dem Zurückspielen", { listed: true });
      return [];
    }
    return [
      ["DELETE FROM document WHERE id = ?", subject],
      ["DELETE FROM note WHERE id = ?", subject],
      ["DELETE FROM ticket WHERE id = ?", subject],
    ];
  },
  hidden: (subject, at) => [
    [
      `UPDATE edition SET state = 'hidden', decided_by = 'system', decided_at = ?1, reason_code = ?2
         WHERE document_id = ?3 AND state = 'public' AND published_at <= ?1 AND coalesce(decided_at, '') <= ?1`,
      at,
      RESTORED,
      subject,
    ],
    // Kennt die Kopie die Fassung noch gar nicht, bleibt nur dieses Zeichen. Ohne es zeigte ein neuer geheimer Link die Arbeitsfassung wieder allen
    [
      "UPDATE document SET hidden_at = ?1 WHERE id = ?2 AND hidden_at IS NULL AND NOT EXISTS (SELECT 1 FROM edition WHERE document_id = ?2 AND state = 'public')",
      at,
      subject,
    ],
    ["UPDATE profile SET hidden_at = ?, hidden_by = 'system', hidden_rule = ? WHERE member_id = ? AND hidden_at IS NULL", at, RESTORED, subject],
  ],
  // Nur der geheime Link. Was erschienen ist, bleibt sichtbar. Schloss ihn das Team schon vor der Kopie, gilt der Entscheid von damals
  link_closed: (subject, at) => [
    [
      "INSERT INTO link_gate (document_id, closed_at, closed_by, rule) SELECT id, ?, 'system', ? FROM document WHERE id = ? ON CONFLICT (document_id) DO NOTHING",
      at,
      RESTORED,
      subject,
    ],
  ],
  // Ob jemand die Einwilligung zurückzog oder den Vorschlag in den Papierkorb legte, sagt die Liste nicht. Im Zweifel braucht es ein neues Ja
  editions_erased: (subject, at) => [
    [
      `UPDATE consent SET withdrawn_at = ?1 WHERE purpose = 'publish' AND object = ?2 AND given_at <= ?1 AND withdrawn_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM edition e WHERE e.document_id = ?2 AND e.submitted_at > ?1)`,
      at,
      subject,
    ],
    ["DELETE FROM edition WHERE document_id = ? AND submitted_at <= ?", subject, at],
  ],
  blocked: (subject) => [["UPDATE member SET status = 'blocked' WHERE id = ? AND status = 'active'", subject]],
  team_ended: (subject) => [["UPDATE member SET role = 'member' WHERE id = ? AND role = 'team'", subject]],
  withdrawn: (subject, at) => [
    ["UPDATE edition SET withdrawn_at = ?1 WHERE document_id = ?2 AND withdrawn_at IS NULL AND published_at <= ?1", at, subject],
  ],
  revoked: (subject, at) => [
    [
      `UPDATE verification SET status = 'revoked', decided_at = ?1, decided_by = 'system' WHERE member_id = ?2 AND status IN ('confirmed', 'expired') AND decided_at <= ?1`,
      at,
      subject,
    ],
  ],
  /** Den neuen Namen kennt die Liste nicht. Der alte verschwindet überall, und alles bleibt zu, bis die Person den neuen nochmals bestätigt hat. */
  async renamed(subject, at) {
    // Das Protokoll in der Sicherung weiss, ob der neue Name schon drin ist. Es entsteht mit dem Entscheid, der Eintrag in der Liste kurz danach
    const known = await db.value(
      "SELECT 1 FROM audit_log WHERE action = 'account.rename' AND object = ? AND at >= ? LIMIT 1",
      `konto:${subject}`,
      clock.plus({ minutes: -5 }, at),
    );
    // Sonst ist es noch offen, oder ein früherer Lauf hat es schon erledigt
    if (known || !(await db.value("SELECT 1 FROM profile WHERE member_id = ? AND display_name <> ?", subject, NEW_NAME))) return [];
    return [
      ["DELETE FROM verification WHERE member_id = ? AND status NOT IN ('confirmed', 'pending')", subject],
      ["UPDATE verification SET confirmed_name = ? WHERE member_id = ? AND status = 'confirmed'", NEW_NAME, subject], // zieht auch alte Fassungen nach
      [
        "UPDATE verification SET status = 'revoked', reason = ?, decided_at = ?, decided_by = 'system' WHERE member_id = ? AND status = 'confirmed'",
        RENAMED,
        clock.now(),
        subject,
      ],
      ["UPDATE profile SET display_name = ?, handle = NULL, pending = NULL, pending_since = NULL WHERE member_id = ?", NEW_NAME, subject],
      queueMail("person_revoked", { member: subject }, { rule: "" }),
    ];
  },
  factor_removed: (subject, at) => [
    ["DELETE FROM auth_passkey WHERE id = ?1 OR (userId = ?1 AND createdAt < ?2)", subject, at],
    ["DELETE FROM auth_totp WHERE id = ?1 OR (userId = ?1 AND createdAt < ?2)", subject, at],
  ],
  async password_gone(subject, at) {
    const old = "FROM auth_account WHERE userId = ? AND updatedAt < ?";
    const withApp = "AND EXISTS (SELECT 1 FROM auth_totp t WHERE t.userId = auth_account.userId AND t.verified = 1)";
    if ((await db.value(["SELECT 1", old, withApp].join(" "), subject, at)) === null) return [[["DELETE", old].join(" "), subject, at]];
    // Mit der App zusammen bleibt «Passwort vergessen» ein sicherer Weg zurück. Dafür braucht es ein Passwort, und dieses hier kennt niemand
    const [hash, now] = [await hashPassword(random.id()), clock.now()];
    return [["UPDATE auth_account SET password = ?, updatedAt = ? WHERE userId = ? AND updatedAt < ?", hash, now, subject, at]];
  },
  /** Die neue Adresse kennt die Liste nicht. Die alte gehört vielleicht jemand anderem, darum gilt sie nicht mehr. */
  mail_changed: (subject, at) => [
    [
      `UPDATE auth_user SET email = id || ? WHERE id = ? AND NOT EXISTS (
         SELECT 1 FROM security_event e WHERE e.member_id = auth_user.id AND e.kind = 'email_changed' AND e.at >= ?)`,
      NO_MAIL,
      subject,
      clock.plus({ minutes: -1 }, at), // Das Ereignis entsteht mit der Änderung, der Eintrag kurz danach
    ],
  ],
  codes_gone(subject, at) {
    const [memberId, number] = subject.split("#");
    return number
      ? [
          [
            "UPDATE recovery_code SET used_at = ?1 WHERE member_id = ?2 AND number = ?3 AND created_at < ?1 AND used_at IS NULL",
            at,
            memberId,
            Number(number),
          ],
        ]
      : [["DELETE FROM recovery_code WHERE member_id = ? AND created_at < ?", memberId, at]];
  },
};

/** Was nach jedem Zurückspielen endet, auch wenn die Liste leer ist: Alles davon wäre sonst wieder gültig oder ginge ein zweites Mal hinaus. */
const ends = (closedAt) => [
  ["DELETE FROM auth_session"],
  ["DELETE FROM auth_token"],
  ["DELETE FROM mail_code"],
  ["DELETE FROM mail_queue WHERE created_at <= ?", closedAt], // nicht jene, die beim Aufräumen selbst entstehen
  ["DELETE FROM counter"],
  ["DELETE FROM invitation WHERE used_at IS NULL"],
  ["UPDATE document SET share_token = NULL WHERE share_token IS NOT NULL"],
];

// Entsteht etwas, während die Kopie liest, ist davon vielleicht nur die Hälfte drin.
const NEWEST = "(SELECT max(number) FROM edition WHERE document_id = document.id AND state = 'public' AND withdrawn_at IS NULL)";
const HALF = [
  ["DELETE FROM auth_user WHERE id NOT IN (SELECT id FROM member)"],
  [["UPDATE document SET public_edition =", NEWEST, "WHERE public_edition IS NOT", NEWEST].join(" ")],
];

/**
 * Bringt eine zurückgespielte Hauptdatenbank auf den Stand, den die Menschen erwarten. Bricht es ab, führt man es nochmals aus. Zweimal schadet nicht.
 * @param {string} [closedAt] seit wann der Riegel zu ist. Seither kann nichts Neues dazugekommen sein
 * @returns {Promise<Record<string, number>>} je Art, wie viele Einträge der Liste es gab
 */
export async function applyList(closedAt = clock.now()) {
  await db.batch([...ends(closedAt), ...HALF]);
  const found = {};
  for (const [what, stepsFor] of Object.entries(AGAIN)) {
    const entries = await goneEntries(what);
    found[what] = entries.length;
    for (const { subject, at } of entries) await db.batch(await stepsFor(subject, at));
  }
  await protectOpenAccounts();
  await db.batch([
    audit("system", "backup.restored", "sicherung", `${Object.values(found).reduce((sum, count) => sum + count, 0)} Einträge der Löschliste`),
  ]);
  return found;
}

// Wer nach alldem gar keinen Zugang mehr hat, käme allein mit dem Code aus der Mail wieder hinein. Darum gilt dieselbe Wartefrist wie nach dem
// Zurücksetzen durch das Team, und die Person erfährt davon.
async function protectOpenAccounts() {
  const open = await db.all(
    `SELECT id FROM member m WHERE last_seen_on IS NOT NULL AND reset_from IS NULL AND NOT EXISTS (SELECT 1 FROM auth_passkey p WHERE p.userId = m.id)
       AND NOT EXISTS (SELECT 1 FROM auth_totp t WHERE t.userId = m.id AND t.verified = 1)`,
  );
  const from = clock.plus(RESET_WAIT);
  for (const { id } of open)
    await db.batch([
      ["DELETE FROM auth_account WHERE userId = ?", id],
      ["UPDATE member SET reset_from = ? WHERE id = ?", from, id],
      event(id, "factor_removed", "Team OpenAHV"),
      queueMail(
        "factors_reset",
        { member: id },
        { from, reason: "Nach einer Störung mussten wir eine Sicherung zurückspielen. Dabei ging Ihr jetziger Zugang verloren." },
      ),
    ]);
}
