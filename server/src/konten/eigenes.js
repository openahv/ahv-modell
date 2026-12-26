// Eigene Daten: alles herausgeben, Einwilligungen ansehen und zurückziehen, das Konto löschen. Das geht immer, auch für Gesperrte und nach Ablauf der
// Bestätigung (Art. 25, 28 und 32 DSG).

import { audit } from "../kern/index.js";
import { forgetGone, rememberGone } from "../kern/loeschliste.js";
import { noCookie } from "../kern/sitzung.js";
import { emptyTicketsFrom, nameLeavesOutcomes } from "../meldungen/offen.js";
import { clock, db, mail, queueMail } from "../plattform/index.js";
import { reply } from "../rahmen/antwort.js";
import { exportOf } from "../rahmen/bausteine.js";
import { ApiError } from "../rahmen/fehler.js";
import { freePlace } from "./codes.js";
import { rootOf } from "./domains.js";
import { event } from "./ereignisse.js";
import { pageUrl } from "./mails.js";
import { contactOf } from "./personen.js";
import { deviceFrom } from "./stand.js";

const parse = (text) => (text === null ? null : JSON.parse(text));

/**
 * Was wir über das Konto selbst wissen, für «Meine Daten». Ohne Geheimnisse: Passwort und Ersatzcodes kennen wir nicht, und der Schlüssel der App
 * gehört in keine Datei. Wer im Team entschied, steht nicht dabei.
 */
export async function exportFor(memberId) {
  const [account, profile, passkeys, sign_in, sessions, events, confirmations, consents, decisions] = await Promise.all([
    db.one(
      "SELECT m.id, u.email, m.created_at, m.status, m.role, m.last_seen_on FROM member m JOIN auth_user u ON u.id = m.id WHERE m.id = ?",
      memberId,
    ),
    db.one(
      `SELECT handle, link_code, display_name, headline, speaks_for, speaks_for_confirmed_at, pending, pending_since, answer, about, website, interests,
              interests_updated_at, visible, hidden_at, hidden_rule, hidden_reason, updated_at FROM profile WHERE member_id = ?`,
      memberId,
    ),
    db.all("SELECT name, createdAt AS added_at FROM auth_passkey WHERE userId = ? ORDER BY createdAt, rowid", memberId),
    db.one(
      `SELECT EXISTS (SELECT 1 FROM auth_account WHERE userId = ?1) AS password, (SELECT max(createdAt) FROM auth_totp WHERE userId = ?1 AND verified = 1) AS app_since,
              (SELECT count(*) FROM recovery_code WHERE member_id = ?1 AND used_at IS NULL) AS recovery_codes_left`,
      memberId,
    ),
    db.all(
      "SELECT userAgent AS device, createdAt AS since, updatedAt AS last_used, expiresAt AS ends_at FROM auth_session WHERE userId = ?",
      memberId,
    ),
    db.all("SELECT kind, at, device FROM security_event WHERE member_id = ? ORDER BY id", memberId),
    db.all(
      `SELECT method, place, strength, status, confirmed_name, pending_email AS address, proof_domain AS domain, proof_url AS page, public_label, findings,
              requested_at, submitted_at, decided_at, expires_at, reason FROM verification WHERE member_id = ? ORDER BY requested_at, id`,
      memberId,
    ),
    db.all(
      "SELECT purpose, object AS document, text_version, given_at, withdrawn_at FROM consent WHERE member_id = ? ORDER BY given_at, id",
      memberId,
    ),
    db.all("SELECT at, action, reason FROM audit_log WHERE object = ? ORDER BY id", `konto:${memberId}`),
  ]);
  return {
    account,
    profile: {
      ...profile,
      pending: parse(profile.pending),
      answer: parse(profile.answer),
      interests: parse(profile.interests),
      visible: profile.visible === 1,
    },
    access: { ...sign_in, password: sign_in.password === 1, passkeys },
    sessions,
    events,
    confirmations: confirmations.map((row) => ({ ...row, findings: parse(row.findings) })),
    consents,
    decisions_of_the_team: decisions,
  };
}

// Domains, die sonst niemand belegt, und Einladungen dorthin. Heisst eine Firma wie die Person, stünde sonst nach dem Löschen noch ihr Name da.
async function forgetDomainsOf(memberId) {
  const used = await db.all(
    "SELECT DISTINCT proof_domain AS domain, member_id = ? AS own FROM verification WHERE proof_domain IS NOT NULL",
    memberId,
  );
  const roots = (own) => new Set(used.filter((row) => row.own === own).map((row) => rootOf(row.domain)));
  const [others, mine] = [roots(0), roots(1)];
  const onlyTheirs = ({ domain }) => mine.has(rootOf(domain)) && !others.has(rootOf(domain));
  const [known, invitations] = await Promise.all([
    db.all("SELECT domain, domain AS key FROM org_domain"),
    db.all("SELECT org_domain AS domain, id AS key FROM invitation WHERE used_at IS NOT NULL"),
  ]);
  const keys = (rows) => JSON.stringify(rows.filter(onlyTheirs).map((row) => row.key));
  return [
    ["DELETE FROM org_domain WHERE domain IN (SELECT value FROM json_each(?))", keys(known)],
    ["DELETE FROM invitation WHERE id IN (SELECT value FROM json_each(?))", keys(invitations)],
  ];
}

/**
 * Löscht ein Konto mit allem, was dazugehört. Zuerst kommt es in die Löschliste, sonst kehrte es mit einer alten Sicherung zurück. Vorschläge, Notizen,
 * Belege und Sitzungen nimmt die Datenbank selbst mit, Meldungen leert sie (W-41). Hier steht, was nicht an der Kennung hängt.
 * @param {string} memberId @param {string} reason ein Satz fürs Protokoll
 * @param {{ onlyIf?: string, listed?: boolean, wished?: boolean }} [more] onlyIf: Bedingung an die Zeile in member. Gilt sie im Augenblick des Löschens
 *   nicht mehr, bleibt das Konto. listed: Es steht schon auf der Löschliste und bleibt dort, auch wenn es hier scheitert. wished: Die Person will es.
 *   Räumt nur der Server auf, bleiben Meldungen, die ohne Anmeldung kamen. Vielleicht wartet sie dort auf eine Antwort
 * @returns {Promise<string | null>} die Adresse, für eine letzte Mail. Null: Es gibt keine, oder hier wurde nichts gelöscht
 */
export async function eraseAccount(memberId, reason, { onlyIf = "1 = 1", listed = false, wished = true } = {}) {
  const email = await db.value("SELECT email FROM auth_user WHERE id = ?", memberId);
  if (email === null) return null;
  const contact = await contactOf(memberId);
  const domains = await forgetDomainsOf(memberId);
  if (!listed) await rememberGone(memberId, "erased");
  // Ist das Konto schon weg, oder gilt die Bedingung nicht mehr, scheitert der erste Schritt und mit ihm das ganze Bündel
  const guard = [
    [
      "INSERT INTO security_event (member_id, kind, at) SELECT CASE WHEN EXISTS (SELECT 1 FROM member WHERE id = ?1 AND",
      onlyIf,
      ") THEN ?1 END, 'sessions_ended', ?2",
    ].join(" "),
    memberId,
    clock.now(),
  ];
  const steps = [
    guard,
    ["DELETE FROM mail_code WHERE email = ?", email],
    ["DELETE FROM auth_token WHERE instr(value, ?) > 0", memberId],
    ["DELETE FROM invitation WHERE email = ? COLLATE NOCASE", email],
    // Die eingelöste Einladung kennt keine Adresse mehr, aber den Augenblick, in dem das Konto entstand
    ["DELETE FROM invitation WHERE used_at = (SELECT created_at FROM member WHERE id = ?)", memberId],
    ...domains,
    ...(await nameLeavesOutcomes(memberId)), // Nachher kennt niemand den Namen mehr, der vielleicht in einer öffentlichen Antwort steht
    ...(wished ? emptyTicketsFrom(email) : []), // Sie kamen ohne Anmeldung, aber mit derselben Adresse
    ...(await Promise.all(["code", "link", "other"].map((kind) => freePlace(kind, email)))), // Wer gleich neu beginnt, wartet nicht eine Stunde auf den Code
    ["DELETE FROM auth_user WHERE id = ?", memberId],
    audit("system", "account.erase", `konto:${memberId}`, reason),
  ];
  try {
    await db.batch(steps);
    return contact;
  } catch (error) {
    // Steht das Konto noch, gehört es nicht auf die Liste. Sonst verschwände es beim nächsten Zurückspielen, obwohl die Person es längst wieder benutzt
    const stands = (await db.value("SELECT 1 FROM member WHERE id = ?", memberId)) !== null;
    if (stands && !listed) await forgetGone(memberId, "erased");
    if (error.detail === "security_event.member_id") return null;
    if (stands) throw error;
    return contact; // Gelöscht, nur die Antwort der Datenbank ging verloren
  }
}

async function eraseOwn({ member, later }) {
  const email = await eraseAccount(member.id, "auf Wunsch der Person");
  later(mail.send({ to: email, template: "account_deleted", data: {} }).catch(() => {})); // Gelöscht ist es auch ohne diese Mail
  return reply(204, null, { cookies: [noCookie()] });
}

export const routes = {
  async exportAccount({ member, header }) {
    await db.batch([event(member.id, "exported", deviceFrom(header)), queueMail("exported", { member: member.id })]);
    return reply(
      200,
      {
        about: `Das ist alles, was OpenAHV zu Ihrem Konto gespeichert hat. Wozu, wie lange und wer es sieht, steht hier: ${pageUrl("/datenschutz")}`,
        created_at: clock.now(),
        ...(await exportOf(member.id)),
      },
      { headers: { "Content-Disposition": `attachment; filename="openahv-meine-daten-${clock.day()}.json"` } },
    );
  },

  deleteAccount: eraseOwn,

  async listConsents({ member }) {
    const items = await db.all(
      "SELECT purpose, object AS document, text_version, given_at FROM consent WHERE member_id = ? AND withdrawn_at IS NULL ORDER BY given_at DESC, id LIMIT 50",
      member.id,
    );
    return { items, next: null };
  },

  /** Ohne Einwilligung bleibt nichts öffentlich. Die Fassungen löscht die Datenbank selbst, die Arbeitsfassung bleibt privat. */
  async withdrawConsent({ path: { purpose }, query: { document = null }, member, later }) {
    if (purpose === "account") {
      if (document !== null) throw new ApiError("invalid", { field: "document" });
      return eraseOwn({ member, later });
    }
    const given = await db.all(
      "SELECT DISTINCT object AS id FROM consent WHERE member_id = ?1 AND purpose = 'publish' AND withdrawn_at IS NULL AND (?2 IS NULL OR object = ?2)",
      member.id,
      document,
    );
    if (document !== null && !given.length) throw new ApiError("not_found");
    for (const { id } of given) {
      await rememberGone(id, "editions_erased");
      await db.run(
        "UPDATE consent SET withdrawn_at = ? WHERE member_id = ? AND purpose = 'publish' AND object = ? AND withdrawn_at IS NULL",
        clock.now(),
        member.id,
        id,
      );
    }
  },
};
