// Private Notizen auf jeder anderen Seite, nur für Angemeldete. Wer einen Satz markiert, kann dazu etwas notieren. Wo schon eine Notiz hängt, steht eine
// gelbe Marke. Alles andere geht über «Notizen zu dieser Seite» im Menü beim Namen, auch ohne Maus.
//
// rahmen.js lädt diese Datei erst, wenn jemand angemeldet ist. An der Seite selbst ändert sie nichts ausser den Marken, und die gehören nicht zum Text.

import { isPreview, standFor } from "../api.js";
import { closePanel, el, icon, openPanel, ready } from "../bausteine.js";
import { currentModel } from "../modell.js";
import { isOwnDevice, onSessionChange } from "../sitzung.js";
import { textsOf } from "../texte.js";
import { anchorOfAddress, findQuote, lookUp, openDirectory, quoteFrom, readAnchor } from "./anker.js";
import { openDevice } from "./geraet.js";
import { offerNote } from "./markieren.js";
import { startNotebook } from "./notizbuch.js";
import { showNotes } from "./notizen.js";
import { sendLeft } from "./speichern.js";
import { newsOfPlace, newsOfQuote } from "./zettel.js";

const PLACES = "h1, h2[id], h3[id], details[id], [data-anker]";
const LONGEST = 160; // Zeichen im Namen eines Orts
const OWN_KIND = { grafik: "chart", folien: "deck" }; // Was diese Seiten bearbeiten, schicken sie selbst (grafiken/werkbank.js)
const short = (text) => {
  const words = text.replace(/\s+/g, " ").trim();
  return words.length > LONGEST ? `${words.slice(0, LONGEST - 2).trimEnd()} …` : words;
};

/** Wie diese Seite heisst, zum Beispiel «index» oder «entscheide/C-1-rentenalter». */
export const pageName = (path = location.pathname) => path.replace(/^\//, "").replace(/\.html$/, "") || "index";

/** Der Text eines Knotens ohne die eigenen Marken. */
const plain = (node) => {
  const copy = node.cloneNode(true);
  for (const extra of copy.querySelectorAll("[data-extra]")) extra.remove();
  return short(copy.textContent);
};

/**
 * Alles auf dieser Seite, woran eine Notiz hängen kann, von oben nach unten.
 * @returns {{ anchor: string, label: string, name: string, node: Element }[]} label steht später bei der Notiz und nennt auch die Seite, name genügt hier
 */
export function placesHere(main, page = pageName()) {
  const title = main.querySelector("h1") ? plain(main.querySelector("h1")) : "";
  const found = new Map();
  for (const node of main.querySelectorAll(PLACES)) {
    let anchor = node.dataset.anker ?? anchorOfAddress(`${page}.html${node.nodeName === "H1" ? "" : `#${node.id}`}`);
    let label = plain(node);
    const [code] = /^[A-Z]-\d+\.\d+/.exec(label) ?? [];
    if (node.nodeName === "DETAILS") {
      if (anchor.startsWith("text:")) continue; // nur zum Aufklappen da
      label = plain(node.querySelector("summary > span") ?? node.querySelector("summary"));
    }
    if (node.dataset.anker) label = plain(node.querySelector("figcaption, h1, h2, h3") ?? node) || title;
    if (page.startsWith("entscheide/") && code) anchor = `entscheid:${code}`;
    const name = label;
    if (node.nodeName !== "H1" && anchor.startsWith("text:")) label = short(`${title}: ${label}`);
    if (!found.has(anchor)) found.set(anchor, { anchor, label, name, node });
  }
  return [...found.values()];
}

/** @param {{ id: string, can: string[] }} member @param {{ go?: (address: string) => void }} [more] go: für Tests */
export async function start(member, { go = (address) => location.assign(address) } = {}) {
  const main = document.querySelector("main");
  if (!main || pageName() === "arbeitsplatz") return null; // dort gibt es sie schon
  if (!member.can.includes("save")) return null; // Einem gesperrten Konto gibt der Server keine Notizen heraus. Eine leere Liste sagte, es gebe keine
  const [t, model] = await Promise.all([textsOf("notizen"), currentModel(), ready()]);
  if (!document.querySelector('link[href$="plattform/notizen.css"]'))
    document.head.append(el("link", { rel: "stylesheet", href: `${document.body.dataset.root ?? "/"}css/plattform/notizen.css` }));
  // Was von hier ins Konto geht, trägt ab jetzt die Kennung dieser Person. Hat sich inzwischen jemand anderes angemeldet, nimmt es der Server nicht an.
  standFor(member.id);
  onSessionChange((now, { elsewhere }) => {
    if (now || elsewhere) standFor(now?.id ?? null); // lief nur die Sitzung ab, wartet hier vielleicht noch etwas auf dieselbe Person
  });
  const device = await openDevice(member.id, { own: isOwnDevice(), preview: isPreview() });
  const notebook = await startNotebook(member, { device });
  sendLeft(member, device, { except: OWN_KIND[pageName()] });
  let panel = null;
  let touched = null; // wo die Person zuletzt hingriff
  let known = null; // die Orte auf dieser Seite, bis sie sich ändert
  const looked = new Map(); // Kennung der Notiz -> { of, news }: was sich an ihrem Ort geändert hat

  // ---- Orte -----------------------------------------------------------------------------------------------------------------------------------

  function places() {
    known ??= placesHere(main);
    return known;
  }
  const placeAt = (anchor) => places().find((one) => one.anchor === anchor) ?? null;
  /** Der Ort, zu dem ein Knoten gehört: der nächste Ort, der ihn enthält, sonst die letzte Überschrift davor. */
  function placeOf(node) {
    let last = null;
    for (const place of places()) {
      if (place.node.contains(node) && !/^H\d$/.test(place.node.nodeName)) return place;
      if (/^H\d$/.test(place.node.nodeName) && (place.node.contains(node) || place.node.compareDocumentPosition(node) & 4)) last = place; // 4: node kommt danach
    }
    return last;
  }
  /** Woran die Person gerade ist: am markierten Satz, dort, wo sie zuletzt hingriff, am offenen Eintrag oder am Abschnitt, den sie liest. */
  function placeNow() {
    const selected = placeOfSelection();
    if (selected) return selected;
    const isSeen = (node, share) => {
      const { top, bottom } = node.getBoundingClientRect();
      return bottom > 0 && top < innerHeight * share;
    };
    if (touched?.isConnected && isSeen(touched, 1)) return placeOf(touched);
    const isOpen = ({ node }) => node.nodeName === "DETAILS" && node.open && isSeen(node, 0.5);
    const isPassed = ({ node }) => /^H\d$/.test(node.nodeName) && node.getBoundingClientRect().top < innerHeight * 0.4;
    return places().findLast(isOpen) ?? places().findLast(isPassed) ?? places()[0] ?? null;
  }
  function placeOfSelection() {
    const selection = getSelection();
    if (!selection?.rangeCount || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0);
    if (!main.contains(range.commonAncestorContainer)) return null;
    const place = placeOf(range.startContainer);
    const detail = place && quoteFrom(place.node, range);
    return detail ? { ...place, detail } : null;
  }

  // ---- Die Liste --------------------------------------------------------------------------------------------------------------------------------

  const isHere = (note) => placeAt(note.anchor) !== null;
  function newsOf(note) {
    const of = JSON.stringify([note.anchor, note.anchor_detail]);
    const before = looked.get(note.id);
    if (before?.of === of) return before.news;
    const place = placeAt(note.anchor);
    const quote = note.anchor_detail?.quote;
    looked.set(note.id, { of, news: place && quote ? newsOfQuote(place.node, note.anchor_detail) : null });
    if (place === null)
      newsOfPlace(note).then((news) => {
        if (news === null) return;
        looked.set(note.id, { of, news });
        panel?.draw();
      });
    return looked.get(note.id).news;
  }

  function show(note) {
    const place = placeAt(note.anchor);
    for (let up = place.node.closest("details"); up; up = up.parentElement.closest("details")) up.open = true;
    const { range } = note.anchor_detail?.quote ? findQuote(place.node, note.anchor_detail) : { range: null };
    globalThis.CSS?.highlights?.set("openahv-notiz", new Highlight(...(range ? [range] : [])));
    (range?.startContainer.parentElement ?? place.node).scrollIntoView({ block: "center" });
  }
  async function goTo(note) {
    if (globalThis.matchMedia?.("(max-width: 48rem)").matches) closePanel(); // dort liegt die Liste über der ganzen Seite
    if (isHere(note)) return show(note);
    if (note.anchor.startsWith("baustein:")) return go(`/arbeitsplatz#${note.document}`);
    if (note.anchor.startsWith("vorschlag:")) return go(`/vorschlag/${readAnchor(note.anchor).name.split("#")[0]}`);
    const directory = await openDirectory().catch(() => null);
    const address = directory && lookUp(directory, note.anchor).address;
    if (address) go(`${document.body.dataset.root ?? "/"}${address}`);
  }

  function open(place = placeNow()) {
    bubble.hide();
    if (panel) panel.choose(place);
    else {
      const host = el("div", {});
      openPanel(t("notizen.titel"), host, {
        onClose() {
          panel.stop();
          panel = null;
          globalThis.CSS?.highlights?.delete("openahv-notiz");
        },
      });
      panel = showNotes(host, {
        t,
        notebook,
        model: { version: model.version, commit: model.commit },
        mayWrite: true,
        groups: [
          { name: "seite", has: isHere },
          { name: "alle", has: () => true },
        ],
        place,
        places,
        news: newsOf,
        onGo: goTo,
      });
    }
    if (place) panel.write();
  }

  // ---- Auf der Seite ------------------------------------------------------------------------------------------------------------------------------

  const flags = new Map(); // Ort -> Knopf
  function drawFlags() {
    const counts = notebook.countAt(null);
    for (const note of notebook.all) if (note.document !== null) counts.set(note.anchor, (counts.get(note.anchor) ?? 0) + 1);
    let total = 0;
    for (const { anchor, label, node } of places()) {
      const count = counts.get(anchor) ?? 0;
      total += count;
      const summary = node.nodeName === "DETAILS" ? node.querySelector("summary") : null;
      if (summary && summary.dataset.notes !== (count ? String(count) : undefined)) {
        if (count) summary.dataset.notes = String(count);
        else delete summary.dataset.notes;
      }
      const old = flags.get(anchor);
      if (count === 0) {
        old?.remove();
        flags.delete(anchor);
        continue;
      }
      const name = count === 1 ? t("blatt.eine", { ort: label }) : t("blatt.anzahl", { zahl: count, ort: label });
      if (old?.isConnected && old.dataset.name === name) continue;
      old?.remove();
      const flag = el(
        "button",
        { type: "button", class: "n-flag", "aria-label": name, title: name, dataset: { extra: "", name }, onclick: () => open(placeAt(anchor)) },
        icon("note", 15),
        count > 1 ? String(count) : null,
      );
      flags.set(anchor, flag);
      if (summary) summary.after(flag);
      else node.append(flag);
    }
    entry.textContent = total ? t("seite.menue_zahl", { zahl: total }) : t("seite.menue");
  }

  const bubble = offerNote({ label: t("seite.markiert"), root: () => main, isBusy: () => panel !== null, onPick: () => open(placeOfSelection()) });

  const entry = el("button", { type: "button", class: "p-link" });
  entry.addEventListener("click", () => {
    entry.closest("details").open = false;
    open();
  });
  document.querySelector("#p-account li")?.after(el("li", {}, entry));
  main.addEventListener("pointerdown", ({ target }) => {
    touched = target;
  });
  notebook.subscribe(drawFlags);
  drawFlags();
  // Manche Seiten zeichnen ihre Liste erst später, zum Beispiel die Quellen.
  let timerOfFlags = null;
  new MutationObserver((changes) => {
    const isOwn = ({ addedNodes, removedNodes }) => [...addedNodes, ...removedNodes].every((node) => node.dataset?.extra !== undefined);
    if (changes.every(isOwn)) return;
    known = null;
    looked.clear();
    clearTimeout(timerOfFlags);
    timerOfFlags = setTimeout(drawFlags, 300);
  }).observe(main, { childList: true, subtree: true });
  return { open, notebook };
}
