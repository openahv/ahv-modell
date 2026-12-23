// Kopf jeder Seite: die Suche über die ganze Seite und die Navigationsleiste.
// Der Suchindex (daten/suche.json) wird erst geladen, wenn jemand die Suche öffnet.

import { el, loadJson, root } from "./kern.js";
import { grouped, search } from "./suchlogik.js";

// Der Name der Stelle, zu der die Adresse führt. Der Browser schreibt Umlaute darin als «%C3%BC».
function targetName() {
  try {
    return decodeURIComponent(location.hash.slice(1));
  } catch {
    return location.hash.slice(1);
  }
}

// Ein Link auf eine Stelle in einem zugeklappten Abschnitt klappt ihn auf.
function openTarget() {
  const id = targetName();
  const target = id && !id.includes("=") ? document.getElementById(id) : null; // «=»: Einstellungen, keine Stelle
  if (!target) return;
  for (let block = target.closest("details"); block; block = block.parentElement?.closest("details")) block.open = true;
  target.scrollIntoView();
}

openTarget();
addEventListener("hashchange", openTarget);

const LIMIT = 6; // Treffer je Art, bevor «… und weitere» steht

const dialog = document.getElementById("suche");
const field = document.getElementById("suche-feld");
const status = document.getElementById("suche-stand");
const results = document.getElementById("suche-treffer");
const opener = document.getElementById("suche-auf");
let texts = null;
let index = null;

function text(key, vars = {}) {
  return texts[key].replace(/\{([a-z_]+)\}/g, (match, name) => (name in vars ? vars[name] : match));
}

function resultLink(entry) {
  return el(
    "li",
    {},
    el(
      "a",
      { href: root + entry.u },
      el("span", { class: "suche-titel" }, entry.t),
      entry.s ? el("span", { class: "suche-zeile" }, entry.s) : null,
    ),
  );
}

function render() {
  const query = field.value.trim();
  results.replaceChildren();
  if (!index) return;
  if (!query) {
    status.textContent = text("suche.leer");
    return;
  }
  const hits = search(index, query);
  status.textContent = hits.length ? text("suche.anzahl", { zahl: hits.length }) : text("suche.keine", { wort: query });
  for (const group of grouped(index, hits, LIMIT)) {
    results.append(
      el("h3", {}, group.label),
      el("ul", {}, group.entries.map(resultLink)),
      group.more ? el("p", { class: "klein" }, text("suche.weitere", { zahl: group.more })) : null,
    );
  }
}

async function open() {
  if (dialog.open) return;
  dialog.showModal();
  field.select();
  try {
    index = index ?? (await loadJson("suche"));
    render();
  } catch (error) {
    console.error(error);
    status.textContent = text("suche.fehler");
  }
}

// Pfeiltasten gehen vom Feld durch die Treffer und zurück.
function moveFocus(step) {
  const stops = [field, ...results.querySelectorAll("a")];
  const next = stops[stops.indexOf(document.activeElement) + step];
  if (next) next.focus();
}

function typing(target) {
  return target.closest("input, textarea, select, [contenteditable]") !== null;
}

async function start() {
  texts = await loadJson("texte");
  opener.hidden = false;
  opener.addEventListener("click", open);
  document.getElementById("suche-zu").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  field.addEventListener("input", render);
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      moveFocus(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" && event.target === field) {
      results.querySelector("a")?.click();
    }
  });
  // Ein Treffer auf derselben Seite ändert nur den Anker: Die Suche schliesst sich, die Seite springt.
  results.addEventListener("click", (event) => {
    if (event.target.closest("a")) dialog.close();
  });
  document.addEventListener("keydown", (event) => {
    const shortcut = (event.key === "/" && !typing(event.target)) || (event.key === "k" && (event.ctrlKey || event.metaKey));
    if (shortcut && !event.altKey) {
      event.preventDefault();
      open();
    }
  });
  // Auf schmalen Bildschirmen steht die Navigation hinter einem Menüknopf (nur mit Skript; ohne Skript
  // läuft sie in einer Zeile, die sich seitlich schieben lässt).
  const bar = document.querySelector(".leiste");
  const menu = document.getElementById("menue-auf");
  menu.hidden = false;
  bar.classList.add("menue-js");
  const toggle = (open) => {
    bar.classList.toggle("menue-offen", open);
    menu.setAttribute("aria-expanded", String(open));
  };
  menu.addEventListener("click", () => toggle(!bar.classList.contains("menue-offen")));
  bar.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && bar.classList.contains("menue-offen")) {
      toggle(false);
      menu.focus();
    }
  });
}

start().catch((error) => console.error(error));
