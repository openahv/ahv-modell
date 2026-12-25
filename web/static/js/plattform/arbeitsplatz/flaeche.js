// Die Arbeitsfläche: links stellen, in der Mitte sehen, rechts aufschreiben, warum. Eine Auswahl steuert alle drei. Hier läuft nur zusammen, was in
// stellen.js, fonds.js, einstellen.js und warum.js steht.

import { continuationBox } from "../../abbildungen.js";
import { continuationOf, officialText, settingName, valueText } from "../../beschreibung.js";
import { assumptionKey, settingNumber } from "../../einstellung.js";
import { t as say } from "../../kern.js";
import { createPots } from "../../toepfe.js";
import { announce, clear, el } from "../bausteine.js";
import { currentModel } from "../modell.js";
import { readAnchor } from "./anker.js";
import * as edit from "./bearbeiten.js";
import { openSetting } from "./einstellen.js";
import { showFund } from "./fonds.js";
import { loadLevers } from "./hebel.js";
import { kernelState, onKernel, startKernel } from "./rechenwerk.js";
import { showLevers } from "./stellen.js";

export const WIDE = "(min-width: 72rem)"; // ab hier haben drei Spalten Platz, wie in css/plattform/flaeche.css

/**
 * @param {HTMLElement} host
 * @param {{ t: Function, draft: object, notes: object, isWritable: () => boolean, onSelect: (spot: { step: string | null, lever: string | null }) => void,
 *   onNote: (place: object) => void, onWhy: () => void, onMove: (isMoving: boolean) => void }} setup notes aus zettel.js. onSelect: eine andere Massnahme oder
 *   Annahme ist gewählt. onNote: Jemand will an diesem Ort etwas notieren. onMove: Jemand zieht an einem Regler
 */
export async function openDesk(host, { t, draft, notes, isWritable, onSelect, onNote, onWhy, onMove }) {
  const [levers, model] = await Promise.all([loadLevers(), currentModel()]);
  const { annahmen } = levers;
  const setting = openSetting({ draft, levers, model, isWritable, onDraw, onMove });
  const left = el("div", { class: "w-left" });
  const status = el("div", { class: "w-status", role: "status", hidden: true });
  const progress = el("progress", { max: 1, "aria-hidden": "true" });
  const trouble = el("div", { class: "a-situation", role: "alert", hidden: true });
  const own = el("p", { class: "p-hint w-own", hidden: true });
  const middle = el("div", { class: "w-middle" }, trouble);
  const node = el("div", { class: "w-desk" }, left, middle);
  host.append(node);

  /** Womit der Vorschlag bei einem Regler rechnet. Was nach 2055 gilt, steht auf derselben Karte und gehört dazu: «150’000 (2055), 100’000 (2130)». */
  const inWords = (id) => {
    const { scenario, values } = draft.content.settings;
    const [own, after] = [values[id] ?? null, values[continuationOf(annahmen, id)] ?? null];
    const text = own === null && after === null ? "" : valueText(annahmen, id, own, after);
    return text || officialText(annahmen, id, scenario);
  };
  /** Eigene Annahmen in ganzen Sätzen, wie der Rechner sie beschreibt. Dazu gehört auch, bei welchem Wert die eigene Linie beginnt. */
  const inSentences = (isWanted) => {
    const { scenario, values } = draft.content.settings;
    const chosen = Object.fromEntries(Object.entries(values).filter(([id]) => isWanted(id)));
    return levers
      .describe({ scenario, values: chosen })
      .map(({ text }) => (/[.?!]$/.test(text) ? text : `${text}.`))
      .join(" ");
  };
  const write = (anchor) => onNote({ anchor, label: nameOf(anchor), document: draft.id, seen: valueAt(anchor) });
  const fund = showFund(middle, { t, setting, levers, contentNow: () => draft.content, notesAt: notes.countOf, onNote: write });
  const pots = createPots();
  middle.append(own, pots.node, el("p", { class: "p-hint w-percent" }, t("sehen.prozent")));
  fund.plot.append(status); // Bis die Linie kommt, steht in der Grafik, worauf sie wartet
  const stellen = showLevers(left, { t, draft, setting, levers, notesAt: notes.countOf, onNote: write, onSelect, onWhy });
  // Derselbe Kasten wie unter der Grafik des Rechners. Hier steht er bei jedem Zeitraum da, denn der tiefste Stand bis 2070 hängt immer davon ab.
  const later = continuationBox((id) => {
    const name = levers.nameOf(id);
    return el(
      "button",
      { type: "button", class: "link-knopf", "aria-label": t("sehen.aendern_name", { name }), onclick: () => stellen.open(id) },
      t("sehen.aendern"),
    );
  });
  later.update({ to: levers.runs.model.last_year });
  middle.append(later.node);
  // Quellen und Entscheide gehen in einem neuen Fenster auf, von den Karten, vom Kasten und aus «Woher?». Sonst lädt das Modell nachher wieder.
  const keepDesk = ({ target }) => {
    const link = target.closest?.(".w-desk a[href], #woher a[href]");
    if (link) Object.assign(link, { target: "_blank", rel: "noopener" });
  };
  document.addEventListener("click", keepDesk, true);

  // ---- Zeichnen ----------------------------------------------------------------------------------------------------------------------------------------

  function onDraw(what) {
    if (what === "zug") return stellen.drawOpen();
    if (what === "wirkung") return stellen.drawOpen();
    fund.draw();
    pots.update(setting.state.result);
    if (what === "lauf" && setting.isMoving) return stellen.drawOpen();
    stellen.draw();
    drawTrouble();
    drawOwn();
    if (setting.isCurrent) notes.refresh(); // die Zahlen an einem Jahr der Grafik sind neu
  }
  // Die Begründung und die Seite des Vorschlags rechnen immer mit den Annahmen des Bundes (W-42), die Grafik hier mit der Einstellung, wie sie ist.
  function drawOwn() {
    const { scenario, values } = draft.content.settings;
    const hasOwn = Object.keys(values).some((id) => !levers.isMeasure(id));
    own.hidden = !hasOwn && scenario === "base";
    if (own.hidden) own.textContent = "";
    else own.textContent = hasOwn ? t("sehen.eigene_annahmen") : t("sehen.eigenes_szenario", { szenario: levers.nameOfScenario(scenario) });
  }
  function drawTrouble() {
    const { problem } = setting;
    trouble.hidden = problem === null;
    if (problem === null) return;
    const lines = problem.problems
      ? problem.problems.map((one) => say(`problem.${one.code}`, { ...one, parameter: settingName(annahmen, one.parameter) }))
      : [t("sehen.unbekannter_fehler")];
    lines.push(t(problem.isRestored ? "sehen.wieder_vorher" : "sehen.bleibt"));
    clear(trouble).append(el("b", {}, t("sehen.geht_nicht")), el("span", {}, lines.join(" ")));
  }

  const load = () =>
    startKernel().then(
      (kernel) => kernel !== setting.kernel && setting.use(kernel),
      () => {}, // der Zustand steht in kernelState()
    );
  function drawStatus({ phase, share } = kernelState()) {
    status.hidden = phase === "bereit" || phase === "aus";
    if (status.hidden) return;
    const text = phase === "laedt" ? t("sehen.modell_laedt") : t("sehen.modell_fehlt");
    if (status.dataset.phase !== phase) {
      status.dataset.phase = phase;
      clear(status).append(
        el("span", {}, text),
        phase === "laedt" ? progress : el("button", { type: "button", class: "p-link", onclick: load }, t("sehen.nochmals")),
      );
    }
    progress.value = share;
  }
  // Nach einem Absturz startet ihn vielleicht jemand anderes, zum Beispiel die Rechnung für die Begründung. Auch dann gehört er den Reglern.
  const stopKernel = onKernel((state) => {
    drawStatus(state);
    if (state.phase === "bereit") load();
  });

  // ---- Orte und Namen ------------------------------------------------------------------------------------------------------------------------------------

  /** Wie der Regler oder die Annahme an diesem Ort in der Einstellung heisst. */
  function idOf(anchor) {
    const { kind, name } = readAnchor(anchor);
    return kind === "annahme" ? assumptionKey(name) : name;
  }
  /** Wie ein Ort heisst, zum Beispiel «Referenzalter der Männer» oder «AHV-Fonds, Jahr 2037». */
  function nameOf(anchor) {
    const { kind, name, year } = readAnchor(anchor) ?? {};
    if (kind === "regler") return name in annahmen.parameters ? levers.titleOf(name, setting.isCoupled(name)) : name;
    if (kind === "annahme") return settingName(annahmen, idOf(anchor));
    const groesse = fund.nameOf(name);
    if (kind === "jahr") return t("sehen.ort_jahr", { groesse, jahr: year });
    if (kind === "grafik") return t("sehen.ort_grafik", { groesse });
    return anchor;
  }
  /** Was dort gerade steht. Eine Notiz merkt es sich, damit sie später «damals … , heute …» sagen kann. */
  function valueAt(anchor) {
    const { kind, name, year } = readAnchor(anchor) ?? {};
    if (kind === "regler" && name in annahmen.parameters) return { words: inWords(name) };
    if (kind === "jahr") return fund.valueAt(name, year);
    return null;
  }

  const settingsOf = (step) => step.levers.filter((id) => id in draft.content.settings.values);
  drawStatus();
  load();
  stellen.allow(isWritable());
  onDraw("neu");
  return {
    node,
    setting,
    nameOf,
    valueAt,
    /**
     * Was das Modell zu einem Regler oder einer Annahme weiss.
     * @returns {{ name: string, now: string | null, kind: "unberuehrt" | "frei" | "eigene" | "modell" }} unberuehrt: eine Reform, die noch niemand gestellt hat.
     *   frei: gestellt, aber bei keiner Massnahme. eigene: Die Person rechnet mit einer anderen Annahme als das Modell
     */
    about(ref) {
      const id = idOf(ref);
      const isHere = (one) => levers.cardOf(one) === levers.cardOf(id);
      const isSet = Object.keys(draft.content.settings.values).some(isHere);
      const kind = levers.isMeasure(id) ? (isSet ? "frei" : "unberuehrt") : isSet ? "eigene" : "modell";
      return { name: nameOf(ref), now: kind === "eigene" ? inSentences(isHere) : (valueAt(ref)?.words ?? null), kind };
    },
    /** Was über der rechten Spalte steht, zum Beispiel «Warum so?». */
    get title() {
      const { step, lever } = stellen.selected;
      if (step === null && lever === null) return t("spalte.ziel");
      const kind = step === null ? this.about(lever.includes(":") ? lever : `regler:${lever}`).kind : null;
      return kind === "eigene" || kind === "modell" ? t(`spalte.${kind}`) : t("spalte.warum");
    },
    /** Womit die Person anders rechnet als der Bund, in Sätzen. Null, wenn sie nichts daran geändert hat. */
    describeOwn() {
      const scenario = levers.nameOfScenario(draft.content.settings.scenario);
      const lines = [scenario && t("sehen.mit_szenario", { szenario: scenario }), inSentences((id) => !levers.isMeasure(id))];
      return lines.filter(Boolean).join(" ") || null;
    },
    /** Die Einstellungen einer Massnahme in Worten. */
    describe(step) {
      const { scenario, values } = draft.content.settings;
      const own = Object.fromEntries(settingsOf(step).map((id) => [id, values[id]]));
      const ids = Object.keys(own);
      const pair = ids.find((id) => levers.pairOf(id)?.lead === id && setting.isCoupled(id));
      const lines = ids
        .filter((id) => pair === undefined || id !== levers.partnerOf(pair))
        .map((id) =>
          t("warum.regler_wert", {
            name: levers.titleOf(id, id === pair),
            wert: valueText(annahmen, id, own[id]),
            heute: officialText(annahmen, id, scenario),
          }),
        );
      return lines.join(" ") || null;
    },
    /** Passt der Text einer Massnahme noch zu den Reglern? @returns {{ was: string, now: string } | null} */
    staleOf(step) {
      const { values, scenario } = draft.content.settings;
      const written = step.written_for ?? {};
      const idWith = (lever, value) => levers.idOf({ scenario, values: value === undefined ? {} : { [lever]: value } });
      const isOther = (lever) => {
        if (!(lever in annahmen.parameters)) return false; // diesen Regler gibt es im heutigen Modell nicht mehr
        const [was, now] = [written[lever], values[lever]];
        // Steht nur eine Zahl da, zählt die Zahl. Ab wann sie gilt, hat der Text dann nicht festgehalten.
        if (typeof was === "number" && now !== undefined) return was !== settingNumber(now);
        return idWith(lever, was) !== idWith(lever, now);
      };
      const id = Object.keys(written).find(isOther);
      return id ? { was: valueText(annahmen, id, written[id]), now: inWords(id) } : null;
    },
    moveLever(lever, stepId) {
      const ids = setting.isCoupled(lever) ? [lever, levers.partnerOf(lever)] : [lever];
      let id = null;
      draft.change(({ draft: content }) => {
        id = edit.moveLevers(content, ids, stepId, levers.titleOf);
      });
      if (id === null) announce(t("schreiben.kein_platz"));
      else stellen.select({ step: id, lever });
    },
    /** Der jetzige Stand bleibt als geprüfter Weg stehen. Danach kann die Person zurück und weiter probieren. */
    keepWay(stepId) {
      const { scenario, values } = draft.content.settings;
      const step = draft.content.steps.find(({ id }) => id === stepId);
      let id = null;
      draft.change(({ draft: content }) => {
        id = edit.addWay(content, stepId, { text: this.describe(step) ?? "", settings: { scenario, values } });
      });
      announce(t(id === null ? "schreiben.kein_platz" : "warum.weg_gemerkt"));
      return id;
    },
    /** Zeigt einen Regler, ein Jahr, eine Grafik oder eine Annahme. @returns {boolean} ob es den Ort hier gibt */
    /** Steht die Arbeitsfläche gerade da, oder ist eine andere Ansicht offen? */
    show: setting.show,
    hasYear: (year) => year >= levers.runs.model.base_year && year <= levers.runs.model.last_year,
    goTo(anchor) {
      const { kind, name, year } = readAnchor(anchor) ?? {};
      if (kind === "regler") return stellen.open(name);
      if (kind === "annahme") return stellen.openAssumption(name);
      if (kind === "jahr" || kind === "grafik") {
        fund.showYear(year, name);
        return true;
      }
      return false;
    },
    select: stellen.select,
    get selected() {
      return stellen.selected;
    },
    /** Alle Regler und unsicheren Annahmen für die Suche. Ein Paar ist einer, solange beide zusammen gehen. `text`: wie er sonst noch heisst */
    levers: () => [
      ...[...levers.cards, ...levers.inside]
        .filter((id) => !setting.isCoupled(id) || levers.pairOf(id).lead === id)
        .map((id) => [id, setting.isCoupled(id)])
        .map(([id, both]) => ({ anchor: `regler:${id}`, name: levers.titleOf(id, both), text: levers.wordsOf(id, both), words: inWords(id) })),
      ...annahmen.uncertain.assumptions.map(({ id, title, question }) => ({ anchor: `annahme:${id}`, name: title, words: question })),
    ],
    focusSearch: stellen.focusSearch,
    /** Der Vorschlag hat sich geändert, vielleicht auch die Einstellung darin. */
    follow() {
      setting.sync();
      stellen.allow(isWritable());
      if (!setting.isMoving) stellen.draw();
      fund.draw();
      drawOwn();
    },
    stop() {
      document.removeEventListener("click", keepDesk, true);
      setting.stop();
      stellen.stop();
      fund.stop();
      stopKernel();
    },
  };
}
