// Nachgestellt: melden, Rückmeldung geben, Antworten lesen, und was das Team damit tut. Gehört dem Baustein «meldungen» (134). Antwortet wie der Server,
// gleich.test.js vergleicht. Mails, Fristen und GitHub gibt es hier nicht.

import { inDays, list, newCode, newId, now, Refusal } from "../attrappe.js";
import { hasAhvNumber } from "../hilfe/angaben.js";
import { ABOUT_CONTENT, beginningOf, caseOf, deleteOn, dueAt, FOR_ALL_TO_READ, LEGAL, minutesOf, URGENT, urgencyOf } from "../hilfe/arten.js";
import { secretOf, TICKETS } from "./beispiele-meldungen.js";
import { exerciseTickets, heldInExercise } from "./uebungsfaelle.js";

const HELD = 15 / 1440; // so lange hält jemand im Team einen Fall, in Tagen
const invalid = (field) => new Refusal("invalid", { field });
const ago = (days) => inDays(-days);
const isOpen = (ticket) => ticket.state === "new" || ticket.state === "in_progress";
const keyOf = (ticket) => ticket.case_key ?? ticket.code;
const bySent = (a, b) => a.created_at.localeCompare(b.created_at);
const keyFor = (ticket) => Object.values(caseOf(ticket) ?? {}).join(" ") || null;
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
  github_issue: null,
  fixed_version: null,
  result: null,
  outcome: "",
  outcome_public: false,
  read_at: null,
  closed_at: null,
  delete_on: null,
  messages: [],
};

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
      case_key: keyFor({ ...EMPTY, ...example }),
      state: closed === null ? (example.state ?? "new") : "closed",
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
  const away = state.settings.away_until;
  return !URGENT.has(kind) && due_at.slice(0, 10) <= away ? inDays(1, `${away}T00:00:00.000Z`) : due_at;
}
const isNews = (ticket) => ticket.messages.some(({ author, created_at }) => author === "team" && created_at > (ticket.read_at ?? ""));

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
  github_issue: ticket.github_issue,
  fixed_version: ticket.fixed_version,
  delete_on: ticket.delete_on,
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
  const { kind, subject = "", context, wants_reply = true, reporter_name = null, reply_email = null, with_account = false } = body;
  if (FOR_ALL_TO_READ.has(kind) && !state.switches.tickets) throw new Refusal("paused", { retryAfter: 3600 });
  const text = body.body.trim();
  if (!text) throw invalid("body");
  if (kind === "appeal") throw invalid("kind");
  if (reporter_name && !ABOUT_CONTENT.has(kind)) throw invalid("reporter_name");
  for (const [field, value] of Object.entries({ body: text, context: JSON.stringify(context), reporter_name: reporter_name ?? "" }))
    if (hasAhvNumber(value)) throw invalid(field);
  const said = {
    kind,
    subject,
    context,
    body: text,
    wants_reply,
    reporter_name: reporter_name?.trim() || null,
    reply_email: reply_email?.trim().toLowerCase() || null,
    owner: with_account ? (member?.id ?? null) : null,
    case_key: keyFor({ kind, subject, body: text, context, wants_reply }),
    updated_at: now(),
  };
  let ticket = state.tickets.find((entry) => entry.key === body.client_key);
  if (!ticket) {
    ticket = {
      ...EMPTY,
      ...said,
      key: body.client_key,
      secret: newId(),
      code: newCode(),
      due_at: dueAt(kind, now()),
      created_at: now(),
      messages: [],
    };
    state.tickets.push(ticket);
  } else if (ticket.state === "new" && ticket.handled_at === null && !ticket.messages.length)
    Object.assign(ticket, said, ticket.kind === kind ? {} : { due_at: dueAt(kind, now()) });
  else if (ticket.body !== text) append(ticket, text);
  return { code: ticket.code, secret: ticket.secret, due_at: shifted(state, ticket) };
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
  confirmTicketEmail: () => null,
  withdrawTicket({ state, member, path, body }) {
    const ticket = readable(state, member, path.code, body.secret);
    if (LEGAL.has(ticket.kind) && (ticket.state !== "closed" || ticket.result === "hidden")) throw new Refusal("conflict");
    if (ticket.outcome_public) Object.assign(ticket, { body: null, context: {}, messages: [], owner: null, secret: newId(), wants_reply: false });
    else state.tickets = state.tickets.filter((entry) => entry !== ticket);
  },
};

// ---- Beim Team ------------------------------------------------------------------------------------------------------------------------------

const heldBy = (tickets) => tickets.find(({ handled_by, handled_at }) => handled_by !== null && handled_at > ago(HELD))?.handled_by ?? null;
const inCase = (state, ticket) => state.tickets.filter((entry) => isOpen(entry) && keyOf(entry) === keyOf(ticket)).sort(bySent);

function reasonOf(ticket) {
  if (lastOf(ticket) === "sender") return "person_wrote";
  if (ticket.github_issue !== null) return "issue_closed";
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
    title: beginningOf(first.body ?? ""),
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
  evidence: null,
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
          github_issue: entry.github_issue,
          result: entry.result,
          outcome: entry.outcome,
          fixed_version: entry.fixed_version,
          closed_at: entry.closed_at,
          answer: entry.messages.findLast(({ author }) => author === "team")?.body ?? null,
          outcome_public: entry.outcome_public,
        }))
    : [];

/** Ein Fall mit allem, was das Team dazu braucht. Null, wenn es ihn nicht gibt. */
export function ticketCase(state, code) {
  const ticket = state.tickets.find((entry) => entry.code === code);
  if (!ticket) return null;
  const tickets = isOpen(ticket) ? inCase(state, ticket) : [ticket];
  return {
    ...caseBase(state, tickets),
    details: {
      kind: ticket.kind,
      subject: ticket.subject,
      state: ticket.state,
      reason: isOpen(ticket) ? reasonOf(tickets[0]) : "done",
      seen: changedAt(tickets),
      held_by: heldBy(tickets),
      github_issue: ticket.github_issue,
      result: ticket.result,
      outcome: ticket.outcome,
      outcome_public: ticket.outcome_public,
      may_publish: FOR_ALL_TO_READ.has(ticket.kind),
      reports: tickets.slice(0, 50).map(reportOf),
      alike: alike(state, ticket),
    },
  };
}

function take(state, ticket, { over = false }, by) {
  const tickets = inCase(state, ticket);
  const holder = heldBy(tickets);
  if (!tickets.length || (holder && holder !== by.id && !over)) throw new Refusal("conflict");
  for (const entry of state.tickets) if (entry.handled_by === by.id) entry.handled_by = null;
  for (const entry of tickets) Object.assign(entry, { handled_by: by.id, handled_at: now() });
}

/** Die Meldungen, für die ein Entscheid gilt: gesehen, genannt und nicht die eigenen. */
function chosenFrom(state, ticket, { seen, codes = null }, by) {
  const open = inCase(state, ticket);
  const holder = heldBy(open);
  if (holder && holder !== by.id) throw new Refusal("conflict");
  const same = open.filter(({ code, updated_at }) => updated_at <= seen && (codes === null || codes.includes(code)));
  if (!same.length) throw new Refusal("conflict");
  const others = same.filter(({ owner }) => owner !== by.id);
  if (!others.length) throw new Refusal("not_allowed");
  return others;
}

const RESULTS = {
  fixed: "behoben",
  explained: "erklärt",
  as_intended: "bewusst so",
  hidden: "verborgen",
  kept: "bleibt sichtbar",
  no_action: "ohne Folge",
};
const howMany = (tickets, word = "") => [word, tickets.length > 1 ? `${tickets.length} Meldungen` : ""].filter(Boolean).join(", ");

/** Was sich ändert und welcher Grund im Protokoll steht, je Entscheid. */
const DECISIONS = {
  answer(tickets, { outcome }, text) {
    if (!text && outcome === undefined) throw invalid("message");
    return { state: tickets[0].github_issue === null ? "in_progress" : "waiting", due_at: dueAt(tickets[0].kind, now()), reason: howMany(tickets) };
  },
  ask(tickets, _decision, text) {
    if (!text) throw invalid("message");
    if (!tickets.some(({ wants_reply }) => wants_reply)) throw invalid("do");
    return { state: "waiting", reason: howMany(tickets) };
  },
  close(tickets, { result, fixed_version }, text) {
    if (!result) throw invalid("result");
    if (!text && tickets.some(({ wants_reply }) => wants_reply)) throw invalid("message");
    return { state: "closed", result, fixed_version: fixed_version?.trim() || null, reason: howMany(tickets, RESULTS[result]) };
  },
  issue(tickets, { number }, text) {
    if (!tickets.every(({ kind }) => FOR_ALL_TO_READ.has(kind))) throw invalid("number");
    if (!text && tickets.some(({ wants_reply, github_issue }) => wants_reply && github_issue === null)) throw invalid("message");
    return { state: "waiting", github_issue: number, reason: howMany(tickets, `Eintrag ${number}`) };
  },
};

/** Schreibt einen Entscheid. Gibt zurück, was ins Protokoll gehört. */
export function decideTicket(state, code, decision, by) {
  const ticket = state.tickets.find((entry) => entry.code === code);
  if (!ticket) throw new Refusal("not_found");
  if (decision.do === "take") return take(state, ticket, decision, by);
  if (!decision.seen) throw invalid("seen");
  const text = decision.message?.trim() ?? "";
  if (hasAhvNumber(text)) throw invalid("message");
  if (decision.do === "merge") return merge(state, ticket, decision, text, by);
  const tickets = chosenFrom(state, ticket, decision, by);
  const { reason, ...change } = DECISIONS[decision.do](tickets, decision, text);
  const outcome = decision.outcome?.trim();
  if (decision.outcome_public && !(outcome ?? tickets[0].outcome)) throw invalid("outcome");
  if ((outcome || decision.outcome_public) && !tickets.every(({ kind }) => FOR_ALL_TO_READ.has(kind))) throw invalid("outcome");
  for (const [index, entry] of tickets.entries()) {
    if (text) entry.messages.push({ author: "team", body: text, created_at: now() });
    if (outcome !== undefined) entry.outcome = outcome;
    if (outcome !== undefined || decision.outcome_public !== undefined)
      entry.outcome_public = index === 0 ? (decision.outcome_public ?? entry.outcome_public) : false;
    Object.assign(entry, { handled_by: null, handled_at: now(), updated_at: now(), closed_at: null, delete_on: null });
    for (const [name, value] of Object.entries(change)) if (value !== null) entry[name] = value;
    if (entry.state === "closed") Object.assign(entry, { closed_at: now(), delete_on: deleteOn(entry.kind, now()) });
  }
  return { action: `ticket.${decision.do}`, object: `meldung:${tickets[0].code}`, reason };
}

function merge(state, ticket, decision, text, by) {
  const target = state.tickets.find((entry) => entry.code === decision.into && entry.state !== "closed");
  const waits = target?.state === "waiting" && target.github_issue !== null;
  if (!target || (!waits && keyOf(target) === keyOf(ticket)) || FOR_ALL_TO_READ.has(target.kind) !== FOR_ALL_TO_READ.has(ticket.kind))
    throw invalid("into");
  const tickets = chosenFrom(state, ticket, decision, by);
  for (const entry of tickets) {
    if (text) entry.messages.push({ author: "team", body: text, created_at: now() });
    Object.assign(entry, {
      state: waits ? "waiting" : "in_progress",
      github_issue: waits ? target.github_issue : entry.github_issue,
      case_key: keyOf(target),
      due_at: [entry.due_at, target.due_at].sort()[0],
      handled_by: null,
      handled_at: now(),
      updated_at: now(),
    });
  }
  return { action: "ticket.merge", object: `meldung:${tickets[0].code}`, reason: howMany(tickets, `zu ${target.code}`) };
}

/** Wer die Meldung geschickt hat. */
export const contactOf = (state, code) => {
  const { reporter_name: name, reply_email: email, owner } = state.tickets.find((entry) => entry.code === code) ?? {};
  return { name: name ?? null, email: email ?? null, account: owner ? { id: owner, name: state.profiles[owner]?.display_name ?? "" } : null };
};
