// «Selbst weiterrechnen»: derselbe Vorschlag im öffentlichen Rechner, mit einem Klick. Der Rechner selbst weiss davon nichts. Die Kennung reist als «?vorschlag=»
// in der Adresse mit, rahmen.js lädt dann diese Datei. Sie sagt, woher die Einstellung kommt, und prüft mit dem Rechner der Seite, ob dieselbe Zahl herauskommt.

import { laeufe } from "../../kern.js";
import { Rechenkern } from "../../rechenkern.js";
import { call } from "../api.js";
import { el, ready } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { runsToCheck, sayNotCompared, showComparison } from "./abgleich.js";
import { settingsOf } from "./weiteradresse.js";
import { leversKnown } from "./worte.js";

// Mit welchem Modell der Link entstand, ändert die Einstellung nicht
const withoutVersion = (hash) => {
  const query = new URLSearchParams(hash.replace(/^#/, ""));
  query.delete("v");
  query.sort();
  return query.toString();
};

/** Der Rechner der Seite, sobald er zum ersten Mal rechnet. Einen zweiten mit 31 MB lädt hier niemand. */
function kernelOfPage() {
  return new Promise((resolve) => {
    const { rechnen } = Rechenkern.prototype;
    Rechenkern.prototype.rechnen = function first(...asked) {
      Rechenkern.prototype.rechnen = rechnen;
      resolve(this);
      return rechnen.apply(this, asked);
    };
  });
}

/** Auf der Seite des Rechners. @param {string} spot aus der Adresse, also vielleicht Unsinn */
export async function start(spot, opened = location.hash) {
  if (!/^[2-9A-HJKMNP-TV-Z]{6}(\/[1-9]\d{0,3})?$/.test(spot)) return;
  const kernel = kernelOfPage(); // sofort, sonst hat er vielleicht schon gerechnet
  await ready();
  const [code, number] = spot.split("/");
  const [t, known, found] = await Promise.all([
    textsOf("vorschlaege"),
    leversKnown(),
    call("GET", `/public/documents/${code}${number ? `?edition=${number}` : ""}`).catch(() => null),
  ]);
  const { settings } = found?.content ?? {};
  if (!settings) return; // Verborgen, gelöscht oder ohne Leitung: Der Rechner geht auch ohne diesen Satz
  // Die Adresse kann jemand geändert und weitergegeben haben. Dann gehört die Einstellung nicht mehr der Person.
  const isSame = withoutVersion(opened) === withoutVersion(settingsOf(known, settings, ""));
  const place = el("div", {});
  document
    .getElementById("rechner")
    .before(
      el(
        "div",
        { class: "hinweis" },
        el(
          "p",
          {},
          t(isSame ? "herkunft.aus" : "herkunft.anders"),
          " ",
          el(
            "a",
            { href: `/vorschlag/${code}/${found.edition}` },
            t("herkunft.titel", { name: found.author.name, titel: found.title, nummer: found.edition }),
          ),
          `. ${t("herkunft.nicht_von_uns")} ${isSame ? t("herkunft.aendern") : ""}`,
        ),
        place,
      ),
    );
  if (!isSame) return;
  const page = await kernel;
  const mine = {};
  for (const [name, scenario, values] of runsToCheck(known, settings)) {
    const answer = await page.nebenbei(scenario, values);
    // Verweigert das Modell ein Szenario, sagt es mit «problems», warum. Ohne sie ist die Rechnung abgebrochen, zum Beispiel weil dem Handy der Speicher
    // fehlt. Das sagt nichts über die abgelegten Zahlen
    if (!answer.ok && !answer.problems) return sayNotCompared(place);
    mine[name] = answer.ok ? { years: { from: laeufe.model.base_year }, yearly: answer.result.yearly } : null;
  }
  if (Object.values(mine).some(Boolean)) await showComparison(place, `${code}/${found.edition}`, mine);
}
