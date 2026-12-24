// Nachgestellt: der Eingang des Teams, Personen, Schalter, Einstellungen, Stand und Protokoll. Gehört dem Baustein «verwaltung» (134). Antwortet wie der
// Server, gleich.test.js vergleicht. Die Fälle zu Personen und Fassungen kommen, wenn ihre Seiten da sind, bis dahin genügt, was hier steht.

import { inDays, list, now, Refusal } from "../attrappe.js";
import { TICKETS } from "./beispiele-meldungen.js";
import { contactOf, decideTicket, RESULTS, ticketCase, ticketCases, ticketView } from "./meldungen.js";

const invalid = (field) => new Refusal("invalid", { field });
// In Stufe 1 bestätigt niemand eine Person, und niemand reicht eine Fassung ein
const isLater = () => Number(globalThis.document?.body?.dataset.stufe ?? 3) >= 2;
const PROVIDERS = [{ id: "beispiel", name: "Beispiel-Dienst", model: "Beispielmodell", country: "Schweiz" }];

export function seed(state, { PROPOSALS }) {
  state.switches = { platform: true, sign_in: true, registration: true, publishing: true, chat: true, tickets: true };
  state.settings = {
    away_from: "",
    away_until: "",
    on_duty: "beispiel-team",
    deputy: "beispiel-team-2",
    new_publishers_per_week: "5",
    chat_per_day: "100",
    chat_provider: "beispiel",
  };
  const approved = PROPOSALS.flatMap(({ code, editions }) =>
    editions.map(({ number, published_at: at }) => ({ at, action: "edition.approve", object: `vorschlag:${code}/${number}`, reason: "" })),
  );
  const closed = TICKETS.filter(({ result }) => result).map(({ code, result, closed_at: at }) => ({
    at: inDays(-at),
    action: "ticket.close",
    object: `meldung:${code}`,
    reason: RESULTS[result],
  }));
  state.log = (isLater() ? approved : closed).map((entry) => ({ ...entry, actor: "beispiel-team" })).sort((a, b) => b.at.localeCompare(a.at));
}

const nameOf = (state, id) => state.profiles[id]?.display_name ?? "";
const record = (state, { action, object, reason = "" }) => state.log.unshift({ at: now(), actor: state.who, action, object, reason });
const memberOf = (state, id) => {
  const member = state.members.find((entry) => entry.id === id);
  if (!member) throw new Refusal("not_found");
  return member;
};

// ---- Fälle zu Personen und Fassungen ------------------------------------------------------------------------------------------------------------

const baseCase = (kind, ref, title, due_at, more = {}) => ({
  kind,
  ref,
  title,
  urgency: "normal",
  due_at,
  minutes: 3,
  count: 1,
  open_with: null,
  checks: [],
  details: {},
  ...more,
});
const isPending = (entry) => entry.status === "pending" && entry.next?.do.startsWith("wait");

function verificationCases(state) {
  return state.verifications
    .filter(isPending)
    .map((entry) => baseCase("verification", entry.member, nameOf(state, entry.member), inDays(2), { minutes: entry.method === "call" ? 10 : 3 }));
}
function editionCases(state) {
  return state.documents.flatMap((document) =>
    document.editions
      .filter((edition) => edition.state === "waiting")
      .map((edition) =>
        baseCase("edition", `${document.code}/${edition.number}`, edition.title, inDays(4, edition.submitted_at), {
          minutes: 4,
          checks: [
            { label: "Person bestätigt", ok: true, detail: "" },
            { label: "Nachgerechnet", ok: edition.result !== null, detail: "" },
          ],
          details: { author: edition.author.name, content: edition.content, summary: edition.summary },
        }),
      ),
  );
}
const found = (one) => {
  if (!one) throw new Refusal("not_found");
  return one;
};
const inboxOf = (state) =>
  [...(isLater() ? [...verificationCases(state), ...editionCases(state)] : []), ...ticketCases(state)].sort((a, b) =>
    a.due_at.localeCompare(b.due_at),
  );

// ---- Personen -----------------------------------------------------------------------------------------------------------------------------------

const confirmedOf = (state, id) => state.verifications.find((entry) => entry.member === id && entry.status === "confirmed") ?? null;

function personCase(state, member) {
  const profile = state.profiles[member.id];
  const { since, answer_by: _answerBy, ...pending } = profile.pending ?? {};
  const confirmed = confirmedOf(state, member.id);
  return baseCase("profile", member.id, profile.display_name, inDays(4, since ?? now()), {
    details: {
      seen: String(profile.revision),
      name: profile.display_name,
      handle: profile.handle,
      headline: profile.headline,
      speaks_for: profile.speaks_for,
      member_since: member.since,
      status: member.blocked ? "blocked" : "active",
      verification: confirmed && {
        status: member.verified ? "confirmed" : "revoked",
        confirmed_name: profile.display_name,
        public_label: confirmed.public_label,
        expires_at: confirmed.expires_at,
      },
      hidden: member.hidden === true,
      pending: profile.pending ? pending : null,
      pending_since: since ?? null,
    },
  });
}

const NEEDS_REASON = new Set(["reject", "revoke", "block", "unblock", "end_sessions", "reset_factors"]);
const REASON_IN_MAIL = new Set(["block", "unblock", "end_sessions", "reset_factors"]);
const LONGEST_REASON = 400; // mehr passt nicht in die Mail
// Was ein Entscheid über eine Person bewirkt. false heisst: Das ist schon so.
const PERSON = {
  block: (member) => !member.blocked && Object.assign(member, { blocked: true }),
  unblock: (member) => member.blocked && Object.assign(member, { blocked: false }),
  revoke: (member) => member.verified && Object.assign(member, { verified: false }),
  end_sessions: () => true,
  reset_factors: (member) => !member.reset && Object.assign(member, { reset: true }),
  hide: (member) => !member.hidden && Object.assign(member, { hidden: true }),
  show: (member) => member.hidden && Object.assign(member, { hidden: false }),
};

function decidePerson({ state, path, body, member: by }) {
  if (path.id === by.id) throw new Refusal("not_allowed");
  const member = memberOf(state, path.id);
  const reason = (body.reason ?? "").replace(/[\s\p{Cc}]+/gu, " ").trim();
  if (NEEDS_REASON.has(body.decision) && !reason && !body.rule) throw invalid("reason");
  if (REASON_IN_MAIL.has(body.decision) && reason.length > LONGEST_REASON) throw invalid("reason");
  if (body.decision === "hide" && !body.rule) throw invalid("rule");
  if (!PERSON[body.decision]?.(member)) throw new Refusal("conflict");
  record(state, { action: `account.${body.decision}`, object: `konto:${member.id}`, reason: [body.rule, reason].filter(Boolean).join(": ") });
}

// ---- Schalter und Einstellungen ----------------------------------------------------------------------------------------------------------------

const isDay = (text) => /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().slice(0, 10) === text;
const isAwayDay = (value) => value === "" || (isDay(value) && value <= inDays(366).slice(0, 10));
const upTo = (most) => (value) => /^\d{1,4}$/.test(value) && Number(value) <= most;
const inTeam = (value, state) => value === "" || state.members.some(({ id, role, blocked }) => id === value && role === "team" && !blocked);
const FITS = {
  away_from: isAwayDay,
  away_until: isAwayDay,
  on_duty: inTeam,
  deputy: inTeam,
  new_publishers_per_week: upTo(1000),
  chat_per_day: upTo(120),
  chat_provider: (value) => PROVIDERS.some(({ id }) => id === value),
};

const ran = (name, hours) => ({ name, state: "ok", last_ok_at: inDays(-hours / 24), last_error_at: null, last_error: "" });
const statusOf = (state, member) => ({
  switches: state.switches,
  settings: state.settings,
  team: state.members
    .filter(({ role }) => role === "team")
    .map(({ id, name, blocked }) => ({ id, name, status: blocked ? "blocked" : "active", you: id === member.id })),
  providers: PROVIDERS,
  jobs: [ran("sicherung", 6), ran("mails", 0.05), ran("dringendes", 0.05), ran("meldungen", 6)],
  limits: [
    { name: "mail", used: 12, of: 80 },
    { name: "notice", used: 41, of: 50 },
    { name: "chat", used: 120 - state.chat.left, of: 120 },
  ],
  waiting_results: 0,
});

export const handlers = {
  getInbox({ state, query }) {
    const start = Number(query.cursor ?? 0);
    if (Number.isNaN(start)) throw invalid("cursor");
    const cases = inboxOf(state);
    const all = [...cases.filter(({ urgency }) => urgency === "now"), ...cases.filter(({ urgency }) => urgency !== "now")];
    const next = all.length > start + 50 ? String(start + 50) : null;
    return { items: all.slice(start, start + 50), next, now: now(), total: all.length, minutes: all.reduce((sum, entry) => sum + entry.minutes, 0) };
  },
  getVerificationCase: ({ state, path }) => found(verificationCases(state).find(({ ref }) => ref === path.id)),
  decideVerification({ state, path, body }) {
    const verification = found(state.verifications.find((entry) => entry.member === path.id && isPending(entry)));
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
    record(state, { action: `account.${body.decision}`, object: `konto:${verification.member}` });
  },
  getEditionCase: ({ state, path }) => found(editionCases(state).find(({ ref }) => ref === `${path.code}/${path.number}`)),
  decideEdition({ state, path, body }) {
    const editions = state.documents.find((document) => document.code === path.code)?.editions ?? [];
    const edition = found(editions.find((entry) => entry.number === Number(path.number)));
    if (body.decision === "approve") {
      if (edition.result === null) throw new Refusal("result_missing");
      Object.assign(edition, { state: "public", published_at: now() });
    } else {
      if (!body.rule) throw invalid("rule");
      const ended = { ended_at: now(), reason_code: body.rule, reason: body.reason ?? "" };
      // Verbergen trifft alle öffentlichen Fassungen zusammen
      if (body.decision === "hide")
        for (const entry of editions.filter((one) => one.state === "public")) Object.assign(entry, ended, { state: "hidden" });
      else Object.assign(edition, ended, { state: "rejected" });
    }
    record(state, { action: `edition.${body.decision}`, object: `vorschlag:${path.code}/${path.number}` });
  },
  findPeople({ state, query }) {
    const wanted = query.query.trim().toLowerCase();
    const people = state.members.map((member) => ({ member, profile: state.profiles[member.id] }));
    return list(
      people
        .filter(({ profile }) => profile.display_name.toLowerCase().includes(wanted) || profile.handle?.includes(wanted))
        .sort((a, b) => a.profile.display_name.localeCompare(b.profile.display_name))
        .map(({ member, profile }) => ({
          id: member.id,
          name: profile.display_name,
          handle: profile.handle,
          status: member.blocked ? "blocked" : "active",
          verification: confirmedOf(state, member.id)?.public_label ?? null,
        })),
    );
  },
  getPersonCase: ({ state, path }) => personCase(state, memberOf(state, path.id)),
  decidePerson,
  getTicketCase({ state, path, query, member }) {
    const one = found(ticketCase(state, path.code));
    if (!query.contact) return one;
    const contact = contactOf(state, path.code, member);
    const reason = { question: "Rückfrage", identity: "Identität klären", law: "Rechtsfall", data: "Auskunft oder Löschen" }[query.contact];
    record(state, { action: "ticket.show_contact", object: `meldung:${path.code}`, reason });
    return { ...one, details: { ...one.details, contact } };
  },
  handleTicket({ state, path, body, member }) {
    const entry = decideTicket(state, path.code, body, member);
    if (entry) record(state, entry);
    return ticketView(
      state,
      state.tickets.find(({ code }) => code === path.code),
    );
  },
  linkIssue({ state, path, body, member }) {
    record(state, decideTicket(state, path.code, { do: "issue", ...body }, member));
  },
  getStatus: ({ state, member }) => statusOf(state, member),
  setSwitch({ state, path, body }) {
    const reason = body.reason.trim();
    if (!reason) throw invalid("reason");
    if (path.name === "sign_in" && body.on) throw new Refusal("not_allowed");
    state.switches[path.name] = body.on;
    record(state, { action: "switch.set", object: `schalter:${path.name}`, reason: `${body.on ? "an" : "aus"}, ${reason}` });
  },
  setSetting({ state, path, body }) {
    const [value, reason] = [body.value.trim(), body.reason.trim()];
    if (!reason) throw invalid("reason");
    if (!FITS[path.name](value, state)) throw invalid("value");
    state.settings[path.name] = value;
    record(state, { action: "setting.set", object: `einstellung:${path.name}`, reason: `${value || "leer"}, ${reason}` });
  },
  getAuditLog: ({ state }) =>
    list(
      state.log.map(({ actor, object, ...entry }) => {
        const isPerson = /^einstellung:(?:on_duty|deputy)$/.test(object) && !entry.reason.startsWith("leer, ");
        const [first, ...rest] = isPerson ? entry.reason.split(", ") : [null];
        const about = /^konto:(.+)$/.exec(object)?.[1] ?? first;
        const reason = isPerson ? rest.join(", ") : entry.reason;
        return { ...entry, object, reason, actor: nameOf(state, actor), about: about ? nameOf(state, about) || "Konto gelöscht" : null };
      }),
    ),
};
