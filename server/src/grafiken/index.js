// Baustein «grafiken»: die Merkliste, und was beim Teilen eigener Grafiken und Vorträge erscheint (seiten.js). Die Merkliste ist privat wie eine Notiz, darum
// steht in jeder Frage an die Datenbank die Person dabei.
// Was er abgeben kann, steht in ../rahmen/bausteine.js.

import { clock, db } from "../plattform/index.js";

export { pages } from "./seiten.js";

/** Aufrufe aus der Schnittstelle. Der Name ist die operationId, die Funktion bekommt { path, query, body, member, … }. */
export const routes = {
  async getShelf({ member }) {
    const rows = await db.all("SELECT ref FROM shelf WHERE member_id = ? ORDER BY position", member.id);
    return { items: rows.map((row) => row.ref) };
  },

  // Die Liste kommt immer ganz. Was darin fehlt, verschwindet. Was schon da war, behält die Zeit, zu der es dazukam.
  async saveShelf({ body, member }) {
    const list = JSON.stringify([...new Set(body.items)]);
    await db.batch([
      ["DELETE FROM shelf WHERE member_id = ? AND ref NOT IN (SELECT value FROM json_each(?))", member.id, list],
      [
        `INSERT INTO shelf (member_id, ref, position, added_at) SELECT ?, value, key + 1, ? FROM json_each(?) WHERE true
         ON CONFLICT (member_id, ref) DO UPDATE SET position = excluded.position`,
        member.id,
        clock.now(),
        list,
      ],
    ]);
  },
};

/** Die eigene Merkliste, für «Meine Daten». */
export const exportFor = async (memberId) => ({
  shelf: await db.all("SELECT ref, added_at FROM shelf WHERE member_id = ? ORDER BY position", memberId),
});
