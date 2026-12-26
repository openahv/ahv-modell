// Fragen stellen und Antworten lesen, auf der Seite «Fragen» und im Fenster «Hilfe».
//
// Treffer erscheinen schon beim Tippen. Ist der beste eine fertige Antwort, steht sie offen da. Das läuft im Browser, keine Frage geht hinaus. Die KI
// bekommt eine Frage erst, wenn jemand sie abschickt und vorher einmal zugestimmt hat. Fehlt sie oder macht sie Pause, bleibt die Suche.
//
// Das Feld wartet auf nichts. Ob die KI da ist, fragt die Seite den Server erst, wenn jemand ins Feld geht, tippt oder etwas anklickt. Wer nur liest, löst
// keine Anfrage aus.

import { isTarget } from "../../einstellung.js";
import { clear, closePanel, el, field, icon, onSubmit, ready } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { askAndShow, clock, SERVICES } from "./antwort.js";
import { chatStatus } from "./gespraech.js";
import { isUnread } from "./gueltig.js";
import { number } from "./modell.js";
import { personalIn } from "./persoenlich.js";
import { entryOf, knowledge, LONGEST, linkTo, opensHere, placeOf, readyAnswer, searchSite, yearsOf } from "./suchlogik.js";

const PAUSE = 250; // Millisekunden ohne Taste, bis die Suche läuft
const SHORTEST = 3; // ab so vielen Zeichen sucht sie beim Tippen
const HITS = 5;
const WEAK_HITS = 3; // so viele entfernte Treffer, wenn nichts genau passt

const root = () => document.body.dataset.root ?? "";

// Der Stil kommt mit diesem Skript. Hilfe und Suche im Kopf gibt es auf jeder Seite, geöffnet werden sie selten.
document.head.append(el("link", { rel: "stylesheet", href: `${root()}css/plattform/fragen.css` }));

// Die Hilfe öffnet auch die Fragen. Darum lädt sie erst auf Klick, sonst brauchten sich die beiden Dateien gegenseitig.
const help = async (what, spot, more) => (await import("../hilfe/fenster.js")).openHelp(what, spot, more);

let views = 0; // für Kennungen, die es auf der Seite nur einmal geben darf

// Wer einmal zustimmt, muss es in diesem Fenster nicht nochmals tun. Es gilt nur für den Dienst, der dabei genannt war.
const CONSENT = "openahv.ki";
let consent = "";
try {
  consent = sessionStorage.getItem(CONSENT) ?? "";
} catch {
  // Der Browser speichert nichts. Dann gilt das Ja, bis die Seite schliesst.
}
function rememberConsent(provider) {
  consent = provider;
  try {
    sessionStorage.setItem(CONSENT, provider);
  } catch {
    // wie oben
  }
}

// Was im Rechner gerade verstellt ist, wenn jemand dort fragt. Die KI erfährt davon nur die Namen der Regler (promptFor() in server/src/chat/antworten.js).
function settingsHere(page) {
  if (page.replace(/\.html$/, "") !== "rechner" || isTarget(location.hash)) return null;
  const { s: scenario, ...values } = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
  return { scenario: ["low", "high"].includes(scenario) ? scenario : "base", values };
}

/** Was in der Liste zu einem Treffer steht: Seite, Titel, erster Satz und, wenn es nur noch Geschichte ist, ein Vermerk. */
export function hitContent(t, hit) {
  return [
    el("span", { class: "q-page" }, hit.page),
    el("span", { class: "suche-titel" }, hit.title),
    hit.earlier ? el("span", { class: "q-earlier" }, t("fragen.frueher")) : null,
    hit.unread ? el("span", { class: "q-earlier" }, t("fragen.ungelesen")) : null,
    el("span", { class: "suche-zeile" }, hit.sentence),
    hit.kind === "law" ? el("span", { class: "q-earlier" }, t("fragen.auszug")) : null,
  ];
}

// Der Wert einer Reihe in einem Jahr, sonst null: [Zahl, Herkunft, ist sie amtlich?]. Zuerst gilt die Rechnung mit dem heutigen Gesetz, für die Jahre davor
// die amtliche Zahl. Die Szenarien «tief» und «hoch» stehen dazwischen (series_of() in web/wissen/bauen.py).
const [REFERENCE, LOW, HIGH, OFFICIAL] = [0, 1, 2, 3];
function valueIn({ lines }, year, wanted = [REFERENCE, OFFICIAL]) {
  const place = wanted.find((one) => lines[one]?.labels[year - lines[one].first]);
  if (place === undefined) return null;
  const { labels, first, from } = lines[place];
  return [labels[year - first], `${from}|${year}`, place === OFFICIAL];
}
const yearsIn = (one, years) => years.filter((year) => valueIn(one, year));

// Nennt die Frage Jahre, stehen unter einer Karte mit Zahlen gleich deren Werte, aus der Reihe, die am meisten davon kennt. Franken von 2025 sind andere
// als laufende, darum steht dabei, zu welchen Preisen (basis).
async function withYear(hit, years) {
  if (hit.kind !== "number" || !years.length) return hit;
  const { series } = await placeOf(hit.id).catch(() => ({ series: [] }));
  const [best] = [...series].sort((a, b) => yearsIn(b, years).length - yearsIn(a, years).length);
  const known = best ? yearsIn(best, years) : [];
  if (!known.length) return hit;
  const values = known.map((year) => `${year}: ${valueIn(best, year)[0]}`);
  return { ...hit, sentence: [...values, best.basis].filter(Boolean).join(", ") };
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

// Der Weg, einen Fehler in genau dieser Antwort zu melden.
const reportButton = (t, place) =>
  el(
    "div",
    { class: "p-buttons" },
    el("button", { type: "button", class: "p-link", onclick: () => help("report", place.id.replace(".", ":")) }, t("fragen.stimmt_nicht")),
  );

// Die Grafik, die dasselbe zeigt wie die Antwort, klein und mit dem Weg zu ihrer Seite. Der Link nennt sie, das Bild selbst braucht keinen Namen mehr.
const chartLink = (t, { title, link, picture }) =>
  el(
    "a",
    { class: "q-chart", href: linkTo(link) },
    el("img", { src: linkTo(picture), alt: "", width: 1600, height: 900, loading: "lazy" }),
    el("span", {}, t("fragen.grafik", { titel: title })),
  );

// Im Rechner lädt der Link keine neue Seite. Auf dem Telefon läge das Fenster «Hilfe» sonst weiter darüber.
function showCalculator() {
  if (location.pathname.includes("rechner") && globalThis.matchMedia?.("(max-width: 48rem)").matches) closePanel();
}

function answerCard(t, place) {
  const text = place.parts.map((part) => (typeof part === "string" ? part : number(t, part)));
  return el(
    "article",
    { class: "p-card q-answer" },
    el("h3", { tabindex: -1 }, place.title),
    isUnread(place) ? el("p", { class: "q-earlier" }, t("fragen.ungelesen")) : null,
    el("p", {}, text),
    place.chart ? chartLink(t, place.chart) : null,
    place.calculator
      ? el(
          "p",
          {},
          el(
            "a",
            { class: "knopf-leise p-small", href: root() + place.calculator, onclick: showCalculator },
            icon("sliders"),
            t("fragen.im_rechner"),
          ),
        )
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

// Woher die gezeigten Zahlen stammen. Sind es beide Arten, stehen die Jahre davor. shown: Paare aus Jahr und «ist amtlich».
function originOf(t, shown) {
  const [official, computed] = [true, false].map((kind) => [...new Set(shown.filter(([, is]) => is === kind).map(([year]) => year))]);
  if (!official.length) return t("fragen.rechnung");
  if (!computed.length) return t("fragen.amtlich");
  return `${official.join(", ")}: ${t("fragen.amtlich")} ${computed.join(", ")}: ${t("fragen.rechnung")}`;
}

// Eine Karte mit Zahlen. Nennt die Frage Jahre, zeigt sie diese in jeder Reihe, die sie kennt, sonst ein paar Jahre der ersten Reihe.
function numberCard(t, place, asked) {
  const values = (one, years) =>
    el(
      "dl",
      { class: "q-values" },
      years.map((year) => el("div", {}, el("dt", {}, String(year)), el("dd", {}, number(t, valueIn(one, year))))),
    );
  // Wie weit die Szenarien «tief» und «hoch» in einem Jahr auseinanderliegen.
  const spread = (one, year) => {
    const [low, high] = [valueIn(one, year, [LOW]), valueIn(one, year, [HIGH])];
    if (!low || !high) return null;
    return el("p", { class: "klein" }, `${t("fragen.tief", { jahr: year })} `, number(t, low), `, ${t("fragen.hoch")} `, number(t, high));
  };
  const found = place.series.map((one) => ({ one, years: yearsIn(one, asked) })).filter(({ years }) => years.length);
  const groups = found.length ? found : place.series.slice(0, 1).map((one) => ({ one, years: yearsIn(one, place.years) }));
  const card = el("article", { class: "p-card q-answer" }, el("h3", { tabindex: -1 }, place.title));
  // Der Name der Reihe sagt, zu welchen Preisen. Die Spanne steht gleich unter den Werten, zu denen sie gehört.
  for (const { one, years } of groups)
    card.append(
      el("p", { class: "q-label" }, one.title),
      values(one, years),
      ...(found.length ? years.map((year) => spread(one, year)).filter(Boolean) : []),
    );
  const shown = groups.flatMap(({ one, years }) => years.map((year) => [year, valueIn(one, year)[2]]));
  if (shown.length) card.append(el("p", { class: "klein" }, originOf(t, shown)));
  card.append(el("p", {}, place.pieces[0].text));
  if (shown.length && !found.length) card.append(el("p", { class: "klein" }, t("fragen.anderes_jahr")));
  const label = t(place.link.includes("#bild=") ? "fragen.zur_grafik" : "fragen.mehr_dazu");
  card.append(el("p", {}, el("a", { href: root() + place.link }, label)), reportButton(t, place));
  return card;
}

// Die Karte einer Stelle. Steht in der Frage ein Jahr, zeigt eine Karte mit Zahlen dieses.
async function cardOf(t, id, question) {
  const [place, { rules }] = await Promise.all([placeOf(id), knowledge()]);
  return place.kind === "number" ? numberCard(t, place, yearsOf(question, rules)) : answerCard(t, place);
}

/**
 * Fragen stellen und Antworten lesen.
 * @param {HTMLElement} host Platz auf der Seite, wird geleert
 * @param {{ page?: string, question?: string, place?: string }} [options] page: wo die Person gerade ist, zum Beispiel «rechner».
 *   question: gleich suchen. place: Kennung des Treffers, der offen dasteht, sonst der beste
 * @returns {Promise<{ ask: (question: string, place?: string) => Promise<void> }>}
 */
export async function showQuestions(host, { page = "", question = "", place = "" } = {}) {
  const [t] = await Promise.all([textsOf("fragen"), ready()]);
  const input = el("input", { type: "search", maxlength: LONGEST, autocomplete: "off" });
  const submit = el("button", { type: "submit", class: "knopf" });
  const samples = el("ul", { class: "q-samples", "aria-label": t("fragen.oft") });
  const about = el("div", { class: "q-about" }); // wer antwortet und wohin die Frage geht
  const talk = el("div", { class: "q-talk" });
  const count = el("p", { class: "q-count", role: "status" });
  const found = el("div", {});

  // ---- Suchen --------------------------------------------------------------------------------------------------------------------------------------

  let sought = ""; // die Frage, zu der die Treffer gehören
  let latest = 0; // die Nummer der letzten Suche: Eine langsame ältere überschreibt nie eine neuere
  let timer = 0;

  const show = (said, ...content) => {
    count.textContent = said;
    clear(found).append(...content);
  };
  const alarm = () => el("p", { class: "hinweis", role: "alert" }, t("fragen.laedt_nicht"));
  const button = (label, run, more = {}) => el("button", { type: "button", class: "p-link", ...more, onclick: run }, label);
  const line = (hit) =>
    el(
      "li",
      {},
      opensHere(hit)
        ? el("button", { type: "button", onclick: () => search(sought, { chosen: hit.id }) }, hitContent(t, hit))
        : el("a", { href: hit.link }, hitContent(t, hit)),
    );
  const nothing = () =>
    el(
      "p",
      {},
      `${t("fragen.nichts_schreiben")} `,
      button(t("fragen.schreiben"), () => help("feedback", "suche")),
    );

  // chosen: Kennung des Treffers, den jemand angeklickt hat. Er geht auf, die übrigen bleiben darunter stehen. under: Die Treffer stehen unter einer Antwort
  // der KI. Dann sind sie nur eine Liste. before: was über den Treffern steht
  const search = async (text, { chosen = "", under = false, before = null } = {}) => {
    clearTimeout(timer);
    latest += 1;
    const mine = latest;
    sought = text;
    if (!text) return show("");
    try {
      await knowledge();
    } catch {
      if (mine === latest) show("", alarm());
      return;
    }
    const [entry, result] = await Promise.all([chosen ? entryOf(chosen) : null, findHits(text, page, HITS)]);
    const { hits, exact } = result;
    const picked = entry && opensHere(entry) ? chosen : ""; // sonst nennt ein alter Link etwas, das es hier nicht mehr gibt
    const open = picked || (exact && !under && opensHere(hits[0]) ? hits[0].id : "");
    const card = open ? await cardOf(t, open, text).catch(() => null) : null;
    if (mine !== latest) return;
    const rest = card ? hits.filter((hit) => hit.id !== open) : hits;
    show(
      under ? t(hits.length ? "ki.sofort" : "fragen.nichts") : summary(t, result),
      ...(before ? [before] : []),
      ...(card ? [card] : []),
      ...(picked && !card ? [alarm()] : []),
      ...(card && rest.length ? [el("h3", {}, t("fragen.auch"))] : []),
      ...(rest.length ? [el("div", { class: "suche-treffer" }, el("ul", {}, rest.map(line)))] : []),
      ...(exact || under ? [] : [nothing()]),
    );
    if (picked) card?.querySelector("h3").focus();
  };
  const ask = (text, id = "") => {
    input.value = text.slice(0, LONGEST);
    return search(input.value.trim(), { chosen: id });
  };

  // ---- Die KI fragen -------------------------------------------------------------------------------------------------------------------------------

  // Was der Server über die KI sagt (ChatStatus). Null, solange er schweigt oder wenn es ihn nicht gibt
  let status = null;
  let standing = null; // die Antwort des Servers darauf, sobald jemand das Feld braucht
  const askStatus = () => {
    const isPauseOver = status?.resets_at && new Date(status.resets_at) <= new Date();
    if (status && !isPauseOver) return status;
    standing ??= chatStatus().then((answer) => {
      status = answer;
      standing = null; // Schwieg der Server, fragt die Seite beim nächsten Mal wieder
      drawAbout();
    });
    return standing;
  };
  let asked = []; // die Fragen dieses Gesprächs. Die letzten gehen mit, damit «Und mit 67?» einen Sinn hat
  let current = null; // die Antwort, die gerade zuoberst steht
  const past = el("div", {});
  const older = el("details", { class: "q-past", hidden: true }, el("summary", {}, t("ki.frueher")), past);

  const mayAsk = () => status?.available === true && consent === status.provider;
  const service = () => SERVICES[status.provider] ?? status.provider;

  function drawAbout() {
    const hadFocus = about.contains(document.activeElement);
    drawService();
    if (hadFocus) (about.querySelector("button") ?? input).focus({ preventScroll: true });
  }
  function drawService() {
    clear(submit).append(...(mayAsk() ? [icon("ai"), t("ki.fragen")] : [icon("search"), t("fragen.suchen")]));
    input.enterKeyHint = mayAsk() ? "send" : "search";
    clear(about);
    if (!status || status.provider === "none") return;
    if (!status.available) {
      if (status.resets_at) about.append(el("p", { class: "klein" }, t("ki.pause", { zeit: clock(new Date(status.resets_at)) })));
      return;
    }
    if (mayAsk()) {
      const others = asked.length ? [" ", t("ki.gehen_mit"), " ", button(t("ki.neu"), startAnew), "."] : [];
      about.append(el("p", { class: "klein" }, t("ki.dienst", { dienst: service() }), " ", button(t("ki.nur_suchen"), withdraw), ".", others));
      return;
    }
    views += 1;
    const id = `q-about-${views}`;
    about.append(
      el(
        "p",
        { id },
        el("strong", {}, t("ki.hinweis")),
        ` ${t(`ki_wohin.${status.provider}`)} `,
        el("a", { href: `${root()}datenschutz` }, t("ki.datenschutz")),
      ),
      el("button", { type: "button", class: "knopf-leise p-small", "aria-describedby": id, onclick: agree }, icon("ai"), t("ki.einverstanden")),
    );
  }
  function agree() {
    rememberConsent(status.provider);
    drawAbout();
    const text = input.value.trim() || sought;
    if (text) askAi(text, true);
    else input.focus();
  }
  function withdraw() {
    rememberConsent("");
    drawAbout();
    input.focus();
  }
  function startAnew() {
    asked = [];
    drawAbout();
    input.focus();
  }

  // Die neuste Antwort steht zuoberst, die früheren sind darunter zugeklappt.
  function putAway() {
    if (!current) return;
    current.stop();
    past.prepend(el("details", {}, el("summary", {}, current.question), current.node));
    older.hidden = false;
    current = null;
    clear(talk).append(older);
  }
  // byButton: Jemand hat einen Knopf gedrückt, der gleich verschwindet. Dann geht der Fokus zur Antwort
  async function askAi(text, byButton = false) {
    // Ein alter Knopf steht noch da, aber das Ja ist zurückgenommen, der Dienst ein anderer oder die Pause da: Dann sucht die Seite nur.
    if (!mayAsk()) {
      input.value = text;
      await search(text);
      return (about.querySelector("button") ?? input).focus();
    }
    if (current?.question === text && !current.isDone) return; // Ein zweiter Klick auf dieselbe Frage kostete sonst eine zweite Antwort
    putAway();
    const earlier = asked.slice(-3);
    // Schon die nächste Frage darf sich auf diese beziehen, auch wenn die Antwort noch kommt. Nach «Neu beginnen» gehört sie zum alten Gespräch.
    const mine = asked;
    if (!personalIn(text)) mine.push(text);
    const talked = askAndShow(t, {
      question: text,
      earlier,
      page,
      settings: settingsHere(page),
      status,
      onOpen: (id) => search(text, { chosen: id }),
      onAgain: () => askAi(text, true),
      onReport: (what, chat) => help(what, "ki:antwort", { chat }),
    });
    current = { ...talked, question: text };
    clear(talk).append(talked.node, older);
    if (byButton) talked.node.querySelector("h3").focus({ preventScroll: true });
    input.value = "";
    search(text, { under: true });
    // Auf dem Telefon stünde die Antwort sonst unter dem Rand.
    if (talked.node.getBoundingClientRect().top > document.documentElement.clientHeight / 3) talked.node.scrollIntoView?.({ block: "start" });
    const shown = current;
    const { wentOut, error } = await talked.finished;
    shown.isDone = true;
    if (error && mine.includes(text)) mine.splice(mine.lastIndexOf(text), 1);
    if (!wentOut) input.value = text; // die Person nimmt die Nummer heraus und fragt nochmals
    if (error?.code === "too_many" || error?.code === "unavailable") status = await chatStatus();
    drawAbout();
  }

  // Auf die Antwort wartet das Formular nicht: Wer inzwischen etwas anderes fragt, bekommt das. Es wartet auch nicht auf den Stand der KI. Bis er da ist,
  // stehen schon einmal die Treffer da. Wer unterdessen weitertippt, behält sein neues Wort.
  const send = () => {
    const text = input.value.trim();
    if (!text) return input.focus();
    const asking = askStatus();
    if (status && asking === status) return sendNow(text);
    void asking.then(() => {
      if (input.value.trim() === text && status?.available) sendNow(text);
    });
    return search(text);
  };
  const sendNow = async (text) => {
    if (!status.available) return search(text);
    // Steht genau diese Frage schon beantwortet da, braucht es keine KI. Die Zahlen der fertigen Antwort prüft der Bau, und sie kostet nichts.
    const known = await readyAnswer(text).catch(() => "");
    const instead = mayAsk() ? button(t("ki.trotzdem"), () => askAi(text, true)) : null;
    if (known) putAway();
    if (known) return search(text, { chosen: known, before: el("p", { class: "klein" }, t("ki.schon_da"), instead ? [" ", instead] : null) });
    if (mayAsk()) return void askAi(text);
    await search(text);
    about.querySelector("button")?.focus();
  };

  // ---- Aufbau --------------------------------------------------------------------------------------------------------------------------------------

  input.addEventListener("input", () => {
    clearTimeout(timer);
    const typed = input.value.trim();
    if (!typed || typed.length >= SHORTEST) timer = setTimeout(() => search(input.value.trim()), PAUSE);
  });
  const box = field(t("fragen.frage"), input);
  const row = el("div", { class: "q-line" }, submit);
  input.replaceWith(row);
  row.prepend(input);
  drawAbout();
  const form = el("form", { role: "search" }, box, about, samples);
  onSubmit(form, send);
  clear(host).append(el("div", { class: "q-view" }, form, talk, el("div", { class: "q-found" }, count, found)));
  for (const event of ["focusin", "input"]) form.addEventListener(event, askStatus, { once: true });

  try {
    const index = await knowledge();
    const titles = new Map(index.places.map((one) => [one.id, one.title]));
    const listed = index.samples[page.replace(/\.html$/, "")] ?? index.samples.default;
    samples.append(...listed.map((id) => el("li", {}, el("button", { type: "button", onclick: () => ask(titles.get(id)) }, titles.get(id)))));
  } catch {
    show("", alarm());
  }
  if (question) await ask(question, place);
  return { ask };
}
