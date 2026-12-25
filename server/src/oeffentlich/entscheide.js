// Was das Team über eine Fassung entscheidet. Jeder Entscheid gilt ganz oder gar nicht, steht im Protokoll, und die Person erfährt davon per Mail.
// Über Eigenes entscheidet niemand. Ins Protokoll kommt nur die Regel oder, wo es keine braucht, ein fester Satz. Der Satz an die Person steht bei der Fassung und verschwindet mit ihr.

import { siteModel } from "../ergebnisse/staende.js";
import { audit } from "../kern/index.js";
import { forgetGone, rememberGone } from "../kern/loeschliste.js";
import { clock, db, queueMail } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { openAppeal, reasonFor } from "../verwaltung/gruende.js";
import { closeWith, openAfterApproval, openAfterShow } from "./link.js";
import { placesOfNew } from "./reihe.js";

const OBJECT = { proposal: "vorschlag", chart: "grafik", deck: "folien" };
/** So heisst eine Fassung im Protokoll: «vorschlag:K7M2QX/2». */
export const objectOf = ({ code, kind, number }) => `${OBJECT[kind]}:${code}/${number}`;

/**
 * Führt einen Entscheid aus, wenn noch gilt, was beim Nachsehen galt. Sonst bleibt der Zeitpunkt im Protokoll leer. Das nimmt die Datenbank nicht an, und
 * das ganze Bündel fällt dahin.
 */
async function decideOn(edition, action, { by, reason }, steps) {
  const [, at, ...rest] = audit(by, `edition.${action}`, objectOf(edition), reason);
  try {
    await db.batch([
      [
        `INSERT INTO audit_log (at, actor_id, action, object, reason) VALUES (CASE WHEN EXISTS (
           SELECT 1 FROM edition WHERE document_id = ? AND number = ? AND state = ? AND withdrawn_at IS ? AND decided_by IS ?) THEN ? END, ?, ?, ?, ?)`,
        edition.document_id,
        edition.number,
        edition.state,
        edition.withdrawn_at,
        edition.decided_by,
        at,
        ...rest,
      ],
      ...steps,
    ]);
  } catch (error) {
    if (error.detail === "audit_log.at") throw new ApiError("conflict");
    if (error.detail?.startsWith("edition: Person oder Organisation")) throw new ApiError("not_verified");
    throw error;
  }
}

const tell = (template, { owner_id, code, kind, number }, more = {}) => queueMail(template, { member: owner_id }, { code, kind, number, ...more });
const decided = (by) => [by === "system" ? "system" : by.id, clock.now()];

/** Der Grund bei allem, wozu es keine Regel braucht. */
const whyFor = async (action, { document_id: document, author_name: name }, { reason: own }) =>
  reasonFor(`edition.${action}`, { own, names: [name], appeal: action === "show" ? await openAppeal({ document }) : null });

function needsRule({ rule }) {
  if (!rule) throw new ApiError("invalid", { field: "rule" });
  return rule;
}
function needsState(edition, state) {
  if (edition.state !== state || (state === "waiting" && edition.withdrawn_at !== null)) throw new ApiError("conflict");
}

const DECISIONS = {
  /** Gibt frei. Das geht erst mit einem Ergebnis des heutigen Modells, und neue Personen kommen in der Reihenfolge des Einreichens. */
  async approve(edition, decision, by) {
    needsState(edition, "waiting");
    const model = await siteModel(edition.kind);
    const [document_id, number] = [edition.document_id, edition.number];
    if (
      !(await db.value(
        "SELECT 1 FROM edition_result WHERE document_id = ? AND number = ? AND model_fingerprint = ?",
        document_id,
        number,
        model.fingerprint,
      ))
    )
      throw new ApiError("result_missing");
    if ((await (await placesOfNew())(edition.owner_id)) !== null) throw new ApiError("too_many");
    const [id, now] = decided(by);
    await decideOn(edition, "approve", { by, reason: await whyFor("approve", edition, decision) }, [
      [
        "UPDATE edition SET state = 'public', published_at = ?, decided_by = ?, decided_at = ? WHERE document_id = ? AND number = ?",
        now,
        id,
        now,
        document_id,
        number,
      ],
      await openAfterApproval(edition),
      tell("edition_approved", edition),
    ]);
    // Was früher verborgen war, ist mit der neuen Fassung nicht wieder da, aber das Dokument ist es (document.hidden_at)
    if (!(await db.value("SELECT 1 FROM edition WHERE document_id = ? AND state = 'hidden'", document_id))) await forgetGone(document_id, "hidden");
  },

  async reject(edition, decision, by) {
    needsState(edition, "waiting");
    const rule = needsRule(decision);
    const [id, now] = decided(by);
    await decideOn(edition, "reject", { by, reason: rule }, [
      [
        "UPDATE edition SET state = 'rejected', decided_by = ?, decided_at = ?, reason_code = ?, reason = ? WHERE document_id = ? AND number = ?",
        id,
        now,
        rule,
        decision.reason?.trim() || null,
        edition.document_id,
        edition.number,
      ],
      ...(await closeWith(edition, "rejected", rule, now)),
      tell("edition_rejected", edition, { rule }),
    ]);
  },

  /**
   * Verbirgt alle erschienenen Fassungen zusammen, das tut die Datenbank. «system» heisst: vorläufig. Ein Mensch macht daraus einen richtigen Entscheid, mit
   * Regel und Einspruch. Was ein Mensch verborgen hat, entscheidet hier niemand neu.
   */
  async hide(edition, decision, by) {
    const isPaused = edition.state === "hidden" && edition.decided_by === "system" && by !== "system";
    if (!isPaused) needsState(edition, "public");
    const rule = needsRule(decision);
    const [id, now] = decided(by);
    const values = [id, now, rule, decision.reason?.trim() || null, edition.document_id];
    await decideOn(edition, "hide", { by, reason: rule }, [
      [
        `UPDATE edition SET state = 'hidden', decided_by = ?, decided_at = ?, reason_code = ?, reason = ?
         WHERE document_id = ? AND number = (SELECT max(number) FROM edition WHERE document_id = ? AND state = 'public')`,
        ...values,
        edition.document_id,
      ],
      ...(by === "system"
        ? []
        : [
            [
              `UPDATE edition SET decided_by = ?, decided_at = ?, reason_code = ?, reason = ?
               WHERE document_id = ? AND state = 'hidden' AND decided_by = 'system'`,
              ...values,
            ],
            ...(await closeWith(edition, "hidden", rule, now)),
          ]),
      by === "system" ? tell("edition_paused", edition) : tell("edition_hidden", edition, { rule }),
    ]);
    await rememberGone(edition.document_id, "hidden");
  },

  /** Zeigt alles Verborgene wieder. Hat die Person es inzwischen zurückgezogen, bleibt es mit dem Vermerk stehen. */
  async show(edition, decision, by) {
    needsState(edition, "hidden");
    await decideOn(edition, "show", { by, reason: await whyFor("show", edition, decision) }, [
      [
        "UPDATE edition SET state = 'public', decided_by = ?, decided_at = ?, reason_code = NULL, reason = NULL WHERE document_id = ? AND state = 'hidden'",
        ...decided(by),
        edition.document_id,
      ],
      openAfterShow(edition.document_id),
      tell("edition_shown", edition),
    ]);
    await forgetGone(edition.document_id, "hidden");
  },

  /** Setzt die Stellungnahme einer betroffenen Person unter den Vorschlag. Ein leerer Text nimmt sie weg. */
  async statement(edition, { statement, reason }, by) {
    if (edition.published_at === null) throw new ApiError("conflict");
    const [text, name] = [statement?.text?.trim() ?? "", statement?.by?.trim() ?? ""];
    if (text && !name) throw new ApiError("invalid", { field: "statement.by" });
    const action = text ? "statement" : "statement_gone";
    await decideOn(edition, action, { by, reason: await whyFor(action, edition, { reason }) }, [
      text
        ? [
            `INSERT INTO statement (document_id, body, by_name, set_at) VALUES (?, ?, ?, ?)
             ON CONFLICT (document_id) DO UPDATE SET body = excluded.body, by_name = excluded.by_name, set_at = excluded.set_at`,
            edition.document_id,
            text,
            name,
            clock.now(),
          ]
        : ["DELETE FROM statement WHERE document_id = ?", edition.document_id],
    ]);
  },

  /** Die Nachkontrolle ist gemacht: Nur der Text war neu, und die Fassung ist ohne Freigabe erschienen. */
  async text_ok(edition, decision, by) {
    needsState(edition, "public");
    if (edition.decided_by !== null || edition.reviewed_at !== null) throw new ApiError("conflict");
    await decideOn(edition, "text_ok", { by, reason: await whyFor("text_ok", edition, decision) }, [
      ["UPDATE edition SET reviewed_at = ? WHERE document_id = ? AND number = ?", clock.now(), edition.document_id, edition.number],
    ]);
  },
};

/** Eine Fassung mit ihrem Dokument, egal in welchem Zustand. Nur für das Team. */
export const editionAt = (code, number) =>
  db.one(
    `SELECT e.*, d.code, d.kind, d.owner_id, d.public_edition FROM edition e JOIN document d ON d.id = e.document_id
     WHERE d.code = ? AND e.number = ? AND d.deleted_at IS NULL`,
    code,
    number,
  );

/**
 * Jeder Entscheid des Teams über eine Fassung: freigeben, ablehnen, verbergen, zeigen, Nachkontrolle, Stellungnahme. Schreibt ins Protokoll und
 * in die Löschliste. Gilt der Entscheid schon, kommt «conflict».
 * @param {string} code Kennung des Dokuments
 * @param {number} number Nummer der Fassung
 * @param {object} decision Form Decision
 * @param {{ id: string } | "system"} by «system» darf nur vorläufig verbergen
 */
export async function decideEdition(code, number, decision, by) {
  if (!Object.hasOwn(DECISIONS, decision.decision)) throw new ApiError("invalid", { field: "decision" });
  if (by === "system" && decision.decision !== "hide") throw new ApiError("not_allowed");
  const edition = await editionAt(code, number);
  if (!edition) throw new ApiError("not_found");
  if (by !== "system" && edition.owner_id === by.id) throw new ApiError("not_allowed");
  await DECISIONS[decision.decision](edition, decision, by);
}
