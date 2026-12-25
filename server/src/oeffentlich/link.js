// Der geheime Link zur Arbeitsfassung, für Vorschläge, Grafiken und Vorträge gleich.
//
// Von selbst zu geht er beim Zurückziehen, beim Widerruf der Einwilligung und im Papierkorb (Datenbank), bei einem gesperrten Konto (Sicht shared_draft) und
// wenn das Team wegen einer Regel ablehnt oder verbirgt. Dann merkt sich die Datenbank diesen Stand (link_bar), und dafür gibt es keinen Link mehr. Wer
// Wörter oder Zahlen ändert, darf wieder einen erstellen. Der Vergleich läuft auch bei jedem Lesen, sonst käme der alte Text durch Zurückändern wieder hervor.

import { RULES } from "../../../web/static/js/plattform/verwaltung/regeln.js";
import { forOthers } from "../grafiken/oeffentlich.js";
import { audit } from "../kern/index.js";
import { rememberGone } from "../kern/loeschliste.js";
import { clock, db, queueMail } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { OBJECT } from "./fassungen.js";
import { basisOf } from "./grundlage.js";

// Ein Komma, ein Abstand oder grosse Buchstaben machen aus demselben Text keinen anderen
const bare = (_name, value) => (typeof value === "string" ? value.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "") : value);
/** Prüfwert über das, was andere hinter dem Link sähen. */
const sealOf = ({ kind, title, draft }) => basisOf(JSON.parse(JSON.stringify([title, forOthers(kind, JSON.parse(draft))], bare)));

/** Der Eintrag, der diesen Stand sperrt, oder null. Er gilt für alles, was der Person gehört. Sonst genügte eine Kopie in einem neuen Dokument. */
async function barOn(row) {
  const bars = await db.all(
    `SELECT b.seal, b.rule, b.reason FROM link_bar b JOIN document o ON o.id = b.document_id
     WHERE o.owner_id = (SELECT owner_id FROM document WHERE id = ?) ORDER BY b.at DESC`,
    row.id,
  );
  if (!bars.length) return null; // fast immer
  const seal = await sealOf(row);
  return bars.find((one) => one.seal === seal) ?? null;
}

/** Was hinter diesem geheimen Link steht, als Zeile aus shared_draft. Null, wenn er nicht oder nicht mehr gilt. */
export async function draftBehind(token) {
  const row = await db.one("SELECT * FROM shared_draft WHERE share_token = ?", token);
  if (!row || row.verified_to <= clock.now() || (await barOn(row))) return null;
  return row;
}

/** Die Kennung des Dokuments, wenn dieser Link zu diesem Code gehört und gerade etwas zeigt. Sonst null. */
export async function sharedDocument(code, token) {
  const row = await draftBehind(token);
  return row?.code === code ? row.id : null;
}

/**
 * Wie es um den Link steht, für die Person selbst.
 * @returns {Promise<{ state: "off" | "open" | "paused" | "barred" | "closed", named: boolean, rule: string | null, reason: string | null, can_object_until?: string }>}
 *   paused: vorläufig verborgen, der Link zeigt gerade nichts. barred: Dieser Stand verletzt eine Regel. closed: Das Team hat ihn nach einer Meldung
 *   abgeschaltet (sperre.js), für jeden Stand, bis es ihn wieder zulässt. Dagegen geht ein Einspruch bis can_object_until
 *   named: ob der Name dabeisteht. Nach einem Widerruf fehlt er, bis die Person wieder einwilligt
 */
export async function linkOf(id) {
  const row = await db.one("SELECT d.*, s.is_paused, s.is_named FROM document d JOIN link_state s ON s.document_id = d.id WHERE d.id = ?", id);
  const named = row.is_named === 1;
  const gate = await db.one("SELECT closed_at, closed_by, rule, reason FROM link_gate WHERE document_id = ?", id);
  if (gate && gate.closed_by !== "system")
    return { state: "closed", named, rule: gate.rule, reason: gate.reason, can_object_until: clock.plus(OBJECT, gate.closed_at) };
  const bar = await barOn(row);
  const state = bar ? "barred" : gate || row.is_paused ? "paused" : row.share_token === null ? "off" : "open";
  return { state, named, rule: bar?.rule ?? null, reason: bar?.reason ?? null };
}

/** Zeigt der Link zu diesem Code gerade jemandem etwas? */
export async function isLinkOpen(code) {
  const token = await db.value("SELECT share_token FROM document WHERE code = ?", code);
  return Boolean(token) && (await draftBehind(token)) !== null;
}

/**
 * Schritte für die Datenbank: Der Link ist zu, und für diese Stände gibt es keinen neuen. Der heutige Entwurf gehört immer dazu, denn ändern soll ihn die
 * Person, nachdem sie die Regel kennt.
 * @param {{ kind: string, title: string, draft: string }[]} rows
 */
async function barSteps(id, rows, { because, rule, reason = null, at }) {
  const draft = await db.one("SELECT kind, title, draft FROM document WHERE id = ?", id);
  const seals = new Set(await Promise.all([...rows, draft].map(sealOf)));
  return [
    ["UPDATE document SET share_token = NULL WHERE id = ?", id],
    ...[...seals].map((seal) => [
      `INSERT INTO link_bar (document_id, seal, because, rule, reason, at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (document_id, seal, because) DO UPDATE SET rule = excluded.rule, reason = excluded.reason, at = excluded.at`,
      id,
      seal,
      because,
      rule,
      reason,
      at,
    ]),
  ];
}

/**
 * Schritte, wenn ein Mensch im Team eine Fassung ablehnt oder alles verbirgt. Nur bei einer Regel aus /regeln. Aus einem anderen Grund abgelehnt, bleibt der
 * Link offen, denn die Person arbeitet daran weiter.
 * @param {"rejected" | "hidden"} because
 */
export async function closeWith(edition, because, rule, at) {
  if (!RULES.includes(rule)) return [];
  const rows =
    because === "rejected"
      ? [{ ...edition, draft: edition.content }]
      : await db.all(
          `SELECT d.kind, e.title, e.content AS draft FROM edition e JOIN document d ON d.id = e.document_id
           WHERE d.id = ? AND (e.state = 'public' OR (e.state = 'hidden' AND e.decided_by = 'system'))`,
          edition.document_id,
        );
  return barSteps(edition.document_id, rows, { because, rule, at });
}

/** Schritt, wenn das Team wieder zeigt, was es verborgen hatte. */
export const openAfterShow = (id) => ["DELETE FROM link_bar WHERE document_id = ? AND because = 'hidden'", id];

/** Schritt, wenn das Team genau diesen Stand doch freigibt, zum Beispiel nach einem Einspruch. */
export const openAfterApproval = async ({ kind, title, content, owner_id }) => [
  "DELETE FROM link_bar WHERE seal = ? AND document_id IN (SELECT id FROM document WHERE owner_id = ?)",
  await sealOf({ kind, title, draft: content }),
  owner_id,
];

/**
 * Das Team schliesst den Link zu einem gemeldeten Entwurf. Den heutigen Entwurf sieht es dabei nicht, es kennt nur die Kopie aus der Meldung. Es geht auch,
 * wenn die Person den Link inzwischen selbst abgeschaltet hat, sonst schaltete sie ihn danach einfach wieder ein.
 * @param {string} code Kennung des Dokuments
 * @param {{ rule: string, reason?: string }} decision reason: ein Satz an die Person, er steht am Arbeitsplatz und nie in der Mail
 * @param {{ id: string }} by
 */
export async function closeLink(code, { rule, reason = "" }, by) {
  if (!RULES.includes(rule)) throw new ApiError("invalid", { field: "rule" });
  const row = await db.one("SELECT * FROM document WHERE code = ? AND deleted_at IS NULL", code);
  if (!row) throw new ApiError("not_found");
  if (row.owner_id === by.id) throw new ApiError("not_allowed");
  if (await barOn(row)) throw new ApiError("conflict");
  await db.batch([
    audit(by, "draft.close", `entwurf:${code}`, rule),
    ...(await barSteps(row.id, [], { because: "draft", rule, reason: reason.trim() || null, at: clock.now() })),
    queueMail("link_closed", { member: row.owner_id }, { code, kind: row.kind, rule }),
  ]);
  // Spielt jemand eine ältere Sicherung zurück, fehlt der Eintrag darin. Dann bleibt der Link zu, bis das Team wieder etwas freigibt
  await rememberGone(row.id, "hidden");
}

/** Alles, was zu geschlossenen Links einer Person gespeichert ist, für «Meine Daten». Der Prüfwert sagt niemandem etwas. */
export const closedLinksOf = (memberId) =>
  db.all(
    `SELECT d.code, b.because, b.rule, b.reason, b.at FROM link_bar b JOIN document d ON d.id = b.document_id WHERE d.owner_id = ?1
     UNION SELECT d.code, iif(g.closed_by = 'system', 'paused', 'reported'), g.rule, g.reason, g.closed_at FROM link_gate g
       JOIN document d ON d.id = g.document_id WHERE d.owner_id = ?1 ORDER BY 5, 1`,
    memberId,
  );
