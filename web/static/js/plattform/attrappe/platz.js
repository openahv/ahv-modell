// Nachgestellt: der Platz eines Kontos. Gehört 130. Dieselben Regeln wie in server/src/dokumente/platz.js und server/migrations/0203_platz.sql, nur rechnet
// die Vorschau jedes Mal alles zusammen.

import { Refusal } from "../attrappe.js";
import { SPACE } from "./aufrufe.js";

const encoder = new TextEncoder();
/** Kilobytes, aufgerundet. Was kein Text ist, zählt als JSON. */
export const kilobytes = (...parts) => {
  const texts = parts.map((part) => (part === null ? "" : typeof part === "string" ? part : JSON.stringify(part)));
  return Math.ceil(texts.reduce((sum, text) => sum + encoder.encode(text).length, 0) / 1024);
};
export const sizeOfNote = (note) =>
  note ? kilobytes(note.anchor, note.anchor_detail, note.anchor_label, note.body, note.seen, note.model.version, note.model.commit) : 0;

const AIR = 0.1;
const sum = (list, size) => list.reduce((total, one) => total + size(one), 0);

/**
 * Macht Platz für etwas Neues: Alte Stände ohne Namen fallen weg, jene aus dem Papierkorb voran. Genügt das nicht, bleibt alles, und es gibt ein Nein.
 * @param {{ must: number, extra?: number, current?: string | null }} size must braucht es, extra wäre schön
 * @returns {boolean} Hat auch `extra` Platz?
 */
export function makeRoom(state, member, { must, extra = 0, current = null }) {
  const documents = state.documents.filter(({ owner }) => owner === member.id);
  const used =
    sum(documents, ({ title, draft, snapshots = [] }) => kilobytes(title, draft) + sum(snapshots, ({ content }) => kilobytes(content))) +
    sum(
      state.notes.filter(({ owner }) => owner === member.id),
      sizeOfNote,
    );
  const free = (member.verified ? SPACE.confirmed : SPACE.new) - used;
  if (must + extra <= Math.max(0, free)) return true;
  const spare = documents
    .flatMap((document) => (document.snapshots ?? []).map((state, index) => ({ document, state, isKept: document.id === current && index === 0 })))
    .filter(({ state, isKept }) => state.name === "" && !isKept)
    .sort(
      (a, b) => Number(b.document.deleted_at !== null) - Number(a.document.deleted_at !== null) || (a.state.created_at < b.state.created_at ? -1 : 1),
    );
  const most = free + sum(spare, ({ state }) => kilobytes(state.content));
  if (must > 0 && most < must) throw new Refusal("too_large", { field: "space" });
  const hasExtra = most >= must + extra;
  let missing = must + (hasExtra ? extra : 0) - free;
  if (missing > 0) missing += Math.ceil((free + used) * AIR);
  for (const { document, state } of spare) {
    if (missing <= 0) break;
    document.snapshots = document.snapshots.filter((one) => one !== state);
    missing -= kilobytes(state.content);
  }
  return hasExtra;
}
