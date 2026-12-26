// Einladungen für Fachleute. Das Team sucht die Adresse selbst auf der Webseite der Organisation. Wer den Link einlöst und den Code aus der Mail an
// dieselbe Adresse eingibt, hat den Beleg «Mail der Organisation» schon erbracht.

import { audit, count } from "../kern/index.js";
import { clock, db, hash, mail, random } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { reasonFor } from "../verwaltung/gruende.js";
import { mailWorks } from "./bibliothek.js";
import { cleanMail } from "./codes.js";
import { isPrivateMail } from "./domains.js";

/** So lange gilt eine Einladung. */
export const INVITED_FOR = { days: 14 };

/**
 * Legt eine Einladung an und gibt den geheimen Teil des Links zurück. In der Datenbank steht nur ein Prüfwert davon.
 * @param {{ email: string, organisation: string, by: string, role?: "member" | "team" }} invitation role «team» setzt nur der Befehl auf dem Server
 */
export async function createInvitation({ email, organisation, by, role = "member" }) {
  const token = random.token();
  const id = random.id();
  const expires_at = clock.plus(INVITED_FOR);
  await db.batch([
    [
      `INSERT INTO invitation (id, token_hash, email, org_domain, organisation, invited_by, role, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      await hash(token),
      email,
      email.split("@")[1],
      organisation,
      by,
      role,
      clock.now(),
      expires_at,
    ],
    audit({ id: by }, "invitation.create", `einladung:${id}`, role === "team" ? "Teamkonto, per Befehl" : reasonFor("invitation.create")),
  ]);
  return { id, token, expires_at };
}

export const routes = {
  async listInvitations() {
    const items = await db.all(
      `SELECT id, organisation, CASE WHEN used_at IS NULL AND expires_at > ?1 THEN email END AS email, created_at, expires_at, used_at FROM invitation
       WHERE created_at > ?2 AND role = 'member' ORDER BY created_at DESC, id LIMIT 50`,
      clock.now(),
      clock.plus({ days: -60 }),
    );
    return { items, next: null };
  },

  async invite({ body, member }) {
    const email = cleanMail(body.email);
    const organisation = body.organisation.trim();
    if (!mailWorks(email) || isPrivateMail(email.split("@")[1])) throw new ApiError("invalid", { field: "email" }); // Ein privates Postfach belegt nichts
    if (organisation.length < 2) throw new ApiError("invalid", { field: "organisation" });
    if (await db.value("SELECT id FROM invitation WHERE email = ? AND used_at IS NULL AND expires_at > ?", email, clock.now()))
      throw new ApiError("conflict");
    const giveBack = await count("invite", { all: true });
    const { id, token, expires_at } = await createInvitation({ email, organisation, by: member.id });
    try {
      await count("mail", { all: true });
      await mail.send({ to: email, template: "invitation", data: { token, organisation, days: INVITED_FOR.days } });
    } catch (error) {
      await db.run("DELETE FROM invitation WHERE id = ?", id); // Ohne Mail gibt es niemanden, der sie einlösen könnte
      await giveBack();
      throw error;
    }
    return { id, expires_at };
  },

  async cancelInvitation({ path: { id }, member }) {
    if (!(await db.value("SELECT id FROM invitation WHERE id = ? AND used_at IS NULL AND role = 'member'", id))) throw new ApiError("not_found");
    await db.batch([
      ["DELETE FROM invitation WHERE id = ? AND used_at IS NULL", id],
      audit(member, "invitation.cancel", `einladung:${id}`, reasonFor("invitation.cancel")),
    ]);
  },
};
