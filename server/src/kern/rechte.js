// Wer fragt, und was darf die Person? Nur hier steht, wer was darf. Alle anderen rufen may() auf oder verlassen sich auf die Verteilung, die es tut.

import { clock } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { readSession, tokenOf } from "./sitzung.js";

const FRESH = { minutes: 10 };

/** Bis wann ein eben gezeigter Faktor als frisch gilt. */
export const freshUntil = (factorAt) => clock.plus(FRESH, factorAt);

/**
 * Wer gehört zu dieser Sitzung? Null heisst: niemand ist angemeldet.
 * @param {string | null} token
 * @returns {Promise<null | { id: string, role: "member" | "team", status: "active" | "blocked", verified: boolean, full: boolean, fresh: boolean, noFactor: boolean, session: string }>}
 *   full: Der zweite Faktor ist gezeigt. Sonst ist die Sitzung nur ein erster Schritt und darf nichts lesen
 *   fresh: gezeigt in den letzten zehn Minuten
 *   noFactor: Das Konto hat noch gar keinen Faktor
 */
export async function personOf(token) {
  const row = await readSession(token);
  if (!row) return null;
  return {
    id: row.id,
    role: row.role,
    status: row.status,
    verified: row.verified === 1,
    full: row.factorAt !== null,
    fresh: row.factorAt !== null && freshUntil(row.factorAt) > clock.now(),
    noFactor: row.no_factor === 1,
    session: row.session,
  };
}

/** Wer fragt? @param {Request} request */
export const who = async (request) => personOf(await tokenOf(request));

/**
 * Darf die Person das? Wirft einen ApiError oder gibt nichts zurück.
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
