// Vorlagen für Antworten. Zu jeder Art nur, was dort passt. Was in eckigen Klammern steht, füllt das Team aus, vorher geht nichts hinaus.
//
// Danach geschieht eines von dreien: Der Fall schliesst mit einem Ergebnis, er wartet auf die Antwort der Person («ask»), oder er bleibt offen («open»).

/** Name der Vorlage -> was danach geschieht, wenn niemand etwas anderes wählt. Name und Text stehen in verwaltung.yaml. */
export const TEMPLATES = {
  stimmt: "explained",
  behoben: "fixed",
  bewusst: "as_intended",
  welche_zahl: "ask",
  welches_geraet: "ask",
  anderer_weg: "explained",
  ki_falsch: "explained",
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
};

const CONTENT = ["bleibt", "mehr_zeit", "nichts_zu_tun"];
const FOR = {
  feedback: ["frage", "idee", "rente", "nichts_zu_tun", "mehr_zeit"],
  wrong_number: ["stimmt", "bewusst", "welche_zahl", "behoben", "rente", "mehr_zeit"],
  wrong_answer: ["ki_falsch", "stimmt", "welche_zahl", "behoben", "rente", "mehr_zeit"],
  broken: ["welches_geraet", "behoben", "bewusst", "mehr_zeit"],
  barrier: ["anderer_weg", "welches_geraet", "behoben", "mehr_zeit"],
  data_request: ["auskunft", "auskunft_konto", "zugang", "mehr_zeit"],
  security: ["luecke", "luecke_zu", "keine_luecke"],
  appeal: ["mehr_zeit"],
};
export const templatesFor = (kind) => FOR[kind] ?? CONTENT;

const SETTLED = ["explained", "fixed", "as_intended", "no_action"];
/** Mit welchen Ergebnissen ein Fall dieser Art endet. Verborgen wird nicht hier, sondern beim Inhalt selbst. */
export const resultsFor = (kind) => (kind in FOR && kind !== "appeal" ? SETTLED : ["kept", "no_action"]);

const GAP = /\[[^\]\n]{1,40}\]/;
export const hasGap = (text) => GAP.test(text);

/** Markiert die erste Lücke. Wer dann tippt oder einfügt, füllt sie. */
export function selectGap(textarea) {
  const found = GAP.exec(textarea.value);
  textarea.focus();
  if (found) textarea.setSelectionRange(found.index, found.index + found[0].length);
  return found !== null;
}
