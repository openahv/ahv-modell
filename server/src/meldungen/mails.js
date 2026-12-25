// Texte der Mails rund um Meldungen. Nie steht darin, was jemand geschrieben hat, denn eine Mail geht unverschlüsselt durchs Netz. Der Schlüssel zur Meldung
// steht nach dem «#» und kommt so in kein Protokoll eines Servers.

import { letter, pageUrl } from "../konten/mails.js";

const ticketUrl = ({ code, secret }) => pageUrl(`/meldung#${code}.${secret}`);

export const mails = {
  ticket_answered: (data) =>
    letter(
      `Antwort auf Ihre Meldung ${data.code}`,
      `Das Team von OpenAHV hat Ihnen geantwortet. Hier lesen Sie die Antwort:\n${ticketUrl(data)}`,
      "Nur wer diesen Link hat, sieht die Meldung. Geben Sie ihn nicht weiter. Dort können Sie auch zurückschreiben oder die Meldung löschen.",
    ),

  ticket_question: (data) =>
    letter(
      `Eine Frage zu Ihrer Meldung ${data.code}`,
      `Das Team von OpenAHV braucht noch eine Angabe von Ihnen. Hier steht die Frage, und dort antworten Sie auch:\n${ticketUrl(data)}`,
      "Ohne Antwort schliessen wir die Meldung in 14 Tagen. Sie können sie danach jederzeit wieder öffnen.",
    ),

  ticket_code: ({ code, secret, digits }) =>
    letter(
      `${digits} ist Ihr Code zur Meldung ${code}`,
      `Sie haben OpenAHV etwas Dringendes gemeldet. Geben Sie diesen Code auf der Seite ein, dann ist Ihre Mail-Adresse bestätigt: ${digits}`,
      "Ein Mensch schaut Ihre Meldung innert 24 Stunden an, auch ohne den Code. Mit ihm darf die Seite den Inhalt vorläufig verbergen, falls es länger dauert.",
      `Haben Sie die Seite schon geschlossen? Hier steht Ihre Meldung mit dem Feld für den Code:\n${ticketUrl({ code, secret })}`,
      "Haben Sie nichts gemeldet, tun Sie nichts. Ohne den Code geschieht mit dieser Adresse nichts, und wir löschen sie wieder.",
    ),

  team_alarm: ({ count }) =>
    letter(
      count === 1 ? "OpenAHV: 1 dringender Fall" : `OpenAHV: ${count} dringende Fälle`,
      count === 1 ? "Im Eingang wartet ein dringender Fall." : `Im Eingang warten ${count} dringende Fälle.`,
      `Hier geht es zum Eingang: ${pageUrl("/verwaltung")}`,
      "Dringend sind Drohungen, private Angaben, falsche Identitäten, Bitten um die eigenen Daten und Sicherheitslücken. Dringend ist auch, wenn drei Meldungen am selben Tag sagen, dass etwas nicht geht. Dafür haben wir 24 Stunden.",
      "Die nächste Mail dazu kommt frühestens in einer Stunde, auch wenn noch mehr eintrifft.",
    ),
};
