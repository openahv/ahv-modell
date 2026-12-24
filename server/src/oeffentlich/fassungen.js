// VORLÄUFIG, gehört dem Baustein «oeffentlich». Namen und Bedeutung bleiben.

import { db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { urgentOpen } from "../meldungen/offen.js";

const stateOf = (row) => (row.withdrawn_at !== null ? "withdrawn" : row.state);

/** Alle Fassungen eines eigenen Dokuments, die neuste zuerst, Form Edition. card_now steht nur da, wenn das Modell seither etwas anderes ergibt. */
export async function editionsOf(documentId) {
  const rows = await db.all(
    `SELECT e.*, (SELECT card FROM edition_result r WHERE r.document_id = e.document_id AND r.number = e.number ORDER BY computed_at LIMIT 1) AS card
     FROM edition e WHERE e.document_id = ? ORDER BY e.number DESC`,
    documentId,
  );
  return rows.map((row) => ({
    number: row.number,
    state: stateOf(row),
    title: row.title,
    summary: row.summary,
    change_note: row.change_note,
    submitted_at: row.submitted_at,
    published_at: row.published_at,
    ended_at: row.withdrawn_at ?? (["rejected", "hidden"].includes(row.state) ? row.decided_at : null),
    answer_by: null,
    reason_code: row.reason_code,
    reason: row.reason,
    can_object_until: null,
    card: row.card === null ? null : JSON.parse(row.card),
    card_now: null,
  }));
}

/**
 * Was beim Einreichen geschähe, damit die Person es vorher weiss.
 * @returns {Promise<{ waits: boolean, because: string[], answer_by: string | null }>}
 */
export async function nextEdition(documentId) {
  const document = await db.one("SELECT owner_id, public_edition FROM document WHERE id = ?", documentId);
  const because = [];
  if (document?.public_edition == null) because.push("new");
  if (document && (await urgentOpen({ document: documentId, member: document.owner_id }))) because.push("open_report");
  return { waits: because.length > 0, because, answer_by: null };
}

/** Wie viele öffentliche Fassungen mit dem heutigen Modell noch nicht gerechnet sind. Die Verwaltung zeigt es. */
export const waitingResults = async () => 0;

/**
 * Jeder Entscheid des Teams über eine Fassung: freigeben, ablehnen, verbergen, zeigen, Nachkontrolle, Stellungnahme. Schreibt ins Protokoll und
 * in die Löschliste.
 * @param {string} code Kennung des Dokuments
 * @param {number} number Nummer der Fassung
 * @param {object} decision Form Decision
 * @param {{ id: string } | "system"} by «system» darf nur vorläufig verbergen
 */
export async function decideEdition(code, number, decision, by) {
  throw new ApiError("unavailable", {
    headers: { "X-Kommt-Noch": `decideEdition ${decision.decision} ${code}/${number} ${by === "system" ? "system" : "team"}` },
  });
}
