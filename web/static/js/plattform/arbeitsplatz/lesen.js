// Etwas nachlesen, ohne die Arbeit zu verlassen: eine Quelle, einen Entscheid, eine Annahme oder einen Abschnitt einer anderen Seite, in der Spalte rechts.
// Wer die Seite wechselt, wartet nachher wieder auf das Modell.

import { el, patiently } from "../bausteine.js";
import { loadData, loadPage } from "../daten.js";
import { formatDay } from "../zahlen.js";
import { readAnchor, sectionOf } from "./anker.js";

const HEADING = /^H([1-6])$/;
const DROPPED = "script, style, form, svg:not([role]), [data-extra], [hidden]";
const KINDS = ["law", "dataset", "publication"];

/** Was zu einer Stelle gehört: von der Überschrift bis zur nächsten gleich grossen. Bei einem Entscheid steht die Marke im Absatz davor. */
function nodesOf(start) {
  const heading = HEADING.test(start.nodeName) ? start : start.closest("p")?.nextElementSibling;
  if (!heading || !HEADING.test(heading.nodeName)) return [start];
  const [, level] = HEADING.exec(heading.nodeName);
  const nodes = [];
  for (let node = heading.nextElementSibling; node; node = node.nextElementSibling) {
    const size = HEADING.exec(node.nodeName)?.[1] ?? (node.querySelector("a[id]") && node.textContent.trim() === "" ? "0" : null);
    if (size !== null && size <= level) break;
    nodes.push(node);
  }
  return nodes;
}

/** Eine Kopie für die Spalte: ohne Kennungen und Knöpfe, Links gehen in einem neuen Fenster auf. */
function copyOf(node, address) {
  const copy = document.importNode(node, true);
  const inside = (names) => copy.querySelectorAll(names);
  for (const one of inside(DROPPED)) one.remove();
  for (const one of inside("[id]")) one.removeAttribute("id");
  copy.removeAttribute("id");
  for (const one of inside("button")) one.replaceWith(...one.childNodes);
  for (const link of inside("a[href]")) {
    link.href = new URL(link.getAttribute("href"), address).href;
    link.target = "_blank";
    link.rel = "noopener";
  }
  return copy;
}

const paragraph = (label, text) => (text ? el("p", {}, label ? el("b", {}, `${label}: `) : null, text) : null);
const outside = (address, label) => el("p", {}, el("a", { href: address, target: "_blank", rel: "noopener" }, label));

const DRAWN = {
  async quelle(t, name) {
    const source = (await loadData("annahmen")).sources[name];
    if (!source) return null;
    const kind = KINDS.includes(source.kind) ? t(`quellenart.${source.kind}`) : null;
    return [
      el("p", {}, [source.publisher, kind, t("lesen.abgerufen", { tag: formatDay(source.retrieved) })].filter(Boolean).join(", ")),
      paragraph(t("lesen.fundstelle"), source.table),
      source.url?.startsWith("https://") ? outside(source.url, t("lesen.original")) : null,
    ];
  },
  async regler(t, name) {
    const entry = (await loadData("annahmen")).parameters[name];
    if (!entry) return null;
    return [el("p", {}, entry.description), paragraph(t("lesen.warum"), entry.rationale), paragraph(t("lesen.einheit"), entry.unit)];
  },
  async annahme(t, name) {
    const known = (await loadData("unsicher")).assumptions.find(({ id }) => id === name);
    if (!known) return null;
    return [
      el("p", {}, known.question),
      paragraph(t("lesen.modell"), known.base_text),
      paragraph(t("lesen.warum_unsicher"), known.why),
      paragraph(t("lesen.klaeren"), known.who),
    ];
  },
};

/** Was an einem Ort steht, als Knoten, oder null, wenn es nicht lädt. Der Entscheid und der Abschnitt kommen von der Seite selbst. */
export async function contentAt(t, { anchor, address }) {
  const read = readAnchor(anchor);
  if (read && read.kind in DRAWN) return DRAWN[read.kind](t, read.name);
  const [file, id = null] = address.split("#");
  const page = await loadPage(file.replace(/\.html$/, ""));
  const start = page && sectionOf(page, id === null ? file : `${file}#${id}`);
  if (!start) return null;
  const from = new URL(`${document.body.dataset.root ?? "/"}${address}`, location.href);
  return nodesOf(start)
    .filter((node) => !node.matches(DROPPED))
    .map((node) => copyOf(node, from));
}

/**
 * @param {HTMLElement} host
 * @param {{ t: Function, place: { anchor: string, address: string, title: string }, onEvidence?: (() => void) | null, onNote?: (() => void) | null }} setup
 *   onEvidence: Knopf «Als Beleg nehmen». onNote: Knopf «Notiz dazu»
 * @returns {{ papers: HTMLElement, text: HTMLElement }} papers: der Platz für Notizen, zwischen Knöpfen und Text. text: worin man einen Satz markieren kann
 */
export function showReading(host, { t, place, onEvidence = null, onNote = null }) {
  const papers = el("div", { class: "l-notes" });
  const text = el("div", { class: "l-text" });
  patiently(
    text,
    () => contentAt(t, place),
    (nodes) => nodes,
    { empty: el("p", { class: "p-empty" }, t("lesen.nicht_da")) },
  );
  const button = (label, run) => (run ? el("button", { type: "button", class: "knopf-leise p-small", onclick: run }, label) : null);
  host.append(
    el(
      "div",
      { class: "p-buttons l-tools" },
      button(t("lesen.als_beleg"), onEvidence),
      button(t("lesen.notiz"), onNote),
      el("a", { href: `${document.body.dataset.root ?? "/"}${place.address}`, target: "_blank", rel: "noopener" }, t("lesen.neues_fenster")),
    ),
    papers,
    text,
  );
  return { papers, text };
}
