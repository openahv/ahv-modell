// Ansicht der Abbildungen einer Seite: Startjahr und Endjahr mit Schnellwahl, die Schalter der
// Vergleichsreihen und die Adresse der Seite. Eine Ansicht gilt für alle Abbildungen der Seite. Sie steht
// im Hash der Adresse (von=…&bis=…&bsv=1), damit sie sich teilen lässt. Diese Datei rechnet nichts: Die
// Jahre kommen aus dem Export des Modells.

import { isTarget } from "./einstellung.js";
import { clear, el, laeufe, t } from "./kern.js";
import { readFlags, readRange, setFlagsIn, setRangeIn, validRange, writeView } from "./zeitreihen.js";

export const SHORT_RANGE = 2070; // Endjahr, mit dem die Abbildungen ohne eigene Wahl beginnen
const NEXT_YEARS = [10, 20, 40]; // Schnellwahl «nächste … Jahre» ab dem Basisjahr

const range = { von: null, bis: null };
// Schalter der Vergleichsreihen: Finanzperspektiven des BSV und Rückrechnung des Modells.
const flags = { bsv: false, rueck: false };
const listeners = new Set();
let controls = 0;

// Erstes Jahr mit amtlichen Ist-Werten und letztes Jahr der Projektion.
export const firstYear = () => laeufe.observed.years[0];
export const lastYear = () => laeufe.model.last_year;
// Erstes und letztes wählbares Jahr und der Zeitraum, mit dem die Abbildungen beginnen.
const limits = () => ({ first: firstYear(), last: lastYear(), standard: { von: laeufe.model.base_year, bis: SHORT_RANGE } });
const valid = (von, bis) => validRange(von, bis, limits());

// Der gewählte Zeitraum. Vor initRange() gilt der Standard.
export function currentRange() {
  return range.von === null ? limits().standard : { ...range };
}

// Ob ein Schalter der Vergleichsreihen ein ist («bsv» oder «rueck»).
export const flag = (name) => flags[name];

const fromAddress = () => ({ range: readRange(location.hash, limits()), flags: readFlags(location.hash, Object.keys(flags)) });

// Setzt oder entfernt Zeitraum und Schalter in den Angaben einer Adresse (für den Rechner, der seine
// Adresse selbst schreibt).
export function rangeQuery(query) {
  return setFlagsIn(setRangeIn(query, currentRange(), limits()), flags);
}

// Schreibt Zeitraum und Schalter in den Hash; andere Angaben dort (Szenario und Regler des Rechners) bleiben.
function writeAddress() {
  history.replaceState(null, "", writeView(location.hash, currentRange(), flags, limits()) || location.pathname + location.search);
}

function notify() {
  for (const listener of listeners) listener(currentRange());
}

// Jede Seite mit Abbildungen ruft das nach start() auf; ein zweiter Aufruf ändert nichts.
export function initRange() {
  if (range.von !== null) return;
  const first = fromAddress();
  Object.assign(range, first.range);
  Object.assign(flags, first.flags);
  addEventListener("hashchange", () => {
    if (isTarget(location.hash)) return; // eine Sprungmarke ändert den Zeitraum nicht
    const next = fromAddress();
    const same = next.range.von === range.von && next.range.bis === range.bis && Object.keys(flags).every((name) => next.flags[name] === flags[name]);
    if (same) return;
    Object.assign(range, next.range);
    Object.assign(flags, next.flags);
    notify();
  });
}

// Schaltet eine Vergleichsreihe für alle Abbildungen der Seite ein oder aus.
export function setFlag(name, on) {
  if (flags[name] === on) return;
  flags[name] = on;
  writeAddress();
  notify();
}

export function setRange(von, bis) {
  if (!valid(von, bis)) return;
  if (von === range.von && bis === range.bis) return;
  Object.assign(range, { von, bis });
  writeAddress();
  notify();
}

export function onRange(listener) {
  listeners.add(listener);
}

// Die drei Knöpfe, die für jede Abbildung gleich sind: bis zum Horizont des BSV, bis 2070 und alles.
function standardChoices() {
  const base = laeufe.model.base_year;
  const to = (id, bis) => ({ id, label: t("zeitraum.bis_jahr", { bis }), name: t("zeitraum.bis_name", { von: base, bis }), von: base, bis });
  return [
    to("bis-bsv", laeufe.model.last_year_of_bsv_comparison),
    to("bis-kurz", SHORT_RANGE),
    { id: "alles", label: t("zeitraum.alles"), name: t("zeitraum.alles_name", { von: firstYear(), bis: lastYear() }), von: firstYear(), bis: lastYear() },
  ];
}

// Die übrigen Zeiträume stehen in einer Auswahl: die nächsten Jahre ab dem Basisjahr.
function nextChoices() {
  const base = laeufe.model.base_year;
  return NEXT_YEARS.filter((years) => base + years <= lastYear()).map((years, position) => ({
    id: `naechste-${years}`,
    label: t(position === 0 ? "zeitraum.naechste_erste" : "zeitraum.naechste", { jahre: years }),
    name: t("zeitraum.naechste_name", { jahre: years, von: base, bis: base + years }),
    von: base,
    bis: base + years,
  }));
}

function yearSelect(label, current, onChange) {
  controls += 1;
  const id = `zeitraum-${controls}`;
  const select = el("select", { id });
  for (let year = firstYear(); year <= lastYear(); year += 1) select.append(el("option", { value: year }, String(year)));
  select.value = String(current);
  select.addEventListener("change", () => onChange(Number(select.value)));
  return { node: el("span", { class: "zeitraum-feld" }, el("label", { for: id }, label), select), select };
}

// Die Steuerung des Zeitraums an einer Abbildung: zwei Auswahlfelder und die Schnellwahl.
// choices(): Schnellwahl mit Inhalt, die zu dieser Abbildung gehört (Jahre aus ihrem Lauf).
// Gibt { node, update } zurück; update() nach jeder Änderung des Zeitraums oder des Laufs.
export function rangeControl(choices = () => []) {
  // Wer das Startjahr hinter das Endjahr legt (oder umgekehrt), schiebt das andere Jahr mit.
  const from = yearSelect(t("zeitraum.von"), currentRange().von, (von) => {
    const { bis } = currentRange();
    setRange(Math.min(von, lastYear() - 1), bis > von ? bis : Math.min(von + 1, lastYear()));
  });
  const to = yearSelect(t("zeitraum.bis"), currentRange().bis, (bis) => {
    const { von } = currentRange();
    setRange(von < bis ? von : Math.max(bis - 1, firstYear()), Math.max(bis, firstYear() + 1));
  });
  const chips = el("div", { class: "schnellwahl", role: "group", "aria-label": t("zeitraum.schnellwahl") });
  const more = el("select", { class: "weitere-zeitraeume", "aria-label": t("zeitraum.weitere") });
  more.addEventListener("change", () => {
    const wanted = more.selectedOptions[0];
    if (wanted && wanted.dataset.von) setRange(Number(wanted.dataset.von), Number(wanted.dataset.bis));
    more.selectedIndex = 0;
  });
  const own = el("details", { class: "zeitraum-eigen" }, el("summary", {}, t("zeitraum.eigene_jahre")), el("fieldset", { class: "zeitraum-jahre" }, el("legend", { class: "nur-vorlesen" }, t("zeitraum.titel")), from.node, to.node));
  const node = el("div", { class: "zeitraum" }, chips, more, own);

  let drawn = ""; // welche Schnellwahl gerade gezeichnet ist (Kennung, Text und Jahre)

  function update() {
    const now = currentRange();
    from.select.value = String(now.von);
    to.select.value = String(now.bis);
    const primary = standardChoices().filter((choice) => valid(choice.von, choice.bis));
    const rest = [...nextChoices(), ...choices()].filter((choice) => valid(choice.von, choice.bis));
    const wanted = JSON.stringify([...primary, ...rest].map((choice) => [choice.id, choice.label, choice.von, choice.bis]));
    if (wanted !== drawn) {
      // Die Knöpfe entstehen nur neu, wenn sich ihre Jahre ändern (anderer Lauf); so bleibt der Fokus.
      const focused = chips.contains(document.activeElement) ? document.activeElement.dataset.wahl : null;
      drawn = wanted;
      clear(chips).append(
        ...primary.map((choice) =>
          el(
            "button",
            { type: "button", class: "wahl", title: choice.name, "aria-label": choice.name, dataset: { wahl: choice.id, von: choice.von, bis: choice.bis }, onclick: () => setRange(choice.von, choice.bis) },
            choice.label,
          ),
        ),
      );
      clear(more).append(el("option", { value: "" }, t("zeitraum.weitere")), ...rest.map((choice) => el("option", { value: choice.id, title: choice.name, dataset: { von: choice.von, bis: choice.bis } }, choice.label)));
      if (focused) chips.querySelector(`[data-wahl="${focused}"]`)?.focus();
    }
    for (const button of chips.children) {
      const pressed = Number(button.dataset.von) === now.von && Number(button.dataset.bis) === now.bis;
      button.setAttribute("aria-pressed", String(pressed));
    }
  }
  update();
  return { node, update };
}
