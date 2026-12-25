// Nachgestellt: private Notizen. Gehört dem Baustein «notizen» (130). Dieselben Regeln wie in server/src/notizen/index.js.

import { newId, now, Refusal } from "../attrappe.js";
import { SPACE } from "./aufrufe.js";
import { makeRoom, sizeOfNote } from "./platz.js";

const PAGE = 50;
const CURSOR = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z~./;

export function seed(state, { MODEL }) {
  const note = (minute, document, anchor, anchor_label, body) => ({
    owner: "beispiel-g",
    id: newId(),
    document,
    anchor,
    anchor_detail: null,
    anchor_label,
    body,
    seen: null,
    model: { version: MODEL.version, commit: MODEL.commit },
    revision: 1,
    updated_at: `2027-02-01T09:0${minute}:00.000Z`,
  });
  const own = "dokument-q5kb9t-beispiel";
  state.notes = [
    note(1, own, "regler:reference_age_men", "Referenzalter Männer", "Mit 67 ginge es auch ohne Mehrwertsteuer. Nochmals prüfen."),
    note(2, own, "jahr:fund_ratio@2045", "Fonds, 2045", "Ohne Änderung ist hier das Geld aufgebraucht."),
    note(3, null, "entscheid:C-1.4", "Entscheid C-1.4", "Warum der Satz bei der Kürzung neutral ist, muss ich nachlesen."),
  ];
  state.goneNotes = [];
}

const OVERLAP = 30_000; // Millisekunden. So weit greift der nächste Abgleich zurück
const view = ({ owner: _owner, ...note }) => note;
const isKnown = (known, { revision: _, ...body }) => Object.keys(body).every((name) => JSON.stringify(known[name]) === JSON.stringify(body[name]));
const placeOf = (note) => `${note.updated_at}~${note.id}`;
const byPlace = (a, b) => (placeOf(a) < placeOf(b) ? -1 : 1);

function check(state, member, note, known) {
  if (note.seen !== null && [...JSON.stringify(note.seen)].length > 400) throw new Refusal("invalid", { field: "seen" });
  const own = (entry) => entry.id === note.document && entry.owner === member.id && entry.deleted_at === null;
  if (note.document !== null && note.document !== known?.document && !state.documents.some(own)) throw new Refusal("invalid", { field: "document" });
}

export const handlers = {
  listNotes({ state, member, query: { document, since, cursor } }) {
    if (cursor !== undefined && !CURSOR.test(cursor)) throw new Refusal("invalid", { field: "cursor" });
    const mine = (note) => note.owner === member.id && (document === undefined || note.document === document);
    const later = (note) => (since === undefined || note.updated_at >= since) && (cursor === undefined || placeOf(note) > cursor);
    const found = state.notes.filter((note) => mine(note) && later(note)).sort(byPlace);
    const items = found.slice(0, PAGE);
    const answer = {
      items: items.map(view),
      next: found.length > PAGE ? placeOf(items.at(-1)) : null,
      as_of: new Date(Date.parse(now()) - OVERLAP).toISOString(),
    };
    if (since === undefined) return answer;
    return { ...answer, deleted: state.goneNotes.filter((note) => mine(note) && note.at >= since).map((note) => note.id) };
  },
  saveNote({ state, member, path, body }) {
    const known = state.notes.find((note) => note.id === path.id);
    if (known && known.owner !== member.id) throw new Refusal("not_found");
    if (known && known.revision !== body.revision) {
      if (isKnown(view(known), body)) return view(known);
      throw new Refusal("conflict", { body: view(known) });
    }
    if (!known && body.revision !== 0) throw new Refusal("not_found");
    const { version, commit } = body.model;
    const note = {
      document: null,
      anchor_detail: null,
      anchor_label: "",
      seen: null,
      ...known,
      ...body,
      id: path.id,
      owner: member.id,
      model: { version, commit },
      revision: body.revision + 1,
      updated_at: now(),
    };
    check(state, member, note, known);
    if (state.goneNotes.some((entry) => entry.id === path.id)) throw new Refusal("not_found"); // gelöscht bleibt gelöscht
    if (!known && state.notes.filter(({ owner }) => owner === member.id).length >= SPACE.notes) throw new Refusal("too_large", { field: "notes" });
    makeRoom(state, member, { must: sizeOfNote(note) - sizeOfNote(known) });
    state.notes = [...state.notes.filter((entry) => entry !== known), note];
    return view(note);
  },
  deleteNote({ state, member, path, query }) {
    const known = state.notes.find((note) => note.id === path.id && note.owner === member.id);
    if (!known) throw new Refusal("not_found");
    if (Number(query.revision ?? known.revision) !== known.revision) throw new Refusal("conflict", { body: view(known) });
    state.notes = state.notes.filter((note) => note !== known);
    state.goneNotes.push({ id: known.id, owner: known.owner, document: known.document, at: now() });
  },
};
