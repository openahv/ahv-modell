// VORLÄUFIG, gehört dem Baustein «verwaltung». Namen und Bedeutung bleiben.

import { db } from "../plattform/index.js";

const DEFAULTS = { away_until: "", on_duty: "", deputy: "", new_publishers_per_week: "5", chat_per_day: "100", chat_provider: "none" };

/** Ein Wert aus der Verwaltung als Text, sonst die Vorgabe. */
export async function setting(name) {
  if (!(name in DEFAULTS)) throw new TypeError(`Diese Einstellung gibt es nicht: ${name}`);
  return (await db.value("SELECT value FROM setting WHERE name = ?", name)) ?? DEFAULTS[name];
}
