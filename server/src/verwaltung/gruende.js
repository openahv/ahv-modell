// Der Grund im Protokoll: der eigene Satz des Teams, nach einem Einspruch die Nummer des Falls, sonst der feste Satz. Leer bleibt er nie, das erzwingt die
// Datenbank (audit_log.reason). Was eine Person geschrieben hat, steht nie darin.

import { FIXED } from "../../../web/static/js/plattform/verwaltung/gruende.js";
import { withoutNames } from "../konten/namen.js";
import { db } from "../plattform/index.js";

/**
 * Der offene Einspruch, um den es gerade geht, oder null.
 * @param {{ document?: string | null, person?: string | null, isDraft?: boolean }} about isDraft: gegen den geheimen Link, nicht gegen eine Fassung
 * @returns {Promise<string | null>} die Kennung der Meldung
 */
export const openAppeal = ({ document = null, person = null, isDraft = false }) =>
  db.value(
    `SELECT code FROM ticket WHERE kind = 'appeal' AND state <> 'closed'
       AND ((document_id = ?1 AND (subject LIKE 'entwurf:%') = ?2) OR (about_id = ?3 AND subject = 'person')) ORDER BY created_at LIMIT 1`,
    document,
    isDraft,
    person,
  );

/**
 * @param {string} action zum Beispiel «edition.show»
 * @param {{ own?: string, names?: string[], appeal?: string | null }} [more] own: der eigene Satz. names: So heisst die Person, um die es geht. Das steht nie da
 */
export function reasonFor(action, { own = "", names = [], appeal = null } = {}) {
  const text = own.replace(/[\s\p{Cc}]+/gu, " ").trim();
  if (text) return withoutNames(text, names);
  return appeal === null ? FIXED[action] : `nach Einspruch, Fall ${appeal}`;
}
