// Alle Regler des Modells, so wie der öffentliche Rechner sie kennt. Dazu kommt, was nur der Arbeitsplatz braucht: Ist das eine Massnahme oder eine Annahme,
// welche zwei Regler gehören zusammen (W-12), und auf welcher Karte steht eine Einstellung? Hier wird nichts gerechnet.

import { cardOf, describeSettings, idOfSetting } from "../../beschreibung.js";
import { isAssumption } from "../../einstellung.js";
import { laeufe, t as say, stand, start } from "../../kern.js";
import { ApiError } from "../api.js";
import { loadData } from "../daten.js";
import { textsOf } from "../texte.js";

/** Zwei Regler, die meist denselben Wert bekommen. Der erste steht für beide, gespeichert sind immer zwei Werte. Der Name steht bei den Sätzen. */
const PAIRS = [
  { lead: "reference_age_men", partner: "reference_age_women", name: "referenzalter" },
  { lead: "contribution_rate_employee", partner: "contribution_rate_employer", name: "lohnbeitrag" },
];
const NOT_DECIDED = /_(?:nominal_return|inflation|cost_rate)$/; // Rendite, Teuerung und Kosten eines Topfs beschliesst niemand (POT_ASSUMPTIONS in web_result.py)

let loaded = null;
/** Lädt alles einmal. Ohne Netz wirft es ApiError «offline», und der nächste Aufruf versucht es nochmals. */
export function loadLevers() {
  loaded ??= read();
  loaded.catch(() => {
    loaded = null;
  });
  return loaded;
}

async function read() {
  const [t, known, regler, uncertain] = await Promise.all([textsOf("arbeitsplatz"), loadData("annahmen"), loadData("regler"), loadData("unsicher")]);
  await start().catch((error) => {
    throw error instanceof ApiError ? error : new ApiError("offline");
  });
  const annahmen = { ...known, uncertain };
  const { parameters } = annahmen;
  const decided = Object.entries(regler.settings).flatMap(([id, more]) => [id, ...more.parameters.filter((one) => !NOT_DECIDED.test(one))]);
  const ownCard = (id) => cardOf(annahmen, regler.settings, id);
  const pairOf = (id) => PAIRS.find(({ lead, partner }) => id === lead || id === partner) ?? null;
  const offered = Object.keys(parameters).filter((id) => parameters[id].slider?.offered);
  const cards = offered.filter((id) => ownCard(id) === id);
  const grouped = new Set(regler.groups.flatMap((group) => group.parameters));
  const nameOf = (id) => (parameters[id]?.label ?? id).replace(/ \([^()]*\)$/, "");
  return {
    annahmen,
    regler,
    runs: laeufe,
    stand,
    /** Alle Karten in den Gruppen des Rechners. Die letzte Gruppe, «alle», enthält den Rest. */
    groups: [
      ...regler.groups.map(({ id, parameters: ids }) => ({ id, ids: ids.filter((one) => cards.includes(one)) })),
      { id: "alle", ids: cards.filter((id) => !grouped.has(id)) },
    ],
    cards,
    /**
     * Regler, die auf der Karte eines anderen stehen, wie im Rechner: was nach 2040 oder 2055 gilt, bei der amtlichen Reihe (Entscheid Q-2.12), und die
     * Einstellungen eines Topfs bei seinem Betrag. In keiner Gruppe stehen sie für sich, die Suche muss sie darum nennen.
     */
    inside: offered.filter((id) => ownCard(id) !== id),
    /** Ein Gesetz oder ein Topf, wie ein Gesetz ihn festlegen würde. Alles andere ist eine Annahme der Person. So trennt es auch web_result.py. */
    isMeasure: (id) => parameters[id]?.slider?.reform === true || decided.includes(id),
    /** Die Karte, auf der eine Einstellung steht. Eine unsichere Annahme hat ihre eigene. */
    cardOf: ownCard,
    pairOf,
    partnerOf(id) {
      const pair = pairOf(id);
      return pair && (pair.lead === id ? pair.partner : pair.lead);
    },
    /** Kurzer Name ohne die Erklärung in Klammern. */
    nameOf,
    /** So heisst eine Massnahme, solange die Person nichts anderes schreibt. @param {boolean} [both] Beide Regler eines Paars gehören dazu */
    titleOf: (id, both = false) => (both && pairOf(id) ? t(`paar.${pairOf(id).name}`) : nameOf(id)),
    /** Alle Wörter, unter denen die Suche einen Regler findet. Steht er für ein Paar, zählen die Namen von beiden: «Arbeitgebende» findet ihn auch. */
    wordsOf(id, both = false) {
      const pair = pairOf(id);
      const ids = pair && both ? [pair.lead, pair.partner] : [id];
      return [pair ? t(`paar.${pair.name}`) : "", ...ids.flatMap((one) => [parameters[one].label, one])].join(" ");
    },
    /** Derselbe Text für dieselbe Einstellung. Ein Wert, der dem Szenario gleicht, zählt nicht. */
    idOf: ({ scenario, values }) => idOfSetting(annahmen, scenario, values),
    /** Womit gerechnet wird, wenn es nicht das mittlere Szenario ist: «BFS tief». */
    nameOfScenario: (scenario) => (scenario === "base" ? null : say(`lauf.${scenario}`)),
    /** Jede Einstellung in einem Satz, zum Beispiel für die Begründung. @returns {{ id: string, ids: string[], text: string }[]} */
    describe: ({ scenario, values }) => describeSettings(annahmen, values, scenario),
    isAssumption,
  };
}
