// Anmelden: mit Passkey in einem Schritt, sonst mit Mail und Passwort und danach mit dem Code aus der App.
//
// Ein Passkey wird nie gesperrt, denn erraten lässt er sich nicht. Beim Passwort ist nach zwanzig falschen Versuchen Schluss. Die echte Person kommt
// trotzdem hinein, mit einem Code aus der Mail. Wer Gerät und App verloren hat, braucht den Code aus der Mail und einen Ersatzcode zusammen.

import { count } from "../kern/index.js";
import { rememberGone } from "../kern/loeschliste.js";
import { freshUntil } from "../kern/rechte.js";
import { noCookie } from "../kern/sitzung.js";
import { clock, db, mail, queueMail } from "../plattform/index.js";
import { reply } from "../rahmen/antwort.js";
import { ApiError } from "../rahmen/fehler.js";
import * as library from "./bibliothek.js";
import { askForMail, checkCode, checkRecoveryCode, cleanMail, freePlace, hint, MOST_WRONG, renewCodes, sendCode, useCode } from "./codes.js";
import { event } from "./ereignisse.js";
import { checkPassword } from "./regeln.js";
import { deviceFrom, looksLikePasskey, stateOf, withSession } from "./stand.js";

const endSession = (id) => id && ["DELETE FROM auth_session WHERE id = ?", id];
const memberByMail = (email) =>
  db.one(
    `SELECT m.id, m.status, m.reset_from,
            EXISTS (SELECT 1 FROM auth_account a WHERE a.userId = m.id) AS password,
            EXISTS (SELECT 1 FROM auth_totp t WHERE t.userId = m.id AND t.verified = 1) AS app
     FROM member m JOIN auth_user u ON u.id = m.id WHERE u.email = ?`,
    email,
  );

// Ein falsches Passwort steht in den Ereignissen der Person, höchstens einmal in der Stunde. Sonst füllte jemand anderes ihre Liste.
const noteFailure = async (email, device) => {
  const person = await memberByMail(email);
  if (!person) return;
  await db.run(
    `INSERT INTO security_event (member_id, kind, at, device) SELECT ?1, 'sign_in_failed', ?2, ?3
     WHERE NOT EXISTS (SELECT 1 FROM security_event WHERE member_id = ?1 AND kind = 'sign_in_failed' AND at > ?4)`,
    person.id,
    clock.now(),
    device,
    clock.plus({ hours: -1 }),
  );
};

/**
 * Prüft den Code aus der App. Jeder gilt einmal, und nur falsche zählen.
 * Wer das Passwort einer anderen Person kennt, könnte hier ihre Versuche verbrauchen. Mit einem neuen Passwort beginnt die Zählung darum von vorn.
 */
export async function checkAppCode(memberId, code) {
  const app = await db.one(
    "SELECT t.secret, a.updatedAt AS since FROM auth_totp t LEFT JOIN auth_account a ON a.userId = t.userId WHERE t.userId = ? AND t.verified = 1",
    memberId,
  );
  const giveBack = await count("app_code", { code: `${memberId} ${app?.since}` });
  if (!app || !(await library.appCodeMatches(app.secret, code))) throw new ApiError("code_wrong", { field: "code" });
  await useAppCode(memberId, code);
  await giveBack();
}

/** Merkt sich einen richtigen Code. Beim zweiten Mal gilt er als falsch. */
export const useAppCode = (memberId, code) =>
  count("once", { code: `${memberId} ${code}` }).catch((error) => {
    throw error.code === "too_many" ? new ApiError("code_wrong", { field: "code" }) : error;
  });

/** Der zweite Schritt ist getan: Aus der Vorstufe wird eine ganze Sitzung mit neuem Token. */
export async function completeSignIn(person, { origin, device }) {
  const ownDevice = (await db.value("SELECT ownDevice FROM auth_session WHERE id = ?", person.session)) === 1;
  const session = await library.openSession(origin, person.id, { factor: true, device, ownDevice });
  await db.batch([endSession(person.session), event(person.id, "sign_in", device)]);
  return { session, ownDevice };
}

export const routes = {
  getSession: ({ member, firstStep }) => stateOf(member ?? firstStep),

  async signIn({ body, member, firstStep, connection, origin, header, later }) {
    const email = cleanMail(body.email);
    const device = deviceFrom(header);
    // Mit dem Code aus der Mail zählen nur seine eigenen fünf Versuche in zehn Minuten, alle Anschlüsse zusammen. So hält niemand die echte Person mit
    // falschen Passwörtern draussen, und wer nur das Postfach liest, kann trotzdem nicht durchprobieren.
    const opened = body.mail_code
      ? await checkCode({ purpose: "unlock", code: body.mail_code, connection, email, most: MOST_WRONG.helps, field: "mail_code" })
      : null;
    const giveBack = await (opened ? count("code", { code: `password ${opened.id}` }) : count("sign_in", { address: email, connection }));
    const session = await library.passwordSignIn(origin, { email, password: body.password, device, ownDevice: body.own_device });
    if (!session) {
      later(noteFailure(email, device));
      throw new ApiError("sign_in_failed");
    }
    await giveBack();
    await db.batch([opened && useCode(opened), opened && (await freePlace("code", email)), endSession((member ?? firstStep)?.session)]);
    return withSession(session, { ownDevice: body.own_device });
  },

  async confirmSecondFactor({ body, member, origin, header }) {
    if (member.full) throw new ApiError("invalid", { field: "code" }); // Hier fehlt kein zweiter Schritt
    await checkAppCode(member.id, body.code);
    const { session, ownDevice } = await completeSignIn(member, { origin, device: deviceFrom(header) });
    return withSession(session, { ownDevice });
  },

  async startPasskeySignIn({ origin }) {
    const { options, cookies } = await library.startPasskeySignIn(origin);
    return reply(200, options, { cookies });
  },

  async passkeySignIn({ body, member, firstStep, origin, header }) {
    if (!looksLikePasskey(body.response)) throw new ApiError("invalid", { field: "response" });
    const [device, ownDevice] = [deviceFrom(header), body.own_device];
    const session = await library.finishPasskeySignIn(origin, header("Cookie"), body.response, { device, ownDevice });
    if (!session) throw new ApiError("sign_in_failed");
    await db.batch([endSession((member ?? firstStep)?.session), event(session.member, "sign_in", device)]);
    return withSession(session, { ownDevice, cookies: session.cookies });
  },

  /** Vor heiklen Schritten nochmals zeigen, dass man es ist. Die Sitzung bleibt dieselbe. */
  async refreshFactor({ body, member, origin, header }) {
    let cookies = [];
    if (body.code) await checkAppCode(member.id, body.code);
    else if (looksLikePasskey(body.response)) {
      const shown = await library.finishPasskeySignIn(origin, header("Cookie"), body.response, { device: "", ownDevice: false });
      if (shown) await db.batch([endSession(shown.id)]); // Die Bibliothek hat dafür eine eigene Sitzung angelegt, die braucht es nicht
      if (shown?.member !== member.id) throw new ApiError("sign_in_failed");
      cookies = shown.cookies;
    } else throw new ApiError("invalid", { field: "code" });
    const now = clock.now();
    await db.run("UPDATE auth_session SET factorAt = ?, updatedAt = ? WHERE id = ?", now, now, member.session);
    return reply(200, { fresh_until: freshUntil(now) }, { cookies });
  },

  async signOut({ query, member }) {
    if (query.everywhere === 1) await db.batch([["DELETE FROM auth_session WHERE userId = ?", member.id], event(member.id, "sessions_ended")]);
    else await db.batch([endSession(member.session)]);
    return reply(204, null, { cookies: [noCookie()] });
  },

  /** Ein Code nach zu vielen Versuchen oder nach einem verlorenen Gerät. Antwortet immer gleich. */
  async requestMailCode({ body: { email: given, purpose }, connection, later }) {
    const email = cleanMail(given);
    await askForMail({ purpose, email, connection, later }, async () => {
      const person = await memberByMail(email);
      if (!person) return null;
      // Ohne Passwort gibt es nichts zu entsperren, und während der Wartefrist nach dem Zurücksetzen hilft kein Code. Beides steht in der Mail.
      if (purpose === "unlock" && !person.password) return hint(email, "no_password");
      if (person.reset_from > clock.now()) return hint(email, "factors_reset", { from: person.reset_from });
      return { kind: "code", send: () => sendCode({ purpose, email, memberId: person.id }), renew: () => renewCodes(email, person.id) };
    });
    return reply(202);
  },

  /**
   * Gerät verloren: der Code aus der Mail und ein Ersatzcode zusammen. Danach ist jeder alte Zugang weg, auch das Passwort, und die Person richtet
   * sofort einen neuen ein. Bliebe das Passwort, genügte es allein, um einen neuen Faktor einzurichten.
   *
   * Ohne Ersatzcode geht es nur in zwei Fällen: Das Konto hatte nie einen Faktor (Einrichten abgebrochen), oder das Team hat die Person neu erkannt
   * und die Wartefrist ist um.
   */
  async recoverAccount({ body, member, firstStep, connection, origin, header }) {
    const email = cleanMail(body.email);
    const person = await db.one(
      `SELECT m.id, m.status, m.reset_from, EXISTS (SELECT 1 FROM recovery_code r WHERE r.member_id = m.id) AS codes,
              EXISTS (SELECT 1 FROM auth_passkey p WHERE p.userId = m.id) OR EXISTS (SELECT 1 FROM auth_totp t WHERE t.userId = m.id AND t.verified = 1) AS factor
       FROM member m JOIN auth_user u ON u.id = m.id WHERE u.email = ?`,
      email,
    );
    const unprotected = person !== null && !person.factor && (person.reset_from !== null || !person.codes);
    const most = unprotected ? MOST_WRONG.opens : MOST_WRONG.helps;
    const code = { purpose: "recovery", code: body.mail_code, field: "mail_code" };
    const mailed = await checkCode({ ...code, connection, email, memberId: person?.id ?? "", most });
    if (person.reset_from > clock.now()) throw new ApiError("too_many", { field: "email", retryAfter: clock.secondsUntil(person.reset_from) });
    const number = unprotected ? null : await checkRecoveryCode(person.id, body.recovery_code);
    if (!unprotected && number === null) throw new ApiError("code_wrong", { field: "recovery_code" });
    if (person.status === "blocked") throw new ApiError("blocked"); // Ein gesperrtes Konto kann keinen neuen Zugang einrichten und verlöre so den letzten
    const device = deviceFrom(header);
    for (const [subject, what] of [
      [person.id, "factor_removed"],
      [person.id, "password_gone"],
      ...(number === null ? [] : [[`${person.id}#${number}`, "codes_gone"]]),
    ])
      await rememberGone(subject, what);
    await db.batch([
      useCode(mailed),
      await freePlace("code", email),
      number !== null && ["UPDATE recovery_code SET used_at = ? WHERE member_id = ? AND number = ?", clock.now(), person.id, number],
      ...removeAccess(person.id),
      endSession((member ?? firstStep)?.session),
      number !== null && event(person.id, "recovery_used", device),
      number !== null && queueMail("recovery_used", { member: person.id }),
    ]);
    return withSession(await library.openSession(origin, person.id, { factor: false, device, ownDevice: false }), { ownDevice: false });
  },

  /** Der Link hilft nur, wenn es ein Passwort und eine App gibt. Ein Konto mit Passkey bekommt einen Hinweis statt eines Links. */
  async forgotPassword({ body, connection, origin, later }) {
    const email = cleanMail(body.email);
    await askForMail({ purpose: "password", email, connection, later }, async () => {
      const person = await memberByMail(email);
      if (!person) return null;
      if (!person.password || !person.app) return hint(email, "no_password");
      return {
        kind: "link",
        async send() {
          const token = await library.newResetToken(origin, person.id);
          await mail.send({ to: email, template: "password_reset", data: { token, minutes: library.RESET_MINUTES } });
        },
        renew: () => library.renewResets(person.id),
      };
    });
    return reply(202);
  },

  async resetPassword({ body, origin, header }) {
    const memberId = await library.readResetToken(origin, body.token);
    // Der Link ersetzt ein Passwort, er schafft keines. Gibt es Passwort und App nicht mehr, ist er wertlos
    const email =
      memberId &&
      (await db.value(
        `SELECT email FROM auth_user u WHERE id = ? AND EXISTS (SELECT 1 FROM auth_account a WHERE a.userId = u.id)
           AND EXISTS (SELECT 1 FROM auth_totp t WHERE t.userId = u.id AND t.verified = 1)`,
        memberId,
      ));
    if (!email) throw new ApiError("gone");
    await checkPassword(body.password, email); // vor dem Einlösen, damit der Link nach einem zu einfachen Passwort noch gilt
    const giveBack = await count("new_password", { member: memberId });
    if (!(await library.resetWithToken(origin, memberId, body.token, body.password))) {
      await giveBack();
      throw new ApiError("gone");
    }
    await db.batch([
      await freePlace("link", email),
      event(memberId, "password_changed", deviceFrom(header)),
      queueMail("password_changed", { member: memberId }),
    ]);
  },
};

/** Nimmt einem Konto jeden Zugang ausser den Ersatzcodes, auch Links zum Zurücksetzen, die noch unterwegs sind. */
export const removeAccess = (memberId) => [
  ["DELETE FROM auth_token WHERE value = ?", memberId],
  ["DELETE FROM auth_passkey WHERE userId = ?", memberId],
  ["DELETE FROM auth_totp WHERE userId = ?", memberId],
  ["DELETE FROM auth_account WHERE userId = ?", memberId],
  ["DELETE FROM auth_session WHERE userId = ?", memberId],
];
