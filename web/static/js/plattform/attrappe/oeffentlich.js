// Nachgestellt: veröffentlichen, teilen, lesen, vergleichen. Gehört dem Baustein «oeffentlich» (131).

import { list, newId, now, Refusal } from "../attrappe.js";
import { REFERENCE } from "../beispiele.js";
import { documentView, editionView, ownDocument, publicEdition } from "./dokumente.js";

const LICENSE = "CC-BY-4.0";

// Die Reihenfolge des Loses. Der Server nimmt einen Prüfwert, hier genügt eine einfache Mischung. Dieselbe Losnummer gibt immer dieselbe Reihe.
function place(lot, id) {
  let hash = 2166136261;
  for (const sign of `${lot}:${id}`) hash = Math.imul(hash ^ sign.charCodeAt(0), 16777619) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 2246822519) >>> 0;
  return (hash ^ (hash >>> 13)) >>> 0;
}

const authorView = ({ name, handle, headline, speaks_for, verification }) => ({
  name,
  handle,
  headline,
  speaks_for,
  verification,
  verified_until: null,
});

const shown = (state, kind = null) =>
  state.documents
    .filter((document) => document.deleted_at === null && (!kind || document.kind === kind))
    .flatMap((document) => (publicEdition(document) ? [{ document, edition: publicEdition(document) }] : []));

export function publicCard(state, { document, edition }) {
  return {
    code: document.code,
    kind: document.kind,
    title: edition.title,
    summary: edition.summary,
    edition: edition.number,
    published_at: edition.published_at,
    author: authorView(edition.author),
    card: edition.card,
    more: shown(state, document.kind)
      .filter((other) => other.document.owner === document.owner && other.document !== document)
      .map((other) => ({ code: other.document.code, title: other.edition.title })),
  };
}

function publicView(document, edition) {
  const newest = publicEdition(document);
  return {
    code: document.code,
    kind: document.kind,
    state: edition.state,
    state_since: edition.ended_at ?? edition.published_at,
    rule: null,
    edition: edition.number,
    newest: newest && newest.number !== edition.number ? newest.number : null,
    title: edition.title,
    summary: edition.summary,
    author: authorView(edition.author),
    interests: edition.author.interests,
    content: edition.content,
    result: edition.result,
    result_now: null,
    corrected_at: null,
    statement: null,
    license: LICENSE,
    published_at: edition.published_at,
    editions: document.editions
      .filter((entry) => entry.published_at)
      .map(({ number, state, published_at, change_note }) => ({ number, state, published_at, change_note })),
  };
}

export const handlers = {
  setShare({ state, member, path, body }) {
    const document = ownDocument(state, member, path.id);
    if (!body.on) document.share_token = null;
    else if (!document.share_token || body.renew) document.share_token = newId() + newId().slice(0, 6);
    return { share_token: document.share_token };
  },
  submitEdition({ state, member, path, body }) {
    const document = ownDocument(state, member, path.id);
    if (body.revision !== document.revision) throw new Refusal("conflict");
    if (!body.consent) throw new Refusal("consent_missing", { field: "consent" });
    const profile = state.profiles[member.id];
    if (profile.interests === null) throw new Refusal("interests_missing", { field: "interests" });
    // Eine wartende Fassung ersetzt die Person selbst.
    document.editions = document.editions.filter((edition) => edition.state !== "waiting");
    const { waits } = documentView(document).next_edition;
    const last = publicEdition(document);
    const edition = {
      number: (document.editions.at(-1)?.number ?? 0) + 1,
      state: waits ? "waiting" : "public",
      title: document.title,
      summary: body.summary,
      change_note: body.change_note ?? "",
      submitted_at: now(),
      published_at: waits ? null : now(),
      content: document.draft,
      card: waits ? null : last.card,
      result: waits ? null : last.result,
      author: {
        ...profile,
        name: profile.display_name,
        verification: state.verifications.find((entry) => entry.member === member.id && entry.status === "confirmed")?.public_label ?? "",
      },
    };
    document.editions.push(edition);
    return editionView(edition);
  },
  withdrawEdition({ state, member, path }) {
    const { editions } = ownDocument(state, member, path.id);
    const edition = editions.find((entry) => entry.number === Number(path.number));
    if (!edition) throw new Refusal("not_found");
    // Wer Erschienenes zurückzieht, zieht alles zurück, auch was noch wartet. Wer eine wartende Fassung zurücknimmt, nur diese.
    for (const entry of edition.published_at ? editions : [edition]) Object.assign(entry, { state: "withdrawn", ended_at: entry.ended_at ?? now() });
    return editionView(edition);
  },
  listPublished({ state, query }) {
    const lot = Number(query.lot ?? 1 + Math.floor(Math.random() * 9999));
    const words = (query.search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const speaks = { self: (author) => !author.speaks_for, organisation: (author) => Boolean(author.speaks_for) }[query.speaks_for] ?? (() => true);
    const found = shown(state, query.kind).filter(({ edition }) => {
      const text = `${edition.title} ${edition.summary} ${edition.author.name}`.toLowerCase();
      return (
        words.every((word) => text.includes(word)) &&
        (!query.lever || edition.card.measures.includes(query.lever)) &&
        (!query.path || edition.card.legal_path.includes(query.path)) &&
        (!query.since || edition.published_at >= query.since) &&
        speaks(edition.author)
      );
    });
    found.sort((a, b) => place(lot, a.document.owner) - place(lot, b.document.owner));
    return list(
      found.map((entry) => publicCard(state, entry)),
      { lot, reference: REFERENCE.card },
    );
  },
  getPublished({ state, path, query }) {
    const document = state.documents.find((entry) => entry.code === path.code && entry.editions.some((edition) => edition.published_at));
    if (!document) throw new Refusal("not_found");
    if (document.deleted_at)
      throw new Refusal("gone", { body: { code: document.code, kind: document.kind, gone_on: document.deleted_at.slice(0, 10) } });
    const published = document.editions.filter((edition) => edition.published_at);
    const edition = query.edition ? published.find((entry) => entry.number === Number(query.edition)) : (publicEdition(document) ?? published.at(-1));
    if (!edition) throw new Refusal("not_found");
    if (edition.state === "hidden")
      return { code: document.code, kind: document.kind, state: "hidden", state_since: edition.ended_at, rule: edition.reason_code ?? null };
    if (edition.state === "withdrawn" && !query.edition)
      return { code: document.code, kind: document.kind, state: "withdrawn", state_since: edition.ended_at };
    return publicView(document, edition);
  },
  getShared({ state, body }) {
    const document = state.documents.find((entry) => entry.share_token !== null && entry.share_token === body.token && entry.deleted_at === null);
    const hidden = document && !publicEdition(document) && document.editions.some((edition) => edition.state === "hidden");
    if (!document || hidden) throw new Refusal("not_found");
    const profile = state.profiles[document.owner];
    const author = { ...profile, name: profile.display_name, verification: "" };
    return {
      ...publicView(document, {
        number: null,
        state: "shared_draft",
        title: document.title,
        summary: document.draft.summary ?? "",
        content: document.draft,
        result: null,
        published_at: null,
        author,
      }),
      editions: [],
      interests: profile.interests ?? [],
    };
  },
  getPerson({ state, path }) {
    const [id, profile] = Object.entries(state.profiles).find(([, entry]) => entry.handle === path.handle) ?? [];
    const member = state.members.find((entry) => entry.id === id);
    if (!member?.verified || !profile.visible) throw new Refusal("not_found");
    if (member.blocked) return { state: "hidden" };
    const verification = state.verifications.find((entry) => entry.member === id && entry.status === "confirmed").public_label;
    return {
      state: "public",
      author: authorView({ ...profile, name: profile.display_name, verification }),
      about: profile.about,
      website: profile.website,
      interests: profile.interests ?? [],
      documents: shown(state)
        .filter(({ document }) => document.owner === id)
        .map((entry) => publicCard(state, entry)),
    };
  },
};
