// Der geheime Link zu einem gemeldeten Entwurf: abschalten, wieder zulassen, und wie es um ihn steht (Abnahme 2, Fund 2-F1). Eine Zeile in link_gate heisst:
// Das Team oder vorläufig die Seite hat ihn abgeschaltet. Sie gilt für das ganze Dokument, denn sonst genügte ein geänderter Buchstabe. Der Schlüssel am
// Dokument bleibt stehen, darum geht nach dem Zulassen derselbe Link wieder. Die Arbeit der Person rührt hier nichts an.

import { audit } from "../kern/index.js";
import { forgetGone, rememberGone } from "../kern/loeschliste.js";
import { displayNames } from "../konten/personen.js";
import { clock, db, queueMail } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { openAppeal, reasonFor } from "../verwaltung/gruende.js";
import { isLinkOpen } from "./link.js";

// Auch im Papierkorb. Sonst legte die Person den Entwurf hinein, bis der Fall zu ist, und holte ihn danach mit einem neuen Link zurück
const find = (code) =>
  db.one(
    `SELECT d.id, d.owner_id, d.deleted_at, g.closed_at, g.closed_by, g.rule, g.reason FROM document d LEFT JOIN link_gate g ON g.document_id = d.id
     WHERE d.code = ?`,
    code,
  );

/**
 * Wie es um den Link steht, für das Team. open: Er zeigt gerade etwas. closed_* nur, wenn ihn jemand nach einer Meldung abgeschaltet hat.
 * in_trash: Der Entwurf liegt im Papierkorb. Holt ihn die Person zurück, kann sie wieder einen Link erstellen, ausser er ist abgeschaltet.
 * @returns {Promise<{ open: boolean, in_trash: boolean, closed_by: string | null, closed_at: string | null, rule: string | null, reason: string | null, owner_id: string } | null>}
 */
export async function gateOf(code) {
  const row = await find(code);
  if (!row) return null;
  const { closed_by, closed_at, rule, reason, owner_id } = row;
  return { open: await isLinkOpen(code), in_trash: row.deleted_at !== null, closed_by, closed_at, rule, reason, owner_id };
}

/** Führt es aus, wenn noch gilt, was beim Nachsehen galt. Sonst bleibt der Zeitpunkt im Protokoll leer, und das nimmt die Datenbank nicht an. */
async function decideOn(row, [, at, ...rest], steps) {
  const entry = `INSERT INTO audit_log (at, actor_id, action, object, reason) SELECT CASE WHEN g.closed_at IS ? THEN ? END, ?, ?, ?, ? FROM document d
    LEFT JOIN link_gate g ON g.document_id = d.id WHERE d.id = ?`;
  try {
    await db.batch([[entry, row.closed_at, at, ...rest, row.id], ...steps]);
  } catch (error) {
    if (error.detail === "audit_log.at") throw new ApiError("conflict");
    throw error;
  }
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
  await decideOn(row, audit(by, "draft.close", `entwurf:${code}`, rule), [
    [
      `INSERT INTO link_gate (document_id, closed_at, closed_by, rule, reason) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (document_id) DO UPDATE SET closed_at = excluded.closed_at, closed_by = excluded.closed_by, rule = excluded.rule, reason = excluded.reason`,
      row.id,
      clock.now(),
      id,
      rule,
      reason?.trim() || null,
    ],
    id === "system"
      ? queueMail("link_paused", { member: row.owner_id }, { code })
      : queueMail("link_gated", { member: row.owner_id }, { code, rule }),
  ]);
  // Spielt jemand eine ältere Sicherung zurück, fehlt die Zeile darin. Mit diesem Eintrag bleibt der Link auch dann zu
  await rememberGone(row.id, "link_closed");
}

/** Lässt ihn wieder zu. @param {{ reason?: string }} [decision] reason: ein eigener Satz fürs Protokoll */
export async function openLink(code, by, { reason: own } = {}) {
  const row = await find(code);
  if (!row) throw new ApiError("not_found");
  if (row.owner_id === by.id) throw new ApiError("not_allowed");
  if (row.closed_at === null) throw new ApiError("conflict");
  const names = [...(await displayNames([row.owner_id])).values()];
  const reason = reasonFor("draft.open", { own, names, appeal: await openAppeal({ document: row.id, isDraft: true }) });
  await decideOn(row, audit(by, "draft.open", `entwurf:${code}`, reason), [
    ["DELETE FROM link_gate WHERE document_id = ?", row.id],
    queueMail("link_reopened", { member: row.owner_id }, { code }),
  ]);
  await forgetGone(row.id, "link_closed");
}
