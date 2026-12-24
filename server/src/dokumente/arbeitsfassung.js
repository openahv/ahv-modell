// VORLÄUFIG, gehört dem Baustein «dokumente». Namen und Bedeutung bleiben.

import { checkChart, checkDeck } from "../grafiken/pruefen.js";
import { db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

/**
 * Die Arbeitsfassung eines Dokuments, zum Einreichen und Teilen. Wem es gehört, prüft der Aufrufer am Feld ownerId.
 * @returns {Promise<null | { id: string, code: string, kind: "proposal" | "chart" | "deck", ownerId: string, title: string, content: object, revision: number, shareToken: string | null }>}
 */
export async function draftOf(documentId) {
  const row = await db.one("SELECT * FROM document WHERE id = ? AND deleted_at IS NULL", documentId);
  return (
    row && {
      id: row.id,
      code: row.code,
      kind: row.kind,
      ownerId: row.owner_id,
      title: row.title,
      content: JSON.parse(row.draft),
      revision: row.revision,
      shareToken: row.share_token,
    }
  );
}

/** Wem gehört das Dokument? Null, wenn es keines gibt. Für Bausteine, die nur prüfen müssen, ob jemand darf. */
export const ownerOf = (documentId) => db.value("SELECT owner_id FROM document WHERE id = ? AND deleted_at IS NULL", documentId);

/** Prüft den Inhalt vor dem Speichern und vor dem Einreichen. Wirft «invalid» mit dem Feld. */
export function checkContent(kind, content) {
  if (kind === "chart") checkChart(content);
  else if (kind === "deck") checkDeck(content);
  else if (!Number.isInteger(content?.format)) throw new ApiError("invalid", { field: "draft.format" });
}
