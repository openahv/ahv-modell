// Baustein «verwaltung»: der Eingang des Teams, Personen, Schalter, Einstellungen, Stand und Protokoll. Er gehört 134. Was ein Baustein abgeben kann,
// steht in ../rahmen/bausteine.js.
//
// Hier steht nur, was für alle Fälle gleich ist. Was ein Fall enthält und was ein Entscheid bewirkt, weiss der Baustein, dem er gehört: Personen in
// konten/, Fassungen in oeffentlich/, Meldungen in meldungen/.

import { decidePerson, findPeople } from "../konten/personen.js";
import { decideTicket, linkIssue, showContact } from "../meldungen/entscheide.js";
import { clock } from "../plattform/index.js";
import { allCases, findCase } from "../rahmen/bausteine.js";
import { ApiError } from "../rahmen/fehler.js";
import "./aufgaben.js";
import { changeSetting } from "./einstellungen.js";
import { getAuditLog } from "./protokoll.js";
import { getStatus, setSwitch } from "./stand.js";

export { mails } from "./mails.js";

const AT_ONCE = 50; // wie maxItems in der Schnittstelle

/** Alles, was wartet, nach Fristen. Die Zahl und die Minuten gelten für alle, auch wenn hier nur die ersten fünfzig stehen. */
async function getInbox() {
  const all = await allCases();
  const minutes = all.reduce((sum, one) => sum + one.minutes, 0);
  return { items: all.slice(0, AT_ONCE), next: null, now: clock.now(), total: all.length, minutes };
}

async function caseOr404(kind, ref) {
  const found = await findCase(kind, ref);
  if (!found) throw new ApiError("not_found");
  return found;
}

/** Eine Meldung. Mit einem Grund auch, wer sie geschickt hat, und das steht dann im Protokoll. */
async function getTicketCase({ path, query, member }) {
  const contact = query.contact && (await showContact(path.code, query.contact, member));
  const found = await caseOr404("ticket", path.code);
  return contact ? { ...found, details: { ...found.details, contact } } : found;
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
  getPersonCase: ({ path }) => caseOr404("profile", path.id),
  decidePerson: ({ path, body, member }) => nothing(decidePerson(path.id, body, member)),
  getStatus,
  setSwitch,
  setSetting: ({ path, body, member }) => nothing(changeSetting(path.name, body.value, member)),
  getAuditLog,
};
