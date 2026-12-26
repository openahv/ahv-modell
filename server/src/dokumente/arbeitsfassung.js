// Die Arbeitsfassung eines Dokuments, für andere Bausteine: einreichen und teilen (131), Notizen daran hängen, Folien prüfen (132).

import { checkChart, checkDeck } from "../grafiken/pruefen.js";
import { db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { problemInProposal } from "./vorschlag.js";

/**
 * Die Arbeitsfassung eines Dokuments, zum Einreichen und Teilen. Wem es gehört, prüft der Aufrufer am Feld ownerId.
 *
 * «Seit der letzten Fassung geändert» vergleicht Zeichen für Zeichen (Sicht own_document). Eine Fassung legt den Inhalt darum genau so ab, wie er hier
 * herauskommt: `JSON.stringify(draft.content)`.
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

const MOST_LETTERS = 200_000; // wie in der Datenbank

/**
 * Prüft den Inhalt vor dem Speichern und vor dem Einreichen. Wirft «invalid» mit dem Feld, zum Beispiel «draft.steps.0.title», oder «too_large».
 * @param {"proposal" | "chart" | "deck"} kind
 */
export function checkContent(kind, content) {
  if ([...JSON.stringify(content)].length > MOST_LETTERS) throw new ApiError("too_large", { field: "draft" });
  if (kind === "chart") return checkChart(content);
  if (kind === "deck") return checkDeck(content);
  const field = problemInProposal(content);
  if (field) throw new ApiError("invalid", { field: `draft.${field}` });
}
