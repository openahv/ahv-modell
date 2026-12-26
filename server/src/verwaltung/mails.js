// Mails ans Team über den Stand der Plattform. Kein Name und kein Inhalt steht darin.

import { letter, pageUrl } from "../konten/mails.js";

// Was geschieht, wenn eine Menge aufgebraucht ist, und was das Team tun kann. Der Name kommt aus allAmounts().
const AI = {
  name: "Fragen an die KI",
  after: "Ist die Menge aufgebraucht, antwortet bis zum nächsten Tag nur noch die Suche mit den fertigen Antworten.",
  help: "Sie müssen nichts tun. Geschieht das oft, können Sie in der Verwaltung die Tagesmenge erhöhen.",
};
const AMOUNTS = {
  mail: {
    name: "Mails mit einem Code",
    after:
      "Ist die Menge aufgebraucht, bekommt bis zum nächsten Tag niemand mehr einen Code. Neue Konten gehen dann nicht, und wer sein Gerät verloren hat, muss warten.",
    help: "Schauen Sie nach, ob es viele neue Konten auf einmal sind. Kommt Ihnen das seltsam vor, schalten Sie «Neue Konten» für heute aus.",
  },
  notice: {
    name: "Nachrichten per Mail",
    after:
      "Ist die Menge aufgebraucht, gehen weitere Nachrichten erst am nächsten Tag hinaus. Keine geht verloren, und die Mails ans Team kommen immer sofort.",
    help: "Sie müssen nichts tun.",
  },
  signup: {
    name: "Neue Konten",
    after: "Ist die Menge aufgebraucht, kann bis zum nächsten Tag niemand mehr ein Konto eröffnen. Wer eines hat, merkt nichts.",
    help: "Kommt Ihnen der Andrang seltsam vor, schalten Sie «Neue Konten» für heute aus.",
  },
  invite: {
    name: "Einladungen in dieser Woche",
    after: "Ist die Menge aufgebraucht, können Sie bis nächste Woche niemanden mehr einladen.",
    help: "Laden Sie zuerst die Personen ein, auf die es ankommt.",
  },
};
const about = (name) =>
  AMOUNTS[name] ?? (/^(?:chat|question)/.test(name) ? AI : { name: `Die Menge «${name}»`, after: "", help: "Schauen Sie in der Verwaltung nach." });

export const mails = {
  team_due: ({ count }) =>
    letter(
      count === 1 ? "OpenAHV: 1 Fall ist fällig" : `OpenAHV: ${count} Fälle sind fällig`,
      count === 1
        ? "Im Eingang wartet ein Fall, dessen Frist heute abläuft oder schon vorbei ist."
        : `Im Eingang warten ${count} Fälle, deren Frist heute abläuft oder schon vorbei ist.`,
      `Hier geht es zum Eingang: ${pageUrl("/verwaltung")}`,
      "Diese Mail kommt höchstens einmal am Tag. Ist das Team länger weg, tragen Sie unter «Team und Schalter» die Ferien ein. Dann verschieben sich die Fristen.",
    ),

  team_amounts: ({ amounts }) => {
    const entries = amounts.split(",").map((entry) => {
      const [name, used, of] = entry.split(":");
      return { ...about(name), used, of };
    });
    return letter(
      entries.length === 1 ? `OpenAHV: ${entries[0].name}, bald aufgebraucht` : "OpenAHV: Mehrere Mengen sind bald aufgebraucht",
      ...entries.map(({ name, used, of, after, help }) => [`${name}: ${used} von ${of} sind verbraucht.`, after, help].filter(Boolean).join(" ")),
      `Den ganzen Stand sehen Sie hier: ${pageUrl("/verwaltung#schalter")}`,
    );
  },
};
