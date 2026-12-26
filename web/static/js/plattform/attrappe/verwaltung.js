// Nachgestellt: der Eingang des Teams, Personen, Schalter, Einstellungen, Stand und Protokoll. Gehört dem Baustein «verwaltung» (134). Antwortet wie der
// Server, gleich.test.js vergleicht. Die Prüfkarte zu einer Person steht in pruefkarte.js.

import { inDays, list, now, Refusal } from "../attrappe.js";
import { FIXED } from "../verwaltung/gruende.js";
import { RULES } from "../verwaltung/regeln.js";
import { TICKETS } from "./beispiele-meldungen.js";
import { contactOf, decideTicket, draftCopyIn, isForOthers, RESULTS, ticketCase, ticketCases, ticketView } from "./meldungen.js";
import { decideEdition, editionCases } from "./oeffentlich.js";
import * as cards from "./pruefkarte.js";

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
    editions.map(({ number, published_at: at }) => ({
      at,
      action: "edition.approve",
      object: `vorschlag:${code}/${number}`,
      reason: FIXED["edition.approve"],
    })),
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

const withKnownRule = (body) => {
  if (body.rule && !RULES.includes(body.rule)) throw invalid("rule");
  return body;
};
const found = (one) => {
  if (!one) throw new Refusal("not_found");
  return one;
};
const inboxOf = (state) =>
  [...(isLater() ? [...cards.personCases(state), ...editionCases(state)] : []), ...ticketCases(state)].sort((a, b) =>
    a.due_at.localeCompare(b.due_at),
  );

/** Der eigene Satz, nach einem Einspruch die Nummer des Falls, sonst der feste. isMeant: Geht es bei diesem Einspruch darum? */
function reasonFor(state, action, own, isMeant) {
  const appeal =
    action.endsWith(".show") || action === "draft.open"
      ? state.tickets.find((one) => one.kind === "appeal" && one.state !== "closed" && isMeant(one))
      : null;
  return own?.trim() || (appeal ? `nach Einspruch, Fall ${appeal.code}` : (FIXED[action] ?? ""));
}

// ---- Personen -----------------------------------------------------------------------------------------------------------------------------------

const confirmedOf = (state, id) => state.verifications.find((entry) => entry.member === id && entry.status === "confirmed") ?? null;

const ABOUT_PROFILE = new Set(["approve", "reject", "text_ok"]);
const NEEDS_REASON = new Set(["revoke", "block", "unblock", "end_sessions", "reset_factors"]);
const REASON_IN_MAIL = new Set(["block", "unblock", "end_sessions", "reset_factors"]);
const LONGEST_REASON = 400; // mehr passt nicht in die Mail
// Was ein Entscheid über eine Person bewirkt. false heisst: Das ist schon so.
const PERSON = {
  block: (member) => !member.blocked && Object.assign(member, { blocked: true }),
  unblock: (member) => member.blocked && Object.assign(member, { blocked: false }),
  revoke: (member) => member.verified && Object.assign(member, { verified: false }),
  end_sessions: () => true,
  reset_factors: (member) => !member.reset && Object.assign(member, { reset: true }),
  hide: (member, { rule, reason }) =>
    !member.hidden && Object.assign(member, { hidden: true, hidden_rule: rule, hidden_reason: reason?.trim() || null }),
  show: (member) => member.hidden && Object.assign(member, { hidden: false, hidden_rule: null, hidden_reason: null }),
};

function decidePerson({ state, path, body, member: by }) {
  if (path.id === by.id) throw new Refusal("not_allowed");
  const member = memberOf(state, path.id);
  withKnownRule(body);
  if (ABOUT_PROFILE.has(body.decision)) return cards.decideProfile(state, path.id, body);
  const reason = (body.reason ?? "").replace(/[\s\p{Cc}]+/gu, " ").trim();
  if (NEEDS_REASON.has(body.decision) && !reason && !body.rule) throw invalid("reason");
  if (REASON_IN_MAIL.has(body.decision) && reason.length > LONGEST_REASON) throw invalid("reason");
  if (body.decision === "hide" && !body.rule) throw invalid("rule");
  if (!PERSON[body.decision]?.(member, body)) throw new Refusal("conflict");
  const action = `account.${body.decision}`;
  const isMeant = ({ about, subject }) => about === member.id && subject === "person";
  record(state, { action, object: `konto:${member.id}`, reason: [body.rule, reasonFor(state, action, reason, isMeant)].filter(Boolean).join(": ") });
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
  getVerificationCase: ({ state, path }) => found(cards.personCaseOf(state, "verification", path.id)),
  decideVerification: ({ state, path, body }) => cards.decideVerification(state, path.id, withKnownRule(body)),
  getEditionCase: ({ state, path }) => found(editionCases(state, `${path.code}/${path.number}`)[0]),
  decideEdition({ state, path, body }) {
    decideEdition(state, path, withKnownRule(body));
    const action = `edition.${body.decision === "statement" && !body.statement?.text?.trim() ? "statement_gone" : body.decision}`;
    const isMeant = ({ document, subject }) => document === path.code && !subject.startsWith("entwurf:");
    record(state, { action, object: `vorschlag:${path.code}/${path.number}`, reason: body.rule || reasonFor(state, action, body.reason, isMeant) });
  },
  /** link_gate am Dokument: Der geheime Link ist abgeschaltet. Solange zeigt er nichts, und die Person erstellt keinen neuen. */
  decideDraft({ state, path, body, member }) {
    const { decision, rule = "", reason = "" } = withKnownRule(body);
    const document = state.documents.find((entry) => entry.code === path.code);
    if (!document || !state.tickets.some((entry) => entry.document === path.code && entry.subject === `entwurf:${path.code}`))
      throw new Refusal("not_found");
    if (!["hide", "show"].includes(decision)) throw invalid("decision");
    if (document.owner === member.id) throw new Refusal("not_allowed");
    if (decision === "hide" && !rule) throw invalid("rule");
    if ((decision === "hide") === Boolean(document.link_gate)) throw new Refusal("conflict");
    document.link_gate = decision === "hide" ? { rule, reason: reason.trim() || null, at: now() } : null;
    record(state, {
      action: decision === "hide" ? "draft.close" : "draft.open",
      object: `entwurf:${path.code}`,
      reason: rule || reasonFor(state, "draft.open", reason, ({ subject }) => subject === `entwurf:${path.code}`),
    });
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
  getPersonCase: ({ state, path }) => found(cards.personCaseOf(state, "profile", path.id)),
  decidePerson,
  getTicketCase({ state, path, query, member }) {
    const one = found(ticketCase(state, path.code));
    one.details.for_others = isForOthers(state, path.code, member);
    if (query.contact) {
      one.details.contact = contactOf(state, path.code, member);
      const reason = { question: "Rückfrage", identity: "Identität klären", law: "Rechtsfall", data: "Auskunft oder Löschen" }[query.contact];
      record(state, { action: "ticket.show_contact", object: `meldung:${path.code}`, reason });
    }
    const copy = draftCopyIn(state, path.code);
    const reading = { action: "draft.read", object: `meldung:${copy}`, reason: FIXED["draft.read"] };
    const isKnown = state.log.some(({ actor, action, object }) => actor === state.who && action === reading.action && object === reading.object);
    if (copy && !isKnown) record(state, reading);
    return one;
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
