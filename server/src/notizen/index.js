// Baustein «notizen»: private Notizen. Kein anderer Mensch liest sie, auch das Team nicht. Darum steht in jeder Frage an die Datenbank die Person dabei.
// Was er abgeben kann, steht in ../rahmen/bausteine.js. Der erste fertige Baustein, für alle anderen ein Muster. Er gehört 130.
//
// Zwei Geräte: Wer speichert oder löscht, nennt den Stand, den er kennt (revision). Gilt inzwischen ein anderer, kommt dieser zurück (409), und nichts wird
// überschrieben. Löschen: zuerst in die Löschliste, danach bleibt nur eine leere Zeile mit der Kennung. So erfahren andere Geräte über «since» davon.
// Kam eine Antwort nicht an, sendet das Gerät dasselbe nochmals. Steht es schon da, ist das kein Streit, sondern erledigt.

import { ownerOf } from "../dokumente/arbeitsfassung.js";
import { kilobytes, withRoom } from "../dokumente/platz.js";
import { forgetGone, rememberGone } from "../kern/loeschliste.js";
import { clock, db, task } from "../plattform/index.js";
import { reply } from "../rahmen/antwort.js";
import { ApiError } from "../rahmen/fehler.js";

const PAGE = 50; // wie maxItems in der Schnittstelle
const OVERLAP = { seconds: -30 }; // so weit greift der nächste Abgleich zurück
const MAX_SEEN = 400; // Zeichen des JSON, wie in der Datenbank
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/; // so schreibt clock.now(). Nur so lassen sich Zeiten als Text vergleichen

const sizeOf = (text) => [...text].length; // Zeichen, wie die Datenbank zählt
const toJson = (value) => (value === null ? null : JSON.stringify(value));
const fromJson = (text) => (text === null ? null : JSON.parse(text));

/** Steht alles, was die Anfrage nennt, schon genau so da? */
const isKnown = (known, { revision: _, ...body }) => Object.keys(body).every((name) => JSON.stringify(known[name]) === JSON.stringify(body[name]));

const view = (row) => ({
  id: row.id,
  document: row.document_id,
  anchor: row.anchor,
  anchor_detail: fromJson(row.anchor_detail),
  anchor_label: row.anchor_label,
  body: row.body,
  seen: fromJson(row.seen),
  model: { version: row.model_version, commit: row.model_commit },
  revision: row.revision,
  updated_at: row.updated_at,
});

const ownNote = (id, member) => db.one("SELECT * FROM note WHERE id = ? AND owner_id = ? AND deleted_at IS NULL", id, member.id);

// Die Stelle, an der die nächste Seite beginnt: Zeit und Kennung der letzten Notiz.
const cursorOf = (row) => `${row.updated_at}~${row.id}`;
function readCursor(text) {
  const [time, id = ""] = text.split("~");
  if (!TIME.test(time) || id === "") throw new ApiError("invalid", { field: "cursor" });
  return [time, id];
}

// Was die Form der Schnittstelle nicht prüft, die Datenbank aber verlangt.
async function check(note, known, member) {
  if (note.seen !== null && sizeOf(toJson(note.seen)) > MAX_SEEN) throw new ApiError("invalid", { field: "seen" });
  if (note.document === null || note.document === known?.document) return;
  // Ein fremder Vorschlag gibt dieselbe Antwort wie einer, den es nicht gibt.
  if ((await ownerOf(note.document)) !== member.id) throw new ApiError("invalid", { field: "document" });
}

const values = (note, now) => [
  note.document,
  note.anchor,
  toJson(note.anchor_detail),
  note.anchor_label,
  note.body,
  toJson(note.seen),
  note.model.version,
  note.model.commit,
  now,
];

// Beide Schritte geben die neue Zeile zurück oder keine, wenn ein anderes Gerät schneller war.
const insert = (id, note, member, now = clock.now()) => [
  `INSERT INTO note (document_id, anchor, anchor_detail, anchor_label, body, seen, model_version, model_commit, updated_at, created_at, id, owner_id)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING RETURNING *`,
  ...values(note, now),
  now,
  id,
  member.id,
];
const update = (id, note, member, now = clock.now()) => [
  `UPDATE note SET document_id = ?, anchor = ?, anchor_detail = ?, anchor_label = ?, body = ?, seen = ?, model_version = ?, model_commit = ?,
     updated_at = ?, revision = revision + 1
   WHERE id = ? AND owner_id = ? AND revision = ? AND deleted_at IS NULL RETURNING *`,
  ...values(note, now),
  id,
  member.id,
  note.revision,
];

const AT_ONCE = 100; // so viele leere Zeilen gehen, wenn die Zahl der Notizen erreicht ist
/**
 * Schreibt eine Notiz, wenn sie im Konto noch Platz hat. Gelöschte zählen noch mit, denn sie sagen anderen Geräten Bescheid. Wird es eng, gehen davon
 * zuerst die ältesten. Wer dann noch eine alte Seite offen hat, erfährt vom Löschen erst mit dem nächsten Laden.
 */
async function write(step, note, known, member) {
  const size = (one) =>
    one ? kilobytes(one.anchor, toJson(one.anchor_detail), one.anchor_label, one.body, toJson(one.seen), one.model.version, one.model.commit) : 0;
  const still = known ? ["(SELECT 1 FROM note WHERE id = ? AND revision = ? AND deleted_at IS NULL)", known.id, known.revision] : undefined;
  const save = () =>
    withRoom(
      member.id,
      { must: () => size(note) - size(known), still },
      async ({ steps }) => (await db.batch([...steps, step])).at(-1).rows[0] ?? null,
    );
  try {
    return await save();
  } catch (error) {
    if (error.detail !== "space: zu viele Notizen") throw error;
  }
  const isFreed = await db.run(
    "DELETE FROM note WHERE id IN (SELECT id FROM note WHERE owner_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at LIMIT ?)",
    member.id,
    AT_ONCE,
  );
  if (!isFreed) throw new ApiError("too_large", { field: "notes" });
  return save();
}

/** Aufrufe aus der Schnittstelle. Der Name ist die operationId, die Funktion bekommt { path, query, body, member, … }. */
export const routes = {
  // Die älteste Änderung zuerst. Ändert sich beim Blättern eine Notiz, rückt sie ans Ende und geht nicht verloren.
  async listNotes({ query, member }) {
    const { document = null, since = null, cursor = null } = query;
    // Die Zeit einer Notiz entsteht, bevor sie in der Datenbank steht. Ein anderes Gerät kann genau dazwischen fragen. Darum greift der nächste
    // Abgleich ein Stück zurück. Lieber kommt eine Notiz zweimal als nie.
    const as_of = clock.plus(OVERLAP);
    const [time, id] = cursor === null ? ["", ""] : readCursor(cursor);
    const rows = await db.all(
      `SELECT * FROM note WHERE owner_id = ? AND deleted_at IS NULL AND (? IS NULL OR document_id = ?) AND (? IS NULL OR updated_at >= ?)
         AND (updated_at, id) > (?, ?) ORDER BY updated_at, id LIMIT ?`,
      member.id,
      document,
      document,
      since,
      since,
      time,
      id,
      PAGE + 1,
    );
    const items = rows.slice(0, PAGE);
    const answer = { items: items.map(view), next: rows.length > PAGE ? cursorOf(items.at(-1)) : null, as_of };
    if (since === null) return answer;
    const gone = await db.all(
      "SELECT id FROM note WHERE owner_id = ? AND deleted_at >= ? AND (? IS NULL OR document_id = ?) ORDER BY deleted_at, id",
      member.id,
      since,
      document,
      document,
    );
    return { ...answer, deleted: gone.map((row) => row.id) };
  },

  // Was die Anfrage nicht nennt, bleibt, wie es war. Die Kennung kommt aus der Adresse, die Zeit von der Uhr des Servers.
  async saveNote({ path, body, member }) {
    const row = await ownNote(path.id, member);
    const known = row && view(row);
    if (known && known.revision !== body.revision) return isKnown(known, body) ? known : reply(409, known);
    if (!known && body.revision !== 0) throw new ApiError("not_found");
    const note = { document: null, anchor_detail: null, anchor_label: "", seen: null, ...known, ...body };
    await check(note, known, member);
    const saved = await write((known ? update : insert)(path.id, note, member), note, known, member);
    if (saved) return view(saved);
    // Zwischen Lesen und Schreiben kam etwas dazwischen, oder die Kennung ist vergeben: an jemand anderen oder an eine gelöschte Notiz.
    const current = await ownNote(path.id, member);
    if (!current) throw new ApiError("not_found");
    return reply(409, view(current));
  },

  async deleteNote({ path, query, member }) {
    const known = await ownNote(path.id, member);
    if (!known) throw new ApiError("not_found");
    if ((query.revision ?? known.revision) !== known.revision) return reply(409, view(known));
    await rememberGone(path.id, "erased");
    const gone = await db.one(
      `UPDATE note SET deleted_at = ?, body = ' ', anchor = '', anchor_detail = NULL, anchor_label = '', seen = NULL, model_version = '', model_commit = ''
       WHERE id = ? AND owner_id = ? AND revision = ? AND deleted_at IS NULL RETURNING id`,
      clock.now(),
      path.id,
      member.id,
      known.revision,
    );
    if (gone) return null;
    // Genau dazwischen schrieb ein anderes Gerät daran. Dann lebt sie weiter und gehört nicht auf die Löschliste.
    const current = await ownNote(path.id, member);
    if (!current) return null; // oder es hat sie selbst gelöscht
    await forgetGone(path.id, "erased");
    return reply(409, view(current));
  },
};

// So lange erfahren andere Geräte vom Löschen. Danach verschwindet auch die leere Zeile.
const KEEP_GONE = { days: -30 };
task("notizen", "night", () => db.run("DELETE FROM note WHERE deleted_at < ?", clock.plus(KEEP_GONE)));

/** Alle eigenen Notizen, für «Meine Daten». */
export const exportFor = async (memberId) => ({
  notes: (await db.all("SELECT * FROM note WHERE owner_id = ? AND deleted_at IS NULL ORDER BY updated_at, id", memberId)).map(view),
});
