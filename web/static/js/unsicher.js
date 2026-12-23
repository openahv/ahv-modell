// «Unsichere Annahmen» im Rechner (Entscheid L-3.6): je Annahme eine Karte mit der Frage, dem Wert des Modells und den anderen
// belegten Werten zum Umschalten. Eine andere Annahme ist eine Einstellung wie ein Regler und lässt sich mit jeder Reform verbinden.
// Texte, Quellen und der Fonds mit jeder Annahme allein stehen in daten/unsicher.json; hier wird nichts gerechnet.

import { assumptionKey, isAssumption, unfitting } from "./einstellung.js";
import { formatQuantity, formatSigned } from "./format.js";
import { decisionList, el, scrollToPart, sourceList, t, texts } from "./kern.js";

const YEARS = [2040, 2070]; // die Jahre auf den Knöpfen

const quoted = (names) => names.map((name) => `«${name}»`).join(", ");
const month = (text) => new Date(`${text}-15T12:00:00Z`).toLocaleDateString("de-CH", { month: "long", year: "numeric", timeZone: "UTC" });
const isOn = (values, one) => assumptionKey(one.id) in values;

// Die eingeschalteten anderen Annahmen einer Einstellung: [{ assumption, alternative }], in der Reihenfolge der Seite.
export const switchedOn = (annahmen, values) =>
  annahmen.uncertain.assumptions.filter((one) => isOn(values, one)).map((one) => ({ assumption: one, alternative: one.alternatives.find((other) => other.id === values[assumptionKey(one.id)]) }));

// Beschreiben zwei eingeschaltete Annahmen zum Teil dieselbe Lücke, steht ein Satz dazu: [Text, …].
export function overlapNotes(annahmen, values) {
  const { assumptions, overlaps } = annahmen.uncertain;
  return Object.entries(overlaps).flatMap(([name, text]) => {
    const both = assumptions.filter((one) => one.overlap === name && isOn(values, one));
    return both.length > 1 ? [`${quoted(both.map((one) => one.title))}: ${text}`] : [];
  });
}

// Die Annahme, die den Wert eines Reglers gerade ändert, oder null.
export const assumptionBehind = (annahmen, values, id) => switchedOn(annahmen, values).find(({ alternative }) => alternative.parameters.includes(id))?.assumption ?? null;

// Der AHV-Fonds mit dieser Annahme allein, bei einem anderen Wert mit dem Unterschied zum Modell.
const numbers = (run) =>
  el("span", { class: "annahme-zahlen" }, YEARS.map((year) => el("span", {}, `${t("unsicher.fonds", { jahr: year })} `, el("b", {}, formatQuantity(run.fund_ratio[year], "percent_of_expenditure", texts)), run.effect ? ` (${formatSigned(run.effect[year], 1)})` : "")));

const choice = (head, text, run, onclick) => el("button", { type: "button", class: "annahme-wahl", onclick }, el("strong", {}, head), el("span", {}, text), numbers(run));
const press = (button, on) => button.setAttribute("aria-pressed", String(on));

// ctx: { annahmen, state, set(id, alternative | null), setAll(values), showCard(id) }. Gibt { node, draw(), open() } zurück.
export function createUncertain(ctx) {
  const { annahmen, state } = ctx;
  const { base, assumptions, together } = annahmen.uncertain;

  function card(one) {
    const key = assumptionKey(one.id);
    const heads = one.alternatives.map((other, i) => t(one.alternatives.length > 1 ? "unsicher.andere_nummer" : "unsicher.andere", { nummer: i + 1 }));
    const values = [null, ...one.alternatives.map((other) => other.id)];
    const buttons = [choice(t("unsicher.modell"), one.base_text, base, () => ctx.set(key, null)), ...one.alternatives.map((other, i) => choice(heads[i], other.text, other, () => ctx.set(key, other.id)))];
    const effects = one.alternatives.map((other) => formatSigned(other.effect[YEARS.at(-1)], 1));
    const span = effects.length > 1 ? `${effects.slice(0, -1).join(", ")} ${t("unsicher.oder")} ${effects.at(-1)}` : effects[0];
    const mark = el("span", { class: "karte-zahl" });
    const hint = el("p", { class: "annahme-hinweis", "aria-live": "polite" });
    const sliders = [...new Set(one.alternatives.flatMap((other) => other.parameters))].filter((id) => annahmen.parameters[id]?.slider?.offered);
    const label = (id) => annahmen.parameters[id].label;
    const node = el(
      "details",
      { class: "karte annahme", id: `u-${one.id}` },
      el("summary", { class: "karte-zeile" }, el("span", { class: "karte-name" }, one.title), mark, el("span", { class: "karte-tempo-text" }, t("unsicher.wirkung", { jahr: YEARS.at(-1), werte: span }))),
      el(
        "div",
        { class: "karte-inhalt" },
        el("p", { class: "annahme-frage" }, one.question),
        el("div", { class: "annahme-wahlen", role: "group", "aria-label": one.question }, buttons),
        hint,
        el("h4", {}, t("unsicher.warum")),
        el("p", {}, one.why),
        el("h4", {}, t("unsicher.wer")),
        el("p", {}, t("unsicher.wer_text", { wer: one.who, seit: month(one.open_since) })),
        sliders.length ? el("p", { class: "klein" }, `${t("unsicher.regler")} `, sliders.flatMap((id, i) => [i ? ", " : "", el("button", { type: "button", class: "link-knopf", onclick: () => ctx.showCard(id) }, label(id))])) : null,
        el(
          "details",
          { class: "karte-herkunft" },
          el("summary", {}, t("unsicher.quellen")),
          el("h5", {}, t("unsicher.modell")),
          sourceList(one.sources, annahmen),
          one.alternatives.flatMap((other, i) => [el("h5", {}, heads[i]), sourceList(other.sources, annahmen)]),
          decisionList([one.decision], annahmen),
        ),
      ),
    );
    return {
      node,
      draw() {
        const now = state.values[key] ?? null;
        buttons.forEach((button, place) => press(button, values[place] === now));
        node.classList.toggle("geaendert", now !== null);
        node.hidden = one.base_only && state.scenario !== "base";
        mark.textContent = now === null ? "" : t("unsicher.eingeschaltet");
        const own = now === null ? [] : one.alternatives.find((other) => other.id === now).parameters.filter((id) => id in state.values);
        const twin = now !== null && one.overlap ? overlapNotes(annahmen, state.values).filter((text) => text.includes(`«${one.title}»`)) : [];
        hint.textContent = [...twin, own.length ? t("unsicher.regler_gilt", { namen: quoted(own.map(label)) }) : ""].filter(Boolean).join(" ");
        hint.hidden = !hint.textContent;
      },
    };
  }

  // Alle vorsichtigen oder alle günstigen zugleich: je ein eigener Lauf des Modells, nicht die Summe der einzelnen.
  const chosen = () => Object.fromEntries(Object.entries(state.values).filter(([id]) => isAssumption(id)));
  const same = (values) => JSON.stringify(Object.entries(values).sort()) === JSON.stringify(Object.entries(chosen()).sort());
  const runs = together.map((run) => ({ run, button: choice(run.title, run.text, run, () => ctx.setAll(same(run.values) ? {} : run.values)) }));
  const reset = el("button", { type: "button", class: "link-knopf", onclick: () => ctx.setAll({}) }, t("unsicher.alle_zurueck"));
  const all = el("div", { class: "annahmen-alle" }, el("h3", {}, t("unsicher.alle")), el("div", { class: "annahme-wahlen" }, runs.map(({ button }) => button)));
  const onlyBase = el("p", { class: "gruppen-text" }, t("unsicher.nur_referenz", { namen: quoted(assumptions.filter((one) => one.base_only).map((one) => one.title)) }));

  const cards = assumptions.map((one) => ({ one, ...card(one) }));
  const small = cards.filter(({ one }) => !one.large);
  const node = el(
    "details",
    { class: "reglergruppe annahmen", id: "unsicher" },
    el("summary", {}, `${t("unsicher.titel")} (${assumptions.length})`),
    el("p", { class: "gruppen-text" }, t("unsicher.text"), " ", reset),
    el("p", { class: "gruppen-text klein" }, t("unsicher.zahlen")),
    onlyBase,
    cards.filter(({ one }) => one.large).map((entry) => entry.node),
    small.length ? el("details", { class: "annahmen-kleine" }, el("summary", {}, `${t("unsicher.kleinere")} (${small.length})`), el("p", { class: "gruppen-text" }, t("unsicher.kleinere_text", { jahr: YEARS.at(-1) })), small.map((entry) => entry.node)) : null,
    all,
  );
  return {
    node,
    draw() {
      const isBase = state.scenario === "base";
      reset.hidden = !Object.keys(chosen()).length;
      all.hidden = !isBase;
      onlyBase.hidden = isBase;
      for (const { run, button } of runs) press(button, same(run.values));
      for (const entry of cards) entry.draw();
    },
    // Öffnet den Abschnitt und rollt hin (Sprungmarke «#unsicher») oder zur Karte einer Annahme («#u-pflege»). Gibt zurück, was jetzt im Bild ist.
    open(target = "unsicher") {
      node.open = true;
      const entry = cards.find(({ one }) => `u-${one.id}` === target);
      if (entry) {
        entry.node.closest(".annahmen-kleine")?.setAttribute("open", "");
        entry.node.open = true;
      }
      const part = entry?.node ?? node;
      scrollToPart(part);
      return part;
    },
  };
}

// Mit «tief» oder «hoch» fallen Annahmen weg, die nur zum mittleren Szenario passen: ihre Titel für den Hinweis.
export const droppedTitles = (annahmen, scenario, values) => quoted(annahmen.uncertain.assumptions.filter((one) => unfitting(annahmen, scenario, values).includes(assumptionKey(one.id))).map((one) => one.title));
