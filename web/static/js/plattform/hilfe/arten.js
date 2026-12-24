// Die vierzehn Arten einer Meldung: bis wann das Team antwortet, wie dringend es ist, wie viele Minuten ein Fall etwa kostet, was zusammengehört und wie
// lange ein Text bleibt. Der Server, der nachgestellte Server und die Verwaltung benutzen dieselbe Datei. Dieselben Fristen stehen in /datenschutz.

const DAY = 86_400_000; // Millisekunden
const kind = (within, urgency, minutes) => ({ ...within, urgency, minutes });

export const KINDS = {
  feedback: kind({ days: 14 }, "low", 2),
  wrong_number: kind({ days: 7 }, "normal", 3),
  wrong_answer: kind({ days: 7 }, "normal", 3),
  broken: kind({ days: 7 }, "normal", 2),
  barrier: kind({ days: 7 }, "normal", 2),
  insult: kind({ workdays: 2 }, "soon", 3),
  rule: kind({ workdays: 2 }, "soon", 3),
  unlawful: kind({ workdays: 2 }, "soon", 4),
  threat: kind({ days: 1 }, "now", 4),
  private_data: kind({ days: 1 }, "now", 4),
  identity: kind({ days: 1 }, "now", 4),
  data_request: kind({ days: 1 }, "now", 5),
  security: kind({ days: 1 }, "now", 5),
  appeal: kind({ days: 14 }, "normal", 5),
};

/** Dringendes meldet sich per Mail, auch in den Ferien des Teams. */
export const URGENT = new Set(Object.keys(KINDS).filter((name) => KINDS[name].urgency === "now"));
/** So viele Meldungen am selben Tag, dass etwas nicht geht, und auch das ist dringend. */
export const ALARMING = 3;
/** Gründe, die einen Inhalt oder eine Person betreffen. Zum selben Inhalt gibt es immer nur einen Fall. */
export const ABOUT_CONTENT = new Set(["insult", "threat", "private_data", "identity", "rule", "unlawful"]);
/** Ihr Text ist ein Beleg. Zurückziehen geht erst, wenn der Fall ohne Verbergen endet. */
export const LEGAL = new Set(["insult", "threat", "private_data", "identity", "unlawful"]);
/** Nur daraus wird je ein Eintrag auf GitHub oder eine Zeile in «Was wurde daraus?». Dieselbe Liste prüft die Datenbank. */
export const FOR_ALL_TO_READ = new Set(["feedback", "wrong_number", "wrong_answer", "broken", "barrier"]);
/** Ihr Text bleibt drei Jahre, denn so lange lassen sich Ansprüche geltend machen (Art. 60 OR). */
export const KEPT_LONGER = new Set([...LEGAL, "appeal"]);

/** Fristen in Tagen, ab dem Abschluss: Text und Verlauf eines Belegs, Text und Verlauf von allem anderen, die Mail-Adresse. */
export const KEEP = { legal: 3 * 365, other: 365, email: 30 };
/** So viele Tage wartet eine Frage auf die Antwort der Person. */
export const UNANSWERED = 14;

const inDays = (days, from) => new Date(Date.parse(from) + days * DAY).toISOString();
const isWeekend = (time) => [0, 6].includes(new Date(time).getUTCDay());

/** Bis wann das Team antwortet, gerechnet ab `from`. Zwei Arbeitstage ab Freitag enden am Dienstag. */
export function dueAt(name, from) {
  const { days = 0, workdays = 0 } = KINDS[name];
  let due = inDays(days, from);
  for (let left = workdays; left > 0; ) {
    due = inDays(1, due);
    if (!isWeekend(due)) left -= 1;
  }
  return due;
}

/** Der Tag, an dem Text und Verlauf verschwinden, wenn der Fall zu diesem Zeitpunkt endet. */
export const deleteOn = (name, closedAt) => inDays(KEPT_LONGER.has(name) ? KEEP.legal : KEEP.other, closedAt).slice(0, 10);

/** Wie dringend ein Fall ist. today: wie viele Meldungen dazu in den letzten 24 Stunden kamen */
export const urgencyOf = (name, today) => (name === "broken" && today >= ALARMING ? "now" : KINDS[name].urgency);

/** Geschätzte Minuten. Jede weitere gleiche Meldung kostet kaum Zeit. */
export const minutesOf = (name, count) => KINDS[name].minutes + Math.ceil((count - 1) / 10);

/** So sieht ein kopierter Text gleich aus wie sein Vorbild. */
export const sameWords = (text) => text.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Meldungen mit demselben Schlüssel sind ein Fall. So füllt niemand den Eingang, indem er dasselbe hundertmal meldet. Wie viele es sind, sieht das Team,
 * und es entscheidet nie die Zahl.
 * @param {{ kind: string, subject: string, wants_reply: boolean }} ticket
 * @param {string} words sameWords() des Textes. Der Server gibt davon nur einen Prüfwert, damit der Text nicht nochmals dasteht
 * @returns {string | null} null: ein Fall für sich, zum Beispiel eine Bitte um die eigenen Daten
 */
export function caseKey({ kind: name, subject, wants_reply: wantsReply }, words) {
  if (name === "feedback" && !wantsReply) return "lesen"; // was niemand beantwortet haben will, liest das Team auf einmal
  if (name === "feedback") return `feedback ${words}`;
  if (ABOUT_CONTENT.has(name)) return subject ? `inhalt ${subject.split("/")[0]}` : null; // alle Fassungen eines Vorschlags zusammen
  if (FOR_ALL_TO_READ.has(name)) return `${name} ${subject}`;
  return null;
}
