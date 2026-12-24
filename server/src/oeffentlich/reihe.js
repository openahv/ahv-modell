// Neue Personen: In sieben Tagen erscheinen höchstens so viele zum ersten Mal, wie das Team bewältigt (Einstellung «neue Personen pro Woche»). Wer früher
// eingereicht hat, kommt früher dran, vorziehen kann niemand. Neu ist, von wem noch nie etwas erschienen ist. Wer wartet, sieht den eigenen Platz.

import { clock, db } from "../plattform/index.js";
import { setting } from "../verwaltung/einstellungen.js";

const WEEK = { days: -7 };

/**
 * Liest die Reihe einmal und gibt eine Funktion zurück: der Platz einer Person in der Reihe. Null heisst, sie ist dran oder nicht neu, 1 heisst, sie ist
 * die nächste. Hat sie noch nichts eingereicht, ist es der Platz, den sie jetzt bekäme.
 * @returns {Promise<(memberId: string) => Promise<number | null>>}
 */
export async function placesOfNew() {
  const [most, begun, waiting] = await Promise.all([
    setting("new_publishers_per_week"),
    db.value(
      `SELECT count(*) FROM (SELECT min(e.published_at) AS first FROM edition e JOIN document d ON d.id = e.document_id
         WHERE e.published_at IS NOT NULL GROUP BY d.owner_id) WHERE first > ?`,
      clock.plus(WEEK),
    ),
    db.all(
      `SELECT d.owner_id AS id FROM edition e JOIN document d ON d.id = e.document_id JOIN member m ON m.id = d.owner_id AND m.status = 'active'
       WHERE e.state = 'waiting' AND e.withdrawn_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM edition o JOIN document x ON x.id = o.document_id WHERE x.owner_id = d.owner_id AND o.published_at IS NOT NULL)
       GROUP BY d.owner_id ORDER BY min(e.submitted_at), d.owner_id`,
    ),
  ]);
  const free = Math.max(0, Number(most) - begun);
  const places = new Map(waiting.map(({ id }, index) => [id, index + 1]));
  const isNew = async (id) =>
    places.has(id) ||
    (await db.value(
      "SELECT 1 FROM edition e JOIN document d ON d.id = e.document_id WHERE d.owner_id = ? AND e.published_at IS NOT NULL LIMIT 1",
      id,
    )) === null;
  return async (id) => {
    const place = (places.get(id) ?? places.size + 1) - free;
    return place > 0 && (await isNew(id)) ? place : null;
  };
}
