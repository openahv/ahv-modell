// Baustein «dokumente»: die privaten Arbeitsfassungen von Vorschlägen, eigenen Grafiken und Folien, mit Verlauf und Papierkorb. Er gehört 130.
// Was er abgeben kann, steht in ../rahmen/bausteine.js. Was öffentlich ist, gehört «oeffentlich» (131).
//
// Zwei Geräte: Wer speichert, nennt den Stand, auf dem die Änderung beruht (revision). Gilt inzwischen ein anderer, kommt dieser zurück (409), und nichts
// wird überschrieben. Der Browser führt beide zusammen, und was beide änderten, legt er der Person vor. Kam eine Antwort nicht an, sendet er dasselbe
// nochmals. Steht es schon da, ist das kein Streit, sondern erledigt.

import { forgetGone, goneBefore, rememberGone, takeOver } from "../kern/loeschliste.js";
import { changedDecks, editionsOf, nextEdition } from "../oeffentlich/fassungen.js";
import { linkOf } from "../oeffentlich/link.js";
import { clock, db, random, task } from "../plattform/index.js";
import { reply } from "../rahmen/antwort.js";
import { ApiError } from "../rahmen/fehler.js";
import { checkContent } from "./arbeitsfassung.js";
import { kilobytes, recount, stillAt, withRoom } from "./platz.js";
import { contentOf, isDue, keepSteps, listOf, nameState } from "./verlauf.js";

const PAGE = 50; // wie maxItems in der Schnittstelle
/** So viele Dokumente gehören höchstens zu einem Konto, der Papierkorb zählt mit. Sonst füllte ein einziges die Datenbank für alle. */
export const MOST_DOCUMENTS = 200;
const CODE_TRIES = 5; // Zwei gleiche Codes hintereinander sind schon unwahrscheinlicher als ein Lottosechser

const own = (id, member) => db.one("SELECT * FROM own_document WHERE id = ? AND owner_id = ? AND deleted_at IS NULL", id, member.id);

const card = (row) => ({
  id: row.id,
  code: row.code,
  kind: row.kind,
  title: row.title,
  status: row.status,
  public_edition: row.public_edition,
  changed_since_edition: row.changed_since_edition === 1,
  updated_at: row.updated_at,
  deleted_at: row.deleted_at,
});

/** Karten zu Zeilen aus own_document. Bei Vorträgen zählt nur, was andere sehen, darum schaut der Server dort nochmals hin. */
async function cards(rows) {
  const changed = await changedDecks(rows.filter((row) => row.kind === "deck" && row.changed_since_edition === 1).map(({ id }) => id));
  return rows.map(card).map((one) => (one.kind === "deck" ? { ...one, changed_since_edition: changed.has(one.id) } : one));
}

const view = async (row) => ({
  ...(await cards([row]))[0],
  draft: JSON.parse(row.draft),
  revision: row.revision,
  share_token: row.share_token,
  link: await linkOf(row.id),
  editions: await editionsOf(row.id),
  next_edition: await nextEdition(row.id),
});

// Ein fremdes Dokument und eines im Papierkorb geben dieselbe Antwort wie eines, das es nicht gibt.
async function ownOrNone(id, member) {
  const row = await own(id, member);
  if (!row) throw new ApiError("not_found");
  return row;
}

// Die Stelle, an der die nächste Seite beginnt: Zeit und Kennung des letzten Eintrags.
const cursorOf = (row) => `${row.place}~${row.id}`;
function readCursor(text) {
  const [time, id = ""] = text.split("~");
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(time) || id === "") throw new ApiError("invalid", { field: "cursor" });
  return [time, id];
}

/** Aufrufe aus der Schnittstelle. Der Name ist die operationId, die Funktion bekommt { path, query, body, member, … }. */
export const routes = {
  // Neuste zuerst, im Papierkorb das zuletzt Weggeworfene.
  async listDocuments({ query, member }) {
    const { kind = null, trash = 0, cursor = null } = query;
    const [time, id] = cursor === null ? ["9", ""] : readCursor(cursor);
    const rows = await db.all(
      `SELECT id, code, kind, title, status, public_edition, changed_since_edition, updated_at, deleted_at, coalesce(deleted_at, updated_at) AS place
       FROM own_document WHERE owner_id = ? AND (deleted_at IS NOT NULL) = ? AND (? IS NULL OR kind = ?)
         AND (coalesce(deleted_at, updated_at), id) < (?, ?) ORDER BY place DESC, id DESC LIMIT ?`,
      member.id,
      Number(trash),
      kind,
      kind,
      time,
      id,
      PAGE + 1,
    );
    const items = rows.slice(0, PAGE);
    return { items: await cards(items), next: rows.length > PAGE ? cursorOf(items.at(-1)) : null };
  },

  async createDocument({ body, member }) {
    checkContent(body.kind, body.draft);
    // Die Kennung kommt vom Browser. Gibt es sie schon, kam nur die Antwort nicht an, und es gilt, was hier steht. Gehört sie jemand anderem oder lag sie im
    // Papierkorb, bis er sich leerte, legt der Browser dasselbe unter einer neuen an.
    const known = async () => {
      const row = await db.one("SELECT * FROM own_document WHERE id = ?", body.id);
      if (row && row.owner_id !== member.id) throw new ApiError("conflict");
      return row && view(row);
    };
    const before = await known();
    if (before) return before;
    if (await goneBefore(body.id, "erased")) throw new ApiError("conflict");
    if ((await db.value("SELECT count(*) FROM document WHERE owner_id = ?", member.id)) >= MOST_DOCUMENTS)
      throw new ApiError("too_large", { field: "documents" });
    const now = clock.now();
    const draft = JSON.stringify(body.draft);
    for (let tries = 0; tries < CODE_TRIES; tries += 1) {
      // Einen Code gibt es nur einmal, auch nach dem Löschen. Sonst zeigte ein altes Zitat auf den Vorschlag von jemand anderem.
      const code = random.code();
      const add = [
        `INSERT INTO document (id, code, kind, owner_id, title, draft, created_at, updated_at) SELECT ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM tombstone WHERE code = ?) ON CONFLICT DO NOTHING`,
        body.id,
        code,
        body.kind,
        member.id,
        body.title,
        draft,
        now,
        now,
        code,
      ];
      const added = await withRoom(
        member.id,
        { must: () => kilobytes(body.title, draft) },
        async ({ steps }) => (await db.batch([...steps, add])).at(-1).changed,
      );
      const there = await known();
      if (there) return there;
      if (added) break; // angelegt und schon wieder weg: Die Person löscht gerade ihr Konto
    }
    throw new ApiError("conflict");
  },

  getDocument: async ({ path, member }) => view(await ownOrNone(path.id, member)),

  async saveDocument({ path, body, member }) {
    const row = await ownOrNone(path.id, member);
    checkContent(row.kind, body.draft);
    if (body.aside) checkContent(row.kind, body.aside);
    const draft = JSON.stringify(body.draft);
    const aside = body.aside ? JSON.stringify(body.aside) : null;
    const isThere = row.title === body.title && row.draft === draft;
    if (isThere && (aside === null || (await contentOf(row.id, row.revision - 1)) === aside))
      return { revision: row.revision, updated_at: row.updated_at };
    if (row.revision === body.revision) {
      const keptAt = await db.value("SELECT created_at FROM document_snapshot WHERE document_id = ? ORDER BY revision DESC LIMIT 1", row.id);
      const isKept = aside !== null || isDue(keptAt);
      const growth = () => Math.max(0, kilobytes(body.title, draft) - row.kb);
      const states = () => (isKept ? kilobytes(row.draft) + (aside === null ? 0 : kilobytes(aside)) : 0);
      // Nach einem Streit gehören beide Stände in den Verlauf, sonst ginge einer verloren. Der übliche Zwischenstand ist nur schön zu haben.
      const size = aside === null ? { must: growth, extra: states } : { must: () => growth() + states() };
      const done = await withRoom(member.id, { ...size, current: row.id, still: stillAt(row.id, body.revision) }, async ({ steps, hasExtra }) =>
        db.batch([
          ...steps,
          ...(isKept && hasExtra ? await keepSteps(row, { aside }) : []),
          [
            `UPDATE document SET title = ?, draft = ?, revision = revision + ?, updated_at = ?
             WHERE id = ? AND owner_id = ? AND revision = ? AND deleted_at IS NULL RETURNING revision, updated_at`,
            body.title,
            draft,
            aside === null ? 1 : 2,
            clock.now(),
            row.id,
            member.id,
            body.revision,
          ],
        ]),
      );
      const saved = done.at(-1).rows[0];
      if (saved) return { revision: saved.revision, updated_at: saved.updated_at };
    }
    return reply(409, await view(await ownOrNone(path.id, member)));
  },

  // Alles Öffentliche und den geheimen Link nimmt die Datenbank im selben Zug weg.
  async trashDocument({ path, member }) {
    await ownOrNone(path.id, member);
    await rememberGone(path.id, "editions_erased");
    await db.run("UPDATE document SET deleted_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL", clock.now(), path.id, member.id);
  },

  // Liegt es gar nicht im Papierkorb, kam nur die Antwort von vorhin nicht an.
  async restoreDocument({ path, member }) {
    await db.run("UPDATE document SET deleted_at = NULL WHERE id = ? AND owner_id = ?", path.id, member.id);
    return view(await ownOrNone(path.id, member));
  },

  // Sofort statt nach dreissig Tagen, denn im vollen Konto hülfe Weglegen allein erst in einem Monat. Nur was schon im Papierkorb liegt: Dort ist
  // nichts mehr öffentlich, und ein Klick zu viel in der Liste löscht nie etwas endgültig.
  async eraseDocument({ path, member }) {
    const isTrashed = await db.value("SELECT 1 FROM document WHERE id = ? AND owner_id = ? AND deleted_at IS NOT NULL", path.id, member.id);
    if (!isTrashed) throw new ApiError("not_found");
    await rememberGone(path.id, "erased");
    if (await db.run("DELETE FROM document WHERE id = ? AND owner_id = ? AND deleted_at IS NOT NULL", path.id, member.id)) return;
    // Genau dazwischen holte es die Person auf einem anderen Gerät wieder heraus. Dann lebt es und gehört nicht auf die Löschliste.
    if (!(await own(path.id, member))) return;
    await forgetGone(path.id, "erased");
    throw new ApiError("not_found");
  },

  async listSnapshots({ path, member }) {
    await ownOrNone(path.id, member);
    return { items: await listOf(path.id), next: null };
  },

  async getSnapshot({ path, member }) {
    await ownOrNone(path.id, member);
    const content = await contentOf(path.id, path.revision);
    if (content === null) throw new ApiError("not_found");
    return JSON.parse(content);
  },

  async nameSnapshot({ path, body, member }) {
    if (!(await nameState(await ownOrNone(path.id, member), path.revision, body.name.trim()))) throw new ApiError("not_found");
  },
};

/** So lange bleibt etwas im Papierkorb. Steht so auch auf der Seite. */
export const TRASH_DAYS = 30;
const ROUND = 200;

task("papierkorb", "night", async () => {
  const limit = clock.plus({ days: -TRASH_DAYS });
  for (;;) {
    const old = await db.all("SELECT id FROM document WHERE deleted_at < ? ORDER BY deleted_at LIMIT ?", limit, ROUND);
    if (!old.length) return recount();
    const ids = JSON.stringify(old.map(({ id }) => id));
    await takeOver(old.map(({ id }) => ({ subject: id, what: "erased", at: clock.now() })));
    await db.run("DELETE FROM document WHERE deleted_at < ? AND id IN (SELECT value FROM json_each(?))", limit, ids);
    // Holte die Person eines genau jetzt wieder heraus, ist es nicht gelöscht und gehört nicht auf die Liste.
    for (const { id } of await db.all("SELECT id FROM document WHERE id IN (SELECT value FROM json_each(?))", ids)) await forgetGone(id, "erased");
  }
});

const EXPORT = 5_000_000; // Zeichen des Verlaufs in einer Datei. Der Server hat 128 MB Speicher, und die Datei liegt darin mehrmals

/** Alle eigenen Dokumente mit Verlauf, auch jene im Papierkorb, für «Meine Daten». */
export async function exportFor(memberId) {
  const documents = await db.all("SELECT * FROM document WHERE owner_id = ? ORDER BY created_at, id", memberId);
  const states = await db.all(
    `SELECT s.document_id, s.revision, s.name, s.created_at,
            CASE WHEN sum(length(s.content)) OVER (ORDER BY s.created_at DESC, s.document_id, s.revision) <= ? THEN s.content END AS content
     FROM document_snapshot s JOIN document d ON d.id = s.document_id WHERE d.owner_id = ? ORDER BY s.created_at DESC, s.document_id, s.revision`,
    EXPORT,
    memberId,
  );
  const historyOf = (id) =>
    states
      .filter((state) => state.document_id === id)
      .map(({ revision, name, created_at, content }) => ({ revision, name, created_at, content: content === null ? null : JSON.parse(content) }));
  return {
    ...(states.some(({ content }) => content === null)
      ? { note: "Bei den ältesten Ständen des Verlaufs steht hier nur das Datum. Am Arbeitsplatz lassen sie sich öffnen." }
      : {}),
    documents: documents.map((row) => ({
      id: row.id,
      code: row.code,
      kind: row.kind,
      title: row.title,
      draft: JSON.parse(row.draft),
      share_token: row.share_token,
      created_at: row.created_at,
      updated_at: row.updated_at,
      deleted_at: row.deleted_at,
      history: historyOf(row.id),
    })),
  };
}
