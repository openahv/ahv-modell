// Ein Feld für alles, mit Strg K: eigene Notizen, Teile der Begründung, Vorschläge, Quellen, Entscheide, Seiten und Befehle. Gesucht wird nur im Browser.
// Kein Wort davon geht an den Server.
//
// Woher die Treffer kommen, sagt der Aufrufer in Gruppen: { name, find(words, typed) }. Ein Treffer ist { title, hint, run }.

import { fold, matches, search } from "../../suchlogik.js";
import { el, icon } from "../bausteine.js";

const MOST = 6; // je Gruppe
const MOST_WITHOUT_WORDS = 12;
// In dieser Reihenfolge stehen die Gruppen da: zuerst das Eigene, dann die Befehle, dann, was es auf der Seite sonst gibt.
const ORDER = ["jahr", "regler", "notiz", "begruendung", "vorschlag", "befehl", "quelle", "entscheid", "seite"];

/**
 * Eine Gruppe aus einer Liste, die schon da ist.
 * @param {string} name @param {T[]} list @param {(item: T) => { text: string, title: string, hint?: string, run: () => void }} read
 * @param {{ synonyms?: () => object, isQuiet?: boolean }} [more] synonyms: Alltagswörter aus dem Verzeichnis, damit «Rentenalter» auch «Referenzalter»
 *   findet. isQuiet: steht erst da, wenn jemand etwas tippt
 * @template T
 */
export function groupOf(name, list, read, { synonyms = () => ({}), isQuiet = false } = {}) {
  const items = list.map(read).map((item) => ({ ...item, folded: fold(`${item.title} ${item.text ?? ""}`) }));
  return {
    name,
    find: (typed) => (typed ? items.filter(({ folded }) => matches(folded, typed, synonyms())) : isQuiet ? [] : items),
  };
}

/** Quellen, Entscheide und Seiten aus dem Verzeichnis der Seite. @param {object} index daten/suche.json */
export function groupsOfSite(index, open) {
  const kindOf = ({ a }) => (a === "quelle" || a === "entscheid" ? a : "seite");
  let last = { typed: null, hits: [] };
  const hits = (typed) => {
    if (last.typed !== typed) last = { typed, hits: search(index, typed) };
    return last.hits;
  };
  return ["quelle", "entscheid", "seite"].map((name) => ({
    name,
    find: (typed) =>
      typed
        ? hits(typed)
            .filter((entry) => kindOf(entry) === name)
            .map((entry) => ({ title: entry.t, hint: name === "seite" ? "" : entry.s, run: () => open(entry) }))
        : [],
  }));
}

/**
 * Öffnet das Feld.
 * @param {{ t: Function, groups: { name: string, find: (typed: string) => { title: string, hint?: string, run: () => void }[] }[], only?: string | null }} setup
 *   only: nur diese Gruppe
 * @returns {{ refresh: (groups: object[]) => void }} refresh: weitere Gruppen sind jetzt da
 */
export function openFinder({ t, groups, only = null }) {
  let shown = [];
  let at = 0;
  const list = el("div", { class: "f-hits", id: "f-hits", role: "listbox", "aria-label": t("finden.treffer") });
  const status = el("p", { class: "nur-vorlesen", role: "status" });
  const input = el("input", {
    type: "text",
    role: "combobox",
    "aria-expanded": "true",
    "aria-controls": "f-hits",
    "aria-autocomplete": "list",
    "aria-label": t("finden.eingabe"),
    placeholder: t("finden.eingabe"),
    autocomplete: "off",
    spellcheck: "false",
  });

  const take = (hit) => {
    dialog.close();
    hit?.run();
  };
  function mark(next) {
    at = shown.length ? (next + shown.length) % shown.length : 0;
    for (const [index, { node }] of shown.entries()) node.setAttribute("aria-selected", String(index === at));
    if (shown.length) input.setAttribute("aria-activedescendant", shown[at].node.id);
    else input.removeAttribute("aria-activedescendant");
    shown[at]?.node.scrollIntoView?.({ block: "nearest" });
  }
  function draw() {
    const typed = input.value.trim();
    shown = [];
    const parts = groups
      .filter(({ name }) => only === null || name === only)
      .toSorted((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name))
      .map(({ name, find }) => {
        const hits = find(typed).slice(0, typed || only ? MOST : MOST_WITHOUT_WORDS);
        if (!hits.length) return null;
        const nodes = hits.map((hit) => {
          const node = el(
            "div",
            { class: "f-hit", role: "option", id: `f-${shown.length}`, "aria-selected": "false" },
            el("span", { class: "f-title" }, hit.title),
            hit.hint ? el("span", { class: "f-hint" }, hit.hint) : null,
          );
          node.addEventListener("click", () => take(hit));
          shown.push({ node, hit });
          return node;
        });
        return el(
          "div",
          { role: "group", "aria-label": t(`finden.${name}`) },
          el("p", { class: "f-kind", "aria-hidden": "true" }, t(`finden.${name}`)),
          nodes,
        );
      })
      .filter(Boolean);
    list.replaceChildren(...(parts.length ? parts : [el("p", { class: "p-empty" }, t("finden.nichts"))]));
    status.textContent = typed ? (shown.length ? t("finden.anzahl", { zahl: shown.length }) : t("finden.nichts")) : "";
    mark(0);
  }

  input.addEventListener("input", draw);
  input.addEventListener("keydown", (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      mark(at + step);
    } else if (event.key === "Enter") {
      event.preventDefault();
      take(shown[at]?.hit);
    }
  });
  const dialog = el(
    "dialog",
    { class: "f-dialog", "aria-label": t("finden.titel") },
    el(
      "div",
      { class: "f-field" },
      icon("search", 18),
      input,
      el("button", { type: "button", class: "knopf-leise p-small", onclick: () => dialog.close() }, t("fenster.schliessen")),
    ),
    status,
    list,
  );
  dialog.addEventListener("close", () => dialog.remove());
  dialog.addEventListener("click", (event) => event.target === dialog && dialog.close());
  document.body.append(dialog);
  draw();
  dialog.showModal();
  input.focus();
  return {
    refresh(next) {
      groups = next;
      if (dialog.isConnected) draw();
    },
  };
}
