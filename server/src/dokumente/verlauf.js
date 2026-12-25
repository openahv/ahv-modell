// Der Verlauf einer Arbeitsfassung. Der Browser speichert alle zehn Sekunden, das wären 360 Stände in der Stunde. Hinein kommt darum nur der Stand, der
// gerade ersetzt wird, und nur, wenn der letzte im Verlauf mindestens zehn Minuten alt ist. So liegt auch der Schluss jeder Arbeitssitzung darin, denn
// die nächste beginnt später. Wer einen Stand sicher behalten will, gibt ihm einen Namen.

import { clock, db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { inOrder, kilobytes, stillAt, withRoom } from "./platz.js";

const APART = { minutes: -10 };
/** states: Stände je Dokument, named: davon höchstens mit Namen, kb: Kilobytes aller Stände zusammen. Ein Vorschlag braucht 5 bis 30. */
export const MOST = { states: 40, named: 20, kb: 1000 };

/** Liegt der letzte Stand im Verlauf so weit zurück, dass der nächste hinein soll? */
export const isDue = (keptAt) => keptAt === null || keptAt <= clock.plus(APART);

const statesOf = (documentId) =>
  db.all("SELECT revision, name, created_at, kb FROM document_snapshot WHERE document_id = ? ORDER BY revision DESC", documentId);

/**
 * Welche Stände eines Dokuments zu viel sind.
 * @param {{ revision: number, name: string, created_at: string, kb: number }[]} states der neuste zuerst
 * @returns {number[]}
 */
export function surplus(states) {
  const order = inOrder(states);
  let [count, size] = [states.length, states.reduce((sum, { kb }) => sum + kb, 0)];
  const gone = [];
  while (order.length && (count > MOST.states || size > MOST.kb)) {
    const { revision, kb } = order.shift();
    gone.push(revision);
    count -= 1;
    size -= kb;
  }
  return gone;
}

// Benannte bleiben, bis jemand den Namen wegnimmt. Darum haben sie eine eigene Grenze, sonst fände bald kein neuer Stand mehr Platz.
function checkNames(others, kb) {
  const named = others.filter(({ name }) => name !== "");
  if (named.length >= MOST.named || named.reduce((sum, state) => sum + state.kb, kb) > MOST.kb) throw new ApiError("invalid", { field: "name" });
}

/**
 * Die Schritte, die den jetzigen Stand in den Verlauf legen. Gehören vor den Schritt, der ihn ersetzt, ins selbe Bündel. War ein anderes Gerät schneller,
 * tun sie nichts. Liegt der Stand schon dort, behält er seinen Namen. Zuerst geht, was zu viel ist, erst dann kommt Neues, sonst wäre das Konto dazwischen
 * vielleicht voll. Der letzte Schritt legt den jetzigen Stand hinein.
 * @param {{ id: string, owner_id: string, revision: number, draft: string, updated_at: string }} document
 * @param {{ name?: string, aside?: string | null }} [more] aside: noch ein Stand, der nie gegolten hat, als Text. Er bekommt die nächste Nummer
 */
export async function keepSteps({ id, owner_id, revision, draft, updated_at }, { name = "", aside = null } = {}) {
  const others = (await statesOf(id)).filter((state) => state.revision !== revision);
  if (name) checkNames(others, kilobytes(draft));
  const added = [{ revision, name, created_at: updated_at, content: draft }];
  if (aside !== null) added.unshift({ revision: revision + 1, name: "", created_at: clock.now(), content: aside });
  const states = [...added.map(({ content, ...state }) => ({ ...state, kb: kilobytes(content) })), ...others];
  const gone = surplus(states).filter((number) => !added.some((state) => state.revision === number));
  const still = "FROM document WHERE id = ? AND owner_id = ? AND revision = ? AND deleted_at IS NULL";
  return [
    gone.length > 0 && [
      `DELETE FROM document_snapshot WHERE document_id = ?1 AND name = '' AND revision IN (SELECT value FROM json_each(?2))
         AND EXISTS (SELECT 1 FROM document WHERE id = ?1 AND revision = ?3)`,
      id,
      JSON.stringify(gone),
      revision,
    ],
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
  const keep = async ({ steps }) => (await db.batch([...steps, ...(await keepSteps(document, { name }))])).at(-1).changed;
  const size = { must: () => kilobytes(document.draft), current: document.id, still: stillAt(document.id, revision) };
  if (revision === document.revision && (await withRoom(document.owner_id, size, keep))) return true;
  const states = await statesOf(document.id);
  const known = states.find((state) => state.revision === revision);
  if (!known) return false;
  const others = states.filter((state) => state !== known);
  if (name) checkNames(others, known.kb);
  return db.run("UPDATE document_snapshot SET name = ? WHERE document_id = ? AND revision = ?", name, document.id, revision);
}
