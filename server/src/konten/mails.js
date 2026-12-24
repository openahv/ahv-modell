// Die Texte der Mails rund um das Konto. Reiner Text, kurz, und immer mit dem, was zu tun ist, falls man es nicht selbst war.
// Kein Name und kein Inhalt aus dem Konto steht je in einer Mail, denn sie geht unverschlüsselt durchs Netz.

import { setup } from "../plattform/index.js";

/** Eine Adresse unserer Seite für eine Mail. Was geheim ist, steht nach dem «#» und kommt so in kein Protokoll. */
export function pageUrl(path) {
  const host = setup().hosts.find((entry) => entry !== "*") ?? "openahv.ch";
  return `${host.startsWith("localhost") ? "http" : "https"}://${host}${path}`;
}

const day = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", day: "numeric", month: "long", year: "numeric" });
const hour = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit" });
/** «1. März 2027, 11:00 Uhr», in Schweizer Zeit. */
export const moment = (time) => `${day.format(new Date(time))}, ${hour.format(new Date(time))} Uhr`;

/** Setzt eine Mail aus Absätzen zusammen, mit Gruss und Absender. */
export const letter = (subject, ...paragraphs) => ({
  subject,
  text: ["Guten Tag", ...paragraphs.filter(Boolean), `Freundliche Grüsse\nOpenAHV\n${pageUrl("/")}`].join("\n\n"),
});

const NOT_YOU = () =>
  `Waren Sie das nicht? Dann melden Sie sich sofort an und wählen Sie unter «Konto und Sicherheit» den Knopf «Überall abmelden»: ${pageUrl("/konto")}\nKommen Sie nicht mehr hinein, schreiben Sie uns: ${pageUrl("/meldung")}`;
const KEEP_SECRET = "Geben Sie den Code niemandem weiter. Auch das Team fragt nie danach.";

const CODES = {
  signup: {
    use: "Geben Sie ihn dort ein, wo Sie Ihr Konto eröffnen.",
    otherwise:
      "Haben Sie kein Konto eröffnet? Dann brauchen Sie nichts zu tun. Ohne den Code entsteht kein Konto, und wir löschen Ihre Adresse von selbst.",
  },
  unlock: {
    use: "Damit können Sie sich wieder mit Ihrem Passwort anmelden.",
    otherwise: `Haben Sie den Code nicht verlangt? Dann hat jemand versucht, sich mit Ihrer Adresse anzumelden. Ihr Konto bleibt geschützt. ${KEEP_SECRET}`,
  },
  recovery: {
    use: "Damit richten Sie den Zugang zu Ihrem Konto neu ein. Halten Sie dazu einen Ihrer Ersatzcodes bereit.",
    otherwise: `Haben Sie den Code nicht verlangt? Dann hat jemand versucht, in Ihr Konto zu kommen. Ohne Ersatzcode geht das nicht. ${KEEP_SECRET}`,
  },
  change_email: {
    use: "Damit bestätigen Sie, dass diese Adresse Ihnen gehört.",
    otherwise: "Haben Sie den Code nicht verlangt? Dann brauchen Sie nichts zu tun.",
  },
};

export const mails = {
  code: ({ code, purpose, minutes }) =>
    letter("Ihr Code für OpenAHV", `Ihr Code lautet: ${code}`, `${CODES[purpose].use} Er gilt ${minutes} Minuten.`, CODES[purpose].otherwise),

  account_exists: () =>
    letter(
      "Sie haben schon ein Konto bei OpenAHV",
      "Jemand hat Ihre Adresse bei OpenAHV eingegeben. Zu dieser Adresse gibt es schon ein Konto, es entsteht also kein zweites.",
      `Waren Sie das? Hier melden Sie sich an: ${pageUrl("/anmelden")}\nHaben Sie das Einrichten einmal abgebrochen oder Ihr Gerät verloren, wählen Sie dort «Ich komme nicht mehr hinein».`,
      "Waren Sie das nicht, brauchen Sie nichts zu tun.",
    ),

  password_reset: ({ token, minutes }) =>
    letter(
      "Neues Passwort für OpenAHV",
      `Über diesen Link setzen Sie ein neues Passwort:\n${pageUrl(`/passwort#${token}`)}`,
      `Er gilt ${minutes} Minuten und nur einmal. Danach sind alle Geräte abgemeldet. Zum Anmelden brauchen Sie weiterhin auch den Code aus Ihrer App.`,
      "Haben Sie das nicht verlangt? Dann brauchen Sie nichts zu tun. Ihr Passwort bleibt, wie es ist.",
    ),

  no_password: () =>
    letter(
      "Ihr Konto bei OpenAHV hat kein Passwort",
      "Sie melden sich mit dem Finger, dem Gesicht oder der PIN Ihres Geräts an. Ein Passwort gibt es für Ihr Konto nicht.",
      `Hier melden Sie sich an: ${pageUrl("/anmelden")}\nHaben Sie dieses Gerät nicht mehr, wählen Sie dort «Ich komme nicht mehr hinein».`,
      "Haben Sie das nicht verlangt? Dann brauchen Sie nichts zu tun.",
    ),

  email_changed: () =>
    letter(
      "Die Adresse Ihres Kontos bei OpenAHV ändert sich",
      "Für Ihr Konto gilt ab jetzt eine andere Mail-Adresse. An diese hier schreiben wir nicht mehr.",
      `Waren Sie das nicht? Dann schreiben Sie uns sofort: ${pageUrl("/meldung")}`,
    ),

  password_changed: () =>
    letter("Neues Passwort bei OpenAHV", "Für Ihr Konto gilt ein neues Passwort. Alle anderen Geräte sind abgemeldet.", NOT_YOU()),

  factor_added: () => letter("Neuer Zugang zu Ihrem Konto bei OpenAHV", "Für Ihr Konto gibt es einen neuen Passkey oder eine neue App.", NOT_YOU()),

  factor_removed: () =>
    letter(
      "Ein Zugang zu Ihrem Konto bei OpenAHV ist weg",
      "Ein Passkey oder die App mit dem Passwort wurde aus Ihrem Konto entfernt. Alle anderen Geräte sind abgemeldet.",
      NOT_YOU(),
    ),

  codes_renewed: () => letter("Neue Ersatzcodes bei OpenAHV", "Für Ihr Konto gibt es zehn neue Ersatzcodes. Die alten gelten nicht mehr.", NOT_YOU()),

  recovery_used: () =>
    letter(
      "Ihr Konto bei OpenAHV wurde mit einem Ersatzcode geöffnet",
      "Jemand hat den Code aus einer Mail und einen Ihrer Ersatzcodes eingegeben. Alle früheren Zugänge und Geräte sind abgemeldet.",
      `Waren Sie das nicht? Dann schreiben Sie uns sofort: ${pageUrl("/meldung")}`,
    ),

  sessions_ended: () =>
    letter(
      "Alle Geräte sind abgemeldet",
      "Das Team hat alle Anmeldungen Ihres Kontos bei OpenAHV beendet, zu Ihrem Schutz. Melden Sie sich einfach neu an.",
      `Anmelden: ${pageUrl("/anmelden")}`,
    ),

  account_blocked: ({ rule }) =>
    letter(
      "Ihr Konto bei OpenAHV ist gesperrt",
      `Das Team hat Ihr Konto gesperrt. Was von Ihnen öffentlich war, ist nicht mehr zu sehen.${rule ? ` Es geht um diese Regel: ${pageUrl(`/regeln#${rule}`)}` : ""}`,
      `Ihre Daten können Sie weiterhin herunterladen und löschen: ${pageUrl("/konto")}`,
      `Sind Sie nicht einverstanden? Schreiben Sie uns, dann sieht es sich eine zweite Person an: ${pageUrl("/meldung")}`,
    ),

  account_unblocked: () =>
    letter(
      "Ihr Konto bei OpenAHV ist wieder offen",
      "Das Team hat die Sperre aufgehoben. Sie können alles wieder benutzen.",
      `Anmelden: ${pageUrl("/anmelden")}`,
    ),

  factors_reset: ({ from }) =>
    letter(
      "Der Zugang zu Ihrem Konto bei OpenAHV wird neu eingerichtet",
      "Das Team hat alle bisherigen Zugänge zu Ihrem Konto entfernt, weil Sie nicht mehr hineinkamen.",
      `Ab ${moment(from)} richten Sie einen neuen ein. Wählen Sie dann beim Anmelden «Ich komme nicht mehr hinein»: ${pageUrl("/anmelden")}`,
      `Haben Sie das nicht verlangt? Dann schreiben Sie uns vor diesem Zeitpunkt: ${pageUrl("/meldung")}`,
    ),
};
