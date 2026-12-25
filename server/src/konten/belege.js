// Belege, dass eine Person es wirklich ist, ohne Ausweis: ein Code an die Mail-Adresse der Organisation, ein Link zurück auf einer Seite, die nur sie
// ändern kann, oder ein kurzes Gespräch. Die Seite prüft, was sich prüfen lässt. Bestätigen tut immer ein Mensch (entscheide.js).
//
// Stark ist ein Beleg, wenn eine Organisation dahintersteht, schwach, wenn ihn jede und jeder selbst herstellen kann. Es braucht einen starken oder zwei
// schwache. Was höchstens möglich ist, steht hier. Wie stark er im Einzelfall ist, sagt das Team.

import { count } from "../kern/index.js";
import { clock, db, keyedHash, mail, random, sameText } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";
import { pageOf, publicUrl } from "./abruf.js";
import { mailWorks } from "./bibliothek.js";
import { allowMail, CODE_MINUTES, cleanMail, freePlace, KEEP_CODES } from "./codes.js";
import { isPrivateMail, rootOf } from "./domains.js";
import { answerBy, objectUntil } from "./fristen.js";
import { pageUrl } from "./mails.js";
import { coreOf, wordsOf } from "./namen.js";
import { NEW_NAME } from "./eroeffnen.js";

const ALWAYS_WEAK = new Set(["own_site", "other"]);

/**
 * Kann dieser Beleg allein genügen? Eine selbst gemachte Webseite nie, denn eine unter fremdem Namen entsteht in zehn Minuten. Ein Eintrag bei ORCID nur,
 * wenn eine Organisation die Anstellung eingetragen hat.
 */
export function canBeStrong({ method, place, findings }) {
  if (method !== "back_link") return true;
  return place === "orcid" ? Boolean(JSON.parse(findings).employer) : !ALWAYS_WEAK.has(place);
}

/** Zwei schwache Belege zählen nur, wenn sie aus verschiedenen Quellen stammen. */
export const sourceOf = ({ method, proof_domain }) => (method === "call" ? "call" : rootOf(proof_domain));

const linkFor = (code) => pageUrl(`/person/${code}`);

function nextStep(row, code) {
  if (row.status !== "pending") return null;
  if (row.submitted_at !== null) return { do: row.method === "call" ? "wait_for_call" : "wait_for_team", text: "" };
  if (row.method === "back_link") return { do: "set_link", text: linkFor(code) };
  return { do: row.code_hash === null ? "enter_name" : "enter_code", text: "" };
}

// Hat der Server den Link selbst gefunden? Sonst schaut ein Mensch, und die Person weiss, warum. Null, solange es nichts zu sagen gibt.
const linkFound = ({ method, status, submitted_at, findings }) =>
  method === "back_link" && status === "pending" && submitted_at !== null ? JSON.parse(findings).state === "read" : null;

// Ein Einspruch geht nur gegen das letzte Nein, und nur solange die Person nicht bestätigt ist. Ist das Profil verborgen, gilt er dem. Dieselbe Regel steht in
// meldungen/einspruch.js.
async function decisionToObject(memberId, rows) {
  if (rows.some(({ status }) => status === "confirmed")) return null;
  if ((await db.value("SELECT hidden_at FROM profile WHERE member_id = ?", memberId)) !== null) return null;
  const refused = rows.filter(({ status }) => status === "rejected" || status === "revoked");
  return refused.toSorted((a, b) => b.decided_at.localeCompare(a.decided_at))[0] ?? null;
}

const view = (row, code, last = null) => ({
  id: row.id,
  method: row.method,
  place: row.place,
  strength: row.strength,
  status: row.status,
  address: row.status === "pending" ? (row.pending_email ?? row.proof_url) : null,
  link_found: linkFound(row),
  public_label: row.public_label,
  next: nextStep(row, code),
  expires_at: row.expires_at,
  reason: row.reason,
  can_object_until: row === last ? objectUntil(row.decided_by, row.decided_at) : null,
});

const profileOf = (memberId) =>
  db.one("SELECT p.display_name AS name, p.link_code, u.email FROM profile p JOIN auth_user u ON u.id = p.member_id WHERE p.member_id = ?", memberId);

// Sechs Zeichen für den Link zurück. Er bleibt derselbe, damit niemand seine Webseite zweimal ändern muss.
async function linkCode(memberId) {
  for (let i = 0; i < 5; i += 1) {
    try {
      await db.run("UPDATE profile SET link_code = ? WHERE member_id = ? AND link_code IS NULL", random.code(), memberId);
      return await db.value("SELECT link_code FROM profile WHERE member_id = ?", memberId);
    } catch (error) {
      if (error.kind !== "unique") throw error; // Diese sechs Zeichen gibt es schon
    }
  }
  throw new ApiError("unavailable", { retryAfter: 30 });
}

// ---- Beginnen -------------------------------------------------------------------------------------------------------------------------------

const wrongAddress = () => new ApiError("invalid", { field: "address" });
const codeHash = (memberId, email, code) => keyedHash("org_mail", `${memberId} ${email} ${code}`);

const START = {
  async org_email({ address, account, memberId, connection, later }) {
    const email = cleanMail(address ?? "");
    const domain = email.split("@")[1] ?? "";
    if (!mailWorks(email) || isPrivateMail(domain)) throw wrongAddress();
    const row = { strength: "strong", proof_domain: domain, pending_email: email };
    if (email === cleanMail(account)) return { ...row, submitted_at: clock.now() }; // Den Code von dieser Adresse hat die Person beim Eröffnen gezeigt
    const code = random.digits(6);
    const last = await db.value(
      "SELECT code_hash FROM verification WHERE member_id = ? AND method = 'org_email' AND pending_email = ? AND submitted_at IS NULL AND requested_at > ?",
      memberId,
      email,
      clock.plus(KEEP_CODES),
    );
    const data = { code, purpose: "organisation", minutes: CODE_MINUTES };
    return {
      ...row,
      code_hash: await codeHash(memberId, email, code),
      code_expires_at: clock.plus({ minutes: CODE_MINUTES }),
      allow: () => allowMail({ purpose: "organisation", email, connection, later }),
      choose: (id) => async () => ({
        kind: (await db.value("SELECT id FROM auth_user WHERE email = ?", email)) === null ? "guest" : "other",
        send: () => mail.send({ to: email, template: "code", data }),
        renew: async () => last && db.run("UPDATE verification SET code_hash = ? WHERE id = ?", last, id),
      }),
    };
  },

  async back_link({ address, place }) {
    const url = publicUrl(address ?? "");
    if (!url) throw wrongAddress();
    const at = (domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`);
    const real = at("linkedin.com") ? "linkedin" : at("orcid.org") ? "orcid" : null;
    if (!place) throw new ApiError("invalid", { field: "place" });
    if ((real ?? place) !== place || (real === null && ["linkedin", "orcid"].includes(place))) throw wrongAddress(); // Ort und Adresse passen nicht zusammen
    if (real === "linkedin" && !/^\/in\/[^/]+\/?$/.test(url.pathname)) throw wrongAddress();
    if (real === "orcid" && !/^\/\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(url.pathname)) throw wrongAddress();
    return { strength: place === "org_page" ? "strong" : "weak", place, proof_domain: url.hostname, proof_url: url.href, link: true };
  },

  call: async () => ({ strength: "strong", submitted_at: clock.now() }),
};

// ---- Prüfen ---------------------------------------------------------------------------------------------------------------------------------

const ENTITIES = {
  "&amp;": "&",
  "&#38;": "&",
  "&#x2F;": "/",
  "&#47;": "/",
  "&nbsp;": " ",
  "&auml;": "ä",
  "&ouml;": "ö",
  "&uuml;": "ü",
  "&eacute;": "é",
  "&egrave;": "è",
};
const readable = (html) =>
  html.replace(/&(?:amp|nbsp|#38|#47|#x2F|[aou]uml|e(?:acute|grave));/gi, (sign) => ENTITIES[sign] ?? ENTITIES[sign.toLowerCase()] ?? sign);

/** Steht unser Link auf der Seite? Ein Name davor wie «nicht-openahv.ch» zählt nicht, eine längere Kennung auch nicht. */
export function hasLink(text, code) {
  const host = new URL(pageUrl("/")).host.replace(/[.]/g, "\\.");
  return new RegExp(`(?<![\\w.-])(?:www\\.)?${host}/person/${code}(?![\\w-])`, "i").test(readable(text));
}

// Der sichtbare Text einer Seite. Von Hand und nicht mit einem Muster, denn eine böswillige Seite aus lauter «<» hielte ein Muster minutenlang auf.
function visibleText(html) {
  const lower = html.toLowerCase();
  const parts = [];
  for (let at = 0; at < html.length; ) {
    const open = html.indexOf("<", at);
    parts.push(html.slice(at, open < 0 ? undefined : open));
    if (open < 0) break;
    const [, hidden] = /^<(script|style)\b/i.exec(html.slice(open, open + 8)) ?? [];
    const end = hidden ? lower.indexOf(`</${hidden.toLowerCase()}`, open) : open;
    const close = end < 0 ? -1 : html.indexOf(">", end);
    if (close < 0) break;
    at = close + 1;
  }
  return parts.join(" ");
}

/** Kommt jedes Wort des Namens auf der Seite vor? */
export function hasName(html, name) {
  const words = new Set(wordsOf(readable(visibleText(html))));
  return wordsOf(name).every((word) => words.has(word));
}

// ORCID gibt öffentliche Angaben als Daten heraus. Steht eine Anstellung da, die nicht die Person, sondern ihre Hochschule eingetragen hat, ist der Beleg stark.
async function lookInOrcid(row, code, name) {
  const id = new URL(row.proof_url).pathname.slice(1);
  const page = await pageOf(`https://pub.orcid.org/v3.0/${id}/record`, { accept: "application/json" });
  if (page.state !== "read") return page;
  let record;
  try {
    record = JSON.parse(page.text);
  } catch {
    return { state: "closed" };
  }
  const urls = record.person?.["researcher-urls"]?.["researcher-url"] ?? [];
  const { "given-names": given, "family-name": family, "credit-name": credit } = record.person?.name ?? {};
  const jobs = (record["activities-summary"]?.employments?.["affiliation-group"] ?? [])
    .flatMap((group) => group.summaries ?? [])
    .map((entry) => entry["employment-summary"] ?? {})
    .filter((job) => job.source?.["source-client-id"] && !job["end-date"]);
  return {
    state: "read",
    link: urls.some((entry) => hasLink(String(entry.url?.value ?? ""), code)),
    name: [`${given?.value ?? ""} ${family?.value ?? ""}`, credit?.value ?? ""].some((shown) => coreOf(shown) === coreOf(name)),
    employer: String(jobs[0]?.organization?.name ?? "").slice(0, 120),
  };
}

async function look(row, code, name) {
  if (row.place === "linkedin") return { state: "closed" }; // LinkedIn verbietet automatisches Lesen, dort schaut ein Mensch
  if (row.place === "orcid") return lookInOrcid(row, code, name);
  const page = await pageOf(row.proof_url);
  return page.state === "read" ? { state: "read", link: hasLink(page.text, code), name: hasName(page.text, name), host: page.host } : page;
}

const CHECK = {
  async org_email(row, { code }) {
    if (!row.code_hash || !code) throw new ApiError("invalid", { field: "code" });
    // Zuerst zählen, dann vergleichen. Sonst kämen hundert Versuche in derselben Sekunde alle durch
    const left = await db.run("UPDATE verification SET code_attempts = code_attempts + 1 WHERE id = ? AND code_attempts < 5", row.id);
    if (!left) throw new ApiError("code_expired", { field: "code" });
    if (!sameText(await codeHash(row.member_id, row.pending_email, code), row.code_hash)) throw new ApiError("code_wrong", { field: "code" });
    if (row.code_expires_at <= clock.now()) throw new ApiError("code_expired", { field: "code" });
    return {};
  },
  /** Findet sich der Link nicht, bleibt der Beleg bei der Person. Dürfen wir die Seite nicht lesen, schaut ein Mensch nach. */
  async back_link(row, { linkCode: code, name }) {
    const found = await look(row, code, name);
    if (found.state === "missing" || (found.state === "read" && !found.link)) return null;
    return found;
  },
  call: async () => {
    throw new ApiError("invalid", { field: "id" });
  },
};

export const routes = {
  async listVerifications({ member }) {
    const rows = await db.all("SELECT * FROM verification WHERE member_id = ? ORDER BY requested_at DESC, id LIMIT 50", member.id);
    const { link_code } = await profileOf(member.id);
    const waiting = rows.filter((row) => row.status === "pending" && row.submitted_at !== null).map((row) => row.submitted_at);
    const last = await decisionToObject(member.id, rows);
    return {
      items: rows.map((row) => view(row, link_code, last)),
      methods: Object.keys(START),
      answer_by: waiting.length ? await answerBy("verification", waiting.sort()[0]) : null,
    };
  },

  async startVerification({ body, member, connection, later }) {
    const { name, email } = await profileOf(member.id);
    if (name === NEW_NAME) throw new ApiError("invalid", { field: "display_name" }); // Zuerst der Name, denn um ihn geht es
    const { link, allow, choose, ...begun } = await START[body.method]({ ...body, account: email, memberId: member.id, connection, later });
    const id = random.id();
    const row = {
      place: null,
      submitted_at: null,
      proof_domain: null,
      proof_url: null,
      pending_email: null,
      code_hash: null,
      code_expires_at: null,
      ...begun,
    };
    await count("verify", { member: member.id });
    const shown = link ? await linkCode(member.id) : null;
    const send = await allow?.(); // Geht heute keine Mail mehr hinaus, bleibt nichts zurück
    await db.batch([
      // Wer denselben Weg nochmals beginnt, ersetzt den angefangenen
      ["DELETE FROM verification WHERE member_id = ? AND status = 'pending' AND method = ? AND place IS ?", member.id, body.method, row.place],
      [
        `INSERT INTO verification (id, member_id, method, place, strength, pending_email, code_hash, code_expires_at, proof_domain, proof_url, requested_at, submitted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        member.id,
        body.method,
        row.place,
        row.strength,
        row.pending_email,
        row.code_hash,
        row.code_expires_at,
        row.proof_domain,
        row.proof_url,
        clock.now(),
        row.submitted_at,
      ],
    ]);
    send?.(choose(id));
    return view(await db.one("SELECT * FROM verification WHERE id = ?", id), shown);
  },

  async completeVerification({ path: { id }, body, member, connection }) {
    const row = await db.one("SELECT * FROM verification WHERE id = ? AND member_id = ? AND status = 'pending'", id, member.id);
    if (!row) throw new ApiError("not_found");
    const { name, link_code } = await profileOf(member.id);
    if (row.submitted_at !== null) return view(row, link_code); // schon vorgelegt, zum Beispiel nach einem Doppelklick
    await count("code", { code: `beleg ${id} ${connection}` });
    const findings = await CHECK[row.method](row, { code: body.code, linkCode: link_code, name });
    if (findings)
      await db.batch([
        [
          "UPDATE verification SET submitted_at = ?, findings = ?, strength = ?, code_hash = NULL, code_expires_at = NULL WHERE id = ? AND status = 'pending'",
          clock.now(),
          JSON.stringify(findings),
          findings.employer ? "strong" : row.strength,
          id,
        ],
        row.code_hash && (await freePlace("other", row.pending_email)),
      ]);
    return view(await db.one("SELECT * FROM verification WHERE id = ?", id), link_code);
  },
};

/** Der Beleg aus einer Einladung: Die Adresse hat das Team selbst auf der Webseite der Organisation gefunden. Es fehlt nur noch der Name. */
export const proofFromInvitation = ({ memberId, domain }) => [
  "INSERT INTO verification (id, member_id, method, strength, proof_domain, requested_at, findings) VALUES (?, ?, 'org_email', 'strong', ?, ?, '{\"invited\":true}')",
  random.id(),
  memberId,
  domain,
  clock.now(),
];

/** Sobald der Name steht, liegt der Beleg aus einer Einladung beim Team. */
export const submitInvited = (memberId) => [
  "UPDATE verification SET submitted_at = ? WHERE member_id = ? AND status = 'pending' AND submitted_at IS NULL AND method = 'org_email' AND code_hash IS NULL",
  clock.now(),
  memberId,
];
