// Vorläufig verbergen (W-22). Drohungen, private Angaben und falsche Namen entscheidet ein Mensch innert 24 Stunden. Schafft er es nicht, verbirgt die Seite
// den Inhalt, bis er entschieden hat. Damit daraus keine Waffe wird, gelten vier Bedingungen:
//
//   1. Wer meldet, nennt einen Namen und eine bestätigte Mail-Adresse, oder meldet mit dem eigenen Konto.
//   2. Es geht nur einmal je Fassung, Profil oder Entwurf, und nie über eine ältere Fassung nochmals.
//   3. Hat das Team schon entschieden, dass es sichtbar bleibt, geht es nie mehr.
//   4. Höchstens dreimal in 24 Stunden auf der ganzen Plattform. Danach bekommt das Team nur noch seine Mails.

import { MAY_PAUSE } from "../../../web/static/js/plattform/hilfe/arten.js";
import { RULE_FOR } from "../../../web/static/js/plattform/verwaltung/regeln.js";
import { forgetGone } from "../kern/loeschliste.js";
import { decidePerson } from "../konten/entscheide.js";
import { decideEdition } from "../oeffentlich/entscheide.js";
import { closeLink, openLink } from "../oeffentlich/sperre.js";
import { clock, db, task } from "../plattform/index.js";
import { draftIn, numberIn, targetOf } from "./stelle.js";

const PATIENCE = { hours: -24 };
const PER_DAY = 3;
// Zurückgezogenes bleibt mit einem Vermerk für alle lesbar. Einen Link stellt die Person jederzeit wieder ein, auch nach dem Papierkorb
const IN_REACH = { edition: ["public", "withdrawn"], person: ["public"], draft: ["public", "private", "trash"] };
const DRAFT = 0; // steht statt der Nummer einer Fassung, wenn es um den Link zu einem Entwurf geht

/** Verbirgt oder zeigt, was ein Fall meint. Beim Entwurf geht nur der Link zu, die Arbeit der Person bleibt, wie sie ist. */
function decideOn({ kind, ref }, decision, by) {
  if (kind === "person") return decidePerson(ref, decision, by === "system" ? { id: "system" } : by);
  if (kind === "draft") return decision.decision === "hide" ? closeLink(ref, decision, by) : openLink(ref, by, decision);
  return decideEdition(ref.split("/")[0], numberIn(ref), decision, by);
}

const due = () =>
  db.all(
    `SELECT id, kind, subject, document_id, about_id FROM ticket
     WHERE state IN ('new', 'in_progress') AND kind IN (SELECT value FROM json_each(?1)) AND coalesce(document_id, about_id) IS NOT NULL
       AND max(created_at, coalesce(email_confirmed_at, created_at)) <= ?2
       AND (member_id IS NOT NULL OR (reporter_name IS NOT NULL AND email_confirmed_at IS NOT NULL))
     ORDER BY created_at, id`,
    JSON.stringify([...MAY_PAUSE]),
    clock.plus(PATIENCE),
  );
// Verborgen wird immer der ganze Vorschlag. Ist über eine neuere Fassung schon entschieden, geht es darum auch über eine ältere nicht nochmals. Der Entwurf
// zählt für sich, und zwar nur einmal, auch wenn er sich ändert. Sonst ginge er nach jedem Speichern nochmals zu
const known = ({ document_id: document, about_id: person, subject }) =>
  db.value(
    "SELECT 1 FROM precaution WHERE (document_id = ?1 AND iif(?2 = 0, number = 0, number >= ?2)) OR (?1 IS NULL AND member_id = ?3)",
    document,
    document && (draftIn(subject) ? DRAFT : numberIn(subject)),
    person,
  );

/** Zu geht der ganze Vorschlag, darum zählt es für jede Fassung bis zur neusten. */
const placeOf = ({ kind, ref }) => (kind === "draft" ? DRAFT : numberIn(ref));

/** Verbirgt, was seit 24 Stunden auf einen Entscheid wartet. Bricht es vor dem Eintrag in der Liste ab, ist der Inhalt zu und fehlt nur in der Zählung. */
export async function pauseUndecided() {
  for (const ticket of await due()) {
    if ((await db.value("SELECT count(*) FROM precaution WHERE hidden_at > ?", clock.plus(PATIENCE))) >= PER_DAY) return;
    if ((await known(ticket)) !== null) continue;
    const target = await targetOf(ticket);
    if (!target || !IN_REACH[target.kind].includes(target.state)) continue;
    try {
      await decideOn(target, { decision: "hide", rule: RULE_FOR[ticket.kind] }, "system");
    } catch (error) {
      if (error.code === "conflict" || error.code === "not_found") continue; // genau jetzt war jemand schneller
      throw error;
    }
    await db.run(
      "INSERT INTO precaution (document_id, number, member_id, ticket_id, hidden_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
      ticket.document_id,
      placeOf(target),
      ticket.document_id === null ? ticket.about_id : null,
      ticket.id,
      clock.now(),
    );
  }
}

const RELEASE = {
  edition: `INSERT INTO precaution (document_id, number, ticket_id, released_at) VALUES (?1, ?2, ?3, ?4)
            ON CONFLICT (document_id, number) DO UPDATE SET released_at = excluded.released_at`,
  person: `INSERT INTO precaution (member_id, number, ticket_id, released_at) VALUES (?1, ?2, ?3, ?4)
           ON CONFLICT (member_id) DO UPDATE SET released_at = excluded.released_at`,
};

/**
 * «Bleibt sichtbar»: Danach verbirgt die Seite dasselbe nie mehr von selbst. Was vorläufig zu war, ist wieder da. Das gilt auch, wenn die Person inzwischen
 * alles zurückgenommen hat, denn an der Meldung war nichts dran.
 */
export async function release(ticket, by) {
  const document = ticket.document_id;
  const person = document === null ? ticket.about_id : null;
  const target = await targetOf(ticket);
  if (target === null) return;
  const isDraft = target.kind === "draft";
  if (target.paused) await decideOn(target, { decision: "show", reason: `nach Meldung ${ticket.code}, keine Regel verletzt` }, by);
  await db.batch([
    [
      "UPDATE precaution SET released_at = ? WHERE released_at IS NULL AND ((document_id = ? AND (number = 0) = ?) OR (document_id IS NULL AND member_id = ?))",
      clock.now(),
      document,
      isDraft,
      person,
    ],
    [document === null ? RELEASE.person : RELEASE.edition, document ?? person, placeOf(target), ticket.id, clock.now()],
  ]);
  if (document && !isDraft && !(await db.value("SELECT 1 FROM edition WHERE document_id = ? AND state = 'hidden'", document)))
    await forgetGone(document, "hidden");
}

task("vorlaeufig", "5min", pauseUndecided);
