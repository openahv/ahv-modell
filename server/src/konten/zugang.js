// Der Zugang zum eigenen Konto: Passkeys, Passwort mit App, Ersatzcodes, Mail-Adresse.
//
// Den ersten Faktor richtet man in der Vorstufe ein, gleich nach dem Code aus der Mail. Für jede spätere Änderung verlangt der Kern einen Faktor, der
// höchstens zehn Minuten alt ist. Was sich ändert, steht in den Ereignissen, und die Person bekommt eine Mail.
// Ein Passwort öffnet das Konto nur zusammen mit der App. Darum gehen beide auch zusammen wieder weg.

import { count } from "../kern/index.js";
import { forgetGone, NO_MAIL, rememberGone } from "../kern/loeschliste.js";
import { clock, db, mail, queueMail, random } from "../plattform/index.js";
import { reply } from "../rahmen/antwort.js";
import { ApiError } from "../rahmen/fehler.js";
import { completeSignIn, useAppCode } from "./anmelden.js";
import * as library from "./bibliothek.js";
import { askForMail, checkCode, cleanMail, freePlace, hint, MOST_WRONG, newRecoveryCodes, renewCodes, sendCode, useCode } from "./codes.js";
import { event } from "./ereignisse.js";
import { contactOf } from "./personen.js";
import { checkPassword } from "./regeln.js";
import { deviceFrom, looksLikePasskey, stateOf, withSession } from "./stand.js";

/** Form Factors. */
export async function factorsOf(memberId) {
  const passkeys = await db.all(
    "SELECT id, coalesce(name, 'Passkey') AS name, substr(createdAt, 1, 10) AS added_on FROM auth_passkey WHERE userId = ? ORDER BY createdAt, rowid",
    memberId,
  );
  const { app, left, open, password, email } = await db.one(
    `SELECT EXISTS (SELECT 1 FROM auth_totp WHERE userId = ?1 AND verified = 1) AS app, EXISTS (SELECT 1 FROM auth_account WHERE userId = ?1) AS password,
            (SELECT count(*) FROM recovery_code WHERE member_id = ?1 AND used_at IS NULL) AS left,
            (SELECT created_at FROM recovery_code WHERE member_id = ?1 AND kept = 0 LIMIT 1) AS open, (SELECT email FROM auth_user WHERE id = ?1) AS email`,
    memberId,
  );
  return {
    email: email.endsWith(NO_MAIL) ? "" : email,
    passkeys,
    app: app === 1,
    recovery_codes_left: left,
    recovery_codes_open: open,
    password: password === 1,
  };
}

const loginOf = (memberId) =>
  db.one("SELECT email, EXISTS (SELECT 1 FROM auth_account WHERE userId = auth_user.id) AS password FROM auth_user WHERE id = ?", memberId);

const endOtherSessions = (member) => ["DELETE FROM auth_session WHERE userId = ? AND id <> ?", member.id, member.session];

// Gilt die Sitzung noch, und läuft keine Wartefrist nach dem Zurücksetzen? Beides kann sich ändern, während jemand einen Faktor einrichtet.
const STILL_IN = "EXISTS (SELECT 1 FROM auth_session s JOIN member m ON m.id = s.userId WHERE s.id = ? AND coalesce(m.reset_from, '') <= ?)";

/**
 * Schliesst das Einrichten ab, ganz oder gar nicht. In der Vorstufe ist der neue Faktor zugleich der zweite Schritt: Die Person hat ihn eben gezeigt.
 * @param {string | null} app die neue App, falls es eine ist. Begann ein anderes Fenster inzwischen von vorn, gibt es sie nicht mehr
 * @param {string | null} passkey der neue Passkey. Ihn hat die Bibliothek schon gespeichert, darum verschwindet er wieder, wenn etwas nicht stimmt
 */
async function factorAdded(member, { origin, header, cookies = [], app = null, passkey = null }) {
  const device = deviceFrom(header);
  const still = [member.session, clock.now()];
  try {
    await db.batch([
      // Stimmt etwas nicht mehr, fehlt hier die Person. Das nimmt die Datenbank nicht an, und das ganze Bündel fällt dahin
      [
        [
          "INSERT INTO security_event (member_id, kind, at, device) SELECT CASE WHEN",
          STILL_IN,
          "AND (? IS NULL OR EXISTS (SELECT 1 FROM auth_totp WHERE id = ?)) THEN ? END, 'factor_added', ?, ?",
        ].join(" "),
        ...still,
        app,
        app,
        member.id,
        clock.now(),
        device,
      ],
      app && ["DELETE FROM auth_totp WHERE userId = ? AND id <> ?", member.id, app],
      app && ["UPDATE auth_totp SET verified = 1 WHERE id = ?", app],
      ["UPDATE member SET reset_from = NULL WHERE id = ? AND reset_from IS NOT NULL", member.id],
      !member.full && ["DELETE FROM mail_code WHERE member_id = ?", member.id], // Der Code vom Eröffnen öffnet ab jetzt nichts mehr
      member.full && queueMail("factor_added", { member: member.id }),
    ]);
  } catch (error) {
    if (passkey) await db.run("DELETE FROM auth_passkey WHERE id = ?", passkey);
    if (error.detail !== "security_event.member_id") throw error;
    throw new ApiError((await db.value(["SELECT 1 WHERE", STILL_IN].join(" "), ...still)) ? "conflict" : "not_signed_in");
  }
  if (member.full) return reply(201, await factorsOf(member.id), { cookies });
  const { session, ownDevice } = await completeSignIn(member, { origin, device });
  return withSession(session, { ownDevice, cookies, status: 201, body: await factorsOf(member.id) });
}

export const routes = {
  listFactors: ({ member }) => factorsOf(member.id),

  async changeAccount({ body, member, connection, origin, header, later }) {
    const { password, email_code: code } = body;
    const email = body.email === undefined ? null : cleanMail(body.email);
    if ((password === undefined) === (email === null)) throw new ApiError("invalid", { field: email === null ? "password" : "email" }); // eines aufs Mal
    if (email === null) await newPassword({ password, member, origin, header });
    else if (!member.full) throw new ApiError("factor_missing");
    else if (code === undefined) await askNewMail({ email, member, connection, later });
    else await takeNewMail({ email, code, member, connection, header });
    return stateOf(member);
  },

  async startPasskey({ member, origin }) {
    const { options, cookies } = await library.startPasskeySetup(origin, member.id);
    return reply(200, options, { cookies });
  },

  async addPasskey({ body, member, origin, header }) {
    if (!looksLikePasskey(body.response)) throw new ApiError("invalid", { field: "response" });
    const name = body.name.trim() || deviceFrom(header);
    const added = await library.finishPasskeySetup(origin, header("Cookie"), body.response, { memberId: member.id, name });
    if (!added) throw new ApiError("invalid", { field: "response" });
    return factorAdded(member, { origin, header, cookies: added.cookies, passkey: added.id });
  },

  /** Gibt den Schlüssel für die App. Er gilt erst nach dem ersten richtigen Code, bis dahin bleibt eine frühere App in Kraft. */
  async startTotp({ member }) {
    const { email, password } = await loginOf(member.id);
    if (!password) throw new ApiError("invalid", { field: "password" }); // zuerst das Passwort, denn die App allein öffnet nichts
    const { stored, uri, shown } = await library.newAppSecret(email);
    await db.batch([
      ["DELETE FROM auth_totp WHERE userId = ? AND verified = 0", member.id],
      ["INSERT INTO auth_totp (id, secret, userId, createdAt) VALUES (?, ?, ?, ?)", random.id(), stored, member.id, clock.now()],
    ]);
    return { secret: shown, uri };
  },

  async addTotp({ body, member, origin, header }) {
    const app = await db.one("SELECT id, secret FROM auth_totp WHERE userId = ? AND verified = 0", member.id);
    const giveBack = await count("app_code", { code: `${member.id} ${app?.id}` });
    if (!app || !(await library.appCodeMatches(app.secret, body.code))) throw new ApiError("code_wrong", { field: "code" });
    await useAppCode(member.id, body.code);
    await giveBack();
    const before = await db.value("SELECT id FROM auth_totp WHERE userId = ? AND verified = 1", member.id);
    if (before) await rememberGone(before, "factor_removed");
    try {
      return await factorAdded(member, { origin, header, app: app.id });
    } catch (error) {
      if (before) await forgetGone(before, "factor_removed"); // die alte App gilt weiter
      throw error;
    }
  },

  /** Zehn neue Ersatzcodes. Danach gelten die alten nicht mehr, und gezeigt werden die neuen nur dieses eine Mal. */
  async renewRecoveryCodes({ member, header }) {
    const had = (await db.value("SELECT count(*) FROM recovery_code WHERE member_id = ?", member.id)) > 0;
    const { codes, made_at, steps } = await newRecoveryCodes(member.id);
    await db.batch([...steps, event(member.id, "codes_renewed", deviceFrom(header)), had && queueMail("codes_renewed", { member: member.id })]);
    return { codes, made_at };
  },

  /** Die Person hat die Codes abgelegt. Bis dahin erinnert das Konto daran, denn wer die Seite vorher verliert, hat keinen einzigen. */
  async keepRecoveryCodes({ body, member }) {
    const kept = await db.run("UPDATE recovery_code SET kept = 1 WHERE member_id = ? AND created_at = ?", member.id, body.made_at);
    if (!kept) throw new ApiError("conflict"); // Ein anderes Fenster hat inzwischen neue erstellt
    return reply(204);
  },

  /** Entfernt einen Passkey oder mit «app» das Passwort samt App. Ein Weg hinein bleibt immer übrig. Alle anderen Geräte sind danach abgemeldet. */
  async removeFactor({ path: { id }, member, header }) {
    const app = await db.value("SELECT id FROM auth_totp WHERE userId = ? AND verified = 1", member.id);
    const factor = id === "app" ? app : await db.value("SELECT id FROM auth_passkey WHERE id = ? AND userId = ?", id, member.id);
    if (!factor) throw new ApiError("not_found");
    await rememberGone(factor, "factor_removed");
    // Die Bedingung steht im selben Befehl. So bleibt auch dann einer übrig, wenn zwei Fenster gleichzeitig die letzten zwei entfernen.
    const gone = await db.run(
      id === "app"
        ? "DELETE FROM auth_totp WHERE id = ?1 AND EXISTS (SELECT 1 FROM auth_passkey WHERE userId = ?2)"
        : `DELETE FROM auth_passkey WHERE id = ?1 AND (EXISTS (SELECT 1 FROM auth_passkey WHERE userId = ?2 AND id <> ?1)
             OR EXISTS (SELECT 1 FROM auth_totp WHERE userId = ?2 AND verified = 1))`,
      factor,
      member.id,
    );
    if (!gone) {
      await forgetGone(factor, "factor_removed");
      throw new ApiError("conflict");
    }
    if (id === "app") await rememberGone(member.id, "password_gone");
    await db.batch([
      id === "app" && ["DELETE FROM auth_account WHERE userId = ?", member.id],
      endOtherSessions(member),
      event(member.id, "factor_removed", deviceFrom(header)),
      queueMail("factor_removed", { member: member.id }),
    ]);
    return factorsOf(member.id);
  },
};

async function newPassword({ password, member, origin, header }) {
  const { email } = await loginOf(member.id);
  await checkPassword(password, email);
  await library.setPassword(origin, member.id, password);
  if (!member.full) return; // Beim ersten Einrichten gibt es noch nichts zu melden
  await db.batch([
    endOtherSessions(member),
    event(member.id, "password_changed", deviceFrom(header)),
    queueMail("password_changed", { member: member.id }),
  ]);
}

// Antwortet immer gleich. Sonst fände eine angemeldete Person heraus, wer sonst noch ein Konto hat.
async function askNewMail({ email, member, connection, later }) {
  if (!library.mailWorks(email)) throw new ApiError("invalid", { field: "email" }); // Das hängt nur an der Form der Adresse und verrät niemanden
  await count("new_address", { member: member.id });
  await askForMail({ purpose: "change_email", email, connection, later }, async () => {
    const owner = await db.value("SELECT id FROM auth_user WHERE email = ?", email);
    if (owner === member.id) return null;
    if (owner) return hint(email, "account_exists");
    return {
      kind: "guest",
      send: () => sendCode({ purpose: "change_email", email, memberId: member.id }),
      renew: () => renewCodes(email, member.id),
    };
  });
}

async function takeNewMail({ email, code, member, connection, header }) {
  const before = await contactOf(member.id);
  if (before === email) return; // Sie gilt schon. Die Antwort auf den ersten Klick kam wohl nie an
  const which = { purpose: "change_email", code, field: "email_code" };
  const mailed = await checkCode({ ...which, connection, email, memberId: member.id, most: MOST_WRONG.own });
  // Zuerst die Nachricht an die alte Adresse. Geht sie nicht hinaus, ändert sich nichts, sonst merkte die echte Person eine Übernahme nie.
  if (before) await mail.send({ to: before, template: "email_changed" });
  try {
    await db.batch([
      ["UPDATE auth_user SET email = ?, updatedAt = ? WHERE id = ?", email, clock.now(), member.id],
      useCode(mailed),
      await freePlace("other", email),
      // Was noch ins alte Postfach ging, gilt nicht mehr
      ["DELETE FROM mail_code WHERE member_id = ?", member.id],
      ["DELETE FROM auth_token WHERE value = ?", member.id],
      event(member.id, "email_changed", deviceFrom(header)),
    ]);
  } catch (error) {
    throw error.kind === "unique" ? new ApiError("invalid", { field: "email" }) : error;
  }
  await rememberGone(member.id, "mail_changed"); // Mit einer alten Sicherung gälte sonst wieder die alte, vielleicht ein fremdes Postfach
}
