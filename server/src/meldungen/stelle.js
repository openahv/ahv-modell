// Worum es in einer Meldung geht: ein Vorschlag, eine eigene Grafik, ein Vortrag, ein Entwurf hinter einem geheimen Link oder eine Person.
//
// Beim Eingang entsteht eine Kopie der gemeldeten Stelle. Sonst fehlte der Beleg, wenn jemand ändert oder löscht. Aus einem Entwurf kopiert der Server nur mit
// dem gültigen Link, und den Link selbst speichert er nie.

import { ABOUT_CONTENT } from "../../../web/static/js/plattform/hilfe/arten.js";
import { forOthers } from "../grafiken/oeffentlich.js";
import { db } from "../plattform/index.js";

const ABOUT = /^(person|vorschlag|grafik|folien|entwurf):([^/]+)(?:\/([1-9]\d{0,5}))?$/;
const KIND = { vorschlag: "proposal", grafik: "chart", folien: "deck" };
const NAME = Object.fromEntries(Object.entries(KIND).map(([name, kind]) => [kind, name]));
const LONGEST = 20_000; // Zeichen, wie in der Datenbank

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
  if (what === "entwurf") {
    const known = "SELECT id FROM document WHERE code = ? AND share_token = ? AND hidden_at IS NULL AND deleted_at IS NULL";
    return { ...nothing, document: shareToken ? await db.value(known, name, shareToken) : null };
  }
  const row = await db.one(
    `SELECT d.id, e.number FROM document d JOIN edition e ON e.document_id = d.id AND e.published_at IS NOT NULL
     WHERE d.code = ?1 AND d.kind = ?2 AND e.number = coalesce(?3, d.public_edition)`,
    name,
    KIND[what],
    number === null ? null : Number(number),
  );
  return row ? { ...nothing, subject: `${what}:${name}/${row.number}`, document: row.id, number: row.number } : nothing;
}

/** Alle Sätze in einem Inhalt, jeder einmal. Kennungen und Einstellungen sind keine. */
function sentencesIn(value) {
  if (typeof value === "string") return value.includes(" ") ? [value] : [];
  return value !== null && typeof value === "object" ? Object.values(value).flatMap(sentencesIn) : [];
}
function copyOf(parts, content) {
  const text = [...new Set(sentencesIn(content))].join("\n");
  for (let most = LONGEST; ; most -= 1000) {
    const copy = JSON.stringify({ ...parts, text: text.slice(0, most) });
    if (copy.length <= LONGEST) return copy;
  }
}

/** Die Kopie der gemeldeten Stelle als Text, oder null. Nur bei Gründen, die einen Inhalt oder eine Person betreffen. */
export async function evidenceOf(kind, { document, number, person }) {
  if (!ABOUT_CONTENT.has(kind)) return null;
  if (person) {
    const row = await db.one("SELECT display_name, headline, speaks_for, about, website FROM profile WHERE member_id = ? AND visible = 1", person);
    return row && copyOf({ name: row.display_name, title: row.headline }, [row.speaks_for, row.about, row.website && ` ${row.website}`]);
  }
  if (!document) return null;
  if (number === null) {
    const row = await db.one("SELECT kind, title, draft FROM document WHERE id = ?", document);
    return copyOf({ title: row.title }, forOthers(row.kind, JSON.parse(row.draft)));
  }
  const row = await db.one("SELECT title, summary, author_name, content FROM edition WHERE document_id = ? AND number = ?", document, number);
  return copyOf({ name: row.author_name, title: row.title }, [row.summary, JSON.parse(row.content)]);
}

/**
 * Worum es geht, für das Team: mit dem Stand von heute und dem Weg dorthin. ref ist die Fassung, über die sich entscheiden lässt.
 * paused: Die Seite hat es vorläufig verborgen, und noch kein Mensch hat entschieden
 * @returns {Promise<null | { kind: "edition" | "draft" | "person", ref: string, title: string, state: string, paused: boolean }>}
 */
export async function targetOf({ document_id: document, about_id: person, subject }) {
  if (person) {
    const row = await db.one("SELECT display_name, visible, hidden_at, hidden_by FROM profile WHERE member_id = ?", person);
    if (!row) return null;
    const state = row.hidden_at !== null ? "hidden" : row.visible === 1 ? "public" : "private";
    return { kind: "person", ref: person, title: row.display_name, state, paused: row.hidden_by === "system" };
  }
  if (!document) return null;
  if (subject.startsWith("entwurf:")) return { kind: "draft", ref: subject.slice("entwurf:".length), title: "", state: "private", paused: false };
  const row = await db.one(
    `SELECT d.code, e.number, e.title, e.state, e.decided_by, e.withdrawn_at FROM document d JOIN edition e ON e.document_id = d.id AND e.published_at IS NOT NULL
     WHERE d.id = ? ORDER BY e.withdrawn_at IS NULL DESC, e.number DESC LIMIT 1`,
    document,
  );
  if (!row) return null;
  const isHidden = row.state === "hidden";
  return {
    kind: "edition",
    ref: `${row.code}/${row.number}`,
    title: row.title,
    state: isHidden ? "hidden" : row.withdrawn_at === null ? row.state : "withdrawn",
    paused: isHidden && row.decided_by === "system",
  };
}

/** So heisst eine Art von Dokument in einer Stelle, zum Beispiel «vorschlag». */
export const nameOfKind = (kind) => NAME[kind];
