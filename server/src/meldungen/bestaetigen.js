// Die Mail-Adresse zu einer Meldung bestätigen. Nur so darf die Seite etwas vorläufig verbergen, sonst genügte dafür eine erfundene Adresse.
//
// Den Code leitet der Server aus der Meldung und seinem Geheimnis ab. In der Datenbank steht er nie, und er gilt, solange die Meldung offen ist.

import { ABOUT_CONTENT, URGENT } from "../../../web/static/js/plattform/hilfe/arten.js";
import { count } from "../kern/index.js";
import { askForMail } from "../konten/codes.js";
import { clock, db, keyedHash, mail, sameText } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { ownTicket, secretOf } from "./zugang.js";

/** Drohung, private Angaben, falsche Identität: Dauert der Entscheid länger als 24 Stunden, verbirgt die Seite vorläufig (vorsorge.js). */
export const MAY_PAUSE = new Set([...URGENT].filter((kind) => ABOUT_CONTENT.has(kind)));

const codeOf = async ({ id, reply_email: email }) => {
  const number = BigInt(`0x${(await keyedHash("ticket mail", `${id} ${email}`)).slice(0, 15)}`) % 1_000_000n;
  return String(number).padStart(6, "0");
};

/**
 * Schickt den Code, wenn die Meldung etwas verbergen könnte und die Person Namen und Adresse nennt. Wer angemeldet meldet, braucht keinen, die Adresse des
 * Kontos ist schon bestätigt.
 * @returns {Promise<boolean>} ob ein Code unterwegs ist
 */
export async function askToConfirm(row, { connection, later }) {
  if (!MAY_PAUSE.has(row.kind) || row.member_id !== null || !row.reply_email || !row.reporter_name || row.email_confirmed_at) return false;
  try {
    await askForMail({ purpose: "ticket", email: row.reply_email, connection, later }, async () => ({
      kind: "other",
      send: async () =>
        mail.send({
          to: row.reply_email,
          template: "ticket_code",
          data: { code: row.code, secret: await secretOf(row.id), digits: await codeOf(row) },
        }),
    }));
    return true;
  } catch (error) {
    if (error.code !== "too_many") throw error; // Die Meldung ist trotzdem angekommen
    return false;
  }
}

export async function confirmTicketEmail({ path, body, member }) {
  const row = await ownTicket(path.code, { secret: body.secret, member });
  await count("code", { code: `ticket ${row.id}` }); // für alle Anschlüsse zusammen, sonst liesse er sich durchprobieren
  if (!row.reply_email || !sameText(body.code, await codeOf(row))) throw new ApiError("code_wrong", { field: "code" });
  await db.run(
    "UPDATE ticket SET email_confirmed_at = coalesce(email_confirmed_at, ?) WHERE id = ? AND reply_email = ?",
    clock.now(),
    row.id,
    row.reply_email,
  );
}
