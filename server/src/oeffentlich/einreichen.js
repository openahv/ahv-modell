// Was die Person mit ihrem Dokument tut: einreichen, zurückziehen, unter einem geheimen Link zeigen. Zahlen des Modells kommen dabei nie von ihr.

import { checkContent, draftOf } from "../dokumente/arbeitsfassung.js";
import { forOthers } from "../grafiken/oeffentlich.js";
import { count } from "../kern/index.js";
import { rememberGone } from "../kern/loeschliste.js";
import { authorDetails, giveConsent } from "../konten/personen.js";
import { clock, db, random } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { editionsOf, reasonsToWait } from "./fassungen.js";
import { basisOf, impossibleSetting, inputOf } from "./grundlage.js";
import { linkOf } from "./link.js";

/** Das eigene Dokument, sonst dieselbe Antwort wie bei einem, das es nicht gibt. */
async function ownDraft(id, member) {
  const draft = await draftOf(id);
  if (draft?.ownerId !== member.id) throw new ApiError("not_found");
  return draft;
}

const editionOf = async (documentId, number) => (await editionsOf(documentId)).find((edition) => edition.number === number);

/** Alles, was in die Fassung kommt und danach eingefroren ist. Wirft, wenn etwas fehlt. */
async function frozen(draft, body, member) {
  const summary = body.summary.trim();
  if (draft.title.trim().length < 3) throw new ApiError("invalid", { field: "title" });
  if (!summary) throw new ApiError("invalid", { field: "summary" });
  checkContent(draft.kind, draft.content);
  const wrong = draft.kind === "proposal" ? await impossibleSetting(draft.content) : null;
  if (wrong) throw new ApiError("invalid", { field: `draft.${wrong}` });
  const author = await authorDetails(member.id);
  if (!author) throw new ApiError("not_verified");
  if (author.interests === null) throw new ApiError("interests_missing", { field: "interests" });
  if (body.on_behalf && !author.speaksFor) throw new ApiError("invalid", { field: "on_behalf" });
  const content = forOthers(draft.kind, draft.content); // Notizen zu Folien bleiben bei der Person, auch in der Datenbank
  return {
    title: draft.title, // genau wie im Entwurf, sonst hiesse er danach «seither geändert»
    summary,
    content: JSON.stringify(content),
    basis: await basisOf(inputOf(draft.kind, content, summary)),
    name: author.name,
    headline: author.headline,
    speaksFor: body.on_behalf ? author.speaksFor : "",
    interests: JSON.stringify(author.interests),
    changeNote: (body.change_note ?? "").trim(),
  };
}

const isSame = (row, wanted) =>
  row.title === wanted.title &&
  row.summary === wanted.summary &&
  row.content === wanted.content &&
  row.change_note === wanted.changeNote &&
  row.author_name === wanted.name &&
  row.author_headline === wanted.headline &&
  row.author_speaks_for === wanted.speaksFor &&
  row.author_interests === wanted.interests;

/**
 * Reicht die Arbeitsfassung ein. Unterscheidet sie sich nur im Text von der öffentlichen Fassung, erscheint sie sofort und übernimmt deren Ergebnisse. Eine
 * Fassung, die noch wartet, ersetzt sie.
 */
export async function submit(id, body, member) {
  if (member.role === "team") throw new ApiError("not_allowed"); // W-50
  const draft = await ownDraft(id, member);
  if (draft.revision !== body.revision) throw new ApiError("conflict");
  const wanted = await frozen(draft, body, member);
  const consent = await giveConsent(member.id, id, body.consent.text_version);
  const document = await db.one("SELECT * FROM document WHERE id = ?", id);
  if (!document) throw new ApiError("not_found");
  // Ging nur die Antwort verloren, kommt dasselbe nochmals. Dann gilt, was schon da ist.
  const newest = await db.one("SELECT * FROM edition WHERE document_id = ? ORDER BY number DESC LIMIT 1", id);
  if (newest?.withdrawn_at === null && ["waiting", "public"].includes(newest.state) && isSame(newest, wanted)) return editionOf(id, newest.number);

  await count("submit", { member: member.id });
  const number = document.last_number + 1;
  const now = clock.now();
  const steps = [
    consent.step,
    ["UPDATE edition SET withdrawn_at = ? WHERE document_id = ? AND state = 'waiting' AND withdrawn_at IS NULL", now, id],
    [
      // Hat inzwischen ein anderes Fenster gespeichert oder eingereicht, bleibt die Nummer leer. Das nimmt die Datenbank nicht an, und das ganze Bündel fällt dahin.
      `INSERT INTO edition (document_id, number, state, title, summary, content, basis, author_name, author_headline, author_speaks_for, author_interests,
         change_note, consent_id, submitted_at)
       VALUES (?, CASE WHEN EXISTS (SELECT 1 FROM document WHERE id = ? AND revision = ? AND last_number = ? AND deleted_at IS NULL) THEN ? END,
         'waiting', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      id,
      body.revision,
      document.last_number,
      number,
      wanted.title,
      wanted.summary,
      wanted.content,
      wanted.basis,
      wanted.name,
      wanted.headline,
      wanted.speaksFor,
      wanted.interests,
      wanted.changeNote,
      consent.id,
      now,
    ],
  ];
  const publish = [
    [
      `INSERT INTO edition_result (document_id, number, model_fingerprint, model_version, data_as_of, card, result, computed_by, computed_at, copied_from, corrected_at)
       SELECT document_id, ?, model_fingerprint, model_version, data_as_of, card, result, computed_by, computed_at, number, corrected_at
       FROM edition_result WHERE document_id = ? AND number = ?`,
      number,
      id,
      document.public_edition,
    ],
    ["UPDATE edition SET state = 'public', published_at = ? WHERE document_id = ? AND number = ?", now, id, number],
  ];
  const waits = (await reasonsToWait(document, wanted)).length > 0;
  try {
    await db.batch(waits ? steps : [...steps, ...publish]);
  } catch (error) {
    if (error.detail === "edition.number" || error.kind === "unique") throw new ApiError("conflict");
    // Zwischen dem Nachsehen und dem Schreiben kam eine Meldung oder ein Entscheid dazu. Dann wartet die Fassung wie jede andere.
    if (waits || error.kind !== "rule") throw error;
    await db.batch(steps);
  }
  return editionOf(id, number);
}

/**
 * Nimmt eine wartende Fassung zurück oder zieht alles Erschienene zurück. Das zweite trifft immer alle Fassungen, das tut die Datenbank, und es lässt sich
 * nicht rückgängig machen. Darum gilt es nur, wenn die Person genau das vor sich hatte.
 * @param {"waiting" | "published"} what was die Person vor sich hat
 */
export async function withdraw(id, number, what, member) {
  await ownDraft(id, member);
  const find = () => db.one("SELECT state, published_at, withdrawn_at FROM edition WHERE document_id = ? AND number = ?", id, number);
  const edition = await find();
  if (!edition) throw new ApiError("not_found");
  // Ein altes Fenster zeigt «wartet», und das Team hat sie inzwischen freigegeben oder abgelehnt
  if ((edition.published_at !== null) !== (what === "published") || edition.state === "rejected") throw new ApiError("conflict");
  if (edition.withdrawn_at === null)
    await db.run(
      "UPDATE edition SET withdrawn_at = ? WHERE document_id = ? AND number = ? AND withdrawn_at IS NULL AND (published_at IS NOT NULL) = ?",
      clock.now(),
      id,
      number,
      what === "published",
    );
  const after = await find();
  if (!after) throw new ApiError("not_found");
  if (after.withdrawn_at === null) throw new ApiError("conflict"); // in derselben Sekunde entschieden
  if (after.published_at !== null) await rememberGone(id, "withdrawn");
  return editionOf(id, number);
}

/** Schaltet den geheimen Link zur Arbeitsfassung ein, erneuert ihn oder schaltet ihn aus. Für einen gesperrten Stand gibt es keinen (link.js). */
export async function share(id, { on, renew = false }, member) {
  const { shareToken } = await ownDraft(id, member);
  if (on && (await linkOf(id)).state === "barred") throw new ApiError("not_allowed");
  // Nach einer Meldung abgeschaltet (sperre.js): Bis das Team ihn wieder zulässt, gibt es für das ganze Dokument keinen neuen
  if (on && (await db.value("SELECT 1 FROM link_gate WHERE document_id = ?", id)) !== null) throw new ApiError("conflict");
  const token = on ? ((renew ? null : shareToken) ?? random.token()) : null;
  // Zwei Fenster schalten zugleich ein: Es gilt der Link, der zuerst da war, sonst hätte eines einen toten kopiert.
  await db.run(
    "UPDATE document SET share_token = CASE WHEN ? AND share_token IS NOT NULL THEN share_token ELSE ? END WHERE id = ? AND owner_id = ? AND deleted_at IS NULL",
    on && !renew,
    token,
    id,
    member.id,
  );
  return { share_token: (await ownDraft(id, member)).shareToken, link: await linkOf(id) };
}
