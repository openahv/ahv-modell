// Nachgestellt: Entwürfe und ihre früheren Stände. Gehört dem Baustein «dokumente» (130).

import { inDays, list, newCode, now, Refusal } from "../attrappe.js";

const START = "2027-02-01T09:00:00.000Z";

export function seed(state, { MODEL, PEOPLE, PROPOSALS }) {
  state.documents = PROPOSALS.map((proposal) => ({
    id: `dokument-${proposal.code.toLowerCase()}-beispiel`,
    owner: proposal.owner,
    code: proposal.code,
    kind: proposal.kind,
    title: proposal.title,
    draft: proposal.content,
    revision: 1,
    updated_at: proposal.editions.at(-1).published_at,
    deleted_at: null,
    share_token: null,
    snapshots: [],
    editions: proposal.editions.map((edition, index) => ({
      ...edition,
      state: "public",
      title: proposal.title,
      summary: proposal.summary,
      submitted_at: edition.published_at,
      content: proposal.content,
      card: proposal.card,
      result: proposal.result,
      author: PEOPLE.find((person) => person.id === proposal.owner),
      newest: index === proposal.editions.length - 1,
    })),
  }));
  state.documents.push({
    id: "dokument-m4xq8t-beispiel",
    owner: "beispiel-g",
    code: "M4XQ8T",
    kind: "proposal",
    title: "Erste Idee, noch nichts gerechnet",
    draft: {
      format: 1,
      settings: { scenario: "base", values: {} },
      model: MODEL,
      summary: "",
      goal: { text: "", tests: [], why: "", evidence: [] },
      steps: [],
      evidence: [],
      side_effects: [],
      objections: [],
      assumptions: [],
      open: [],
      turning_point: "",
    },
    revision: 1,
    updated_at: START,
    deleted_at: null,
    share_token: null,
    snapshots: [],
    editions: [],
  });
}

/** Ein eigenes Dokument. Ein fremdes gibt dieselbe Antwort wie eines, das es nicht gibt. */
export function ownDocument(state, member, id, { trashed = false } = {}) {
  const document = state.documents.find((entry) => entry.id === id && entry.owner === member.id && (trashed || entry.deleted_at === null));
  if (!document) throw new Refusal("not_found");
  return document;
}

export const publicEdition = (document) => document.editions.findLast((edition) => edition.state === "public") ?? null;

export function editionView(edition) {
  const { number, state, title, summary, change_note, submitted_at, published_at, card } = edition;
  return {
    number,
    state,
    title,
    summary,
    change_note,
    submitted_at,
    published_at: published_at ?? null,
    ended_at: edition.ended_at ?? null,
    answer_by: state === "waiting" ? inDays(4, submitted_at) : null,
    reason_code: edition.reason_code ?? null,
    reason: edition.reason ?? null,
    can_object_until: state === "rejected" || state === "hidden" ? inDays(180, edition.ended_at) : null,
    card: card ?? null,
    card_now: null,
  };
}

const sameNumbers = (document) => JSON.stringify(document.draft.settings) === JSON.stringify(publicEdition(document)?.content.settings);

function cardOf(document) {
  const newest = document.editions.at(-1);
  return {
    id: document.id,
    code: document.code,
    kind: document.kind,
    title: document.title,
    status: newest?.state ?? (document.share_token ? "link" : "private"),
    public_edition: publicEdition(document)?.number ?? null,
    changed_since_edition: newest ? JSON.stringify([document.title, document.draft]) !== JSON.stringify([newest.title, newest.content]) : false,
    updated_at: document.updated_at,
    deleted_at: document.deleted_at,
  };
}

/** Ein Dokument für die Person, der es gehört. */
export function documentView(document) {
  const first = document.editions.length === 0;
  const waits = first || !sameNumbers(document) || publicEdition(document)?.title !== document.title;
  const because = first
    ? ["new"]
    : [...(publicEdition(document)?.title === document.title ? [] : ["title"]), ...(sameNumbers(document) ? [] : ["numbers"])];
  return {
    ...cardOf(document),
    draft: document.draft,
    revision: document.revision,
    share_token: document.share_token,
    editions: document.editions.map(editionView),
    next_edition: { waits, because, answer_by: waits ? inDays(4) : null },
  };
}

export const handlers = {
  listDocuments: ({ state, member, query }) =>
    list(
      state.documents
        .filter(
          (entry) => entry.owner === member.id && (!query.kind || entry.kind === query.kind) && (query.trash === "1") === (entry.deleted_at !== null),
        )
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .map(cardOf),
    ),
  createDocument({ state, member, body }) {
    // Dieselbe Kennung zweimal heisst: Die erste Antwort kam nicht an. Dann gilt das Dokument von vorhin.
    let document = state.documents.find((entry) => entry.id === body.id && entry.owner === member.id);
    if (!document) {
      document = {
        ...body,
        owner: member.id,
        code: newCode(),
        revision: 1,
        updated_at: now(),
        deleted_at: null,
        share_token: null,
        snapshots: [],
        editions: [],
      };
      state.documents.push(document);
    }
    return documentView(document);
  },
  getDocument: ({ state, member, path }) => documentView(ownDocument(state, member, path.id)),
  saveDocument({ state, member, path, body }) {
    const document = ownDocument(state, member, path.id);
    if (body.revision !== document.revision) throw new Refusal("conflict", { body: documentView(document) });
    document.snapshots.unshift({ revision: document.revision, name: "", created_at: document.updated_at, content: document.draft });
    Object.assign(document, { title: body.title, draft: body.draft, revision: document.revision + 1, updated_at: now() });
    return { revision: document.revision, updated_at: document.updated_at };
  },
  trashDocument({ state, member, path }) {
    ownDocument(state, member, path.id).deleted_at = now();
  },
  restoreDocument({ state, member, path }) {
    const document = ownDocument(state, member, path.id, { trashed: true });
    document.deleted_at = null;
    return documentView(document);
  },
  listSnapshots: ({ state, member, path }) => list(ownDocument(state, member, path.id).snapshots.map(({ content: _content, ...rest }) => rest)),
  getSnapshot({ state, member, path }) {
    const snapshot = ownDocument(state, member, path.id).snapshots.find((entry) => entry.revision === Number(path.revision));
    if (!snapshot) throw new Refusal("not_found");
    return snapshot.content;
  },
  nameSnapshot({ state, member, path, body }) {
    const snapshot = ownDocument(state, member, path.id).snapshots.find((entry) => entry.revision === Number(path.revision));
    if (!snapshot) throw new Refusal("not_found");
    snapshot.name = body.name;
  },
};
