// Die Bibliothek der Grafiken: suchen in eigenen Worten, merken, eine Auswahl weitergeben. Alle Karten stehen schon in der Seite, nach Themen geordnet. Ohne
// dieses Skript bleibt genau das.
//
// Die Adresse sagt, was gezeigt wird, und lässt sich darum weitergeben: #suche=lohnabzug oder #gemerkt=beitragssatz,babyboomer. Was nach dem # steht, geht an
// keinen Server.

import { fold } from "../../suchlogik.js";
import { announce, clear, copyText, el, errorText, fromStage, icon, ready, switcher } from "../bausteine.js";
import { onSessionChange, session } from "../sitzung.js";
import { textsOf } from "../texte.js";
import { changeShelf, isOnShelf, onShelfChange, shelfButton, shelfItems, shelfOwner } from "./merkliste.js";

const PATIENCE = 250; // Millisekunden nach dem letzten Buchstaben
const SLOW = 500; // Dauert eine Suche länger, steht da, dass sie läuft
const TOO_SLOW = 8000; // Dann zählen vorerst die Wörter auf den Karten
const LONGEST = 500; // Zeichen einer Frage. Bei einem ganzen Buch im Link stünde die Seite sonst still
const BEST = 6;
const NEAR = 3;
const SHARE = 1 / 3; // So viel der Punkte der besten braucht eine Grafik, damit auch sie passt. Sonst käme mit, was nur das Wort «AHV» enthält

const heading = document.querySelector("main h1");
const list = document.querySelector("[data-liste]");
const cards = new Map([...list.querySelectorAll("[data-fakt]")].map((card) => [card.dataset.fakt, card]));
const themes = [...list.querySelectorAll(".gf-theme")].map((section) => ({
  section,
  own: [...section.querySelectorAll("[data-fakt]")],
  jump: document.querySelector(`.gf-themes a[href="#${section.id}"]`).parentElement,
}));

/** Die Suche der ganzen Seite, sobald jemand sucht. Lädt sie oder ihr Index nicht, ist das null. */
async function siteSearch() {
  try {
    const { knowledge, rankedCharts, searchSite } = await import("../fragen/suchlogik.js");
    const index = await knowledge();
    return { searchSite, ranked: (text) => rankedCharts(index, text) };
  } catch {
    return null;
  }
}

/** Was `work` ergibt, oder null, wenn es zu lange dauert. Hängt die Leitung, meldet sie sonst nie einen Fehler. */
function inTime(work) {
  let timer = null;
  const late = new Promise((done) => {
    timer = setTimeout(done, TOO_SLOW, null);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/**
 * Ohne die Suche zählen die Wörter der Frage, die auf einer Karte oder in ihren Stichwörtern stehen. Je weniger Karten ein Wort tragen, desto mehr sagt es:
 * «Lohnabzug» führt zu einer, «wie» zu fast allen. Was halb so gut passt wie die beste Karte, kommt mit.
 */
function byWords(text) {
  const all = [...cards].map(([name, card]) => [name, fold(`${card.textContent} ${card.dataset.woerter}`)]);
  const points = new Map();
  for (const word of new Set(fold(text).match(/[a-z0-9]{3,}/g))) {
    const found = all.filter(([, own]) => own.includes(word));
    for (const [name] of found) points.set(name, (points.get(name) ?? 0) + Math.log(all.length / found.length));
  }
  const most = Math.max(0, ...points.values());
  return [...points]
    .filter(([, count]) => count > 0 && count >= most / 2)
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);
}

/**
 * Die Grafiken zu einer Frage, die beste zuerst. Die Suche der ganzen Seite versteht ganze Fragen, Alltagswörter und Tippfehler. Passt ihr nichts gut
 * genug, schweigt sie. Hier kommen dann die ersten ihrer Rangfolge, und die Seite sagt, dass es nur die nächsten sind.
 * @returns {Promise<{ names: string[], how: "fits" | "near" | "words", answer?: { id: string, title: string } }>} near: Nichts passt, diese kommen der
 *   Frage am nächsten. words: ohne die Suche. answer: die fertige Antwort, die passt, falls es eine gibt
 */
async function find(text) {
  const search = await inTime(siteSearch());
  if (!search) return { names: byWords(text).slice(0, BEST), how: "words" };
  const found = search
    .ranked(text)
    .map(({ place, score }) => ({ name: place.id.replace("grafiken.", ""), score }))
    .filter(({ name }) => cards.has(name));
  const best = async (kind) => (await search.searchSite(text, "", { kinds: [kind], count: 1 }))[0];
  const [chart, answer] = await Promise.all([best("chart"), best("answer")]);
  const fits = chart !== undefined;
  const chosen = fits ? found.filter(({ score }) => score >= found[0].score * SHARE).slice(0, BEST) : found.slice(0, NEAR);
  return { names: chosen.map(({ name }) => name), how: fits ? "fits" : "near", answer };
}

async function start() {
  const [t] = await Promise.all([textsOf("grafiken"), ready()]);
  const state = { text: "", kind: "", picked: null }; // picked: Namen aus einem Link oder von der Merkliste
  let round = 0; // Kommt eine ältere Suche nach einer neueren an, gilt sie nicht mehr
  heading.tabIndex = -1;

  const input = el("input", {
    type: "search",
    id: "gf-search",
    placeholder: t("bibliothek.beispiel"),
    autocomplete: "off",
    enterkeyhint: "search",
    maxlength: LONGEST,
  });
  const status = el("p", { class: "gf-status", role: "status" });
  const short = el("p", { class: "gf-answer" }); // Zu mancher Frage gibt es keine Grafik, aber eine fertige Antwort
  const hits = el("ul", { class: "gf-cards" });
  const found = el("section", { class: "gf-hits", hidden: true }, el("h2", { class: "nur-vorlesen" }, t("bibliothek.treffer")), hits);
  const more = el("p", { class: "gf-more" });
  list.before(found, more);

  const link = (text, onclick) => el("button", { type: "button", class: "p-link", onclick }, text);
  const refs = (names) => names.map((name) => `fakt:${name}`);
  const right = (card) => !state.kind || card.dataset.arten.split(" ").includes(state.kind);

  // ---- Zeigen ------------------------------------------------------------------------------------------------------------------------------------------------

  function inWords(how, count) {
    if (how === "picked") return count === 1 ? t("bibliothek.auswahl_1") : t("bibliothek.auswahl", { zahl: count });
    if (!count) return t("bibliothek.nichts");
    if (how === "words") return t("bibliothek.ohne_suche");
    if (how === "near") return t("bibliothek.nahe");
    return count === 1 ? t("bibliothek.gefunden_1") : t("bibliothek.gefunden", { zahl: count });
  }

  /** Alle Karten zurück an ihren Platz. Ein Thema ohne passende Karte verschwindet samt seinem Sprung. */
  function putBack() {
    for (const { section, own, jump } of themes) {
      section.querySelector("ul").append(...own);
      for (const card of own) card.hidden = !right(card);
      section.hidden = !own.some(right);
      jump.hidden = section.hidden;
    }
  }

  let slow = null;
  async function show() {
    round += 1;
    const mine = round;
    clearTimeout(slow); // jener der letzten Suche. Sonst stünde «Einen Moment» noch da, wenn sie niemanden mehr interessiert
    slow = setTimeout(() => {
      status.textContent = t("bibliothek.sucht");
    }, SLOW);
    const all = { names: null, how: "all" };
    const result = state.picked ? { names: state.picked, how: "picked" } : state.text ? await find(state.text) : all;
    if (mine !== round) return;
    clearTimeout(slow);
    const focused = document.activeElement?.closest("[data-fakt]") ? document.activeElement : null; // wer schon auf einer Karte ist, soll dort bleiben
    putBack();
    const chosen = (result.names ?? []).map((name) => cards.get(name)).filter(right);
    // Etwas passt, aber nicht von der Art, die oben gewählt ist. Das ist nicht «Dazu haben wir nichts».
    const otherKind = Boolean(result.names?.length) && !chosen.length && result.how !== "near";
    const nothing = result.names !== null && !chosen.length && !otherKind;
    const everything = result.names === null || nothing; // Findet die Suche nichts, soll niemand vor einer leeren Seite stehen
    hits.append(...chosen);
    found.hidden = !chosen.length;
    list.hidden = !everything;
    document.querySelector(".gf-themes").hidden = !everything;
    if (focused) (focused.closest("[hidden]") ? heading : focused).focus({ preventScroll: true });
    status.textContent = result.names === null ? "" : otherKind ? t("bibliothek.andere_art") : inWords(result.how, chosen.length);
    clear(more);
    clear(short);
    if (result.names === null) return;
    if (result.answer) {
      const { id, title } = result.answer;
      const place = new URLSearchParams({ frage: state.text, stelle: id }); // wie die Suche der ganzen Seite: Dort geht sie auf der Seite «Fragen» auf
      short.append(`${t("bibliothek.antwort")} `, el("a", { href: `${document.body.dataset.root ?? ""}fragen.html#${place}` }, title));
    }
    if (otherKind) more.append(link(t("bibliothek.alle_arten"), () => kindSwitch.querySelector("button").click()));
    if (!nothing) more.append(link(t("bibliothek.alle_zeigen"), backToAll));
    if (result.how === "picked" && refs(state.picked).some((ref) => !isOnShelf(ref))) more.append(link(t("bibliothek.alle_merken"), keepAll));
    // Die Suche kennt nur Wörter. Ob eine Grafik die Frage wirklich beantwortet, weiss nur die Person, darum steht das bei jeder Suche da.
    if (state.text) more.append(link(t("bibliothek.wunsch"), wish));
  }

  function backToAll() {
    history.replaceState(null, "", location.pathname);
    Object.assign(state, { text: "", picked: null });
    input.value = "";
    show();
    heading.focus();
  }
  async function wish() {
    const { openHelp } = await import("../hilfe/fenster.js");
    await openHelp("feedback", "seite:grafiken");
  }

  // ---- Suchen und wählen ---------------------------------------------------------------------------------------------------------------------------------

  let timer = null;
  function search() {
    clearTimeout(timer);
    const text = input.value.trim().slice(0, LONGEST);
    if (text === state.text && !state.picked) return;
    Object.assign(state, { text, picked: null });
    history.replaceState(null, "", text ? `#${new URLSearchParams({ suche: text })}` : location.pathname);
    show();
  }
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(search, PATIENCE);
  });
  // Wer ins Feld geht, sucht gleich. Bis die Frage getippt ist, sind die Wörter der Suche da.
  input.addEventListener("focus", siteSearch, { once: true });
  const form = el(
    "form",
    { class: "gf-search", role: "search" },
    el("label", { for: input.id }, t("bibliothek.suchen")),
    el("div", {}, icon("search"), input),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    search();
    if (matchMedia("(pointer: coarse)").matches) input.blur(); // sonst verdeckt die Tastatur des Handys die Treffer
  });

  // Der Umschalter steht nur da, wenn er etwas ändert.
  const kinds = ["fact", "federal", "computed"].filter((kind) => {
    const count = [...cards.values()].filter((card) => card.dataset.arten.split(" ").includes(kind)).length;
    return count > 0 && count < cards.size;
  });
  const choose = (kind) => {
    state.kind = kind;
    show();
  };
  const choice = [["", t("bibliothek.jede_art")], ...kinds.map((kind) => [kind, t(`etikett.${kind}`)])];
  const kindSwitch = kinds.length > 1 ? switcher(choice, "", choose, t("bibliothek.art")) : null;
  document.querySelector("[data-suche]").append(...[form, kindSwitch, status, short].filter(Boolean));

  // ---- Merkliste --------------------------------------------------------------------------------------------------------------------------------------------

  const change = (edit) =>
    changeShelf(edit).then(
      () => true,
      (error) => announce(errorText(error)) ?? false,
    );
  for (const [name, card] of cards) card.querySelector(".gf-card-foot").append(shelfButton(`fakt:${name}`, card.querySelector("h3").textContent, t));

  async function keepAll(event) {
    const button = event.currentTarget;
    const wanted = refs(state.picked);
    if (!(await change((items) => [...items, ...wanted]))) return;
    announce(t("bibliothek.alle_gemerkt"));
    button.remove();
    heading.focus({ preventScroll: true }); // der Knopf ist weg, der Fokus braucht einen neuen Ort
  }

  const kept = () => [...cards.keys()].filter((name) => isOnShelf(`fakt:${name}`));
  const inOrder = () => shelfItems().flatMap((ref) => (ref.startsWith("fakt:") && cards.has(ref.slice(5)) ? [ref.slice(5)] : []));
  const button = (text, onclick) => el("button", { type: "button", class: "knopf-leise p-small", onclick }, text);
  const count = el("p", {});
  const look = el("a", { class: "knopf-leise p-small" }, t("merkliste.ansehen"));
  const copy = button(t("merkliste.link"), () => copyText(new URL(look.getAttribute("href"), location.href).href, t("merkliste.link_kopiert")));
  const empty = button(t("merkliste.leeren"), async () => {
    const [before, person] = [shelfItems(), shelfOwner()];
    const mine = refs(kept());
    if (!(await change((items) => items.filter((ref) => !mine.includes(ref))))) return;
    // Hat sich seither jemand an- oder abgemeldet, gehört die geleerte Liste nicht mehr hierher.
    const undo = (items) => (shelfOwner() === person ? [...before, ...items] : items);
    announce(t("merkliste.geleert"), { label: t("merkliste.zurueck"), run: () => change(undo) });
  });
  const bar = document.querySelector("[data-merkliste]");
  bar.append(count, el("div", {}, look, copy, empty));
  function paintBar() {
    const names = inOrder();
    if (!names.length && bar.contains(document.activeElement)) heading.focus({ preventScroll: true });
    bar.hidden = !names.length;
    count.textContent = names.length === 1 ? t("merkliste.zahl_1") : t("merkliste.zahl", { zahl: names.length });
    look.setAttribute("href", `#gemerkt=${names.join(",")}`);
  }
  // Mit einem Konto lässt sich aus denselben Zahlen Eigenes bauen. Ohne Konto wäre der Link eine Sackgasse.
  const makers = el(
    "p",
    { class: "gf-make" },
    t("bibliothek.eigenes"),
    " ",
    el("a", { href: "/grafik" }, t("bibliothek.eigene_grafik")),
    " ",
    el("a", { href: "/folien" }, t("bibliothek.eigener_vortrag")),
  ); // prettier-ignore
  document.querySelector("[data-suche]").after(makers);
  const paintMakers = (member) => {
    makers.hidden = !member || !fromStage(3);
  };
  paintMakers(null);
  session().then(paintMakers, () => {}); // ohne Verbindung bleibt es weg
  onSessionChange(paintMakers);
  onShelfChange(paintBar);
  paintBar();

  // ---- Adresse -----------------------------------------------------------------------------------------------------------------------------------------------

  function fromAddress() {
    const values = new URLSearchParams(location.hash.slice(1));
    if (location.hash.length > 1 && !values.has("suche") && !values.has("gemerkt")) return false; // ein Sprung auf der Seite, zum Beispiel zum Inhalt
    const text = (values.get("suche") ?? "").trim().slice(0, LONGEST);
    const names = [...new Set((values.get("gemerkt") ?? "").split(","))].filter((name) => cards.has(name));
    const picked = names.length ? names : null;
    if (text === state.text && String(picked) === String(state.picked)) return false;
    Object.assign(state, { text, picked });
    input.value = text;
    show();
    return true;
  }
  addEventListener("hashchange", () => fromAddress() && scrollTo({ top: 0 }));
  fromAddress();
}

start().catch((error) => console.error(error)); // Die Liste nach Themen bleibt auch dann da
