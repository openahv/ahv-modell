// Fassungen aus der Sicht der Person, der sie gehören, und jeder Entscheid des Teams darüber. Was öffentlich werden darf, erzwingt die Datenbank
// (migrations/0301_fassungen.sql). Hier steht, was davon die Person vorher und nachher erfährt.

import { forOthers } from "../grafiken/oeffentlich.js";
import { authorDetails } from "../konten/personen.js";
import { sameNumbers, siteModel, todaysFingerprints } from "../ergebnisse/staende.js";
import { urgentOpen } from "../meldungen/offen.js";
import { clock, db } from "../plattform/index.js";
import { shiftedByHolidays } from "../verwaltung/einstellungen.js";
import { basisOf, inputOf } from "./grundlage.js";
import { placesOfNew } from "./reihe.js";

export { decideEdition } from "./entscheide.js";

/** So lange braucht das Team höchstens für eine Antwort, ausser es hat Ferien. Es schaut zweimal in der Woche in den Eingang. */
export const ANSWER = { days: 4 };
/** So lange ist ein Einspruch möglich: sechs Monate. */
export const OBJECT = { days: 183 };

const stateOf = (row) => (row.withdrawn_at !== null ? "withdrawn" : row.state);

/** Eine Zeile aus `ROWS` in der Form Edition. */
function editionView(row, { shift, place }) {
  const state = stateOf(row);
  const isWaiting = state === "waiting";
  const [card, now] = [row.card, row.card_now].map((text) => JSON.parse(text ?? "null"));
  // Vorläufig verborgen hat die Seite selbst, dagegen braucht es keinen Einspruch. Danach entscheidet immer ein Mensch.
  const isRefused = ["rejected", "hidden"].includes(row.state);
  return {
    number: row.number,
    state,
    title: row.title,
    summary: row.summary,
    change_note: row.change_note,
    submitted_at: row.submitted_at,
    published_at: row.published_at,
    ended_at: row.withdrawn_at ?? (isRefused ? row.decided_at : null),
    answer_by: isWaiting && place === null ? shift(clock.plus(ANSWER, row.submitted_at)) : null,
    ...(isWaiting && place !== null ? { place } : {}),
    reason_code: row.reason_code,
    reason: row.reason,
    can_object_until: isRefused && row.decided_by !== "system" ? clock.plus(OBJECT, row.decided_at) : null,
    card,
    card_now: card && now && !sameNumbers(card, now) ? now : null,
  };
}

// card: das Ergebnis, mit dem sie erschien. Dieselbe Regel steht als FIRST in ergebnisse/staende.js
const ROWS = `SELECT e.*, d.owner_id,
    (SELECT card FROM edition_result r WHERE r.document_id = e.document_id AND r.number = e.number AND r.computed_at <= e.published_at
       ORDER BY r.computed_at DESC, r.rowid DESC LIMIT 1) AS card,
    (SELECT card FROM edition_result r WHERE r.document_id = e.document_id AND r.number = e.number AND r.model_fingerprint = ? AND e.published_at IS NOT NULL) AS card_now
  FROM edition e JOIN document d ON d.id = e.document_id`;

/** Alle Fassungen eines eigenen Dokuments, die neuste zuerst, Form Edition. card_now steht nur da, wenn das Modell seither etwas anderes ergibt. */
export async function editionsOf(documentId) {
  const model = await siteModel();
  const rows = await db.all([ROWS, "WHERE e.document_id = ? ORDER BY e.number DESC"].join(" "), model.fingerprint, documentId);
  if (!rows.some((row) => stateOf(row) === "waiting")) return rows.map((row) => editionView(row, { shift: null, place: null }));
  const [shift, placeOf] = await Promise.all([shiftedByHolidays(), placesOfNew()]);
  const place = await placeOf(rows[0].owner_id);
  return rows.map((row) => editionView(row, { shift, place }));
}

/**
 * Warum eine Fassung auf das Team wartet. Leer heisst, sie erscheint sofort. Die Datenbank prüft dasselbe nochmals (edition_needs_approval).
 * @param {{ id: string, owner_id: string, public_edition: number | null }} document
 * @param {{ title: string, basis: string, name: string, headline: string, speaksFor: string }} wanted wie die Fassung würde
 */
export async function reasonsToWait(document, wanted) {
  const reasons = [];
  const last =
    document.public_edition && (await db.one("SELECT * FROM edition WHERE document_id = ? AND number = ?", document.id, document.public_edition));
  if (last) {
    if (last.title !== wanted.title) reasons.push("title");
    if (last.author_name !== wanted.name || last.author_headline !== wanted.headline || last.author_speaks_for !== wanted.speaksFor)
      reasons.push("person");
    if (last.basis !== wanted.basis) reasons.push("numbers");
  }
  const refused = await db.value(
    `SELECT 1 FROM edition x WHERE x.document_id = ? AND (x.state = 'hidden' OR (x.withdrawn_at IS NOT NULL AND x.published_at IS NOT NULL)
       OR (x.state = 'rejected' AND (? IS NULL OR x.number > ? OR x.decided_at >= ?))) LIMIT 1`,
    document.id,
    last?.number ?? null,
    last?.number ?? null,
    last?.published_at ?? null,
  );
  if (refused) reasons.push("after_decision");
  else if (!last) reasons.push("new");
  if (await urgentOpen({ document: document.id, member: document.owner_id })) reasons.push("open_report");
  return reasons;
}

/**
 * Was beim Einreichen geschähe, damit die Person es vorher weiss. Für wen sie sprechen will, sagt sie erst dort, hier gilt dasselbe wie beim letzten Mal.
 * @returns {Promise<{ waits: boolean, because: string[], answer_by: string | null, place?: number }>}
 */
export async function nextEdition(documentId) {
  const document = await db.one("SELECT * FROM document WHERE id = ?", documentId);
  if (!document) return { waits: true, because: ["new"], answer_by: null };
  const spoke = await db.value("SELECT author_speaks_for FROM edition WHERE document_id = ? ORDER BY number DESC LIMIT 1", documentId);
  const [author, content] = [await authorDetails(document.owner_id), forOthers(document.kind, JSON.parse(document.draft))];
  const because = await reasonsToWait(document, {
    title: document.title,
    basis: await basisOf(inputOf(document.kind, content, content.summary ?? "")),
    name: author?.name ?? "",
    headline: author?.headline ?? "",
    speaksFor: spoke ? (author?.speaksFor ?? "") : "",
  });
  const waits = because.length > 0;
  const [shift, placeOf] = waits ? await Promise.all([shiftedByHolidays(), placesOfNew()]) : [];
  const place = waits ? await placeOf(document.owner_id) : null;
  if (place !== null) return { waits, because, answer_by: null, place };
  return { waits, because, answer_by: waits ? shift(clock.plus(ANSWER)) : null };
}

/**
 * Welche dieser Vorträge sich seit der neusten Fassung wirklich geändert haben. Die Datenbank vergleicht Zeichen für Zeichen (own_document), und in einer Fassung
 * fehlen die privaten Notizen. Ein Vortrag mit Notizen hiesse sonst immer «seither geändert».
 * @param {string[]} ids
 * @returns {Promise<Set<string>>}
 */
export async function changedDecks(ids) {
  if (!ids.length) return new Set();
  const rows = await db.all(
    `SELECT d.id, d.title, d.draft, e.title AS edition_title, e.content FROM document d JOIN edition e ON e.document_id = d.id
     WHERE d.kind = 'deck' AND d.id IN (SELECT value FROM json_each(?)) AND e.number = (SELECT max(x.number) FROM edition x WHERE x.document_id = d.id)`,
    JSON.stringify(ids),
  );
  const isSame = (row) => row.title === row.edition_title && JSON.stringify(forOthers("deck", JSON.parse(row.draft))) === row.content;
  return new Set(rows.filter((row) => !isSame(row)).map(({ id }) => id));
}

/** Wie viele öffentliche Fassungen mit dem heutigen Modell noch nicht gerechnet sind. Die Verwaltung zeigt es. */
export async function waitingResults() {
  return db.value(
    `SELECT count(*) FROM edition e JOIN document d ON d.id = e.document_id WHERE e.state = 'public' AND e.withdrawn_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM edition_result r WHERE r.document_id = e.document_id AND r.number = e.number AND r.model_fingerprint = CASE d.kind WHEN 'proposal' THEN ? ELSE ? END)`,
    ...(await todaysFingerprints()),
  );
}
