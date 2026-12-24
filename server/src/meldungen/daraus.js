// «Was wurde daraus?»: die öffentliche Liste. Darin steht nur, was das Team in eigenen Worten geschrieben hat, nie der Text einer Meldung und nie, wer sie
// geschickt hat. Meldungen zu Personen, Daten und Sicherheit fehlen, dafür sorgt auch die Datenbank.

import { db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

const PAGE = 50;
// Nur solche Stellen gehen hinaus. Was jemand selbst in die Anfrage geschrieben hat, erscheint nie auf unserer Seite
const SPOT = /^(?:seite|grafik|antwort|zahl|wert):[a-z0-9._/-]{1,80}$/i;
const DECISION = /\b[A-Z]-\d{1,2}\.\d{1,2}\b/;

const isKnown = (row) => row.result === null; // öffentlich, aber noch nie abgeschlossen

export async function listOutcomes({ query }) {
  const start = query.cursor === undefined ? 0 : Number(/^\d{1,6}$/.exec(query.cursor)?.[0] ?? Number.NaN);
  if (Number.isNaN(start)) throw new ApiError("invalid", { field: "cursor" });
  const rows = await db.all(
    `SELECT code, subject, outcome, result, fixed_version, coalesce(closed_at, updated_at) AS at FROM ticket WHERE outcome_public = 1
     ORDER BY result IS NOT NULL, at DESC, id LIMIT ? OFFSET ?`,
    PAGE + 1,
    start,
  );
  const items = rows.slice(0, PAGE).map((row) => ({
    code: row.code,
    spot: SPOT.test(row.subject) ? row.subject : "",
    outcome: row.outcome,
    result: isKnown(row) ? "known" : ["fixed", "as_intended"].includes(row.result) ? row.result : "explained",
    month: row.at.slice(0, 7),
    version: row.fixed_version,
    decision: DECISION.exec(row.outcome)?.[0] ?? null,
  }));
  return { items, next: rows.length > PAGE ? String(start + PAGE) : null };
}
