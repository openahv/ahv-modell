// Was rund um Personen auf das Team wartet, und die Prüfkarte dazu. Was sich prüfen lässt, hat die Seite schon geprüft. Offen bleibt, was nur ein Mensch
// beurteilen kann: Gehört die Domain wirklich dieser Organisation? Stimmt der Name Buchstabe für Buchstabe? Ist es eine bekannte Person?
//
// Ein Fall gehört zu einer Person und nicht zu einem einzelnen Beleg, denn manchmal braucht es zwei. Darum ist `ref` immer die Kennung der Person.

import { db } from "../plattform/index.js";
import { canBeStrong } from "./belege.js";
import { distance, hasForeignLetters, knownOrganisation, lookalikeOf, rootOf } from "./domains.js";
import { deadlines } from "./fristen.js";
import { coreOf } from "./namen.js";
import { stampOf } from "./profil.js";

const parse = (text) => (text === null || text === undefined ? null : JSON.parse(text));
const check = (label, ok, detail = "") => ({ label, ok, detail });

const WAITING = {
  verification: `SELECT p.member_id AS id, p.display_name AS name, min(v.submitted_at) AS since, max(v.method = 'call') AS call, count(*) AS count
                 FROM verification v JOIN profile p ON p.member_id = v.member_id JOIN member m ON m.id = v.member_id
                 WHERE v.status = 'pending' AND v.submitted_at IS NOT NULL AND m.status = 'active' GROUP BY p.member_id`,
  profile: `SELECT p.member_id AS id, p.display_name AS name, p.pending_since AS since FROM profile p JOIN member m ON m.id = p.member_id
            WHERE p.pending IS NOT NULL AND m.status = 'active'`,
  text_check: `SELECT p.member_id AS id, p.display_name AS name, p.text_changed_at AS since FROM profile p JOIN member m ON m.id = p.member_id
               WHERE p.text_changed_at IS NOT NULL AND m.status = 'active'`,
};
const MINUTES = { verification: 3, profile: 3, text_check: 1 };

const caseFor = (dueOf, kind, row, more = {}) => ({
  kind,
  ref: row.id,
  title: row.name,
  urgency: kind === "text_check" ? "low" : "normal",
  due_at: dueOf(kind, row.since),
  minutes: row.call ? 10 : MINUTES[kind],
  count: 1,
  open_with: null,
  checks: [],
  details: {},
  ...more,
});

/** Alles, was wartet. Die Prüfkarte entsteht erst, wenn jemand den Fall öffnet. */
export async function cases() {
  const dueOf = await deadlines();
  const lists = await Promise.all(Object.entries(WAITING).map(async ([kind, sql]) => (await db.all(sql)).map((row) => caseFor(dueOf, kind, row))));
  return lists.flat();
}

// ---- Prüfkarte ------------------------------------------------------------------------------------------------------------------------------

/** Konten, deren Name gleich oder fast gleich aussieht. */
async function namesakes(memberId, name) {
  const core = coreOf(name);
  const near = (other) => other === core || (core.length >= 8 && distance(other, core) <= 1);
  const others = await db.all("SELECT member_id AS id, display_name AS name, handle FROM profile WHERE member_id <> ?", memberId);
  return others.filter((other) => near(coreOf(other.name)));
}

async function domainChecks(proof) {
  const known = await knownOrganisation(proof);
  if (known) return [check("Domain", true, `${known.domain} gehört zu «${known.name}», angesehen am ${known.checked_at.slice(0, 10)}`)];
  const all = await db.all("SELECT domain, organisation FROM org_domain");
  const parent = all.find((row) => rootOf(row.domain) === rootOf(proof.proof_domain));
  if (parent)
    return [check("Domain", null, `${proof.proof_domain} gehört wie ${parent.domain} zu «${parent.organisation}». Wer bekommt dort ein Postfach?`)];
  const confirmed = all.map((row) => row.domain);
  const like = lookalikeOf(proof.proof_domain, confirmed);
  if (hasForeignLetters(proof.proof_domain))
    return [check("Domain", false, `${proof.proof_domain} enthält fremde Buchstaben, die täuschend ähnlich aussehen können`)];
  if (like) return [check("Domain", false, `${proof.proof_domain} sieht ähnlich aus wie ${like}`)];
  return [
    check(
      "Domain",
      null,
      `${proof.proof_domain} ist neu. Gehört sie dieser Organisation? Suchen Sie die Organisation selbst, nicht über einen Link der Person`,
    ),
  ];
}

const PLACES = { org_page: "Seite der Organisation", own_site: "eigene Webseite", linkedin: "LinkedIn", orcid: "ORCID", other: "andere Seite" };

function linkChecks(proof, findings) {
  const place = PLACES[proof.place];
  if (proof.place === "linkedin")
    return [
      check(
        "Link im Profil",
        null,
        "LinkedIn lässt keine Prüfung durch die Seite zu. Steht unser Link dort, und trägt das Profil das Zeichen «Identität»?",
      ),
      check("Alter des Profils", null, "Ein neues Profil mit wenigen Kontakten belegt nichts"),
    ];
  if (findings.state !== "read") return [check(`Link auf: ${place}`, null, "Die Seite liess sich nicht lesen. Bitte selbst öffnen")];
  const result = [
    check(`Link auf: ${place}`, findings.link, findings.link ? "gefunden" : "nicht gefunden"),
    check("Name auf dieser Seite", findings.name, findings.name ? "kommt vor" : "kommt nicht vor"),
  ];
  if (proof.place === "orcid")
    result.push(
      check(
        "Eintrag einer Organisation",
        Boolean(findings.employer),
        findings.employer || "Alles hat die Person selbst eingetragen, das allein genügt nicht",
      ),
    );
  return result;
}

async function checksFor(proof) {
  const findings = parse(proof.findings);
  if (proof.method === "call")
    return [check("Gespräch", null, "Laden Sie die Person über eine öffentlich bekannte Adresse ein. Nichts wird aufgenommen")];
  if (proof.method === "org_email")
    return [
      check(
        "Postfach der Organisation",
        true,
        findings.invited ? "Eingeladen an die Adresse von der Webseite der Organisation" : "Code richtig eingegeben",
      ),
      ...(await domainChecks(proof)),
      check("Name auf der Webseite der Organisation", null, "Steht dort derselbe Name mit derselben Adresse, ist der Beleg stark, sonst schwach"),
    ];
  return [...linkChecks(proof, findings), ...(proof.place === "org_page" ? await domainChecks(proof) : [])];
}

/** Der Stempel kommt zuerst. Ändert die Person etwas, während die Karte entsteht, passt er nicht mehr, und niemand entscheidet über Ungesehenes. */
async function person(id) {
  const seen = await stampOf(id);
  const row = await db.one(`SELECT p.*, m.created_at, m.status, m.role FROM profile p JOIN member m ON m.id = p.member_id WHERE p.member_id = ?`, id);
  if (!row) return null;
  const confirmed = await db.one(
    "SELECT status, confirmed_name, public_label, expires_at FROM verification WHERE member_id = ? AND status IN ('confirmed', 'expired', 'revoked') ORDER BY status = 'confirmed' DESC, decided_at DESC LIMIT 1",
    id,
  );
  return { seen, row, confirmed };
}

const base = ({ seen, row, confirmed }) => ({
  seen,
  name: row.display_name,
  handle: row.handle,
  headline: row.headline,
  speaks_for: row.speaks_for,
  member_since: row.created_at,
  status: row.status,
  verification: confirmed,
  hidden: row.hidden_at !== null,
});

const CASES = {
  async verification(id, found) {
    const proofs = await db.all(
      "SELECT * FROM verification WHERE member_id = ? AND status = 'pending' AND submitted_at IS NOT NULL ORDER BY submitted_at",
      id,
    );
    if (!proofs.length) return null;
    const { row } = found;
    const same = await namesakes(id, row.display_name);
    const checks = [
      check("Name", null, `«${row.display_name}» muss Buchstabe für Buchstabe stimmen`),
      check(
        "Gleicher Name auf der Plattform",
        same.length === 0,
        same.length
          ? `Es gibt schon: ${same.map((other) => `${other.name}${other.handle ? ` (/person/${other.handle})` : ""}`).join(", ")}`
          : "kein anderes Konto",
      ),
      check("Bekannte Person?", null, "Bei bekannten Namen zusätzlich über einen öffentlich bekannten Weg nachfragen"),
    ];
    const cards = [];
    for (const proof of proofs) {
      const own = await checksFor(proof);
      checks.push(...own);
      cards.push({
        id: proof.id,
        method: proof.method,
        place: proof.place,
        strength: proof.strength,
        can_be_strong: canBeStrong(proof),
        address: proof.pending_email,
        domain: proof.proof_domain,
        url: proof.proof_url,
        submitted_at: proof.submitted_at,
        invited: parse(proof.findings).invited === true,
        organisation: proof.proof_domain && (await knownOrganisation(proof)),
        checks: own,
      });
    }
    return caseFor(
      await deadlines(),
      "verification",
      { id, name: row.display_name, since: proofs[0].submitted_at, call: proofs.some((proof) => proof.method === "call") },
      {
        checks,
        details: { ...base(found), proofs: cards },
      },
    );
  },

  /** Gibt es immer, auch wenn nichts wartet. Die Verwaltung zeigt damit eine Person. */
  async profile(id, found) {
    const { row } = found;
    const pending = parse(row.pending);
    const checks = [];
    if (pending?.display_name) {
      const same = await namesakes(id, pending.display_name);
      checks.push(
        check("Neuer Name", null, `Bisher «${row.display_name}», neu «${pending.display_name}». Er gilt danach auch in allen früheren Fassungen`),
        check("Gleicher Name auf der Plattform", same.length === 0, same.map((other) => other.name).join(", ") || "kein anderes Konto"),
      );
    }
    if (pending?.headline) checks.push(check("Tätigkeit", null, "Erscheint immer mit dem Zusatz «eigene Angabe». Sie darf nicht täuschen"));
    if (pending?.speaks_for)
      checks.push(
        check("Spricht für", null, "Hat die Organisation das über ihre öffentliche Adresse bestätigt? Halten Sie im Grund fest, wann und wie"),
      );
    return caseFor(
      await deadlines(),
      "profile",
      { id, name: row.display_name, since: row.pending_since ?? row.updated_at },
      {
        checks,
        details: { ...base(found), pending, pending_since: row.pending_since },
      },
    );
  },

  async text_check(id, found) {
    const { row } = found;
    if (row.text_changed_at === null) return null;
    return caseFor(
      await deadlines(),
      "text_check",
      { id, name: row.display_name, since: row.text_changed_at },
      {
        details: { ...base(found), about: row.about, website: row.website, interests: parse(row.interests) },
      },
    );
  },
};

/** Ein einzelner Fall mit Prüfkarte, oder null, wenn er nicht hierher gehört. */
export async function caseOf(kind, ref) {
  if (!Object.hasOwn(CASES, kind)) return null;
  const found = await person(ref);
  return found && CASES[kind](ref, found);
}
