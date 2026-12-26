// Baustein «oeffentlich»: Fassungen einreichen, zurückziehen und lesen, dazu der geheime Link. Er gehört 131. Was ein Baustein abgeben kann, steht in
// ../rahmen/bausteine.js.
//
// Was andere sehen, liest dieser Baustein nur aus den Sichten der Datenbank (migrations/0302_sichten.sql).

import { sameNumbers, siteModel } from "../ergebnisse/staende.js";
import { clock, db } from "../plattform/index.js";
import { share, submit, withdraw } from "./einreichen.js";
import { editionsOf } from "./fassungen.js";
import { getPerson, getPublished, getShared, listPublished } from "./lesen.js";
import { closedLinksOf } from "./link.js";

export { caseOf, cases } from "./faelle.js";
export { mails } from "./mails.js";
export { pages } from "./seiten.js";

/** Aufrufe aus der Schnittstelle. Der Name ist die operationId, die Funktion bekommt { path, query, body, member, … }. */
export const routes = {
  submitEdition: ({ path, body, member }) => submit(path.id, body, member),
  withdrawEdition: ({ path, body, member }) => withdraw(path.id, path.number, body.what, member),
  setShare: ({ path, body, member }) => share(path.id, body, member),
  listPublished,
  getPublished,
  getShared,
  getPerson,
};

const NEWS = { days: -90 }; // So lange steht ein Entscheid als Hinweis da, wenn ihn niemand wegklickt

/**
 * Hinweise nach dem Anmelden. Weggeklicktes merkt sich der Server nach kind und code, darum ist der code bei jedem neuen Anlass anders: «K7M2QX 2.1.0» heisst,
 * mit diesem Modell gibt es neue Zahlen, «K7M2QX 3 public», dass Fassung 3 erschienen ist. Dieselbe Fassung kann später verborgen werden.
 */
export async function noticesFor(memberId) {
  // Ohne die Angaben zum Modell fehlt nur der Hinweis auf neue Zahlen. Anmelden muss immer gehen.
  const { fingerprint, version } = (await siteModel().catch(() => null)) ?? { fingerprint: "", version: "" };
  const [decided, cards] = await Promise.all([
    db.all(
      `SELECT d.code, e.number, e.state FROM edition e JOIN document d ON d.id = e.document_id
       WHERE d.owner_id = ? AND d.deleted_at IS NULL AND e.withdrawn_at IS NULL AND e.decided_at > ? AND e.number = (
         SELECT x.number FROM edition x WHERE x.document_id = d.id AND x.decided_at IS NOT NULL AND x.withdrawn_at IS NULL ORDER BY x.decided_at DESC, x.number DESC LIMIT 1)
       ORDER BY e.decided_at DESC`,
      memberId,
      clock.plus(NEWS),
    ),
    db.all(
      `SELECT d.code, a.card, b.card AS card_now FROM document d JOIN edition e ON e.document_id = d.id AND e.number = d.public_edition
       JOIN edition_result b ON b.document_id = d.id AND b.number = e.number AND b.model_fingerprint = ?
       JOIN edition_result a ON a.rowid = (SELECT r.rowid FROM edition_result r WHERE r.document_id = d.id AND r.number = e.number AND r.computed_at <= e.published_at
                                           ORDER BY r.computed_at DESC, r.rowid DESC LIMIT 1)
       WHERE d.owner_id = ? AND a.model_fingerprint <> b.model_fingerprint ORDER BY d.code`,
      fingerprint,
      memberId,
    ),
  ]);
  return [
    ...decided.map(({ code, number, state }) => ({ kind: "edition_decided", code: `${code} ${number} ${state}` })),
    ...cards
      .filter(({ card, card_now }) => !sameNumbers(JSON.parse(card), JSON.parse(card_now)))
      .map(({ code }) => ({ kind: "new_model", code: `${code} ${version}` })),
  ];
}

/** Alle Fassungen einer Person mit dem, was dazu gespeichert ist, für «Meine Daten». Dazu, wann das Team einen geheimen Link geschlossen hat. */
export async function exportFor(memberId) {
  const rows = await db.all(
    `SELECT e.*, d.id, d.code, d.kind, s.body AS statement, s.by_name AS statement_by FROM edition e JOIN document d ON d.id = e.document_id
     LEFT JOIN statement s ON s.document_id = d.id WHERE d.owner_id = ? ORDER BY d.created_at, d.id, e.number`,
    memberId,
  );
  const views = new Map();
  for (const { id } of rows) if (!views.has(id)) views.set(id, new Map((await editionsOf(id)).map((edition) => [edition.number, edition])));
  return {
    editions: rows.map((row) => ({
      code: row.code,
      kind: row.kind,
      ...views.get(row.id).get(row.number),
      author: { name: row.author_name, headline: row.author_headline, speaks_for: row.author_speaks_for },
      interests: JSON.parse(row.author_interests),
      license: row.license,
      content: JSON.parse(row.content),
      statement: row.statement === null ? null : { text: row.statement, by: row.statement_by },
    })),
    closed_links: await closedLinksOf(memberId),
  };
}
