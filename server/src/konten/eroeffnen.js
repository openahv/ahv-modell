// Ein Konto eröffnen: Mail und ausdrückliches Ja, dann der Code aus der Mail. Vorher steht nur die Adresse in einer Zeile, die nach spätestens zwei
// Stunden verschwindet. Bis Stufe 3 geht es nur mit einer Einladung, und die gilt nur zusammen mit der Adresse, an die sie ging.

import { audit, count } from "../kern/index.js";
import { clock, db, hash, random, setup } from "../plattform/index.js";
import { reply } from "../rahmen/antwort.js";
import { ApiError } from "../rahmen/fehler.js";
import { reasonFor } from "../verwaltung/gruende.js";
import { mailWorks, openSession } from "./bibliothek.js";
import { askForMail, checkCode, cleanMail, freePlace, hint, MOST_WRONG, reuseLastCode, sendCode, useCode } from "./codes.js";
import { proofFromInvitation } from "./belege.js";
import { checkWording, consentStep } from "./einwilligung.js";
import { deviceFrom, withSession } from "./stand.js";

/** So heisst ein Konto, bis die Person ihren Namen eingibt. Sehen kann das nur sie selbst. */
export const NEW_NAME = "Neue Person";

async function invitationFor(token, email) {
  const found = token
    ? await db.one(
        "SELECT id, email, org_domain, role FROM invitation WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?",
        await hash(token),
        clock.now(),
      )
    : null;
  if (!found && setup().stage < 3) throw new ApiError("invitation_needed", { field: "invitation" });
  if (found && cleanMail(found.email) !== email) throw new ApiError("invalid", { field: "email" }); // Ein weitergeleiteter Link genügt nicht
  return found;
}

export const routes = {
  /** Antwortet immer gleich. Gibt es zur Adresse schon ein Konto, steht das nur in der Mail. */
  async createAccount({ body, connection, later }) {
    checkWording("account", body.consent.text_version);
    const email = cleanMail(body.email);
    if (!mailWorks(email)) throw new ApiError("invalid", { field: "email" });
    const invitation = await invitationFor(body.invitation, email);
    // Eine Einladung lässt sich nicht erraten. Wer eine hat, soll nicht warten, weil andere gerade viele Konten eröffnen.
    const giveBack = invitation ? null : await count("signup", { connection, all: true }, { puzzle: body.task ?? null });
    const registration = random.token();
    const data = {
      text_version: body.consent.text_version,
      given_at: clock.now(),
      invitation: invitation?.id ?? null,
      domain: invitation?.role === "member" ? invitation.org_domain : null, // Im Team braucht es keine öffentliche Bestätigung
    };
    await askForMail({ purpose: "signup", email, connection, later }, async () =>
      (await db.value("SELECT id FROM auth_user WHERE email = ?", email)) !== null
        ? hint(email, "account_exists")
        : {
            kind: "code",
            send: () => sendCode({ purpose: "signup", email, id: registration, data }),
            renew: () => reuseLastCode({ id: registration, email, data }),
          },
    ).catch(async (error) => {
      await giveBack?.(); // Ging gar keine Mail hinaus, zählt es auch nicht als neues Konto. Sonst verbrauchte ein einziger Anschluss die vierzig des Tages
      throw error;
    });
    return reply(202, { registration });
  },

  /**
   * Erst hier entsteht das Konto. Danach fehlt noch der erste Faktor.
   * Kommt die Antwort nie an, drückt die Person nochmals. Das Konto gibt es dann schon, und es geht am selben Ort weiter. Mit dem ersten Faktor
   * verschwindet der Code (zugang.js).
   */
  async confirmEmail({ body, connection, origin, header }) {
    const mailed = await checkCode({ purpose: "signup", id: body.registration, code: body.code, connection, most: MOST_WRONG.own });
    if (mailed.member_id) await db.run("DELETE FROM auth_session WHERE userId = ?", mailed.member_id); // die von vorhin kennt niemand
    const id = mailed.member_id ?? (await newAccount(mailed));
    return withSession(await openSession(origin, id, { factor: false, device: deviceFrom(header), ownDevice: false }), { ownDevice: false });
  },
};

/** Legt das Konto an, mit allem oder gar nicht. Gibt seine Kennung zurück. */
async function newAccount(mailed) {
  const { text_version, given_at, invitation, domain } = mailed.data;
  const [id, now] = [random.id(), clock.now()];
  try {
    await db.batch([
      ["INSERT INTO auth_user (id, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, 1, ?, ?)", id, mailed.email, now, now],
      // Ist die Einladung inzwischen benutzt oder zurückgezogen, entsteht keine Zeile. Dann scheitert der nächste Schritt und mit ihm alles.
      invitation
        ? ["INSERT INTO member (id, role, created_at) SELECT ?, role, ? FROM invitation WHERE id = ? AND used_at IS NULL", id, now, invitation]
        : ["INSERT INTO member (id, created_at) VALUES (?, ?)", id, now],
      ["INSERT INTO profile (member_id, display_name, updated_at) VALUES (?, ?, ?)", id, NEW_NAME, now],
      consentStep({ memberId: id, purpose: "account", textVersion: text_version, givenAt: given_at }),
      invitation && audit("system", "account.accept_invitation", `konto:${id}`, reasonFor("account.accept_invitation")),
      domain && proofFromInvitation({ memberId: id, domain }),
      invitation && ["UPDATE invitation SET used_at = ?, email = NULL WHERE id = ?", now, invitation],
      ["UPDATE mail_code SET member_id = ? WHERE id = ?", id, mailed.id],
      useCode(mailed), // Alle anderen Codes für diese Adresse gelten nicht mehr
      await freePlace("code", mailed.email),
    ]);
  } catch (error) {
    // Dieselbe Adresse oder Einladung war in einem zweiten Fenster schneller
    if (error.kind === "unique" || error.kind === "reference") throw new ApiError("code_expired", { field: "code" });
    throw error;
  }
  return id;
}
