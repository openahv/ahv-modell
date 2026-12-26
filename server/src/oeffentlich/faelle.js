// Fassungen, die auf das Team warten: neue zum Freigeben und solche, in denen nur Text neu war und die schon erschienen sind.

import { sameNumbers, siteModel, todaysFingerprints } from "../ergebnisse/staende.js";
import { clock, db } from "../plattform/index.js";
import { shiftedByHolidays } from "../verwaltung/einstellungen.js";
import { editionAt } from "./entscheide.js";
import { ANSWER } from "./fassungen.js";
import { inputOf, shownContent } from "./grundlage.js";
import { placesOfNew } from "./reihe.js";

const LOOK_AGAIN = { days: 7 };
const OPEN = `SELECT e.number, e.title, e.state, e.submitted_at, e.published_at, d.code, d.kind, d.owner_id,
    EXISTS (SELECT 1 FROM edition_result r WHERE r.document_id = e.document_id AND r.number = e.number AND r.model_fingerprint = CASE d.kind WHEN 'proposal' THEN ? ELSE ? END) AS is_computed
  FROM edition e JOIN document d ON d.id = e.document_id JOIN member m ON m.id = d.owner_id AND m.status = 'active'
  WHERE e.withdrawn_at IS NULL AND (e.state = 'waiting' OR (e.state = 'public' AND e.decided_by IS NULL AND e.reviewed_at IS NULL))`;

function caseView(row, shift, more = {}) {
  const isNew = row.state === "waiting";
  return {
    kind: isNew ? "edition" : "text_check",
    ref: `${row.code}/${row.number}`,
    title: row.title,
    urgency: isNew ? "normal" : "low",
    due_at: shift(clock.plus(isNew ? ANSWER : LOOK_AGAIN, isNew ? row.submitted_at : row.published_at)),
    minutes: isNew ? 4 : 1,
    count: 1,
    open_with: null,
    checks: [],
    details: { kind: row.kind },
    ...more,
  };
}

/** Alles, was wartet. Wer als neue Person noch nicht dran ist, steht nicht darin (reihe.js). */
export async function cases() {
  const fingerprints = await todaysFingerprints();
  const [rows, shift, placeOf] = await Promise.all([db.all(OPEN, ...fingerprints), shiftedByHolidays(), placesOfNew()]);
  const found = [];
  for (const row of rows) if (row.state !== "waiting" || (await placeOf(row.owner_id)) === null) found.push(caseView(row, shift));
  return found;
}

const partOf = (row) => ({
  number: row.number,
  title: row.title,
  summary: row.summary,
  change_note: row.change_note,
  content: shownContent(row),
});

/** Ein Fall mit allem, was es zum Lesen und Nachrechnen braucht. ref: «K7M2QX/2» */
export async function caseOf(kind, ref) {
  const [, code, number] = /^([2-9A-Z]{6})\/([1-9]\d{0,5})$/.exec(ref) ?? [];
  if (!["edition", "text_check"].includes(kind) || !code) return null;
  const row = await editionAt(code, Number(number));
  if (!row) return null;
  const model = await siteModel(row.kind);
  const resultOf = (one) =>
    db.one(
      "SELECT card, result FROM edition_result WHERE document_id = ? AND number = ? AND model_fingerprint = ?",
      row.document_id,
      one,
      model.fingerprint,
    );
  const last = row.public_edition === row.number ? await previousOf(row) : await editionAt(code, row.public_edition ?? 0);
  const [shift, placeOf, stored, before, person] = await Promise.all([
    shiftedByHolidays(),
    placesOfNew(),
    resultOf(row.number),
    last ? resultOf(last.number) : null,
    db.one(
      `SELECT v.public_label, v.status, v.expires_at FROM verification v WHERE v.member_id = ? AND v.confirmed_name = ? AND v.status IN ('confirmed', 'expired')
       ORDER BY v.status = 'confirmed' DESC, v.decided_at DESC LIMIT 1`,
      row.owner_id,
      row.author_name,
    ),
  ]);
  const content = JSON.parse(row.content);
  const isConfirmed = person?.status === "confirmed" && person.expires_at > clock.now();
  const card = JSON.parse(stored?.card ?? "null");
  return caseView(row, shift, {
    checks: [
      { label: "Person bestätigt", ok: isConfirmed, detail: person?.public_label ?? "" },
      { label: "Nachgerechnet", ok: stored !== null, detail: stored ? `mit dem Modell ${model.version}` : "" },
    ],
    details: {
      kind: row.kind,
      state: row.withdrawn_at === null ? row.state : "withdrawn",
      place: row.state === "waiting" ? await placeOf(row.owner_id) : null, // in der Reihe der neuen Personen, null heisst dran
      author_id: row.owner_id,
      author: { name: row.author_name, headline: row.author_headline, speaks_for: row.author_speaks_for, verification: person?.public_label ?? "" },
      interests: JSON.parse(row.author_interests),
      ...partOf(row),
      basis: row.basis,
      input: inputOf(row.kind, content, row.summary),
      previous: last ? partOf(last) : null,
      card,
      card_before: JSON.parse(before?.card ?? "null"),
      same_numbers: card !== null && before !== null && sameNumbers(card, JSON.parse(before.card)),
    },
  });
}

/** Die Fassung, die vor dieser öffentlich war. */
const previousOf = async (row) => {
  const number = await db.value(
    "SELECT max(number) FROM edition WHERE document_id = ? AND number < ? AND published_at IS NOT NULL",
    row.document_id,
    row.number,
  );
  return number === null ? null : editionAt(row.code, number);
};
