// Gemeinsamer Kern aller Seiten: Daten laden, Texte, Bausteine und der Dialog «Woher?».
// Die Seite rechnet nichts: Alle Zahlen kommen aus daten/*.json (Export des Modells) oder aus
// dem Modell selbst, das im Browser läuft (rechenkern.js).

import { MINUS, NBSP, decimalsOf, formatDate, formatNumber, formatQuantity } from "./format.js";
import { originOf } from "./herkunft.js";

export const root = document.body.dataset.root || "";
const cache = new Map();

export function loadJson(name) {
  if (!cache.has(name)) {
    cache.set(
      name,
      fetch(`${root}daten/${name}.json`).then((response) => {
        if (!response.ok) throw new Error(`${name}.json: ${response.status}`);
        return response.json();
      }),
    );
  }
  return cache.get(name);
}

export let texts = {};
export let laeufe = null;
export let stand = null;

// Text des Katalogs; {name} wird durch vars.name ersetzt. Ein fehlender Schlüssel ist ein Fehler.
export function t(key, vars = {}) {
  if (!(key in texts)) throw new Error(`Text «${key}» fehlt im Katalog`);
  const filled = texts[key].replace(/\{([a-z_]+)\}/g, (match, name) => (name in vars ? vars[name] : match));
  return filled.replace(/\.\.(?!\.)/g, "."); // eine Zahl mit «Mrd. Fr.» schliesst den Satz selbst (wie DOUBLE_STOP in web/build.py)
}

// Element bauen. Texte kommen immer als Textknoten hinein, nie als HTML.
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    if (name === "class") node.className = value;
    else if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (name === "dataset") Object.assign(node.dataset, value);
    else node.setAttribute(name, value === true ? "" : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

// Name einer Datei im Repo, als Link darauf nur, wenn das Repo öffentlich ist (seite.json, site.yaml:
// quellcode_oeffentlich); sonst steht der Name ohne Link.
export function repoFile(config, file) {
  const name = el("code", {}, file);
  if (!config.quellcode_oeffentlich) return name;
  return el("a", { href: `${config.repo_url}/blob/main/${file}`, rel: "noopener" }, name);
}

// Name eines Laufs: Szenarien aus dem Textkatalog, zusätzliche Parametersätze mit ihrem «label».
export function runLabel(runId, run = null) {
  if (`lauf.${runId}` in texts) return t(`lauf.${runId}`);
  return run && run.label ? run.label : runId;
}

export function valueAt(values, year) {
  return Array.isArray(values) ? values[year - laeufe.model.base_year] : values;
}

// --- Parameter als Text -------------------------------------------------------------------

// Wie ein Parameter angezeigt wird: Anteile als Prozent, Jahre ohne Tausenderzeichen.
export function parameterDisplay(entry) {
  const isShare = /^(Anteil|Wahrscheinlichkeit)/.test(entry.unit);
  const isYear = entry.unit === "Jahr" || entry.unit === "Jahrgang";
  return { factor: isShare ? 100 : 1, isShare, isYear };
}

// Ein Wert eines Parameters mit so vielen Nachkommastellen, wie er hat (höchstens vier, bei grossen
// Zahlen weniger): 1,4 · 1,42 · 0,408 % · 53’334,9.
export function formatParameter(entry, value, withUnit = true) {
  if (value === null || value === undefined) return t("zahl.kein_wert");
  const display = parameterDisplay(entry);
  if (display.isYear) return String(Math.round(value));
  const shown = Number((value * display.factor).toPrecision(10));
  const limit = Math.abs(shown) >= 1000 ? 1 : Math.abs(shown) >= 100 ? 2 : 4;
  const number = formatNumber(shown, Math.min(decimalsOf(shown), limit));
  if (!withUnit) return number;
  return display.isShare ? `${number}${NBSP}%` : number;
}

// Erstes Modelljahr, in dem das Modell den Zeitpfad eines Parameters liest: das Basisjahr, oder
// später, wenn der Pfad erst später beginnt (er setzt eine amtliche Reihe nach ihrem Horizont fort).
export function pathStart(entry) {
  return Math.max(laeufe.model.base_year, entry.path_start ?? laeufe.model.base_year);
}

// Der Name einer Möglichkeit bei einer Einstellung, die nur 0 oder 1 kennt («AHV», «Bund»); null bei allen anderen.
export function choiceText(id, value) {
  return texts[`wahl.${id}.${value}`] ?? null;
}

// Kurzfassung der Werte eines Parameters in einem Szenario: eine Zahl oder «von … auf …».
export function parameterSummary(entry, scenario = "base") {
  const values = entry.values[scenario] ?? entry.values.base;
  if (!Array.isArray(values)) return formatParameter(entry, values);
  const model = laeufe.model;
  const lastYear = entry.horizon ?? model.last_year;
  const firstYear = pathStart(entry);
  // Ein Wert ohne amtlichen Horizont bleibt am Ende gleich. Dann steht das Jahr da, ab dem er gilt: «1’260 (2025) bis
  // 1’280 (ab 2027)» statt «(2130)», denn die Minimalrente selbst steigt bis 2130 weiter.
  let since = lastYear;
  while (!entry.horizon && since > firstYear && valueAt(values, since - 1) === valueAt(values, lastYear)) since -= 1;
  if (since === firstYear) return formatParameter(entry, valueAt(values, lastYear));
  // Beginnt und endet ein Verlauf gleich, sagt erst sein Gipfel etwas: Der Rentenzuschlag der Übergangsgeneration geht von 0 auf 100 Prozent
  // und wieder auf 0.
  if (valueAt(values, firstYear) === valueAt(values, lastYear)) {
    const away = (year) => Math.abs(valueAt(values, year) - valueAt(values, lastYear));
    let peak = firstYear;
    for (let year = firstYear; year < since; year += 1) if (away(year) > away(peak)) peak = year;
    return t("annahme.pfad_gipfel", { von: formatParameter(entry, valueAt(values, firstYear)), jahr_von: firstYear, gipfel: formatParameter(entry, valueAt(values, peak)), jahr_gipfel: peak, auf: formatParameter(entry, valueAt(values, lastYear)), jahr_auf: since });
  }
  return t(since < lastYear ? "annahme.pfad_ab" : "annahme.pfad", {
    von: formatParameter(entry, valueAt(values, firstYear)),
    jahr_von: firstYear,
    auf: formatParameter(entry, valueAt(values, lastYear)),
    jahr_auf: since,
  });
}

export function artBadge(kind) {
  return el("span", { class: `art art-${kind}` }, t(`art.${kind}`));
}

// Woher ein Wert kommt, in einer Zeile. Amtlich: die Herausgeber seiner Quellen. Annahme oder
// Kalibrierung: zuerst, wer sie festgelegt hat, dann die Quellen, auf die sie sich stützt. Stünde
// nur der Herausgeber da, läse man die Annahme als Annahme dieses Herausgebers (etwa des BSV).
export function originText(entry, annahmen) {
  const names = [...new Set(entry.sources.map((ref) => annahmen.sources[ref.id].publisher))].join(", ");
  if (entry.kind === "official" || !entry.set_by) return names;
  const setBy = t("annahme.festgelegt_kurz", { wer: t(`festgelegt.${entry.set_by}`) });
  return names ? `${setBy}; ${t("annahme.gestuetzt_auf", { quellen: names })}` : setBy;
}

// --- Entscheide und Quellen -----------------------------------------------------------------

export function decisionLink(code, annahmen, short = false) {
  const decision = annahmen.decisions[code];
  const href = `${root}entscheide/${decision.page.replace(/\.md$/, ".html")}#${decision.anchor}`;
  return el("a", { class: short ? "entscheid kurz" : "entscheid", href }, short ? code : `${code} ${decision.title}`);
}

// Nur die Kennung, ohne Link: für die Kopfzeile einer aufklappbaren Zeile. Ein Link darin wäre mit Tastatur und Bildschirmleser schlecht
// erreichbar. Der Link steht in der geöffneten Zeile (decisionList).
export function decisionCode(code, annahmen) {
  return el("span", { class: "entscheid-kennung", title: annahmen.decisions[code].title }, code);
}

export function decisionList(codes, annahmen) {
  if (!codes.length) return el("p", { class: "klein" }, t("woher.kein_entscheid"));
  return el("ul", {}, codes.map((code) => el("li", {}, decisionLink(code, annahmen))));
}

// Eine Quelle mit Herausgeber, Titel, Fundstelle, Stand und Nutzungsbedingungen.
export function sourceBlock(ref, annahmen) {
  const source = annahmen.sources[ref.id];
  return el(
    "div",
    { class: "quelle" },
    el(
      "span",
      { class: "quelle-kopf" },
      `${source.publisher}: `,
      el("a", { href: source.url, rel: "noopener noreferrer" }, source.title),
    ),
    el(
      "span",
      { class: "quelle-zusatz" },
      ref.at ? `${t("quelle.fundstelle")}: ${ref.at}. ` : "",
      `${t("quelle.abgerufen")}: ${formatDate(source.retrieved)}. `,
      source.official ? t("quelle.amtlich") : t("quelle.nicht_amtlich"),
    ),
  );
}

export function sourceList(refs, annahmen) {
  if (!refs.length) return el("p", { class: "klein" }, t("woher.keine_quelle"));
  return el("div", {}, refs.map((ref) => sourceBlock(ref, annahmen)));
}

// Rollt zum Anfang eines Teils im Rechner. Auf dem Handy bleibt die Grafik des AHV-Fonds oben stehen; der Teil beginnt gleich darunter.
export function scrollToPart(node) {
  const figure = document.querySelector(".rechner-grafik");
  const style = figure ? getComputedStyle(figure) : null;
  const spared = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0; // Platz der Kopfzeile, den die Seite schon freihält
  node.style.scrollMarginTop = style?.position === "sticky" ? `${Math.round(parseFloat(style.top) + figure.offsetHeight + 8 - spared)}px` : "";
  node.scrollIntoView({ block: "start" });
}

// --- Dialog «Woher?» ------------------------------------------------------------------------

const LANDMARK_QUANTITY = {
  fund_below_one_expenditure_first: "fund_ratio",
  fund_used_up_first: "fund_excl_iv_debt",
  fund_used_up_last: "fund_excl_iv_debt",
  fund_debt_interest_first: "fund_invested",
  fund_negative_first: "fund",
  fund_negative_last: "fund",
  pay_as_you_go_negative_first: "pay_as_you_go_result",
  solidarity_fund_empty_first: "solidarity_fund_fund",
};

function runCommand(runId, run) {
  return `uv run ahv run --scenario ${run && run.file ? run.file : runId}`;
}

function quantityParts(column, runId, run, annahmen, year) {
  const quantity = laeufe.quantities[column];
  const parts = [];
  const official = laeufe.model.official.includes(runId);
  parts.push(el("h3", {}, t("woher.herkunft")));
  parts.push(
    el(
      "p",
      {},
      runId === "eigen"
        ? t("woher.ergebnis_eigen")
        : t(official ? "woher.ergebnis" : "woher.ergebnis_datei", { lauf: runLabel(runId, run) }),
      " ",
      t("woher.spalte"),
      " ",
      el("code", {}, column),
      ".",
    ),
  );
  // Woher die Annahmen dieses Jahres stammen: amtlich, teils fortgeschrieben oder ganz fortgeschrieben.
  // Nur bei den drei Szenarien: Ein Parametersatz oder eine eigene Einstellung setzt selbst Werte.
  const kind = year === null ? "beobachtet" : originOf(laeufe.model, year);
  if (official && kind !== "beobachtet") {
    const horizons = { jahr: year, bsv: Math.min(...laeufe.model.horizons), bfs: Math.max(...laeufe.model.horizons) };
    parts.push(el("p", { class: `herkunft-jahr zone-text-${kind}` }, t(`woher.zone.${kind}`, horizons)));
  }
  if (year !== null && year > laeufe.model.last_year_of_bsv_comparison) {
    parts.push(el("p", { class: "klein" }, laeufe.model.note_after_bsv_short));
  }
  if (column in laeufe.bandwidth.quantities) {
    const band = laeufe.bandwidth;
    parts.push(
      el("h3", {}, t("woher.band_titel")),
      el("p", {}, t("woher.band", { bis: band.base_year + band.last_horizon })),
      el("p", { class: "klein" }, el("a", { href: `${root}daten/bandbreite.csv` }, t("woher.band_daten"))),
    );
  }
  parts.push(el("h3", {}, t("woher.entscheide")));
  parts.push(decisionList(quantity.decisions, annahmen));
  if (quantity.parameters.length) {
    parts.push(el("h3", {}, t("woher.eingaben")));
    parts.push(
      el(
        "ul",
        {},
        quantity.parameters.map((id) => {
          const entry = annahmen.parameters[id];
          const first = entry.sources[0] ? annahmen.sources[entry.sources[0].id] : null;
          // Nur ein amtlicher Wert trägt den Herausgeber und den Stand seiner Quelle allein.
          const origin =
            entry.kind === "official" && first
              ? `${first.publisher}, ${formatDate(first.retrieved)}`
              : originText(entry, annahmen);
          return el(
            "li",
            {},
            el("a", { href: `${root}annahmen.html#p-${id}` }, entry.label),
            " ",
            artBadge(entry.kind),
            origin ? ` ${origin}` : "",
          );
        }),
      ),
    );
  }
  parts.push(el("h3", {}, t("woher.nachrechnen")));
  const items = [];
  if (runId !== "eigen") {
    items.push(
      el("li", {}, el("a", { href: `${root}daten/lauf-${runId}.csv` }, t("woher.csv")), ` ${t("woher.csv_zusatz")}`),
      el("li", {}, t("woher.befehl"), " ", el("code", {}, runCommand(runId, run))),
    );
  }
  items.push(el("li", {}, el("a", { href: `${root}rechner.html` }, t("woher.rechner"))));
  parts.push(el("ul", {}, items));
  return parts;
}

// Die ungerundete Zahl des Modells in der Schreibweise der Seite: Dezimalkomma, echtes Minus.
function rawNumber(value) {
  return String(value).replace(".", ",").replace("-", MINUS);
}

function woherQuantity(column, runId, year, annahmen, run, value) {
  const quantity = laeufe.quantities[column];
  return [
    el("p", { class: "klein" }, `${t(`groesse.${column}`)} · ${runLabel(runId, run)} · ${year}`),
    el("p", { class: "woher-wert" }, formatQuantity(value, quantity.unit, texts)),
    el("p", { class: "klein" }, t("woher.unrundet"), " ", el("code", {}, rawNumber(value)), ` (${t(`rohwert.${quantity.unit}`)})`),
    ...(["fund_ratio", "expenditure", "expenditure_2025_prices"].includes(column) ? growthParts(run, year) : []),
    ...quantityParts(column, runId, run, annahmen, year),
  ];
}

// Der Finanzierungsbedarf: wie die Zahl entsteht, mit den Werten dieser Einstellung.
function woherNeed(need, annahmen) {
  const codes = laeufe.quantities.financing_gap_vat_points.decisions;
  return [
    el("p", { class: "woher-wert" }, t("bedarf.woher_titel")),
    el("p", {}, t("bedarf.woher_text", { start: need.start, jahr: need.year, ziel: formatNumber(need.target, 0) })),
    el("ul", {}, [
      el("li", {}, t("bedarf.woher_ohne", { jahr: need.year, stand: formatNumber(need.fund_ratio, 1) })),
      el("li", {}, t("bedarf.woher_mwst", { zahl: need.vat_points === null ? "–" : formatNumber(need.vat_points, 2) })),
      el("li", {}, t("bedarf.woher_lohn", { zahl: need.contribution_points === null ? "–" : formatNumber(need.contribution_points, 2) })),
      need.on_top_of.length ? el("li", {}, t("bedarf.woher_obendrauf")) : null,
    ]),
    el("h3", {}, t("woher.entscheide")),
    el("ul", {}, codes.map((code) => el("li", {}, decisionLink(code, annahmen)))),
    el("p", {}, el("a", { href: `${root}methode/d-finanzen.html` }, t("bedarf.woher_methode"))),
  ];
}

function woherLandmark(name, runId, annahmen, run) {
  const year = run.landmarks[name];
  return [
    el("p", { class: "klein" }, `${t(`marke.${name}`)} · ${runLabel(runId, run)}`),
    el("p", { class: "woher-wert" }, year === null ? t("zahl.nie", { jahr: laeufe.model.last_year }) : String(year)),
    el("p", {}, t(`marke.${name}.erklaerung`)),
    ...quantityParts(LANDMARK_QUANTITY[name], runId, run, annahmen, year),
  ];
}

// Der Anfang der eigenen Linie einer Entwicklung (Entscheid Q-2.12, Punkt 6): das Basisjahr mit dem gemessenen Wert und dem
// Wert des Szenarios, als Text. null, wo es keinen Messwert gibt oder beide gleich sind.
export function startInfo(id, annahmen, scenario) {
  const card = annahmen.cards?.[id];
  const entry = annahmen.parameters[id];
  if (!card?.past) return null;
  const year = laeufe.model.base_year;
  const place = card.past.years.indexOf(year);
  if (place < 0) return null;
  const official = valueAt(entry.values[scenario] ?? entry.values.base, year);
  const measured = card.past.values[place];
  if (official === measured) return null;
  const format = (value) => formatNumber(value, Math.abs(value) < 10 ? 2 : Math.abs(value) < 1000 ? 1 : 0);
  return { year, measured: format(measured), official: format(official), name: entry.label };
}

// Was 100 % beim Fonds in einem Jahr heisst: die Ausgaben desselben Jahres (kein fester Betrag). `yearly` ist ein Lauf des
// Modells; für Jahre vor der Projektion gelten die amtlichen Ist-Werte. Gibt null, wenn das Jahr keine Ausgaben hat.
// Mit `growth` (die Ursachen des Wachstums der Ausgaben seit dem Basisjahr, Entscheid C-4.6) sagt der Satz auch, woraus
// das Wachstum besteht: die Rentenanpassung ist in den 100 % enthalten, nicht nur die Zahl der Rentner.
export function hundertProzent(year, yearly, growth = null) {
  const seen = laeufe.observed;
  const place = seen.years.indexOf(year);
  const value = year < laeufe.model.base_year && place >= 0 ? seen.quantities.expenditure.values[place] : yearly?.expenditure?.[year - laeufe.model.base_year];
  if (value === null || value === undefined) return null;
  const text = t("grafik.hundert_prozent", { jahr: year, wert: formatQuantity(value, laeufe.quantities.expenditure.unit, texts) });
  const position = year - laeufe.model.base_year;
  if (!growth || position <= 0 || !(growth.total[position] > 0)) return text;
  const step = stepOfYear(position, yearly, growth);
  const share = (...names) => `${formatNumber((names.reduce((sum, name) => sum + growth[name][position], 0) / growth.total[position]) * 100, 0)} %`;
  const pots = growth.pots[position] ? ` ${t("grafik.hundert_toepfe", { betrag: formatQuantity(growth.pots[position], laeufe.quantities.expenditure.unit, texts, true) })}` : "";
  return `${text}${text.endsWith(".") ? "" : "."} ${t("grafik.hundert_zerlegt", { basis: laeufe.model.base_year, zuwachs: formatQuantity(growth.total[position], laeufe.quantities.expenditure.unit, texts), anteil_anpassung: share("prices", "beyond_prices"), anteil_zahl: share("pensioners"), anteil_dreizehn: share("thirteenth_pension"), anteil_rest: share("mean_pension", "other") })}${pots}${step ? ` ${t(step)}` : ""}`;
}

// Warum die Linie des Fonds in Stufen fällt: Im ersten Jahr der 13. Altersrente und in jedem Jahr, in dem die Renten angepasst
// werden (die Minimalrente ändert sich), wachsen die Ausgaben stärker als in den Jahren dazwischen.
function stepOfYear(position, yearly, growth) {
  if (growth.thirteenth_pension[position] > 0 && !(growth.thirteenth_pension[position - 1] > 0)) return "grafik.stufe_dreizehn";
  return yearly.minimum_pension[position] > yearly.minimum_pension[position - 1] ? "grafik.stufe_anpassung" : "grafik.stufe_ohne";
}

// Die Ursachen des Wachstums der Ausgaben in einem Jahr: Teile für «Woher?» (Entscheid C-4.6). Die Zeile der Töpfe steht nur,
// wenn ein Topf die Ausgaben der AHV ändert.
const GROWTH_CAUSES = [
  ["prices", "woher.wachstum_prices"],
  ["beyond_prices", "woher.wachstum_beyond_prices"],
  ["pensioners", "woher.wachstum_pensioners"],
  ["mean_pension", "woher.wachstum_mean_pension"],
  ["thirteenth_pension", "woher.wachstum_thirteenth_pension"],
  ["other", "woher.wachstum_other"],
  ["pots", "woher.wachstum_pots"],
];

function growthParts(run, year) {
  const growth = run?.growth;
  const position = year - laeufe.model.base_year;
  if (!growth || position <= 0) return [];
  const unit = laeufe.quantities.expenditure.unit;
  const money = (value) => formatQuantity(value, unit, texts, true);
  const total = growth.total[position];
  const shown = (name) => (total > 0 ? ` · ${t("woher.wachstum_anteil", { anteil: `${formatNumber((growth[name][position] / total) * 100, 0)} %` })}` : "");
  return [
    el("h3", {}, t("woher.wachstum_titel")),
    el("p", {}, t("woher.wachstum_text", { basis: laeufe.model.base_year, jahr: year, summe: formatQuantity(run.yearly.expenditure[position], unit, texts), start: formatQuantity(run.yearly.expenditure[0], unit, texts), zuwachs: money(total) })),
    el("ul", {}, GROWTH_CAUSES.filter(([name]) => name !== "pots" || growth.pots[position]).map(([name, key]) => el("li", {}, `${t(key)}: `, el("strong", {}, money(growth[name][position])), shown(name)))),
    el("p", {}, t("woher.wachstum_schluss"), " ", el("a", { href: `${root}methode/c-leistungen.html#sec-ausgabenwachstum` }, t("woher.wachstum_methode"))),
  ];
}

// Ein amtlicher Ist-Wert der Jahre vor der Projektion: der Wert, seine Posten mit Quelle und
// Fundstelle und, wenn er aus zwei Posten gerechnet ist, die Regel dafür.
function woherObserved(column, year, annahmen) {
  const seen = laeufe.observed;
  const entry = seen.quantities[column];
  const place = seen.years.indexOf(year);
  const unit = laeufe.quantities[column].unit;
  const parts = [
    el("p", { class: "klein" }, `${t(`groesse.${column}`)} · ${t("lauf.beobachtet")} · ${year}`),
    el("p", { class: "woher-wert" }, formatQuantity(entry.values[place], unit, texts)),
    el("p", { class: "klein" }, t("woher.unrundet_amtlich"), " ", el("code", {}, rawNumber(entry.values[place])), ` (${t(`rohwert.${unit}`)})`),
    el("h3", {}, t("woher.herkunft")),
    el("p", {}, t(entry.rule ? `woher.regel.${entry.rule}` : "woher.amtlich")),
  ];
  if (entry.accounts) parts.push(el("p", { class: "klein" }, t("woher.rechnungslegung", { fassung: seen.accounting[place] })));
  parts.push(el("h3", {}, t("woher.posten")));
  for (const part of entry.parts) {
    parts.push(el("p", { class: "posten" }, `${part.label}: `, el("code", {}, rawNumber(part.values[place]))), sourceBlock({ id: part.source, at: part.at[place] }, annahmen));
  }
  if (entry.decisions.length) parts.push(el("h3", {}, t("woher.entscheide")), decisionList(entry.decisions, annahmen));
  parts.push(el("h3", {}, t("woher.nachrechnen")), el("ul", {}, el("li", {}, el("a", { href: `${root}daten/beobachtet.csv` }, t("woher.beobachtet_csv")))));
  return parts;
}

// Ein Wert der Rückrechnung: ein Lauf des Modells über die beobachteten Jahre.
function woherBack(column, year, annahmen) {
  const back = laeufe.back_calculation;
  const place = back.years.indexOf(year);
  const unit = laeufe.quantities[column].unit;
  const value = back.yearly[column][place];
  const official = laeufe.observed.quantities[column];
  const parts = [
    el("p", { class: "klein" }, `${t(`groesse.${column}`)} · ${t("lauf.rueckrechnung")} · ${year}`),
    el("p", { class: "woher-wert" }, formatQuantity(value, unit, texts)),
    el("p", { class: "klein" }, t("woher.unrundet"), " ", el("code", {}, rawNumber(value)), ` (${t(`rohwert.${unit}`)})`),
    el("h3", {}, t("woher.herkunft")),
    el("p", {}, t("woher.rueckrechnung", { jahr: back.years[0] }), " ", t("woher.spalte"), " ", el("code", {}, column), "."),
  ];
  if (official) {
    const seen = official.values[laeufe.observed.years.indexOf(year)];
    parts.push(el("p", {}, t("woher.rueckrechnung_amtlich", { jahr: year }), " ", numberButton(formatQuantity(seen, unit, texts), `b|${column}|beobachtet|${year}`)));
  }
  parts.push(el("h3", {}, t("woher.entscheide")), decisionList(back.decisions, annahmen));
  parts.push(
    el("h3", {}, t("woher.nachrechnen")),
    el(
      "ul",
      {},
      el("li", {}, el("a", { href: `${root}daten/rueckrechnung.csv` }, t("woher.rueckrechnung_csv"))),
      el("li", {}, t("woher.befehl"), " ", el("code", {}, `uv run ahv run --scenario ${back.file}`)),
    ),
  );
  return parts;
}

// Ein Wert der Finanzperspektiven des BSV: der geltenden (key: «base», das Referenzszenario) oder einer früheren
// Fassung (key: ihr Jahr), wie veröffentlicht, mit Quelle und Fundstelle.
function woherBsv(column, key, year, annahmen) {
  const bsv = laeufe.bsv;
  const current = key in bsv.scenarios;
  const years = current ? bsv.years : bsv.earlier[key].years;
  const entry = current ? bsv.scenarios[key][column] : bsv.earlier[key].quantities[column];
  const place = years.indexOf(year);
  const unit = laeufe.quantities[column].unit;
  const name = current ? t("lauf.bsv") : t("lauf.bsv_frueher", { jahr: key });
  const parts = [
    el("p", { class: "klein" }, `${t(`groesse.${column}`)} · ${name} · ${year}`),
    el("p", { class: "woher-wert" }, formatQuantity(entry.values[place], unit, texts)),
    el("p", { class: "klein" }, t("woher.unrundet_amtlich"), " ", el("code", {}, rawNumber(entry.values[place])), ` (${t(`rohwert.${unit}`)})`),
    el("h3", {}, t("woher.herkunft")),
    el("p", {}, t(current ? "woher.bsv" : "woher.bsv_frueher")),
  ];
  if (entry.rule) parts.push(el("p", {}, t(`woher.regel.${entry.rule}`)));
  parts.push(el("h3", {}, t("woher.posten")));
  for (const part of entry.parts) {
    parts.push(el("p", { class: "posten" }, `${part.label}: `, el("code", {}, rawNumber(part.values[place]))), sourceBlock({ id: part.source, at: part.at[place] }, annahmen));
  }
  parts.push(el("h3", {}, t("woher.entscheide")), decisionList(entry.decisions, annahmen));
  parts.push(el("h3", {}, t("woher.nachrechnen")), el("ul", {}, el("li", {}, el("a", { href: `${root}daten/bsv.csv` }, t("woher.bsv_csv")))));
  return parts;
}

export function parameterDetails(id, annahmen) {
  const entry = annahmen.parameters[id];
  const parts = [el("p", {}, entry.description)];
  const rows = laeufe.model.official.map((scenario) =>
    el("li", {}, `${runLabel(scenario)}: `, el("strong", {}, parameterSummary(entry, scenario))),
  );
  parts.push(el("h3", {}, t("woher.wert")), el("ul", {}, rows));
  parts.push(el("p", { class: "klein" }, `${t("annahme.einheit")}: ${entry.unit}`));
  parts.push(el("h3", {}, t("woher.art")));
  const kindLine = [artBadge(entry.kind), " ", t(`art.${entry.kind}.erklaerung`)];
  if (entry.set_by) kindLine.push(" ", t("annahme.festgelegt_von", { wer: t(`festgelegt.${entry.set_by}`) }));
  parts.push(el("p", {}, kindLine));
  if (entry.horizon && entry.continued_by) {
    const next = annahmen.parameters[entry.continued_by];
    parts.push(
      el(
        "p",
        { class: "klein" },
        t("annahme.horizont", { jahr: entry.horizon }),
        " ",
        el("a", { href: `${root}annahmen.html#p-${entry.continued_by}` }, next.label),
        ".",
      ),
    );
  }
  parts.push(el("h3", {}, t("woher.quellen")), sourceList(entry.sources, annahmen));
  parts.push(el("h3", {}, t("woher.entscheide")), decisionList(entry.decisions, annahmen));
  parts.push(el("h3", {}, t("woher.begruendung")), el("p", {}, entry.rationale));
  if (entry.no_alternative) parts.push(el("p", { class: "klein" }, `${t("annahme.keine_alternative")}: ${entry.no_alternative}`));
  parts.push(el("h3", {}, t("woher.regler")));
  parts.push(
    el(
      "p",
      {},
      entry.slider?.offered
        ? t("annahme.regler_bereich", {
            min: formatParameter(entry, entry.slider.min),
            max: formatParameter(entry, entry.slider.max),
          })
        : t("annahme.kein_regler"),
      " ",
      entry.slider?.offered ? el("a", { href: `${root}rechner.html#regler=${encodeURIComponent(id)}`, onclick: (event) => event.target.closest("dialog")?.close() }, t("woher.rechner")) : "",
    ),
  );
  parts.push(el("p", { class: "klein" }, t("annahme.name_im_modell"), " ", el("code", {}, id)));
  return parts;
}

// Öffnet «Woher?». spec: «q|Spalte|Lauf|Jahr», «m|Marke|Lauf», «p|Parameter», «b|Spalte|beobachtet|Jahr»
// (amtlicher Ist-Wert), «r|Spalte|rueckrechnung|Jahr» oder «v|Spalte|Szenario oder Fassung|Jahr»
// (Finanzperspektiven des BSV); extra.run und extra.value für Läufe, die nicht in den Dateien stehen
// (eigene Rechnung).
export async function openWoher(spec, extra = {}) {
  const dialog = document.getElementById("woher");
  const body = clear(document.getElementById("woher-inhalt"));
  body.append(el("p", {}, t("seite.laedt")));
  if (!dialog.open) dialog.showModal();
  const annahmen = await loadJson("annahmen");
  const [kind, name, runId, yearText] = spec.split("|");
  let run = extra.run ?? null;
  if (!run && runId && (kind === "q" || kind === "m")) {
    const file = laeufe.model.official.includes(runId) ? laeufe : await loadJson("szenariodateien");
    run = file.runs[runId];
  }
  let parts;
  if (kind === "q") {
    const year = Number(yearText);
    const value = extra.value ?? valueAt(run.yearly[name], year);
    parts = woherQuantity(name, runId, year, annahmen, run, value);
  } else if (kind === "m") {
    parts = woherLandmark(name, runId, annahmen, run);
  } else if (kind === "n") {
    parts = woherNeed(extra.need, annahmen);
  } else if (kind === "b") {
    parts = woherObserved(name, Number(yearText), annahmen);
  } else if (kind === "r") {
    parts = woherBack(name, Number(yearText), annahmen);
  } else if (kind === "v") {
    parts = woherBsv(name, runId, Number(yearText), annahmen);
  } else {
    parts = [el("p", { class: "woher-wert" }, annahmen.parameters[name].label), ...parameterDetails(name, annahmen)];
  }
  clear(body).append(...parts);
  document.getElementById("woher-zu").focus();
}

// Knopf für eine Zahl, die erst im Browser entsteht.
export function numberButton(label, spec, extra) {
  return el(
    "button",
    { type: "button", class: "zahl", title: t("woher.knopf"), dataset: { woher: spec }, onclick: (event) => {
      event.stopPropagation();
      openWoher(spec, extra);
    } },
    label.replace(/ /g, " "),
  );
}

// Jede Seite ruft start() einmal auf.
export async function start() {
  [texts, laeufe, stand] = await Promise.all([loadJson("texte"), loadJson("laeufe"), loadJson("stand")]);
  const dialog = document.getElementById("woher");
  document.getElementById("woher-zu").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("button.zahl[data-woher]");
    if (button && !button.onclick) openWoher(button.dataset.woher);
  });
  return { texts, laeufe, stand };
}
