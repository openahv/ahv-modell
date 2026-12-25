// Nachgestellt: veröffentlichen, teilen, lesen, vergleichen. Gehört dem Baustein «oeffentlich» (131).

import { inDays, list, newId, now, Refusal } from "../attrappe.js";
import { REFERENCE } from "../beispiele.js";
import { barDraft, documentView, editionView, forOthers, linkOf, ownDocument, publicEdition } from "./dokumente.js";

const LICENSE = "CC-BY-4.0";

// Die Reihenfolge des Loses. Der Server nimmt einen Prüfwert, hier genügt eine einfache Mischung. Dieselbe Losnummer gibt immer dieselbe Reihe.
function place(lot, id) {
  let hash = 2166136261;
  for (const sign of `${lot}:${id}`) hash = Math.imul(hash ^ sign.charCodeAt(0), 16777619) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 2246822519) >>> 0;
  return (hash ^ (hash >>> 13)) >>> 0;
}

const WORDING = "2027-01"; // der heutige Wortlaut der Einwilligung

const authorView = ({ name, handle, headline, speaks_for, verification }, isOpen = true) => ({
  name,
  handle: isOpen ? handle : "",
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

// Ein Platz je Person. Wer für dieselbe Organisation spricht, teilt sich einen.
const placeOf = ({ document, edition }) => (edition.author.speaks_for ? `organisation:${edition.author.speaks_for.toLowerCase()}` : document.owner);

/** Hinaus geht die eingereichte Zusammenfassung, nicht die aus dem Entwurf. */
const shownContent = ({ content, summary }) => ("summary" in content ? { ...content, summary } : content);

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
    author: authorView(edition.author, newest !== null && edition.number !== null),
    interests: edition.author.interests,
    content: shownContent(edition),
    result: edition.result,
    result_now: null,
    same_with: edition.result?.model ?? null,
    card: edition.card ?? null,
    card_now: null,
    corrected_at: edition.corrected_at ?? null,
    statement: document.statement ?? null,
    license: LICENSE,
    published_at: edition.published_at,
    editions: document.editions
      .filter((entry) => entry.published_at)
      .map(({ number, state, published_at, change_note }) => ({ number, state, published_at, change_note }))
      .reverse(),
  };
}

// ---- Was das Team damit tut. Die Verwaltung (134) ruft es auf -----------------------------------------------------------------------------------------

/** Der Prüfwert einer Fassung. Der Server nimmt SHA-256, hier genügt etwas, das je Fassung anders ist. */
export const basisOf = (document, edition) =>
  Array.from(`${document.code}/${edition.number}`, (sign) => sign.charCodeAt(0).toString(16))
    .join("")
    .padEnd(64, "0");

const partOf = (edition) => {
  const { number, title, summary, change_note } = edition;
  return { number, title, summary, change_note, content: shownContent(edition) };
};

const needsTeam = (edition) => edition.state === "waiting" || edition.unread;

/** Fassungen, die auf das Team warten, Form Case. Mit `ref` genau diese eine, auch wenn sie längst erschienen ist. */
export function editionCases(state, ref = null) {
  return state.documents.flatMap((document) =>
    document.editions
      .filter((edition) => (ref === null ? needsTeam(edition) : ref === `${document.code}/${edition.number}`))
      .map((edition) => {
        const isNew = edition.state === "waiting";
        const last = document.editions.findLast((entry) => entry.published_at && entry.number < edition.number) ?? null;
        const { name, headline, speaks_for, verification } = edition.author;
        return {
          kind: isNew ? "edition" : "text_check",
          ref: `${document.code}/${edition.number}`,
          title: edition.title,
          urgency: isNew ? "normal" : "low",
          due_at: inDays(isNew ? 4 : 7, edition.submitted_at),
          minutes: isNew ? 4 : 1,
          count: 1,
          open_with: null,
          checks: [
            { label: "Person bestätigt", ok: true, detail: verification },
            { label: "Nachgerechnet", ok: edition.result !== null, detail: "" },
          ],
          details: {
            kind: document.kind,
            state: edition.state,
            place: null,
            author_id: document.owner,
            author: { name, headline, speaks_for, verification },
            interests: edition.author.interests ?? [],
            ...partOf(edition),
            basis: basisOf(document, edition),
            input: edition.content,
            previous: last && partOf(last),
            card: edition.card,
            card_before: last?.card ?? null,
            same_numbers: false,
          },
        };
      }),
  );
}

const DECISIONS = {
  approve: (edition) => {
    if (edition.state !== "waiting") throw new Refusal("conflict");
    if (edition.result === null) throw new Refusal("result_missing");
    Object.assign(edition, { state: "public", published_at: now() });
  },
  reject: (edition, ended, document) => {
    if (edition.state !== "waiting") throw new Refusal("conflict");
    Object.assign(edition, ended, { state: "rejected" });
    barDraft(document, ended.reason_code);
  },
  // Verbergen und Zeigen trifft alle Fassungen zusammen, auch zurückgezogene, denn die bleiben mit einem Vermerk lesbar
  hide: (edition, ended, document) => {
    const isReadable = (one) => one.state === "public" || (one.state === "withdrawn" && one.published_at);
    if (!isReadable(edition)) throw new Refusal("conflict");
    for (const entry of document.editions.filter(isReadable))
      Object.assign(entry, { before: { state: entry.state, ended_at: entry.ended_at } }, ended, { state: "hidden" });
    barDraft(document, ended.reason_code);
  },
  show: (edition, _ended, document) => {
    if (edition.state !== "hidden") throw new Refusal("conflict");
    for (const entry of document.editions.filter((one) => one.state === "hidden"))
      Object.assign(entry, { state: "public", ended_at: null, reason_code: null, reason: null }, entry.before);
    document.bars = [];
  },
  text_ok: (edition) => {
    if (!edition.unread) throw new Refusal("conflict");
    edition.unread = false;
  },
};

/** Ein Entscheid über eine Fassung, Form Decision. */
export function decideEdition(state, { code, number }, { decision, rule = null, reason = "", statement = null }) {
  const document = state.documents.find((entry) => entry.code === code);
  const edition = document?.editions.find((entry) => entry.number === Number(number));
  if (!edition) throw new Refusal("not_found");
  if (["reject", "hide"].includes(decision) && !rule) throw new Refusal("invalid", { field: "rule" });
  if (decision === "statement") {
    if (statement?.text?.trim() && !statement.by?.trim()) throw new Refusal("invalid", { field: "statement.by" });
    document.statement = statement?.text?.trim() ? { text: statement.text.trim(), by: statement.by.trim() } : null;
    return;
  }
  if (!DECISIONS[decision]) throw new Refusal("invalid", { field: "decision" });
  DECISIONS[decision](edition, { ended_at: now(), reason_code: rule, reason: reason.trim() || null }, document);
}

export const handlers = {
  setShare({ state, member, path, body }) {
    const document = ownDocument(state, member, path.id);
    if (body.on && document.link_gate) throw new Refusal("conflict");
    if (!body.on) document.share_token = null;
    else if (linkOf(document).state === "barred") throw new Refusal("not_allowed");
    else if (!document.share_token || body.renew) document.share_token = newId() + newId().slice(0, 6);
    return { share_token: document.share_token, link: linkOf(document) };
  },
  submitEdition({ state, member, path, body }) {
    const document = ownDocument(state, member, path.id);
    if (body.revision !== document.revision) throw new Refusal("conflict");
    if (body.consent.text_version !== WORDING) throw new Refusal("consent_missing", { field: "consent" });
    const profile = state.profiles[member.id];
    if (profile.interests === null) throw new Refusal("interests_missing", { field: "interests" });
    if (!body.summary.trim()) throw new Refusal("invalid", { field: "summary" });
    if (body.on_behalf && !profile.speaks_for) throw new Refusal("invalid", { field: "on_behalf" });
    // Eine wartende Fassung ersetzt die Person selbst.
    for (const entry of document.editions.filter(({ state }) => state === "waiting")) Object.assign(entry, { state: "withdrawn", ended_at: now() });
    document.is_unnamed = false; // wieder eingewilligt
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
      content: forOthers(document),
      card: waits ? null : last.card,
      result: waits ? null : last.result,
      unread: !waits,
      author: {
        ...profile,
        speaks_for: body.on_behalf ? profile.speaks_for : "",
        name: profile.display_name,
        verification: state.verifications.find((entry) => entry.member === member.id && entry.status === "confirmed")?.public_label ?? "",
      },
    };
    document.editions.push(edition);
    return editionView(edition);
  },
  withdrawEdition({ state, member, path, body }) {
    const document = ownDocument(state, member, path.id);
    const { editions } = document;
    const edition = editions.find((entry) => entry.number === Number(path.number));
    if (!edition) throw new Refusal("not_found");
    if (Boolean(edition.published_at) !== (body.what === "published") || edition.state === "rejected") throw new Refusal("conflict");
    // Wer Erschienenes zurückzieht, zieht alles zurück, auch was noch wartet. Wer eine wartende Fassung zurücknimmt, nur diese.
    for (const entry of edition.published_at ? editions : [edition]) Object.assign(entry, { state: "withdrawn", ended_at: entry.ended_at ?? now() });
    if (edition.published_at) document.share_token = null;
    return editionView(edition);
  },
  listPublished({ state, query }) {
    const lot = Number(query.lot ?? 1 + Math.floor(Math.random() * 9999));
    const words = (query.search ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const speaks = { self: (author) => !author.speaks_for, organisation: (author) => Boolean(author.speaks_for) }[query.speaks_for] ?? (() => true);
    const found = shown(state, query.kind).filter(({ document, edition }) => {
      const text = `${edition.title} ${edition.summary} ${edition.author.name}`.toLowerCase();
      return (
        words.every((word) => text.includes(word)) &&
        (!query.lever || edition.card.measures.includes(query.lever)) &&
        (!query.path || edition.card.legal_path.includes(query.path)) &&
        (!query.since || document.editions.find((entry) => entry.published_at).published_at >= query.since) &&
        speaks(edition.author)
      );
    });
    const places = Map.groupBy(found, placeOf);
    const order = [...places.keys()].sort((a, b) => place(lot, a) - place(lot, b));
    const all = shown(state, query.kind);
    return list(
      order.map((name) => {
        const [first] = places.get(name).sort((a, b) => place(lot, a.document.code) - place(lot, b.document.code));
        const others = all.filter((other) => placeOf(other) === name && other.document !== first.document);
        return { ...publicCard(state, first), more: others.map(({ document, edition }) => ({ code: document.code, title: edition.title })) };
      }),
      { lot, ...(query.kind === "proposal" ? { reference: REFERENCE.card } : {}) },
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
      return { code: document.code, kind: document.kind, state: "hidden", state_since: null, rule: edition.reason_code ?? null };
    if (edition.state === "withdrawn" && !query.edition)
      return { code: document.code, kind: document.kind, state: "withdrawn", state_since: edition.ended_at };
    return publicView(document, edition);
  },
  getShared({ state, body }) {
    const document = state.documents.find((entry) => entry.share_token !== null && entry.share_token === body.token && entry.deleted_at === null);
    if (!document || document.link_gate || linkOf(document).state !== "open") throw new Refusal("not_found");
    const profile = state.profiles[document.owner];
    const label = state.verifications.find((entry) => entry.member === document.owner && entry.status === "confirmed")?.public_label ?? "";
    const nobody = { handle: "", headline: "", speaks_for: "", name: "", verification: "" };
    const author = document.is_unnamed ? nobody : { ...profile, name: profile.display_name, verification: label };
    return {
      ...publicView(document, {
        number: null,
        state: "shared_draft",
        title: document.title,
        summary: document.draft.summary ?? "",
        content: forOthers(document),
        result: null,
        published_at: null,
        author,
      }),
      editions: [],
      newest: null,
      state_since: document.updated_at,
      interests: document.is_unnamed ? null : profile.interests,
    };
  },
  getPerson({ state, path }) {
    const [id, profile] = Object.entries(state.profiles).find(([, entry]) => entry.handle === path.handle) ?? [];
    const member = state.members.find((entry) => entry.id === id);
    if (!member?.verified || !profile.visible) throw new Refusal("not_found");
    if (!shown(state).some(({ document }) => document.owner === id)) throw new Refusal("not_found");
    if (member.blocked) return { state: "hidden" };
    const verification = state.verifications.find((entry) => entry.member === id && entry.status === "confirmed").public_label;
    return {
      state: "public",
      author: authorView({ ...profile, name: profile.display_name, verification }),
      about: profile.about,
      website: profile.website,
      interests: profile.interests,
      documents: shown(state)
        .filter(({ document }) => document.owner === id)
        .map((entry) => publicCard(state, entry)),
    };
  },
};
