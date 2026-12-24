// Konten und Sitzungen für Tests. Die Sitzung legt dieselbe Funktion an wie im Betrieb. Wer den ganzen Weg gehen will, vom Code in der Mail bis zum
// Passkey, nimmt konto.js.

import { openSession } from "../../src/konten/bibliothek.js";
import { clock, db, random } from "../../src/plattform/index.js";
import { COOKIE, signed } from "../../src/kern/sitzung.js";
import { ORIGIN } from "./server.js";

/**
 * Legt ein Konto an. Der Name beginnt immer mit «Beispielperson».
 * @param {string} id
 * @param {{ role?: "member" | "team", status?: "active" | "blocked", verified?: boolean, factor?: "passkey" | "none", handle?: string | null }} [more]
 */
export async function addMember(id, { role = "member", status = "active", verified = false, factor = "passkey", handle = null } = {}) {
  const now = clock.now();
  const name = `Beispielperson ${id}`;
  await db.batch([
    ["INSERT INTO auth_user (id, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, 1, ?, ?)", id, `${id}@beispiel.test`, now, now],
    ["INSERT INTO member (id, role, created_at) VALUES (?, ?, ?)", id, role, now],
    [
      "INSERT INTO profile (member_id, handle, display_name, headline, interests, visible, updated_at) VALUES (?, ?, ?, 'Tätigkeit', '[]', ?, ?)",
      id,
      handle,
      name,
      handle !== null,
      now,
    ],
    ["INSERT INTO consent (id, member_id, purpose, text_version, given_at) VALUES (?, ?, 'account', '2027-01', ?)", random.id(), id, now],
    factor === "passkey" && [
      `INSERT INTO auth_passkey (id, name, publicKey, userId, credentialID, counter, deviceType, backedUp, createdAt)
       VALUES (?, 'Beispielgerät', 'test', ?, ?, 0, 'singleDevice', 0, ?)`,
      random.id(),
      id,
      random.id(),
      now,
    ],
    verified && [
      `INSERT INTO verification (id, member_id, method, strength, status, confirmed_name, public_label, requested_at, decided_at, decided_by, expires_at)
       VALUES (?, ?, 'org_email', 'strong', 'confirmed', ?, 'Person bestätigt über die Mail-Adresse @beispiel.test, März 2027', ?, ?, 'befehl', ?)`,
      random.id(),
      id,
      name,
      now,
      now,
      clock.plus({ days: 730 }),
    ],
    status === "blocked" && ["UPDATE member SET status = 'blocked' WHERE id = ?", id],
  ]);
  return id;
}

/**
 * Meldet ein Konto an und gibt den Wert der Kopfzeile Cookie zurück. Die Sitzung gilt so lange wie im Betrieb, im Team also eine Stunde ohne Nutzung.
 * @param {string} id
 * @param {{ full?: boolean, fresh?: boolean, ownDevice?: boolean }} [more] full: false ist der erste Schritt ohne zweiten Faktor, fresh: false heisst,
 *   er ist älter als zehn Minuten, ownDevice: false ist ein fremdes Gerät
 */
export async function signIn(id, { full = true, fresh = true, ownDevice = true } = {}) {
  const session = await openSession(ORIGIN, id, { factor: full, device: "Testgerät", ownDevice });
  if (full && !fresh) await db.run("UPDATE auth_session SET factorAt = ? WHERE id = ?", clock.plus({ minutes: -11 }), session.id);
  return `${COOKIE}=${await signed(session.token)}`;
}
