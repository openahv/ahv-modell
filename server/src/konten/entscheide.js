// Was das Team über ein Konto, eine Bestätigung oder ein Profil entscheidet. Jeder Entscheid läuft gleich: Er gilt ganz oder gar nicht, steht mit Grund
// im Protokoll, und die Person erfährt davon per Mail. Niemand entscheidet über sich selbst.

import { audit } from "../kern/index.js";
import { forgetGone, rememberGone } from "../kern/loeschliste.js";
import { clock, db, queueMail } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { openAppeal, reasonFor } from "../verwaltung/gruende.js";
import { publicUrl } from "./abruf.js";
import { removeAccess } from "./anmelden.js";
import { canBeStrong, sourceOf } from "./belege.js";
import { knownOrganisation, organisationDomain } from "./domains.js";
import { event } from "./ereignisse.js";
import { NEW_NAME } from "./eroeffnen.js";
import { addressWithoutNames, freeHandle, withoutNames } from "./namen.js";
import { stampOf } from "./profil.js";

/**
 * Zeit zwischen «Faktoren zurücksetzen» und dem neuen Einrichten. So lange kann die echte Person noch melden, dass sie das nie verlangt hat.
 */
export const RESET_WAIT = { hours: 72 };

/** So lange gilt eine Bestätigung. Menschen wechseln die Stelle, darum nicht länger. */
export const CONFIRMED_FOR = { days: 730 };

/** Entscheide über den Zugang zu einem Konto. Der Grund geht wörtlich in die Mail, denn nachlesen kann ihn die Person vielleicht nicht mehr. */
const ACCESS = new Set(["block", "unblock", "end_sessions", "reset_factors"]);
/** So viele Zeichen hat er dort höchstens. */
export const LONGEST_REASON = 400;

const TEAM = "Team OpenAHV"; // steht statt eines Geräts bei Ereignissen, die das Team ausgelöst hat
const endSessions = (id) => ["DELETE FROM auth_session WHERE userId = ?", id];
// Der Grund ist ein Satz an die Person, und so geht er in die Mail. Steht ihr Name darin, kommt er ins Protokoll ohne.
const reasonOf = (decision) => (decision.reason ?? "").replace(/[\s\p{Cc}]+/gu, " ").trim();
const log = (by, action, person, decision) =>
  audit(by, `account.${action}`, `konto:${person.id}`, [decision.rule, withoutNames(reasonOf(decision), person.names)].filter(Boolean).join(": "));
const why = (decision) => ({ rule: decision.rule ?? "", reason: reasonOf(decision) });

// ---- Der öffentliche Satz -------------------------------------------------------------------------------------------------------------------

const month = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", month: "long", year: "numeric" });
const MAILBOX = {
  staff: "die Mail-Adresse",
  students: "eine Mail-Adresse für Studierende",
  alumni: "eine Mail-Adresse für Ehemalige",
  mixed: "die Mail-Adresse",
};

function wayOf({ method, place, proof_domain }, organisation) {
  if (method === "call") return "ein Gespräch";
  const domain = proof_domain.length > 60 ? `${proof_domain.slice(0, 59)}…` : proof_domain;
  if (method === "org_email") return `${MAILBOX[organisation.audience]} @${domain}`;
  if (place === "linkedin") return "einen Link im LinkedIn-Profil";
  if (place === "orcid") return "einen Link im ORCID-Profil";
  if (place === "own_site") return `einen Link auf der eigenen Webseite ${domain}`;
  return `einen Link auf ${domain}`;
}

/** «Person bestätigt über die Mail-Adresse @beispiel.ch, März 2027». Nennt immer Weg und Monat und nie, was jemand kann. */
const labelOf = (ways) => `Person bestätigt über ${ways.join(" und ")}, ${month.format(new Date(clock.now()))}`;

// Hinter diesen Belegen steht eine Organisation
const isFromOrganisation = ({ method, place, strength }) =>
  method === "org_email" || (method === "back_link" && place === "org_page" && strength === "strong");
// Eine Adresse allein kann auch ein Praktikant haben. Stark ist sie erst mit dem Namen auf der Webseite der Organisation, oder wenn das Team selbst einlud
const needsStaffPage = ({ method, strength, findings }) => method === "org_email" && strength === "strong" && JSON.parse(findings).invited !== true;

/**
 * Welche Organisation steht hinter welchem Beleg? Beim ersten Mal sagt es das Team, danach weiss es die Seite. Sonst könnte eine selbst gebaute Webseite als
 * «Seite der Organisation» durchgehen. Was das Team mitschickt, gilt nur für die eine Domain, zu der noch etwas fehlt. Sonst stünde derselbe Name bei zwei
 * Organisationen, oder eine schon geprüfte hiesse plötzlich anders.
 * @returns {Promise<{ behind: Map<string, { name: string, audience: string, staff_page: string | null }>, found: object | null }>}
 *   behind: je Beleg, der eine braucht. found: was die Seite sich neu merkt
 */
async function organisationsOf(proofs, given, names) {
  const refused = (field) => new ApiError("invalid", { field });
  const behind = new Map();
  const open = [];
  for (const proof of proofs.filter(isFromOrganisation)) {
    const known = await knownOrganisation(proof);
    if (known && (known.staff_page || !needsStaffPage(proof))) behind.set(proof.id, known);
    else open.push({ proof, known, domain: organisationDomain(proof) });
  }
  if (!open.length) return { behind, found: null };
  const [{ domain, known }] = open;
  if (open.some((entry) => entry.domain !== domain)) throw refused("organisation");
  if (!given?.name?.trim() || !given.audience) throw refused(known ? "organisation.staff_page" : "organisation");
  const page = given.staff_page ? publicUrl(given.staff_page) : null;
  const isPageWrong = !page && (given.staff_page || open.some(({ proof }) => needsStaffPage(proof)));
  if (isPageWrong) throw refused("organisation.staff_page");
  const found = { domain, name: given.name.trim(), audience: given.audience, staff_page: page && addressWithoutNames(page, names) };
  for (const { proof } of open) behind.set(proof.id, found);
  return { behind, found };
}

/** Welche Belege zählen, und genügen sie zusammen? Gibt sie mit ihrer Stärke zurück oder wirft. */
async function sufficientProofs(person, chosen = []) {
  const waiting = await db.all("SELECT * FROM verification WHERE member_id = ? AND status = 'pending' AND submitted_at IS NOT NULL", person.id);
  const proofs = chosen.map(({ id, strength }) => ({ ...waiting.find((row) => row.id === id), id, strength }));
  const wrong = proofs.some((proof) => !proof.method || (proof.strength === "strong" && !canBeStrong(proof)));
  if (wrong || new Set(proofs.map((proof) => proof.id)).size !== proofs.length) throw new ApiError("invalid", { field: "proofs" });
  const strong = proofs.some((proof) => proof.strength === "strong");
  const sources = new Set(proofs.map(sourceOf)).size;
  if (!strong && sources < 2) throw new ApiError("invalid", { field: "proofs" });
  return proofs;
}

const profileOf = (id) => db.one("SELECT * FROM profile WHERE member_id = ?", id);

/** Alle Namen, unter denen wir die Person kennen: der jetzige, ein neuer, der noch wartet, und die bestätigten. */
export async function namesOf(id) {
  const { display_name, pending } = (await profileOf(id)) ?? {};
  const confirmed = await db.all("SELECT DISTINCT confirmed_name AS name FROM verification WHERE member_id = ? AND confirmed_name IS NOT NULL", id);
  return [display_name, JSON.parse(pending ?? "{}").display_name, ...confirmed.map((row) => row.name)].filter((name) => name && name !== NEW_NAME);
}

/** Das Profil, wie das Team es gesehen hat. Hat die Person seither etwas geändert, entscheidet niemand über etwas, das er nie gesehen hat. */
async function seenProfile(person, decision) {
  if (!decision.seen) throw new ApiError("invalid", { field: "seen" });
  const profile = await profileOf(person.id);
  if (decision.seen !== (await stampOf(person.id, profile))) throw new ApiError("conflict");
  return profile;
}

/** Führt das Bündel aus. Passt der Stand nicht mehr, lässt der erste Schritt `revision` leer. Das nimmt die Datenbank nicht an, und alles fällt dahin. */
async function unlessChanged(steps) {
  try {
    await db.batch(steps);
  } catch (error) {
    throw error.detail === "profile.revision" ? new ApiError("conflict") : error;
  }
}

/** Führt einen Entscheid aus, wenn Profil und Belege noch dieselben sind wie beim Nachsehen, auch wenn in derselben Sekunde der Name wechselt. */
async function decideOn(profile, steps, proofs = []) {
  const ids = JSON.stringify(proofs.map(({ id }) => id));
  const unchanged = [
    `UPDATE profile SET revision = CASE WHEN revision = ? AND ? = (SELECT count(*) FROM verification WHERE status = 'pending' AND submitted_at IS NOT NULL
            AND id IN (SELECT value FROM json_each(?))) THEN revision + 1 END WHERE member_id = ?`,
    profile.revision,
    proofs.length,
    ids,
    profile.member_id,
  ];
  await unlessChanged([unchanged, ...steps]);
}

const waitingFields = (profile, wanted) => {
  const pending = JSON.parse(profile.pending ?? "{}");
  const fields = wanted?.length ? [...new Set(wanted)] : Object.keys(pending);
  if (!fields.length) throw new ApiError("conflict"); // Es wartet nichts mehr
  if (fields.some((field) => !(field in pending))) throw new ApiError("invalid", { field: "fields" });
  const rest = Object.fromEntries(Object.entries(pending).filter(([field]) => !fields.includes(field)));
  return { pending, fields, rest: Object.keys(rest).length ? JSON.stringify(rest) : null };
};
const savePending = (id, rest, answer = null) => [
  "UPDATE profile SET pending = ?, pending_since = CASE WHEN ? IS NULL THEN NULL ELSE pending_since END, answer = coalesce(?, answer) WHERE member_id = ?",
  rest,
  rest,
  answer,
  id,
];

const DECISIONS = {
  /** Bestätigt die Person: ein starker Beleg oder zwei schwache aus verschiedenen Quellen. Öffentlich steht danach nur, über welchen Weg und wann. */
  async confirm(person, decision, by) {
    const profile = await seenProfile(person, decision);
    const proofs = await sufficientProofs(person, decision.proofs);
    const [now, until] = [clock.now(), clock.plus(CONFIRMED_FOR)];
    const { behind, found } = await organisationsOf(proofs, decision.organisation, person.names);
    const steps = [
      found && [
        `INSERT INTO org_domain (domain, organisation, audience, staff_page, checked_by, checked_at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (domain) DO UPDATE SET organisation = excluded.organisation, audience = excluded.audience,
           staff_page = coalesce(excluded.staff_page, org_domain.staff_page), checked_by = excluded.checked_by, checked_at = excluded.checked_at`,
        found.domain,
        found.name,
        found.audience,
        found.staff_page,
        by.id,
        now,
      ],
    ];
    const label = labelOf(proofs.map((proof) => wayOf(proof, behind.get(proof.id))));
    for (const proof of proofs)
      steps.push([
        `UPDATE verification SET status = 'confirmed', strength = ?, confirmed_name = ?, public_label = ?, decided_at = ?, decided_by = ?, expires_at = ?,
                pending_email = NULL, code_hash = NULL, code_expires_at = NULL WHERE id = ?`,
        proof.strength,
        profile.display_name,
        label,
        now,
        by.id,
        until,
        proof.id,
      ]);
    steps.push(
      // Was vorher galt oder angefangen war, braucht es nicht mehr. Von der Person bleibt nur, worauf sich die Bestätigung stützt.
      [
        "DELETE FROM verification WHERE member_id = ? AND id NOT IN (SELECT value FROM json_each(?))",
        person.id,
        JSON.stringify(proofs.map(({ id }) => id)),
      ],
      profile.handle === null && [
        "UPDATE profile SET handle = ?, visible = 1 WHERE member_id = ?",
        await freeHandle(profile.display_name, person.id),
        person.id,
      ],
      audit(by, "account.confirm", `konto:${person.id}`, proofs.map(({ method, place, strength }) => `${place ?? method} ${strength}`).join(", ")),
      queueMail("person_confirmed", { member: person.id }),
    );
    await decideOn(profile, steps, proofs);
    await forgetGone(person.id, "revoked");
  },

  /** Lehnt ab: mit `fields` neue Angaben zur Person, sonst die vorgelegten Belege. */
  async reject(person, decision, by) {
    const reason = decision.reason?.trim() ?? "";
    const profile = await seenProfile(person, decision);
    const waiting = await db.value(
      "SELECT count(*) FROM verification WHERE member_id = ? AND status = 'pending' AND submitted_at IS NOT NULL",
      person.id,
    );
    if (!decision.fields?.length && waiting > 0) {
      await decideOn(profile, [
        [
          `UPDATE verification SET status = 'rejected', reason = ?, decided_at = ?, decided_by = ?, pending_email = NULL, code_hash = NULL, code_expires_at = NULL
           WHERE member_id = ? AND status = 'pending' AND submitted_at IS NOT NULL`,
          reason,
          clock.now(),
          by.id,
          person.id,
        ],
        log(by, "reject", person, { rule: decision.rule || reasonFor("account.reject") }), // Der Satz geht an die Person
        queueMail("person_rejected", { member: person.id }),
      ]);
      return;
    }
    const { fields, rest } = waitingFields(profile, decision.fields);
    await decideOn(profile, [
      savePending(person.id, rest, JSON.stringify({ fields, reason, at: clock.now() })),
      log(by, "reject_changes", person, { rule: decision.rule, reason: fields.join(", ") }),
      queueMail("profile_rejected", { member: person.id }),
    ]);
  },

  /** Übernimmt neue Angaben. Ein neuer Name gilt auch in allen früheren Fassungen, und der alte steht danach nirgends mehr. */
  async approve(person, decision, by) {
    const profile = await seenProfile(person, decision);
    const { pending, fields, rest } = waitingFields(profile, decision.fields);
    if (fields.includes("speaks_for") && !decision.reason?.trim()) throw new ApiError("invalid", { field: "reason" }); // Wann und wie hat die Organisation das bestätigt?
    const name = fields.includes("display_name") ? pending.display_name : null;
    if (name && !(await db.value("SELECT id FROM verification WHERE member_id = ? AND status = 'confirmed' LIMIT 1", person.id)))
      throw new ApiError("not_verified"); // Nach Ablauf gehört ein neuer Name zu einer neuen Bestätigung
    await decideOn(profile, [
      name && ["UPDATE profile SET display_name = ?, handle = ? WHERE member_id = ?", name, await freeHandle(name, person.id), person.id],
      name && ["UPDATE verification SET confirmed_name = ? WHERE member_id = ? AND status = 'confirmed'", name, person.id],
      name && ["DELETE FROM verification WHERE member_id = ? AND confirmed_name IS NOT NULL AND confirmed_name <> ?", person.id, name],
      fields.includes("headline") && ["UPDATE profile SET headline = ? WHERE member_id = ?", pending.headline, person.id],
      fields.includes("speaks_for") && [
        "UPDATE profile SET speaks_for = ?, speaks_for_confirmed_at = ? WHERE member_id = ?",
        pending.speaks_for,
        clock.now(),
        person.id,
      ],
      savePending(person.id, rest),
      name && audit(by, "account.rename", `konto:${person.id}`, reasonFor("account.rename")),
      log(by, "approve_changes", person, { rule: fields.join(", "), reason: decision.reason }),
      queueMail("profile_approved", { member: person.id }),
    ]);
    if (name) await rememberGone(person.id, "renamed");
  },

  /** Entzieht die Bestätigung. Alles Öffentliche ist danach zu, bis die Person neu bestätigt ist. Speichern geht weiterhin. */
  async revoke(person, decision, by) {
    const valid = await db.value("SELECT count(*) FROM verification WHERE member_id = ? AND status IN ('confirmed', 'expired')", person.id);
    if (!valid) throw new ApiError("conflict");
    await db.batch([
      [
        "UPDATE verification SET status = 'revoked', reason = ?, decided_at = ?, decided_by = ? WHERE member_id = ? AND status IN ('confirmed', 'expired')",
        decision.reason?.trim() ?? "",
        clock.now(),
        by.id,
        person.id,
      ],
      log(by, "revoke", person, decision),
      queueMail("person_revoked", { member: person.id }, { rule: decision.rule ?? "" }),
    ]);
    await rememberGone(person.id, "revoked");
  },

  /** Verbirgt das Profil. «system» tut es nur vorläufig, bis ein Mensch entscheidet. Was so zu ist, kann er danach endgültig verbergen. */
  async hide(person, decision, by) {
    if (!decision.rule) throw new ApiError("invalid", { field: "rule" });
    const profile = await profileOf(person.id);
    const isPreliminary = by.id === SYSTEM;
    if (profile.hidden_at !== null && (isPreliminary || profile.hidden_by !== SYSTEM)) throw new ApiError("conflict");
    await unlessChanged([
      // Entscheiden im selben Augenblick zwei, gilt der erste. `revision` steigt nicht, denn die Person darf an ihrem Profil weiterschreiben
      ["UPDATE profile SET revision = CASE WHEN hidden_by IS ? THEN revision END WHERE member_id = ?", profile.hidden_by, person.id],
      [
        "UPDATE profile SET hidden_at = ?, hidden_by = ?, hidden_rule = ?, hidden_reason = ? WHERE member_id = ?",
        clock.now(),
        by.id,
        decision.rule,
        decision.reason?.trim() || null,
        person.id,
      ],
      log(by, "hide", person, decision),
      isPreliminary
        ? queueMail("profile_paused", { member: person.id })
        : queueMail("profile_hidden", { member: person.id }, { rule: decision.rule }),
    ]);
    await rememberGone(person.id, "hidden");
  },

  async show(person, decision, by) {
    if ((await profileOf(person.id)).hidden_at === null) throw new ApiError("conflict");
    const reason = reasonFor("account.show", { own: decision.reason, appeal: await openAppeal({ person: person.id }) });
    await db.batch([
      ["UPDATE profile SET hidden_at = NULL, hidden_by = NULL, hidden_rule = NULL, hidden_reason = NULL WHERE member_id = ?", person.id],
      log(by, "show", person, { reason }),
      queueMail("profile_shown", { member: person.id }),
    ]);
    await forgetGone(person.id, "hidden");
  },

  /** Die Nachkontrolle der eigenen Worte ist gemacht. */
  async text_ok(person, decision, by) {
    const profile = await seenProfile(person, decision);
    if (profile.text_changed_at === null) throw new ApiError("conflict");
    await decideOn(profile, [
      ["UPDATE profile SET text_changed_at = NULL WHERE member_id = ?", person.id],
      log(by, "text_ok", person, { reason: reasonFor("account.text_ok", { own: decision.reason }) }),
    ]);
  },

  /** Sperren wirkt sofort: Alle Geräte sind abgemeldet, alles Öffentliche ist zu. Anmelden geht noch, aber nur zum Herausgeben und Löschen. */
  async block(person, decision, by) {
    if (person.status === "blocked") throw new ApiError("conflict");
    await db.batch([
      ["UPDATE member SET status = 'blocked' WHERE id = ?", person.id],
      endSessions(person.id),
      event(person.id, "sessions_ended", TEAM),
      log(by, "block", person, decision),
      queueMail("account_blocked", { member: person.id }, why(decision)),
    ]);
    await rememberGone(person.id, "blocked");
  },

  async unblock(person, decision, by) {
    if (person.status !== "blocked") throw new ApiError("conflict");
    await db.batch([
      ["UPDATE member SET status = 'active' WHERE id = ?", person.id],
      log(by, "unblock", person, decision),
      queueMail("account_unblocked", { member: person.id }, why(decision)),
    ]);
    await forgetGone(person.id, "blocked");
  },

  async end_sessions(person, decision, by) {
    await db.batch([
      endSessions(person.id),
      event(person.id, "sessions_ended", TEAM),
      log(by, "end_sessions", person, decision),
      queueMail("sessions_ended", { member: person.id }, why(decision)),
    ]);
  },

  /**
   * Nimmt dem Konto jeden Weg hinein: Passkeys, App, Passwort, Ersatzcodes, Sitzungen. Nötig nach einem Diebstahl oder wenn jemand alles verloren hat
   * und das Team die Person neu erkannt hat. Neue Faktoren richtet sie nach 72 Stunden mit dem Code aus der Mail ein.
   */
  async reset_factors(person, decision, by) {
    if (person.reset_from !== null) throw new ApiError("conflict");
    const from = clock.plus(RESET_WAIT);
    await db.batch([
      ...removeAccess(person.id),
      ["DELETE FROM recovery_code WHERE member_id = ?", person.id],
      ["UPDATE member SET reset_from = ? WHERE id = ?", from, person.id],
      event(person.id, "factor_removed", TEAM),
      event(person.id, "sessions_ended", TEAM),
      log(by, "reset_factors", person, decision),
      queueMail("factors_reset", { member: person.id }, { from, ...why(decision) }),
    ]);
    for (const what of ["factor_removed", "password_gone", "codes_gone"]) await rememberGone(person.id, what);
  },
};

// Bei diesen steht immer ein Grund im Protokoll, sonst wüsste nach drei Jahren niemand mehr, warum.
const NEEDS_REASON = new Set(["reject", "revoke", ...ACCESS]);
const SYSTEM = "system"; // verbirgt vorläufig nach einer Meldung. Sonst entscheidet immer ein Mensch
/** Wer einen Befehl auf dem Server ausführt (server/betrieb/). Steht so im Protokoll. */
export const OPERATOR = { id: "befehl" };

/**
 * Jeder Entscheid des Teams über ein Konto, eine Bestätigung oder ein Profil. Prüft selbst, dass niemand über sich entscheidet, schreibt ins Protokoll
 * und in die Löschliste. Ist schon entschieden, was verlangt wird, kommt «conflict».
 * @param {string} id member.id
 * @param {object} decision Form Decision: confirm, reject, revoke, approve, hide, show, block, unblock, end_sessions, reset_factors, text_ok
 * @param {{ id: string }} by wer entscheidet. `{ id: "system" }` darf nur verbergen, OPERATOR nur über den Zugang zu einem Konto
 */
export async function decidePerson(id, decision, by) {
  if (id === by.id) throw new ApiError("not_allowed");
  const person = await db.one("SELECT id, role, status, reset_from FROM member WHERE id = ?", id);
  if (!person) throw new ApiError("not_found");
  const team =
    by === OPERATOR
      ? ACCESS.has(decision.decision)
      : by.id === SYSTEM
        ? decision.decision === "hide"
        : await db.value("SELECT id FROM member WHERE id = ? AND role = 'team' AND status = 'active'", by.id);
  if (!team) throw new ApiError("not_allowed");
  if (!Object.hasOwn(DECISIONS, decision.decision)) throw new ApiError("invalid", { field: "decision" });
  if (NEEDS_REASON.has(decision.decision) && !decision.reason?.trim() && !decision.rule) throw new ApiError("invalid", { field: "reason" });
  person.names = await namesOf(id);
  if (ACCESS.has(decision.decision) && reasonOf(decision).length > LONGEST_REASON) throw new ApiError("invalid", { field: "reason" });
  await DECISIONS[decision.decision](person, decision, by);
}
