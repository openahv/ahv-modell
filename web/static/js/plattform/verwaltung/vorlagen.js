// Vorlagen für Antworten. Zu jeder Art nur, was dort passt. Was in eckigen Klammern steht, füllt das Team aus, vorher geht nichts hinaus.
//
// Danach geschieht eines von dreien: Der Fall schliesst mit einem Ergebnis, er wartet auf die Antwort der Person («ask»), oder er bleibt offen («open»).

/** Name der Vorlage -> was danach geschieht, wenn niemand etwas anderes wählt. Name und Text stehen in verwaltung.yaml. */
export const TEMPLATES = {
  stimmt: "explained",
  behoben: "fixed",
  geloest: "fixed",
  bewusst: "as_intended",
  welche_zahl: "ask",
  welches_geraet: "ask",
  anderer_weg: "explained",
  ki_falsch: "explained",
  ki_richtig: "explained",
  frage: "explained",
  idee: "no_action",
  rente: "explained",
  nichts_zu_tun: "no_action",
  auskunft: "explained",
  auskunft_konto: "explained",
  zugang: "ask",
  luecke: "open",
  luecke_zu: "fixed",
  keine_luecke: "explained",
  bleibt: "kept",
  mehr_zeit: "open",
  einspruch_nein: "as_intended",
};

const CONTENT = ["bleibt", "mehr_zeit", "nichts_zu_tun"];
const FOR = {
  feedback: ["frage", "idee", "bewusst", "rente", "nichts_zu_tun", "mehr_zeit"],
  wrong_number: ["stimmt", "bewusst", "welche_zahl", "behoben", "rente", "mehr_zeit"],
  wrong_answer: ["ki_falsch", "ki_richtig", "welche_zahl", "behoben", "rente", "mehr_zeit"],
  broken: ["welches_geraet", "geloest", "anderer_weg", "bewusst", "mehr_zeit"],
  barrier: ["anderer_weg", "welches_geraet", "geloest", "mehr_zeit"],
  data_request: ["auskunft", "auskunft_konto", "zugang", "mehr_zeit"],
  security: ["luecke", "luecke_zu", "keine_luecke"],
  appeal: ["einspruch_nein", "mehr_zeit"],
};
export const templatesFor = (kind) => FOR[kind] ?? CONTENT;
/** Diese Vorlagen stehen zuoberst, sobald die Entwicklung fertig ist. */
export const whenFixed = (kind) => templatesFor(kind).filter((name) => name === "behoben" || name === "geloest");
/** Hier hilft beim Antworten vielleicht eine Stelle unserer Seite. */
export const ANSWERED_ON_SITE = new Set(["feedback", "wrong_number", "wrong_answer", "barrier"]);

const SETTLED = ["explained", "fixed", "as_intended", "no_action"];
/** Mit welchen Ergebnissen ein Fall dieser Art endet. «Verborgen» steht nur da, wenn ein Mensch den Inhalt schon verborgen hat, «bleibt sichtbar» nur, solange es ihn gibt. */
export function resultsFor(kind, { isClosed = false, isDeleted = false } = {}) {
  if (kind === "appeal") return isClosed ? ["as_intended"] : ["as_intended", "fixed"];
  if (kind in FOR) return SETTLED;
  if (isDeleted) return ["no_action"];
  return isClosed ? ["hidden", "no_action"] : ["kept", "no_action"];
}

const GAP = /\[[^\]\n]{1,40}\]/;
export const hasGap = (text) => GAP.test(text);

/** Markiert die erste Lücke. Wer dann tippt oder einfügt, füllt sie. */
export function selectGap(textarea) {
  const found = GAP.exec(textarea.value);
  textarea.focus();
  if (found) textarea.setSelectionRange(found.index, found.index + found[0].length);
  return found !== null;
}
