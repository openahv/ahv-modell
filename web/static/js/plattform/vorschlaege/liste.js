// Die Liste /vorschlaege. Die Reihenfolge lost der Server aus. Die Losnummer bleibt in diesem Fenster und steht nie in der Adresse, sonst verschickte jemand
// die Mischung, in der er oben steht. Filter und Suche stehen nach dem «#» und überleben so ein Neuladen. Zur Wahl gibt es keine Sortierung.

import { call } from "../api.js";
import { announce, clear, el, errorText, field, patiently, startPage } from "../bausteine.js";
import { cardOf, fundTable, scaleOf, summaryWords } from "./karten.js";
import { leverName, leversKnown } from "./worte.js";

const LOT_KEY = "openahv.los";
const CHOSEN_KEY = "openahv.vergleich";
const MOST = 4;
const DAYS = 30;
const PATHS = ["ordinance", "law", "constitution"];
const SPEAKS = ["self", "organisation"];
// Name im Teil nach dem «#» zu Name in der Schnittstelle
const KEYS = { suche: "search", regler: "lever", weg: "path", spricht: "speaks_for" };

function filtersFromHash() {
  const hash = new URLSearchParams(location.hash.slice(1));
  return {
    search: (hash.get("suche") ?? "").slice(0, 80),
    lever: (hash.get("regler") ?? "").slice(0, 60),
    path: PATHS.includes(hash.get("weg")) ? hash.get("weg") : "",
    speaks_for: SPEAKS.includes(hash.get("spricht")) ? hash.get("spricht") : "",
    since: hash.get("neu") === "1",
  };
}

const storedLot = () => Number(sessionStorage.getItem(LOT_KEY)) || null;
const storedChosen = () => (sessionStorage.getItem(CHOSEN_KEY) ?? "").split(",").filter(Boolean).slice(0, MOST);

function show({ t, place }) {
  let filters = filtersFromHash();
  let lot = storedLot();
  let round = 0;
  let items = [];
  let next = null;
  let words = (item) => item.summary;
  let today = null; // Version des Modells, mit dem das geltende Recht darüber gerechnet ist
  let loadingMore = false;
  const chosen = new Set(storedChosen());

  // ---- Aufbau ----
  const referenceBox = el("section", { class: "v-recht", "aria-labelledby": "v-recht", hidden: true });
  const lotText = el("p", { class: "v-los" });
  const shuffle = el("button", { type: "button", class: "knopf-leise p-small" }, t("los.mischen"));
  const search = el("input", { type: "search", maxlength: 80, autocomplete: "off" });
  const lever = el("select", {}, el("option", { value: "" }, t("filter.alle")));
  const path = el(
    "select",
    {},
    el("option", { value: "" }, t("filter.alle")),
    PATHS.map((one) => el("option", { value: one }, t(`weg.${one}`))),
  );
  const speaks = el(
    "select",
    {},
    el("option", { value: "" }, t("filter.alle")),
    SPEAKS.map((one) => el("option", { value: one }, t(`stimme.${one}`))),
  );
  const since = el("input", { type: "checkbox" });
  // Zu, damit auf dem Handy die Vorschläge bald kommen. Die Liste der Regler lädt erst, wenn jemand aufklappt.
  const details = el(
    "details",
    { class: "v-mehr-filter" },
    el("summary", {}, t("filter.mehr")),
    el(
      "div",
      { class: "v-filter" },
      field(t("filter.regler"), lever),
      field(t("filter.weg"), path),
      field(t("filter.spricht"), speaks),
      el("label", { class: "p-check" }, since, t("filter.neu", { tage: DAYS })),
    ),
  );
  const form = el("form", { "aria-label": t("filter.titel") }, field(t("filter.suche"), search), details);
  const status = el("p", { class: "p-hint", role: "status" });
  const results = el("div", {});
  const more = el("button", { type: "button", class: "knopf-leise", hidden: true }, t("liste.mehr"));
  const barText = el("p", { role: "status" });
  const compare = el("a", { class: "knopf", href: "/vergleich" }, t("auswahl.vergleichen"));
  const empty = el("button", { type: "button", class: "p-link" }, t("auswahl.leeren"));
  const bar = el("div", { class: "v-auswahl", hidden: true }, el("div", { class: "breite" }, barText, el("span", {}, empty, compare)));
  place.append(
    referenceBox,
    el("div", { class: "v-loszeile" }, lotText, shuffle),
    form,
    status,
    el("h2", { class: "nur-vorlesen" }, t("liste.titel")),
    results,
    more,
    bar,
  );

  // ---- Auswahl zum Vergleichen ----
  function paintChosen() {
    for (const box of results.querySelectorAll("input[type=checkbox]")) {
      box.checked = chosen.has(box.value);
      box.disabled = !box.checked && chosen.size >= MOST;
    }
    bar.hidden = chosen.size === 0;
    place.classList.toggle("v-mit-leiste", chosen.size > 0);
    const key = chosen.size < 2 ? "auswahl.eine" : chosen.size < MOST ? "auswahl.viele" : "auswahl.voll";
    barText.textContent = chosen.size ? t(key, { zahl: chosen.size }) : "";
    compare.hidden = chosen.size < 2;
    compare.setAttribute("href", `/vergleich#${[...chosen].join(",")}`);
    sessionStorage.setItem(CHOSEN_KEY, [...chosen].join(","));
  }
  const choose = (item) => {
    const box = el("input", { type: "checkbox", value: item.code });
    box.addEventListener("change", () => {
      if (box.checked && chosen.size < MOST) chosen.add(item.code);
      else chosen.delete(item.code);
      paintChosen();
    });
    return el("label", { class: "p-check v-waehlen" }, box, t("auswahl.knopf"), el("span", { class: "nur-vorlesen" }, `: ${item.title}`));
  };
  empty.addEventListener("click", () => {
    chosen.clear();
    paintChosen();
    search.focus();
  });

  // ---- Zeigen ----
  function paintReference(card) {
    referenceBox.hidden = !card;
    if (card)
      clear(referenceBox).append(
        el("h2", { id: "v-recht" }, t("recht.titel")),
        el("p", { class: "p-hint" }, t("recht.satz")),
        fundTable(t, card),
        el("p", { class: "p-hint" }, t("recht.traeger")),
      );
  }

  function listOf() {
    const scale = scaleOf(items);
    return el(
      "ul",
      { class: "v-liste" },
      items.map((item) => cardOf(item, { t, scale, words, today, foot: choose(item) })),
    );
  }

  const count = () => (items.length === 1 ? t("liste.einer") : t("liste.gezeigt", { zahl: items.length }));

  function query(cursor = null) {
    const wanted = new URLSearchParams({ kind: "proposal" });
    if (lot) wanted.set("lot", lot);
    for (const key of Object.values(KEYS)) if (filters[key]) wanted.set(key, filters[key]);
    if (filters.since) wanted.set("since", new Date(Date.now() - DAYS * 86_400_000).toISOString().slice(0, 10));
    if (cursor) wanted.set("cursor", cursor);
    return `/public/documents?${wanted}`;
  }

  async function load() {
    const mine = ++round;
    more.hidden = true;
    status.textContent = "";
    await patiently(
      results,
      async () => {
        const answer = await call("GET", query());
        const say = await summaryWords(answer.items);
        if (mine !== round) return answer;
        [items, next, words] = [answer.items, answer.next, say];
        lot = answer.lot;
        today = answer.reference?.model.version ?? null;
        sessionStorage.setItem(LOT_KEY, lot);
        lotText.textContent = t("los.satz", { zahl: lot });
        paintReference(answer.reference);
        return answer;
      },
      () => (items.length ? listOf() : nothing()),
    );
    if (mine !== round) return;
    status.textContent = results.querySelector(".v-liste") ? count() : "";
    more.hidden = !next || !results.querySelector(".v-liste");
    paintChosen();
  }

  function nothing() {
    const reset = () => {
      history.replaceState(history.state, "", location.pathname);
      filters = filtersFromHash();
      fill();
      search.focus();
      load();
    };
    return el(
      "div",
      { class: "p-empty" },
      el("p", { role: "status" }, t("liste.nichts")),
      el("button", { type: "button", class: "knopf-leise", onclick: reset }, t("liste.filter_weg")),
    );
  }

  more.addEventListener("click", async () => {
    if (loadingMore) return;
    loadingMore = true;
    const mine = round;
    try {
      const answer = await call("GET", query(next));
      const all = [...items, ...answer.items];
      const say = await summaryWords(all);
      if (mine !== round) return;
      const first = answer.items[0]?.code;
      [items, next, words] = [all, answer.next, say];
      clear(results).append(listOf());
      paintChosen();
      status.textContent = count();
      more.hidden = !next;
      results.querySelector(`[data-code="${first}"] a`)?.focus();
    } catch (error) {
      announce(errorText(error));
    } finally {
      loadingMore = false;
    }
  });

  // ---- Filter ----
  function fill() {
    search.value = filters.search;
    path.value = filters.path;
    speaks.value = filters.speaks_for;
    since.checked = filters.since;
    // Die Regler kommen später. Was in der Adresse steht, bleibt bis dahin gewählt.
    if (filters.lever && ![...lever.options].some((one) => one.value === filters.lever))
      lever.append(el("option", { value: filters.lever }, filters.lever));
    lever.value = filters.lever;
    if (filters.lever || filters.path || filters.speaks_for || filters.since) details.open = true;
    if (details.open) fillLevers();
  }

  let leversAsked = false;
  function fillLevers() {
    if (leversAsked) return;
    leversAsked = true;
    leversKnown().then(
      (known) => {
        const measures = Object.keys(known.levers)
          .filter((id) => known.levers[id].measure === true)
          .map((id) => [id, leverName(known, id)])
          .sort(([, a], [, b]) => a.localeCompare(b, "de-CH"));
        clear(lever).append(el("option", { value: "" }, t("filter.alle")), ...measures.map(([id, name]) => el("option", { value: id }, name)));
        lever.value = filters.lever;
      },
      () => {
        leversAsked = false; // Ohne die Liste geht alles andere weiter. Beim nächsten Aufklappen ein neuer Versuch
      },
    );
  }

  function apply() {
    const wanted = { search: search.value.trim(), lever: lever.value, path: path.value, speaks_for: speaks.value, since: since.checked };
    if (JSON.stringify(wanted) === JSON.stringify(filters)) return;
    filters = wanted;
    const hash = new URLSearchParams();
    for (const [name, key] of Object.entries(KEYS)) if (filters[key]) hash.set(name, filters[key]);
    if (filters.since) hash.set("neu", "1");
    history.replaceState(history.state, "", hash.size ? `#${hash}` : location.pathname);
    load();
  }

  let typing = 0;
  search.addEventListener("input", () => {
    clearTimeout(typing);
    typing = setTimeout(apply, 300);
  });
  form.addEventListener("change", apply);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(typing);
    apply();
  });
  shuffle.addEventListener("click", () => {
    const before = lot;
    while (lot === before) lot = 1 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9999);
    sessionStorage.setItem(LOT_KEY, lot);
    load();
  });
  addEventListener("hashchange", () => {
    filters = filtersFromHash();
    fill();
    load();
  });

  details.addEventListener("toggle", () => details.open && fillLevers());

  fill();
  load();
}

const page = await startPage("vorschlaege-liste");
if (page) show(page);
