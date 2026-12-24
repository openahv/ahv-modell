// VORLÄUFIG, gehört dem Baustein «konten» (129). Beantwortet nur, wer angemeldet ist, damit alle anderen gegen den Server auf dem Laptop bauen können.
// Was ein Baustein abgeben kann, steht in ../rahmen/bausteine.js.

import { compareLists } from "../kern/loeschliste.js";
import { db, task } from "../plattform/index.js";
import { noticesOf } from "../rahmen/bausteine.js";

/** Aufrufe aus der Schnittstelle. Der Name ist die operationId, die Funktion bekommt { path, query, body, member, … }. */
export const routes = {
  async getSession({ member, firstStep }) {
    const person = member ?? firstStep;
    if (!person) return { signed_in: false, stage: "none", needs: [], ends_at: null };
    const row = await db.one(
      "SELECT s.expiresAt AS ends_at, p.display_name AS name, p.handle FROM auth_session s JOIN profile p ON p.member_id = s.userId WHERE s.id = ?",
      person.session,
    );
    if (!member) return { signed_in: true, stage: "first_step", needs: [person.noFactor ? "set_up_factor" : "second_factor"], ends_at: row.ends_at };
    const { id, role, verified, status } = member;
    const can = status === "active" ? ["save", ...(verified ? ["share", "publish"] : []), ...(role === "team" ? ["moderate"] : [])] : [];
    return {
      signed_in: true,
      stage: "full",
      needs: [],
      ends_at: row.ends_at,
      member: { id, name: row.name, handle: row.handle, role, verified, can, notices: await noticesOf(id) },
    };
  },
};

task("loeschliste", "night", compareLists);
