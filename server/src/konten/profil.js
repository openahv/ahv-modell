// Das eigene Profil. Name, Tätigkeit und «spricht für» schaut das Team an, bevor sie jemand liest. Bis dahin gilt das Alte. Eigene Worte, Webseite und
// Interessen erscheinen sofort, und jede Änderung daran wird ein Fall für die Nachkontrolle.

import { clock, db, hash } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { publicUrl } from "./abruf.js";
import { submitInvited } from "./belege.js";
import { NEW_NAME } from "./eroeffnen.js";
import { answerBy, objectUntil } from "./fristen.js";
import { cleanName, isName } from "./namen.js";

const CHECKED = ["display_name", "headline", "speaks_for"]; // schaut das Team an
const load = (memberId) => db.one("SELECT * FROM profile WHERE member_id = ?", memberId);
const parse = (text) => (text === null ? null : JSON.parse(text));

// Unsichtbare Zeichen und solche, die die Schreibrichtung umkehren, haben in keinem Text etwas zu suchen.
const cleanText = (text) =>
  text
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}]/gu, (sign) => (sign === "\n" ? "\n" : ""))
    .trim();
const cleanLine = (text) => cleanText(text).replace(/\s+/g, " ");
const cleanInterest = ({ group, organisation = "", role, paid = false, until = null }) => ({
  group,
  organisation: cleanLine(organisation),
  role: cleanLine(role),
  paid,
  until,
});

/** Form Profile. */
async function view(row) {
  const pending = parse(row.pending);
  return {
    handle: row.handle,
    display_name: row.display_name,
    headline: row.headline,
    speaks_for: row.speaks_for,
    pending: pending && { ...pending, since: row.pending_since, answer_by: await answerBy("profile", row.pending_since) },
    answer: parse(row.answer),
    about: row.about,
    website: row.website,
    interests: parse(row.interests),
    visible: row.visible === 1,
    hidden: row.hidden_at && {
      preliminary: row.hidden_by === "system",
      rule: row.hidden_by === "system" ? null : row.hidden_rule,
      reason: row.hidden_reason,
      can_object_until: objectUntil(row.hidden_by, row.hidden_at),
    },
    revision: row.revision,
  };
}

/** Was von den drei Angaben sofort gilt und was auf das Team wartet. */
function sort(row, wanted) {
  const before = parse(row.pending) ?? {};
  const now = {};
  const waiting = {};
  for (const field of CHECKED) {
    const value = wanted[field] ?? before[field] ?? row[field];
    if (value === row[field]) continue;
    // Weniger zu behaupten geht immer sofort. Vor der ersten Bestätigung liest niemand das Profil. «Spricht für» bestätigt immer die Organisation.
    if (value === "" || (row.handle === null && field !== "speaks_for")) now[field] = value;
    else waiting[field] = value;
  }
  return { now, waiting: Object.keys(waiting).length ? waiting : null };
}

/**
 * Kurzer Prüfwert von allem, was das Team an einer Person ansieht. Ändert sich etwas davon, ist er ein anderer.
 * @param {string} memberId @param {object} [profile] die Zeile aus der Datenbank, wenn sie schon gelesen ist
 */
export async function stampOf(memberId, profile) {
  const { display_name, headline, speaks_for, pending, about, website, interests } = profile ?? (await load(memberId)) ?? {};
  const proofs = await db.all("SELECT id, submitted_at, findings FROM verification WHERE member_id = ? AND status = 'pending' ORDER BY id", memberId);
  return (await hash(JSON.stringify([display_name, headline, speaks_for, pending, about, website, interests, proofs]))).slice(0, 24);
}

export const routes = {
  getProfile: async ({ member }) => view(await load(member.id)),

  async saveProfile({ body, member }) {
    const row = await load(member.id);
    const name = cleanName(body.display_name);
    if (!isName(name) || name.length < 2 || name.length > 80) throw new ApiError("invalid", { field: "display_name" });
    const website = body.website ? publicUrl(body.website) : null;
    if (body.website && (!website || website.href.length > 300)) throw new ApiError("invalid", { field: "website" });
    const interests = body.interests?.map(cleanInterest);
    if (interests?.some((entry) => !entry.role)) throw new ApiError("invalid", { field: "interests" });

    const line = (text) => (text === undefined ? undefined : cleanLine(text));
    const { now, waiting } = sort(row, { display_name: name, headline: line(body.headline), speaks_for: line(body.speaks_for) });
    const words = {
      about: body.about === undefined ? row.about : cleanText(body.about),
      website: body.website === undefined ? row.website : (website?.href ?? null),
      interests: body.interests === undefined ? row.interests : interests ? JSON.stringify(interests) : null,
    };
    const newWords = Object.entries(words).some(([field, value]) => value !== row[field]);
    const time = clock.now();
    const pending = waiting && JSON.stringify(waiting);
    const changed = pending !== row.pending || Object.keys(now).length > 0;
    if (body.revision !== row.revision) {
      // Steht alles schon so da, kam nur die Antwort auf den ersten Klick nicht an. Sonst war ein anderes Fenster schneller
      const isVisible = row.visible === 1;
      if (changed || newWords || (body.visible ?? isVisible) !== isVisible) throw new ApiError("conflict");
      return view(row);
    }
    try {
      // Nach Ablauf der Bestätigung lehnt die Datenbank neue Worte ab. Alles andere geht weiterhin.
      const [{ changed: saved }] = await db.batch([
        [
          `UPDATE profile SET display_name = ?, headline = ?, speaks_for = ?, speaks_for_confirmed_at = CASE WHEN ? = '' THEN NULL ELSE speaks_for_confirmed_at END,
                  pending = ?, pending_since = ?, answer = ?, about = ?, website = ?, interests = ?, interests_updated_at = ?, text_changed_at = ?,
                  visible = ?, revision = revision + 1, updated_at = ? WHERE member_id = ? AND revision = ?`,
          now.display_name ?? row.display_name,
          now.headline ?? row.headline,
          now.speaks_for ?? row.speaks_for,
          now.speaks_for ?? row.speaks_for,
          pending,
          pending === null ? null : pending === row.pending ? row.pending_since : time,
          changed ? null : row.answer,
          words.about,
          words.website,
          words.interests,
          words.interests === row.interests ? row.interests_updated_at : time,
          newWords && row.handle !== null ? time : row.text_changed_at, // Vor der ersten Bestätigung schaut das Team ohnehin alles an
          body.visible ?? row.visible,
          time,
          member.id,
          row.revision,
        ],
        name !== NEW_NAME && submitInvited(member.id),
      ]);
      if (!saved) throw new ApiError("conflict"); // Ein zweites Fenster war schneller
    } catch (error) {
      throw error.kind === "rule" ? new ApiError("not_verified") : error;
    }
    return view(await load(member.id));
  },
};
