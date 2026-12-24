// Die Mail-Adresse zu einer Meldung bestätigen. Nur so darf die Seite etwas vorläufig verbergen, sonst genügte dafür eine erfundene Adresse.
//
// Den Code leitet der Server aus der Meldung und seinem Geheimnis ab. In der Datenbank steht er nie, und er gilt, solange die Meldung offen ist.

import { count } from "../kern/index.js";
import { askForMail } from "../konten/codes.js";
import { clock, db, keyedHash, mail, sameText } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { needsCode, ownTicket, secretOf } from "./zugang.js";

const codeOf = async ({ id, reply_email: email }) => {
  const number = BigInt(`0x${(await keyedHash("ticket mail", `${id} ${email}`)).slice(0, 15)}`) % 1_000_000n;
  return String(number).padStart(6, "0");
};

/**
 * Schickt den Code, wenn die Meldung etwas verbergen könnte und die Person Namen und Adresse nennt.
 * @returns {Promise<boolean>} ob ein Code unterwegs ist
 */
export async function askToConfirm(row, { connection, later }) {
  if (!needsCode(row)) return false;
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
