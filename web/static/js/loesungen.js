// «Meine Lösungen» im Rechner: Die Person speichert ihre Einstellungen unter einem Namen, holt sie wieder, vergleicht sie in der
// Grafik und stellt sie auf der Seite «Vorstellen» vor. Die Lösungen liegen im Speicher des Browsers (speicher.js); was jede Lösung
// ergibt, rechnet das Modell. Diese Datei zeigt nur an.

import { describeSettings, valueText } from "./beschreibung.js";
import { pointsOf, stagesOf } from "./einstellung.js";
import { formatQuantity } from "./format.js";
import { clear, el, formatParameter, laeufe, root, stand, t, texts, valueAt } from "./kern.js";
import { calm } from "./ruhe.js";
import { addSolution, changeSolution, copySolution, draft, fileOf, forgetEverything, moveSolution, onSolutions, readFile, readResult, removeSolution, resultKey, sameAs, settingKey, shareHash, solution, solutions, storageWorks, takeSolutions, writeDraft, writeResult } from "./speicher.js";
import { SHORT_RANGE } from "./zeitraum.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const ACTIVE = "openahv.aktiv"; // welche Lösung offen ist, bleibt beim Neuladen des Tabs erhalten

// Die Klasse der Farbe einer Lösung, dieselbe im Rechner und auf der Seite «Vorstellen».
export const colourClass = (one) => (one.colour === null || one.colour === undefined ? "loesung-grau" : `loesung-${one.colour}`);

// Ein Name aus den Einstellungen: «Referenzalter der Männer 66 → 67, Mehrwertsteuer für die AHV 2,4 und 1 weitere».
export function suggestName(annahmen, values, scenario) {
  const short = (id) => {
    const entry = annahmen.parameters[id];
    const levels = entry.slider.support_year ? pointsOf(values[id], entry.slider.support_year).map((point) => point.level) : stagesOf(values[id], laeufe.model.first_projection_year).map((stage) => stage.value);
    return levels.length > 1 ? `${formatParameter(entry, levels[0])} → ${formatParameter(entry, levels.at(-1))}` : valueText(annahmen, id, values[id]).replace(/ .*$/, "");
  };
  const names = describeSettings(annahmen, values, scenario).filter((one) => !one.start).map(({ id }) => `${annahmen.parameters[id].label.replace(/ \(.*\)$/, "")} ${short(id)}`);
  if (!names.length) return t(`lauf.${scenario}`);
  return names.length > 2 ? t("loesung.name_weitere", { namen: names.slice(0, 2).join(", "), zahl: names.length - 2 }) : names.join(", ");
}

// Eine kleine Linie des Fonds bis 2070: die Lösung und, blass, der Weg ohne sie.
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

export function emptyYearText(result) {
  const year = result.landmarks.fund_negative_first;
  return year === null ? t("loesung.nie_leer") : t("loesung.leer", { jahr: year });
}

// ctx: { annahmen, state, load(scenario, values), clear(), kern(): Rechenkern oder null, changed(): die Grafik neu zeichnen,
// read(hash): { scenario, values } aus der Adresse eines Beispiels }
export function createSolutions(ctx) {
  const { annahmen, state } = ctx;
  const results = new Map(); // Schlüssel -> Ergebnis des Laufs
  const failed = new Set();
  let active = sessionStorageGet();
  let renaming = null;
  let undo = null; // { name, back() } nach dem Löschen
  let working = false;

  function sessionStorageGet() {
    try {
      return sessionStorage.getItem(ACTIVE);
    } catch {
      return null;
    }
  }
  function setActive(id) {
    active = id;
    try {
      if (id) sessionStorage.setItem(ACTIVE, id);
      else sessionStorage.removeItem(ACTIVE);
    } catch {
      // ohne Speicher gilt es bis zum Neuladen
    }
  }

  const keyOf = (one) => resultKey(stand, one.scenario, one.values);
  const resultOf = (one) => results.get(keyOf(one)) ?? null;
  const hasSettings = () => Object.keys(state.values).length > 0;
  const isSame = (one) => one && sameAs(state.scenario, state.values)?.id === one.id;
  const current = () => solution(active);

  // --- Ergebnisse: zuerst aus dem Speicher, sonst rechnet das Modell sie nacheinander ----------------------------

  async function fill() {
    if (working) return;
    working = true;
    const missing = () => solutions().find((one) => !results.has(keyOf(one)) && !failed.has(keyOf(one)));
    const asked = new Set(); // ohne Modell und ohne gespeichertes Ergebnis: später noch einmal
    for (let one = missing(); one && !asked.has(keyOf(one)); one = missing()) {
      const key = keyOf(one);
      let result = await readResult(key);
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

  // Das Ergebnis auf dem Bildschirm gehört nur dann zur Lösung, wenn es mit genau dieser Einstellung gerechnet ist. Wer speichert,
  // bevor das Modell fertig ist, bekommt sein Ergebnis von fill().
  function keepResult(one) {
    const shown = state.result;
    if (!shown || settingKey(shown.based_on, shown.values) !== settingKey(one.scenario, one.values)) return;
    results.set(keyOf(one), shown);
    writeResult(keyOf(one), shown);
  }

  const bar = el("div", { class: "loesung-zeile" });
  const field = el("input", { type: "text", maxlength: 120, autocomplete: "off", "aria-label": t("loesung.name") });
  field.addEventListener("keydown", (event) => {
    if (event.key === "Enter") saveNew();
  });

  function saveNew() {
    const one = addSolution({ name: field.value.trim() || field.placeholder, scenario: state.scenario, values: state.values, version: stand.version });
    field.value = "";
    keepResult(one);
    setActive(one.id);
    drawAll();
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
      t("loesung.vorstellen"),
    );

  function drawBar() {
    const one = current();
    bar.hidden = !hasSettings() && !one;
    if (bar.hidden) return;
    const button = (text, onclick, cls = "knopf-leise") => el("button", { type: "button", class: cls, onclick }, text);
    if (!one) {
      field.placeholder = suggestName(annahmen, state.values, state.scenario);
      const typing = document.activeElement === field;
      bar.replaceChildren(field, button(t("loesung.speichern"), saveNew, "knopf klein"));
      if (typing) field.focus();
      return;
    }
    const name = el("strong", { class: `loesung-name ${colourClass(one)}` }, one.name);
    if (isSame(one)) bar.replaceChildren(name, el("span", { class: "klein" }, t("loesung.gespeichert")), button(t("loesung.neu"), ctx.clear), presentLink("knopf-leise"));
    else bar.replaceChildren(name, el("span", { class: "klein" }, t("loesung.geaendert")), button(t("loesung.sichern"), saveChanged, "knopf klein"), button(t("loesung.als_neue"), saveNew), button(t("loesung.verwerfen"), () => ctx.load(one.scenario, one.values)));
    if (!isSame(one)) field.placeholder = suggestName(annahmen, state.values, state.scenario);
  }

  // --- Die Liste ---------------------------------------------------------------------------------------------------------

  const list = el("ul", { class: "loesungen-liste" });
  const message = el("p", { class: "klein loesungen-meldung", role: "status" });
  const count = el("span", { class: "loesungen-zahl" });
  const head = el("div", { class: "loesungen-knoepfe" });
  const lead = el("p", { class: "klein" });
  const strip = el("section", { class: "loesungen", "aria-labelledby": "loesungen-titel" }, el("div", { class: "loesungen-kopf" }, el("h2", { id: "loesungen-titel" }, t("loesung.titel"), " ", count), lead, head), message, list);
  const file = el("input", { type: "file", accept: "application/json,.json", hidden: true });
  file.addEventListener("change", async () => {
    const content = file.files[0] ? readFile(await file.files[0].text(), annahmen) : null;
    file.value = "";
    if (!content) {
      message.textContent = t("loesung.datei_falsch");
      return;
    }
    const taken = takeSolutions(content.loesungen);
    message.textContent = [t("loesung.datei_geladen", { zahl: taken }), content.dropped ? t("loesung.weggelassen", { zahl: content.dropped }) : ""].filter(Boolean).join(" ");
    fill();
  });

  function open(one) {
    setActive(one.id);
    ctx.load(one.scenario, one.values);
  }

  async function copyLink(one) {
    const address = `${location.origin}${location.pathname.replace(/[^/]*$/, "")}vorstellen.html#${await shareHash([one])}`;
    try {
      await navigator.clipboard.writeText(address);
      message.textContent = t("loesung.link_kopiert", { name: one.name });
    } catch {
      message.textContent = t("rechner.link_manuell", { link: address });
    }
  }

  function saveFile() {
    const address = URL.createObjectURL(new Blob([fileOf(solutions())], { type: "application/json" }));
    const link = el("a", { href: address, download: t("loesung.dateiname") });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(address), 1000);
  }

  // An einem Gerät, das auch andere benützen: alles weg, ohne Rückgängig. Darum fragt die Seite nach.
  function forget() {
    if (!confirm(t("loesung.alle_loeschen_frage", { zahl: solutions().length }))) return;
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
      { class: "loesung-menue" },
      el("summary", { "aria-label": t("loesung.menue", { name: one.name }), title: t("loesung.menue", { name: one.name }) }, "⋯"),
      el(
        "ul",
        {},
        item(t("loesung.umbenennen"), () => {
          renaming = one.id;
          drawList();
        }),
        item(t("loesung.kopieren"), () => {
          const copy = copySolution(one.id, t("loesung.kopie", { name: one.name }));
          if (copy) open(copy);
        }),
        item(t("loesung.link"), () => copyLink(one)),
        item(t("loesung.nach_links"), () => moveSolution(one.id, -1), place === 0),
        item(t("loesung.nach_rechts"), () => moveSolution(one.id, 1), place === all.length - 1),
        item(t("loesung.loeschen"), () => {
          const back = removeSolution(one.id);
          undo = { name: one.name, back };
          if (active === one.id) setActive(null);
          drawAll();
          ctx.changed();
        }),
      ),
    );
    node.addEventListener("toggle", () => {
      if (node.open) for (const other of list.querySelectorAll(".loesung-menue[open]")) if (other !== node) other.open = false;
    });
    return node;
  }

  function nameField(one) {
    const input = el("input", { type: "text", maxlength: 120, value: one.name, "aria-label": t("loesung.name") });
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
    return input;
  }

  function entry(one, place, all) {
    const result = resultOf(one);
    const isOpen = active === one.id;
    const facts = result
      ? [sparkline(result, one), el("span", { class: "loesung-zahlen" }, el("strong", {}, emptyYearText(result)), el("span", {}, t("loesung.stand", { jahr: SHORT_RANGE, wert: formatQuantity(valueAt(result.yearly.fund_ratio, SHORT_RANGE), "percent_of_expenditure", texts) })))]
      : [el("span", { class: "loesung-zahlen" }, el("span", {}, t(failed.has(keyOf(one)) ? "loesung.geht_nicht" : "loesung.rechnet")))];
    const box = el("input", { type: "checkbox", checked: one.shown });
    box.addEventListener("change", () => {
      changeSolution(one.id, { shown: box.checked });
      ctx.changed();
    });
    return el(
      "li",
      { class: `loesung ${colourClass(one)}${isOpen ? " offen" : ""}` },
      renaming === one.id
        ? nameField(one)
        : el("button", { type: "button", class: "loesung-oeffnen", "aria-current": isOpen ? "true" : null, title: [one.name, ...describeSettings(annahmen, one.values, one.scenario).map(({ text }) => text)].join("\n"), onclick: () => open(one) }, el("span", { class: "loesung-name" }, one.name), el("span", { class: "loesung-bild" }, facts)),
      el("div", { class: "loesung-fuss" }, el("label", { class: "haken" }, box, el("span", {}, t("loesung.in_grafik"))), menu(one, place, all)),
    );
  }

  function draftEntry() {
    const last = draft();
    if (!last || sameAs(last.scenario, last.values) || (hasSettings() && !current())) return null;
    if (current() && !isSame(current())) return null; // die offene Lösung ist gerade geändert: Das ist der letzte Stand
    const name = suggestName(annahmen, last.values, last.scenario);
    return el(
      "li",
      { class: "loesung entwurf" },
      el("button", { type: "button", class: "loesung-oeffnen", onclick: () => {
        setActive(null);
        ctx.load(last.scenario, last.values);
      } }, el("span", { class: "loesung-name" }, name), el("span", { class: "loesung-zahlen" }, el("span", {}, t("loesung.entwurf", { datum: new Date(last.changed).toLocaleString("de-CH", { dateStyle: "short", timeStyle: "short" }) })))),
      el("div", { class: "loesung-fuss" }, el("button", { type: "button", class: "link-knopf", onclick: () => writeDraft("base", {}) }, t("loesung.entwurf_weg"))),
    );
  }

  // Zum Anfangen: die fertigen Beispiele der Seite als eigene Lösungen übernehmen.
  function takeExamples() {
    for (const link of document.querySelectorAll(".fragen-knoepfe a")) {
      const { scenario, values } = ctx.read(link.hash);
      if (!sameAs(scenario, values)) addSolution({ name: link.textContent.trim(), scenario, values, version: stand.version });
    }
    fill();
  }

  const drawList = calm(() => {
    const all = solutions();
    count.textContent = all.length ? `(${all.length})` : "";
    lead.textContent = t(!storageWorks() ? "loesung.ohne_speicher" : all.length ? "loesung.hinweis" : "loesung.leer_hinweis");
    if (all.length) lead.append(" ", el("button", { type: "button", class: "link-knopf", onclick: forget }, t("loesung.alle_loeschen")));
    const button = (text, onclick) => el("button", { type: "button", class: "knopf-leise", onclick }, text);
    clear(head).append(
      ...(all.length ? [presentLink("knopf")] : [button(t("loesung.beispiele"), takeExamples)]),
      button(t("loesung.datei_oeffnen"), () => file.click()),
      ...(all.length ? [button(t("loesung.datei_sichern"), saveFile)] : []),
      file,
    );
    const last = draftEntry();
    const undoing = undo ? el("li", { class: "loesung entwurf" }, el("p", {}, t("loesung.geloescht", { name: undo.name })), el("button", { type: "button", class: "knopf-leise", onclick: () => {
      undo.back?.();
      undo = null;
      drawAll();
      fill();
    } }, t("loesung.rueckgaengig"))) : null;
    clear(list).append(...all.map(entry), ...[last, undoing].filter(Boolean));
    list.hidden = !list.children.length;
    list.querySelector("input[type=text]")?.focus();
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
    // Der Name der offenen Lösung, solange sie unverändert ist (für die Linie der Grafik); sonst null.
    openName: () => (isSame(current()) ? current().name : null),
    // Nach jedem fertigen Lauf: den Stand ohne Namen merken und das Ergebnis der offenen Lösung behalten.
    remember() {
      if (active && !hasSettings() && !Object.keys(current()?.values ?? {}).length) setActive(null);
      if (hasSettings() && !sameAs(state.scenario, state.values)) writeDraft(state.scenario, state.values);
      undo = null;
      drawAll();
    },
    leave: () => setActive(null),
    // Eine Einstellung, die einer gespeicherten Lösung gleicht (etwa aus einem Link), öffnet diese.
    recognise() {
      const same = hasSettings() ? sameAs(state.scenario, state.values) : null;
      if (same) setActive(same.id);
      else if (!hasSettings()) setActive(null);
    },
    // Die Lösungen, die neben der eigenen Einstellung in der Grafik stehen: [{ solution, result }].
    compared: () => solutions().filter((one) => one.shown && !(one.id === active && isSame(one)) && resultOf(one)).map((one) => ({ solution: one, result: resultOf(one) })),
  };
}
