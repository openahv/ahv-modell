// Die Texte der Mails rund um das Konto. Reiner Text, kurz, und immer mit dem, was zu tun ist, falls man es nicht selbst war.
// Kein Name und kein Inhalt aus dem Konto steht je in einer Mail, denn sie geht unverschlüsselt durchs Netz. Nur den Grund für einen Entscheid über den
// Zugang schreibt das Team selbst, und er steht wörtlich da (entscheide.js).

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

const dateOf = (time) => day.format(new Date(time));

/** Setzt eine Mail aus Absätzen zusammen, mit Gruss und Absender. */
export const letter = (subject, ...paragraphs) => ({
  subject,
  text: ["Guten Tag", ...paragraphs.filter(Boolean), `Freundliche Grüsse\nOpenAHV\n${pageUrl("/")}`].join("\n\n"),
});

const NOT_YOU = () =>
  `Waren Sie das nicht? Dann melden Sie sich sofort an und wählen Sie unter «Konto und Sicherheit» den Knopf «Überall abmelden»: ${pageUrl("/konto")}\nKommen Sie nicht mehr hinein, schreiben Sie uns: ${pageUrl("/meldung")}`;
const REASON = (reason) => (reason ? `Der Grund: ${reason}` : "");
const DISAGREE = () => `Sind Sie nicht einverstanden? Schreiben Sie uns, dann sieht es sich eine zweite Person an: ${pageUrl("/meldung")}`;
const OBJECT = "Sind Sie nicht einverstanden? Sechs Monate lang können Sie dort Einspruch erheben. Dann entscheidet eine andere Person.";
const RULE = (rule) => (rule ? ` Es geht um diese Regel: ${pageUrl(`/regeln#${rule}`)}` : "");
const KEEP_SECRET = "Geben Sie den Code niemandem weiter. Auch das Team fragt nie danach.";

// Nach zu vielen Versuchen oder mit einem verlorenen Gerät. Beides sagt dasselbe, denn geht keine Mail mehr hinaus, gilt der letzte Code für beides.
const BACK_IN = {
  use: "Geben Sie ihn dort ein, wo Sie ihn verlangt haben. So kommen Sie wieder in Ihr Konto.",
  otherwise: `Haben Sie den Code nicht verlangt? Dann hat jemand versucht, in Ihr Konto zu kommen. ${KEEP_SECRET}`,
};

const CODES = {
  signup: {
    use: "Geben Sie ihn dort ein, wo Sie Ihr Konto eröffnen.",
    otherwise:
      "Haben Sie kein Konto eröffnet? Dann brauchen Sie nichts zu tun. Ohne den Code entsteht kein Konto, und wir löschen Ihre Adresse von selbst.",
  },
  unlock: BACK_IN,
  recovery: BACK_IN,
  change_email: {
    use: "Damit bestätigen Sie, dass diese Adresse Ihnen gehört.",
    otherwise: "Haben Sie den Code nicht verlangt? Dann brauchen Sie nichts zu tun.",
  },
  organisation: {
    use: "Damit zeigen Sie, dass Sie bei dieser Organisation ein Postfach haben. Geben Sie ihn in Ihrem Konto unter «Person bestätigen» ein.",
    otherwise:
      "Haben Sie den Code nicht verlangt? Dann hat jemand Ihre Adresse bei OpenAHV eingegeben. Ohne den Code geschieht nichts. " +
      "Geben Sie ihn niemandem weiter.",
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

  sessions_ended: ({ rule, reason }) =>
    letter(
      "Alle Geräte sind abgemeldet",
      `Das Team hat alle Anmeldungen Ihres Kontos bei OpenAHV beendet, zu Ihrem Schutz.${RULE(rule)}`,
      REASON(reason),
      `Sie können sich gleich wieder anmelden: ${pageUrl("/anmelden")}`,
      DISAGREE(),
    ),

  account_blocked: ({ rule, reason }) =>
    letter(
      "Ihr Konto bei OpenAHV ist gesperrt",
      `Das Team hat Ihr Konto gesperrt. Was von Ihnen öffentlich war, ist nicht mehr zu sehen.${RULE(rule)}`,
      REASON(reason),
      `Ihre Daten können Sie weiterhin herunterladen und löschen: ${pageUrl("/konto")}`,
      OBJECT,
      `Kommen Sie nicht mehr in Ihr Konto? Dann schreiben Sie uns: ${pageUrl("/meldung")}`,
    ),

  invitation: ({ token, organisation, days }) =>
    letter(
      "Einladung zu OpenAHV",
      "OpenAHV ist eine unabhängige Seite zur Zukunft der AHV. Fachleute veröffentlichen dort eigene Vorschläge, gerechnet mit einem offenen Modell.",
      `Wir laden Sie ein, mitzumachen. Ihre Adresse haben wir auf der Webseite Ihrer Organisation gefunden (${organisation}).`,
      `Hier eröffnen Sie Ihr Konto:\n${pageUrl(`/konto-erstellen#${token}`)}\nDer Link gilt ${days} Tage und nur für diese Adresse.`,
      "Möchten Sie nicht, brauchen Sie nichts zu tun. Danach löschen wir Ihre Adresse von selbst.",
    ),

  person_confirmed: () =>
    letter(
      "Ihre Person ist bei OpenAHV bestätigt",
      "Das Team hat Ihre Angaben angeschaut und bestätigt. Sie können Vorschläge jetzt teilen und veröffentlichen.",
      `Zu Ihrem Arbeitsplatz: ${pageUrl("/arbeitsplatz")}`,
      "Die Bestätigung gilt zwei Jahre. Vorher schreiben wir Ihnen.",
    ),

  person_expires: ({ until }) =>
    letter(
      "Ihre Bestätigung bei OpenAHV läuft bald ab",
      `Vor zwei Jahren hat das Team bestätigt, dass Sie es wirklich sind. Das gilt noch bis am ${dateOf(until)}.`,
      `Bestätigen Sie sich kurz neu, dann bleibt alles, wie es ist: ${pageUrl("/konto#person")}`,
      "Tun Sie nichts, bleibt stehen, was öffentlich ist. Neues können Sie erst wieder veröffentlichen, wenn Sie neu bestätigt sind.",
    ),

  person_expired: () =>
    letter(
      "Ihre Bestätigung bei OpenAHV ist abgelaufen",
      "Was von Ihnen öffentlich ist, bleibt stehen, mit dem Datum, bis zu dem die Bestätigung galt. Geheime Links sind aus. Speichern geht weiterhin.",
      `Möchten Sie wieder teilen und veröffentlichen, bestätigen Sie sich neu: ${pageUrl("/konto#person")}`,
    ),

  person_rejected: () =>
    letter(
      "Ihre Bestätigung bei OpenAHV hat noch nicht geklappt",
      `Den Grund und den nächsten Weg sehen Sie nach dem Anmelden: ${pageUrl("/konto#person")}`,
      "Ihr Konto bleibt offen. Rechnen und Speichern gehen weiterhin.",
    ),

  person_revoked: ({ rule }) =>
    letter(
      "Ihre Bestätigung bei OpenAHV gilt nicht mehr",
      `Das Team hat die Bestätigung Ihrer Person entzogen. Was von Ihnen öffentlich war, ist nicht mehr zu sehen.${RULE(rule)}`,
      `Den Grund sehen Sie nach dem Anmelden: ${pageUrl("/konto#person")}`,
      OBJECT,
    ),

  profile_approved: () =>
    letter(
      "Ihre neuen Angaben bei OpenAHV gelten",
      "Das Team hat Ihre neuen Angaben angeschaut. Sie sind ab jetzt zu sehen.",
      `Zu Ihrem Profil: ${pageUrl("/konto#person")}`,
    ),

  profile_rejected: () =>
    letter(
      "Ihre neuen Angaben bei OpenAHV gelten noch nicht",
      `Das Team hat nicht alles übernommen. Bis dahin gelten die bisherigen Angaben. Den Grund sehen Sie nach dem Anmelden: ${pageUrl("/konto#person")}`,
    ),

  profile_hidden: ({ rule }) =>
    letter(
      "Ihr Profil bei OpenAHV ist verborgen",
      `Das Team hat Ihr öffentliches Profil verborgen.${RULE(rule)}`,
      `Mehr dazu sehen Sie nach dem Anmelden: ${pageUrl("/konto#profil")}`,
      OBJECT,
    ),

  profile_paused: () =>
    letter(
      "Ihr Profil bei OpenAHV ist vorläufig verborgen",
      "Dazu ist eine dringende Meldung eingegangen. Bis ein Mensch im Team sie gelesen hat, ist Ihr öffentliches Profil nicht zu sehen. Das heisst nicht, dass Sie etwas falsch gemacht haben.",
      "Sie bekommen in jedem Fall nochmals eine Mail.",
    ),

  profile_shown: () =>
    letter("Ihr Profil bei OpenAHV ist wieder zu sehen", "Das Team hat noch einmal hingeschaut. Ihr öffentliches Profil ist wieder da."),

  exported: () =>
    letter(
      "Ihre Daten bei OpenAHV wurden heruntergeladen",
      "Jemand hat in Ihrem Konto unter «Meine Daten» alles heruntergeladen. Die Datei enthält alles, was wir zu Ihrem Konto gespeichert haben.",
      NOT_YOU(),
    ),

  account_unused: ({ days }) =>
    letter(
      "Ihr Konto bei OpenAHV wird bald gelöscht",
      `Sie haben sich seit fast zwei Jahren nicht mehr angemeldet. Von Ihnen ist nichts öffentlich. In ${days} Tagen löschen wir darum Ihr Konto mit allem, was darin ist.`,
      `Möchten Sie es behalten? Dann melden Sie sich einmal an, das genügt: ${pageUrl("/anmelden")}`,
      "Brauchen Sie es nicht mehr, müssen Sie nichts tun.",
    ),

  account_deleted: () =>
    letter(
      "Ihr Konto bei OpenAHV ist gelöscht",
      "Ihr Konto und alles, was darin war, ist gelöscht. In verschlüsselten Sicherungen ist es noch höchstens 30 Tage, dann auch dort nicht mehr.",
      `Waren Sie das nicht, schreiben Sie uns sofort: ${pageUrl("/meldung")}`,
    ),

  team_ended: () =>
    letter(
      "Sie sind nicht mehr im Team von OpenAHV",
      "Ihr Konto ist ab jetzt ein gewöhnliches Konto. Der Zugang zur Verwaltung ist zu, und alle Geräte sind abgemeldet.",
      `Fragen dazu beantwortet das Team: ${pageUrl("/meldung")}`,
    ),

  backup_missing: ({ last }) =>
    letter(
      "OpenAHV: Seit mehr als 36 Stunden gibt es keine neue Sicherung",
      `Die letzte vollständige Kopie ist vom ${moment(last)}. Der Server versucht es jede Stunde wieder.`,
      `Bitte in der Verwaltung unter «Zustand» nachsehen, was gescheitert ist: ${pageUrl("/verwaltung")}`,
      "Was dann zu tun ist, steht im Repo unter server/betrieb/README.md. Diese Mail kommt jeden Tag einmal, bis es wieder eine Kopie gibt.",
    ),

  account_unblocked: ({ reason }) =>
    letter(
      "Ihr Konto bei OpenAHV ist wieder offen",
      "Das Team hat die Sperre aufgehoben. Sie können alles wieder benutzen.",
      REASON(reason),
      `Anmelden: ${pageUrl("/anmelden")}`,
    ),

  factors_reset: ({ from, rule, reason }) =>
    letter(
      "Der Zugang zu Ihrem Konto bei OpenAHV wird neu eingerichtet",
      `Das Team hat alle bisherigen Zugänge zu Ihrem Konto entfernt.${RULE(rule)}`,
      REASON(reason),
      `Ab ${moment(from)} richten Sie einen neuen ein. Wählen Sie dann beim Anmelden «Ich komme nicht mehr hinein»: ${pageUrl("/anmelden")}`,
      `Haben Sie das nicht verlangt? Dann schreiben Sie uns vor diesem Zeitpunkt: ${pageUrl("/meldung")}`,
    ),
};
