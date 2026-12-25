// Die Liste der Bausteine und was sie einander liefern.
//
// Ein Baustein ist ein Ordner unter server/src/ mit einer index.js. Sie gibt ab, was sie hat:
//
//   export const routes = { getProfile, saveProfile };        Aufrufe aus der Schnittstelle, der Name ist die operationId
//   export const pages = [{ … }];                             Seiten mit eigenem Titel, siehe seiten.js
//   export const exportFor = async (memberId) => ({ … });     eigene Daten einer Person, für «Meine Daten»
//   export const noticesFor = async (memberId) => [ … ];      Hinweise nach dem Anmelden, Form notices in Session
//   export const cases = async () => [ … ];                   was auf das Team wartet, Form Case
//   export const caseOf = async (kind, ref, by) => ({ … });   ein einzelner Fall, null wenn er nicht hierher gehört. by: wer im Team ihn liest
//   export const amounts = async () => [ … ];                 Mengen für alle zusammen, { name, used, of }, zum Beispiel die Mails eines Tages
//   export const mails = { code: (data) => ({ subject, text }) };   Texte der Mails, die er verschickt. Der Name ist die Vorlage
//
// Aufgaben meldet ein Baustein selbst mit task() an.

let parts = {};

/** Setzt die Liste. Das tut nur app.js (und ein Test). */
export function useParts(next) {
  parts = next;
}

const offering = (name) => Object.entries(parts).filter(([, part]) => typeof part[name] === "function");

/** Eigene Daten einer Person aus allen Bausteinen: `{ konten: { … }, dokumente: { … } }`. Benutzt «konten». */
export async function exportOf(memberId) {
  const result = {};
  for (const [name, part] of offering("exportFor")) result[name] = await part.exportFor(memberId);
  return result;
}

/** Alle Hinweise für eine Person. Benutzt «konten» nach dem Anmelden. */
export const noticesOf = async (memberId) => (await Promise.all(offering("noticesFor").map(([, part]) => part.noticesFor(memberId)))).flat();

/** Was von allen Mengen verbraucht ist, die für alle zusammen gelten. Benutzt «verwaltung» für den Stand und die Warnung ab 80 Prozent. */
export const allAmounts = async () => (await Promise.all(offering("amounts").map(([, part]) => part.amounts()))).flat();

/** Betreff und Text einer Mail, egal aus welchem Baustein. Benutzt plattform/mail.js. */
export function mailText(template, data) {
  const part = Object.values(parts).find(({ mails }) => mails && Object.hasOwn(mails, template));
  if (!part) throw new TypeError(`Für die Mail «${template}» gibt es keinen Text`);
  return part.mails[template](data);
}

/** Alles, was auf das Team wartet, das Dringendste zuerst. Benutzt «verwaltung». */
export const allCases = async () =>
  (await Promise.all(offering("cases").map(([, part]) => part.cases()))).flat().sort((a, b) => a.due_at.localeCompare(b.due_at));

/** Ein Fall, egal aus welchem Baustein. */
export async function findCase(kind, ref, by) {
  for (const [, part] of offering("caseOf")) {
    const found = await part.caseOf(kind, ref, by);
    if (found) return found;
  }
  return null;
}
