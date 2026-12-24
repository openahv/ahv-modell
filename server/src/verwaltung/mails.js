// Mails ans Team über den Stand der Plattform. Kein Name und kein Inhalt steht darin.

import { letter, pageUrl } from "../konten/mails.js";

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
};
