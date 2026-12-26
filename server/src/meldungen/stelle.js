// Worum es in einer Meldung geht: ein Vorschlag, eine eigene Grafik, ein Vortrag, ein Entwurf hinter einem geheimen Link oder eine Person.
//
// Beim Eingang entsteht eine Kopie der gemeldeten Stelle. Sonst fehlte der Beleg, wenn jemand ändert oder löscht. Aus einem Entwurf kopiert der Server nur mit
// dem gültigen Link, und den Link selbst speichert er nie.

import { ABOUT_CONTENT } from "../../../web/static/js/plattform/hilfe/arten.js";
import { copyOf, profileCopy } from "../../../web/static/js/plattform/hilfe/beleg.js";
import { forOthers } from "../grafiken/oeffentlich.js";
import { displayNames } from "../konten/personen.js";
import { sharedDocument } from "../oeffentlich/link.js";
import { gateOf } from "../oeffentlich/sperre.js";
import { db } from "../plattform/index.js";

const ABOUT = /^(person|vorschlag|grafik|folien|entwurf):([^/]+)(?:\/([1-9]\d{0,5}))?$/;
const CONTENT = /^(vorschlag|grafik|folien|entwurf):/;
const NAME = { proposal: "vorschlag", chart: "grafik", deck: "folien" };

/**
 * Bei einer Person merkt sich der Server nur ihre zufällige Kennung, nie den Namen aus der Adresse. Löscht sie ihr Konto, verschwindet damit auch, was über sie
 * geschrieben steht, und niemand im Team entscheidet über sich selbst. Was es nicht gibt oder nicht öffentlich ist, bleibt ein Text ohne Bezug.
 * @returns {Promise<{ subject: string, group: string, document: string | null, number: number | null, person: string | null }>}
 *   group: woran der Fall sie wiedererkennt
 */
export async function aboutOf(subject, shareToken = null) {
  const nothing = { subject, group: subject, document: null, number: null, person: null };
  const [, what, name, number = null] = ABOUT.exec(subject) ?? [];
  if (!what) return nothing;
  if (what === "person") {
    const person = (await db.value("SELECT member_id FROM profile WHERE handle = ?1 OR link_code = ?1", name)) ?? null;
    return { ...nothing, subject: "person", group: person === null ? "" : `person:${person}`, person };
  }
  if (what === "entwurf") return { ...nothing, document: shareToken ? await sharedDocument(name, shareToken) : null };
  // Die Kennung allein bestimmt das Dokument. Nennt die Seite die falsche Art, hinge die Meldung sonst an nichts, und nach 24 Stunden geschähe nichts
  const row = await db.one(
    `SELECT d.id, d.kind, e.number FROM document d JOIN edition e ON e.document_id = d.id AND e.published_at IS NOT NULL
     WHERE d.code = ?1 AND e.number = coalesce(?2, d.public_edition)`,
    name,
    number === null ? null : Number(number),
  );
  if (!row) return nothing;
  const spot = `${NAME[row.kind]}:${name}/${row.number}`;
  return { ...nothing, subject: spot, group: spot, document: row.id, number: row.number };
}

/** Die Kopie der gemeldeten Stelle als Text, oder null. Nur bei Gründen, die einen Inhalt oder eine Person betreffen. */
export async function evidenceOf(kind, { document, number, person }) {
  if (!ABOUT_CONTENT.has(kind)) return null;
  if (person) {
    const row = await db.one("SELECT display_name, headline, speaks_for, about, website FROM profile WHERE member_id = ? AND visible = 1", person);
    return row && JSON.stringify(profileCopy(row));
  }
  if (!document) return null;
  if (number === null) {
    const row = await db.one("SELECT kind, title, draft FROM document WHERE id = ?", document);
    return JSON.stringify(copyOf({ title: row.title }, forOthers(row.kind, JSON.parse(row.draft))));
  }
  const row = await db.one("SELECT title, summary, author_name, content FROM edition WHERE document_id = ? AND number = ?", document, number);
  return JSON.stringify(copyOf({ name: row.author_name, title: row.title }, [row.summary, JSON.parse(row.content)]));
}

/** Die Kennung in «entwurf:K7M2QX», sonst null. */
export const draftIn = (subject) => /^entwurf:([^/]+)$/.exec(subject)?.[1] ?? null;
/** Die Nummer der Fassung steht in der Stelle: «vorschlag:K7M2QX/2». */
export const numberIn = (subject) => Number(/\/(\d+)$/.exec(subject)?.[1] ?? 0) || null;

/** Wer das Konto zuletzt gesperrt hat, wann und warum. Null, wenn das Protokoll davon nichts weiss. */
export async function lastBlockOf(person) {
  const last = await db.one(
    `SELECT action, actor_id AS by, at, reason FROM audit_log WHERE action IN ('account.block', 'account.unblock') AND object = 'konto:' || ? ORDER BY id DESC LIMIT 1`,
    person,
  );
  return last?.action === "account.block" ? last : null;
}

/** Beim Einspruch gegen eine Sperre geht es um das Konto. Ob auch das Profil verborgen ist, ist ein anderer Entscheid. */
async function accountOf(person) {
  const row = await db.one("SELECT m.status, p.display_name FROM member m JOIN profile p ON p.member_id = m.id WHERE m.id = ?", person);
  if (!row) return null;
  const isBlocked = row.status === "blocked";
  const reason = (isBlocked && (await lastBlockOf(person))?.reason) || null;
  return { kind: "person", ref: person, title: row.display_name, state: isBlocked ? "blocked" : "active", paused: false, rule: null, reason };
}

/**
 * Ein Entwurf hinter einem geheimen Link. Es geht nur um den Link: Er ist an («public»), vom Team oder vorläufig von der Seite abgeschaltet («hidden»), aus
 * («private»), oder der Entwurf liegt im Papierkorb («trash»). Den Entwurf selbst sieht das Team auch hier nicht.
 */
async function draftOf(code) {
  const link = await gateOf(code);
  if (!link) return null;
  const isClosed = link.closed_at !== null;
  return {
    kind: "draft",
    ref: code,
    title: "",
    state: isClosed ? "hidden" : link.open ? "public" : link.in_trash ? "trash" : "private",
    paused: link.closed_by === "system",
    rule: isClosed ? link.rule : null,
    reason: isClosed ? link.reason : null,
    author: { id: link.owner_id, name: (await displayNames([link.owner_id])).get(link.owner_id) ?? "" },
  };
}

/**
 * Worum es geht, für das Team: mit dem Stand von heute und dem Weg dorthin. ref ist die Fassung, über die sich entscheiden lässt.
 * paused: Die Seite hat es vorläufig verborgen, und noch kein Mensch hat entschieden. rule und reason: der Entscheid, der gerade gilt
 * @returns {Promise<null | { kind: "edition" | "draft" | "person", ref: string, title: string, state: string, paused: boolean, rule: string | null, reason: string | null,
 *   author?: { id: string, name: string } }>} author: nur beim Entwurf, denn dort nennt kein Titel und kein Link die Person
 */
export async function targetOf({ kind, document_id: document, about_id: person, subject }) {
  // Ist das Dokument endgültig gelöscht, trägt die Datenbank ein, wem es gehörte (document_gone). Um das Profil dieser Person geht es deshalb nicht
  if (document === null && CONTENT.test(subject)) return null;
  if (person && kind === "appeal" && subject === "konto") return accountOf(person);
  if (person) {
    const row = await db.one(
      "SELECT display_name, visible, hidden_at, hidden_by, hidden_rule, hidden_reason FROM profile WHERE member_id = ?",
      person,
    );
    if (!row) return null;
    const state = row.hidden_at !== null ? "hidden" : row.visible === 1 ? "public" : "private";
    return {
      kind: "person",
      ref: person,
      title: row.display_name,
      state,
      paused: row.hidden_by === "system",
      rule: row.hidden_rule,
      reason: row.hidden_reason,
    };
  }
  if (!document) return null;
  if (draftIn(subject)) return draftOf(draftIn(subject));
  const row = await db.one(
    `SELECT d.code, e.number, e.title, e.state, e.decided_by, e.withdrawn_at, e.reason_code, e.reason FROM document d JOIN edition e ON e.document_id = d.id
     WHERE d.id = ?1 AND iif(?2 IS NULL, e.published_at IS NOT NULL, e.number = ?2) ORDER BY e.withdrawn_at IS NULL DESC, e.number DESC LIMIT 1`,
    document,
    kind === "appeal" ? numberIn(subject) : null, // ein Einspruch gilt genau dieser Fassung, auch wenn sie nie erschien
  );
  if (!row) return null;
  const isHidden = row.state === "hidden";
  return {
    kind: "edition",
    ref: `${row.code}/${row.number}`,
    title: row.title,
    state: isHidden ? "hidden" : row.withdrawn_at === null ? row.state : "withdrawn",
    paused: isHidden && row.decided_by === "system",
    rule: row.reason_code,
    reason: row.reason,
  };
}

/** Dasselbe für einen ganzen Fall. Weiss die erste Meldung nicht, worum es geht, weiss es vielleicht eine andere. */
export async function targetAmong(rows) {
  const places = new Map(rows.map((row) => [`${row.about_id} ${row.document_id} ${row.subject}`, row]));
  for (const row of places.values()) {
    const target = await targetOf(row);
    if (target !== null) return target;
  }
  return null;
}

/** Gab es das Gemeldete, und ist es heute endgültig gelöscht? Nur fragen, wenn targetOf() nichts findet. */
export const wasDeleted = ({ document_id: document, about_id: person, person_gone: gone, evidence }) =>
  document !== null || person !== null || gone === 2 || evidence !== null;
