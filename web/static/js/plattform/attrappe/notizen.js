// Nachgestellt: private Notizen. Gehört dem Baustein «notizen» (130).

import { list, newId, now, Refusal } from "../attrappe.js";

export function seed(state, { MODEL }) {
  const note = (document, anchor, anchor_label, body) => ({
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
    updated_at: "2027-05-18T09:00:00.000Z",
  });
  const own = "dokument-q5kb9t-beispiel";
  state.notes = [
    note(own, "regler:reference_age_men", "Referenzalter Männer", "Mit 67 ginge es auch ohne Mehrwertsteuer. Nochmals prüfen."),
    note(own, "jahr:fund_ratio@2045", "Fonds, 2045", "Ohne Änderung ist hier das Geld aufgebraucht."),
    note(null, "entscheid:C-1.4", "Entscheid C-1.4", "Warum der Satz bei der Kürzung neutral ist, muss ich nachlesen."),
  ];
  state.goneNotes = [];
}

const view = ({ owner: _owner, ...note }) => note;

export const handlers = {
  listNotes: ({ state, member, query }) =>
    list(
      state.notes
        .filter(
          (note) =>
            note.owner === member.id && (!query.document || note.document === query.document) && (!query.since || note.updated_at > query.since),
        )
        .map(view),
      { deleted: state.goneNotes },
    ),
  saveNote({ state, member, path, body }) {
    const known = state.notes.find((note) => note.id === path.id);
    if (known && known.owner !== member.id) throw new Refusal("not_found");
    if ((known?.revision ?? 0) !== body.revision) throw known ? new Refusal("conflict", { body: view(known) }) : new Refusal("not_found");
    const note = {
      document: null,
      anchor_detail: null,
      anchor_label: "",
      seen: null,
      ...known,
      ...body,
      id: path.id,
      owner: member.id,
      revision: body.revision + 1,
      updated_at: now(),
    };
    state.notes = [...state.notes.filter((entry) => entry !== known), note];
    return view(note);
  },
  deleteNote({ state, member, path }) {
    const known = state.notes.find((note) => note.id === path.id && note.owner === member.id);
    if (!known) throw new Refusal("not_found");
    state.notes = state.notes.filter((note) => note !== known);
    state.goneNotes.push(known.id);
  },
};
