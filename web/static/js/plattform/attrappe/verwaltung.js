// Nachgestellt: der Eingang des Teams, Schalter und Zustand. Gehört dem Baustein «verwaltung» (134).

import { inDays, list, now, Refusal } from "../attrappe.js";

export function seed(state) {
  state.switches = { platform: true, sign_in: true, registration: true, publishing: true, chat: true, tickets: true };
  state.settings = {
    away_until: "",
    on_duty: "Beispielperson T",
    deputy: "Beispielperson U",
    new_publishers_per_week: "5",
    chat_per_day: "180",
    chat_provider: "cloudflare",
  };
  state.log = [
    { at: "2027-05-30T09:14:00.000Z", actor: "Beispielperson T", action: "edition.approve", object: "vorschlag:Q5KB9T/1", reason: "" },
    { at: "2027-05-29T09:00:00.000Z", actor: "Beispielperson U", action: "invitation.create", object: "einladung", reason: "" },
  ];
}

const nameOf = (state, id) => state.profiles[id]?.display_name ?? "";
const minutesFor = { verification: 6, edition: 4, ticket: 3 };
const baseCase = (kind, ref, title, due_at, more = {}) => ({
  kind,
  ref,
  title,
  urgency: "normal",
  due_at,
  minutes: minutesFor[kind] ?? 2,
  count: 1,
  open_with: null,
  checks: [],
  details: {},
  ...more,
});

function verificationCases(state) {
  return state.verifications
    .filter((entry) => entry.status === "pending")
    .map((entry) =>
      baseCase("verification", entry.id, nameOf(state, entry.member), inDays(3), {
        checks: [
          { label: "Zweiter Faktor eingerichtet", ok: true, detail: "" },
          { label: "Gespräch geführt", ok: null, detail: "" },
        ],
        details: { method: entry.method, name: nameOf(state, entry.member), headline: state.profiles[entry.member]?.headline ?? "" },
      }),
    );
}
function editionCases(state) {
  return state.documents.flatMap((document) =>
    document.editions
      .filter((edition) => edition.state === "waiting")
      .map((edition) =>
        baseCase("edition", `${document.code}/${edition.number}`, edition.title, inDays(4, edition.submitted_at), {
          checks: [
            { label: "Person bestätigt", ok: true, detail: "" },
            { label: "Nachgerechnet", ok: edition.result !== null, detail: "" },
          ],
          details: { author: edition.author.name, content: edition.content, summary: edition.summary },
        }),
      ),
  );
}
const ticketCases = (state) =>
  state.tickets
    .filter((ticket) => ticket.state !== "closed")
    .map((ticket) =>
      baseCase("ticket", ticket.code, ticket.body.slice(0, 80), ticket.due_at, {
        urgency: ["threat", "private_data", "security"].includes(ticket.kind) ? "now" : "normal",
        details: { kind: ticket.kind, subject: ticket.subject, body: ticket.body, messages: ticket.messages },
      }),
    );

function caseOf(cases, ref) {
  const found = cases.find((entry) => entry.ref === ref);
  if (!found) throw new Refusal("not_found");
  return found;
}
const personView = (state, member) => ({
  id: member.id,
  name: nameOf(state, member.id),
  handle: state.profiles[member.id].handle ?? "",
  status: member.blocked ? "blocked" : "active",
  verification: state.verifications.find((entry) => entry.member === member.id && entry.status === "confirmed")?.public_label ?? null,
  documents_public: state.documents.filter(
    (document) => document.owner === member.id && document.editions.some((edition) => edition.state === "public"),
  ).length,
  cases: 0,
});
const memberOf = (state, id) => {
  const member = state.members.find((entry) => entry.id === id);
  if (!member) throw new Refusal("not_found");
  return member;
};
const record = (state, action, object, reason = "") => state.log.unshift({ at: now(), actor: nameOf(state, state.who), action, object, reason });

export const handlers = {
  getInbox({ state }) {
    const cases = [...ticketCases(state), ...editionCases(state), ...verificationCases(state)].sort((a, b) => a.due_at.localeCompare(b.due_at));
    return list(cases, { minutes: cases.reduce((sum, entry) => sum + entry.minutes, 0) });
  },
  getVerificationCase: ({ state, path }) => caseOf(verificationCases(state), path.id),
  decideVerification({ state, path, body }) {
    const verification = state.verifications.find((entry) => entry.id === path.id && entry.status === "pending");
    if (!verification) throw new Refusal("not_found");
    if (body.decision === "confirm") {
      Object.assign(verification, {
        status: "confirmed",
        next: null,
        public_label: "Person bestätigt über ein Gespräch, Juni 2027",
        expires_at: inDays(730),
      });
      memberOf(state, verification.member).verified = true;
      const profile = state.profiles[verification.member];
      Object.assign(profile, { visible: true, handle: profile.handle ?? profile.display_name.toLowerCase().replace(/[^a-z0-9]+/g, "-") });
    } else Object.assign(verification, { status: "rejected", next: null });
    record(state, `verification.${body.decision}`, `person:${verification.member}`);
  },
  getEditionCase: ({ state, path }) => caseOf(editionCases(state), `${path.code}/${path.number}`),
  decideEdition({ state, path, body }) {
    const editions = state.documents.find((document) => document.code === path.code)?.editions ?? [];
    const edition = editions.find((entry) => entry.number === Number(path.number));
    if (!edition) throw new Refusal("not_found");
    if (body.decision === "approve") {
      if (edition.result === null) throw new Refusal("result_missing");
      Object.assign(edition, { state: "public", published_at: now() });
    } else {
      if (!body.rule) throw new Refusal("invalid", { field: "rule" });
      const ended = { ended_at: now(), reason_code: body.rule, reason: body.reason ?? "" };
      // Verbergen trifft alle öffentlichen Fassungen zusammen
      if (body.decision === "hide")
        for (const entry of editions.filter((one) => one.state === "public")) Object.assign(entry, ended, { state: "hidden" });
      else Object.assign(edition, ended, { state: "rejected" });
    }
    record(state, `edition.${body.decision}`, `vorschlag:${path.code}/${path.number}`);
  },
  findPeople: ({ state, query }) =>
    list(
      state.members
        .filter((member) => nameOf(state, member.id).toLowerCase().includes(query.query.toLowerCase()))
        .map((member) => personView(state, member)),
    ),
  getPersonCase({ state, path }) {
    const member = memberOf(state, path.id);
    return baseCase("profile", member.id, nameOf(state, member.id), inDays(4), { details: personView(state, member) });
  },
  decidePerson({ state, path, body }) {
    const member = memberOf(state, path.id);
    if (body.decision === "block") member.blocked = true;
    if (body.decision === "unblock") member.blocked = false;
    if (body.decision === "revoke") member.verified = false;
    record(state, `member.${body.decision}`, `person:${member.id}`);
  },
  getTicketCase: ({ state, path }) => caseOf(ticketCases(state), path.code),
  handleTicket({ state, path, body }) {
    const ticket = state.tickets.find((entry) => entry.code === path.code);
    if (!ticket) throw new Refusal("not_found");
    if (body.message) ticket.messages.push({ author: "team", body: body.message, created_at: now() });
    Object.assign(ticket, {
      state: { take: "in_progress", answer: "in_progress", ask: "waiting", close: "closed", merge: "closed" }[body.do],
      result: body.result ?? ticket.result,
      outcome: body.outcome ?? ticket.outcome,
    });
    record(state, `ticket.${body.do}`, `meldung:${ticket.code}`);
    const { owner: _owner, secret: _secret, key: _key, seen: _seen, ...view } = ticket;
    return view;
  },
  linkIssue: () => null,
  getStatus: ({ state }) => ({
    switches: state.switches,
    settings: state.settings,
    jobs: [
      { name: "mails", last_ok_at: now(), last_error_at: null },
      { name: "sicherung", last_ok_at: "2027-06-01T02:13:00.000Z", last_error_at: null },
    ],
    limits: [
      { name: "Anfragen an den Server", used: 8200, of: 100_000 },
      { name: "Mails", used: 41, of: 3000 },
      { name: "Fragen an die KI", used: 180 - state.questionsLeft, of: 180 },
    ],
    waiting_results: 0,
  }),
  setSwitch({ state, path, body }) {
    if (!(path.name in state.switches)) throw new Refusal("not_found");
    state.switches[path.name] = body.on;
    record(state, body.on ? "switch.on" : "switch.off", `schalter:${path.name}`, body.reason);
  },
  setSetting({ state, path, body }) {
    if (!(path.name in state.settings)) throw new Refusal("not_found");
    state.settings[path.name] = body.value;
    record(state, "setting.change", `einstellung:${path.name}`, body.value);
  },
  getAuditLog: ({ state }) => list(state.log),
};
