// Vorschlag, Grafik und Vortrag gehen denselben Weg: einreichen, freigeben, teilen. Hier steht, was sich dabei unterscheidet: wo man sie bearbeitet, wo sie
// erscheinen, und die Sätze, in denen sonst «Vorschlag» steht.

import { textsOf } from "../texte.js";

const PAGE = { proposal: "/vorschlag", chart: "/grafik", deck: "/folien" };

/** Wo die Person es bearbeitet. view: nur beim Vorschlag, zum Beispiel «/text». */
export const editLink = ({ kind, id }, view = "") => (kind === "proposal" ? `/arbeitsplatz#${id}${view}` : `${PAGE[kind]}#${id}`);

/** Wo es andere lesen, auf Wunsch eine bestimmte Fassung. */
export const publicLink = ({ kind, code }, number = null) => `${PAGE[kind]}/${code}${number ? `/${number}` : ""}`;

/**
 * «In einen Vortrag»: die Seite «Vorträge» mit diesen Vorschlägen (grafiken/uebernehmen.js). Mit gehen nur Kennung und Fassung, alles andere holt sie selbst.
 * @param {{ code: string, edition: number }[]} proposals
 */
export const talkLink = (proposals) => `${PAGE.deck}#vorschlaege=${proposals.map(({ code, edition }) => `${code}/${edition}`).join(",")}`;

/** Die Stelle für das Fenster «Hilfe»: «grafik:K7M2QX/2». Die Art muss stimmen, sonst heisst die Grafik dort «Vorschlag», und ein Einspruch findet nichts. */
export const spotOf = ({ kind, code }, number = null) => `${PAGE[kind].slice(1)}:${code}${number ? `/${number}` : ""}`;

/** Links der Satz für Vorschläge, rechts jener für Grafiken und Vorträge. Er nennt keines von beiden, dann genügt einer. */
const INSTEAD = {
  "nicht.team": "absenden.team",
  "nicht.teilen_team": "absenden.teilen_team",
  "ansicht.karte": "absenden.seite",
  "wer.so": "absenden.daneben",
  "wer.organisation_satz": "absenden.organisation",
  "dann.wartet": "absenden.wartet",
  "weil.new": "absenden.erstes_mal",
  "weil.numbers": "absenden.inhalt_neu",
  "weil.after_decision": "absenden.schon_entschieden",
  "weil.open_report": "absenden.meldung_offen",
  "ja.lizenz": "absenden.lizenz",
  "ende.zurueckziehen": "absenden.zurueckziehen",
  "ende.loeschen": "absenden.loeschen",
  "fehler.entwurf": "absenden.stimmt_nicht",
  "fehler.titel": "absenden.titel_kurz",
  "danach.ansehen": "absenden.ansehen",
  "ziehen.knopf": "absenden.ziehen",
  "ziehen.frage": "absenden.ziehen_frage",
  "seite.zum_arbeitsplatz": "absenden.werkstatt",
  "liest.alle": "absenden.alle_lesen",
  "liest.alle_konto": "absenden.alle_mit_konto",
};

/** Die Sätze zum Einreichen und Teilen, passend zur Art. @returns {Promise<(key: string, values?: object) => string>} */
export async function submitWords(kind) {
  const t = await textsOf("einreichen");
  if (kind === "proposal") return t;
  const own = await textsOf("werkstatt");
  return (key, values) => (Object.hasOwn(INSTEAD, key) ? own(INSTEAD[key], values) : t(key, values));
}
