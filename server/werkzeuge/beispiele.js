// Füllt eine leere Datenbank mit erfundenen Personen und Vorschlägen, für den Laptop und für Tests. Geht denselben Weg wie im Betrieb: einwilligen,
// einreichen, nachrechnen, freigeben. So stimmt auch alles, was die Datenbank selbst nachführt.

import { ACCOUNTS, MODEL, PEOPLE, PROPOSALS } from "../../web/static/js/plattform/beispiele.js";
import { FIXED } from "../../web/static/js/plattform/verwaltung/gruende.js";
import { basisOf, inputOf } from "../src/oeffentlich/grundlage.js";
import { clock, db, hash, random } from "../src/plattform/index.js";
import { ticketSteps } from "./beispiele-meldungen.js";

// Die Beispiele spielen im Frühling 2027. Vorher rücken alle Tage gleich weit zurück, damit Neues immer jünger ist als sie.
const NEWEST = PROPOSALS.flatMap((proposal) => proposal.editions.map((edition) => edition.published_at))
  .sort()
  .at(-1);
const moved = (time) => {
  const late = Math.max(0, Math.ceil((Date.parse(NEWEST) - Date.parse(clock.now())) / 86_400_000) + 1);
  return clock.plus({ days: -late }, time);
};
let STARTED = "";

const account = ({ id, name, role, blocked = false }, person = PEOPLE.find((entry) => entry.id === id) ?? null) => [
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

// Der Weg passt zum Satz. Sonst stünde auf /konto unter «Mail Ihrer Organisation» etwas über ORCID
const wayOf = (line) =>
  line.includes("Mail-Adresse")
    ? ["org_email", null]
    : line.includes("ORCID")
      ? ["back_link", "orcid"]
      : line.includes("Webseite")
        ? ["back_link", "org_page"]
        : ["call", null];

const confirmed = ({ id, name, verification }) => [
  `INSERT INTO verification (id, member_id, method, place, strength, status, confirmed_name, public_label, requested_at, decided_at, decided_by, expires_at)
   VALUES (?, ?, ?, ?, 'strong', 'confirmed', ?, ?, ?, ?, 'beispiel-team', ?)`,
  random.id(),
  id,
  ...wayOf(verification),
  name,
  verification,
  STARTED,
  STARTED,
  clock.plus({ days: 730 }, STARTED),
];

// Diese Person hat alles eingerichtet. Benutzen lässt sich davon nichts, denn die Werte passen zu keinem Passwort und zu keiner App.
const everyFactor = (id) => [
  [
    "INSERT INTO auth_account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (?1, ?2, 'credential', ?2, '$argon2id$v=19$m=19456,t=2,p=1$', ?3, ?3)",
    random.id(),
    id,
    STARTED,
  ],
  ["INSERT INTO auth_totp (id, secret, userId, verified, createdAt) VALUES (?, '', ?, 1, ?)", random.id(), id, STARTED],
  ...Array.from({ length: 10 }, (_, index) => [
    "INSERT INTO recovery_code (member_id, number, code_hash, created_at, kept) VALUES (?, ?, '$argon2id$v=19$m=19456,t=2,p=1$', ?, 1)",
    id,
    index + 1,
    STARTED,
  ]),
];

async function publish(proposal, author) {
  const document = random.id();
  const consent = random.id();
  const first = moved(proposal.editions[0].published_at);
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
    const newest = await basisOf(inputOf(proposal.kind, proposal.content, proposal.summary));
    const basis = edition.number === proposal.editions.length ? newest : await hash(`${newest} ${edition.number}`);
    const at = moved(edition.published_at);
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
        "INSERT INTO edition_result (document_id, number, model_fingerprint, model_version, data_as_of, card, result, computed_by, computed_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'beispiel-team', ?)",
        document,
        edition.number,
        MODEL.fingerprint,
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
    ]);
  }
  // Der Hinweis «Ihre Fassung ist erschienen» ist schon weggeklickt
  const seen = { [`edition_decided ${proposal.code} ${proposal.editions.at(-1).number} public`]: 1 };
  await db.run("UPDATE member SET notice_seen = json_patch(notice_seen, ?) WHERE id = ?", JSON.stringify(seen), proposal.owner);
  return document;
}

/** Das Protokoll zu allen Fassungen, in der Reihenfolge der Zeit, wie es entstanden wäre. */
const approvals = () =>
  PROPOSALS.flatMap(({ code, editions }) => editions.map(({ number, published_at: at }) => [moved(at), `vorschlag:${code}/${number}`]))
    .sort(([a], [b]) => a.localeCompare(b))
    .map((row) => [
      "INSERT INTO audit_log (at, actor_id, action, object, reason) VALUES (?, 'beispiel-team', 'edition.approve', ?, ?)",
      ...row,
      FIXED["edition.approve"],
    ]);

const note = (owner, document, minute, anchor, label, body) => [
  "INSERT INTO note (id, owner_id, document_id, anchor, anchor_label, body, model_version, model_commit, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  random.id(),
  owner,
  document,
  anchor,
  label,
  body,
  MODEL.version,
  MODEL.commit,
  ...Array(2).fill(clock.plus({ minutes: minute }, STARTED)),
];

/** @returns {Promise<Record<string, string>>} Kennung des Vorschlags -> Kennung des Dokuments */
export async function seed() {
  STARTED = moved("2027-02-01T09:00:00.000Z");
  await db.batch([
    ...ACCOUNTS.flatMap((entry) => account(entry)),
    ...PEOPLE.map(confirmed),
    ...everyFactor("beispiel-g"),
    [
      "INSERT INTO verification (id, member_id, method, strength, status, requested_at, submitted_at) VALUES (?, 'beispiel-h', 'call', 'strong', 'pending', ?, ?)",
      random.id(),
      ...Array(2).fill(clock.plus({ days: -2 })),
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
    note("beispiel-g", own, 1, "regler:reference_age_men", "Referenzalter Männer", "Mit 67 ginge es auch ohne Mehrwertsteuer. Nochmals prüfen."),
    note("beispiel-g", own, 2, "jahr:fund_ratio@2045", "Fonds, 2045", "Ohne Änderung ist hier das Geld aufgebraucht."),
    note("beispiel-g", null, 3, "entscheid:C-1.4", "Entscheid C-1.4", "Warum der Satz bei der Kürzung neutral ist, muss ich nachlesen."),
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
    ...approvals(),
    ...(await ticketSteps()),
  ]);
  return documents;
}
