// Nachgestellt: Anmelden, Konto, Profil, Bestätigung, Einladungen. Gehört dem Baustein «konten» (129).

import { CODE, inDays, list, newId, now, Refusal } from "../attrappe.js";

export function seed(state, { PEOPLE }) {
  state.profiles = Object.fromEntries(
    state.members.map(({ id, name, verified }) => {
      const person = PEOPLE.find((entry) => entry.id === id);
      return [
        id,
        {
          handle: person?.handle ?? null,
          display_name: name,
          headline: person?.headline ?? "",
          speaks_for: person?.speaks_for ?? "",
          pending: null,
          about: person?.about ?? "",
          website: null,
          interests: person?.interests ?? null,
          visible: verified,
          revision: 1,
          answer: null,
        },
      ];
    }),
  );
  state.verifications = [
    ...PEOPLE.map((person) => ({
      id: newId(),
      member: person.id,
      method: "org_email",
      place: null,
      strength: "strong",
      status: "confirmed",
      public_label: person.verification,
      next: null,
      expires_at: "2029-03-01T09:00:00.000Z",
      reason: "",
    })),
    {
      id: newId(),
      member: "beispiel-h",
      method: "call",
      place: null,
      strength: "strong",
      status: "pending",
      public_label: "",
      next: { do: "wait_for_call", text: "" },
      expires_at: null,
      reason: "",
    },
  ];
  state.factors = Object.fromEntries(
    state.members.map(({ id }) => [
      id,
      { passkeys: [{ id: newId(), name: "Beispielgerät", added_on: "2027-02-01" }], app: true, recovery_codes_left: 10, password: true },
    ]),
  );
  state.sessions = [
    { id: newId(), device: "Beispielgerät, Browser", since: "2027-05-30T07:12:00.000Z", current: true },
    { id: newId(), device: "Handy, Browser", since: "2027-05-21T18:40:00.000Z", current: false },
  ];
  state.invitations = [
    {
      id: newId(),
      organisation: "Beispiel-Hochschule",
      created_at: "2027-05-29T09:00:00.000Z",
      expires_at: "2027-06-12T09:00:00.000Z",
      email: "person@beispiel.test",
      used_at: null,
    },
  ];
  state.registrations = {};
  state.seenNotices = [];
}

/** Die Sitzung, wie sie jede Antwort beim Anmelden zurückgibt. */
export function sessionOf(state) {
  const member = state.members.find((entry) => entry.id === state.who);
  if (!member) return { signed_in: false, stage: "none", needs: [], ends_at: null };
  if (state.step !== "full") return { signed_in: true, stage: "first_step", needs: state.needs, ends_at: inDays(1 / 24) };
  const can = member.blocked ? [] : ["save", ...(member.verified ? ["share", "publish"] : []), ...(member.role === "team" ? ["moderate"] : [])];
  const notices =
    member.id === "beispiel-g" ? [{ kind: "ticket_answered", code: "M4XR7N" }].filter(({ code }) => !state.seenNotices.includes(code)) : [];
  return {
    signed_in: true,
    stage: "full",
    needs: [],
    ends_at: inDays(7),
    member: {
      id: member.id,
      name: state.profiles[member.id].display_name,
      handle: state.profiles[member.id].handle,
      role: member.role,
      verified: member.verified,
      can,
      notices,
    },
  };
}

const byMail = (state, email) => state.members.find((entry) => entry.email === email.trim().toLowerCase());
const needCode = (code) => {
  if (code !== CODE) throw new Refusal("code_wrong", { field: "code" });
};
function enter(state, member, step, needs = []) {
  Object.assign(state, { who: member.id, step, needs, freshUntil: step === "full" ? inDays(10 / 1440) : "" });
  return sessionOf(state);
}
const factorsOf = (state) => state.factors[state.who];
const finish = (state) => Object.assign(state, { step: "full", needs: [], freshUntil: inDays(10 / 1440) });
const publicVerification = ({ member: _member, ...rest }) => rest;

export const handlers = {
  getSession: ({ state }) => sessionOf(state),
  signIn({ state, body }) {
    const member = byMail(state, body.email);
    if (!member) throw new Refusal("sign_in_failed");
    return enter(state, member, "first_step", ["second_factor"]);
  },
  signOut: ({ state }) => void Object.assign(state, { who: "", step: "full", needs: [], freshUntil: "" }),
  confirmSecondFactor({ state, body }) {
    needCode(body.code);
    finish(state);
    return sessionOf(state);
  },
  startPasskeySignIn: () => ({ challenge: "beispiel" }),
  passkeySignIn: ({ state }) =>
    enter(
      state,
      state.members.find((entry) => entry.id === "beispiel-g"),
      "full",
    ),
  requestMailCode: () => null,
  recoverAccount({ state, body }) {
    needCode(body.mail_code);
    const member = byMail(state, body.email);
    if (!member) throw new Refusal("sign_in_failed");
    return enter(state, member, "first_step", ["set_up_factor"]);
  },
  refreshFactor({ state, body }) {
    if (!body.response) needCode(body.code);
    state.freshUntil = inDays(10 / 1440);
    return { fresh_until: state.freshUntil };
  },
  createAccount({ state, body }) {
    if (!body.consent) throw new Refusal("consent_missing", { field: "consent" });
    const registration = newId();
    state.registrations[registration] = body.email.trim().toLowerCase();
    return { registration };
  },
  confirmEmail({ state, body }) {
    needCode(body.code);
    const email = state.registrations[body.registration];
    if (!email) throw new Refusal("code_expired", { field: "code" });
    let member = byMail(state, email);
    if (!member) {
      member = { id: newId(), name: "Neue Person", role: "member", verified: false, blocked: false, email, since: now() };
      state.members.push(member);
      state.profiles[member.id] = {
        handle: null,
        display_name: member.name,
        headline: "",
        speaks_for: "",
        pending: null,
        about: "",
        website: null,
        interests: null,
        visible: false,
        revision: 1,
        answer: null,
      };
      state.factors[member.id] = { passkeys: [], app: false, recovery_codes_left: 0, password: false };
    }
    return enter(state, member, "first_step", ["set_up_factor"]);
  },
  changeAccount({ state, member, body }) {
    if (body.email) {
      needCode(body.email_code);
      member.email = body.email.trim().toLowerCase();
    }
    if (body.password) state.factors[member.id].password = true;
    return sessionOf(state);
  },
  deleteAccount({ state, member }) {
    state.members = state.members.filter((entry) => entry !== member);
    state.documents = state.documents.filter((entry) => entry.owner !== member.id);
    state.notes = state.notes.filter((entry) => entry.owner !== member.id);
    state.who = "";
  },
  exportAccount: ({ state, member }) => ({
    created_at: now(),
    profile: state.profiles[member.id],
    documents: state.documents.filter((entry) => entry.owner === member.id),
    notes: state.notes.filter((entry) => entry.owner === member.id),
  }),
  listFactors: ({ state }) => factorsOf(state),
  startPasskey: () => ({ challenge: "beispiel" }),
  addPasskey({ state, body }) {
    factorsOf(state).passkeys.push({ id: newId(), name: body.name, added_on: now().slice(0, 10) });
    finish(state);
    return factorsOf(state);
  },
  startTotp: () => ({ secret: "BEISPIEL BEISPIEL BEISPIEL", uri: "otpauth://totp/OpenAHV:beispiel?secret=BEISPIELBEISPIEL&issuer=OpenAHV" }),
  addTotp({ state, body }) {
    needCode(body.code);
    factorsOf(state).app = true;
    finish(state);
    return factorsOf(state);
  },
  renewRecoveryCodes({ state }) {
    factorsOf(state).recovery_codes_left = 10;
    return { codes: Array.from({ length: 10 }, (_, index) => `BEISP-IEL${String(index).padStart(2, "0")}`) };
  },
  removeFactor({ state, path }) {
    const factors = factorsOf(state);
    if (path.id === "app") factors.app = false;
    else factors.passkeys = factors.passkeys.filter((entry) => entry.id !== path.id);
    return factors;
  },
  listSessions: ({ state }) => list(state.sessions),
  endSession({ state, path }) {
    state.sessions = state.sessions.filter((entry) => entry.id !== path.id);
  },
  listSecurityEvents: () =>
    list([
      { at: "2027-05-30T07:12:00.000Z", kind: "sign_in", device: "Beispielgerät, Browser" },
      { at: "2027-05-21T18:40:00.000Z", kind: "sign_in", device: "Handy, Browser" },
    ]),
  listConsents: ({ state, member }) =>
    list([
      { purpose: "account", document: null, text_version: "2027-01", given_at: member.since },
      ...state.documents
        .filter((entry) => entry.owner === member.id && entry.editions.length)
        .map((entry) => ({ purpose: "publish", document: entry.id, text_version: "2027-01", given_at: entry.editions[0].submitted_at })),
    ]),
  withdrawConsent({ state, member, path, query }) {
    if (path.purpose !== "publish") throw new Refusal("invalid", { field: "purpose" });
    for (const document of state.documents) {
      if (document.owner !== member.id || (query.document && document.id !== query.document)) continue;
      for (const edition of document.editions) if (edition.state === "public") Object.assign(edition, { state: "withdrawn", ended_at: now() });
    }
  },
  forgotPassword: () => null,
  resetPassword: () => null,
  seeNotices({ state, body }) {
    state.seenNotices.push(...body.seen.map((entry) => entry.code));
  },
  getProfile: ({ state }) => state.profiles[state.who],
  saveProfile({ state, member, body }) {
    const profile = state.profiles[member.id];
    if (body.revision !== profile.revision) throw new Refusal("conflict", { body: profile });
    // Name, Tätigkeit und «spricht für» warten bei bestätigten Personen auf das Team. Alles andere gilt sofort.
    const { display_name, headline = "", speaks_for = "", revision, ...rest } = body;
    const wanted = { display_name, headline, speaks_for };
    const changed = Object.entries(wanted).some(([key, value]) => value !== profile[key]);
    Object.assign(profile, rest, { revision: revision + 1 });
    if (!member.verified) Object.assign(profile, { display_name, headline });
    else if (changed) profile.pending = { ...wanted, since: now(), answer_by: inDays(4) };
    return profile;
  },
  listVerifications({ state, member }) {
    const own = state.verifications.filter((entry) => entry.member === member.id);
    return {
      items: own.map(publicVerification),
      methods: ["org_email", "back_link", "call"],
      answer_by: own.some((entry) => entry.status === "pending") ? inDays(4) : null,
    };
  },
  startVerification({ state, member, body }) {
    const next = {
      org_email: { do: "enter_code", text: "" },
      back_link: { do: "set_link", text: `https://openahv.ch/person/${newId().slice(0, 8)}` },
      call: { do: "wait_for_call", text: "" },
    }[body.method];
    const verification = {
      id: newId(),
      member: member.id,
      method: body.method,
      place: body.place ?? null,
      strength: "strong",
      status: "pending",
      public_label: "",
      next,
      expires_at: null,
      reason: "",
    };
    state.verifications.push(verification);
    return publicVerification(verification);
  },
  completeVerification({ state, member, path, body }) {
    const verification = state.verifications.find((entry) => entry.id === path.id && entry.member === member.id);
    if (!verification) throw new Refusal("not_found");
    if (verification.method === "org_email") needCode(body.code);
    verification.next = { do: "wait_for_team", text: "" };
    return publicVerification(verification);
  },
  listInvitations: ({ state }) => list(state.invitations),
  invite({ state, body }) {
    const invitation = { id: newId(), organisation: body.organisation, email: body.email, created_at: now(), expires_at: inDays(14), used_at: null };
    state.invitations.unshift(invitation);
    return { id: invitation.id, expires_at: invitation.expires_at };
  },
  cancelInvitation({ state, path }) {
    state.invitations = state.invitations.filter((entry) => entry.id !== path.id);
  },
  reportBackup: () => null,
};
