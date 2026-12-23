// VORLÄUFIG (133): die Suche mit fertigen Antworten, noch ohne KI. Sie ist auch danach der Weg, wenn die KI fehlt oder die Tagesmenge aufgebraucht ist.
//
// Schon beim Tippen erscheinen Treffer. Der beste steht offen da, wenn es eine fertige Antwort ist. Alles läuft im Browser, keine Frage geht hinaus.

import { laeufe } from "../../kern.js";
import { placeOf, knowledge, searchSite } from "../../suchlogik.js";
import { clear, el, icon, ready } from "../bausteine.js";
import { textsOf } from "../texte.js";

const PAUSE = 250; // Millisekunden ohne Taste, bis die Suche läuft
const SHORTEST = 3; // ab so vielen Zeichen sucht sie beim Tippen
const HITS = 5;

const root = () => document.body.dataset.root ?? "";

// Die Hilfe öffnet auch die Fragen. Darum lädt sie erst auf Klick, sonst brauchten sich die beiden Dateien gegenseitig.
const help = async (what, spot) => (await import("../hilfe/fenster.js")).openHelp(what, spot);

// Eine Zahl aus dem Modell. Auf den Seiten des Modells zeigt ein Klick, woher sie stammt. Auf den übrigen fehlen dafür die Daten.
const number = ([label, origin]) => (laeufe ? el("button", { type: "button", class: "zahl", dataset: { woher: origin } }, label) : el("strong", {}, label));

function answerCard(t, place) {
  return el(
    "article",
    { class: "p-card q-answer" },
    el("h3", { tabindex: -1 }, place.title),
    el(
      "p",
      { class: "q-text" },
      place.parts.map((part) => (typeof part === "string" ? part : number(part))),
    ),
    el("p", { class: "q-label" }, t("fragen.weiterlesen")),
    el(
      "ul",
      { class: "q-read" },
      place.read.map(({ title, link }) => el("li", {}, el("a", { href: root() + link }, title))),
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
 */
export async function showQuestions(host, { page = "", question = "" } = {}) {
  const [t] = await Promise.all([textsOf("fragen"), ready()]);
  const input = el("input", { type: "search", maxlength: 500, autocomplete: "off", "aria-label": t("fragen.frage"), value: question });
  const samples = el("ul", { class: "q-samples", "aria-label": t("fragen.oft") });
  const count = el("p", { class: "q-count", role: "status" });
  const found = el("div", {});
  let latest = 0; // die Nummer der letzten Suche: Eine langsame ältere überschreibt nie eine neuere
  let timer = 0;

  const show = (...content) => clear(found).append(...content);
  const openAnswer = async (id) => {
    const card = answerCard(t, await placeOf(id));
    count.textContent = "";
    show(card);
    card.querySelector("h3").focus();
  };
  const line = (hit) => {
    const content = [
      el("span", { class: "q-page" }, hit.page),
      el("span", { class: "suche-titel" }, hit.title),
      el("span", { class: "suche-zeile" }, hit.sentence),
    ];
    return el(
      "li",
      {},
      hit.kind === "answer"
        ? el("button", { type: "button", onclick: () => openAnswer(hit.id) }, content)
        : el("a", { href: hit.link }, content),
    );
  };
  const search = async () => {
    clearTimeout(timer);
    latest += 1;
    const mine = latest;
    const text = input.value.trim();
    if (!text) {
      count.textContent = "";
      show();
      return;
    }
    const hits = await searchSite(text, page, { count: HITS });
    const first = hits[0]?.kind === "answer" ? await placeOf(hits[0].id) : null;
    if (mine !== latest) return;
    if (!hits.length) {
      count.textContent = t("fragen.nichts");
      show(
        el(
          "p",
          {},
          `${t("fragen.nichts_schreiben")} `,
          el("button", { type: "button", class: "p-link", onclick: () => help("feedback", "suche") }, t("fragen.schreiben")),
        ),
      );
      return;
    }
    count.textContent = hits.length === 1 ? t("fragen.ein_treffer") : t("fragen.treffer", { zahl: hits.length });
    const rest = first ? hits.slice(1) : hits;
    show(
      ...(first ? [answerCard(t, first)] : []),
      ...(first && rest.length ? [el("h3", {}, t("fragen.auch"))] : []),
      ...(rest.length ? [el("div", { class: "suche-treffer" }, el("ul", {}, rest.map(line)))] : []),
    );
  };
  const ask = (text) => {
    input.value = text;
    return search();
  };

  input.addEventListener("input", () => {
    clearTimeout(timer);
    if (input.value.trim().length >= SHORTEST || !input.value.trim()) timer = setTimeout(search, PAUSE);
  });
  clear(host).append(
    el(
      "form",
      {
        class: "q-form p-field",
        role: "search",
        onsubmit: (event) => {
          event.preventDefault();
          search();
        },
      },
      el("div", { class: "q-line" }, input, el("button", { type: "submit", class: "knopf" }, icon("search"), t("fragen.suchen"))),
      samples,
    ),
    el("div", { class: "q-found" }, count, found),
  );

  try {
    const index = await knowledge();
    const titles = new Map(index.places.map((place) => [place.id, place.title]));
    const name = page.replace(/\.html$/, "").split("/")[0];
    samples.append(
      ...(index.samples[name] ?? index.samples.default).map((id) =>
        el("li", {}, el("button", { type: "button", onclick: () => ask(titles.get(id)) }, titles.get(id))),
      ),
    );
  } catch {
    show(el("p", { class: "hinweis", role: "alert" }, t("fragen.laedt_nicht")));
  }
  if (question) await search();
}
