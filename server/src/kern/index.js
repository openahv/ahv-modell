// VORLÄUFIG, gehört dem Baustein «konten». Er ersetzt den Inhalt, die Namen und ihre Bedeutung bleiben. tests/kern/vertrag.test.js prüft beides.
//
//   who(request)                      wer fragt? Eine Person oder null
//   may(member, call)                 darf sie das? Wirft sonst den richtigen Fehler
//   count(limit, { connection, … })   zählt gegen eine Grenze aus x-limits. Wirft, wenn sie erreicht ist
//   audit(member, action, object, …)  ein Schritt fürs Protokoll. Gehört in dasselbe Bündel wie die Handlung selbst
//   isService(request)                der kleine Rechner für die Sicherung, mit eigenem Schlüssel
//
// Diese Fassung kennt nur Sitzungen, die schon in der Datenbank stehen. Anmelden kann sie niemanden. Sie genügt für Tests und den Laptop.

import { clock, db, hash, keyedHash, sameText, secret } from "../plattform/index.js";
import { LIMITS } from "../rahmen/aufrufe.js";
import { ApiError } from "../rahmen/fehler.js";
import { checkPuzzle, newPuzzle } from "./raetsel.js";

export const COOKIE = "__Host-openahv";
const FRESH = { minutes: -10 };

export function readCookie(request, name) {
  for (const entry of (request.headers.get("Cookie") ?? "").split(";")) {
    const [key, ...rest] = entry.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}

/**
 * Wer fragt? Null heisst: niemand ist angemeldet.
 * @param {Request} request
 * @returns {Promise<null | { id: string, role: "member" | "team", status: "active" | "blocked", verified: boolean, full: boolean, fresh: boolean, noFactor: boolean, session: string }>}
 *   full: Der zweite Faktor ist gezeigt. Sonst ist die Sitzung nur ein erster Schritt und darf nichts lesen
 *   fresh: gezeigt in den letzten zehn Minuten
 *   noFactor: Das Konto hat noch gar keinen Faktor
 */
export async function who(request) {
  const token = readCookie(request, COOKIE);
  if (!token) return null;
  const row = await db.one(
    `SELECT s.id AS session, s.factorAt, m.id, m.role, m.status,
            EXISTS (SELECT 1 FROM verification v WHERE v.member_id = m.id AND v.status = 'confirmed') AS verified,
            NOT EXISTS (SELECT 1 FROM auth_passkey p WHERE p.userId = m.id) AND NOT EXISTS (SELECT 1 FROM auth_totp t WHERE t.userId = m.id AND t.verified = 1) AS no_factor
     FROM auth_session s JOIN member m ON m.id = s.userId
     WHERE s.token = ? AND s.expiresAt > ?`,
    token,
    clock.now(),
  );
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    status: row.status,
    verified: row.verified === 1,
    full: row.factorAt !== null,
    fresh: row.factorAt !== null && row.factorAt > clock.plus(FRESH),
    noFactor: row.no_factor === 1,
    session: row.session,
  };
}

/**
 * Die einzige Stelle, die über Rechte entscheidet. Wirft einen ApiError oder gibt nichts zurück.
 * @param {Awaited<ReturnType<typeof who>>} member
 * @param {{ right: string, fresh?: boolean, whenBlocked?: boolean }} call ein Aufruf aus der Schnittstelle oder nur `{ right: "verified" }`
 */
export function may(member, { right, fresh = false, whenBlocked = false }) {
  if (right === "visitor") return;
  if (!member) throw new ApiError("not_signed_in");
  if (right !== "first_step" && !member.full) throw new ApiError("factor_missing");
  if (member.status === "blocked" && !whenBlocked) throw new ApiError("blocked");
  if (right === "verified" && !member.verified) throw new ApiError("not_verified");
  if (right === "team" && member.role !== "team") throw new ApiError("not_allowed");
  if (fresh && !member.fresh && !(right === "first_step" && member.noFactor)) throw new ApiError("fresh_factor_needed");
}

// Ein Fenster von zum Beispiel zehn Minuten beginnt immer zur vollen Zehnminute. Das genügt, und eine Zeile je Fenster reicht.
function windowOf(seconds) {
  const now = Date.parse(clock.now());
  const start = Math.floor(now / (seconds * 1000)) * seconds * 1000;
  return { period: new Date(start).toISOString().slice(0, 16), left: Math.ceil((start + seconds * 1000 - now) / 1000) };
}

/**
 * Zählt einmal gegen eine Grenze und wirft «too_many» oder «task_needed», wenn sie erreicht ist.
 * @param {string} limit Name aus x-limits
 * @param {{ connection?: string, member?: string | null, address?: string, code?: string, all?: boolean }} subject was gezählt wird.
 *   Regeln, zu denen nichts dasteht, gelten nicht. Eine Mail-Adresse wird nie so gespeichert, wie sie ist
 * @param {{ puzzle?: string | null }} [more] Lösung einer Rechenaufgabe, falls die Anfrage eine mitbringt
 */
export async function count(limit, subject, { puzzle = null } = {}) {
  if (!LIMITS[limit]) throw new TypeError(`Die Grenze ${limit} steht nicht in der Schnittstelle`);
  let wantsPuzzle = false;
  for (const [index, rule] of LIMITS[limit].rules.entries()) {
    const value = subject[rule.per];
    if (!value) continue;
    const who = rule.per === "all" ? "all" : (await keyedHash(`limit ${rule.per} ${clock.day()}`, String(value).toLowerCase())).slice(0, 32);
    const { period, left } = windowOf(rule.seconds);
    const used = await db.value(
      "INSERT INTO counter (name, period, value) VALUES (?, ?, 1) ON CONFLICT (name, period) DO UPDATE SET value = value + 1 RETURNING value",
      `${limit}:${index}:${who}`,
      period,
    );
    if (used <= rule.max) continue;
    if (rule.then === "puzzle") wantsPuzzle = true;
    else throw new ApiError("too_many", { retryAfter: left });
  }
  if (wantsPuzzle && !(await checkPuzzle(puzzle))) throw new ApiError("task_needed", { task: await newPuzzle() });
}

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
