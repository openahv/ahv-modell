// Der Platz eines Kontos: Arbeitsfassungen, Papierkorb, Verlauf und Notizen zusammen. Die Datenbank führt ihn selbst nach und sagt «voll», wie viele
// Anfragen auch zugleich kommen (migrations/0203_platz.sql). Darum fragt beim Speichern niemand vorher, und es kostet nichts.
//
// Erst wenn sie Nein sagt, wird aufgeräumt: Alte Stände ohne Namen fallen weg, jene aus dem Papierkorb voran, und es geht nochmals, alles in einem Bündel.
// Genügt auch das nicht, bleibt der Verlauf ganz, und die Person erfährt, dass ihr Konto voll ist. Ihr Text liegt dann noch in ihrem Browser.

import { db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

const encoder = new TextEncoder();
/** Kilobytes wie in der Datenbank: Bytes, nicht Zeichen, und aufgerundet. */
export const kilobytes = (...texts) => Math.ceil(texts.reduce((sum, text) => sum + encoder.encode(text ?? "").length, 0) / 1024);

const AIR = 0.1; // so viel vom Platz wird beim Aufräumen zusätzlich frei. Sonst käme es beim nächsten Speichern gleich wieder dazu
const ROUNDS = 3; // so oft geht es von vorn, falls eine andere Anfrage derselben Person den Platz inzwischen nahm
/** Gilt noch der Stand, auf dem die Änderung beruht? Für `still`. */
export const stillAt = (id, revision) => ["(SELECT 1 FROM document WHERE id = ? AND revision = ? AND deleted_at IS NULL)", id, revision];
const isFull = (error) => error.kind === "rule" && error.detail === "space: Konto voll";

/**
 * In dieser Reihenfolge fallen Stände weg. Benannte nie. Zuerst jene, die am selben Tag noch einen jüngeren haben, die ältesten voran. Von jedem Tag bleibt
 * so der letzte. Danach die ältesten Tage.
 * @template {{ document_id?: string, name: string, created_at: string }} State
 * @param {State[]} states der neuste zuerst, auch von mehreren Dokumenten
 * @returns {State[]}
 */
export function inOrder(states) {
  const days = new Set();
  const last = new Set();
  for (const state of states) {
    const day = `${state.document_id ?? ""} ${state.created_at.slice(0, 10)}`;
    if (!days.has(day)) last.add(state);
    days.add(day);
  }
  const oldest = states.filter(({ name }) => name === "").reverse();
  return [...oldest.filter((state) => !last.has(state)), ...oldest.filter((state) => last.has(state))];
}

/**
 * Welche Stände fallen weg, damit alles Platz hat?
 * @returns {Promise<null | { steps: object[], hasExtra: boolean }>} null, wenn auch ohne sie nicht genug frei wird
 */
async function planFor(ownerId, { must, extra, current, still }) {
  const { used, allowed } = await db.one("SELECT used, allowed FROM own_space WHERE owner_id = ?", ownerId);
  const states = await db.all(
    `SELECT s.document_id, s.revision, s.name, s.created_at, s.kb, d.deleted_at IS NOT NULL AS is_trashed
     FROM document d JOIN document_snapshot s ON s.document_id = d.id WHERE d.owner_id = ? ORDER BY s.created_at DESC, s.document_id, s.revision DESC`,
    ownerId,
  );
  // Der jüngste Stand des Dokuments, um das es geht, bleibt. Vielleicht hat ihn der Browser eben erst festgehalten, weil er gleich ersetzt, was gilt.
  const newest = states.find((state) => state.document_id === current);
  const order = inOrder(states.filter((state) => state !== newest)).sort((a, b) => b.is_trashed - a.is_trashed);
  const most = allowed - used + order.reduce((sum, { kb }) => sum + kb, 0);
  if (must > 0 && most < must) return null;
  const hasExtra = most >= must + extra;
  let missing = must + (hasExtra ? extra : 0) - (allowed - used) + Math.ceil(allowed * AIR);
  const gone = [];
  for (const { document_id, revision, kb } of order) {
    if (missing <= 0) break;
    gone.push([document_id, revision]);
    missing -= kb;
  }
  const [condition, ...values] = still;
  return {
    hasExtra,
    steps: [
      gone.length > 0 && [
        [
          "DELETE FROM document_snapshot WHERE name = '' AND (document_id, revision) IN",
          "(SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?)) AND EXISTS",
          condition,
        ].join(" "),
        JSON.stringify(gone),
        ...values,
      ],
    ],
  };
}

/**
 * Schreibt etwas, das Platz braucht.
 * @template T
 * @param {string} ownerId
 * @param {{ must: () => number, extra?: () => number, current?: string | null, still?: [string, ...any[]] }} size Kilobytes, gefragt erst, wenn es eng
 *   wird. must: Das braucht es. extra: Das wäre schön, zum Beispiel der bisherige Stand für den Verlauf. current: das Dokument, um das es geht.
 *   still: eine Frage in Klammern mit ihren Werten. Findet sie nichts mehr, war ein anderes Gerät schneller, und nichts fällt weg
 * @param {(room: { steps: object[], hasExtra: boolean }) => Promise<T>} write schreibt in einem Bündel. `steps` gehören an seinen Anfang
 * @returns {Promise<T>}
 */
export async function withRoom(ownerId, { must, extra = () => 0, current = null, still = ["(SELECT 1)"] }, write) {
  let room = { steps: [], hasExtra: true };
  for (let round = 0; room !== null && round <= ROUNDS; round += 1) {
    try {
      return await write(room);
    } catch (error) {
      if (!isFull(error)) throw error;
    }
    room = await planFor(ownerId, { must: must(), extra: extra(), current, still });
  }
  throw new ApiError("too_large", { field: "space" });
}

/**
 * Stellt alle nachgeführten Zahlen richtig. Im Betrieb stimmen sie, nach dem Zurückspielen einer Kopie vielleicht nicht: Sie entsteht, während Menschen
 * schreiben. Mehr als erlaubt trägt die Aufgabe nie ein, sonst sagte die Datenbank auch hier Nein.
 */
export const recount = () =>
  db.batch([
    ["INSERT INTO space (owner_id) SELECT id FROM member WHERE id NOT IN (SELECT owner_id FROM space)"],
    [
      `UPDATE space SET used = counted.used, notes = counted.notes
       FROM (SELECT c.owner_id, min(c.used, o.allowed) AS used, min(c.notes, o.most_notes) AS notes FROM counted_space c JOIN own_space o USING (owner_id)) AS counted
       WHERE counted.owner_id = space.owner_id AND (counted.used <> space.used OR counted.notes <> space.notes)`,
    ],
  ]);
