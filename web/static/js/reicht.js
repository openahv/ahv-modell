// «Reicht das?» im Rechner: Reicht das Geld im AHV-Fonds mit der Einstellung einer Person, und hält er den Richtwert im
// Gesetz, eine Jahresausgabe (Art. 107 Abs. 3 AHVG)? Dazu der Betrag, der der AHV pro Jahr fehlt. Die Zahlen kommen aus dem
// Lauf; diese Datei wählt nur den Satz.

import { formatNumber, formatQuantity } from "./format.js";
import { el, laeufe, t, texts, valueAt } from "./kern.js";
import { spansBelow } from "./zeitreihen.js";

const GUIDE = 100; // Prozent der Ausgaben eines Jahres
const SOON = 10; // Jahre: so lange darf es dauern, bis der Fonds den Richtwert erreicht und dann hält

// Die Antwort auf der Seite «Fragen» zu «Nur Rentenalter 66, und die ganze Kurve steigt?».
const AGE_LEVERS = ["reference_age_men", "reference_age_women"];
const AGE_ANSWER = "fragen.html#nur-rentenalter-66-und-die-ganze-kurve-steigt-reicht-das";

export function enoughSentence(result, values) {
  if (!result || !Object.keys(values).length) return null;
  const first = laeufe.model.first_projection_year;
  const ratio = result.yearly.fund_ratio.slice(first - laeufe.model.base_year);
  const lowest = ratio.reduce((best, value, i) => (value < ratio[best] ? i : best), 0);
  const words = { ende: laeufe.model.last_year, tief_jahr: first + lowest, tief: `${formatNumber(ratio[lowest], 0)} %` };
  const below = spansBelow({ first, values: ratio }, GUIDE);
  // Zwei Marken (Entscheid D-2.1): das Geld ist aufgebraucht, und schon vorher ist nichts mehr angelegt.
  const { fund_used_up_first: empty, fund_debt_interest_first: borrowing } = result.landmarks;
  const text = () => {
    if (empty !== null) return t(borrowing !== null && borrowing < empty ? "reicht.leer_vorher" : "reicht.leer", { jahr: empty, ab: borrowing });
    if (borrowing !== null) return t("reicht.nichts_angelegt", { ab: borrowing });
    if (!below.length) return t("reicht.ja", words);
    const span = { ...words, von: below[0].von, bis: below.at(-1).bis, ab: below.at(-1).bis + 1 };
    if (span.bis < first + SOON) return t("reicht.bald", span);
    return t(below.length > 1 ? "reicht.knapp_mehrmals" : "reicht.knapp", span);
  };
  const age = AGE_LEVERS.some((id) => id in values);
  return el("p", { class: "reicht" }, el("strong", {}, t("reicht.frage")), " ", text(), age ? [" ", el("a", { href: AGE_ANSWER }, t("reicht.warum_alter"))] : null);
}

// Die Finanzierungslücke in Franken (Ausgaben minus Einnahmen ohne Zinsen, nie unter null) im Start- und im Zieljahr des
// Finanzierungsbedarfs, mit einem Knopf, der die Grafik auf die Lücke umstellt und zurück.
const GAP = "financing_gap_2025_prices";
export function gapSentence(yearly, years, shown, onShow) {
  const gaps = years.map((year) => valueAt(yearly[GAP], year));
  if (!gaps.some((gap) => gap > 0)) return null;
  const small = 50; // Mio. Franken: darunter stünde «0,0 Mrd. Fr.»
  const money = (value) => (value >= small ? formatQuantity(value, "chf_million_2025_prices", texts) : t(value > 0 ? "luecke.fast_nichts" : "luecke.nichts"));
  return el(
    "p",
    { class: "reicht" },
    t("luecke.satz", { von: years[0], a: money(gaps[0]), bis: years[1], b: money(gaps[1]) }),
    " ",
    el("button", { type: "button", class: "link-knopf", onclick: () => onShow(shown === GAP ? "fund_ratio" : GAP) }, t(shown === GAP ? "luecke.zurueck" : "luecke.zeigen")),
  );
}
