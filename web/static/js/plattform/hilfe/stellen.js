// Worum es in einer Meldung geht, in Worten und als Link. Eine Stelle ist immer ein kurzer Text ohne Namen und ohne Geheimes:
//
//   seite:rechner              eine Seite
//   grafik:wer-bezahlt-die-ahv eine Grafik aus der Bibliothek
//   antwort:fonds_leer         eine fertige Antwort oder zahl:fonds_prozent, wie sie die Suche kennt
//   wert:fund_ratio/base/2050  eine Zahl aus «Woher?»: Grösse, Lauf, Jahr
//   ki, suche                  eine Antwort der KI, die Suche
//
// Die Titel stehen im Index der Suche. Er lädt nur, wenn die Stelle nicht auf der Seite liegt, die gerade offen ist.

import { loadData } from "../daten.js";
import { entryOf, linkTo } from "../fragen/suchlogik.js";
import { textsOf } from "../texte.js";

const here = () => `seite:${document.body.dataset.page ?? ""}`;
const titleHere = () => document.title.split(" · ")[0];

// So heisst eine Stelle im Index: «grafik:x» steht dort als «grafiken.x», eine Seite nur mit ihrem Namen.
function idOf(kind, name) {
  if (kind === "seite") return name.replaceAll("/", ".");
  return `${kind === "grafik" ? "grafiken" : kind}.${name}`;
}

async function valueLabel(t, name) {
  const [quantity, run, year] = name.split("/");
  const words = await loadData("texte");
  const groesse = words[`groesse.${quantity}`] ?? quantity;
  const lauf = words[`lauf.${run}`] ?? run;
  return year ? t("stelle.wert", { groesse, lauf, jahr: year }) : t("stelle.wert_ohne_jahr", { groesse, lauf });
}

const PLAIN = new Set(["ki", "suche"]);
const NAMED = new Set(["seite", "grafik", "antwort", "zahl"]);

/**
 * @param {string} spot zum Beispiel «grafik:wer-bezahlt-die-ahv»
 * @returns {Promise<{ label: string, link: string | null }>} Gibt es keinen Titel dazu, steht die Stelle so da, wie sie heisst
 */
export async function placeOfSpot(spot) {
  const t = await textsOf("hilfe");
  if (!spot) return { label: t("stelle.ohne"), link: null };
  if (PLAIN.has(spot)) return { label: t(`stelle.${spot}`), link: null };
  const [kind, name = ""] = spot.split(/:(.*)/s);
  if (kind === "wert") return { label: await valueLabel(t, name).catch(() => name), link: linkTo("rechner.html") };
  if (!NAMED.has(kind)) return { label: spot, link: null };
  if (spot === here() && titleHere()) return { label: t("stelle.seite", { titel: titleHere() }), link: location.pathname };
  const entry = await entryOf(idOf(kind, name)).catch(() => null);
  return entry
    ? { label: t(`stelle.${kind}`, { titel: entry.title }), link: linkTo(entry.link) }
    : { label: t(`stelle.${kind}`, { titel: name }), link: null };
}
