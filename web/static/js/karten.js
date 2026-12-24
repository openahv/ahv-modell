// Annahmen-Karten des Rechners: je Annahme eine Karte. Zugeklappt eine Zeile (Name, Wert, Tempo, Zeichen), aufgeklappt zuerst der
// Verlauf (gemessen, BFS oder BSV, eigene Linie), darunter jeder Punkt oder jede Stufe zum genauen Einstellen (prognose.js), dann
// was die Einstellung bewirkt und womit andere rechnen. Werte ohne Zeitverlauf haben einen Regler und ein Feld.
// Alle Zahlen kommen aus dem Export des Modells (daten/*.json) oder aus einem Lauf im Browser; die Karte zeichnet
// und stellt ein, sie rechnet keine AHV-Grösse. Das Tempo, das Sie tippen, rechnet das Modell in einen Stützpunkt um.

import { lawText, startsAtMeasured, valueText } from "./beschreibung.js";
import { hasValue, settingId, settingNumber, startFlag } from "./einstellung.js";
import { formatNumber, formatQuantity, formatSigned, parseNumber } from "./format.js";
import { artBadge, choiceText, el, formatParameter, laeufe, openWoher, parameterDetails, parameterDisplay, startInfo, stand, t, texts, valueAt } from "./kern.js";
import { createForecast } from "./prognose.js";
import { potCard } from "./toepfe.js";
import { cardEffect } from "./wirkung.js";
import { currentRange } from "./zeitraum.js";
import { fundYears } from "./zeitreihen.js";

// Zwei Anteile, die zusammen 100 % ergeben: Der Regler stellt den ersten ein, der zweite ist sein Rest (Mischindex: Löhne und
// Preise). Beide lassen sich eintippen; der andere passt sich an.
const COMPLEMENTS = { pension_index_wage_weight: { first: "karte.anteil_loehne", second: "karte.anteil_preise" } };

// Ein kurzer Hinweis auf der Karte (Schlüssel im Textkatalog), wo eine Zahl ohne ihn schwer zu lesen ist.
const CARD_NOTES = {
  pension_index_wage_weight: "karte.hinweis.pension_index_wage_weight",
  emigration: "karte.hinweis.emigration",
  reference_age_men: "karte.hinweis.reference_age",
  reference_age_women: "karte.hinweis.reference_age",
  vat_demography_point_ahv_share: "karte.hinweis.vat_demography_point_ahv_share",
};

// Die Karten, auf denen steht, dass die Obergrenze der Auswanderung greift (Entscheid A-1.9).
const MIGRATION = new Set(["immigration", "emigration"]);

// Was der Regler bedeutet, in zwei, drei Sätzen zuoberst auf der Karte, wo der Name allein nicht reicht.
const CARD_MEANINGS = {
  contribution_rate_employee: "karte.heisst.contribution_rate_employee",
  contribution_rate_employer: "karte.heisst.contribution_rate_employer",
  total_fertility_rate: "karte.heisst.total_fertility_rate",
  pension_index_wage_weight: "karte.heisst.pension_index_wage_weight",
  full_pension_contribution_years: "karte.heisst.full_pension_contribution_years",
  contribution_years_earlier: "karte.heisst.contribution_years_earlier",
  credit_effect_factor: "karte.heisst.credit_effect_factor",
  couple_pension_cap_factor: "karte.heisst.couple_pension_cap_factor",
  structural_factor_men: "karte.heisst.structural_factor",
  structural_factor_women: "karte.heisst.structural_factor",
  reference_age_pass_through: "karte.heisst.reference_age_pass_through",
  reference_age_pass_through_labour: "karte.heisst.reference_age_pass_through_labour",
};

// Zwei Regler für je eine Hälfte: Wer «ein halbes Lohnprozent mehr» will und nur den einen stellt, bekommt die halbe Wirkung. Unter der
// Einstellung steht darum, was die andere Seite zahlt, und ein Knopf überträgt den Wert.
export const PARTNERS = { contribution_rate_employee: "contribution_rate_employer", contribution_rate_employer: "contribution_rate_employee" };
const PARTNER_TEXTS = {
  contribution_rate_employee: ["karte.partner.contribution_rate_employee", "karte.partner_knopf.contribution_rate_employee"],
  contribution_rate_employer: ["karte.partner.contribution_rate_employer", "karte.partner_knopf.contribution_rate_employer"],
};

// Rendite und Schuldzins (Entscheide D-2.4 und D-2.5): Der Hinweis nennt das erste Jahr, in dem das Modell Schuldzins statt
// Rendite rechnet, also ab wann die eine Annahme aufhört und die andere beginnt; der zweite Schlüssel gilt, wenn es keines gibt.
const FUND_NOTES = {
  fund_real_return: ["karte.hinweis.fund_real_return", "karte.hinweis.fund_real_return_nie"],
  fund_debt_real_interest: ["karte.hinweis.fund_debt_real_interest", "karte.hinweis.fund_debt_real_interest_nie"],
};

// Die Karten einer Seite. ctx: { annahmen, state, change(id, setting|null, live), settle(), scenarioValue(id), paceSupport(card, perYear),
// ready() }. «live» heisst: Der Regler ist noch in Bewegung; settle() rechnet danach alles fertig.
export function createCards(ctx) {
  const { annahmen, state } = ctx;
  const supportYear = (id) => annahmen.parameters[id].slider.support_year;
  const isLaw = (id) => annahmen.parameters[id].slider.reform;
  const cardOf = (id) => annahmen.cards?.[id] ?? null;
  // «raw» ist, was die Person eingestellt hat, auch der Schalter «Start beim Messwert» allein; «own» nur, was einen Wert des Reglers hat.
  const raw = (id) => state.values[id];
  const own = (id) => (hasValue(raw(id)) ? raw(id) : undefined);
  const startOn = (id) => startsAtMeasured(raw(id));
  const shown = (id) => (own(id) === undefined ? ctx.scenarioValue(id) : settingNumber(own(id)));
  const scenarioAt = (id, scenario, year) => {
    const entry = annahmen.parameters[id];
    return valueAt(entry.values[scenario] ?? entry.values.base, year);
  };

  // Eine Zahl eintippen oder mit dem Regler einstellen: Regler und Feld sind verbunden.
  function valueControl(id, entry, onSet, extra = null, idSuffix = "") {
    const { min, max, step } = entry.slider;
    const display = parameterDisplay(entry);
    const inputId = `regler-${id}${idSuffix}`;
    const range = el("input", { type: "range", id: inputId, min, max, step, "aria-label": entry.label });
    const field = el("input", { type: "text", inputmode: "decimal", autocomplete: "off", "aria-label": t("rechner.regler_eingabe", { name: entry.label }) });
    const message = el("p", { class: "regler-stand", "aria-live": "polite" });
    range.addEventListener("input", () => onSet(Number(range.value)));
    field.addEventListener("change", () => {
      const value = Number((parseNumber(field.value) / display.factor).toPrecision(12));
      if (!Number.isFinite(value) || value < min || value > max) {
        field.setAttribute("aria-invalid", "true");
        message.textContent = t(Number.isFinite(value) ? "problem.outside_range" : "problem.not_a_number", { parameter: entry.label, min: formatParameter(entry, min), max: formatParameter(entry, max) });
        return;
      }
      message.textContent = "";
      onSet(value);
    });
    const node = el(
      "div",
      { class: "karte-wert" },
      el("div", { class: "regler-zeile" }, range, el("span", { class: "regler-feld" }, field, display.isShare ? "%" : "")),
      el("div", { class: "regler-skala", "aria-hidden": "true" }, el("span", {}, formatParameter(entry, min)), el("span", {}, formatParameter(entry, max))),
      extra,
      message,
    );
    return {
      node,
      show(value) {
        range.value = value;
        if (document.activeElement !== field) field.value = formatParameter(entry, value, false);
        field.removeAttribute("aria-invalid");
      },
    };
  }

  // Eine Einstellung mit zwei oder drei Möglichkeiten (0, 1 und 2): Knöpfe mit Namen statt eines Reglers.
  function choiceControl(id, entry, onSet) {
    const choices = [1, 0, 2].filter((value) => choiceText(id, value) !== null);
    const buttons = choices.map((value) => el("button", { type: "button", class: "wahl", onclick: () => onSet(value) }, choiceText(id, value)));
    return {
      node: el("div", { class: "schnellwahl", role: "group", "aria-label": entry.label }, buttons),
      show: (value) => buttons.forEach((button, place) => button.setAttribute("aria-pressed", String(value === choices[place]))),
    };
  }
  const settingControl = (id, entry, onSet, suffix) => (choiceText(id, 0) === null ? valueControl(id, entry, onSet, null, suffix) : choiceControl(id, entry, onSet));

  // Gemessener Wert und Wert des Referenzszenarios im Basisjahr, für den Satz zuoberst auf einer Karte.
  function meaningWords(id) {
    const info = startInfo(id, annahmen, "base");
    return info ? { jahr: info.year, gemessen: info.measured, amtlich: info.official, szenario: t("lauf.base") } : {};
  }

  // Tempo einer Entwicklung in der Einheit der Seite (zum Beispiel Wochen pro Jahr), aus dem Lauf des Modells.
  function paceText(id, per) {
    const display = cardOf(id)?.pace_display;
    if (!display || per === null || per === undefined) return null;
    const pace = per * display.factor;
    if (Math.abs(pace) < 0.5 / 10 ** display.decimals) return t("karte.tempo_gleich"); // «0,0000 Kinder pro Frau und Jahr» sagt niemandem etwas
    return `${formatSigned(pace, display.decimals)} ${t(`karte.einheit.${display.unit}`)}`;
  }

  function currentPace(id) {
    const run = state.result?.cards?.[id] ?? laeufe.runs[state.scenario].cards?.[id];
    return run?.pace?.[0]?.per_year ?? null;
  }

  // --- Eine Karte ---------------------------------------------------------------------------

  function build(id) {
    const entry = annahmen.parameters[id];
    const follow = entry.continued_by && annahmen.parameters[entry.continued_by].slider?.offered ? entry.continued_by : null;
    const kind = isLaw(id) ? "law" : supportYear(id) ? (cardOf(id) ? "development" : "rate") : "plain";
    const complement = COMPLEMENTS[id] ?? null;
    const forecast = kind === "plain" ? null : createForecast({ ...ctx, complement }, id);
    const summary = el("summary", { class: "karte-zeile" });
    const picks = forecast?.picks ?? el("div", { class: "schnellwahl", role: "group", "aria-label": t("karte.schnellwahl") });
    const classification = el("p", { class: "regler-stand" });
    const startNote = el("p", { class: "klein karte-start" });
    // Der Schalter «Ab dem Messwert beginnen» (Entscheid Q-2.12, Punkt 6): eine eigene Einstellung der Karte, in beide Richtungen.
    const startBox = el("input", { type: "checkbox" });
    const startLabel = el("span", {});
    const startSwitch = el("label", { class: "haken karte-schalter" }, startBox, startLabel);
    startBox.addEventListener("change", () => {
      const current = raw(id);
      if (hasValue(current)) {
        const next = { ...current };
        if (startBox.checked) delete next.from_measured;
        else next.from_measured = false;
        ctx.change(id, next);
      } else ctx.change(id, startBox.checked ? { from_measured: true } : null);
    });
    // Obergrenze der Auswanderung (Entscheid A-1.9): Das Modell sagt, ab wann weniger Personen auswandern als eingestellt.
    const limitNote = MIGRATION.has(id) ? el("p", { class: "klein karte-hinweis", role: "status", hidden: true }) : null;
    const effectBox = el("div", { class: "karte-wirkung", hidden: true });
    const noEffect = ctx.withoutEffect.has(id) ? el("p", { class: "regler-hinweis" }, t("rechner.regler_ohne_wirkung", { szenario: t("lauf.base") })) : null;
    const reset = el("button", { type: "button", class: "link-knopf" }, t("rechner.regler_zurueck"));
    const lever = ctx.settings?.[id] ?? null;
    reset.addEventListener("click", () => {
      ctx.change(id, null);
      if (follow) ctx.change(follow, null);
      for (const key of lever?.parameters ?? []) ctx.change(key, null);
    });

    // Werte ohne Zeitverlauf: ein Regler mit Feld oder zwei Knöpfe.
    const setValue = (value) => ctx.change(id, value === ctx.scenarioValue(id) ? null : value);
    const primary = forecast ? null : settingControl(id, entry, setValue, "");
    // Hebel (Entscheide D-5.1, D-6.4): der Betrag ist der Regler der Karte, die übrigen Einstellungen stehen darunter.
    const settingControls = (lever?.parameters ?? []).map((key) => ({
      key,
      control: settingControl(key, annahmen.parameters[key], (value) => ctx.change(key, value === ctx.scenarioValue(key) ? null : value), `-${id}`),
    }));
    // Die zwei Töpfe (toepfe.js): Gruppen der Einstellungen, die Rechnung der Rendite und wer was zahlt.
    const pot = lever ? potCard(id, { annahmen, shown, realReturn: ctx.realReturn }) : null;
    const partner = PARTNERS[id] ?? null;
    const partnerBox = partner ? el("p", { class: "annahme-hinweis karte-partner", role: "status", hidden: true }) : null;
    let partnerWords = "";
    function drawPartner() {
      const [here, there] = [own(id), own(partner)];
      const same = settingId("", { wert: here }) === settingId("", { wert: there });
      const other = there === undefined ? lawText(annahmen, partner, state.scenario) : valueText(annahmen, partner, there);
      const [sentence, button] = PARTNER_TEXTS[id];
      const words = here === undefined ? "" : same ? t("karte.partner_gleich") : t(sentence, { wert: other });
      if (words === partnerWords) return; // sonst tauschte ein neues Ergebnis den Knopf unter dem Klick aus
      partnerWords = words;
      partnerBox.hidden = !words;
      const copy = () => {
        ctx.change(partner, structuredClone(own(id)));
        summary.focus({ preventScroll: true }); // Der Knopf ist danach weg, mit der Tastatur geht es bei dieser Karte weiter.
      };
      partnerBox.replaceChildren(words, ...(words && !same ? [" ", el("button", { type: "button", class: "knopf-leise", onclick: copy }, t(button))] : []));
    }
    const cardNote = CARD_NOTES[id] || FUND_NOTES[id] ? el("p", { class: "klein karte-hinweis" }, CARD_NOTES[id] ? t(CARD_NOTES[id]) : "") : null;
    // Eine unsichere Annahme (unsicher.js) kann den Wert dieser Karte ändern, solange hier nichts eingestellt ist.
    const behindNote = el("p", { class: "annahme-hinweis", hidden: true });
    const settingRow = ({ key, control }) => el("div", { class: "karte-einstellung", dataset: { einstellung: key } }, el("span", { class: "klein" }, pot?.names[key] ?? annahmen.parameters[key].label), control.node);
    const settingsBox = !lever ? null : pot ? pot.arrange(settingControls, settingRow) : el("div", { class: "karte-einstellungen" }, el("h4", {}, t("karte.einstellungen")), ...settingControls.map(settingRow));
    const rest = (value) => Number((1 - value).toPrecision(12));
    const mixText = (value) => t("karte.mischung", { erster: t(complement.first), zweiter: t(complement.second), a: formatParameter(entry, value), b: formatParameter(entry, rest(value)) });

    const tempo = kind === "development" ? el("input", { type: "text", inputmode: "decimal", autocomplete: "off", class: "karte-tempo", "aria-label": t("karte.tempo_eingabe", { name: entry.label }) }) : null;
    // Unter dem Feld steht, was an der Eingabe nicht gilt. Im Feld steht nach der Eingabe das Tempo, mit dem gerechnet wird.
    const paceNote = tempo ? el("p", { class: "regler-stand", "aria-live": "polite" }) : null;
    let paceTyped = false; // jemand tippt gerade
    let paceWaits = null; // { result }: Das Feld wartet auf das Ergebnis nach diesem
    let paceSaid = null; // die Einstellung, zu der der Satz unter dem Feld gehört
    const sayPace = (text) => {
      paceNote.textContent = text;
      paceSaid = text ? JSON.stringify(raw(id) ?? null) : null;
    };
    function showPace() {
      const per = currentPace(id);
      const { factor, decimals } = cardOf(id).pace_display;
      tempo.value = per === null ? "" : formatNumber(per * factor, decimals);
    }
    tempo?.addEventListener("input", () => {
      paceTyped = true;
    });
    tempo?.addEventListener("change", async () => {
      paceTyped = false;
      const per = parseNumber(tempo.value) / cardOf(id).pace_display.factor;
      sayPace(Number.isFinite(per) ? "" : t("karte.tempo_keine_zahl"));
      if (!Number.isFinite(per) || !ctx.ready()) return showPace();
      // Rechnet das Modell gerade, kommt der Wert später. Wer inzwischen diese Karte oder das Szenario verstellt hat, behält das.
      const now = () => JSON.stringify([state.scenario, raw(id) ?? null]);
      const before = now();
      paceWaits = { result: state.result };
      const support = await ctx.paceSupport(id, per, raw(id) ?? null);
      if (support !== null && before === now()) {
        const { min, max } = entry.slider;
        const wanted = Number(support.toFixed(2));
        const used = Math.min(max, Math.max(min, wanted));
        const words = { jahr: supportYear(id), min: formatParameter(entry, min), max: formatParameter(entry, max), wert: formatParameter(entry, used) };
        forecast.setHorizon(used);
        sayPace(used === wanted ? "" : t("karte.tempo_bereich", words));
      }
      if (before !== now()) return; // Das neue Tempo kommt mit dem Ergebnis.
      paceWaits = null;
      showPace();
    });

    function drawPicks() {
      if (forecast) return;
      picks.hidden = !lever;
      if (!lever) return;
      const choices = [[0, t("karte.hebel_aus")], [lever.suggestion, t("karte.hebel_vorschlag", { wert: formatParameter(entry, lever.suggestion) })]].map(([value, label]) =>
        el("button", { type: "button", class: "wahl", "aria-pressed": String(shown(id) === value), onclick: () => setValue(value) }, label),
      );
      picks.replaceChildren(...choices);
    }

    // Der Wert in der zugeklappten Zeile: alle Punkte oder Stufen der Person, sonst der Wert des Szenarios.
    // behind: Eine unsichere Annahme ändert den Wert. Dann steht da, womit der letzte Lauf rechnet, oder nichts, wenn er es nicht nennt.
    function headline(behind) {
      const rest = follow ? (own(follow) ?? null) : null;
      if (own(id) !== undefined || rest) return complement && typeof own(id) === "number" ? mixText(own(id)) : valueText(annahmen, id, own(id) ?? null, rest);
      const year = supportYear(id);
      if (behind !== null) {
        const used = year ? (state.result?.rates?.[id] ?? state.result?.cards?.[id]?.values)?.[year - laeufe.model.base_year] : undefined;
        return used === undefined || used === null ? "" : `${year}: ${formatParameter(entry, used)}`;
      }
      const base = ctx.scenarioValue(id);
      if (year) return `${year}: ${formatParameter(entry, base)}`;
      if (complement) return mixText(base);
      return kind === "law" ? lawText(annahmen, id, state.scenario) : (choiceText(id, base) ?? formatParameter(entry, base));
    }

    function draw() {
      const changed = raw(id) !== undefined || (follow && own(follow) !== undefined) || settingControls.some(({ key }) => own(key) !== undefined);
      const pace = kind === "development" ? paceText(id, currentPace(id)) : null;
      const behind = own(id) === undefined ? (ctx.behind?.(id) ?? (follow ? ctx.behind?.(follow) : null) ?? null) : null;
      behindNote.hidden = behind === null;
      behindNote.textContent = behind === null ? "" : t("unsicher.karte", { titel: behind });
      summary.replaceChildren(
        el("span", { class: "karte-name" }, entry.label),
        el("span", { class: "karte-zahl" }, headline(behind)),
        pace ? el("span", { class: "karte-tempo-text" }, pace) : "",
        changed ? el("span", { class: "karte-zeichen", title: t("karte.geaendert") }, "●") : "",
        behind === null ? "" : el("span", { class: "karte-tempo-text" }, t("unsicher.eingeschaltet")),
      );
      card.classList.toggle("geaendert", changed);
      reset.hidden = !changed;
      primary?.show(shown(id));
      for (const { key, control } of settingControls) control.show(shown(key));
      pot?.update();
      if (paceWaits && state.result !== paceWaits.result) paceWaits = null;
      if (tempo && !paceWaits && !(paceTyped && document.activeElement === tempo)) showPace();
      if (tempo) tempo.disabled = !ctx.ready();
      if (paceSaid !== null && paceSaid !== JSON.stringify(raw(id) ?? null)) sayPace(""); // inzwischen steht etwas anderes da
      showStart();
      startNote.textContent = startText();
      if (limitNote) {
        const from = changed || own(id) !== undefined ? (state.result?.emigration_limited_from ?? null) : null;
        limitNote.hidden = from === null;
        limitNote.textContent = from === null ? "" : t("karte.auswanderung_grenze", { jahr: from, faktor: formatNumber(ctx.scenarioValue("emigration_rate_limit"), 1) });
      }
      drawEffect(changed);
      if (FUND_NOTES[id]) cardNote.textContent = fundNote();
      if (partner) drawPartner();
      drawPicks();
      if (card.open) forecast?.draw();
      classification.textContent = classify();
    }

    function fundNote() {
      const first = (state.result ?? laeufe.runs[state.scenario]).landmarks.fund_debt_interest_first;
      const other = annahmen.parameters.fund_debt_real_interest.label;
      return t(FUND_NOTES[id][first === null ? 1 : 0], { jahr: first, ende: laeufe.model.last_year, karte: other });
    }

    // Der Schalter: sichtbar, wo es einen Messwert gibt, der vom Szenario abweicht.
    function showStart() {
      const info = kind === "development" ? startInfo(id, annahmen, state.scenario) : null;
      startSwitch.hidden = !info;
      if (!info) return;
      startLabel.textContent = t("karte.start_schalter", { jahr: info.year, gemessen: info.measured, szenario: info.official });
      startBox.checked = startOn(id);
    }

    // Der amtliche Pfad beginnt im Basisjahr oft anders als die Messung. Der Schalter sagt, wo die eigene Linie beginnt
    // (Entscheid Q-2.12, Punkt 6): beim Messwert (die Voreinstellung bei einem Stützpunkt) oder beim Pfad des Szenarios.
    function startText() {
      const info = kind === "development" ? startInfo(id, annahmen, state.scenario) : null;
      if (!info) return "";
      const words = { jahr: info.year, amtlich: info.official, gemessen: info.measured, horizont: entry.horizon, ende: laeufe.model.last_year, szenario: t(`lauf.${state.scenario}`) };
      const mine = own(id) !== undefined;
      let key;
      if (raw(id) === undefined && !(follow && own(follow) !== undefined)) key = "karte.start_amtlich";
      else if (startOn(id)) key = mine ? "karte.start_eigen" : "karte.start_nur_messwert";
      else key = mine ? "karte.start_ohne" : "karte.start_langfrist";
      return t(key, words);
    }

    // Wirkung dieser Einstellung allein (Entscheid L-3.5): das Modell rechnet jeden Hebel einzeln gegen das Ausgangsszenario, den
    // Schalter «Start beim Messwert» als eigenen Hebel. Zuerst ein Satz, die Tabellen darunter zum Aufklappen.
    let effectOpen = false;
    function drawEffect(changed) {
      effectBox.hidden = !changed;
      if (!changed) return;
      const effects = ctx.effects?.();
      const real = ctx.effectReal();
      const lever = ctx.effectOf?.(id) ?? null;
      const startLever = ctx.effectOf?.(`${id}:measured_start`) ?? null;
      const title = el("h4", {}, t("wirkung.karte_titel"));
      const parts = [[t("wirkung.karte_wert"), lever], [t("wirkung.karte_start"), startLever]].filter(([, one]) => one?.effect);
      if (!parts.length) {
        const unavailable = (lever && !lever.effect) || (startLever && !startLever.effect);
        effectBox.replaceChildren(title, el("p", { class: "klein" }, t(unavailable ? "wirkung.karte_keine" : ctx.effectsPending?.() ? "wirkung.gerechnet" : "wirkung.fehler")));
        return;
      }
      const several = parts.length > 1;
      const tables = parts.flatMap(([name, one]) => [several ? el("h5", {}, name) : "", ...cardEffect(effects, one, real, ctx.effectYears(one.since))]);
      const details = el("details", { open: effectOpen }, el("summary", {}, t("wirkung.karte_zahlen")), el("p", { class: "klein" }, t("wirkung.karte_hinweis", { szenario: t(`lauf.${state.scenario}`), preise: t(real ? "wirkung.preise_real" : "wirkung.preise_nominal") })), ...tables);
      details.addEventListener("toggle", () => {
        effectOpen = details.open;
      });
      effectBox.replaceChildren(title, ...parts.map(([name, one]) => el("p", {}, several ? el("span", { class: "klein" }, name, el("br")) : "", emptyText(effects, one), " ", levelText(effects, one))), details);
    }

    // Einordnung: innerhalb oder ausserhalb der Spanne der Szenarien; mehrere Punkte nennt der Satz mit dem ersten, der herausragt.
    function classify() {
      if (!supportYear(id) || !forecast) return "";
      const early = forecast.points().filter((point) => point.year <= entry.horizon);
      if (!early.length) return "";
      const place = ({ year, level }) => {
        const [low, high] = [scenarioAt(id, "low", year), scenarioAt(id, "high", year)];
        return { year, low, high, inside: level >= Math.min(low, high) && level <= Math.max(low, high) };
      };
      const seen = early.map(place);
      const { year, low, high, inside } = seen.find((one) => !one.inside) ?? seen.at(-1);
      return t(low === high ? "karte.ohne_spanne" : inside ? "karte.innerhalb" : "karte.ausserhalb", { jahr: year, wert: formatParameter(entry, low), tief: formatParameter(entry, low), hoch: formatParameter(entry, high) });
    }

    const details = el(
      "details",
      { class: "karte-herkunft" },
      el("summary", {}, t("karte.herkunft")),
      el("div", { class: "karte-herkunft-inhalt" }),
    );
    details.addEventListener("toggle", () => {
      const body = details.querySelector(".karte-herkunft-inhalt");
      if (details.open && !body.firstChild) body.append(...parameterDetails(id, annahmen), el("p", { class: "klein karte-stand" }, t("karte.stand", { stand: stand.sources_until, version: stand.version })));
    });

    // Wo die Linie beginnt und wie schnell sie sich bewegt, steht zugeklappt; offen, wo es gestellt ist.
    const finerParts = [
      kind === "development" ? startSwitch : null,
      kind === "development" ? startNote : null,
      tempo ? el("label", { class: "karte-tempo-feld" }, el("span", {}, t("karte.tempo")), tempo, el("span", { class: "klein" }, t(`karte.einheit.${cardOf(id).pace_display.unit}`))) : null,
      paceNote,
    ].filter(Boolean);
    const finer = finerParts.length ? el("details", { class: "karte-genauer" }, el("summary", {}, t("karte.genauer")), ...finerParts) : null;

    // Wer eine Karte öffnet, sieht zuerst den Verlauf und stellt ihn gleich darunter ein; dann, was es bewirkt.
    const card = el(
      "details",
      { class: "karte", id: `r-${id}`, dataset: { art: kind } },
      summary,
      el(
        "div",
        { class: "karte-inhalt" },
        behindNote,
        pot?.intro ?? null,
        CARD_MEANINGS[id] ? el("p", { class: "karte-heisst" }, t(CARD_MEANINGS[id], meaningWords(id))) : null,
        picks,
        forecast?.chart ?? null,
        forecast?.editor ?? el("div", { class: "karte-steuerung" }, primary.node, settingsBox),
        partnerBox,
        noEffect,
        classification,
        cardNote,
        limitNote,
        effectBox,
        forecast?.views ?? null,
        finer,
        el("div", { class: "regler-werkzeuge" }, reset, " ", el("button", { type: "button", class: "link-knopf", onclick: () => openWoher(`p|${id}`) }, t("grafik.woher"))),
        details,
      ),
    );
    if (finer && startFlag(raw(id)) !== undefined) finer.open = true;
    card.addEventListener("toggle", () => card.open && forecast?.draw());
    return { node: card, draw };
  }

  // Wann das Geld im Fonds mit dieser Einstellung allein aufgebraucht ist, gegenüber dem Ausgangsszenario. Die Jahre kommen vom Modell.
  function emptyText(effects, lever) {
    if (!effects.quantity.startsWith("fund") || !lever.landmarks) return "";
    const [own, plain] = [fundYears(lever), fundYears(effects.reference)];
    const words = { jahr: own.empty, basis: plain.empty, ende: laeufe.model.last_year, ab: own.idle };
    const idle = own.idle === null ? "" : ` ${t("wirkung.nichts_angelegt", words)}`;
    if (own.empty === null) return own.idle !== null ? t("wirkung.aufgebraucht_nie_ganz", words) : t(plain.gone === null ? "wirkung.aufgebraucht_beide_nie" : plain.empty === null ? "wirkung.aufgebraucht_nie" : "wirkung.aufgebraucht_nie_statt", words);
    if (own.empty === plain.empty) return `${t("wirkung.aufgebraucht_gleich", words)}${idle}`;
    return `${t(plain.empty === null ? "wirkung.aufgebraucht_neu" : "wirkung.aufgebraucht_statt", words)}${idle}`;
  }

  // Wo die Grösse der Grafik am Ende des gezeigten Zeitraums steht, mit dieser Einstellung allein und ohne sie.
  function levelText(effects, lever) {
    const year = Math.max(currentRange().bis, laeufe.model.first_projection_year);
    const place = effects.years.indexOf(year);
    const unit = laeufe.quantities[effects.quantity].unit;
    const value = (level) => formatQuantity(level[place], unit, texts);
    if (lever.level[place] === null) return "";
    const words = { groesse: t(`groesse.${effects.quantity}`).replace(/ \(.*\)$/, ""), jahr: year, mit: value(lever.level), ohne: value(effects.reference.level) };
    return t(effects.quantity === "fund_ratio" ? "wirkung.stand_fonds" : "wirkung.stand_groesse", words);
  }

  return { build };
}

export { artBadge };
