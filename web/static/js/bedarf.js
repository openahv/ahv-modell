// Finanzierungsbedarf: «Damit der Fonds Ende 2050 so viel enthält, wie die AHV in einem Jahr ausgibt, braucht es ab 2030 jedes
// Jahr zusätzlich +0,8 Prozentpunkte Mehrwertsteuer oder +0,6 Prozentpunkte Lohnbeitrag.» Die Zahlen rechnet das Modell (web_export.financing_need):
// ein Lauf mit einem Punkt mehr, linear hochgerechnet. Diese Datei zeigt sie nur.

import { formatNumber } from "./format.js";
import { el, laeufe, openWoher, t } from "./kern.js";

const DEFAULTS = { start: 2030, year: 2050 };
const points = (value) => (value === null || value === undefined ? "–" : `+${formatNumber(value, 2)}`);

// Der Satz zu einer Einstellung (oder zu einem Szenario).
export function needSentence(need, lead = null) {
  if (!need) return el("p", { class: "bedarf-satz" }, t("bedarf.rechnet"));
  const words = { jahr: need.year, ziel: formatNumber(need.target, 0), start: need.start, stand: formatNumber(need.fund_ratio, 0) };
  if (!need.gap) return el("p", { class: "bedarf-satz" }, lead, t("bedarf.keine_luecke", words));
  return el(
    "p",
    { class: "bedarf-satz" },
    lead,
    t("bedarf.satz", words),
    " ",
    el("strong", {}, t("bedarf.mwst", { zahl: points(need.vat_points) })),
    ` ${t("bedarf.oder")} `,
    el("strong", {}, t("bedarf.lohn", { zahl: points(need.contribution_points) })),
    t("bedarf.schluss"),
  );
}

// Die Kennzahl im Rechner: der Satz zur aktuellen Einstellung, «Woher?» und unter «Details» Start- und Zieljahr.
// Änderungen daran gehen über onChange an den Rechner, der neu rechnet.
export function createNeedBox(onChange) {
  const choice = { ...DEFAULTS };
  const sentence = el("div", {});
  let current = null;
  const woher = el("button", { type: "button", class: "link-knopf", onclick: () => current && openWoher("n|bedarf", { need: current }) }, t("grafik.woher"));
  const field = (key, label, low, high) => {
    const input = el("input", { type: "number", min: low, max: high, step: 1, value: choice[key], "aria-label": label });
    input.addEventListener("change", () => {
      const value = Math.round(Number(input.value));
      if (!(value >= low && value <= high)) {
        input.value = choice[key];
        return;
      }
      choice[key] = value;
      if (choice.start > choice.year) choice[key === "start" ? "year" : "start"] = value;
      for (const other of details.querySelectorAll("input")) other.value = choice[other.dataset.key];
      onChange({ ...choice });
    });
    input.dataset.key = key;
    return el("label", { class: "bedarf-feld" }, `${label} `, input);
  };
  const first = laeufe.model.base_year + 1;
  const details = el(
    "details",
    { class: "bedarf-details" },
    el("summary", {}, t("bedarf.details")),
    el("p", { class: "klein" }, t("bedarf.details_text")),
    field("start", t("bedarf.start"), first, laeufe.model.last_year),
    field("year", t("bedarf.ziel"), first, laeufe.model.last_year),
  );
  const node = el("div", { class: "bedarf", "aria-live": "polite" }, el("h3", {}, t("bedarf.titel")), sentence, el("div", { class: "bedarf-zeile" }, woher), details);
  return {
    node,
    choice: () => ({ ...choice }),
    isDefault: () => choice.start === DEFAULTS.start && choice.year === DEFAULTS.year,
    update(need) {
      current = need;
      sentence.replaceChildren(needSentence(need));
      node.classList.toggle("ohne-luecke", Boolean(need && !need.gap));
      woher.hidden = !need;
    },
  };
}

// Auf der Seite «Szenarien»: eine Zeile je Szenario, mit Standardwerten (anderes Start- und Zieljahr: im Rechner).
export function createScenarioNeed() {
  const line = (need, label) =>
    need.gap
      ? [`${label}: `, el("strong", {}, t("bedarf.mwst", { zahl: points(need.vat_points) })), ` ${t("bedarf.oder")} `, el("strong", {}, t("bedarf.lohn", { zahl: points(need.contribution_points) }))]
      : [`${label}: `, t("bedarf.keine_luecke_kurz", { jahr: need.year })];
  const rows = laeufe.model.official.map((id) => el("li", {}, line(laeufe.runs[id].financing_need, t(`lauf.${id}`))));
  const first = laeufe.runs[laeufe.model.official[0]].financing_need;
  return el(
    "div",
    { class: "bedarf" },
    el("p", { class: "bedarf-kopf" }, t("bedarf.szenarien", { jahr: first.year, ziel: formatNumber(first.target, 0), start: first.start })),
    el("ul", { class: "bedarf-liste" }, rows),
    el("p", { class: "klein" }, t("bedarf.szenarien_hinweis"), " ", el("a", { href: `${document.body.dataset.root || ""}rechner.html` }, t("bedarf.zum_rechner"))),
  );
}
