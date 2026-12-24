// Der Verlauf einer Arbeitsfassung. Der Browser speichert alle zehn Sekunden, das wären 360 Stände in der Stunde. Hinein kommt darum nur der Stand, der
// gerade ersetzt wird, und nur, wenn der letzte im Verlauf mindestens zehn Minuten alt ist. So liegt auch der Schluss jeder Arbeitssitzung darin, denn
// die nächste beginnt später. Wer einen Stand sicher behalten will, gibt ihm einen Namen.

import { clock, db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

const APART = { minutes: -10 };
const sizeOf = (text) => [...text].length; // Zeichen, wie die Datenbank zählt
/** states: Stände je Dokument, named: davon höchstens mit Namen, size: Zeichen aller Stände zusammen. Ein Vorschlag braucht 5000 bis 30 000. */
export const MOST = { states: 40, named: 20, size: 1_000_000 };

/** Liegt der letzte Stand im Verlauf so weit zurück, dass der nächste hinein soll? */
export const isDue = (keptAt) => keptAt === null || keptAt <= clock.plus(APART);

const statesOf = (documentId) =>
  db.all(
    "SELECT revision, name, created_at, length(content) AS size FROM document_snapshot WHERE document_id = ? ORDER BY revision DESC",
    documentId,
  );

/**
 * Welche Stände wegfallen, bis Platz genug ist. Benannte nie. Zuerst jene, die am selben Tag noch einen jüngeren haben, die ältesten voran. Von jedem Tag
 * bleibt so der letzte. Reicht das nicht, die ältesten Tage.
 * @param {{ revision: number, name: string, created_at: string, size: number }[]} states der neuste zuerst
 * @returns {number[]}
 */
export function surplus(states) {
  const days = new Set();
  const last = new Set();
  for (const { revision, created_at } of states) {
    const day = created_at.slice(0, 10);
    if (!days.has(day)) last.add(revision);
    days.add(day);
  }
  const oldest = states.filter(({ name }) => name === "").reverse();
  const order = [...oldest.filter(({ revision }) => !last.has(revision)), ...oldest.filter(({ revision }) => last.has(revision))];
  let [count, size] = [states.length, states.reduce((sum, state) => sum + state.size, 0)];
  const gone = [];
  while (order.length && (count > MOST.states || size > MOST.size)) {
    const state = order.shift();
    gone.push(state.revision);
    count -= 1;
    size -= state.size;
  }
  return gone;
}

// Benannte bleiben, bis jemand den Namen wegnimmt. Darum haben sie eine eigene Grenze, sonst fände bald kein neuer Stand mehr Platz.
function checkNames(others, size) {
  const named = others.filter(({ name }) => name !== "");
  if (named.length >= MOST.named || named.reduce((sum, state) => sum + state.size, size) > MOST.size)
    throw new ApiError("invalid", { field: "name" });
}

/**
 * Die Schritte, die den jetzigen Stand in den Verlauf legen. Gehören vor den Schritt, der ihn ersetzt, ins selbe Bündel. War ein anderes Gerät schneller,
 * tun sie nichts. Liegt der Stand schon dort, behält er seinen Namen.
 * @param {{ id: string, owner_id: string, revision: number, draft: string, updated_at: string }} document
 * @param {{ name?: string, aside?: string | null }} [more] aside: noch ein Stand, der nie gegolten hat, als Text. Er bekommt die nächste Nummer
 */
export async function keepSteps({ id, owner_id, revision, draft, updated_at }, { name = "", aside = null } = {}) {
  const others = (await statesOf(id)).filter((state) => state.revision !== revision);
  if (name) checkNames(others, sizeOf(draft));
  const added = [{ revision, name, created_at: updated_at, content: draft }];
  if (aside !== null) added.unshift({ revision: revision + 1, name: "", created_at: clock.now(), content: aside });
  const states = [...added.map(({ content, ...state }) => ({ ...state, size: sizeOf(content) })), ...others];
  const gone = surplus(states).filter((number) => !added.some((state) => state.revision === number));
  const still = "FROM document WHERE id = ? AND owner_id = ? AND revision = ? AND deleted_at IS NULL";
  return [
    ...added.map((state) => [
      [
        "INSERT INTO document_snapshot (document_id, revision, name, content, created_at) SELECT id, ?, ?, ?, ?",
        still,
        "ON CONFLICT DO NOTHING",
      ].join(" "),
      state.revision,
      state.name,
      state.content,
      state.created_at,
      id,
      owner_id,
      revision,
    ]),
    gone.length > 0 && [
      `DELETE FROM document_snapshot WHERE document_id = ?1 AND name = '' AND revision IN (SELECT value FROM json_each(?2))
         AND EXISTS (SELECT 1 FROM document WHERE id = ?1 AND revision = ?3)`,
      id,
      JSON.stringify(gone),
      revision,
    ],
  ];
}

export const listOf = async (documentId) => (await statesOf(documentId)).map(({ revision, name, created_at }) => ({ revision, name, created_at }));

export const contentOf = (documentId, revision) =>
  db.value("SELECT content FROM document_snapshot WHERE document_id = ? AND revision = ?", documentId, revision);

/**
 * Gibt einem Stand einen Namen, ein leerer nimmt ihn weg. Der jetzige Stand kommt damit in den Verlauf, auch ohne Namen. So hält der Browser fest, was er
 * gleich ersetzt, zum Beispiel vor dem Wiederherstellen eines früheren Standes.
 * @returns {Promise<boolean>} false, wenn es den Stand nicht gibt
 */
export async function nameState(document, revision, name) {
  if (revision === document.revision && (await db.batch(await keepSteps(document, { name })))[0].changed) return true;
  const states = await statesOf(document.id);
  const known = states.find((state) => state.revision === revision);
  if (!known) return false;
  const others = states.filter((state) => state !== known);
  if (name) checkNames(others, known.size);
  return db.run("UPDATE document_snapshot SET name = ? WHERE document_id = ? AND revision = ?", name, document.id, revision);
}
