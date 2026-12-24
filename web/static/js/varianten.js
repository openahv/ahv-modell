// «Meine Varianten» im Rechner: Die Person speichert ihre Einstellungen unter einem Namen, holt sie wieder, vergleicht sie in der
// Grafik und stellt sie auf der Seite «Vorstellen» vor. Die Varianten liegen im Speicher des Browsers (speicher.js); was jede Variante
// ergibt, rechnet das Modell. Diese Datei zeigt nur an.

import { describeSettings, idOfSetting, valueText } from "./beschreibung.js";
import { pointsOf, stagesOf } from "./einstellung.js";
import { formatQuantity } from "./format.js";
import { clear, el, formatParameter, laeufe, root, stand, t, texts, valueAt } from "./kern.js";
import { calm } from "./ruhe.js";
import { addSolution, changeSolution, copySolution, draft, fileOf, forgetEverything, hasSetting, moveSolution, onSolutions, openedBy, readFile, readResult, removeSolution, resultKey, sameAs, settingKey, shareHash, showSolution, solution, solutions, storageWorks, takeSolutions, writeDraft, writeResult } from "./speicher.js";
import { SHORT_RANGE } from "./zeitraum.js";
import { fundYears } from "./zeitreihen.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const ACTIVE = "openahv.aktiv"; // welche Variante offen ist und mit welcher Einstellung, bleibt beim Neuladen des Tabs erhalten

// Die Klasse der Farbe einer Variante, dieselbe im Rechner und auf der Seite «Vorstellen».
export const colourClass = (one) => (one.colour === null || one.colour === undefined ? "variante-grau" : `variante-${one.colour}`);

// Ein Name aus den Einstellungen: «Referenzalter der Männer 66 → 67, Mehrwertsteuer für die AHV 2,4 und 1 weitere».
export function suggestName(annahmen, values, scenario) {
  const short = (id) => {
    const entry = annahmen.parameters[id];
    const levels = entry.slider.support_year ? pointsOf(values[id], entry.slider.support_year).map((point) => point.level) : stagesOf(values[id], laeufe.model.first_projection_year).map((stage) => stage.value);
    return levels.length > 1 ? `${formatParameter(entry, levels[0])} → ${formatParameter(entry, levels.at(-1))}` : valueText(annahmen, id, values[id]).replace(/ .*$/, "");
  };
  const names = describeSettings(annahmen, values, scenario).filter((one) => !one.start).map(({ id, short: shield }) => shield ?? `${annahmen.parameters[id].label.replace(/ \(.*\)$/, "")} ${short(id)}`);
  if (!names.length) return t(`lauf.${scenario}`);
  return names.length > 2 ? t("variante.name_weitere", { namen: names.slice(0, 2).join(", "), zahl: names.length - 2 }) : names.join(", ");
}

// Eine kleine Linie des Fonds bis 2070: die Variante und, blass, der Weg ohne sie.
export function sparkline(result, one, width = 86, height = 38) {
  const count = SHORT_RANGE - laeufe.model.base_year + 1;
  const own = result.yearly.fund_ratio.slice(0, count);
  const plain = laeufe.runs[one.scenario].yearly.fund_ratio.slice(0, count);
  const values = [...own, ...plain, 0, 100];
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const x = (place) => 1 + (place / (count - 1)) * (width - 2);
  const y = (value) => 2 + ((high - value) / (high - low)) * (height - 4);
  const line = (list) => list.map((value, place) => `${place ? "L" : "M"}${x(place).toFixed(1)},${y(value).toFixed(1)}`).join("");
  const svg = document.createElementNS(SVG_NS, "svg");
  for (const [name, value] of Object.entries({ viewBox: `0 0 ${width} ${height}`, width, height, class: "funken", "aria-hidden": "true" })) svg.setAttribute(name, value);
  const add = (tag, attributes) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    svg.append(node);
  };
  add("line", { class: "g-null", x1: 0, x2: width, y1: y(0), y2: y(0) });
  add("path", { class: "g-linie f-referenz blass", d: line(plain) });
  add("path", { class: `g-linie f-${colourClass(one)}`, d: line(own) });
  return svg;
}

// Die Kernzahlen einer Karte: vorne, wann das Geld im Fonds aufgebraucht ist, darunter der Stand 2070. Ab wann schon nichts mehr
// angelegt ist, steht in einer eigenen Zeile (Entscheid D-2.1).
function factsOf(result, one) {
  const { empty, idle, gone } = fundYears(result);
  const head = empty !== null ? t("variante.aufgebraucht", { jahr: empty }) : t(gone === null ? "variante.nie_aufgebraucht" : "variante.nie_ganz");
  const level = formatQuantity(valueAt(result.yearly.fund_ratio, SHORT_RANGE), "percent_of_expenditure", texts);
  return [
    el("span", { class: "variante-bild" }, sparkline(result, one), el("span", { class: `variante-zahlen${empty === null && gone !== null ? " frei" : ""}` }, el("strong", {}, head), el("span", {}, t("variante.stand", { jahr: SHORT_RANGE, wert: level })))),
    idle === null ? null : el("span", { class: "variante-angelegt" }, t("variante.nichts_angelegt", { ab: idle })),
  ];
}

// ctx: { annahmen, state, load(scenario, values), clear(), kern(): Rechenkern oder null, changed(): die Grafik neu zeichnen,
// read(hash): { scenario, values } aus der Adresse eines Beispiels, prepared(scenario, values): das vorgerechnete Ergebnis oder null }
export function createSolutions(ctx) {
  const { annahmen, state } = ctx;
  const results = new Map(); // Schlüssel -> Ergebnis des Laufs
  const failed = new Set();
  const left = opened(); // womit dieser Tab vor dem Neuladen dastand
  let active = null;
  let borrowed = false; // die Einstellung kommt aus einem Link, und die Person hat sie noch nicht verändert
  let renaming = null;
  let undo = null; // { name, back() } nach dem Löschen
  let working = false;

  const here = () => idOfSetting(annahmen, state.scenario, state.values);
  function opened() {
    try {
      const { id = null, setting = null } = JSON.parse(sessionStorage.getItem(ACTIVE)) ?? {};
      return { id, setting };
    } catch {
      return { id: null, setting: null };
    }
  }
  function setActive(id) {
    active = id;
    try {
      if (id) sessionStorage.setItem(ACTIVE, JSON.stringify({ id, setting: here() }));
      else sessionStorage.removeItem(ACTIVE);
    } catch {
      // ohne Speicher gilt es bis zum Neuladen
    }
  }

  const keyOf = (one) => resultKey(stand, one.scenario, one.values);
  const resultOf = (one) => results.get(keyOf(one)) ?? null;
  const hasSettings = () => Object.keys(state.values).length > 0;
  const isSame = (one) => one && hasSetting(one, state.scenario, state.values);
  const current = () => solution(active);

  // --- Ergebnisse: aus dem Speicher oder vorgerechnet, sonst rechnet das Modell sie nacheinander -----------------

  async function fill() {
    if (working) return;
    working = true;
    const missing = () => solutions().find((one) => !results.has(keyOf(one)) && !failed.has(keyOf(one)));
    const asked = new Set(); // ohne Modell und ohne gespeichertes Ergebnis: später noch einmal
    for (let one = missing(); one && !asked.has(keyOf(one)); one = missing()) {
      const key = keyOf(one);
      let result = (await readResult(key)) ?? (await ctx.prepared(one.scenario, one.values));
      if (!result && ctx.kern()) {
        const answer = await ctx.kern().nebenbei(one.scenario, one.values);
        if (answer.ok) {
          result = answer.result;
          writeResult(key, result);
        } else failed.add(key);
      }
      if (result) results.set(key, result);
      else asked.add(key);
      drawList();
      ctx.changed();
    }
    working = false;
  }

  // --- Speichern: die Zeile über dem Ergebnis --------------------------------------------------------------------------

  // Das Ergebnis auf dem Bildschirm gehört nur dann zur Variante, wenn es mit genau dieser Einstellung gerechnet ist. Wer speichert,
  // bevor das Modell fertig ist, bekommt sein Ergebnis von fill().
  function keepResult(one) {
    const shown = state.result;
    if (!shown || settingKey(shown.based_on, shown.values) !== settingKey(one.scenario, one.values)) return;
    results.set(keyOf(one), shown);
    writeResult(keyOf(one), shown);
  }

  const bar = el("div", { class: "variante-zeile" });
  const field = el("input", { type: "text", maxlength: 120, autocomplete: "off", "aria-label": t("variante.name") });
  field.addEventListener("keydown", (event) => {
    if (event.key === "Enter") saveNew();
  });

  function saveNew() {
    const one = addSolution({ name: field.value.trim() || field.placeholder, scenario: state.scenario, values: state.values, version: stand.version });
    field.value = "";
    keepResult(one);
    setActive(one.id);
    drawAll();
    list.scrollLeft = list.scrollWidth; // die neue Karte steht am Ende der Zeile
    ctx.changed();
    return one;
  }
  function saveChanged() {
    changeSolution(active, { scenario: state.scenario, values: state.values, version: stand.version });
    writeDraft(state.scenario, {});
    keepResult(current());
    drawAll();
    ctx.changed();
  }

  // Der Vorschlag für den Namen: jener des Beispiels, wenn genau seine Einstellung dasteht, sonst einer aus den Einstellungen.
  const examples = () => [...document.querySelectorAll(".fragen-knoepfe a")].map((link) => ({ name: link.textContent.trim(), ...ctx.read(link.hash) }));
  const proposedName = () => examples().find((one) => idOfSetting(annahmen, one.scenario, one.values) === here())?.name ?? suggestName(annahmen, state.values, state.scenario);

  // Der Weg zur Seite «Vorstellen»: Wer noch nichts gespeichert hat, stellt die offene Einstellung vor.
  const presentLink = (cls) =>
    el(
      "a",
      {
        class: cls,
        href: `${root}vorstellen.html`,
        target: "_blank",
        rel: "noopener",
        onclick: () => {
          if (hasSettings() && !solutions().length) saveNew();
        },
      },
      t("variante.vorstellen"),
    );

  function drawBar() {
    const one = current();
    bar.hidden = !hasSettings() && !one;
    if (bar.hidden) return;
    const button = (text, onclick, cls = "knopf-leise") => el("button", { type: "button", class: cls, onclick }, text);
    if (!one) {
      field.placeholder = proposedName();
      const typing = document.activeElement === field;
      bar.replaceChildren(field, button(t("variante.speichern"), saveNew, "knopf klein"));
      if (typing) field.focus();
      return;
    }
    const name = el("strong", { class: `variante-name ${colourClass(one)}` }, one.name);
    if (isSame(one)) bar.replaceChildren(name, el("span", { class: "klein" }, t("variante.gespeichert")), button(t("variante.kopieren"), () => copyAndOpen(one)), button(t("variante.neu"), ctx.clear), presentLink("knopf-leise"));
    else bar.replaceChildren(name, el("span", { class: "klein" }, t("variante.geaendert")), button(t("variante.sichern"), saveChanged, "knopf klein"), button(t("variante.als_neue"), saveNew), button(t("variante.verwerfen"), () => ctx.load(one.scenario, one.values)));
    if (!isSame(one)) field.placeholder = proposedName();
  }

  // --- Die Liste ---------------------------------------------------------------------------------------------------------

  const list = el("ul", { class: "varianten-liste" });
  const message = el("p", { class: "klein varianten-meldung", role: "status" });
  const count = el("span", { class: "varianten-zahl" });
  // Eine Zeile zum Schieben oder alle Karten untereinander; der Knopf erscheint, sobald nicht alle in die Zeile passen.
  const more = el("button", { type: "button", class: "link-knopf varianten-mehr", hidden: true, onclick: () => showAll(!list.classList.contains("alle")) });
  function showAll(on) {
    list.classList.toggle("alle", on);
    more.textContent = t(on ? "variante.weniger_zeigen" : "variante.alle_zeigen");
    more.setAttribute("aria-expanded", String(on));
    more.hidden = !on && list.scrollWidth <= list.clientWidth + 1;
  }
  new ResizeObserver(() => showAll(list.classList.contains("alle"))).observe(list);
  const head = el("div", { class: "varianten-knoepfe" });
  const lead = el("p", { class: "klein" });
  const strip = el("section", { class: "varianten", "aria-labelledby": "varianten-titel" }, el("div", { class: "varianten-kopf" }, el("h2", { id: "varianten-titel" }, t("variante.titel"), " ", count, " ", more), lead, head), message, list);
  const file = el("input", { type: "file", accept: "application/json,.json", hidden: true });
  file.addEventListener("change", async () => {
    const content = file.files[0] ? readFile(await file.files[0].text(), annahmen) : null;
    file.value = "";
    if (!content) {
      message.textContent = t("variante.datei_falsch");
      return;
    }
    const taken = takeSolutions(content.varianten);
    message.textContent = [t("variante.datei_geladen", { zahl: taken }), content.dropped ? t("variante.weggelassen", { zahl: content.dropped }) : ""].filter(Boolean).join(" ");
    fill();
  });

  function open(one) {
    setActive(one.id);
    ctx.load(one.scenario, one.values);
  }
  function copyAndOpen(one) {
    const copy = copySolution(one.id, t("variante.kopie", { name: one.name }));
    if (copy) open(copy);
  }

  async function copyLink(one) {
    const address = `${location.origin}${location.pathname.replace(/[^/]*$/, "")}vorstellen.html#${await shareHash([one])}`;
    try {
      await navigator.clipboard.writeText(address);
      message.textContent = t("variante.link_kopiert", { name: one.name });
    } catch {
      message.textContent = t("rechner.link_manuell", { link: address });
    }
  }

  function saveFile() {
    const address = URL.createObjectURL(new Blob([fileOf(solutions())], { type: "application/json" }));
    const link = el("a", { href: address, download: t("variante.dateiname") });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(address), 1000);
  }

  // An einem Gerät, das auch andere benützen: alles weg, ohne Rückgängig. Darum fragt die Seite nach.
  function forget() {
    if (!confirm(t("variante.alle_loeschen_frage", { zahl: solutions().length }))) return;
    undo = null;
    setActive(null);
    results.clear();
    forgetEverything();
    drawAll();
    ctx.changed();
  }

  function menu(one, place, all) {
    const item = (text, onclick, disabled = false) => el("li", {}, el("button", { type: "button", disabled, onclick: () => {
      node.open = false;
      onclick();
    } }, text));
    const node = el(
      "details",
      { class: "variante-menue" },
      el("summary", { dataset: { fokus: `${one.id}-menue` }, "aria-label": t("variante.menue", { name: one.name }), title: t("variante.menue", { name: one.name }) }, "⋯"),
      el(
        "ul",
        {},
        item(t("variante.umbenennen"), () => {
          renaming = one.id;
          drawList();
        }),
        item(t("variante.kopieren"), () => copyAndOpen(one)),
        item(t("variante.link"), () => copyLink(one)),
        item(t("variante.nach_links"), () => moveSolution(one.id, -1), place === 0),
        item(t("variante.nach_rechts"), () => moveSolution(one.id, 1), place === all.length - 1),
        item(t("variante.loeschen"), () => {
          const back = removeSolution(one.id);
          undo = { name: one.name, back };
          if (active === one.id) setActive(null);
          drawAll();
          ctx.changed();
        }),
      ),
    );
    node.addEventListener("toggle", () => {
      if (node.open) for (const other of list.querySelectorAll(".variante-menue[open]")) if (other !== node) other.open = false;
    });
    return node;
  }

  function nameField(one) {
    const input = el("input", { type: "text", maxlength: 120, value: one.name, "aria-label": t("variante.name") });
    const finish = (keep) => {
      if (renaming !== one.id) return;
      renaming = null;
      if (keep && input.value.trim()) changeSolution(one.id, { name: input.value.trim() });
      drawAll();
      ctx.changed();
    };
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") finish(true);
      else if (event.key === "Escape") finish(false);
    });
    input.addEventListener("blur", () => finish(true));
    input.addEventListener("focus", () => input.select()); // Wer umbenennt, schreibt meist einen ganz neuen Namen.
    return input;
  }

  function entry(one, place, all) {
    const result = resultOf(one);
    const isOpen = active === one.id;
    const facts = result ? factsOf(result, one) : [el("span", { class: "variante-bild" }, el("span", { class: "variante-zahlen" }, el("span", {}, t(failed.has(keyOf(one)) ? "variante.geht_nicht" : "variante.rechnet"))))];
    const box = el("input", { type: "checkbox", checked: one.shown, dataset: { fokus: `${one.id}-haken` } });
    box.addEventListener("change", () => {
      showSolution(one.id, box.checked);
      ctx.changed();
    });
    return el(
      "li",
      { class: `variante ${colourClass(one)}${isOpen ? " offen" : ""}` },
      renaming === one.id
        ? nameField(one)
        : el("button", { type: "button", class: "variante-oeffnen", dataset: { fokus: `${one.id}-oeffnen` }, "aria-current": isOpen ? "true" : null, title: [one.name, ...describeSettings(annahmen, one.values, one.scenario).map(({ text }) => text)].join("\n"), onclick: () => open(one) }, el("span", { class: "variante-name" }, one.name), facts),
      el("div", { class: "variante-fuss" }, el("label", { class: "haken" }, box, el("span", {}, t("variante.in_grafik"))), menu(one, place, all)),
    );
  }

  function draftEntry() {
    const last = draft();
    if (!last || sameAs(last.scenario, last.values)) return null;
    // Steht der letzte Stand gerade da, braucht es ihn nicht nochmals. Ein fremder Link ist nicht der letzte Stand der Person.
    if (hasSettings() && !current() && (!borrowed || idOfSetting(annahmen, last.scenario, last.values) === here())) return null;
    if (current() && !isSame(current())) return null; // die offene Variante ist gerade geändert: Das ist der letzte Stand
    const name = suggestName(annahmen, last.values, last.scenario);
    return el(
      "li",
      { class: "variante entwurf" },
      el("button", { type: "button", class: "variante-oeffnen", onclick: () => {
        setActive(null);
        ctx.load(last.scenario, last.values);
      } }, el("span", { class: "variante-name" }, name), el("span", { class: "variante-zahlen" }, el("span", {}, t("variante.entwurf", { datum: new Date(last.changed).toLocaleString("de-CH", { dateStyle: "short", timeStyle: "short" }) })))),
      el("div", { class: "variante-fuss" }, el("button", { type: "button", class: "link-knopf", onclick: () => writeDraft("base", {}) }, t("variante.entwurf_weg"))),
    );
  }

  // Zum Anfangen: die fertigen Beispiele der Seite als eigene Varianten übernehmen.
  function takeExamples() {
    for (const { name, scenario, values } of examples()) if (!sameAs(scenario, values)) addSolution({ name, scenario, values, version: stand.version });
    fill();
  }

  const drawList = calm(() => {
    // Wer gerade einen Namen tippt, schreibt fertig; danach zeichnet finish() die Liste neu.
    if (renaming && list.contains(document.activeElement) && document.activeElement.type === "text") return;
    const all = solutions();
    count.textContent = all.length ? `(${all.length})` : "";
    lead.textContent = t(!storageWorks() ? "variante.ohne_speicher" : all.length ? "variante.hinweis" : "variante.leer_hinweis");
    if (all.length) lead.append(" ", el("button", { type: "button", class: "link-knopf", onclick: forget }, t("variante.alle_loeschen")));
    const button = (text, onclick) => el("button", { type: "button", class: "knopf-leise", onclick }, text);
    clear(head).append(
      ...(all.length ? [presentLink("knopf")] : [button(t("variante.beispiele"), takeExamples)]),
      button(t("variante.datei_oeffnen"), () => file.click()),
      ...(all.length ? [button(t("variante.datei_sichern"), saveFile)] : []),
      file,
    );
    const last = draftEntry();
    const undoing = undo ? el("li", { class: "variante entwurf" }, el("p", {}, t("variante.geloescht", { name: undo.name })), el("button", { type: "button", class: "knopf-leise", onclick: () => {
      undo.back?.();
      undo = null;
      drawAll();
      fill();
    } }, t("variante.rueckgaengig"))) : null;
    // Die Karten entstehen neu: Wo man in der Zeile war und was den Fokus hatte, bleibt.
    const [place, focus] = [list.scrollLeft, list.contains(document.activeElement) ? document.activeElement.dataset.fokus : null];
    clear(list).append(...all.map(entry), ...[last, undoing].filter(Boolean));
    list.hidden = !list.children.length;
    list.scrollLeft = place;
    showAll(list.classList.contains("alle"));
    list.querySelector(focus ? `[data-fokus="${focus}"]` : "input[type=text]")?.focus({ preventScroll: true });
  });

  const drawAll = calm(() => {
    drawBar();
    drawList();
  });

  onSolutions(() => {
    if (active && !solution(active)) setActive(null);
    drawAll();
    fill();
  });

  return {
    strip,
    bar,
    fill,
    draw: drawAll,
    // Der Name der offenen Variante, solange sie unverändert ist (für die Linie der Grafik); sonst null.
    openName: () => (isSame(current()) ? current().name : null),
    // Nach jedem fertigen Lauf: den Stand ohne Namen merken und das Ergebnis der offenen Variante behalten.
    remember() {
      if (active && !hasSettings() && !Object.keys(current()?.values ?? {}).length) setActive(null);
      if (hasSettings() && !borrowed && !sameAs(state.scenario, state.values)) writeDraft(state.scenario, state.values);
      undo = null;
      drawAll();
    },
    leave: () => setActive(null),
    // Die Person hat etwas verändert: Die offene Variante gehört zu dem, was jetzt dasteht.
    moved() {
      borrowed = false;
      if (active) setActive(active);
    },
    // Die Einstellung kommt aus der Adresse, beim Laden der Seite (loading) oder weil ein anderer Link offen ist.
    recognise(loading = false) {
      const id = openedBy(state.scenario, state.values, here(), loading ? left : { id: active, setting: null });
      borrowed = hasSettings() && id === null;
      setActive(id);
    },
    // Die Varianten, die neben der eigenen Einstellung in der Grafik stehen: [{ solution, result }].
    compared: () => solutions().filter((one) => one.shown && !(one.id === active && isSame(one)) && resultOf(one)).map((one) => ({ solution: one, result: resultOf(one) })),
  };
}
