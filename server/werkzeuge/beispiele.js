// Füllt eine leere Datenbank mit erfundenen Personen und Vorschlägen, für den Laptop und für Tests. Geht denselben Weg wie im Betrieb: einwilligen,
// einreichen, nachrechnen, freigeben. So stimmt auch alles, was die Datenbank selbst nachführt.

import { MODEL, PEOPLE, PROPOSALS } from "../../web/static/js/plattform/beispiele.js";
import { clock, db, hash, random } from "../src/plattform/index.js";

const STARTED = "2027-02-01T09:00:00.000Z";

/** Alle, die man auf dem Laptop mit einem Klick sein kann. */
export const ACCOUNTS = [
  { id: "beispiel-team", name: "Beispielperson T", what: "Team", role: "team" },
  { id: "beispiel-team-2", name: "Beispielperson U", what: "Team, zweite Person", role: "team" },
  ...PEOPLE.map((person) => ({ id: person.id, name: person.name, what: "bestätigte Person mit einem Vorschlag", person })),
  { id: "beispiel-h", name: "Beispielperson H", what: "Konto, Bestätigung wartet", pending: true },
  { id: "beispiel-i", name: "Beispielperson I", what: "Konto, noch nicht bestätigt" },
  { id: "beispiel-j", name: "Beispielperson J", what: "gesperrt", blocked: true },
];

const account = ({ id, name, role = "member", person = null, blocked = false }) => [
  ["INSERT INTO auth_user (id, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, 1, ?, ?)", id, `${id}@beispiel.test`, STARTED, STARTED],
  ["INSERT INTO member (id, role, status, created_at) VALUES (?, ?, ?, ?)", id, role, blocked ? "blocked" : "active", STARTED],
  [
    `INSERT INTO profile (member_id, handle, display_name, headline, speaks_for, speaks_for_confirmed_at, about, interests, interests_updated_at, visible, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    person?.handle ?? null,
    name,
    person?.headline ?? "",
    person?.speaks_for ?? "",
    person?.speaks_for ? STARTED : null,
    person?.about ?? "",
    person ? JSON.stringify(person.interests) : null,
    person ? STARTED : null,
    Boolean(person),
    STARTED,
  ],
  ["INSERT INTO consent (id, member_id, purpose, text_version, given_at) VALUES (?, ?, 'account', '2027-01', ?)", random.id(), id, STARTED],
  [
    "INSERT INTO auth_passkey (id, name, publicKey, userId, credentialID, counter, deviceType, backedUp, createdAt) VALUES (?, 'Beispielgerät', 'beispiel', ?, ?, 0, 'singleDevice', 0, ?)",
    random.id(),
    id,
    random.id(),
    STARTED,
  ],
];

const confirmed = ({ id, name, verification }) => [
  `INSERT INTO verification (id, member_id, method, strength, status, confirmed_name, public_label, requested_at, decided_at, decided_by, expires_at)
   VALUES (?, ?, 'org_email', 'strong', 'confirmed', ?, ?, ?, ?, 'beispiel-team', ?)`,
  random.id(),
  id,
  name,
  verification,
  STARTED,
  STARTED,
  clock.plus({ days: 730 }, STARTED),
];

async function publish(proposal, author) {
  const document = random.id();
  const consent = random.id();
  const first = proposal.editions[0].published_at;
  await db.batch([
    [
      "INSERT INTO document (id, code, kind, owner_id, title, draft, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      document,
      proposal.code,
      proposal.kind,
      proposal.owner,
      proposal.title,
      JSON.stringify(proposal.content),
      first,
      first,
    ],
    [
      "INSERT INTO consent (id, member_id, purpose, object, text_version, given_at) VALUES (?, ?, 'publish', ?, '2027-01', ?)",
      consent,
      proposal.owner,
      document,
      first,
    ],
  ]);
  for (const edition of proposal.editions) {
    // Frühere Fassungen hatten eine andere Einstellung, darum eine andere Grundlage.
    const basis = await hash(JSON.stringify([proposal.content.settings, edition.number === proposal.editions.length ? 0 : edition.number]));
    const at = edition.published_at;
    await db.batch([
      [
        `INSERT INTO edition (document_id, number, state, title, summary, content, basis, author_name, author_headline, author_speaks_for, author_interests, change_note, consent_id, submitted_at)
         VALUES (?, ?, 'waiting', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        document,
        edition.number,
        proposal.title,
        proposal.summary,
        JSON.stringify(proposal.content),
        basis,
        author.name,
        author.headline,
        author.speaks_for,
        JSON.stringify(author.interests),
        edition.change_note,
        consent,
        at,
      ],
      [
        "INSERT INTO edition_result (document_id, number, model_commit, model_version, data_as_of, card, result, computed_by, computed_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'beispiel-team', ?)",
        document,
        edition.number,
        MODEL.commit,
        MODEL.version,
        MODEL.data_as_of,
        JSON.stringify(proposal.card),
        JSON.stringify(proposal.result),
        at,
      ],
      [
        "UPDATE edition SET state = 'public', decided_by = 'beispiel-team', decided_at = ?, published_at = ? WHERE document_id = ? AND number = ?",
        at,
        at,
        document,
        edition.number,
      ],
      [
        "INSERT INTO audit_log (at, actor_id, action, object) VALUES (?, 'beispiel-team', 'edition.approve', ?)",
        at,
        `vorschlag:${proposal.code}/${edition.number}`,
      ],
    ]);
  }
  return document;
}

const note = (owner, document, anchor, label, body) => [
  "INSERT INTO note (id, owner_id, document_id, anchor, anchor_label, body, model_version, model_commit, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  random.id(),
  owner,
  document,
  anchor,
  label,
  body,
  MODEL.version,
  MODEL.commit,
  STARTED,
  STARTED,
];

/** @returns {Promise<Record<string, string>>} Kennung des Vorschlags -> Kennung des Dokuments */
export async function seed() {
  await db.batch([
    ...ACCOUNTS.flatMap(account),
    ...PEOPLE.map(confirmed),
    [
      "INSERT INTO verification (id, member_id, method, strength, status, confirmed_name, requested_at) VALUES (?, 'beispiel-h', 'call', 'strong', 'pending', 'Beispielperson H', ?)",
      random.id(),
      STARTED,
    ],
  ]);
  const documents = {};
  for (const proposal of PROPOSALS)
    documents[proposal.code] = await publish(
      proposal,
      PEOPLE.find((person) => person.id === proposal.owner),
    );
  const own = documents.Q5KB9T;
  await db.batch([
    note("beispiel-g", own, "regler:reference_age_men", "Referenzalter Männer", "Mit 67 ginge es auch ohne Mehrwertsteuer. Nochmals prüfen."),
    note("beispiel-g", own, "jahr:fund_ratio@2045", "Fonds, 2045", "Ohne Änderung ist hier das Geld aufgebraucht."),
    note("beispiel-g", null, "entscheid:C-1.4", "Entscheid C-1.4", "Warum der Satz bei der Kürzung neutral ist, muss ich nachlesen."),
    ["INSERT INTO shelf (member_id, ref, position, added_at) VALUES ('beispiel-g', 'vorschlag:K7M2QX', 1, ?)", STARTED],
    [
      "INSERT INTO document (id, code, kind, owner_id, title, draft, created_at, updated_at) VALUES (?, 'M4XQ8T', 'proposal', 'beispiel-g', 'Erste Idee, noch nichts gerechnet', ?, ?, ?)",
      random.id(),
      JSON.stringify({
        format: 1,
        settings: { scenario: "base", values: {} },
        model: MODEL,
        summary: "",
        goal: { text: "", tests: [], why: "", evidence: [] },
        steps: [],
        evidence: [],
        side_effects: [],
        objections: [],
        assumptions: [],
        open: [],
        turning_point: "",
      }),
      STARTED,
      STARTED,
    ],
  ]);
  return documents;
}
