// Nachgestellt: Entwürfe und ihre früheren Stände. Gehört dem Baustein «dokumente» (130). Dieselben Regeln wie in server/src/dokumente/.

import { emptyProposal, problemInProposal } from "../arbeitsplatz/inhalt.js";
import { inDays, list, newCode, now, Refusal } from "../attrappe.js";
import { problemInChart, problemInDeck } from "../grafiken/pruefen.js";
import { withoutNotes } from "../grafiken/regeln.js";
import { FORMS } from "./aufrufe.js";
import { problemsOf } from "./formen.js";
import { kilobytes, makeRoom } from "./platz.js";

const START = "2027-02-01T09:00:00.000Z";
/**
 * Ein Vorschlag zeigt in der Vorschau, wie es aussieht, wenn das Modell neu ist. Die Zahlen von heute sind echt, die von damals sind erfunden. Der Vergleich
 * mit dem echten Server (gleich.test.js) schaltet es aus, denn dort hat sich das Modell nicht geändert.
 */
export const sample = { isModelNew: true };
const RECOMPUTED = { code: "Q5KB9T", months: { 2050: 2, 2070: 1.5 } };
const cardBefore = (card) => ({
  ...card,
  fund_months: Object.fromEntries(Object.entries(card.fund_months).map(([year, value]) => [year, value + RECOMPUTED.months[year]])),
});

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
      is_recomputed: sample.isModelNew && proposal.code === RECOMPUTED.code && index === proposal.editions.length - 1,
    })),
  }));
  state.documents.push({
    id: "dokument-m4xq8t-beispiel",
    owner: "beispiel-g",
    code: "M4XQ8T",
    kind: "proposal",
    title: "Erste Idee, noch nichts gerechnet",
    draft: emptyProposal(MODEL),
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
    card: edition.is_recomputed ? cardBefore(card) : (card ?? null),
    card_now: edition.is_recomputed ? card : null,
  };
}

const sameNumbers = (document) => JSON.stringify(document.draft.settings) === JSON.stringify(publicEdition(document)?.content.settings);

// Wie die Sicht own_document der Datenbank: Verborgen geht allem vor, danach zählt die neuste Fassung, falls sie wartet oder abgelehnt ist.
function statusOf({ editions: all, share_token, deleted_at }) {
  const editions = deleted_at ? [] : all;
  if (editions.some(({ state }) => state === "hidden")) return "hidden";
  if (["waiting", "rejected"].includes(editions.at(-1)?.state)) return editions.at(-1).state;
  if (editions.some(({ state }) => state === "public")) return "public";
  if (editions.some(({ state, published_at }) => state === "withdrawn" && published_at)) return "withdrawn";
  return share_token ? "link" : "private";
}

/** Der Entwurf, wie ihn andere bekommen: Vorträge ohne die Notizen zu den Folien. */
export const forOthers = ({ kind, draft }) => (kind === "deck" ? withoutNotes(draft) : draft);

function cardOf(document) {
  const newest = document.editions.at(-1);
  return {
    id: document.id,
    code: document.code,
    kind: document.kind,
    title: document.title,
    status: statusOf(document),
    public_edition: publicEdition(document)?.number ?? null,
    changed_since_edition: newest ? JSON.stringify([document.title, forOthers(document)]) !== JSON.stringify([newest.title, newest.content]) : false,
    updated_at: document.updated_at,
    deleted_at: document.deleted_at,
  };
}

// Wie auf dem Server (oeffentlich/link.js): Ein Komma, ein Abstand oder grosse Buchstaben machen aus demselben Text keinen anderen.
const bare = (_name, value) => (typeof value === "string" ? value.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "") : value);
const sealOf = (title, content) => JSON.stringify([title, content], bare);

/** Merkt sich den heutigen Entwurf: Für diesen Stand gibt es keinen geheimen Link mehr, und der alte ist weg. */
export function barDraft(document, rule) {
  document.share_token = null;
  document.bars = [...(document.bars ?? []), { seal: sealOf(document.title, forOthers(document)), rule }];
}

/** Wie es um den geheimen Link steht, Form Link. Was abgelehnt oder verborgen ist, bekommt keinen, bis sich Wörter oder Zahlen geändert haben. */
export function linkOf(document) {
  const [named, gate] = [!document.is_unnamed, document.link_gate];
  if (gate) return { state: "closed", named, rule: gate.rule, reason: gate.reason, can_object_until: inDays(183, gate.at) };
  const refused = document.editions
    .filter(({ state, reason_code }) => (state === "rejected" || state === "hidden") && reason_code)
    .map(({ title, content, reason_code }) => ({ seal: sealOf(title, content), rule: reason_code }));
  const seal = sealOf(document.title, forOthers(document));
  const bar = [...refused, ...(document.bars ?? [])].find((one) => one.seal === seal);
  const state = bar ? "barred" : document.share_token ? "open" : "off";
  return { state, named, rule: bar?.rule ?? null, reason: null };
}

/** Hinweise nach dem Anmelden, für die Sitzung. */
export const noticesFor = (state, memberId) =>
  state.documents
    .filter(({ owner, deleted_at, editions }) => owner === memberId && !deleted_at && editions.some((edition) => edition.is_recomputed))
    .map(({ code, draft }) => ({ kind: "new_model", code: `${code} ${draft.model.version}` }));

/** Ein Dokument für die Person, der es gehört. */
export function documentView(document) {
  const isRefused = ({ state, published_at }) => state === "hidden" || state === "rejected" || (state === "withdrawn" && Boolean(published_at));
  const last = publicEdition(document);
  const because = [
    ...(last && last.title !== document.title ? ["title"] : []),
    ...(last && !sameNumbers(document) ? ["numbers"] : []),
    ...(document.editions.some(isRefused) ? ["after_decision"] : last ? [] : ["new"]),
  ];
  const waits = because.length > 0;
  return {
    ...cardOf(document),
    draft: document.draft,
    revision: document.revision,
    share_token: document.share_token,
    link: linkOf(document),
    editions: document.editions.map(editionView).reverse(),
    next_edition: { waits, because, answer_by: waits ? inDays(4) : null },
  };
}

const MOST_LETTERS = 200_000;
const MOST_DOCUMENTS = 200;
const MOST_NAMED = 20;
const MOST_STATES = 40;
const PAGE = 50; // wie auf dem Server
const TEN_MINUTES = 600_000;

const PROBLEM = {
  proposal: (content) => problemInProposal(content, problemsOf, FORMS.ProposalContent),
  chart: (content) => problemInChart(content, problemsOf, FORMS),
  deck: (content) => problemInDeck(content, problemsOf, FORMS),
};
function check(kind, content) {
  if ([...JSON.stringify(content)].length > MOST_LETTERS) throw new Refusal("too_large", { field: "draft" });
  const field = PROBLEM[kind](content);
  if (field) throw new Refusal("invalid", { field: `draft.${field}` });
}

// Legt Stände in den Verlauf, der neuste zuerst. Ist er voll, fällt der älteste ohne Namen weg. Der Server nimmt zuerst Zwischenstände desselben Tages.
function keepStates(document, ...states) {
  const known = new Set(document.snapshots.map(({ revision }) => revision));
  document.snapshots.unshift(...states.filter(({ revision }) => !known.has(revision)));
  while (document.snapshots.length > MOST_STATES) {
    const oldest = document.snapshots.findLastIndex(({ name }) => name === "");
    if (oldest < 0) break;
    document.snapshots.splice(oldest, 1);
  }
}
const stateOf = ({ revision, updated_at, draft }, name = "") => ({ revision, name, created_at: updated_at, content: draft });
const isDue = ({ snapshots }) => !snapshots.length || Date.parse(now()) - Date.parse(snapshots[0].created_at) >= TEN_MINUTES;

const placeOf = (document) => `${document.deleted_at ?? document.updated_at}~${document.id}`;
const newestFirst = (a, b) => (placeOf(a) < placeOf(b) ? 1 : -1);
const isCursor = (text) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z~./.test(text);

export const handlers = {
  listDocuments({ state, member, query: { kind, trash, cursor } }) {
    if (cursor !== undefined && !isCursor(cursor)) throw new Refusal("invalid", { field: "cursor" });
    const mine = (entry) => entry.owner === member.id && (!kind || entry.kind === kind) && (trash === "1") === (entry.deleted_at !== null);
    const found = state.documents.filter((entry) => mine(entry) && (cursor === undefined || placeOf(entry) < cursor)).sort(newestFirst);
    const items = found.slice(0, PAGE);
    return list(items.map(cardOf), { next: found.length > PAGE ? placeOf(items.at(-1)) : null });
  },
  createDocument({ state, member, body }) {
    check(body.kind, body.draft);
    // Dieselbe Kennung zweimal heisst: Die erste Antwort kam nicht an. Dann gilt das Dokument von vorhin.
    const known = state.documents.find((entry) => entry.id === body.id);
    if (known && known.owner !== member.id) throw new Refusal("conflict");
    if (known) return documentView(known.deleted_at ? { ...known, editions: [] } : known);
    if (state.documents.filter((entry) => entry.owner === member.id).length >= MOST_DOCUMENTS) throw new Refusal("too_large", { field: "documents" });
    makeRoom(state, member, { must: kilobytes(body.title, body.draft) });
    const document = {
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
    return documentView(document);
  },
  getDocument: ({ state, member, path }) => documentView(ownDocument(state, member, path.id)),
  saveDocument({ state, member, path, body }) {
    const document = ownDocument(state, member, path.id);
    check(document.kind, body.draft);
    if (body.aside) check(document.kind, body.aside);
    const beside = document.snapshots.find(({ revision }) => revision === document.revision - 1)?.content;
    const isThere =
      JSON.stringify([document.title, document.draft]) === JSON.stringify([body.title, body.draft]) &&
      (!body.aside || JSON.stringify(beside) === JSON.stringify(body.aside));
    if (!isThere && body.revision !== document.revision) throw new Refusal("conflict", { body: documentView(document) });
    if (!isThere) {
      const aside = body.aside && { revision: document.revision + 1, name: "", created_at: now(), content: body.aside };
      const growth = Math.max(0, kilobytes(body.title, body.draft) - kilobytes(document.title, document.draft));
      const kept = kilobytes(document.draft);
      const size = aside ? { must: growth + kept + kilobytes(body.aside) } : { must: growth, extra: isDue(document) ? kept : 0 };
      const hasExtra = makeRoom(state, member, { ...size, current: document.id });
      if (aside) keepStates(document, aside, stateOf(document));
      else if (hasExtra && isDue(document)) keepStates(document, stateOf(document));
      Object.assign(document, { title: body.title, draft: body.draft, revision: document.revision + (aside ? 2 : 1), updated_at: now() });
    }
    return { revision: document.revision, updated_at: document.updated_at };
  },
  // Alles Öffentliche und der geheime Link sind sofort weg. Im Papierkorb bleiben die Fassungen nur stehen, damit ihre Adresse «gelöscht am» sagt.
  trashDocument({ state, member, path }) {
    Object.assign(ownDocument(state, member, path.id), { deleted_at: now(), share_token: null });
  },
  restoreDocument({ state, member, path }) {
    const document = ownDocument(state, member, path.id, { trashed: true });
    if (document.deleted_at) Object.assign(document, { deleted_at: null, editions: [] });
    return documentView(document);
  },
  // Unter dieser Kennung legt niemand mehr etwas an, und stand etwas davon öffentlich, sagt die Adresse weiter «gelöscht am». Darum bleibt die Zeile,
  // gehört aber niemandem mehr. Ohne Fassung verliert sie auch ihren Code, sonst fände das Team den Entwurf zu einer Meldung noch im Papierkorb.
  eraseDocument({ state, member, path }) {
    const document = ownDocument(state, member, path.id, { trashed: true });
    if (document.deleted_at === null) throw new Refusal("not_found");
    const isCited = document.editions.some((edition) => edition.published_at);
    Object.assign(document, { owner: "", title: "", snapshots: [], code: isCited ? document.code : "" });
    state.notes = state.notes.filter((note) => note.document !== path.id);
  },
  listSnapshots: ({ state, member, path }) => list(ownDocument(state, member, path.id).snapshots.map(({ content: _content, ...rest }) => rest)),
  getSnapshot({ state, member, path }) {
    const snapshot = ownDocument(state, member, path.id).snapshots.find((entry) => entry.revision === Number(path.revision));
    if (!snapshot) throw new Refusal("not_found");
    return snapshot.content;
  },
  nameSnapshot({ state, member, path, body }) {
    const document = ownDocument(state, member, path.id);
    const revision = Number(path.revision);
    const name = body.name.trim();
    const others = document.snapshots.filter((entry) => entry.revision !== revision);
    const known = document.snapshots.find((entry) => entry.revision === revision);
    if (!known && revision !== document.revision) throw new Refusal("not_found");
    if (name && others.filter((entry) => entry.name !== "").length >= MOST_NAMED) throw new Refusal("invalid", { field: "name" });
    if (!known) makeRoom(state, member, { must: kilobytes(document.draft), current: document.id });
    if (known) known.name = name;
    else keepStates(document, stateOf(document, name));
  },
};
