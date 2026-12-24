// VORLÄUFIG (133): die Suche mit fertigen Antworten, noch ohne KI. Sie bleibt auch danach der Weg, wenn die KI fehlt oder die Tagesmenge aufgebraucht ist.
//
// Treffer erscheinen schon beim Tippen. Ist der beste eine fertige Antwort, steht sie offen da. Alles läuft im Browser, keine Frage geht hinaus.

import { laeufe, openWoher, start } from "../../kern.js";
import { knowledge, linkTo, placeOf, searchSite, yearsOf } from "../../suchlogik.js";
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

// Der Wert einer Reihe in einem Jahr mit seiner Herkunft, sonst null. Zuerst gilt die Rechnung mit dem heutigen Gesetz, für die Jahre davor die amtliche
// Zahl. Die Szenarien «tief» und «hoch» stehen dazwischen (series_of() in web/wissen/bauen.py).
const [REFERENCE, LOW, HIGH, OFFICIAL] = [0, 1, 2, 3];
function valueIn({ lines }, year, wanted = [REFERENCE, OFFICIAL]) {
  const line = wanted.map((place) => lines[place]).find((one) => one?.labels[year - one.first]);
  return line ? [line.labels[year - line.first], `${line.from}|${year}`] : null;
}

// Nennt die Frage ein Jahr, steht unter einer Karte mit Zahlen gleich der Wert dieses Jahres.
async function withYear(hit, years) {
  if (hit.kind !== "number" || !years.length) return hit;
  const { series } = await placeOf(hit.id).catch(() => ({ series: [] }));
  for (const one of series) {
    const values = years.flatMap((year) => (valueIn(one, year) ? [`${year}: ${valueIn(one, year)[0]}`] : []));
    if (values.length) return { ...hit, sentence: values.join(", ") };
  }
  return hit;
}

/**
 * Die Treffer zu einer Frage. Passt nichts genau, sind es ein paar entfernte, und die Ansicht sagt es dazu.
 * @returns {Promise<{ hits: object[], exact: boolean }>}
 */
export async function findHits(text, page, count) {
  const found = await searchSite(text, page, { count });
  const hits = found.length ? found : await searchSite(text, page, { count: WEAK_HITS, weak: true });
  const years = hits.length ? yearsOf(text, (await knowledge()).rules) : [];
  return { hits: await Promise.all(hits.map((hit) => withYear(hit, years))), exact: found.length > 0 };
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

// Der Weg, einen Fehler in genau dieser Antwort zu melden.
const reportButton = (t, place) =>
  el(
    "div",
    { class: "p-buttons" },
    el("button", { type: "button", class: "p-link", onclick: () => help("report", place.id.replace(".", ":")) }, t("fragen.stimmt_nicht")),
  );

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
        el("li", {}, el("a", { href: linkTo(link) }, title), page === title ? null : el("span", { class: "q-where" }, page)),
      ),
    ),
    reportButton(t, place),
  );
}

// Eine Karte mit Zahlen. Nennt die Frage ein Jahr, zeigt sie dieses, sonst ein paar Jahre der ersten Reihe.
function numberCard(t, place, asked) {
  const values = (one, years) =>
    el(
      "dl",
      { class: "q-values" },
      years
        .filter((year) => valueIn(one, year))
        .map((year) => el("div", {}, el("dt", {}, String(year)), el("dd", {}, number(t, valueIn(one, year))))),
    );
  // Wie weit die Szenarien «tief» und «hoch» in einem Jahr auseinanderliegen.
  const spread = (one, year) => {
    const [low, high] = [valueIn(one, year, [LOW]), valueIn(one, year, [HIGH])];
    if (!low || !high) return null;
    return el("p", { class: "klein" }, `${t("fragen.tief", { jahr: year })} `, number(t, low), `, ${t("fragen.hoch")} `, number(t, high));
  };
  const known = asked.filter((year) => place.series.some((one) => valueIn(one, year)));
  const series = place.series.filter((one) => known.some((year) => valueIn(one, year)));
  const past = known.length && known.every((year) => year < place.series[0].lines[REFERENCE].first);
  const card = el("article", { class: "p-card q-answer" }, el("h3", { tabindex: -1 }, place.title));
  if (known.length) {
    for (const one of series) card.append(...(series.length > 1 ? [el("p", { class: "q-label" }, one.title)] : []), values(one, known));
    card.append(...known.map((year) => spread(series[0], year)).filter(Boolean));
  } else if (place.series.length) card.append(el("p", { class: "q-label" }, place.series[0].title), values(place.series[0], place.years));
  if (place.series.length) card.append(el("p", { class: "klein" }, t(past ? "fragen.amtlich" : "fragen.rechnung")));
  card.append(el("p", {}, place.pieces[0].text));
  if (place.series.length && !known.length) card.append(el("p", { class: "klein" }, t("fragen.anderes_jahr")));
  const label = t(place.link.includes("#bild=") ? "fragen.zur_grafik" : "fragen.mehr_dazu");
  card.append(el("p", {}, el("a", { href: root() + place.link }, label)), reportButton(t, place));
  return card;
}

/** Ob ein Treffer hier aufgeht. Alles andere führt auf seine Seite. */
export const opensHere = (hit) => ["answer", "number"].includes(hit.kind);

// Die Karte einer Stelle. Steht in der Frage ein Jahr, zeigt eine Karte mit Zahlen dieses.
async function cardOf(t, id, question) {
  const [place, { rules }] = await Promise.all([placeOf(id), knowledge()]);
  return place.kind === "number" ? numberCard(t, place, yearsOf(question, rules)) : answerCard(t, place);
}

/**
 * Fragen stellen und Antworten lesen.
 * @param {HTMLElement} host Platz auf der Seite, wird geleert
 * @param {{ page?: string, spot?: string, question?: string, place?: string }} [options] page: wo die Person gerade ist, zum Beispiel «rechner».
 *   question: gleich suchen. place: Kennung des Treffers, der offen dasteht, sonst der beste
 * @returns {Promise<{ ask: (question: string, place?: string) => Promise<void> }>}
 */
export async function showQuestions(host, { page = "", question = "", place = "" } = {}) {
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
  const alarm = () => el("p", { class: "hinweis", role: "alert" }, t("fragen.laedt_nicht"));
  const line = (hit) =>
    el(
      "li",
      {},
      opensHere(hit)
        ? el("button", { type: "button", onclick: () => search(hit.id) }, hitContent(t, hit))
        : el("a", { href: hit.link }, hitContent(t, hit)),
    );
  const nothing = () =>
    el(
      "p",
      {},
      `${t("fragen.nichts_schreiben")} `,
      el("button", { type: "button", class: "p-link", onclick: () => help("feedback", "suche") }, t("fragen.schreiben")),
    );

  // chosen: Kennung des Treffers, den jemand angeklickt hat. Er geht auf, die übrigen bleiben darunter stehen.
  const search = async (chosen = "") => {
    clearTimeout(timer);
    latest += 1;
    const mine = latest;
    const text = input.value.trim();
    if (!text) return show("");
    try {
      await knowledge();
    } catch {
      if (mine === latest) show("", alarm());
      return;
    }
    const result = await findHits(text, page, HITS);
    const { hits, exact } = result;
    const open = chosen || (exact && opensHere(hits[0]) ? hits[0].id : "");
    const card = open ? await cardOf(t, open, text).catch(() => null) : null;
    if (mine !== latest) return;
    const rest = card ? hits.filter((hit) => hit.id !== open) : hits;
    show(
      summary(t, result),
      ...(card ? [card] : []),
      ...(chosen && !card ? [alarm()] : []),
      ...(card && rest.length ? [el("h3", {}, t("fragen.auch"))] : []),
      ...(rest.length ? [el("div", { class: "suche-treffer" }, el("ul", {}, rest.map(line)))] : []),
      ...(exact ? [] : [nothing()]),
    );
    if (chosen) card?.querySelector("h3").focus();
  };
  const ask = (text, id = "") => {
    input.value = text;
    return search(id);
  };

  input.addEventListener("input", () => {
    clearTimeout(timer);
    const typed = input.value.trim().length;
    if (!typed || typed >= SHORTEST) timer = setTimeout(() => search(), PAUSE);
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
    show("", alarm());
  }
  if (question) await ask(question, place);
  return { ask };
}
