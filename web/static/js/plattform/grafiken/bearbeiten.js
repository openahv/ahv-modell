// Eine eigene Grafik bearbeiten: links die Angaben, rechts sofort das Bild. Dieselbe Fläche steht auf der Seite «Eigene Grafiken» und auf einer Folie.
//
// Was täuschen könnte, lässt sich hier nicht einstellen. Was missverständlich ist, sagt die Seite unter «Hinweise», und das Wichtigste davon steht auch
// im Bild (rand.js).

import { ApiError, callAll, call } from "../api.js";
import { announce, clear, el, errorText, field, icon, switcher } from "../bausteine.js";
import { kernelState, onKernel } from "../arbeitsplatz/rechenwerk.js";
import { fileName } from "./mitnehmen.js";
import { aroundOwn } from "./rand.js";
import {
  axesOf,
  blockedBy,
  canStack,
  flatSeries,
  isProposal,
  isRun,
  LENGTH,
  MOST,
  newPart,
  offerOf,
  proposalOf,
  spanOf,
  turnedSeries,
  typedNumbers,
} from "./regeln.js";
import { COLOURS } from "./reihen.js";
import { MissingSeries, resolve } from "./stand.js";
import { pickSeries } from "./wahl.js";
import { chartFile, drawChart, saveFile } from "./zeichnen.js";

const LATER = 2060; // so weit zeigt eine neue Reihe des Modells zuerst
const PAUSE = 180; // Millisekunden zwischen dem letzten Tastendruck und dem neuen Bild

/** Alle eigenen Vorschläge mit ihrer Einstellung, für die Reihen des Modells. Ohne Verbindung keine. */
async function loadProposals() {
  const cards = await callAll("/documents?kind=proposal").catch((error) => (error instanceof ApiError ? [] : Promise.reject(error)));
  return cards.map(({ id, title }) => ({ id, title }));
}

/**
 * @param {HTMLElement} host
 * @param {{ t: Function, offers: Map<string, object>, author: string, address: string, isWritable: () => boolean, content: () => object, title: () => string,
 *   change: (edit: (now: object) => void, more?: { key?: string }) => void, setTitle?: (title: string) => void }} setup
 *   content: Inhalt in der Form ChartContent. change: ändert eine Kopie davon. setTitle: nur wenn der Titel hier steht und nicht im Kopf der Seite
 * @returns {{ update: () => void, stop: () => void }} update: Der Inhalt hat sich ausserhalb geändert
 */
export function editChart(host, { t, offers, author, address, isWritable, content, title, change, setTitle = null }) {
  const form = el("div", { class: "gw-form" });
  const picture = el("div", { class: "gw-picture" });
  const hints = el("div", { class: "gw-hints", role: "status" });
  const files = el("div", { class: "p-buttons" });
  const busy = el("div", { role: "status" });
  clear(host).append(el("div", { class: "gw-desk" }, form, el("div", { class: "gw-view" }, busy, picture, hints, files)));
  let isTyping = false; // die Änderung kommt aus einem Feld, das gerade den Fokus hat. Dann bleibt das Formular stehen
  let round = 0;
  let timer = null;
  let shown = null; // was gerade gezeichnet ist: { content, values, around }
  let proposals = null;
  let stopped = false;

  const edit = (work, more) => change(work, more);
  const type = (work, key) => {
    isTyping = true;
    change(work, { key });
    isTyping = false;
  };

  // ---- Das Bild --------------------------------------------------------------------------------------------------------------------------------------------

  const axis = () => axesOf(content(), offers)[0] ?? null;
  const button = (label, run, { name = null, isQuiet = true } = {}) =>
    el("button", { type: "button", class: isQuiet ? "knopf-leise p-small" : "knopf", onclick: run }, name ? icon(name, 18) : null, label);

  /** Statt eines Bilds: was fehlt und was jetzt hilft. */
  function showBlock(reason) {
    shown = null;
    const axes = axesOf(content(), offers);
    const text = t(`sperre.${reason}`, { einheiten: axes.map((one) => `«${one}»`).join(t("sperre.und")) });
    const actions = {
      empty: () => [button(t("reihen.dazu"), addSeries, { name: "plus", isQuiet: false })],
      axes: () => [button(t("sperre.als_index"), () => setIndex(true))],
      stack: () => [button(t("form.line"), () => setForm("line"))],
      index: () => [button(t("sperre.ohne_index"), () => setIndex(false))],
      years: () => [button(t("jahre.ganz"), wholeSpan)],
    }[reason]();
    clear(picture).append(el("div", { class: "gw-empty" }, el("p", {}, text), isWritable() ? el("div", { class: "p-buttons" }, actions) : null));
    clear(hints);
    clear(files);
  }

  const needsKernel = () => content().series.some((one) => isRun(one) && Object.keys(one.setting.values).length > 0);
  let isBusy = false;
  const showBusy = (now = isBusy) => {
    isBusy = now;
    const { phase, share } = kernelState();
    const text = phase === "laedt" ? t("bild.modell_laedt", { zahl: Math.round(share * 100) }) : t("bild.rechnet");
    clear(busy).append(isBusy ? el("p", { class: "p-wait" }, text) : "");
  };
  const stopKernel = onKernel(() => showBusy());

  async function draw() {
    round += 1;
    const mine = round;
    const now = structuredClone(content());
    const reason = blockedBy(now, offers);
    if (reason) {
      showBusy(false);
      showBlock(reason);
      return;
    }
    showBusy(needsKernel());
    try {
      const resolved = await resolve(now);
      const around = await aroundOwn(now, resolved, { axis: axis(), author, address });
      if (mine !== round || stopped) return;
      shown = { content: { ...resolved.content, title: title() || t("titel.ohne") }, values: resolved.values, around };
      await drawChart(picture, shown.content, shown.values, { ...around, heading: 2 });
      showHints(now, resolved);
      showFiles();
    } catch (error) {
      if (mine !== round || stopped) return;
      shown = null;
      clear(hints);
      clear(files);
      const text = error instanceof MissingSeries ? t(`bild_fehlt.${error.reason}`) : errorText(error);
      clear(picture).append(el("div", { class: "gw-empty" }, el("p", { role: "alert" }, text), button(t("bild.nochmals"), draw)));
    } finally {
      if (mine === round) showBusy(false);
    }
  }
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(draw, PAUSE);
  };

  function showHints(now, resolved) {
    const names = Object.values(resolved.whole.series).map(({ short, label }) => short || label);
    const listed = (indexes) => indexes.map((index) => `«${names[index]}»`).join(", ");
    const found = [];
    const turned = turnedSeries(resolved.content, resolved.whole);
    if (turned.length) found.push(t("hinweis.dreht", { namen: listed(turned) }));
    const flat = flatSeries(resolved.content, resolved.whole);
    if (flat.length) found.push(t("hinweis.flach", { namen: listed(flat) }));
    if (resolved.isIncomplete) found.push(t("hinweis.marke"));
    const typed = [...new Set([title(), now.statement, setTitle ? "" : now.opinion, ...now.marks.map(({ text }) => text)].flatMap(typedNumbers))];
    if (typed.length) found.push(t("hinweis.getippt", { zahlen: typed.slice(0, 5).join(", ") }));
    clear(hints).append(
      found.length ? el("h3", {}, t("hinweis.titel")) : "",
      found.length
        ? el(
            "ul",
            {},
            found.map((text) => el("li", {}, text)),
          )
        : "",
    );
  }

  function showFiles() {
    const save = async (kind) => {
      const { content: drawn, values, around } = shown;
      try {
        saveFile(await chartFile(drawn, values, kind, around), `${fileName(title(), t("datei.grafik"))}.${kind}`);
        announce(t("nehmen.fertig"));
      } catch {
        announce(t("nehmen.ging_nicht"));
      }
    };
    clear(files).append(
      ...["png", "svg", "csv"].map((kind) => button(t(`nehmen.${kind}`), () => save(kind), { name: kind === "csv" ? "download" : "image" })),
    );
  }

  // ---- Die Angaben ------------------------------------------------------------------------------------------------------------------------------------------

  async function addSeries() {
    const now = content();
    const ref = await pickSeries(t, { offers, axis: axis(), taken: new Set(now.series.map((one) => one.ref)) });
    if (ref === null) return;
    const before = spanOf(now, offers);
    edit((draft) => {
      // Dieselbe Grösse nochmals zeigt gleich das nächste Szenario, sonst lägen zwei Linien aufeinander.
      const used = draft.series.filter((one) => one.ref === ref).map((one) => one.setting?.scenario);
      const setting = { scenario: ["base", "low", "high"].find((name) => !used.includes(name)) ?? "base", values: {} };
      draft.series.push({ id: newPart("series", draft.series), ref, ...(isRun({ ref }) ? { setting } : {}) });
      if (draft.form === "stacked" && !canStack(draft, offers)) draft.form = "line";
      // Zeigte das Bild bisher an einem Ende alles, tut es das auch mit der neuen Reihe. Hat die Person ein Jahr gewählt, bleibt es.
      const span = spanOf(draft, offers);
      if (before === null || now.x.from === before.from) draft.x.from = span.from;
      if (before === null || now.x.to === before.to) draft.x.to = Math.min(span.to, Math.max(LATER, before?.to ?? 0));
      if (draft.index_year !== undefined) draft.index_year = firstShared(draft) ?? draft.index_year;
    });
  }

  /** Das erste gezeigte Jahr, zu dem jede Reihe etwas hat. */
  function firstShared(draft) {
    const list = draft.series.map(({ ref }) => offerOf(offers, ref)).filter(Boolean);
    const from = Math.max(draft.x.from, ...list.map((one) => one.from));
    return from <= Math.min(...list.map((one) => one.to)) ? from : null;
  }
  const setIndex = (isOn) =>
    edit((draft) => {
      if (!isOn) delete draft.index_year;
      else {
        draft.form = "line";
        draft.index_year = firstShared(draft) ?? draft.x.from;
      }
    });
  const setForm = (next) =>
    edit((draft) => {
      draft.form = next;
      if (next !== "line") delete draft.index_year;
    });
  const wholeSpan = () =>
    edit((draft) => {
      draft.x = spanOf(draft, offers) ?? draft.x;
    });

  /** Mit welcher Einstellung rechnet das Modell diese Reihe? Drei Szenarien, dazu die eigenen Vorschläge. */
  function settingChoice(one) {
    const isOwn = Object.keys(one.setting.values).length > 0;
    const select = el(
      "select",
      { "aria-label": t("reihen.einstellung"), dataset: { key: `setting.${one.id}` } },
      ["base", "low", "high"].map((name) =>
        el("option", { value: name, selected: !isOwn && one.setting.scenario === name }, t(`einstellung.${name}`)),
      ),
      isOwn ? el("option", { value: "own", selected: true }, one.label || t("einstellung.eigene")) : null,
      proposals?.length
        ? el(
            "optgroup",
            { label: t("einstellung.vorschlaege") },
            proposals.map(({ id, title: name }) => el("option", { value: `id:${id}` }, name || t("titel.ohne"))),
          )
        : null,
    );
    select.addEventListener("change", async () => {
      const { value } = select;
      if (value === "own") return;
      let setting = { scenario: value, values: {} };
      let label = null;
      if (value.startsWith("id:")) {
        try {
          const { draft, title: name } = await call("GET", `/documents/${value.slice(3)}`);
          setting = structuredClone(draft.settings);
          label = (name || t("einstellung.eigene")).slice(0, LENGTH.label);
        } catch (error) {
          announce(errorText(error));
          drawForm();
          return;
        }
      }
      edit((draft) => {
        const own = draft.series.find(({ id }) => id === one.id);
        if (!own) return;
        own.setting = setting;
        if (label) own.label = label;
        else delete own.label;
      });
    });
    return select;
  }

  /** Wie eine Reihe in den Angaben heisst. Bei einem Vorschlag genügt die Kennung, sein Titel steht im Bild. */
  const nameOf = (one) => (isProposal(one) ? t("reihen.vorschlag", proposalOf(one)) : (offers.get(one.ref)?.name ?? null));

  function seriesRow(one, index, isLast) {
    const offer = offers.get(one.ref);
    const move = (by) =>
      edit((draft) => {
        const place = draft.series.findIndex(({ id }) => id === one.id);
        draft.series.splice(place + by, 0, ...draft.series.splice(place, 1));
      });
    const act = (name, label, run, isOff = false) =>
      el(
        "button",
        {
          type: "button",
          class: "a-icon",
          title: label,
          "aria-label": `${label}: ${nameOf(one) ?? one.ref}`,
          disabled: isOff,
          dataset: { key: `${name}.${one.id}` },
          onclick: run,
        },
        icon(name === "up" ? "down" : name, 18),
      );
    const label = isRun(one)
      ? el("input", {
          type: "text",
          maxlength: LENGTH.label,
          value: one.label ?? "",
          placeholder: t("reihen.name"),
          "aria-label": t("reihen.name"),
          dataset: { key: `label.${one.id}` },
          oninput: ({ target }) =>
            type((draft) => {
              const own = draft.series.find(({ id }) => id === one.id);
              if (target.value) own.label = target.value;
              else delete own.label;
            }, `label.${one.id}`),
        })
      : null;
    return el(
      "li",
      {},
      el("i", { class: `gf-dot gf-c-${COLOURS[index % COLOURS.length].slice(1)}`, "aria-hidden": "true" }),
      el(
        "div",
        {},
        el("b", {}, nameOf(one) ?? t("reihen.weg")),
        isProposal(one)
          ? el("a", { class: "p-hint", href: `/${one.ref.replace(":", "/")}`, target: "_blank", rel: "noopener" }, t("reihen.vorschlag_ansehen"))
          : null,
        offer?.fact ? el("a", { class: "p-hint", href: `/grafiken/${offer.fact.name}`, target: "_blank", rel: "noopener" }, offer.fact.title) : null,
      ),
      el(
        "span",
        { class: "gw-acts" },
        act("up", t("reihen.hoch"), () => move(-1), index === 0),
        act("down", t("reihen.runter"), () => move(1), isLast),
        act("cross", t("reihen.weg_damit"), () =>
          edit((draft) => {
            draft.series = draft.series.filter(({ id }) => id !== one.id);
            if (draft.form === "stacked" && !canStack(draft, offers)) draft.form = "line";
            if (axesOf(draft, offers).length < 2 && draft.series.length < 2) delete draft.index_year;
          }),
        ),
      ),
      isRun(one) ? el("div", { class: "gw-run" }, settingChoice(one), label) : null,
    );
  }

  /** Ein Feld für ein Jahr. Gilt erst, wenn die Person das Feld verlässt oder Enter drückt. Sonst zeichnete «19» schon ein Bild. */
  function yearField(name, label, value, { from, to }, set) {
    const input = el("input", { type: "number", min: from, max: to, step: 1, value, inputmode: "numeric", dataset: { key: name } });
    input.addEventListener("change", () => {
      const year = Math.round(Number(input.value));
      if (!input.value || !Number.isFinite(year)) input.value = value;
      else set(Math.min(to, Math.max(from, year)));
    });
    return field(label, input);
  }

  const words = (name, label, hint, { rows = 2, max }) => {
    const input = el("textarea", { rows, maxlength: max, dataset: { key: name } });
    input.value = content()[name] ?? "";
    input.addEventListener("input", () =>
      type((draft) => {
        if (input.value) draft[name] = input.value;
        else delete draft[name];
      }, name),
    );
    return [field(label, input, { hint }), input];
  };

  /** Setzt eine Marke in den Satz. Die Zahl kommt aus der Reihe, niemand tippt sie ab. */
  function numberTool(input) {
    const now = content();
    // Die Marke nennt die Kennung und nicht den Platz. So bleibt sie richtig, wenn jemand die Reihen umordnet oder eine entfernt.
    const list = now.series.map((one) => [one.id, [nameOf(one) ?? one.ref, one.label].filter(Boolean).join(", ")]);
    const series = el(
      "select",
      { "aria-label": t("satz.reihe"), dataset: { key: "mark.series" } },
      list.map(([value, name]) => el("option", { value }, name)),
    );
    const year = el("input", {
      type: "number",
      min: now.x.from,
      max: now.x.to,
      value: now.x.to,
      "aria-label": t("satz.jahr"),
      dataset: { key: "mark.year" },
    });
    const put = () => {
      const mark = `{${series.value}@${Math.round(Number(year.value))}}`;
      const at = input.selectionStart ?? input.value.length;
      input.setRangeText(mark, at, input.selectionEnd ?? at, "end");
      input.dispatchEvent(new Event("input"));
      input.focus();
    };
    return el("div", { class: "gw-number" }, series, year, button(t("satz.einsetzen"), put, { name: "plus" }));
  }

  function markRow(mark) {
    const { from, to } = content().x;
    const year = el("input", {
      type: "number",
      min: from,
      max: to,
      value: mark.x,
      "aria-label": t("marken.jahr"),
      dataset: { key: `mark.${mark.id}` },
    });
    const own = (draft) => draft.marks.find(({ id }) => id === mark.id);
    year.addEventListener("change", () =>
      edit((draft) => {
        own(draft).x = Math.min(to, Math.max(from, Math.round(Number(year.value)) || mark.x));
      }),
    );
    const text = el("input", {
      type: "text",
      maxlength: LENGTH.mark,
      value: mark.text ?? "",
      placeholder: t("marken.text"),
      "aria-label": t("marken.text"),
      dataset: { key: `text.${mark.id}` },
      oninput: ({ target }) =>
        type((draft) => {
          if (target.value) own(draft).text = target.value;
          else delete own(draft).text;
        }, `mark.${mark.id}`),
    });
    const remove = () =>
      edit((draft) => {
        draft.marks = draft.marks.filter(({ id }) => id !== mark.id);
      });
    return el(
      "li",
      {},
      year,
      text,
      el("button", { type: "button", class: "a-icon", title: t("marken.weg"), "aria-label": t("marken.weg"), onclick: remove }, icon("cross", 18)),
    );
  }

  const group = (heading, ...parts) => el("section", { class: "gw-group" }, el("h3", {}, heading), parts);

  function drawForm() {
    const active = form.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const now = content();
    const span = spanOf(now, offers);
    const parts = [];
    if (setTitle) {
      const input = el("input", { type: "text", maxlength: LENGTH.title, value: title(), dataset: { key: "title" } });
      input.addEventListener("input", () => {
        isTyping = true;
        setTitle(input.value);
        isTyping = false;
      });
      parts.push(group(t("titel.name"), field(t("titel.frage"), input, { hint: t("titel.hinweis") })));
    }
    parts.push(
      group(
        t("reihen.titel"),
        now.series.length
          ? el(
              "ol",
              { class: "gw-series" },
              now.series.map((one, index) => seriesRow(one, index, index === now.series.length - 1)),
            )
          : null,
        now.series.length < MOST.series
          ? button(t(now.series.length ? "reihen.noch_eine" : "reihen.dazu"), addSeries, { name: "plus" })
          : el("p", { class: "p-hint" }, t("reihen.voll", { zahl: MOST.series })),
      ),
    );
    if (span) {
      const wide = { from: span.from, to: span.to };
      const forms = ["line", "bar", ...(canStack(now, offers) || now.form === "stacked" ? ["stacked"] : [])];
      const isIndex = now.index_year !== undefined;
      const mixed = axesOf(now, offers).length > 1;
      const check = el("input", { type: "checkbox", checked: isIndex, dataset: { key: "index" }, onchange: () => setIndex(check.checked) });
      const [statement, sentence] = words("statement", t("satz.name"), t("satz.hinweis"), { max: LENGTH.statement });
      const [opinion] = words("opinion", t("text.name"), t("text.hinweis"), { rows: 4, max: LENGTH.opinion });
      parts.push(
        group(
          t("jahre.titel"),
          el(
            "div",
            { class: "gw-years" },
            yearField("x.from", t("jahre.von"), now.x.from, wide, (year) =>
              edit((draft) => {
                draft.x = { from: Math.min(year, draft.x.to - 1), to: draft.x.to };
              }),
            ),
            yearField("x.to", t("jahre.bis"), now.x.to, wide, (year) =>
              edit((draft) => {
                draft.x = { from: draft.x.from, to: Math.max(year, draft.x.from + 1) };
              }),
            ),
          ),
          now.x.from !== span.from || now.x.to !== span.to
            ? button(t("jahre.ganz_jahre", { von: span.from, bis: span.to }), wholeSpan)
            : el("p", { class: "p-hint" }, t("jahre.alles")),
        ),
        group(
          t("form.titel"),
          switcher(
            forms.map((name) => [name, t(`form.${name}`)]),
            now.form,
            setForm,
            t("form.titel"),
          ),
          now.series.length > 1 || isIndex ? el("label", { class: "p-check" }, check, el("span", {}, t("form.index"))) : null,
          isIndex
            ? yearField("index_year", t("form.index_jahr"), now.index_year, wide, (year) =>
                edit((draft) => {
                  draft.index_year = year;
                }),
              )
            : null,
          mixed && isIndex ? el("p", { class: "p-hint" }, t("form.index_warum")) : null,
        ),
        group(t("satz.titel"), statement, numberTool(sentence)),
        group(
          t("marken.titel"),
          el("p", { class: "p-hint" }, t("marken.hinweis")),
          now.marks.length ? el("ul", { class: "gw-marks" }, now.marks.map(markRow)) : null,
          now.marks.length < MOST.marks
            ? button(
                t("marken.dazu"),
                () =>
                  edit((draft) => {
                    draft.marks.push({ id: newPart("marks"), x: draft.x.to });
                  }),
                { name: "plus" },
              )
            : null,
        ),
        setTitle ? null : group(t("text.titel"), opinion), // auf einer Folie stünde sie nirgends
      );
    }
    clear(form).append(...parts.filter(Boolean));
    if (!isWritable()) for (const node of form.querySelectorAll("input, textarea, select, button")) node.disabled = true;
    if (active) form.querySelector(`[data-key="${CSS.escape(active)}"]`)?.focus();
  }

  function update() {
    if (!isTyping) drawForm();
    later();
  }

  drawForm();
  draw();
  // Die Vorschläge kommen nach, das Formular wartet nicht auf sie.
  loadProposals().then((list) => {
    proposals = list;
    if (!stopped && list.length && content().series.some(isRun)) drawForm();
  });
  return {
    update,
    stop() {
      stopped = true;
      clearTimeout(timer);
      stopKernel();
    },
  };
}
