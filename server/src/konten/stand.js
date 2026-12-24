// Was die Oberfläche über die Anmeldung erfährt (Form Session), und die Antwort nach jedem Schritt beim Anmelden.

import { personOf } from "../kern/rechte.js";
import { sessionCookie } from "../kern/sitzung.js";
import { db } from "../plattform/index.js";
import { reply } from "../rahmen/antwort.js";
import { noticesOf } from "../rahmen/bausteine.js";
import { deviceOf } from "./geraet.js";

export const NOBODY = { signed_in: false, stage: "none", needs: [], ends_at: null };

/** Woran sich ein Hinweis wiedererkennen lässt. */
export const noticeKey = ({ kind, code = "" }) => `${kind} ${code}`;

/** Was darf die Person? Die Oberfläche fragt nur diese Liste und entscheidet nie selbst. */
function abilities({ status, verified, role }) {
  if (status !== "active") return [];
  return ["save", ...(verified ? ["share", "publish"] : []), ...(role === "team" ? ["moderate"] : [])];
}

/** @param {Awaited<ReturnType<typeof personOf>>} person ganz angemeldet oder erst im ersten Schritt */
export async function stateOf(person) {
  if (!person) return NOBODY;
  const row = await db.one(
    `SELECT s.expiresAt AS ends_at, p.display_name AS name, p.handle, m.notice_seen
     FROM auth_session s JOIN profile p ON p.member_id = s.userId JOIN member m ON m.id = s.userId WHERE s.id = ?`,
    person.session,
  );
  if (!row) return NOBODY; // eben beendet, zum Beispiel vom Team
  if (!person.full)
    return { signed_in: true, stage: "first_step", needs: [person.noFactor ? "set_up_factor" : "second_factor"], ends_at: row.ends_at };
  const { id, role, verified } = person;
  const seen = JSON.parse(row.notice_seen);
  const notices = (await noticesOf(id)).filter((notice) => !seen[noticeKey(notice)]);
  return {
    signed_in: true,
    stage: "full",
    needs: [],
    ends_at: row.ends_at,
    member: { id, name: row.name, handle: row.handle, role, verified, can: abilities(person), notices },
  };
}

/**
 * Die Antwort mit dem Cookie einer neuen Sitzung.
 * @param {{ token: string }} session
 * @param {{ ownDevice: boolean, cookies?: string[], status?: number, body?: object }} more body: statt der Form Session
 */
export async function withSession({ token }, { ownDevice, cookies = [], status = 200, body = null }) {
  return reply(status, body ?? (await stateOf(await personOf(token))), { cookies: [await sessionCookie(token, { ownDevice }), ...cookies] });
}

/** Das Gerät dieser Anfrage in Worten. */
export const deviceFrom = (header) => deviceOf(header("User-Agent"));

/** Eine Antwort eines Geräts nach WebAuthn hat immer diese Form. Alles andere sieht die Bibliothek gar nicht erst. */
export function looksLikePasskey(answer) {
  const text = (value) => typeof value === "string" && value.length > 0 && value.length < 20_000;
  const inner = answer?.response;
  return (
    text(answer?.id) &&
    text(answer.rawId) &&
    answer.type === "public-key" &&
    typeof inner === "object" &&
    inner !== null &&
    text(inner.clientDataJSON) &&
    (text(inner.attestationObject) || (text(inner.authenticatorData) && text(inner.signature)))
  );
}
