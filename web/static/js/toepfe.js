// Die zwei eigenen Töpfe des Rechners: «Kapital pro Geburt» und «Solidaritätsfonds» (Entscheide D-5.2, D-5.3 und D-6.4).
// Unter der Grafik des AHV-Fonds bekommt jeder eingeschaltete Topf eine eigene Grafik mit Kennzahlen, dazu eine Tabelle
// «Wer zahlt was?». Die Zahlen liest das Modell aus dem Lauf (ahv_model.web_pots); diese Datei zeichnet und beschriftet.

import { priceToggle } from "./abbildungen.js";
import { formatNumber, formatQuantity } from "./format.js";
import { figure, ownImageSource } from "./grafik.js";
import { clear, el, formatParameter, laeufe, openWoher, scrollToPart, t, texts, valueAt } from "./kern.js";

const POTS = ["birth_capital", "solidarity_fund"];
const state = { prices: "2025" }; // gilt für beide Töpfe
let current = null; // die Zahlen beider Töpfe im letzten Lauf, für den Satz auf der Karte
const wide = matchMedia("(min-width: 64rem)");

const priced = () => (state.prices === "2025" ? "real" : "nominal");
const unit = () => (state.prices === "2025" ? "chf_million_2025_prices" : "chf_million");
const priceText = () => t(`grafik.toepfe_preise_${state.prices}`);
const money = (amount) => formatQuantity(amount[priced()], unit(), texts);
// Kleine Beträge pro Jahr (Einlagen, Auszahlung) mit zwei Stellen: 0,43 Mrd. Fr.
const small = (million) => t("einheit.chf_million", { zahl: formatNumber(million / 1000, 2) });
const rounded = (value, step) => formatNumber(Math.round(value / step) * step);
const percent = (share) => `${formatNumber(share * 100, 0)} %`;

function tile(title, value, extra) {
  return el("li", { class: "kachel" }, el("p", { class: "kachel-titel" }, title), el("p", { class: "kachel-wert" }, value), extra ? el("p", { class: "kachel-zusatz" }, extra) : null);
}

const paymentTile = (pot) =>
  tile(
    t("toepfe.einlage", { jahr: pot.start_year }),
    small(pot.payment.nominal),
    t("toepfe.einlage_zusatz", { geburten: rounded(pot.births, 100), betrag: formatNumber(pot.per_birth), zahler: t(`toepfe.zahler_${pot.payer}`) }),
  );
// Im Jahr der ersten Auszahlung ist ein Teil des Einbezahlten schon wieder draussen (Solidaritätsfonds); dann steht auch die Auszahlung da.
const stockTile = (pot) =>
  tile(t("toepfe.stand", { jahr: pot.mark_year }), money(pot.stock), pot.payout?.nominal > 0 ? t("toepfe.stand_zusatz_auszahlung", { wert: money(pot.paid_in), auszahlung: money(pot.payout) }) : t("toepfe.stand_zusatz", { wert: money(pot.paid_in) }));

// Wer wie viel der Einlagen im ersten Jahr trägt (Entscheide D-5.2 und D-5.4). Zahlt die AHV, trägt der Bund seinen Anteil über
// den Bundesbeitrag mit, ausser die Einlagen zählen nicht dazu.
function bearers(pot) {
  const { ahv, federal, cantons } = pot.borne;
  const share = (part) => `${formatNumber(part * 100, 1)} %`;
  const words = { jahr: pot.start_year, summe: small(pot.payment.nominal), ahv: small(ahv), bund: small(federal), kantone: small(cantons), anteil_bund: share(pot.federal_share), anteil_rest: share(1 - pot.federal_share) };
  return t(`toepfe.traeger_${pot.payer === "ahv" && federal === 0 ? "ahv_allein" : pot.payer}`, words);
}

// Beginnt die Rente des Topfs vor («_frueh») oder nach («_spaet») dem Rentenalter, sagen die Texte es anders (Entscheid D-5.3).
const timing = (pot) => (pot.payout_shift < 0 ? "_frueh" : pot.payout_shift > 0 ? "_spaet" : "");
const payoutWords = (pot) => ({ jahr: pot.payout_year ?? laeufe.model.last_year, entlastung: pot.relief_year ?? laeufe.model.last_year, jahrgang: pot.start_year, jahre: pot.years_invested, alter: pot.payout_age });

// Die Kennzahlen je Topf: Einlage, Stand im markierten Jahr und was der Topf dann bringt.
const FACTS = {
  birth_capital: (pot) => [
    paymentTile(pot),
    stockTile(pot),
    tile(t(pot.payout_year ? "toepfe.pro_kind" : "toepfe.pro_kind_offen", { jahr: pot.mark_year, alter: pot.payout_age }), t("toepfe.franken", { zahl: rounded(pot.per_child[priced()], 1000) }), t("toepfe.pro_kind_zusatz", { betrag: formatNumber(pot.per_birth), jahrgang: pot.start_year, jahre: pot.years_invested })),
    pot.pension_per_month ? tile(t("toepfe.rente", { jahr: pot.payout_year }), t("toepfe.franken", { zahl: rounded(pot.pension_per_month[priced()], 10) }), t(pot.payout_shift < 0 ? "toepfe.rente_zusatz_frueh" : "toepfe.rente_zusatz", payoutWords(pot))) : null,
  ],
  solidarity_fund: (pot) => [
    paymentTile(pot),
    stockTile(pot),
    pot.payout_year ? tile(t(pot.lasting ? "toepfe.auszahlung" : "toepfe.auszahlung_leer", { jahr: pot.payout_year }), money(pot.payout), pot.lasting ? t("toepfe.auszahlung_zusatz", { ertrag: small(pot.from_return[priced()]), einlagen: small(pot.from_payments[priced()]) }) : pot.empty_year ? t("toepfe.leer", { jahr: pot.empty_year }) : t("toepfe.nie_leer", { jahr: laeufe.model.last_year })) : null,
    pot.payout_year ? tile(t("toepfe.anteil", { jahr: pot.payout_year }), percent(pot.covered), t("toepfe.anteil_zusatz", { bund: money(pot.federal), kantone: money(pot.cantons) })) : null,
  ],
};

const LEADS = {
  birth_capital: (pot) => t(pot.payout_year ? `toepfe.birth_capital.text${timing(pot)}` : "toepfe.birth_capital.text_offen", { ...payoutWords(pot), betrag: formatNumber(pot.per_birth) }),
  solidarity_fund: (pot) => t(!pot.payout_year ? "toepfe.solidarity_fund.text_offen" : pot.lasting ? "toepfe.solidarity_fund.text" : "toepfe.solidarity_fund.text_leer", { betrag: formatNumber(pot.per_birth), jahr: pot.payout_year ?? laeufe.model.last_year, jahre: pot.years_invested }),
};

// Ein Topf: Überschrift mit dem Stand, gleich darunter die Grafik (sie steht so direkt unter jener des AHV-Fonds), dann ein Satz und die
// Kennzahlen. Auf dem Handy ist er zugeklappt, damit die Karten beim Einstellen nicht wegrutschen; der Stand steht auch dann da.
function potBox(name) {
  let result = null;
  let chart = null;
  const headline = el("span", { class: "topf-stand" });
  const lead = el("p", { class: "topf-text" });
  const facts = el("ul", { class: "topf-zahlen" });
  const paidBy = el("p", { class: "topf-text" });
  const host = el("div", {});
  const node = el("details", { class: "topf", open: wide.matches, hidden: true, id: `topf-${name}` }, el("summary", {}, el("span", { class: "topf-name" }, t(`toepfe.${name}.titel`)), " ", headline), host, lead, facts, paidBy);
  const pot = () => result.pots[name];

  const build = () => {
    const now = pot();
    const first = laeufe.model.base_year;
    const layers = now.layers.map((layer, position) => ({ id: `schicht-${position}`, label: t("toepfe.schicht", { von: layer.from, bis: layer.to }), legend: t("toepfe.schicht_lang", { von: layer.from, bis: layer.to }), values: layer[priced()], first, layer: position, cls: `schicht-${position}` }));
    const words = { jahr: now.mark_year, stand: money(now.stock), von: first, bis: laeufe.model.last_year, preise: priceText() };
    return {
      from: first,
      to: laeufe.model.last_year,
      height: wide.matches ? 300 : 250,
      unit: unit(),
      series: [{ id: name, label: t("toepfe.vermoegen"), values: now.fund[priced()], first, cls: "eigen", unnamed: true }, ...layers],
      yearMarks: [{ year: now.mark_year, label: t("toepfe.marke", words) }],
      layerLegend: layers.length ? t("toepfe.schicht_legende") : null,
      reading: t(`toepfe.${name}.lesen${name !== "solidarity_fund" ? "" : !now.payout_year ? "_offen" : now.lasting ? "" : "_leer"}`, words),
      summary: t(`toepfe.${name}.zusammenfassung`, words),
    };
  };

  function draw() {
    const now = pot();
    headline.textContent = t("toepfe.kopf", { jahr: now.mark_year, wert: money(now.stock) });
    lead.textContent = LEADS[name](now);
    clear(facts).append(...FACTS[name](now).filter(Boolean));
    paidBy.textContent = bearers(now);
    if (!node.open) return;
    if (chart) chart.refresh();
    else
      chart = figure(host, {
        id: `topf-${name}`,
        title: () => t(`toepfe.${name}.grafik`),
        subtitle: () => t("toepfe.untertitel", { preise: priceText(), von: laeufe.model.base_year, bis: laeufe.model.last_year }),
        controls: [priceToggle(state, () => redraw())],
        build,
        notes: () => [t("toepfe.rendite", { wert: `${formatNumber(result.pots.real_return[name] * 100, 2)} %` }), ...(name === "birth_capital" ? [t("toepfe.schwelle")] : [])],
        imageSource: ownImageSource,
        woher: () => openWoher(`q|${name}_fund${state.prices === "2025" ? "_2025_prices" : ""}|eigen|${pot().mark_year}`, { run: result }),
      });
  }
  let redraw = () => {};
  node.addEventListener("toggle", () => node.open && !node.hidden && draw());
  return {
    node,
    onPrices: (callback) => {
      redraw = callback;
    },
    update(next) {
      node.hidden = !next?.pots[name];
      if (node.hidden) return; // der letzte Stand bleibt: die verborgene Grafik zeichnet sich beim Ausblenden noch einmal
      result = next;
      draw();
    },
  };
}

// «Wer zahlt was?»: jeder Topf, was er zahlt, woher sein Geld kommt und wen er entlastet. Die Gutschriften stehen dabei, weil
// man sie für einen Topf halten kann; sie stecken in der AHV-Rente (Entscheid C-3.4).
function payerTable(pots) {
  const payer = (pot) => t(`toepfe.zahler_${pot.payer}`);
  const share = federalShare();
  const rows = [
    ["ahv", { anteil: share }],
    ["gutschriften", {}],
    pots.birth_capital ? ["birth_capital", { zahler: payer(pots.birth_capital), ab: pots.birth_capital.payout_year ? t("werzahlt.ab_alter", { alter: pots.birth_capital.payout_age }) : t("werzahlt.ab_spaeter", { jahr: laeufe.model.last_year }) }] : null,
    pots.solidarity_fund ? ["solidarity_fund", { zahler: payer(pots.solidarity_fund) }] : null,
    ["el", {}],
  ].filter(Boolean);
  const head = ["topf", "zahlt", "geld", "entlastet"];
  return el(
    "table",
    { class: "wer-zahlt" },
    el("caption", { class: "nur-vorlesen" }, t("werzahlt.titel")),
    el("thead", {}, el("tr", {}, head.map((name) => el("th", { scope: "col" }, t(`werzahlt.kopf_${name}`))))),
    el("tbody", {}, rows.map(([name, words]) => el("tr", {}, el("th", { scope: "row" }, t(`werzahlt.${name}.topf`)), ["zahlt", "geld", "entlastet"].map((part) => el("td", { dataset: { kopf: t(`werzahlt.kopf_${part}`) } }, t(`werzahlt.${name}.${part}`, words)))))),
  );
}

// Der Anteil des Bundes an den Ausgaben der AHV, wie ihn der Basisfall rechnet.
function federalShare() {
  const run = laeufe.runs.base.yearly;
  const place = run.expenditure.length - 1;
  return `${formatNumber((run.federal_contribution[place] / run.expenditure[place]) * 100, 1)} %`;
}

// Der Bereich unter der Grafik des AHV-Fonds; sichtbar, sobald ein Topf eingeschaltet ist.
export function createPots() {
  const boxes = POTS.map(potBox);
  const table = el("div", {});
  const who = el("details", { class: "topf", open: wide.matches }, el("summary", {}, el("span", { class: "topf-name" }, t("werzahlt.titel"))), table);
  const node = el("section", { class: "toepfe", hidden: true, "aria-label": t("toepfe.titel") }, el("h3", {}, t("toepfe.titel")), el("p", { class: "klein" }, t("toepfe.einleitung")), ...boxes.map((box) => box.node), el("p", { class: "klein" }, t("toepfe.fluessig")), who);
  let last = null;
  const update = (result) => {
    last = result;
    const pots = result?.pots ?? null;
    current = pots;
    node.hidden = !pots || !POTS.some((name) => pots[name]);
    for (const box of boxes) box.update(result);
    if (!node.hidden) clear(table).append(payerTable(pots));
  };
  for (const box of boxes) box.onPrices(() => update(last));
  return { node, update };
}

// --- Die Einlagen in der Rechnung der AHV ---------------------------------------------------------------------------

// Der Satz unter der Grafik des AHV-Fonds: Was die AHV im letzten Jahr des Zeitraums in die Töpfe zahlt, als Teil ihrer Ausgaben.
export function paidByAhv(result, until) {
  const paid = result?.pots.ahv_payments?.real;
  if (!paid) return null;
  const start = laeufe.model.base_year + paid.findIndex((value) => value > 0);
  const year = Math.max(start, until);
  const show = (value) => formatQuantity(value, "chf_million_2025_prices", texts);
  // Der Anteil des Bundes steht dabei, wenn er für alle Einlagen der AHV derselbe ist; sonst nennt ihn nur jeder Topf für sich.
  const shares = new Set(POTS.map((name) => result.pots[name]).filter((pot) => pot?.payer === "ahv").map((pot) => Number(pot.federal_share.toFixed(6))));
  const [share] = shares;
  const federal = shares.size === 1 && share > 0 ? ` ${t("toepfe.ausgabe_bund", { anteil: `${formatNumber(share * 100, 1)} %` })}` : "";
  return el("p", { class: "toepfe-satz" }, `${t("toepfe.ausgabe_satz", { jahr: year, start, ausgaben: show(valueAt(result.yearly.expenditure_2025_prices, year)), einlagen: show(valueAt(paid, year)) })}${federal}`);
}

// Der Zusatz im Infofeld der Grafik in einem Jahr mit Einlagen.
export function paidInYear(result, year, real) {
  const paid = result?.pots.ahv_payments?.[real ? "real" : "nominal"];
  const value = paid ? valueAt(paid, year) : null;
  return value ? t("toepfe.ausgabe_tipp", { einlagen: formatQuantity(value, real ? "chf_million_2025_prices" : "chf_million", texts) }) : null;
}

// Führt von der Karte eines Topfs oder von einem Link («topf=birth_capital») zu seiner Grafik unter dem AHV-Fonds und klappt sie auf. Ohne
// Ergebnis gibt es sie noch nicht.
export function showPot(name) {
  const node = POTS.includes(name) ? document.getElementById(`topf-${name}`) : null;
  if (!node || node.hidden) return;
  node.open = true;
  scrollToPart(node);
  node.querySelector("summary").focus({ preventScroll: true });
}

// --- Die Karte eines Topfs ------------------------------------------------------------------------------------------

const GROUPS = [
  ["einlage", ["start_year", "price_indexed"]],
  ["dauer", ["payout_shift", "payout_after_years"]],
  ["rendite", ["nominal_return", "inflation", "cost_rate"]],
  ["zahler", ["financed_by_ahv", "in_federal_base"]],
  ["auszahlung", ["lasting_payout", "payout_share"]],
];

// Der Satz zur Dauer der Anlage (aus dem letzten Lauf). Kapital pro Geburt: wie viele Jahre, ab welchem Alter und was das für die
// AHV-Rente heisst. Solidaritätsfonds: ab wann er zahlt; er gehört keinem Jahrgang und folgt darum nicht dem Rentenalter.
const DURATIONS = {
  birth_capital: (pot) => t(!pot ? "topfkarte.dauer_wartet" : pot.payout_year ? `topfkarte.dauer${timing(pot)}` : "topfkarte.dauer_offen", pot ? payoutWords(pot) : {}),
  solidarity_fund: (pot) => t(!pot ? "topfkarte.dauer_topf_wartet" : pot.payout_year ? "topfkarte.dauer_topf" : "topfkarte.dauer_topf_offen", pot ? { start: pot.start_year, jahre: pot.years_invested, jahr: pot.payout_year ?? laeufe.model.last_year } : {}),
};

// Was die Karte eines Topfs mehr zeigt als eine andere: wozu der Topf da ist, die Einstellungen in Gruppen, die Dauer der Anlage
// die Rechnung der realen Rendite aus ihren drei Teilen und wer wie viel zahlt (die Ergebnisse rechnet das Modell).
export function potCard(id, { annahmen, shown, realReturn }) {
  const name = id.replace(/_amount$/, "");
  if (!POTS.includes(name)) return null;
  const key = (part) => `${name}_${part}`;
  const formula = el("p", { class: "topf-rechnung", "aria-live": "polite" });
  const duration = el("p", { class: "topf-rechnung", "aria-live": "polite" });
  const paidBy = el("p", { class: "topf-rechnung", "aria-live": "polite" });
  // «Höchstens dieser Anteil der EL» ändert bei dauerhafter Auszahlung nur etwas, wenn der Topf mehr zahlen könnte (Entscheid D-6.4).
  const limit = el("p", { class: "topf-rechnung", "aria-live": "polite" });
  function limitText() {
    const pot = current?.[name];
    if (!pot?.payout_year || !pot.lasting) return t("topfkarte.grenze");
    const words = { jahr: pot.payout_year, anteil: percent(pot.covered) };
    return t(pot.covered < shown(key("payout_share")) - 1e-6 ? "topfkarte.grenze_ohne_wirkung" : "topfkarte.grenze_wirkt", words);
  }
  const rows = {};
  const show = (part) => formatParameter(annahmen.parameters[key(part)], shown(key(part)));
  const jump = el("button", { type: "button", class: "knopf-leise topf-zeigen", hidden: true, onclick: () => showPot(name) }, t("topfkarte.zeigen"));
  return {
    names: Object.fromEntries(GROUPS.flatMap(([, parts]) => parts).map((part) => [key(part), t(`topfkarte.${part}`)])),
    intro: el("div", { class: "topf-einleitung" }, el("p", {}, t(`topfkarte.${name}.wozu`)), el("p", {}, t(`topfkarte.${name}.wer`)), name === "birth_capital" ? el("p", { class: "klein" }, t("topfkarte.birth_capital.grenze")) : null, jump),
    arrange(controls, row) {
      const byKey = Object.fromEntries(controls.map((control) => [control.key, control]));
      const groups = GROUPS.map(([group, parts]) => {
        const nodes = parts.filter((part) => byKey[key(part)]).map((part) => (rows[part] = row(byKey[key(part)])));
        if (!nodes.length) return null;
        return el("div", { class: "topf-gruppe" }, el("h4", {}, t(`topfkarte.gruppe.${group}`)), ...nodes, { rendite: formula, dauer: duration, zahler: paidBy, auszahlung: limit }[group] ?? null);
      });
      return el("div", { class: "karte-einstellungen" }, groups);
    },
    update() {
      jump.hidden = !(shown(id) > 0);
      const real = realReturn(name);
      const words = { nominal: show("nominal_return"), teuerung: show("inflation"), kosten: show("cost_rate") };
      formula.textContent = real === null ? t("topfkarte.rechnung_wartet") : t("topfkarte.rechnung", { ...words, real: `${formatNumber(real * 100, 2)} %` });
      const nothing = Boolean(rows.payout_share) && shown(key("payout_share")) === 0; // der Topf zahlt dann nichts aus
      duration.textContent = nothing ? t("topfkarte.dauer_topf_null") : DURATIONS[name](current?.[name]);
      paidBy.textContent = current?.[name] ? bearers(current[name]) : t("topfkarte.zahler_wartet");
      limit.hidden = !rows.payout_share || shown(key("lasting_payout")) !== 1 || nothing;
      if (!limit.hidden) limit.textContent = limitText();
      if (rows.in_federal_base) rows.in_federal_base.hidden = shown(key("financed_by_ahv")) !== 1;
    },
  };
}
