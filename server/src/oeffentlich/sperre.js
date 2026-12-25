// Der geheime Link zu einem gemeldeten Entwurf: abschalten, wieder zulassen, und wie es um ihn steht (Abnahme 2, Fund 2-F1). Eine Zeile in link_gate heisst:
// Das Team oder vorläufig die Seite hat ihn abgeschaltet. Sie gilt für das ganze Dokument, denn sonst genügte ein geänderter Buchstabe. Der Schlüssel am
// Dokument bleibt stehen, darum geht nach dem Zulassen derselbe Link wieder. Die Arbeit der Person rührt hier nichts an.

import { audit } from "../kern/index.js";
import { clock, db, queueMail } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

const OPEN = "SELECT share_token FROM shared_draft WHERE code = ?";
const find = (code) =>
  db.one(
    `SELECT d.id, d.owner_id, g.closed_at, g.closed_by, g.rule, g.reason FROM document d LEFT JOIN link_gate g ON g.document_id = d.id
     WHERE d.code = ? AND d.deleted_at IS NULL`,
    code,
  );

/** Die Kennung des Dokuments, wenn dieser Link zu diesem Code gehört und gerade etwas zeigt. Sonst null. */
export async function sharedDocument(code, token) {
  return (await db.value(OPEN, code)) === token ? ((await find(code))?.id ?? null) : null;
}

/** @returns {Promise<{ open: boolean, closed_by: string | null, closed_at: string | null, rule: string | null, reason: string | null, owner_id: string } | null>} */
export async function gateOf(code) {
  const row = await find(code);
  if (!row) return null;
  const { closed_by, closed_at, rule, reason, owner_id } = row;
  return { open: (await db.value(OPEN, code)) !== null, closed_by, closed_at, rule, reason, owner_id };
}

/**
 * Schaltet ihn ab. «system» heisst: vorläufig. Ein Mensch macht daraus einen richtigen Entscheid, was ein Mensch entschied, bleibt. Das geht auch, wenn die
 * Person den Link inzwischen selbst ausgeschaltet hat. Sonst schaltete sie ihn danach einfach wieder ein.
 * @param {{ rule: string, reason?: string }} decision reason: ein Satz an die Person. Er steht nie im Protokoll und nie in der Mail
 */
export async function closeLink(code, { rule, reason }, by) {
  if (!rule) throw new ApiError("invalid", { field: "rule" });
  const row = await find(code);
  if (!row) throw new ApiError("not_found");
  if (row.owner_id === by.id) throw new ApiError("not_allowed");
  const id = by === "system" ? "system" : by.id;
  if (row.closed_at !== null && (id === "system" || row.closed_by !== "system")) throw new ApiError("conflict");
  await db.batch([
    [
      `INSERT INTO link_gate (document_id, closed_at, closed_by, rule, reason) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (document_id) DO UPDATE SET closed_at = excluded.closed_at, closed_by = excluded.closed_by, rule = excluded.rule, reason = excluded.reason`,
      row.id,
      clock.now(),
      id,
      rule,
      reason?.trim() || null,
    ],
    audit(by, "draft.close", `entwurf:${code}`, rule),
    id === "system"
      ? queueMail("link_paused", { member: row.owner_id }, { code })
      : queueMail("link_gated", { member: row.owner_id }, { code, rule }),
  ]);
}

/** Lässt ihn wieder zu. */
export async function openLink(code, by) {
  const row = await find(code);
  if (!row) throw new ApiError("not_found");
  if (row.owner_id === by.id) throw new ApiError("not_allowed");
  if (row.closed_at === null) throw new ApiError("conflict");
  await db.batch([
    ["DELETE FROM link_gate WHERE document_id = ?", row.id],
    audit(by, "draft.open", `entwurf:${code}`),
    queueMail("link_reopened", { member: row.owner_id }, { code }),
  ]);
}
