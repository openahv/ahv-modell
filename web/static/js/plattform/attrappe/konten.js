// Nachgestellt: Anmelden, Konto, Profil, Bestätigung, Einladungen. Gehört dem Baustein «konten» (129). Antwortet wie der Server, gleich.test.js vergleicht.

import { CODE, inDays, list, newId, now, Refusal } from "../attrappe.js";
import { noticesFor as noticesForDocuments } from "./dokumente.js";
import { exportFor, noticesFor } from "./meldungen.js";

const NEW_NAME = "Neue Person"; // wie auf dem Server
const WORDING = "2027-01";
const invalid = (field) => new Refusal("invalid", { field });
const memberOf = (state, id) => state.members.find((entry) => entry.id === id) ?? {};

const emptyProfile = (name) => ({
  handle: null,
  display_name: name,
  headline: "",
  speaks_for: "",
  pending: null,
  answer: null,
  about: "",
  website: null,
  interests: null,
  visible: false,
  revision: 1,
});
const passkeyOf = (name) => ({ id: newId(), name, added_on: now().slice(0, 10) });
const HERE = "Firefox auf Windows";
const thisDevice = () => ({ id: newId(), device: HERE, since: now(), current: true });
const happened = (state, kind) => void state.events[state.who].unshift({ at: now(), kind, device: HERE });

export function seed(state, { PEOPLE }) {
  const personOf = (id) => PEOPLE.find((entry) => entry.id === id);
  const PUBLIC = ["handle", "headline", "speaks_for", "about", "interests"];
  state.profiles = Object.fromEntries(
    state.members.map(({ id, name, verified }) => {
      const person = personOf(id);
      return [id, { ...emptyProfile(name), ...(person ? Object.fromEntries(PUBLIC.map((key) => [key, person[key]])) : {}), visible: verified }];
    }),
  );
  const proof = (member, more) => ({
    id: newId(),
    member,
    place: null,
    strength: "strong",
    address: null,
    link_found: null,
    public_label: "",
    next: null,
    expires_at: null,
    reason: null,
    ...more,
  });
  state.verifications = [
    ...PEOPLE.map((person) =>
      proof(person.id, { method: "org_email", status: "confirmed", public_label: person.verification, expires_at: "2029-03-01T09:00:00.000Z" }),
    ),
    proof("beispiel-h", { method: "call", status: "pending", next: { do: "wait_for_call", text: "" } }),
  ];
  // Beispielperson G hat alles eingerichtet, die anderen nur einen Passkey
  state.factors = Object.fromEntries(
    state.members.map(({ id }) => {
      const all = id === "beispiel-g";
      return [
        id,
        {
          passkeys: [{ ...passkeyOf("Beispielgerät"), added_on: "2027-02-01" }],
          app: all,
          recovery_codes_left: all ? 10 : 0,
          recovery_codes_open: null,
          password: all,
        },
      ];
    }),
  );
  const each = (make) => Object.fromEntries(state.members.map(({ id }) => [id, make()]));
  state.sessions = each(() => [
    { id: newId(), device: HERE, since: "2027-05-30T07:12:00.000Z", current: true },
    { id: newId(), device: "Safari auf iPhone", since: "2027-05-21T18:40:00.000Z", current: false },
  ]);
  state.events = each(() => [
    { at: "2027-05-30T07:12:00.000Z", kind: "sign_in", device: HERE },
    { at: "2027-05-27T20:03:00.000Z", kind: "sign_in_failed", device: "Chrome auf Android" },
    { at: "2027-05-21T18:40:00.000Z", kind: "sign_in", device: "Safari auf iPhone" },
  ]);
  state.codesMade = 0;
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

// ---- Sitzung ----------------------------------------------------------------------------------------------------------------------------------------

/** Die Sitzung, wie sie jede Antwort beim Anmelden zurückgibt. */
export function sessionOf(state) {
  const member = state.members.find((entry) => entry.id === state.who);
  if (!member) return { signed_in: false, stage: "none", needs: [], ends_at: null };
  if (state.step !== "full") return { signed_in: true, stage: "first_step", needs: state.needs, ends_at: inDays(1 / 24) };
  const can = member.blocked ? [] : ["save", ...(member.verified ? ["share", "publish"] : []), ...(member.role === "team" ? ["moderate"] : [])];
  const notices = [...noticesFor(state, member.id), ...noticesForDocuments(state, member.id)].filter(({ code }) => !state.seenNotices.includes(code));
  const { display_name: name, handle } = state.profiles[member.id];
  return {
    signed_in: true,
    stage: "full",
    needs: [],
    ends_at: inDays(7),
    member: { id: member.id, name, handle, role: member.role, verified: member.verified, can, notices },
  };
}

const byMail = (state, email) => state.members.find((entry) => entry.email === email.trim().toLowerCase());
const needCode = (code, field = "code") => {
  if (code !== CODE) throw new Refusal("code_wrong", { field });
};
function enter(state, member, step, needs = []) {
  Object.assign(state, { who: member.id, step, needs, freshUntil: step === "full" ? inDays(10 / 1440) : "" });
  return sessionOf(state);
}
function finish(state) {
  if (state.step !== "full") happened(state, "sign_in");
  Object.assign(state, { step: "full", needs: [], freshUntil: inDays(10 / 1440) });
}
const leave = (state) => void Object.assign(state, { who: "", step: "full", needs: [], freshUntil: "" });

function erase(state, member) {
  state.members = state.members.filter((entry) => entry !== member);
  state.documents = state.documents.filter((entry) => entry.owner !== member.id);
  state.notes = state.notes.filter((entry) => entry.owner !== member.id);
  state.verifications = state.verifications.filter((entry) => entry.member !== member.id);
  leave(state);
}

// ---- Zugang -----------------------------------------------------------------------------------------------------------------------------------------

const factorsOf = (state) => ({ email: state.members.find((entry) => entry.id === state.who).email, ...state.factors[state.who] });
const nothingYet = () => ({ passkeys: [], app: false, recovery_codes_left: 0, recovery_codes_open: null, password: false });
const hasFactor = ({ passkeys, app }) => passkeys.length > 0 || app;

// ---- Profil -----------------------------------------------------------------------------------------------------------------------------------------

const CHECKED = ["display_name", "headline", "speaks_for"]; // schaut das Team an
const line = (text) => text.replace(/\s+/g, " ").trim();
const isHttps = (text) => {
  try {
    return new URL(text).protocol === "https:" && new URL(text).hostname.includes(".");
  } catch {
    return false;
  }
};

function saveProfile({ state, member, body }) {
  const current = state.profiles[member.id];
  const profile = structuredClone(current);
  if (!/^[\p{Script=Latin}\s.'’-]{2,80}$/u.test(line(body.display_name))) throw invalid("display_name");
  if (body.website && !isHttps(body.website)) throw invalid("website");
  if (body.interests?.some((entry) => !line(entry.role))) throw invalid("interests");
  const before = profile.pending ?? {};
  const waiting = {};
  let changed = false;
  for (const field of CHECKED) {
    const value = body[field] === undefined ? (before[field] ?? profile[field]) : line(body[field]);
    if (value === profile[field]) continue;
    // Weniger zu behaupten geht sofort, und vor der ersten Bestätigung liest niemand das Profil. «Spricht für» bestätigt immer die Organisation
    if (value === "" || (profile.handle === null && field !== "speaks_for")) {
      profile[field] = value;
      changed = true;
    } else waiting[field] = value;
  }
  const isWaiting = Object.keys(waiting).length > 0;
  const same = CHECKED.every((field) => waiting[field] === before[field]);
  if (!same || changed) profile.answer = null;
  profile.pending = isWaiting ? (same ? profile.pending : { ...waiting, since: now(), answer_by: inDays(4) }) : null;
  if (body.about !== undefined) profile.about = body.about.trim();
  if (body.website !== undefined) profile.website = body.website ? new URL(body.website).href : null;
  if (body.interests !== undefined)
    profile.interests =
      body.interests?.map(({ group, organisation = "", role, paid = false, until = null }) => ({
        group,
        organisation: line(organisation),
        role: line(role),
        paid,
        until,
      })) ?? null;
  if (body.visible !== undefined) profile.visible = body.visible;
  if (body.revision !== current.revision) {
    // Steht alles schon so da, kam nur die Antwort auf den ersten Klick nicht an
    if (JSON.stringify(profile) !== JSON.stringify(current)) throw new Refusal("conflict");
    return current;
  }
  profile.revision += 1;
  state.profiles[member.id] = profile;
  // Wer eingeladen wurde, ist mit dem Namen fertig
  if (profile.display_name !== NEW_NAME)
    for (const proof of state.verifications)
      if (proof.member === member.id && proof.next?.do === "enter_name") proof.next = { do: "wait_for_team", text: "" };
  return profile;
}

/** Vorläufig verborgen ist hier nie etwas, denn die Zeit steht still. */
function withHidden(state, profile) {
  const { hidden: isHidden, hidden_rule: rule, hidden_reason: reason } = memberOf(state, state.who);
  return { ...profile, hidden: isHidden ? { preliminary: false, rule, reason, can_object_until: inDays(183) } : null };
}

// ---- Bestätigung ------------------------------------------------------------------------------------------------------------------------------------

const PRIVATE = /@(?:gmail|gmx|bluewin|hotmail|outlook|icloud|proton|protonmail|yahoo)\./;
const publicProof = ({ member: _member, ...rest }) => ({ ...rest, can_object_until: null });
const isRefused = ({ status }) => status === "rejected" || status === "revoked";
const BEGIN = {
  org_email({ address = "" }, member) {
    if (!/^[^\s@]+@[^\s@]+\.[a-z]+$/i.test(address) || PRIVATE.test(address)) throw invalid("address");
    const known = address.trim().toLowerCase() === member.email;
    return { strength: "strong", address: address.trim().toLowerCase(), next: { do: known ? "wait_for_team" : "enter_code", text: "" } };
  },
  back_link({ address = "", place }) {
    if (!isHttps(address)) throw invalid("address");
    if (!place) throw invalid("place");
    const host = new URL(address).hostname;
    const real = /(^|\.)linkedin\.com$/.test(host) ? "linkedin" : /(^|\.)orcid\.org$/.test(host) ? "orcid" : null;
    if ((real ?? place) !== place || (real === null && ["linkedin", "orcid"].includes(place))) throw invalid("address");
    return {
      place,
      strength: place === "org_page" ? "strong" : "weak",
      address: new URL(address).href,
      next: { do: "set_link", text: "https://openahv.ch/person/7K2M9Q" },
    };
  },
  call: () => ({ strength: "strong", next: { do: "wait_for_call", text: "" } }),
};

export const handlers = {
  getSession: ({ state }) => sessionOf(state),
  signIn({ state, body }) {
    const member = byMail(state, body.email);
    if (body.mail_code !== undefined) needCode(body.mail_code, "mail_code");
    if (!member) throw new Refusal("sign_in_failed");
    const { app } = state.factors[member.id];
    return enter(state, member, "first_step", [app ? "second_factor" : "set_up_factor"]);
  },
  signOut: ({ state }) => leave(state),
  confirmSecondFactor({ state, body }) {
    if (state.step === "full") throw invalid("code");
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
    needCode(body.mail_code, "mail_code");
    const member = byMail(state, body.email);
    if (!member) throw new Refusal("code_wrong", { field: "mail_code" });
    const { recovery_codes_left: left, ...factors } = state.factors[member.id];
    // Hatte das Konto nie einen Zugang, genügt der Code aus der Mail
    if (!body.recovery_code && (left > 0 || hasFactor(factors))) throw new Refusal("code_wrong", { field: "recovery_code" });
    if (member.blocked) throw new Refusal("blocked");
    state.factors[member.id] = { ...nothingYet(), recovery_codes_left: Math.max(0, left - 1) };
    state.sessions[member.id] = [thisDevice()]; // Alle anderen Geräte sind abgemeldet
    const session = enter(state, member, "first_step", ["set_up_factor"]);
    if (body.recovery_code) happened(state, "recovery_used");
    return session;
  },
  refreshFactor({ state, body }) {
    if (!body.response) needCode(body.code);
    state.freshUntil = inDays(10 / 1440);
    return { fresh_until: state.freshUntil };
  },
  createAccount({ state, body }) {
    if (body.consent.text_version !== WORDING) throw new Refusal("consent_missing", { field: "consent" });
    const registration = newId();
    state.registrations[registration] = { email: body.email.trim().toLowerCase(), member: null };
    return { registration };
  },
  confirmEmail({ state, body }) {
    needCode(body.code);
    const begun = state.registrations[body.registration];
    // Kam die erste Antwort nie an, gibt es das Konto schon. Es geht weiter, solange kein Zugang eingerichtet ist
    if (begun?.member) {
      if (hasFactor(state.factors[begun.member.id])) throw new Refusal("code_wrong", { field: "code" });
      return enter(state, begun.member, "first_step", ["set_up_factor"]);
    }
    if (!begun || byMail(state, begun.email)) throw new Refusal("code_wrong", { field: "code" }); // Der Server verrät nicht, dass es das Konto schon gibt
    const member = { id: newId(), name: NEW_NAME, role: "member", verified: false, blocked: false, email: begun.email, since: now() };
    begun.member = member;
    state.members.push(member);
    state.profiles[member.id] = emptyProfile(NEW_NAME);
    state.factors[member.id] = nothingYet();
    state.sessions[member.id] = [thisDevice()];
    state.events[member.id] = [];
    return enter(state, member, "first_step", ["set_up_factor"]);
  },
  changeAccount({ state, member, body }) {
    if ((body.password === undefined) === (body.email === undefined)) throw invalid(body.email === undefined ? "password" : "email");
    if (body.password) {
      if (/^(?:passwort|password|12345678|openahv)/i.test(body.password)) throw invalid("password");
      state.factors[member.id].password = true;
      if (state.step === "full") happened(state, "password_changed");
    } else if (state.step !== "full") throw new Refusal("factor_missing");
    else if (body.email_code !== undefined && body.email.trim().toLowerCase() !== member.email) {
      needCode(body.email_code, "email_code");
      member.email = body.email.trim().toLowerCase();
      happened(state, "email_changed");
    }
    return sessionOf(state);
  },
  deleteAccount: ({ state, member }) => erase(state, member),
  exportAccount: ({ state, member }) => ({
    about: "Das ist alles, was OpenAHV zu Ihrem Konto gespeichert hat.",
    created_at: now(),
    konten: { account: { id: member.id, email: member.email, created_at: member.since }, profile: state.profiles[member.id] },
    dokumente: { documents: state.documents.filter((entry) => entry.owner === member.id) },
    notizen: { notes: state.notes.filter((entry) => entry.owner === member.id) },
    meldungen: exportFor(state, member.id),
  }),
  listFactors: ({ state }) => factorsOf(state),
  startPasskey: () => ({ challenge: "beispiel" }),
  addPasskey({ state, body }) {
    state.factors[state.who].passkeys.push(passkeyOf(body.name || HERE));
    happened(state, "factor_added");
    finish(state);
    return factorsOf(state);
  },
  startTotp({ state }) {
    if (!state.factors[state.who].password) throw invalid("password");
    state.startsApp = state.who;
    const secret = "BEISPIELBEISPIELBEISPIELBEISPIEL";
    return { secret, uri: `otpauth://totp/OpenAHV:beispiel%40beispiel.test?secret=${secret}&issuer=OpenAHV&digits=6&period=30` };
  },
  addTotp({ state, body }) {
    if (state.startsApp !== state.who) throw new Refusal("code_wrong", { field: "code" }); // Der Schlüssel dazu ist schon gebraucht
    needCode(body.code);
    state.startsApp = null;
    state.factors[state.who].app = true;
    happened(state, "factor_added");
    finish(state);
    return factorsOf(state);
  },
  renewRecoveryCodes({ state }) {
    const made_at = now();
    Object.assign(state.factors[state.who], { recovery_codes_left: 10, recovery_codes_open: made_at });
    happened(state, "codes_renewed");
    const round = state.codesMade % 10; // jedes Mal andere, damit man alte und neue unterscheidet
    state.codesMade += 1;
    return { codes: Array.from({ length: 10 }, (_, index) => `${index + 1}-BEISP-IEL${round}${index}`), made_at };
  },
  keepRecoveryCodes({ state, body }) {
    const factors = state.factors[state.who];
    if (body.made_at !== factors.recovery_codes_open) throw new Refusal("conflict");
    factors.recovery_codes_open = null;
  },
  removeFactor({ state, path }) {
    const factors = state.factors[state.who];
    const known = path.id === "app" ? factors.app : factors.passkeys.some((entry) => entry.id === path.id);
    if (!known) throw new Refusal("not_found");
    if (factors.passkeys.length + (factors.app ? 1 : 0) < 2) throw new Refusal("conflict");
    if (path.id === "app") Object.assign(factors, { app: false, password: false });
    else factors.passkeys = factors.passkeys.filter((entry) => entry.id !== path.id);
    state.sessions[state.who] = state.sessions[state.who].filter((entry) => entry.current);
    happened(state, "factor_removed");
    return factorsOf(state);
  },
  listSessions: ({ state }) => list(state.sessions[state.who]),
  endSession({ state, path }) {
    const mine = state.sessions[state.who];
    if (!mine.some((entry) => entry.id === path.id)) throw new Refusal("not_found");
    state.sessions[state.who] = mine.filter((entry) => entry.id !== path.id);
    happened(state, "sessions_ended");
  },
  listSecurityEvents: ({ state }) => list(state.events[state.who]),
  listConsents: ({ state, member }) =>
    list([
      ...state.documents
        .filter((entry) => entry.owner === member.id && entry.editions.length)
        .map((entry) => ({ purpose: "publish", document: entry.id, text_version: WORDING, given_at: entry.editions[0].submitted_at }))
        .sort((a, b) => b.given_at.localeCompare(a.given_at)),
      { purpose: "account", document: null, text_version: WORDING, given_at: member.since },
    ]),
  withdrawConsent({ state, member, path, query }) {
    if (path.purpose === "account") {
      if (query.document !== undefined) throw invalid("document");
      erase(state, member);
      return;
    }
    const given = state.documents.filter(
      (entry) => entry.owner === member.id && entry.editions.length && (query.document === undefined || entry.id === query.document),
    );
    if (query.document !== undefined && !given.length) throw new Refusal("not_found");
    for (const document of given) Object.assign(document, { editions: [], share_token: null, is_unnamed: true }); // Widerrufen heisst löschen, und der Link ist zu
  },
  forgotPassword: () => null,
  resetPassword({ body }) {
    if (body.token === "abgelaufen") throw new Refusal("gone");
    if (/^(?:passwort|password|12345678|openahv)/i.test(body.password)) throw invalid("password");
  },
  seeNotices({ state, body }) {
    state.seenNotices.push(...body.seen.map((entry) => entry.code));
  },
  getProfile: ({ state }) => withHidden(state, state.profiles[state.who]),
  saveProfile: (request) => withHidden(request.state, saveProfile(request)),
  listVerifications({ state, member }) {
    const own = state.verifications.filter((entry) => entry.member === member.id);
    const last = memberOf(state, member.id).hidden || own.some(({ status }) => status === "confirmed") ? null : own.find(isRefused);
    return {
      items: own.map((proof) => ({ ...publicProof(proof), can_object_until: proof === last ? inDays(183) : null })),
      methods: Object.keys(BEGIN),
      answer_by: own.some((entry) => entry.next?.do.startsWith("wait")) ? inDays(4) : null,
    };
  },
  startVerification({ state, member, body }) {
    if (state.profiles[member.id].display_name === NEW_NAME) throw invalid("display_name");
    const begun = { place: null, address: null, link_found: null, ...BEGIN[body.method](body, member) };
    const proof = {
      id: newId(),
      member: member.id,
      method: body.method,
      status: "pending",
      public_label: "",
      expires_at: null,
      reason: null,
      ...begun,
    };
    const same = (entry) => entry.member === member.id && entry.status === "pending" && entry.method === proof.method && entry.place === proof.place;
    state.verifications = [proof, ...state.verifications.filter((entry) => !same(entry))];
    return publicProof(proof);
  },
  completeVerification({ state, member, path, body }) {
    const proof = state.verifications.find((entry) => entry.id === path.id && entry.member === member.id && entry.status === "pending");
    if (!proof) throw new Refusal("not_found");
    if (proof.next.do.startsWith("wait")) return publicProof(proof);
    if (proof.method === "org_email") {
      if (!body.code) throw invalid("code");
      needCode(body.code);
    }
    if (proof.method === "back_link") proof.link_found = proof.place !== "linkedin"; // LinkedIn lesen wir nie selbst
    proof.next = { do: "wait_for_team", text: "" };
    return publicProof(proof);
  },
  listInvitations: ({ state }) => list(state.invitations),
  invite({ state, body }) {
    const invitation = { id: newId(), organisation: body.organisation, email: body.email, created_at: now(), expires_at: inDays(14), used_at: null };
    state.invitations.unshift(invitation);
    return { id: invitation.id, expires_at: invitation.expires_at };
  },
  cancelInvitation({ state, path }) {
    if (!state.invitations.some((entry) => entry.id === path.id)) throw new Refusal("not_found");
    state.invitations = state.invitations.filter((entry) => entry.id !== path.id);
  },
};
