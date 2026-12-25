// Texte der Mails zu einer Fassung. Titel und Grund stehen nie darin, denn eine Mail geht unverschlüsselt durchs Netz. Beides liest die Person am Arbeitsplatz.

import { letter, pageUrl } from "../konten/mails.js";

const WHAT = { proposal: "Ihr Vorschlag", chart: "Ihre Grafik", deck: "Ihre Folien" };
const PAGE = { proposal: "vorschlag", chart: "grafik", deck: "folien" };
const RULE = (rule) => `Es geht um diese Regel: ${pageUrl(`/regeln#${rule}`)}`;
const PLACE = () => `Mehr dazu steht an Ihrem Arbeitsplatz: ${pageUrl("/arbeitsplatz")}`;
const OBJECT = "Sind Sie nicht einverstanden? Sechs Monate lang können Sie dort Einspruch erheben. Dann entscheidet eine andere Person.";

export const mails = {
  edition_approved: ({ code, number, kind }) =>
    letter(
      `Erschienen: ${WHAT[kind]} ${code}`,
      `Das Team von OpenAHV hat Fassung ${number} freigegeben. Hier steht sie:\n${pageUrl(`/${PAGE[kind]}/${code}`)}`,
      "Das Team prüft die Regeln und rechnet nach. Es empfiehlt nichts. Ändern Sie später nur den Text, erscheint die neue Fassung sofort.",
    ),

  edition_rejected: ({ code, number, kind, rule }) =>
    letter(
      `Nicht erschienen: ${WHAT[kind]} ${code}`,
      `Das Team von OpenAHV hat Fassung ${number} nicht freigegeben. ${RULE(rule)}`,
      `${PLACE()}\nIhr Entwurf ist unverändert. Sie können ihn überarbeiten und nochmals einreichen. Hatten Sie einen geheimen Link, gilt er nicht mehr. Einen neuen gibt es, sobald Sie den Entwurf geändert haben.`,
      OBJECT,
    ),

  edition_hidden: ({ code, kind, rule }) =>
    letter(
      `Zurzeit nicht sichtbar: ${WHAT[kind]} ${code}`,
      `Das Team von OpenAHV hat alle Fassungen verborgen, und ein geheimer Link gilt nicht mehr. ${RULE(rule)}`,
      `${PLACE()}\nIhr Entwurf ist unverändert. Einen neuen geheimen Link gibt es, sobald Sie ihn geändert haben.`,
      OBJECT,
    ),

  link_closed: ({ code, kind, rule }) =>
    letter(
      `Geheimer Link geschlossen: ${WHAT[kind]} ${code}`,
      `Das Team von OpenAHV hat den geheimen Link zu Ihrem Entwurf geschlossen. ${RULE(rule)}`,
      `${PLACE()}\nIhr Entwurf ist unverändert. Einen neuen Link gibt es, sobald Sie ihn geändert haben.`,
    ),

  edition_paused: ({ code, kind }) =>
    letter(
      `Vorläufig nicht sichtbar: ${WHAT[kind]} ${code}`,
      "Dazu ist eine dringende Meldung eingegangen. Bis ein Mensch im Team sie gelesen hat, zeigt die Seite nichts davon. Das heisst nicht, dass Sie etwas falsch gemacht haben.",
      `Sie bekommen in jedem Fall nochmals eine Mail. ${PLACE()}`,
    ),

  edition_shown: ({ code, kind }) =>
    letter(`Wieder sichtbar: ${WHAT[kind]} ${code}`, `Das Team von OpenAHV zeigt alles wieder:\n${pageUrl(`/${PAGE[kind]}/${code}`)}`),
};
