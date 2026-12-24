// VORLÄUFIG (133): die Suche mit fertigen Antworten, noch ohne KI. Sie bleibt auch danach der Weg, wenn die KI fehlt oder die Tagesmenge aufgebraucht ist.
//
// Treffer erscheinen schon beim Tippen. Ist der beste eine fertige Antwort, steht sie offen da. Alles läuft im Browser, keine Frage geht hinaus.

import { laeufe, openWoher, start } from "../../kern.js";
import { knowledge, placeOf, searchSite } from "../../suchlogik.js";
import { announce, clear, el, field, icon, ready } from "../bausteine.js";
import { textsOf } from "../texte.js";

const PAUSE = 250; // Millisekunden ohne Taste, bis die Suche läuft
const SHORTEST = 3; // ab so vielen Zeichen sucht sie beim Tippen
const HITS = 5;
const WEAK_HITS = 3; // so viele entfernte Treffer, wenn nichts genau passt

const root = () => document.body.dataset.root ?? "";

// Der Stil kommt mit diesem Skript. Hilfe und Suche im Kopf gibt es auf jeder Seite, geöffnet werden sie selten.
document.head.append(el("link", { rel: "stylesheet", href: `${root()}css/plattform/fragen.css` }));

// Die Hilfe öffnet auch die Fragen. Darum lädt sie erst auf Klick, sonst brauchten sich die beiden Dateien gegenseitig.
const help = async (what, spot) => (await import("../hilfe/fenster.js")).openHelp(what, spot);

/** Was in der Liste zu einem Treffer steht: Seite, Titel, erster Satz und, wenn es nur noch Geschichte ist, ein Vermerk. */
export function hitContent(t, hit) {
  return [
    el("span", { class: "q-page" }, hit.page),
    el("span", { class: "suche-titel" }, hit.title),
    hit.earlier ? el("span", { class: "q-earlier" }, t("fragen.frueher")) : null,
    el("span", { class: "suche-zeile" }, hit.sentence),
  ];
}

/**
 * Die Treffer zu einer Frage. Passt nichts genau, sind es ein paar entfernte, und die Ansicht sagt es dazu.
 * @returns {Promise<{ hits: object[], exact: boolean }>}
 */
export async function findHits(text, page, count) {
  const hits = await searchSite(text, page, { count });
  if (hits.length) return { hits, exact: true };
  return { hits: await searchSite(text, page, { count: WEAK_HITS, weak: true }), exact: false };
}

/** Der Satz über den Treffern. Ein Vorleseprogramm liest ihn vor. */
export function summary(t, { hits, exact }) {
  if (!hits.length) return t("fragen.nichts");
  if (!exact) return t("fragen.entfernt");
  return hits.length === 1 ? t("fragen.ein_treffer") : t("fragen.treffer", { zahl: hits.length });
}

// Eine Zahl aus dem Modell. Ein Klick zeigt, woher sie stammt. Das macht kern.js, sobald die Seite die Läufe des Modells geladen hat. Die Seiten der Plattform laden sie erst hier.
function number(t, [label, origin]) {
  const show = async () => {
    if (laeufe) return;
    try {
      await start();
      await openWoher(origin);
    } catch (error) {
      console.error(error);
      announce(t("fragen.laedt_nicht"));
    }
  };
  return el("button", { type: "button", class: "zahl", title: t("fragen.woher"), dataset: { woher: origin }, onclick: show }, label);
}

function answerCard(t, place) {
  const text = place.parts.map((part) => (typeof part === "string" ? part : number(t, part)));
  return el(
    "article",
    { class: "p-card q-answer" },
    el("h3", { tabindex: -1 }, place.title),
    el("p", {}, text),
    place.calculator
      ? el("p", {}, el("a", { class: "knopf-leise p-small", href: root() + place.calculator }, icon("sliders"), t("fragen.im_rechner")))
      : null,
    el("p", { class: "q-label" }, t("fragen.weiterlesen")),
    el(
      "ul",
      {},
      place.read.map(({ title, page, link }) =>
        el("li", {}, el("a", { href: root() + link }, title), page === title ? null : el("span", { class: "q-where" }, page)),
      ),
    ),
    el(
      "div",
      { class: "p-buttons" },
      el("button", { type: "button", class: "p-link", onclick: () => help("report", place.id.replace(".", ":")) }, t("fragen.stimmt_nicht")),
    ),
  );
}

/**
 * Fragen stellen und Antworten lesen.
 * @param {HTMLElement} host Platz auf der Seite, wird geleert
 * @param {{ page?: string, spot?: string, question?: string }} [options] page: wo die Person gerade ist, zum Beispiel «rechner». question: gleich suchen
 * @returns {Promise<{ ask: (question: string) => Promise<void> }>}
 */
export async function showQuestions(host, { page = "", question = "" } = {}) {
  const [t] = await Promise.all([textsOf("fragen"), ready()]);
  const input = el("input", { type: "search", maxlength: 500, autocomplete: "off", enterkeyhint: "search" });
  const samples = el("ul", { class: "q-samples", "aria-label": t("fragen.oft") });
  const count = el("p", { class: "q-count", role: "status" });
  const found = el("div", {});
  let latest = 0; // die Nummer der letzten Suche: Eine langsame ältere überschreibt nie eine neuere
  let timer = 0;

  const show = (said, ...content) => {
    count.textContent = said;
    clear(found).append(...content);
  };
  const trouble = () => show("", el("p", { class: "hinweis", role: "alert" }, t("fragen.laedt_nicht")));

  const openAnswer = async (id) => {
    try {
      const card = answerCard(t, await placeOf(id));
      show("", card);
      card.querySelector("h3").focus();
    } catch {
      trouble();
    }
  };
  const line = (hit) =>
    el(
      "li",
      {},
      hit.kind === "answer"
        ? el("button", { type: "button", onclick: () => openAnswer(hit.id) }, hitContent(t, hit))
        : el("a", { href: hit.link }, hitContent(t, hit)),
    );
  const nothing = () =>
    el(
      "p",
      {},
      `${t("fragen.nichts_schreiben")} `,
      el("button", { type: "button", class: "p-link", onclick: () => help("feedback", "suche") }, t("fragen.schreiben")),
    );

  const search = async () => {
    clearTimeout(timer);
    latest += 1;
    const mine = latest;
    const text = input.value.trim();
    if (!text) return show("");
    try {
      await knowledge();
    } catch {
      if (mine === latest) trouble();
      return;
    }
    const result = await findHits(text, page, HITS);
    const { hits, exact } = result;
    const open = exact && hits[0].kind === "answer" ? await placeOf(hits[0].id).catch(() => null) : null;
    if (mine !== latest) return;
    const rest = open ? hits.slice(1) : hits;
    show(
      summary(t, result),
      ...(open ? [answerCard(t, open)] : []),
      ...(open && rest.length ? [el("h3", {}, t("fragen.auch"))] : []),
      ...(rest.length ? [el("div", { class: "suche-treffer" }, el("ul", {}, rest.map(line)))] : []),
      ...(exact ? [] : [nothing()]),
    );
  };
  const ask = (text) => {
    input.value = text;
    return search();
  };

  input.addEventListener("input", () => {
    clearTimeout(timer);
    const typed = input.value.trim().length;
    if (!typed || typed >= SHORTEST) timer = setTimeout(search, PAUSE);
  });
  const box = field(t("fragen.frage"), input);
  const row = el("div", { class: "q-line" }, el("button", { type: "submit", class: "knopf" }, icon("search"), t("fragen.suchen")));
  input.replaceWith(row);
  row.prepend(input);
  const send = (event) => {
    event.preventDefault();
    search();
  };
  clear(host).append(
    el("div", { class: "q-view" }, el("form", { role: "search", onsubmit: send }, box, samples), el("div", { class: "q-found" }, count, found)),
  );

  try {
    const index = await knowledge();
    const titles = new Map(index.places.map((place) => [place.id, place.title]));
    const listed = index.samples[page.replace(/\.html$/, "")] ?? index.samples.default;
    samples.append(...listed.map((id) => el("li", {}, el("button", { type: "button", onclick: () => ask(titles.get(id)) }, titles.get(id)))));
  } catch {
    trouble();
  }
  if (question) await ask(question);
  return { ask };
}
