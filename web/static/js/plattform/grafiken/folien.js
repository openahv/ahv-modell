// Folien bearbeiten: links alle Folien, in der Mitte die gewählte mit den Notizen, rechts ihre Angaben. Sechs Vorlagen, Reihenfolge mit Ziehen oder Knöpfen.

import { ApiError, call, callAll } from "../api.js";
import { announce, clear, el, errorText, field, icon, openDialog } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { editChart } from "./bearbeiten.js";
import { composeDeck, composeSlide, drawPage } from "./folienbau.js";
import { toNode } from "./knoten.js";
import { blockedBy, emptyChart, isRun, LENGTH, MOST, newPart, newSlide, offerOf, typedOn } from "./regeln.js";
import { forgetProposals, MissingSeries } from "./stand.js";
import { saveDeck, siteAddress } from "./mitnehmen.js";
import { present, printPages } from "./vorfuehren.js";
import { pickFact, pickSeries } from "./wahl.js";
import { loadFact } from "./zeichnen.js";

const LAYOUTS = ["title", "chart", "two_charts", "number", "text", "sources"];
const PAUSE = 200;
const isOwn = (chart) => chart !== null && typeof chart === "object";

/**
 * @param {HTMLElement} host
 * @param {{ t: Function, draft: object, member: object, isWritable: () => boolean, actions: HTMLElement, offers: Map<string, object>, first?: string | null }} setup
 *   first: diese Folie ist zuerst gewählt, sonst die erste
 */
export async function editDeck(host, { t, draft, member, isWritable, actions, offers, first = null }) {
  const words = await textsOf("grafiken");
  const about = () => ({ author: member.name, title: draft.title, address: siteAddress("/grafiken") });
  const slides = () => draft.content.slides;
  let chosen = first ?? slides()[0].id;
  let isTyping = false;
  let stopped = false;
  let timer = null;
  let showTyped = () => {}; // nennt die Zahlen, die jemand auf dieser Folie selbst getippt hat
  const known = new Map(); // Folie -> { key, pages }. So zeichnet eine Änderung nur ihre Folie neu

  const list = el("ol", { class: "gd-slides" });
  const stage = el("div", { class: "gd-stage" });
  const notes = el("div", { class: "gd-notes" });
  const form = el("div", { class: "gw-form" });
  const adder = el("details", { class: "gd-new" });
  clear(host).append(el("div", { class: "gd-desk" }, el("div", { class: "gd-list" }, list, adder), el("div", {}, stage, notes), form));

  const current = () => slides().find(({ id }) => id === chosen) ?? slides()[0];
  const edit = (work, more) => draft.change((now) => work(now.draft), more);
  const own = (content) => content.slides.find(({ id }) => id === chosen);
  const type = (name, value) => {
    isTyping = true;
    edit(
      (now) => {
        own(now)[name] = value;
      },
      { key: `${chosen}.${name}` },
    ); // prettier-ignore
    isTyping = false;
  };

  // ---- Zeichnen ---------------------------------------------------------------------------------------------------------------------------------------------

  /** Eine Folie mit Quellen hängt vom ganzen Vortrag ab, eine Titelfolie auch von seinem Titel, jede andere nur von sich. */
  const keyOf = (slide) =>
    JSON.stringify(
      slide.layout === "sources"
        ? slides().map(({ notes: _notes, ...one }) => one)
        : { ...slide, notes: "", ...(slide.layout === "title" ? { of: draft.title } : {}) },
    );
  async function pagesOf(slide) {
    const key = keyOf(slide);
    const found = known.get(slide.id);
    if (found?.key === key) return found.pages;
    const pages = composeSlide(draft.content, slide.id, about());
    known.set(slide.id, { key, pages });
    pages.catch(() => known.delete(slide.id));
    return pages;
  }
  const fill = async (place, slide) => {
    const key = keyOf(slide);
    if (place.dataset.drawn === key) return;
    // Wählt jemand inzwischen eine andere Folie, kommt diese zu spät. Sie stünde sonst neben den Feldern der anderen.
    const isLate = () => stopped || (place === stage && slide.id !== chosen);
    try {
      const [page] = await pagesOf(slide);
      if (isLate() || keyOf(slides().find(({ id }) => id === slide.id) ?? slide) !== key) return;
      clear(place).append(toNode(drawPage(page, words)));
      place.dataset.drawn = key;
    } catch (error) {
      if (isLate()) return;
      delete place.dataset.drawn;
      const text = error instanceof MissingSeries ? t(`bild_fehlt.${error.reason}`) : errorText(error);
      clear(place).append(el("p", { class: "p-empty", role: "alert" }, text));
    }
  };
  function drawPictures() {
    for (const slide of slides()) {
      const place = list.querySelector(`[data-slide="${slide.id}"] .gd-thumb`);
      if (place) fill(place, slide);
    }
    if (stage.dataset.slide !== chosen) {
      stage.dataset.slide = chosen;
      delete stage.dataset.drawn;
    }
    fill(stage, current());
  }
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(drawPictures, PAUSE);
  };

  // ---- Liste ------------------------------------------------------------------------------------------------------------------------------------------------

  function choose(id, { focus = false } = {}) {
    chosen = id;
    for (const node of list.querySelectorAll(".gd-thumb")) node.setAttribute("aria-current", String(node.closest("li").dataset.slide === id));
    drawForm();
    drawPictures();
    if (focus) list.querySelector(`[data-slide="${id}"] .gd-thumb`)?.focus();
  }
  const moveTo = (id, place) => {
    edit((now) => {
      const from = now.slides.findIndex((slide) => slide.id === id);
      now.slides.splice(place, 0, ...now.slides.splice(from, 1));
    });
    announce(t("folie.steht_jetzt", { nummer: place + 1 }));
  };
  let dragged = null;
  function row(slide, index) {
    const name = `${index + 1}. ${slide.title || t(`vorlage.${slide.layout}`)}`;
    const act = (sign, label, run, isOff) =>
      el(
        "button",
        {
          type: "button",
          class: "a-icon",
          title: label,
          "aria-label": `${label}: ${name}`,
          disabled: isOff || !isWritable(),
          dataset: { key: `${sign}.${slide.id}` },
          onclick: run,
        }, // prettier-ignore
        icon(sign === "up" ? "down" : sign, 16),
      );
    const thumb = el("button", {
      type: "button",
      class: "gd-thumb",
      "aria-label": name,
      "aria-current": String(slide.id === chosen),
      dataset: { key: `thumb.${slide.id}` },
      onclick: () => choose(slide.id),
    }); // prettier-ignore
    const node = el(
      "li",
      { dataset: { slide: slide.id }, draggable: isWritable() ? "true" : null },
      thumb,
      el(
        "div",
        { class: "gd-row" },
        el("span", {}, String(index + 1)),
        el(
          "span",
          {},
          act("up", t("folie.hoch"), () => moveTo(slide.id, index - 1), index === 0),
          act("down", t("folie.runter"), () => moveTo(slide.id, index + 1), index === slides().length - 1),
          act("plus", t("folie.doppeln"), () => copy(slide), slides().length >= MOST.slides),
          act("cross", t("folie.weg"), () => remove(slide.id), slides().length === 1),
        ),
      ),
    );
    node.addEventListener("dragstart", (event) => {
      dragged = slide.id;
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", "");
    });
    node.addEventListener("dragover", (event) => {
      if (!dragged || dragged === slide.id) return;
      event.preventDefault();
      node.classList.add("gd-over");
    });
    node.addEventListener("dragleave", () => node.classList.remove("gd-over"));
    node.addEventListener("dragend", () => {
      dragged = null;
    });
    node.addEventListener("drop", (event) => {
      event.preventDefault();
      const id = dragged;
      dragged = null;
      if (id && id !== slide.id)
        moveTo(
          id,
          slides().findIndex((one) => one.id === slide.id),
        );
    });
    return node;
  }
  function copy(slide) {
    const twin = { ...structuredClone(slide), id: newPart("slides") };
    edit((now) => {
      now.slides.splice(now.slides.findIndex(({ id }) => id === slide.id) + 1, 0, twin);
    });
    choose(twin.id);
  }
  function remove(id) {
    const place = slides().findIndex((slide) => slide.id === id);
    if (id === chosen) chosen = (slides()[place + 1] ?? slides()[place - 1]).id;
    edit((now) => {
      now.slides = now.slides.filter((slide) => slide.id !== id);
    });
    announce(t("folie.entfernt"), { label: t("meldung.rueckgaengig"), run: () => draft.undo() });
  }
  function add(layout) {
    const slide = newSlide(layout);
    const place = slides().findIndex(({ id }) => id === chosen) + 1;
    edit((now) => {
      now.slides.splice(place, 0, slide);
    });
    adder.open = false;
    choose(slide.id, { focus: true });
  }
  function drawList() {
    const active = list.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    clear(list).append(...slides().map(row));
    if (active) list.querySelector(`[data-key="${CSS.escape(active)}"]`)?.focus();
    adder.hidden = !isWritable() || slides().length >= MOST.slides;
  }
  adder.append(
    el("summary", {}, t("folie.neu")),
    el(
      "ul",
      {},
      LAYOUTS.map((layout) => el("li", {}, el("button", { type: "button", onclick: () => add(layout) }, t(`vorlage.${layout}`)))),
    ),
  );

  // ---- Angaben einer Folie ------------------------------------------------------------------------------------------------------------------------------------

  const button = (label, run, name = null) =>
    el("button", { type: "button", class: "knopf-leise p-small", onclick: run }, name ? icon(name, 18) : null, label);

  const line = (name, label, { rows = 1, max, hint = null, value = current()[name] ?? "", set = (text) => type(name, text) }) => {
    const input = rows === 1 ? el("input", { type: "text", maxlength: max }) : el("textarea", { rows, maxlength: max });
    input.dataset.key = name;
    input.value = value;
    input.addEventListener("input", () => set(input.value));
    return field(label, input, { hint });
  };

  /** Setzt eine Grafik auf die Folie. place: null bei einer Grafik, sonst 0 oder 1. */
  function setChart(place, chart) {
    edit((now) => {
      const slide = own(now);
      if (place === null) slide.chart = chart;
      else slide.charts = (slide.charts ?? [null, null]).map((one, index) => (index === place ? chart : one));
    });
  }
  const chartAt = (place) => (place === null ? current().chart : current().charts?.[place]) ?? null;

  /** Eine eigene Grafik nur für diese Folie bauen oder ändern. */
  function build(place) {
    const id = chosen;
    if (!isOwn(chartAt(place))) setChart(place, { ...emptyChart(), title: "" });
    const change = (work, more) =>
      edit((now) => {
        const slide = now.slides.find((one) => one.id === id);
        const chart = place === null ? slide?.chart : slide?.charts?.[place];
        if (isOwn(chart)) work(chart);
      }, more); // prettier-ignore
    const read = () => {
      const slide = slides().find((one) => one.id === id);
      const chart = place === null ? slide?.chart : slide?.charts?.[place];
      return isOwn(chart) ? chart : emptyChart();
    };
    const box = el("div", {});
    const dialog = openDialog(t("folie.eigene_titel"), box, {
      keep: true,
      onClose() {
        stopWatching();
        editor.stop();
        drawForm();
        // Wer nichts wählte, hat nachher keine leere Grafik auf der Folie.
        if (isWritable() && isOwn(chartAt(place)) && chosen === id && !chartAt(place).series.length) setChart(place, null);
      },
    });
    dialog.classList.add("gd-builder");
    const editor = editChart(box, {
      t,
      offers,
      author: member.name,
      address: about().address,
      isWritable,
      content: read,
      title: () => read().title ?? "",
      change,
      setTitle: (text) => change((chart) => Object.assign(chart, { title: text }), { key: `${id}.chart.title` }),
    });
    let last = read();
    const stopWatching = draft.subscribe(() => {
      if (read() === last) return;
      last = read();
      editor.update();
    });
  }

  /** Eine gespeicherte eigene Grafik auf die Folie kopieren. Ändert sich nachher das Original, bleibt die Folie, wie sie ist. */
  async function takeOwn(place) {
    let cards = [];
    try {
      cards = await callAll("/documents?kind=chart");
    } catch (error) {
      announce(errorText(error));
      return;
    }
    const take = async (id) => {
      try {
        const { title, draft: chart } = await call("GET", `/documents/${id}`);
        const { opinion: _opinion, ...rest } = chart;
        dialog.close();
        setChart(place, { ...rest, title });
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        announce(errorText(error));
      }
    };
    const dialog = openDialog(t("folie.meine_titel"), [
      el("p", { class: "p-hint" }, t(cards.length ? "folie.meine_hinweis" : "folie.meine_keine")),
      el(
        "div",
        { class: "gw-choices" },
        el(
          "ul",
          {},
          cards.map(({ id, title }) =>
            el("li", {}, el("button", { type: "button", onclick: () => take(id) }, el("b", {}, title || t("titel.ohne")))),
          ),
        ),
      ),
    ]);
  }

  function chartFields(place) {
    const chart = chartAt(place);
    const name = el("b", {}, "");
    if (chart === null) name.textContent = t("folie.noch_keine");
    else if (isOwn(chart)) name.textContent = chart.title || t("folie.eigene_ohne_titel");
    else
      loadFact(chart.slice("fakt:".length)).then(
        (fact) => (name.textContent = fact.content.title),
        () => {},
      ); // prettier-ignore
    const pick = async () => {
      const fact = await pickFact(t);
      if (fact) setChart(place, `fakt:${fact}`);
    };
    return el(
      "div",
      { class: "gd-chart" },
      place === null ? null : el("p", { class: "p-hint" }, t(place ? "folie.rechts" : "folie.links")),
      el("p", {}, name),
      isOwn(chart) && blockedBy(chart, offers) ? el("p", { class: "p-error" }, t("folie.eigene_unfertig")) : null,
      chart === null ? el("p", { class: "p-hint" }, t("folie.vorschlag"), " ", el("a", { href: "/vorschlaege" }, t("folie.vorschlag_link"))) : null,
      el(
        "div",
        { class: "p-buttons" },
        button(t("folie.fakt"), pick, "image"),
        button(t("folie.meine"), () => takeOwn(place), "person"),
        button(t(isOwn(chart) ? "folie.eigene_aendern" : "folie.eigene"), () => build(place), "pen"),
      ),
    );
  }

  function numberFields() {
    const { number = null } = current();
    const offer = number ? offerOf(offers, number.series.ref) : null;
    const pick = async () => {
      const ref = await pickSeries(t, { offers, axis: null, taken: new Set() });
      if (!ref) return;
      const { to, fact } = offers.get(ref);
      edit((now) => {
        own(now).number = {
          series: { id: newPart("series"), ref, ...(isRun({ ref }) ? { setting: { scenario: "base", values: {} } } : {}) },
          x: fact ? to : 2040,
        };
      });
    };
    const parts = [el("p", {}, el("b", {}, offer?.name ?? t("folie.noch_keine_zahl"))), button(t("folie.zahl_waehlen"), pick, "search")];
    if (offer) {
      const year = el("input", { type: "number", min: offer.from, max: offer.to, value: number.x, dataset: { key: "number.x" } });
      year.addEventListener("change", () =>
        edit((now) => {
          own(now).number.x = Math.min(offer.to, Math.max(offer.from, Math.round(Number(year.value)) || number.x));
        }),
      );
      parts.push(field(t("marken.jahr"), year));
      if (isRun(number.series)) {
        const select = el(
          "select",
          { dataset: { key: "number.scenario" } },
          ["base", "low", "high"].map((name) =>
            el("option", { value: name, selected: number.series.setting.scenario === name }, t(`einstellung.${name}`)),
          ),
        );
        select.addEventListener("change", () =>
          edit((now) => {
            own(now).number.series.setting.scenario = select.value;
          }),
        );
        parts.push(field(t("reihen.einstellung"), select));
      }
    }
    return parts;
  }

  const group = (heading, ...parts) => el("section", { class: "gw-group" }, el("h3", {}, heading), parts);

  function drawForm() {
    const active = [form, notes].some((node) => node.contains(document.activeElement)) ? document.activeElement.dataset.key : null;
    const slide = current();
    chosen = slide.id;
    const { layout } = slide;
    const change = el(
      "select",
      { dataset: { key: "layout" } },
      LAYOUTS.map((name) => el("option", { value: name, selected: name === layout }, t(`vorlage.${name}`))),
    );
    change.addEventListener("change", () =>
      edit((now) => {
        const { id, layout: _layout, notes: _notes, title: _title, ...fresh } = newSlide(change.value);
        Object.assign(own(now), { ...fresh, ...own(now), layout: change.value });
      }),
    );
    const fields = [
      field(t("folie.vorlage"), change),
      line("title", t("folie.titel"), { max: LENGTH.title, hint: t(`titel_hinweis.${["chart", "title"].includes(layout) ? layout : "andere"}`) }),
    ];
    if (layout !== "sources" && layout !== "two_charts")
      fields.push(
        line("text", t(layout === "title" ? "folie.untertitel" : "folie.text"), {
          rows: 3,
          max: LENGTH.text,
          hint: layout === "chart" ? t("folie.text_hinweis") : null,
        }),
      );
    if (layout === "text")
      fields.push(
        line("points", t("folie.punkte"), {
          rows: 6,
          max: MOST.points * (LENGTH.point + 1),
          hint: t("folie.punkte_hinweis", { zahl: MOST.points }),
          value: (slide.points ?? []).join("\n"),
          set: (text) =>
            type(
              "points",
              text
                .split("\n")
                .slice(0, MOST.points)
                .map((point) => point.slice(0, LENGTH.point)),
            ),
        }),
      );
    // Getippte Zahlen brauchen eine Quelle. Das Feld dafür erscheint erst, wenn eine dasteht.
    const typedHint = el("p", { class: "p-hint", role: "status" });
    const source = line("source", t("folie.quelle"), { rows: 2, max: LENGTH.source, hint: t("folie.quelle_hinweis") });
    showTyped = () => {
      const now = current();
      const numbers = typedOn(now, draft.title).slice(0, 5);
      typedHint.textContent = numbers.length ? t("hinweis.getippt_folie", { zahlen: numbers.join(", ") }) : "";
      source.hidden = !numbers.length && !now.source;
    };
    showTyped();
    const parts = [group(t("folie.inhalt"), fields, typedHint, source)];
    if (layout === "chart") parts.unshift(group(t("folie.grafik"), chartFields(null)));
    if (layout === "two_charts") parts.unshift(group(t("folie.grafiken"), chartFields(0), chartFields(1)));
    if (layout === "number") parts.unshift(group(t("folie.zahl"), numberFields()));
    if (layout === "sources") parts.push(el("p", { class: "p-hint" }, t("folie.quellen_hinweis")));
    clear(form).append(...parts);
    clear(notes).append(line("notes", t("folie.notizen"), { rows: 5, max: LENGTH.notes, hint: t("folie.notizen_hinweis") }));
    if (!isWritable())
      for (const node of host.querySelectorAll(":is(.gw-form, .gd-notes) :is(input, textarea, select, button)")) node.disabled = true;
    if (active) host.querySelector(`:is(.gw-form, .gd-notes) [data-key="${CSS.escape(active)}"]`)?.focus();
  }

  // ---- Vorführen und mitnehmen ---------------------------------------------------------------------------------------------------------------------------------

  /** Baut den ganzen Vortrag. Geht etwas nicht, steht der Grund da. */
  async function wholeDeck() {
    forgetProposals(); // Was andere bekommen, zeigt nur, was jetzt noch öffentlich ist
    try {
      return await composeDeck(draft.content, about());
    } catch (error) {
      announce(error instanceof MissingSeries ? t(`bild_fehlt.${error.reason}`) : errorText(error));
      return null;
    }
  }
  /** Ein neues Fenster darf nur gleich nach dem Klick aufgehen. Darum baut die Seite den Vortrag vorher, während jemand auf den Knopf zeigt. */
  async function show(withSpeaker) {
    const pages = await wholeDeck();
    if (!pages) return;
    present({ t, words, content: draft.content, pages, about: about(), first: chosen, withSpeaker, onEnd: (id) => choose(id, { focus: true }) });
  }
  const print = async () => {
    const pages = await wholeDeck();
    if (pages) await printPages(pages, words, draft.title);
  };
  /** Die Datei für PowerPoint. Notizen gehen nur mit, wenn die Person das ankreuzt, denn wer die Datei bekommt, kann sie lesen. */
  function takeFile() {
    const hasNotes = slides().some((slide) => slide.notes);
    const check = el("input", { type: "checkbox" });
    const go = el("button", { type: "button", class: "knopf" }, t("datei_pp.holen"));
    const gaps = el("div", { role: "status" });
    const building = wholeDeck();
    building.then((pages) => {
      const numbers = slides().flatMap(({ id }, index) =>
        pages?.some((page) => page.id === id && (page.isEmpty || page.isIncomplete)) ? [index + 1] : [],
      );
      if (!numbers.length) return;
      const text = numbers.length === 1 ? t("datei_pp.leer_eine", { nummer: numbers[0] }) : t("datei_pp.leer", { nummern: numbers.join(", ") });
      gaps.append(el("p", { class: "hinweis" }, text));
    });
    go.addEventListener("click", async () => {
      go.disabled = true;
      const pages = (await building) ?? (await wholeDeck());
      if (pages) await saveDeck(pages, { t, words, title: draft.title, author: member.name, withNotes: check.checked });
      dialog.close();
    });
    const dialog = openDialog(t("datei_pp.titel"), [
      el("p", {}, t("datei_pp.text")),
      gaps,
      hasNotes ? el("label", { class: "p-check" }, check, el("span", {}, t("datei_pp.notizen"))) : null,
      el("div", { class: "p-buttons" }, go),
    ]);
  }
  clear(actions).append(
    button(t("folie.powerpoint"), takeFile, "download"),
    button(t("folie.pdf"), print, "download"),
    el("button", { type: "button", class: "knopf p-small", onclick: () => show(false) }, icon("slides", 18), t("folie.vorfuehren")),
  );

  drawList();
  drawForm();
  drawPictures();
  return {
    update() {
      if (!slides().some(({ id }) => id === chosen)) chosen = slides()[0].id;
      if (!isTyping) {
        drawList();
        drawForm();
      } else showTyped();
      later();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
