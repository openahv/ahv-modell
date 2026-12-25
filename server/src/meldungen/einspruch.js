// Der Einspruch: Wer mit einem Entscheid des Teams nicht einverstanden ist, sagt es sechs Monate lang mit dem eigenen Konto. Danach entscheidet ein anderer
// Mensch, das erzwingt die Datenbank (ticket.not_by). Gegen das vorläufige Verbergen braucht es keinen, darüber entscheidet ohnehin noch jemand.

import { OBJECT } from "../oeffentlich/fassungen.js";
import { clock, db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

const SPOT = /^(vorschlag|grafik|folien):([^/]+)\/([1-9]\d{0,5})$/;
const KIND = { vorschlag: "proposal", grafik: "chart", folien: "deck" };

const againstEdition = (what, code, number, member) =>
  db.one(
    `SELECT d.id AS document, e.decided_by AS by, e.decided_at AS at FROM edition e JOIN document d ON d.id = e.document_id
     WHERE d.code = ? AND d.kind = ? AND e.number = ? AND d.owner_id = ? AND e.state IN ('rejected', 'hidden')`,
    code,
    KIND[what],
    number,
    member.id,
  );
/** Das Profil ist verborgen, oder die Bestätigung ist abgelehnt oder entzogen. Es zählt, was jetzt gilt. */
const againstPerson = (member) =>
  db.one(
    `SELECT hidden_by AS by, hidden_at AS at FROM profile WHERE member_id = ?1 AND hidden_at IS NOT NULL
     UNION ALL SELECT * FROM (SELECT decided_by, decided_at FROM verification WHERE member_id = ?1 AND status IN ('revoked', 'rejected')
       AND NOT EXISTS (SELECT 1 FROM verification v WHERE v.member_id = ?1 AND v.status = 'confirmed') ORDER BY decided_at DESC LIMIT 1) LIMIT 1`,
    member.id,
  );

/**
 * Wogegen sich ein Einspruch richtet, in der Form von aboutOf(). Wirft, wenn es keinen solchen Entscheid gibt oder er zu lange her ist.
 * @param {string} subject «vorschlag:K7M2QX/2» oder «person» für das eigene Profil
 * @returns {Promise<{ subject: string, group: string, document: string | null, number: number | null, person: string | null, not_by: string }>}
 */
export async function appealAgainst(subject, member) {
  if (!member) throw new ApiError("not_signed_in");
  const [, what, code, number] = SPOT.exec(subject) ?? [];
  const found = what ? await againstEdition(what, code, Number(number), member) : subject === "person" ? await againstPerson(member) : null;
  if (!found) throw new ApiError("not_found");
  if (found.by === "system" || clock.plus(OBJECT, found.at) <= clock.now()) throw new ApiError("conflict");
  return what
    ? { subject, group: subject, document: found.document, number: Number(number), person: null, not_by: found.by }
    : { subject, group: `person:${member.id}`, document: null, number: null, person: member.id, not_by: found.by };
}
