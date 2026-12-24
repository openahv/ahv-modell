// Folien vorführen: gross im ganzen Fenster, auf Wunsch mit einer Sprechansicht in einem zweiten Fenster (Notizen, nächste Folie, Uhr). Und drucken.
//
// Die Sprechansicht ist ein leeres Fenster, das diese Seite füllt. Notizen verlassen den Browser dabei nie, und niemand muss sich dort anmelden.

import { clear, el, switcher } from "../bausteine.js";
import { composeSlide, drawPage } from "./folienbau.js";
import { toNode } from "./knoten.js";

const clock = (start) => {
  const seconds = Math.floor((Date.now() - start) / 1000);
  const two = (number) => String(number).padStart(2, "0");
  return `${Math.floor(seconds / 60)}:${two(seconds % 60)}`;
};

const KEYS = { ArrowRight: 1, PageDown: 1, " ": 1, Enter: 1, ArrowLeft: -1, PageUp: -1, Backspace: -1 };

/**
 * @param {{ t: Function, words: Function, content: object, pages: object[], about: object, first?: string | null, onEnd?: (id: string) => void }} setup
 *   t: Sätze der Werkstatt. words: Sätze der Grafiken. pages: aus composeDeck(). about: wie dort. first: mit dieser Folie beginnen
 */
export function present({ t, words, content, pages: composed, about, first = null, withSpeaker = false, onEnd = () => {} }) {
  const pages = [...composed];
  const scenarios = {};
  const start = Date.now();
  const caller = document.activeElement;
  let at = Math.max(
    0,
    pages.findIndex(({ id }) => id === first),
  );
  let speaker = null;
  const screen = el("div", { class: "gd-screen" });
  const position = el("output", {});
  const heard = el("p", { class: "nur-vorlesen", role: "status" });
  const note = el("p", { class: "gd-note", role: "status" }); // was nicht ging. Die Meldungen der Seite lägen hier hinter der Folie
  const choice = el("div", {});
  const button = (label, run) => el("button", { type: "button", onclick: run }, label);
  const previous = button(t("zeigen.zurueck"), () => go(-1));
  const next = button(t("zeigen.weiter"), () => go(1));
  const show = el(
    "div",
    { class: "gd-show", role: "dialog", "aria-modal": "true", "aria-label": t("zeigen.name"), tabindex: -1 },
    screen,
    el(
      "div",
      { class: "gd-tools" },
      previous,
      position,
      next,
      choice,
      button(t("zeigen.sprechen"), openSpeaker),
      button(t("zeigen.ende"), () => stop()),
    ),
    note,
    heard,
  );

  function draw() {
    const page = pages[at];
    clear(screen).append(toNode(drawPage(page, words)));
    position.textContent = `${at + 1} / ${pages.length}`;
    heard.textContent = `${at + 1}: ${page.title}`;
    previous.disabled = at === 0;
    next.disabled = at === pages.length - 1;
    clear(choice);
    if (page.scenario) {
      const options = ["low", "base", "high"].map((name) => [name, words(`szenario.${name}`)]);
      choice.append(switcher(options, scenarios[page.id] ?? page.scenario, change, t("zeigen.szenario")));
    }
    drawSpeaker();
  }
  async function change(name) {
    const { id } = pages[at];
    scenarios[id] = name;
    const wanted = name;
    try {
      const fresh = await composeSlide(content, id, { ...about, scenarios });
      if (scenarios[id] !== wanted) return; // inzwischen wählte jemand schon das nächste
      const place = pages.findIndex((page) => page.id === id);
      // Die Knöpfe zeigen weiter alle drei Szenarien, auch wenn die Folie jetzt eines davon zeigt.
      pages.splice(place, 1, ...fresh);
      if (pages[at]?.id === id) draw();
    } catch {
      delete scenarios[id];
      note.textContent = t("zeigen.szenario_ging_nicht");
      draw();
    }
  }
  function go(by) {
    const wanted = Math.min(pages.length - 1, Math.max(0, at + by));
    if (wanted === at) return;
    at = wanted;
    note.textContent = "";
    draw();
  }
  function onKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      stop();
      return;
    }
    // Auf einem Knopf drücken Leertaste und Enter den Knopf.
    if ([" ", "Enter"].includes(event.key) && event.target.closest?.("button")) return;
    const by = KEYS[event.key] ?? { Home: -Infinity, End: Infinity }[event.key];
    if (by === undefined) {
      if (event.key === "Tab" && event.currentTarget === document) keepInside(event);
      return;
    }
    event.preventDefault();
    go(by);
  }
  /** Der Fokus bleibt in der Vorführung. */
  function keepInside(event) {
    const stops = [...show.querySelectorAll("button:not(:disabled)")];
    const [head, last] = [stops[0], stops.at(-1)];
    const out = event.shiftKey ? document.activeElement === head || document.activeElement === show : document.activeElement === last;
    if (!out && show.contains(document.activeElement)) return;
    event.preventDefault();
    (event.shiftKey ? last : head).focus();
  }

  // ---- Sprechansicht -----------------------------------------------------------------------------------------------------------------------------------------

  let timer = null;
  function openSpeaker() {
    if (speaker && !speaker.closed) {
      speaker.focus();
      return;
    }
    speaker = open("", "", "popup,width=1000,height=720");
    if (!speaker) {
      note.textContent = t("zeigen.kein_fenster");
      return;
    }
    note.textContent = "";
    const other = speaker.document;
    other.title = t("zeigen.sprechen");
    other.documentElement.lang = document.documentElement.lang;
    for (const sheet of document.querySelectorAll('link[rel="stylesheet"]')) {
      const link = other.createElement("link");
      Object.assign(link, { rel: "stylesheet", href: sheet.href });
      other.head.append(link);
    }
    other.addEventListener("keydown", onKey);
    clearInterval(timer);
    timer = setInterval(() => {
      if (speaker?.closed) clearInterval(timer);
      else for (const node of other.querySelectorAll(".gd-clock")) node.textContent = clock(start);
    }, 1000);
    drawSpeaker();
  }
  function drawSpeaker() {
    if (!speaker || speaker.closed) return;
    const [page, after] = [pages[at], pages[at + 1]];
    const part = (name, heading, content_) => el("section", { class: name }, el("h2", {}, heading), content_);
    const view = el(
      "main",
      { class: "gd-speaker" },
      el(
        "div",
        {},
        part("gd-now", t("zeigen.jetzt", { nummer: at + 1, zahl: pages.length }), toNode(drawPage(page, words))),
        el(
          "div",
          { class: "p-buttons" },
          el("button", { type: "button", class: "knopf-leise", disabled: at === 0, onclick: () => go(-1) }, t("zeigen.zurueck")),
          el("button", { type: "button", class: "knopf", disabled: !after, onclick: () => go(1) }, t("zeigen.weiter")),
        ),
        part("", t("zeigen.notizen"), el("p", { class: "gd-words" }, page.notes || t("zeigen.keine_notizen"))),
      ),
      el(
        "div",
        {},
        part("", t("zeigen.zeit"), el("p", { class: "gd-clock" }, clock(start))),
        part("gd-next", t("zeigen.danach"), after ? toNode(drawPage(after, words)) : el("p", {}, t("zeigen.letzte"))),
        page.hints.length
          ? part(
              "",
              t("hinweis.titel"),
              page.hints.map((text) => el("p", {}, text)),
            )
          : null,
      ),
    );
    speaker.document.body.replaceChildren(speaker.document.adoptNode(view));
  }

  // ---- Anfang und Ende ----------------------------------------------------------------------------------------------------------------------------------------

  function stop() {
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("fullscreenchange", onFullscreen);
    clearInterval(timer);
    speaker?.close();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    show.remove();
    onEnd(pages[at].id);
    caller?.focus?.();
  }
  // Escape beendet zuerst das Vollbild, und davon erfährt die Seite nur so.
  let wasFull = false;
  function onFullscreen() {
    if (wasFull && !document.fullscreenElement) stop();
    wasFull = document.fullscreenElement !== null;
  }
  if (withSpeaker) openSpeaker(); // zuerst, denn ein neues Fenster darf nur gleich nach dem Klick aufgehen
  document.body.append(show);
  document.addEventListener("keydown", onKey);
  document.addEventListener("fullscreenchange", onFullscreen);
  draw();
  show.focus();
  if (!withSpeaker) show.requestFullscreen?.().catch(() => {}); // geht es nicht, füllt die Folie einfach das Fenster
  return { stop, go };
}

/** Druckt alle Folien, jede auf eine eigene Seite. Im Fenster des Browsers wählt die Person «Als PDF speichern». Notizen sind nicht dabei. */
export async function printPages(pages, words, title) {
  const sheet = el(
    "div",
    { class: "gd-print" },
    pages.map((page) => el("section", {}, toNode(drawPage(page, words)))),
  );
  const before = document.title;
  document.body.append(sheet);
  document.title = title || before; // so heisst die Datei
  const end = () => {
    sheet.remove();
    document.title = before;
  };
  addEventListener("afterprint", end, { once: true });
  await document.fonts?.ready;
  window.print();
}
