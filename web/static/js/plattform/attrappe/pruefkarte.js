// Nachgestellt: die wartenden Fälle zu Personen mit ihrer Prüfkarte und was «bestätigen» und «ablehnen» bewirken. Gehört 134. Die Form ist die von
// server/src/konten/faelle.js, die Regeln sind die von entscheide.js, soweit die Ansicht sie braucht.

import { inDays, now, Refusal } from "../attrappe.js";

const invalid = (field) => new Refusal("invalid", { field });
const check = (label, ok, detail = "") => ({ label, ok, detail });

const baseCase = (kind, ref, title, due_at, more = {}) => ({
  kind,
  ref,
  title,
  urgency: kind === "text_check" ? "low" : "normal",
  due_at,
  minutes: kind === "text_check" ? 1 : 3,
  count: 1,
  open_with: null,
  checks: [],
  details: {},
  ...more,
});

const memberOf = (state, id) => state.members.find((entry) => entry.id === id) ?? null;
const isWaiting = (entry) => entry.status === "pending" && entry.next?.do.startsWith("wait");
const proofsOf = (state, id) => state.verifications.filter((entry) => entry.member === id && isWaiting(entry));
const isActive = (state, id) => memberOf(state, id)?.blocked === false;

// ---- Domains ----------------------------------------------------------------------------------------------------------------------------------

const rootOf = (domain) => domain.split(".").slice(-2).join(".");
function domainOf({ method, address }) {
  if (!address) return null;
  if (method === "org_email") return address.split("@")[1];
  return method === "back_link" ? new URL(address).hostname.replace(/^www\./, "") : null;
}
/** Organisationen, die das Team schon angesehen hat. Sie entstehen beim Bestätigen, ein Test kann sie auch selbst hineinschreiben. */
function known(state, proof) {
  const domain = domainOf(proof);
  if (!domain) return null;
  const wanted = proof.method === "org_email" ? domain : rootOf(domain);
  return state.orgDomains?.find((entry) => entry.domain === wanted) ?? null;
}

const canBeStrong = ({ method, place, employer }) =>
  method !== "back_link" || (place === "orcid" ? Boolean(employer) : !["own_site", "other"].includes(place));

// ---- Prüfkarte --------------------------------------------------------------------------------------------------------------------------------

const PLACES = { org_page: "Seite der Organisation", own_site: "eigene Webseite", linkedin: "LinkedIn", orcid: "ORCID", other: "andere Seite" };

function domainChecks(state, proof) {
  const found = known(state, proof);
  const domain = domainOf(proof);
  return [
    found
      ? check("Domain", true, `${found.domain} gehört zu «${found.name}», angesehen am ${found.checked_at.slice(0, 10)}`)
      : check(
          "Domain",
          null,
          `${domain} ist neu. Gehört sie dieser Organisation? Suchen Sie die Organisation selbst, nicht über einen Link der Person`,
        ),
  ];
}

function checksFor(state, proof) {
  if (proof.method === "call")
    return [check("Gespräch", null, "Laden Sie die Person über eine öffentlich bekannte Adresse ein. Nichts wird aufgenommen")];
  if (proof.method === "org_email")
    return [
      check(
        "Postfach der Organisation",
        true,
        proof.invited ? "Eingeladen an die Adresse von der Webseite der Organisation" : "Code richtig eingegeben",
      ),
      ...domainChecks(state, proof),
      check("Name auf der Webseite der Organisation", null, "Steht dort derselbe Name mit derselben Adresse, ist der Beleg stark, sonst schwach"),
    ];
  if (proof.place === "linkedin")
    return [
      check(
        "Link im Profil",
        null,
        "LinkedIn lässt keine Prüfung durch die Seite zu. Steht unser Link dort, und trägt das Profil das Zeichen «Identität»?",
      ),
      check("Alter des Profils", null, "Ein neues Profil mit wenigen Kontakten belegt nichts"),
    ];
  const label = `Link auf: ${PLACES[proof.place]}`;
  return [
    proof.link_found ? check(label, true, "gefunden") : check(label, null, "Die Seite liess sich nicht lesen. Bitte selbst öffnen"),
    ...(proof.place === "org_page" ? domainChecks(state, proof) : []),
  ];
}

// Der Stand, den das Team gesehen hat. Ändert die Person etwas, passt er nicht mehr
function stampOf(state, id) {
  const { display_name, headline, speaks_for, pending, about, website, interests } = state.profiles[id];
  const proofs = state.verifications
    .filter((entry) => entry.member === id && entry.status === "pending")
    .map((entry) => [entry.id, entry.next?.do, entry.address]);
  const text = JSON.stringify([display_name, headline, speaks_for, pending, about, website, interests, proofs]);
  let value = 2_166_136_261;
  for (let index = 0; index < text.length; index += 1) value = Math.imul(value ^ text.charCodeAt(index), 16_777_619);
  return `s${(value >>> 0).toString(16)}-${text.length}`;
}

function base(state, member) {
  const profile = state.profiles[member.id];
  const confirmed = state.verifications.find((entry) => entry.member === member.id && entry.status === "confirmed");
  return {
    seen: stampOf(state, member.id),
    name: profile.display_name,
    handle: profile.handle,
    headline: profile.headline,
    speaks_for: profile.speaks_for,
    member_since: member.since,
    status: member.blocked ? "blocked" : "active",
    verification: confirmed
      ? {
          status: "confirmed",
          confirmed_name: profile.display_name,
          public_label: confirmed.public_label,
          expires_at: confirmed.expires_at,
        }
      : null,
    hidden: member.hidden === true,
  };
}

const textOf = ({ about, website, interests }) => ({ about, website, interests });
const pendingOf = (profile) => {
  const { since, answer_by: _answerBy, ...pending } = profile.pending ?? {};
  return { pending: profile.pending ? pending : null, pending_since: since ?? null };
};

const CASES = {
  verification(state, member) {
    const waiting = proofsOf(state, member.id);
    if (!waiting.length) return null;
    const { display_name: name } = state.profiles[member.id];
    const same = state.members.filter((entry) => entry !== member && state.profiles[entry.id].display_name === name);
    const cards = waiting.map((proof) => ({
      id: proof.id,
      method: proof.method,
      place: proof.place,
      strength: proof.strength,
      can_be_strong: canBeStrong(proof),
      address: proof.method === "org_email" ? proof.address : null,
      domain: domainOf(proof),
      url: proof.method === "back_link" ? proof.address : null,
      submitted_at: now(),
      invited: proof.invited === true,
      organisation: known(state, proof),
      checks: checksFor(state, proof),
    }));
    return baseCase("verification", member.id, name, inDays(2), {
      minutes: waiting.some((proof) => proof.method === "call") ? 10 : 3,
      checks: [
        check("Name", null, `«${name}» muss Buchstabe für Buchstabe stimmen`),
        check("Gleicher Name auf der Plattform", same.length === 0, same.length ? `Es gibt schon: ${name}` : "kein anderes Konto"),
        check("Bekannte Person?", null, "Bei bekannten Namen zusätzlich über einen öffentlich bekannten Weg nachfragen"),
        ...cards.flatMap((card) => card.checks),
      ],
      details: { ...base(state, member), proofs: cards },
    });
  },

  /** Wie getPersonCase auf dem Server: gibt es immer, und ein neuer Text steht unter «text». */
  profile(state, member) {
    const profile = state.profiles[member.id];
    const { pending, pending_since: since } = pendingOf(profile);
    const checks = [];
    if (pending?.display_name) checks.push(check("Neuer Name", null, `Bisher «${profile.display_name}», neu «${pending.display_name}».`));
    if (pending?.headline) checks.push(check("Tätigkeit", null, "Erscheint immer mit dem Zusatz «eigene Angabe». Sie darf nicht täuschen"));
    if (pending?.speaks_for)
      checks.push(
        check("Spricht für", null, "Hat die Organisation das über ihre öffentliche Adresse bestätigt? Halten Sie im Grund fest, wann und wie"),
      );
    return baseCase("profile", member.id, profile.display_name, inDays(4, since ?? now()), {
      checks,
      details: { ...base(state, member), pending, pending_since: since, text: profile.text_changed_at ? textOf(profile) : null },
    });
  },

  text_check(state, member) {
    const profile = state.profiles[member.id];
    if (!profile.text_changed_at) return null;
    return baseCase("text_check", member.id, profile.display_name, inDays(7, profile.text_changed_at), {
      details: { ...base(state, member), ...textOf(profile) },
    });
  },
};

/** Ein Fall mit Prüfkarte, oder null, wenn er nicht hierher gehört. */
export function personCaseOf(state, kind, id) {
  const member = memberOf(state, id);
  return member && Object.hasOwn(CASES, kind) ? CASES[kind](state, member) : null;
}

/** Alle wartenden Fälle zu Personen, für den Eingang. Die Prüfkarte entsteht erst beim Öffnen. */
export function personCases(state) {
  return state.members
    .filter(({ id }) => isActive(state, id))
    .flatMap((member) => {
      const profile = state.profiles[member.id];
      return [
        proofsOf(state, member.id).length ? "verification" : null,
        profile.pending ? "profile" : null,
        profile.text_changed_at ? "text_check" : null,
      ]
        .filter(Boolean)
        .map((kind) => ({ ...CASES[kind](state, member), checks: [], details: {} }));
    });
}

// ---- Entscheide -------------------------------------------------------------------------------------------------------------------------------

const log = (state, action, id, reason = "") => state.log.unshift({ at: now(), actor: state.who, action, object: `konto:${id}`, reason });

function seenBy(state, id, body) {
  if (id === state.who) throw new Refusal("not_allowed");
  const member = memberOf(state, id);
  if (!member) throw new Refusal("not_found");
  if (!body.seen) throw invalid("seen");
  if (body.seen !== stampOf(state, id)) throw new Refusal("conflict");
  return member;
}

const month = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", month: "long", year: "numeric" });

function confirm(state, member, body) {
  const waiting = proofsOf(state, member.id);
  const chosen = (body.proofs ?? []).map(({ id, strength }) => ({ proof: waiting.find((entry) => entry.id === id), strength }));
  if (chosen.some(({ proof, strength }) => !proof || (strength === "strong" && !canBeStrong(proof)))) throw invalid("proofs");
  const sources = new Set(chosen.map(({ proof }) => (proof.method === "call" ? "call" : rootOf(domainOf(proof))))).size;
  if (!chosen.some(({ strength }) => strength === "strong") && sources < 2) throw invalid("proofs");
  // Was mitkommt, gilt nur für die eine Domain, zu der noch etwas fehlt
  const needsPage = ({ proof, strength }) => proof.method === "org_email" && strength === "strong" && !proof.invited;
  const open = chosen
    .filter(({ proof, strength }) => proof.method === "org_email" || (proof.place === "org_page" && strength === "strong"))
    .map((entry) => ({ ...entry, known: known(state, entry.proof) }))
    .filter((entry) => !entry.known || (needsPage(entry) && !entry.known.staff_page));
  if (open.length) {
    const [domain, ...others] = open.map(({ proof }) => (proof.method === "back_link" ? rootOf(domainOf(proof)) : domainOf(proof)));
    if (others.some((other) => other !== domain)) throw invalid("organisation");
    const { name = "", audience, staff_page: page = null } = body.organisation ?? {};
    if (!name.trim() || !audience) throw invalid(open[0].known ? "organisation.staff_page" : "organisation");
    if (!page && open.some(needsPage)) throw invalid("organisation.staff_page");
    const made = { domain, name: name.trim(), audience, staff_page: page, checked_at: now() };
    state.orgDomains = [...(state.orgDomains ?? []).filter((old) => old.domain !== domain), made];
  }
  const label = `Person bestätigt über ${chosen
    .map(({ proof }) => (proof.method === "call" ? "ein Gespräch" : domainOf(proof)))
    .join(" und ")}, ${month.format(new Date(now()))}`;
  const kept = new Set(chosen.map(({ proof }) => proof));
  for (const { proof, strength } of chosen)
    Object.assign(proof, { status: "confirmed", strength, next: null, address: null, public_label: label, expires_at: inDays(730) });
  state.verifications = state.verifications.filter((entry) => entry.member !== member.id || kept.has(entry));
  member.verified = true;
  const profile = state.profiles[member.id];
  Object.assign(profile, { visible: true, handle: profile.handle ?? profile.display_name.toLowerCase().replace(/[^a-z0-9]+/g, "-") });
  log(state, "account.confirm", member.id);
}

/** decideVerification: «confirm» oder «reject». */
export function decideVerification(state, id, body) {
  if (!["confirm", "reject"].includes(body.decision)) throw invalid("decision");
  if (body.decision === "reject" && !body.reason?.trim() && !body.rule) throw invalid("reason");
  const member = seenBy(state, id, body);
  if (body.decision === "confirm") return confirm(state, member, body);
  const waiting = proofsOf(state, id);
  if (!waiting.length) throw new Refusal("conflict");
  for (const proof of waiting) Object.assign(proof, { status: "rejected", next: null, address: null, reason: body.reason?.trim() ?? "" });
  log(state, "account.reject", id, body.rule ?? "");
}

/** Für decidePerson: «approve», «reject» mit fields und «text_ok». Alles andere entscheidet verwaltung.js. */
export function decideProfile(state, id, body) {
  if (body.decision === "reject" && !body.reason?.trim() && !body.rule) throw invalid("reason");
  const member = seenBy(state, id, body);
  const profile = state.profiles[id];
  if (body.decision === "text_ok") {
    if (!profile.text_changed_at) throw new Refusal("conflict");
    profile.text_changed_at = null;
    log(state, "account.text_ok", id);
    return;
  }
  if (!["approve", "reject"].includes(body.decision)) throw invalid("decision");
  const { since, answer_by, ...pending } = profile.pending ?? {};
  const fields = body.fields?.length ? body.fields : Object.keys(pending);
  if (!fields.length) throw new Refusal("conflict");
  if (fields.some((field) => !(field in pending))) throw invalid("fields");
  if (body.decision === "approve") {
    if (fields.includes("speaks_for") && !body.reason?.trim()) throw invalid("reason");
    if (fields.includes("display_name") && !member.verified) throw new Refusal("not_verified");
    for (const field of fields) profile[field] = pending[field];
    if (fields.includes("display_name")) member.name = pending.display_name;
  } else profile.answer = { fields, reason: body.reason?.trim() ?? "", at: now() };
  const rest = Object.fromEntries(Object.entries(pending).filter(([field]) => !fields.includes(field)));
  profile.pending = Object.keys(rest).length ? { ...rest, since, answer_by } : null;
  profile.revision += 1;
  log(state, `account.${body.decision}_changes`, id, fields.join(", "));
}
