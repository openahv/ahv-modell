// Baustein «verwaltung»: der Eingang des Teams, Personen, Schalter, Einstellungen, Stand und Protokoll. Er gehört 134. Was ein Baustein abgeben kann,
// steht in ../rahmen/bausteine.js.
//
// Hier steht nur, was für alle Fälle gleich ist. Was ein Fall enthält und was ein Entscheid bewirkt, weiss der Baustein, dem er gehört: Personen in
// konten/, Fassungen in oeffentlich/, Meldungen in meldungen/.

import { RULES } from "../../../web/static/js/plattform/verwaltung/regeln.js";
import { decidePerson, findPeople } from "../konten/personen.js";
import { decideTicket, isForOthers, linkIssue, showContact } from "../meldungen/entscheide.js";
import { decideEdition, editionAt } from "../oeffentlich/entscheide.js";
import { closeLink, openLink } from "../oeffentlich/sperre.js";
import { clock, db } from "../plattform/index.js";
import { allCases, findCase } from "../rahmen/bausteine.js";
import { ApiError } from "../rahmen/fehler.js";
import "./aufgaben.js";
import { changeSetting } from "./einstellungen.js";
import { getAuditLog } from "./protokoll.js";
import { getStatus, setSwitch } from "./stand.js";

export { mails } from "./mails.js";

const AT_ONCE = 50; // wie maxItems in der Schnittstelle

/**
 * Alles, was wartet: Dringendes zuerst, danach nach der Frist. Zahl und Minuten gelten für alle, auch wenn hier nur fünfzig stehen. Der Zeiger ist der Platz,
 * bei dem es weitergeht. Kommt inzwischen etwas dazu, steht ein Fall höchstens zweimal da.
 */
async function getInbox({ query }) {
  const start = query.cursor === undefined ? 0 : Number(/^\d{1,6}$/.exec(query.cursor)?.[0] ?? Number.NaN);
  if (Number.isNaN(start)) throw new ApiError("invalid", { field: "cursor" });
  const cases = await allCases();
  const all = [...cases.filter(({ urgency }) => urgency === "now"), ...cases.filter(({ urgency }) => urgency !== "now")];
  const end = start + AT_ONCE;
  const minutes = all.reduce((sum, one) => sum + one.minutes, 0);
  return { items: all.slice(start, end), next: all.length > end ? String(end) : null, now: clock.now(), total: all.length, minutes };
}

async function caseOr404(kind, ref, by) {
  const found = await findCase(kind, ref, by);
  if (!found) throw new ApiError("not_found");
  return found;
}

/** Eine Meldung. Mit einem Grund auch, wer sie geschickt hat. Das steht dann im Protokoll, ebenso wer die Kopie aus einem Entwurf liest. */
async function getTicketCase({ path, query, member }) {
  const contact = query.contact && (await showContact(path.code, query.contact, member));
  const found = await caseOr404("ticket", path.code, member);
  const details = { ...found.details, for_others: await isForOthers(path.code, member) };
  return { ...found, details: contact ? { ...details, contact } : details };
}

/**
 * Eine Fassung, egal ob sie wartet, erschienen, abgelehnt oder verborgen ist. Was die Person vor dem Erscheinen zurücknahm, ist wieder privat, und das Team
 * sieht es nicht mehr.
 */
async function getEditionCase({ path }) {
  const edition = await editionAt(path.code, Number(path.number));
  if (!edition || (edition.withdrawn_at !== null && edition.published_at === null)) throw new ApiError("not_found");
  return caseOr404("edition", `${path.code}/${path.number}`);
}

/** Eine Person mit dem, was auf das Team wartet: neue Angaben (pending) und eigene Worte, die schon dastehen und die noch niemand las (text). */
async function getPersonCase({ path }) {
  const [found, text] = await Promise.all([caseOr404("profile", path.id), findCase("text_check", path.id)]);
  const { about, website, interests } = text?.details ?? {};
  return { ...found, details: { ...found.details, text: text && { about, website, interests } } };
}

/** Eine Regel gibt es, oder der Entscheid gilt nicht. Sonst stünde im Protokoll und in der Mail, was jemand eintippt. */
function withKnownRule(decision) {
  if (decision.rule && !RULES.includes(decision.rule)) throw new ApiError("invalid", { field: "rule" });
  return decision;
}

/**
 * Den geheimen Link zu einem Entwurf abschalten oder wieder zulassen. Das geht nur, wenn jemand den Entwurf gemeldet hat, der den Link kannte. Sonst sähe das
 * Team hier, welche privaten Entwürfe es gibt.
 */
async function decideDraft(code, { decision, ...more }, by) {
  const about = "SELECT 1 FROM ticket t JOIN document d ON d.id = t.document_id WHERE d.code = ? AND t.subject = 'entwurf:' || d.code LIMIT 1";
  if ((await db.value(about, code)) === null) throw new ApiError("not_found");
  if (decision === "hide") return closeLink(code, more, by);
  if (decision === "show") return openLink(code, by, more);
  throw new ApiError("invalid", { field: "decision" });
}

const nothing = async (promise) => {
  await promise;
};

/** Aufrufe aus der Schnittstelle. Der Name ist die operationId, die Funktion bekommt { path, query, body, member, … }. */
export const routes = {
  getInbox,
  getTicketCase,
  handleTicket: ({ path, body, member }) => decideTicket(path.code, body, member),
  linkIssue: ({ path, body, member }) => nothing(linkIssue(path.code, body, member)),
  findPeople: async ({ query }) => ({ items: await findPeople(query.query.trim()), next: null }),
  getPersonCase,
  decidePerson: ({ path, body, member }) => nothing(decidePerson(path.id, withKnownRule(body), member)),
  getVerificationCase: ({ path }) => caseOr404("verification", path.id),
  decideVerification: ({ path, body, member }) => nothing(decidePerson(path.id, withKnownRule(body), member)),
  getEditionCase,
  decideEdition: ({ path, body, member }) => nothing(decideEdition(path.code, Number(path.number), withKnownRule(body), member)),
  decideDraft: ({ path, body, member }) => nothing(decideDraft(path.code, withKnownRule(body), member)),
  getStatus,
  setSwitch,
  setSetting: ({ path, body, member }) => nothing(changeSetting(path.name, body, member)),
  getAuditLog,
};
