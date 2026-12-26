// Baustein «ergebnisse»: die Zahlen zu einer Fassung. Sie kommen nur aus dem Browser einer Person im Team, nur mit dem Modell der ausgelieferten Seite und nur,
// wenn dieser Browser vorher die Eichung richtig gerechnet hat (W-1, W-47).

import { monthsOf } from "../../../web/static/js/plattform/zahlen.js";
import { audit } from "../kern/index.js";
import { editionAt, objectOf } from "../oeffentlich/entscheide.js";
import { inputOf } from "../oeffentlich/grundlage.js";
import { clock, db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { reasonFor } from "../verwaltung/gruende.js";
import { isCalibrated } from "./eichung.js";
import { sameNumbers, siteModel, todaysFingerprints } from "./staende.js";

const PAGE = 20; // Ein Eintrag trägt eine ganze Einstellung. Der Browser rechnet ohnehin einen nach dem andern

const FUND_YEARS = ["2050", "2070"];

/**
 * Die Karte steht in der Liste und in den vier Antworten, das Ergebnis darunter. Beide nennen dieselben Zahlen. Nennt die Karte eine andere, ist eine von
 * beiden falsch, und niemand sähe es. Zurück kommt das erste Feld, das nicht passt.
 */
function wrongOnCard(card, { runs, without = {}, who_pays }) {
  const at = (run, name, year) => run?.yearly?.[name]?.[Number(year) - run.years.from] ?? null;
  const months = (name, year) => {
    const ratio = at(runs[name], "fund_ratio", year);
    return ratio === null ? null : monthsOf(ratio);
  };
  for (const year of FUND_YEARS) {
    if (!sameNumbers(card.fund_months[year], months("base", year))) return "fund_months";
    if (!sameNumbers(card.fund_low_high[year], [months("low", year), months("high", year)])) return "fund_low_high";
  }
  const [now, before] = [runs.base, without.base].map((run) => at(run, "mean_pension_2025_prices", 2050));
  const pension = card.measures.length && now !== null && before !== null ? now - before : null;
  if (!sameNumbers(card.pension_2050, pension)) return "pension_2050";
  return sameNumbers(card.who_pays, who_pays) ? null : "who_pays";
}

/** Prüft, ob diese Zahlen zu dieser Fassung und zu diesem Modell gehören. Ob sie stimmen, zeigt die Eichung. */
async function checkResult(edition, { model_fingerprint, basis, calibration, card, result }, model) {
  if (model_fingerprint !== model.fingerprint) throw new ApiError("outdated"); // Die Seite ist inzwischen neu. Neu laden, dann nochmals rechnen
  if (basis !== edition.basis) throw new ApiError("conflict");
  if (!(await isCalibrated(calibration))) throw new ApiError("invalid", { field: "calibration" });
  const isProposal = edition.kind === "proposal";
  if (isProposal !== (card !== null) || isProposal !== "who_pays" in result) throw new ApiError("invalid", { field: "card" });
  if ([result, card].some((one) => one && one.model.fingerprint !== model.fingerprint)) throw new ApiError("invalid", { field: "result.model" });
  const wrong = card && wrongOnCard(card, result);
  if (wrong) throw new ApiError("invalid", { field: `card.${wrong}` });
}

/** Legt ein Ergebnis ab, auch für alle anderen Fassungen dieses Dokuments mit derselben Grundlage. */
async function saveResult({ path, body, member }) {
  const edition = await editionAt(path.code, path.number);
  if (!edition) throw new ApiError("not_found");
  if (edition.owner_id === member.id) throw new ApiError("not_allowed");
  if (!["waiting", "public"].includes(edition.state) || edition.withdrawn_at !== null) throw new ApiError("conflict");
  const model = await siteModel(edition.kind);
  await checkResult(edition, body, model);
  // Version und Commit nennt der Server. Der Browser kann noch eine Seite offen haben, die mit demselben Modell früher gebaut wurde
  const named = (one) => JSON.stringify(one && { ...one, model });
  const [card, result, reason] = [named(body.card), named(body.result), body.correction?.trim() ?? ""];
  if ([...result].length > 200_000 || [...card].length > 4000) throw new ApiError("too_large"); // wie in der Datenbank

  const key = [edition.document_id, edition.number, model.fingerprint];
  const known = await db.one("SELECT * FROM edition_result WHERE document_id = ? AND number = ? AND model_fingerprint = ?", ...key);
  const isSame = known !== null && sameNumbers(JSON.parse(known.result), body.result) && sameNumbers(JSON.parse(known.card), body.card);
  if (known === null) {
    if (body.correction !== undefined) throw new ApiError("invalid", { field: "correction" }); // Es gibt noch nichts zu berichtigen
    await store(edition, model, { card, result, by: member.id });
    return;
  }
  if (body.correction === undefined) {
    if (!isSame) throw new ApiError("conflict");
    return; // Nur die Antwort ging verloren, oder zwei im Team rechneten dasselbe
  }
  if (!reason) throw new ApiError("invalid", { field: "correction" });
  if (isSame) throw new ApiError("conflict"); // Sonst stünde «berichtigt am» unter einer Zahl, die gleich blieb
  await db.batch([
    [
      // computed_at bleibt: Der Tag sagt auch, mit welchem Stand des Modells die Fassung erschienen ist
      "UPDATE edition_result SET card = ?, result = ?, computed_by = ?, corrected_at = ? WHERE document_id = ? AND number = ? AND model_fingerprint = ?",
      card,
      result,
      member.id,
      clock.now(),
      ...key,
    ],
    audit(member, "result.correct", objectOf(edition), reasonFor("result.correct", { own: reason, names: [edition.author_name] })),
  ]);
}

/** Legt die Zahlen ab. Zu jeder Fassung, die sie bekommt, steht im Protokoll, wer sie gerechnet hat und mit welchem Modell. */
async function store(edition, model, { card, result, by }) {
  const { document_id, number, basis } = edition;
  try {
    await db.batch([
      [
        `INSERT INTO edition_result (document_id, number, model_fingerprint, model_version, data_as_of, card, result, computed_by, computed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        document_id,
        number,
        model.fingerprint,
        model.version,
        model.data_as_of,
        card,
        result,
        by,
        clock.now(),
      ],
      [
        `INSERT INTO edition_result (document_id, number, model_fingerprint, model_version, data_as_of, card, result, computed_by, computed_at, copied_from)
         SELECT r.document_id, e.number, r.model_fingerprint, r.model_version, r.data_as_of, r.card, r.result, r.computed_by, r.computed_at, r.number
         FROM edition_result r JOIN edition e ON e.document_id = r.document_id AND e.number <> r.number AND e.basis = ? AND e.withdrawn_at IS NULL AND e.state IN ('waiting', 'public')
         WHERE r.document_id = ? AND r.number = ? AND r.model_fingerprint = ?
           AND NOT EXISTS (SELECT 1 FROM edition_result x WHERE x.document_id = e.document_id AND x.number = e.number AND x.model_fingerprint = r.model_fingerprint)`,
        basis,
        document_id,
        number,
        model.fingerprint,
      ],
      [
        `INSERT INTO audit_log (at, actor_id, action, object, reason)
         SELECT r.computed_at, r.computed_by, 'result.store', ? || r.number,
           iif(EXISTS (SELECT 1 FROM edition_result o WHERE o.document_id = r.document_id AND o.number = r.number AND o.model_fingerprint <> r.model_fingerprint), 'neu ', '') || ?
         FROM edition_result r WHERE r.document_id = ? AND r.model_fingerprint = ? AND ? IN (r.number, r.copied_from) ORDER BY r.number`,
        objectOf({ ...edition, number: "" }),
        `gerechnet mit Modell ${model.version} (${model.commit.slice(0, 7)})`,
        document_id,
        model.fingerprint,
        number,
      ],
    ]);
  } catch (error) {
    if (error.kind === "unique" || error.detail?.startsWith("edition_result: schon abgelegt")) throw new ApiError("conflict");
    throw error;
  }
}

/** Was mit dem heutigen Modell noch niemand gerechnet hat, Wartendes zuerst. Haben mehrere Fassungen dieselbe Grundlage, genügt eine. */
async function getComputeQueue({ query }) {
  // Der Prüfwert der Grafiken ändert sich auch mit dem Modell. Er sagt darum für alle Arten, ob der Browser denselben Stand hat
  const fingerprints = await todaysFingerprints();
  if (query.model_fingerprint !== fingerprints[1]) throw new ApiError("outdated");
  const start = query.cursor === undefined ? 0 : Number(/^\d{1,6}$/.exec(query.cursor)?.[0] ?? Number.NaN);
  if (Number.isNaN(start)) throw new ApiError("invalid", { field: "cursor" });
  // Der Zeiger zählt übersprungene Einträge. Was abgelegt ist, fällt weg, darum beginnt der Browser nach jedem Durchgang wieder vorn.
  const rows = await db.all(
    `SELECT code, number, kind, basis, content, summary,
       (SELECT card FROM edition_result r WHERE r.document_id = q.document_id AND r.number = q.number ORDER BY r.computed_at DESC, r.rowid DESC LIMIT 1) AS card_before
     FROM (
       SELECT d.code, d.kind, e.*, row_number() OVER (PARTITION BY e.document_id, e.basis ORDER BY e.number DESC) AS place
       FROM edition e JOIN document d ON d.id = e.document_id JOIN member m ON m.id = d.owner_id AND m.status = 'active'
       WHERE e.withdrawn_at IS NULL AND e.state IN ('waiting', 'public')
         AND NOT EXISTS (SELECT 1 FROM edition_result r WHERE r.document_id = e.document_id AND r.number = e.number AND r.model_fingerprint = CASE d.kind WHEN 'proposal' THEN ? ELSE ? END)
     ) q WHERE place = 1 ORDER BY state = 'waiting' DESC, submitted_at, document_id, number LIMIT ? OFFSET ?`,
    ...fingerprints,
    PAGE + 1,
    start,
  );
  const items = rows.slice(0, PAGE).map(({ content, summary, card_before, ...row }) => ({
    ...row,
    card_before: JSON.parse(card_before ?? "null"),
    input: inputOf(row.kind, JSON.parse(content), summary),
  }));
  return { items, next: rows.length > PAGE ? String(start + PAGE) : null };
}

/** Aufrufe aus der Schnittstelle. Der Name ist die operationId, die Funktion bekommt { path, query, body, member, … }. */
export const routes = { getComputeQueue, saveResult };
