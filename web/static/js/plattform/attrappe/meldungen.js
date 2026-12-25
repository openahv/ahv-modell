// Nachgestellt: melden, Rückmeldung geben, Antworten lesen, und was das Team damit tut. Gehört dem Baustein «meldungen» (134). Antwortet wie der Server,
// gleich.test.js vergleicht. Mails, Fristen und GitHub gibt es hier nicht.

import { CODE, inDays, list, newCode, newId, now, Refusal } from "../attrappe.js";
import { hasAhvNumber } from "../hilfe/angaben.js";
import {
  ABOUT_CONTENT,
  APPEAL_RESULTS,
  beginningOf,
  caseOf,
  deleteOn,
  dueAt,
  FOR_ALL_TO_READ,
  LEGAL,
  MAY_PAUSE,
  minutesOf,
  URGENT,
  urgencyOf,
} from "../hilfe/arten.js";
import { copyOf, profileCopy } from "../hilfe/beleg.js";
import { secretOf, TICKETS } from "./beispiele-meldungen.js";
import { forOthers } from "./dokumente.js";
import { exerciseTickets, heldInExercise } from "./uebungsfaelle.js";

const HELD = 15 / 1440; // so lange hält jemand im Team einen Fall, in Tagen
const invalid = (field) => new Refusal("invalid", { field });
const ago = (days) => inDays(-days);
const isOpen = (ticket) => ticket.state === "new" || ticket.state === "in_progress";
const keyOf = (ticket) => ticket.case_key ?? ticket.code;
const bySent = (a, b) => a.created_at.localeCompare(b.created_at);
const urgentFirst = (a, b) => Number(URGENT.has(b.kind)) - Number(URGENT.has(a.kind)) || bySent(a, b);
const AT_ONCE = 200; // so viele Meldungen schliesst ein Entscheid höchstens
const MOST = 50; // so viele Meldungen zeigt ein Fall
const keyFor = (ticket) => Object.values(caseOf(ticket) ?? {}).join(" ") || null;
const isInWork = (ticket) => ticket.github_issue !== null && !ticket.issue_closed;
const lastOf = (ticket) => ticket.messages.at(-1)?.author ?? null;

const EMPTY = {
  owner: null,
  subject: "",
  context: {},
  wants_reply: true,
  reporter_name: null,
  reply_email: null,
  state: "new",
  case_key: null,
  handled_by: null,
  handled_at: null,
  about: null, // um wen es geht
  document: null, // Kennung des Dokuments, um das es geht
  number: null,
  not_by: null, // nur beim Einspruch: wer zuerst entschied
  evidence: null,
  confirmed: false, // die Mail-Adresse
  github_issue: null,
  issue_closed: false,
  fixed_version: null,
  result: null,
  outcome: "",
  outcome_public: false,
  read_at: null,
  closed_at: null,
  delete_on: null,
  messages: [],
};

const KIND = { vorschlag: "proposal", grafik: "chart", folien: "deck" };
const NAME = { proposal: "vorschlag", chart: "grafik", deck: "folien" };
const documentOf = (state, code) => state.documents.find((entry) => entry.code === code) ?? null;
const lastPublic = (document) => document.editions.findLast(({ state, published_at: at }) => state === "public" && at);

/** Worum es geht, und woran der Fall es wiedererkennt. Bei einer Person bleibt nur ihre zufällige Kennung, nie der Name aus der Adresse. */
function aboutOf(state, said, token = null) {
  const [, what, name, number] = /^(person|vorschlag|grafik|folien|entwurf):([^/]+)(?:\/(\d+))?$/.exec(said.subject) ?? [];
  const nothing = { document: null, number: null, about: null, subject: said.subject, case_key: keyFor(said) };
  if (what === "person") {
    const about = Object.entries(state.profiles).find(([, profile]) => profile.handle === name)?.[0] ?? null;
    return { ...nothing, about, subject: "person", case_key: keyFor({ ...said, subject: about ? `person:${about}` : "" }) };
  }
  const document = what ? documentOf(state, name) : null;
  if (what === "entwurf") return { ...nothing, document: token && document?.share_token === token && !document.link_gate ? name : null };
  if (!document) return nothing;
  const edition = number ? document.editions.find((one) => one.number === Number(number) && one.published_at) : lastPublic(document);
  if (!edition) return nothing;
  const subject = `${NAME[document.kind]}:${name}/${edition.number}`; // die Kennung zählt, nicht die Art, die jemand nennt
  return { ...nothing, document: name, number: edition.number, subject, case_key: keyFor({ ...said, subject }) };
}

/** Wogegen sich ein Einspruch richtet. Wer hier zuerst entschied, ist immer die zweite Person im Team. */
function appealAgainst(state, said, member) {
  if (!member) throw new Refusal("not_signed_in");
  const [, what, name, number] = /^(vorschlag|grafik|folien):([^/]+)\/(\d+)$/.exec(said.subject) ?? [];
  const about = { document: null, number: null, about: null, subject: said.subject, not_by: "beispiel-team-2" };
  const isBlocked = state.members.find(({ id }) => id === member.id).blocked;
  if (said.subject === "konto" && isBlocked) return { ...about, about: member.id, case_key: keyFor({ ...said, subject: `konto:${member.id}` }) };
  if (said.subject === "person") {
    const proofs = state.verifications.filter((entry) => entry.member === member.id).map(({ status }) => status);
    const isRefused = !proofs.includes("confirmed") && (proofs.includes("rejected") || proofs.includes("revoked"));
    if (!state.members.find(({ id }) => id === member.id).hidden && !isRefused) throw new Refusal("not_found");
    return { ...about, about: member.id, case_key: keyFor({ ...said, subject: `person:${member.id}` }) };
  }
  const draft = documentOf(state, /^entwurf:([^/]+)$/.exec(said.subject)?.[1]);
  if (draft?.link_gate && draft.owner === member.id) return { ...about, document: draft.code, case_key: keyFor(said) };
  const document = what ? documentOf(state, name) : null;
  const isOwnWork = document?.owner === member.id && document.kind === KIND[what];
  const edition = isOwnWork ? document.editions.find((one) => one.number === Number(number)) : null;
  if (!edition || !["rejected", "hidden"].includes(edition.state)) throw new Refusal("not_found");
  if (edition.ended_at < ago(183)) throw new Refusal("conflict");
  return { ...about, document: name, number: edition.number, case_key: keyFor(said) };
}

function evidenceOf(state, kind, { document: code, number, about }) {
  if (!ABOUT_CONTENT.has(kind)) return null;
  if (about) return state.profiles[about].visible ? profileCopy({ headline: "", ...state.profiles[about] }) : null;
  const document = documentOf(state, code);
  if (!document) return null;
  const edition = document.editions.find((one) => one.number === number);
  if (!edition) return copyOf({ title: document.title }, forOthers(document));
  return copyOf({ name: edition.author.name, title: edition.title }, [edition.summary, edition.content]);
}

/** Worum es geht, mit dem Stand von heute. Vorläufig verborgen ist hier nie etwas, denn die Zeit steht still. */
function targetOf(state, { kind, document: code, number, about, subject }) {
  if (about && kind === "appeal" && subject === "konto") {
    const isBlocked = state.members.find(({ id }) => id === about)?.blocked;
    const block = state.log.find(({ action, object }) => action === "account.block" && object === `konto:${about}`);
    const { display_name: title } = state.profiles[about];
    const today = isBlocked ? { state: "blocked", reason: block?.reason || null } : { state: "active", reason: null };
    return { kind: "person", ref: about, title, paused: false, rule: null, ...today };
  }
  if (about) {
    const { display_name: title, visible } = state.profiles[about];
    const { hidden: isHidden = false, hidden_rule: rule = null, hidden_reason: reason = null } = state.members.find(({ id }) => id === about) ?? {};
    return {
      kind: "person",
      ref: about,
      title,
      state: isHidden ? "hidden" : visible ? "public" : "private",
      paused: false,
      rule,
      reason,
    };
  }
  const document = documentOf(state, code);
  // Endgültig Gelöschtes gehört niemandem mehr, und im Papierkorb gibt es keine Fassung mehr
  if (!document || document.owner === "" || (document.deleted_at && !subject.startsWith("entwurf:"))) return null;
  if (subject.startsWith("entwurf:")) {
    const { link_gate: gate, share_token: token, deleted_at: isInTrash, owner } = document;
    const today = gate ? "hidden" : token ? "public" : isInTrash ? "trash" : "private";
    const author = { id: owner, name: state.profiles[owner].display_name };
    return { kind: "draft", ref: code, title: "", state: today, paused: false, rule: gate?.rule ?? null, reason: gate?.reason ?? null, author };
  }
  const shown = document.editions.filter((one) => (kind === "appeal" ? one.number === number : one.published_at));
  const edition = shown.findLast((one) => one.state !== "withdrawn") ?? shown.at(-1);
  if (!edition) return null;
  const { title, state: today, reason_code: rule = null, reason = null } = edition;
  return { kind: "edition", ref: `${code}/${edition.number}`, title, state: today, paused: false, rule, reason };
}

const targetAmong = (state, tickets) => tickets.map((ticket) => targetOf(state, ticket)).find((target) => target !== null) ?? null;
const wasDeleted = ({ document, about, evidence }) => Boolean(document || about || evidence);

export function seed(state) {
  // Wer übt, bekommt die Übungsfälle, dazu, was schon erledigt ist oder bei der Entwicklung liegt
  const exercise = exerciseTickets(newCode);
  const examples = exercise ? [...TICKETS.filter((one) => one.closed_at !== undefined || one.state === "waiting"), ...exercise] : TICKETS;
  const held = exercise ? heldInExercise() : new Set();
  state.tickets = examples.map(({ at, due_from = at, read = false, messages = [], closed_at: closed = null, ...example }) => {
    const created_at = ago(at);
    const talk = messages.map((message) => ({ author: message.author, body: message.body, created_at: ago(message.at) }));
    const updated_at = talk.at(-1)?.created_at ?? created_at;
    return {
      ...EMPTY,
      ...example,
      key: example.code,
      secret: secretOf(example.code),
      ...aboutOf(state, { ...EMPTY, ...example }),
      state: closed === null ? (example.state ?? "new") : "closed",
      issue_closed: example.github_issue !== undefined && example.state === "in_progress", // ist die Entwicklung fertig, liegt der Fall wieder hier
      due_at: dueAt(example.kind, ago(due_from)),
      ...(held.has(example.code) ? { handled_by: "beispiel-team-2", handled_at: now() } : {}),
      created_at,
      updated_at,
      closed_at: closed === null ? null : ago(closed),
      delete_on: closed === null ? null : deleteOn(example.kind, ago(closed)),
      read_at: read ? updated_at : null,
      messages: talk,
    };
  });
}

/** In den Ferien des Teams gilt eine Frist erst am Tag danach. Dringendes verschiebt sich nie. */
function shifted(state, { kind, due_at }) {
  const { away_from: from, away_until: until } = state.settings;
  const isAway = from <= due_at.slice(0, 10) && due_at.slice(0, 10) <= until;
  return !URGENT.has(kind) && isAway ? inDays(1, `${until}T00:00:00.000Z`) : due_at;
}
const isNews = (ticket) => ticket.messages.some(({ author, created_at }) => author === "team" && created_at > (ticket.read_at ?? ""));

const needsCode = (ticket) =>
  MAY_PAUSE.has(ticket.kind) &&
  ticket.state !== "closed" &&
  ticket.owner === null &&
  Boolean(ticket.reply_email && ticket.reporter_name) &&
  !ticket.confirmed;

export const ticketView = (state, ticket) => ({
  code: ticket.code,
  kind: ticket.kind,
  subject: ticket.subject,
  body: ticket.body,
  context: ticket.context,
  state: ticket.state,
  due_at: shifted(state, ticket),
  wants_reply: ticket.wants_reply,
  new_answer: isNews(ticket),
  result: ticket.result,
  outcome: ticket.outcome,
  github_issue: ticket.issue_closed ? null : ticket.github_issue,
  fixed_version: ticket.fixed_version,
  delete_on: ticket.delete_on,
  asks_code: needsCode(ticket),
  created_at: ticket.created_at,
  messages: ticket.messages,
});

/** Hinweise nach dem Anmelden, für die Sitzung. */
export const noticesFor = (state, memberId) =>
  state.tickets
    .filter((ticket) => ticket.owner === memberId && isNews(ticket))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map(({ code }) => ({ kind: "ticket_answered", code }));

/** Eigene Meldungen, für «Meine Daten». */
export const exportFor = (state, memberId) => ({
  tickets: state.tickets.filter((entry) => entry.owner === memberId).map((entry) => ticketView(state, entry)),
});

// ---- Senden und lesen -----------------------------------------------------------------------------------------------------------------------

/** Die Meldung, die man lesen darf: mit dem Schlüssel oder mit dem Konto, mit dem sie gesendet ist. */
function readable(state, member, code, secret) {
  const ticket = state.tickets.find((entry) => entry.code === code);
  if (!ticket || !(ticket.secret === secret || (member && ticket.owner === member.id))) throw new Refusal("not_found");
  return ticket;
}

function append(ticket, body) {
  if (lastOf(ticket) === "sender" && ticket.messages.at(-1).body === body) return;
  ticket.messages.push({ author: "sender", body, created_at: now() });
  if (ticket.state === "waiting" || ticket.state === "closed") ticket.due_at = dueAt(ticket.kind, now());
  Object.assign(ticket, { state: ticket.state === "new" ? "new" : "in_progress", closed_at: null, delete_on: null, updated_at: now() });
}

function createTicket({ state, member, body }) {
  const { kind, subject: spot = "", context, wants_reply = true, reporter_name = null, reply_email = null, with_account = false } = body;
  if (FOR_ALL_TO_READ.has(kind) && !state.switches.tickets) throw new Refusal("paused", { retryAfter: 3600 });
  const text = body.body.trim();
  if (!text) throw invalid("body");
  if (reporter_name && !ABOUT_CONTENT.has(kind)) throw invalid("reporter_name");
  for (const [field, value] of Object.entries({ body: text, context: JSON.stringify(context), reporter_name: reporter_name ?? "" }))
    if (hasAhvNumber(value)) throw invalid(field);
  const isAppeal = kind === "appeal";
  const placed = { kind, subject: spot, context, body: text, wants_reply };
  const about = isAppeal ? appealAgainst(state, placed, member) : aboutOf(state, placed, body.share_token);
  const said = {
    kind,
    ...about,
    evidence: evidenceOf(state, kind, about),
    context,
    body: text,
    wants_reply,
    reporter_name: reporter_name?.trim() || null,
    reply_email: reply_email?.trim().toLowerCase() || null,
    owner: with_account || isAppeal ? (member?.id ?? null) : null,
    updated_at: now(),
  };
  const isUntouched = (one) => one.state === "new" && one.handled_at === null && !one.messages.length;
  const isSameBesidesText = (one) =>
    ["kind", "subject", "about", "wants_reply", "reporter_name", "reply_email", "owner"].every((name) => one[name] === said[name]) &&
    JSON.stringify(one.context) === JSON.stringify(context);
  let key = body.client_key;
  let ticket = state.tickets.find((entry) => entry.key === key);
  // Hat das Team sie schon gesehen und die Person mehr als den Text geändert, ist es eine eigene Meldung
  while (ticket && !isUntouched(ticket) && !isSameBesidesText(ticket)) {
    key += "+";
    ticket = state.tickets.find((entry) => entry.key === key);
  }
  if (!ticket) {
    ticket = {
      ...EMPTY,
      ...said,
      key,
      secret: newId(),
      code: newCode(),
      due_at: dueAt(kind, now()),
      created_at: now(),
      messages: [],
    };
    state.tickets.push(ticket);
  } else if (isUntouched(ticket)) Object.assign(ticket, said, ticket.kind === kind ? {} : { due_at: dueAt(kind, now()) });
  else if (ticket.body !== text) append(ticket, text);
  return {
    code: ticket.code,
    secret: ticket.secret,
    due_at: shifted(state, ticket),
    with_account: ticket.owner !== null,
    asks_code: needsCode(ticket),
  };
}

function outcomes(state) {
  const known = (ticket) => ticket.result === null;
  return state.tickets
    .filter((ticket) => ticket.outcome_public)
    .map((ticket) => ({ ticket, at: ticket.closed_at ?? ticket.updated_at }))
    .sort((a, b) => Number(known(b.ticket)) - Number(known(a.ticket)) || b.at.localeCompare(a.at))
    .map(({ ticket, at }) => ({
      code: ticket.code,
      spot: ticket.subject,
      outcome: ticket.outcome,
      result: known(ticket) ? "known" : ["fixed", "as_intended"].includes(ticket.result) ? ticket.result : "explained",
      month: at.slice(0, 7),
      version: ticket.fixed_version,
      decision: /\b[A-Z]-\d{1,2}\.\d{1,2}\b/.exec(ticket.outcome)?.[0] ?? null,
    }));
}

export const handlers = {
  listOutcomes: ({ state }) => list(outcomes(state)),
  listTickets: ({ state, member }) =>
    list(
      state.tickets
        .filter((entry) => entry.owner === member.id)
        .sort((a, b) => bySent(b, a))
        .map((entry) => ticketView(state, entry)),
    ),
  createTicket,
  readTicketStates: ({ state, body }) =>
    list(
      body.items.flatMap(({ code, secret }) =>
        state.tickets
          .filter((entry) => entry.code === code && entry.secret === secret)
          .map((entry) => ({ code, state: entry.state, new_answer: isNews(entry) })),
      ),
    ),
  readTicket({ state, member, path, body }) {
    const ticket = readable(state, member, path.code, body.secret);
    const view = structuredClone(ticketView(state, ticket));
    if (view.new_answer) ticket.read_at = ticket.messages.at(-1).created_at;
    return view;
  },
  answerTicket({ state, member, path, body }) {
    const ticket = readable(state, member, path.code, body.secret);
    const text = body.body.trim();
    if (!text || hasAhvNumber(text)) throw invalid("body");
    append(ticket, text);
    return ticketView(state, ticket);
  },
  confirmTicketEmail({ state, member, path, body }) {
    const ticket = readable(state, member, path.code, body.secret);
    if (body.code !== CODE) throw new Refusal("code_wrong", { field: "code" });
    ticket.confirmed = true;
  },
  withdrawTicket({ state, member, path, body }) {
    const ticket = readable(state, member, path.code, body.secret);
    if (LEGAL.has(ticket.kind) && (ticket.state !== "closed" || ticket.result === "hidden")) throw new Refusal("conflict");
    if (ticket.outcome_public) Object.assign(ticket, { body: null, context: {}, messages: [], owner: null, secret: newId(), wants_reply: false });
    else state.tickets = state.tickets.filter((entry) => entry !== ticket);
  },
};

// ---- Beim Team ------------------------------------------------------------------------------------------------------------------------------

const heldBy = (tickets) => tickets.find(({ handled_by, handled_at }) => handled_by !== null && handled_at > ago(HELD))?.handled_by ?? null;
const inCase = (state, ticket) => state.tickets.filter((entry) => isOpen(entry) && keyOf(entry) === keyOf(ticket)).sort(urgentFirst);

function reasonOf(ticket) {
  if (lastOf(ticket) === "sender") return "person_wrote";
  if (ticket.issue_closed) return "issue_closed";
  return lastOf(ticket) === null ? "new" : "open";
}

const soonest = (tickets) => tickets.map(({ due_at }) => due_at).sort()[0];

function caseBase(state, tickets) {
  const [first] = tickets;
  const due_at = soonest(tickets);
  const holder = heldBy(tickets);
  return {
    kind: "ticket",
    ref: first.code,
    title: beginningOf(first.body ?? first.outcome),
    urgency: urgencyOf(first.kind, tickets.filter(({ created_at }) => created_at > ago(1)).length),
    due_at: shifted(state, { kind: first.kind, due_at }),
    minutes: minutesOf(first.kind, tickets.length),
    count: tickets.length,
    open_with: holder && (state.profiles[holder]?.display_name ?? null),
    checks: [],
  };
}
const changedAt = (tickets) =>
  tickets
    .map(({ updated_at }) => updated_at)
    .sort()
    .at(-1);

/** Alles Offene, ein Eintrag je Fall. */
export function ticketCases(state) {
  const heads = state.tickets.filter((ticket) => isOpen(ticket) && inCase(state, ticket)[0] === ticket);
  return heads
    .map((ticket) => inCase(state, ticket))
    .sort((a, b) => soonest(a).localeCompare(soonest(b)))
    .map((tickets) => ({
      ...caseBase(state, tickets),
      details: {
        kind: tickets[0].kind,
        subject: tickets[0].subject,
        reason: reasonOf(tickets[0]),
        wants_reply: tickets.some((ticket) => ticket.wants_reply),
        changed_at: changedAt(tickets),
      },
    }));
}

const reportOf = (ticket) => ({
  code: ticket.code,
  kind: ticket.kind,
  subject: ticket.subject,
  body: ticket.body,
  context: ticket.context,
  state: ticket.state,
  created_at: ticket.created_at,
  closed_at: ticket.closed_at,
  wants_reply: ticket.wants_reply,
  has_contact: ticket.reporter_name !== null || ticket.reply_email !== null || ticket.owner !== null,
  with_account: ticket.owner !== null,
  person_gone: 0,
  messages: ticket.messages,
});

const alike = (state, ticket) =>
  ticket.subject && FOR_ALL_TO_READ.has(ticket.kind)
    ? state.tickets
        .filter((entry) => entry.subject === ticket.subject && FOR_ALL_TO_READ.has(entry.kind) && !isOpen(entry) && entry !== ticket)
        .sort((a, b) => Number(b.state === "waiting") - Number(a.state === "waiting") || b.updated_at.localeCompare(a.updated_at))
        .slice(0, 3)
        .map((entry) => ({
          code: entry.code,
          kind: entry.kind,
          state: entry.state,
          github_issue: entry.issue_closed ? null : entry.github_issue,
          result: entry.result,
          outcome: entry.outcome,
          fixed_version: entry.fixed_version,
          closed_at: entry.closed_at,
          answer: entry.messages.findLast(({ author }) => author === "team")?.body ?? null,
          outcome_public: entry.outcome_public,
        }))
    : [];

/** Die Meldung, an der eine Kopie aus einem privaten Entwurf hängt. Wer den Fall liest, liest auch sie. */
export function draftCopyIn(state, code) {
  const ticket = state.tickets.find((entry) => entry.code === code);
  const [first] = ticket && isOpen(ticket) ? inCase(state, ticket) : [ticket];
  return first?.evidence && first.subject.startsWith("entwurf:") ? first.code : null;
}

/** Ein Fall mit allem, was das Team dazu braucht. Null, wenn es ihn nicht gibt. */
export function ticketCase(state, code) {
  const ticket = state.tickets.find((entry) => entry.code === code);
  if (!ticket) return null;
  const tickets = isOpen(ticket) ? inCase(state, ticket) : [ticket];
  const [first] = tickets;
  const shown = tickets.slice(0, MOST);
  const target = targetAmong(state, shown);
  const told = shown.find((entry) => entry.outcome_public) ?? first;
  return {
    ...caseBase(state, tickets),
    details: {
      kind: first.kind,
      subject: first.subject,
      state: ticket.state,
      reason: isOpen(ticket) ? reasonOf(first) : "done",
      seen: changedAt(shown),
      held_by: heldBy(tickets),
      github_issue: first.github_issue,
      result: first.result,
      outcome: told.outcome,
      outcome_public: told.outcome_public,
      may_publish: FOR_ALL_TO_READ.has(first.kind),
      target,
      deleted: target === null && shown.some(wasDeleted),
      evidence: first.evidence,
      reports: shown.map(reportOf),
      alike: alike(state, ticket),
    },
  };
}

function take(state, ticket, { over = false }, by) {
  if (isForOthers(state, ticket.code, by)) return null;
  const tickets = inCase(state, ticket);
  const holder = heldBy(tickets);
  if (!tickets.length || (holder && holder !== by.id && !over)) throw new Refusal("conflict");
  for (const entry of state.tickets) if (entry.handled_by === by.id) entry.handled_by = null;
  for (const entry of tickets) Object.assign(entry, { handled_by: by.id, handled_at: now() });
  const object = `meldung:${ticket.code}`;
  if (holder === by.id) return null; // nur nochmals geladen
  return holder
    ? { action: "ticket.take_over", object, reason: "war bei jemand anderem offen" }
    : { action: "ticket.take", object, reason: "zum Bearbeiten geöffnet" };
}

const isAbout = (state, ticket, by) => [ticket.about, documentOf(state, /:([^/]{6})/.exec(ticket.subject)?.[1])?.owner].includes(by.id);
const isOwn = (state, ticket, by) => [ticket.owner, ticket.not_by].includes(by.id) || isAbout(state, ticket, by);
/** Entscheidet darüber eine andere Person im Team? */
export function isForOthers(state, code, by) {
  const ticket = state.tickets.find((entry) => entry.code === code);
  return (isOpen(ticket) ? inCase(state, ticket) : [ticket]).every((one) => isOwn(state, one, by));
}
const wordsOf = ({ body }) => (body ?? "").toLowerCase().replace(/\s+/g, " ").trim();

/** Die Meldungen, für die ein Entscheid gilt: gesehen, genannt und nicht die eigenen. Von den weiteren nur jene, die Wort für Wort dasselbe sagen. */
function chosenFrom(state, ticket, { seen, codes = null }, by) {
  const open = inCase(state, ticket).slice(0, AT_ONCE);
  const holder = heldBy(open);
  if (holder && holder !== by.id) throw new Refusal("conflict");
  const chosen = open.filter(({ code, updated_at }, place) => updated_at <= seen && (codes === null ? place < MOST : codes.includes(code)));
  const said = new Set(chosen.map(wordsOf));
  const same = open
    .slice(MOST)
    .filter((one) => !chosen.includes(one) && one.updated_at <= one.created_at && one.body !== null && said.has(wordsOf(one)));
  if (!chosen.length) throw new Refusal("conflict");
  const others = [...chosen, ...same].filter((one) => !isOwn(state, one, by));
  if (!others.length) throw new Refusal("not_allowed");
  return others;
}

/** So steht ein Ergebnis im Protokoll. */
export const RESULTS = {
  fixed: "behoben",
  explained: "erklärt",
  as_intended: "bewusst so",
  hidden: "verborgen",
  kept: "bleibt sichtbar",
  no_action: "nichts zu tun",
};
const OF_APPEAL = { fixed: "Einspruch gutgeheissen", as_intended: "der Entscheid bleibt" };
const howMany = (tickets, word = "") => [word, tickets.length > 1 ? `${tickets.length} Meldungen` : ""].filter(Boolean).join(", ");

/** Was sich ändert und welcher Grund im Protokoll steht, je Entscheid. */
const DECISIONS = {
  answer(tickets, { outcome }, text) {
    if (!text && outcome === undefined) throw invalid("message");
    return {
      state: isInWork(tickets[0]) ? "waiting" : "in_progress",
      due_at: dueAt(tickets[0].kind, now()),
      reason: howMany(tickets, "der Fall bleibt offen"),
    };
  },
  ask(tickets, _decision, text) {
    if (!text) throw invalid("message");
    if (!tickets.some(({ wants_reply }) => wants_reply)) throw invalid("do");
    return { state: "waiting", reason: howMany(tickets, "wartet auf die Person") };
  },
  close(tickets, { result, fixed_version }, text) {
    const isAppeal = tickets[0].kind === "appeal";
    if (!result || (isAppeal && !APPEAL_RESULTS.has(result))) throw invalid("result");
    if (!text && tickets.some(({ wants_reply }) => wants_reply)) throw invalid("message");
    return {
      state: "closed",
      result,
      fixed_version: fixed_version?.trim() || null,
      reason: howMany(tickets, (isAppeal ? OF_APPEAL : RESULTS)[result]),
    };
  },
  issue(tickets, { number }, text) {
    if (!tickets.every(({ kind }) => FOR_ALL_TO_READ.has(kind))) throw invalid("number");
    if (!text && tickets.some(({ wants_reply, github_issue }) => wants_reply && github_issue === null)) throw invalid("message");
    return {
      state: "waiting",
      github_issue: number,
      issue_closed: false,
      result: null,
      fixed_version: null,
      reason: howMany(tickets, `Eintrag ${number}`),
    };
  },
};

/** «Verborgen» gilt erst, wenn der Inhalt wirklich verborgen ist, und «bleibt sichtbar» nur, solange es ihn gibt und ihn niemand verborgen hat. */
function checkContent(state, tickets, { result }) {
  if (tickets[0].kind === "appeal" && result === "fixed" && ["hidden", "blocked"].includes(targetOf(state, tickets[0])?.state))
    throw invalid("result");
  if (result === "hidden" && targetAmong(state, tickets)?.state !== "hidden") throw invalid("result");
  for (const ticket of tickets.filter(({ kind }) => ABOUT_CONTENT.has(kind))) {
    const today = targetOf(state, ticket)?.state;
    if (result === "hidden" ? today && today !== "hidden" : result === "kept" && (today ? today === "hidden" : wasDeleted(ticket)))
      throw invalid("result");
  }
}

/** Schreibt einen Entscheid. Gibt zurück, was ins Protokoll gehört. */
export function decideTicket(state, code, decision, by) {
  const ticket = state.tickets.find((entry) => entry.code === code);
  if (!ticket) throw new Refusal("not_found");
  if (decision.do === "take") return take(state, ticket, decision, by);
  if (decision.do === "outcome") return changeOutcome(state, ticket, decision, by);
  if (!decision.seen) throw invalid("seen");
  const text = decision.message?.trim() ?? "";
  if (hasAhvNumber(text)) throw invalid("message");
  if (decision.do === "merge") return merge(state, ticket, decision, text, by);
  const tickets = chosenFrom(state, ticket, decision, by);
  const { reason, ...change } = DECISIONS[decision.do](tickets, decision, text);
  if (decision.do === "close") checkContent(state, tickets, decision);
  const outcome = decision.outcome?.trim();
  if (decision.outcome_public && !(outcome ?? tickets[0].outcome)) throw invalid("outcome");
  if ((outcome || decision.outcome_public) && !tickets.every(({ kind }) => FOR_ALL_TO_READ.has(kind))) throw invalid("outcome");
  if (decision.outcome_public !== undefined) for (const entry of inCase(state, ticket)) entry.outcome_public = false;
  for (const [index, entry] of tickets.entries()) {
    if (text) entry.messages.push({ author: "team", body: text, created_at: now() });
    if (outcome !== undefined) entry.outcome = outcome;
    if (outcome !== undefined || decision.outcome_public !== undefined)
      entry.outcome_public = index === 0 ? (decision.outcome_public ?? entry.outcome_public) : false;
    Object.assign(entry, { handled_by: null, handled_at: now(), updated_at: now(), closed_at: null, delete_on: null });
    const wasHidden = entry.result === "hidden" && change.result !== "kept"; // was verborgen ist, bleibt es
    for (const [name, value] of Object.entries(change)) if (!(wasHidden && name === "result")) entry[name] = value;
    if (entry.state === "closed") Object.assign(entry, { closed_at: now(), delete_on: deleteOn(entry.kind, now()) });
  }
  return { action: `ticket.${decision.do}`, object: `meldung:${tickets[0].code}`, reason };
}

/** Ändert die öffentliche Zeile oder nimmt sie weg, auch wenn der Fall längst zu ist. */
function changeOutcome(state, ticket, { outcome, outcome_public: isPublic }, by) {
  if (isOwn(state, ticket, by)) throw new Refusal("not_allowed");
  if (outcome === undefined && isPublic === undefined) throw invalid("outcome");
  if (isPublic && !(outcome?.trim() ?? ticket.outcome)) throw invalid("outcome");
  if ((outcome?.trim() || isPublic) && !FOR_ALL_TO_READ.has(ticket.kind)) throw invalid("outcome");
  if (outcome !== undefined) ticket.outcome = outcome.trim();
  if (isPublic !== undefined && isOpen(ticket)) for (const entry of inCase(state, ticket)) entry.outcome_public = false;
  if (isPublic !== undefined) ticket.outcome_public = isPublic;
  return { action: "ticket.outcome", object: `meldung:${ticket.code}`, reason: isPublic === false ? "nicht mehr öffentlich" : "neuer Satz" };
}

function merge(state, ticket, decision, text, by) {
  const target = state.tickets.find((entry) => entry.code === decision.into && entry.state !== "closed");
  const waits = target?.state === "waiting" && isInWork(target);
  if ([target?.kind, ticket.kind].includes("appeal")) throw invalid("into");
  if (!target || (!waits && keyOf(target) === keyOf(ticket)) || FOR_ALL_TO_READ.has(target.kind) !== FOR_ALL_TO_READ.has(ticket.kind))
    throw invalid("into");
  const tickets = chosenFrom(state, ticket, decision, by);
  for (const entry of tickets) {
    if (text) entry.messages.push({ author: "team", body: text, created_at: now() });
    Object.assign(entry, {
      state: waits ? "waiting" : "in_progress",
      ...(waits ? { github_issue: target.github_issue, issue_closed: false, fixed_version: null } : {}),
      result: waits && entry.result !== "hidden" ? null : entry.result,
      case_key: keyOf(target),
      due_at: [entry.due_at, target.due_at].sort()[0],
      handled_by: null,
      handled_at: now(),
      updated_at: now(),
    });
  }
  return { action: "ticket.merge", object: `meldung:${tickets[0].code}`, reason: howMany(tickets, `zu ${target.code}`) };
}

/** Wer die Meldung geschickt hat. Wer selbst gemeldet ist, erfährt es hier nie. */
export const contactOf = (state, code, by) => {
  const ticket = state.tickets.find((entry) => entry.code === code);
  if (isAbout(state, ticket, by)) throw new Refusal("not_allowed");
  const { reporter_name: name, reply_email: email, owner } = ticket;
  return { name: name ?? null, email: email ?? null, account: owner ? { id: owner, name: state.profiles[owner]?.display_name ?? "" } : null };
};
