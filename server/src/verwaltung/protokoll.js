// Das Protokoll aller Handlungen des Teams. Gespeichert sind nur Kennungen. Die Namen liest der Server erst beim Anzeigen nach, darum steht dort, wie jemand
// heute heisst, und nach dem Löschen des Kontos kein Name mehr.

import { displayNames } from "../konten/personen.js";
import { db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

const PAGE = 50;
const ACTORS = { system: "", befehl: "Befehl auf dem Server" };
const personIn = (object) => /^konto:(.+)$/.exec(object)?.[1] ?? null;

export async function getAuditLog({ query }) {
  const before = query.cursor === undefined ? Number.MAX_SAFE_INTEGER : Number(/^\d{1,15}$/.exec(query.cursor)?.[0] ?? Number.NaN);
  if (Number.isNaN(before)) throw new ApiError("invalid", { field: "cursor" });
  const rows = await db.all("SELECT id, at, actor_id, action, object, reason FROM audit_log WHERE id < ? ORDER BY id DESC LIMIT ?", before, PAGE + 1);
  const shown = rows.slice(0, PAGE);
  const names = await displayNames(new Set(shown.flatMap(({ actor_id, object }) => [actor_id, personIn(object)]).filter(Boolean)));
  const items = shown.map(({ at, actor_id, action, object, reason }) => ({
    at,
    actor: ACTORS[actor_id] ?? names.get(actor_id) ?? "früher im Team",
    action,
    object,
    about: personIn(object) && (names.get(personIn(object)) ?? "Konto gelöscht"),
    reason,
  }));
  return { items, next: rows.length > PAGE ? String(shown.at(-1).id) : null };
}
