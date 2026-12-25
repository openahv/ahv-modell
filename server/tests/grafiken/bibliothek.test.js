// Die Bibliothek der Grafiken in einem nachgebauten Browser: suchen, nahe Fragen, Merkliste, Links. Die Suche der ganzen Seite ist hier gespielt.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/grafiken" });
for (const name of ["document", "location", "history", "Node", "CSS", "localStorage"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true, writable: true });
Object.assign(document.body.dataset, { root: "/", plattform: "an", stufe: "3" });
globalThis.BroadcastChannel = undefined;
let coarse = false;
globalThis.matchMedia = (query) => ({ matches: coarse && query.includes("pointer"), addEventListener() {} });
globalThis.scrollTo = () => {};

const TEXTS = new URL("../../../web/texts/de/plattform/", import.meta.url);
const JS = "../../../web/static/js/plattform/";
let account = null; // die Liste im Konto, wenn jemand angemeldet ist
globalThis.fetch = async (address, { method = "GET", body } = {}) => {
  const texts = /texte-([a-z-]+)\.json$/.exec(address)?.[1];
  if (texts) return Response.json(parse(readFileSync(new URL(`${texts}.yaml`, TEXTS), "utf8")));
  if (!account) throw new TypeError("Failed to fetch");
  const member = { id: "p1", name: "Beispielperson P", handle: null, role: "member", verified: true, can: ["save"], notices: [] };
  if (address.endsWith("/session")) return Response.json({ signed_in: true, stage: "full", needs: [], ends_at: null, member });
  if (method === "GET") return Response.json({ items: account });
  account = JSON.parse(body).items;
  return new Response(null, { status: 204 });
};

// Die Suche: ihre Rangfolge mit den Punkten, und die Fragen, bei denen ihr die beste Grafik gut genug passt.
const RANKED = {
  lohnabzug: { beitragssatz: 9 },
  rente: { rentenhoehe: 9, babyboomer: 3, beitragssatz: 2.9 },
  tief: { anderswo: 9 },
  marsmenschen: { gesetz: 9, babyboomer: 3, rentenhoehe: 0.5, beitragssatz: 0.4, anderswo: 0.3 },
  mondlandung: { babyboomer: 0.5 },
};
const FITS = ["lohnabzug", "rente", "tief"];
const ANSWERS = {
  rente: { id: "antwort.hoechste-rente", kind: "answer", title: "Wie hoch ist die höchste Rente?" },
  grenzgaenger: { id: "antwort.grenzgaenger", kind: "answer", title: "Zahlen Grenzgänger in die AHV?" },
};
const search = { loads: true, there: true, loaded: 0, asked: [], before: {} };
globalThis.play = {
  knowledge: async () => {
    if (search.hangs) await new Promise(() => {});
    if (!search.loads) throw new TypeError("Failed to fetch");
    search.loaded += 1;
    return { places: 1520 };
  },
  async searchSite(text, page, { count, kinds }) {
    search.asked.push([text, page, count, kinds.join()]);
    await search.before[text];
    if (kinds[0] === "answer") return ANSWERS[text] ? [ANSWERS[text]] : [];
    return FITS.includes(text) ? [{ id: "irgendeine", kind: "chart" }] : [];
  },
  rankedCharts(index, text) {
    assert.equal(index.places, 1520, "der Index von knowledge()");
    return Object.entries(RANKED[text] ?? {}).map(([name, score]) => ({ place: { id: name === "gesetz" ? "gesetz" : `grafiken.${name}` }, score }));
  },
};
const PLAYED = `data:text/javascript,${encodeURIComponent("export const { knowledge, rankedCharts, searchSite } = globalThis.play;")}`;
registerHooks({
  resolve(name, context, next) {
    if (name === "../fragen/suchlogik.js") {
      if (!search.there) throw new TypeError("Failed to fetch dynamically imported module");
      return { url: PLAYED, shortCircuit: true };
    }
    const found = next(name, context);
    const number = /\?seite=\d+$/.exec(context.parentURL ?? "")?.[0];
    return number && found.url.includes("/js/plattform/") ? { ...found, url: found.url + number } : found;
  },
});

const card = (name, title, kinds, words) =>
  `<li class="gf-card" data-fakt="${name}" data-arten="${kinds}" data-woerter="${words}"><h3><a href="/grafiken/${name}">${title}</a></h3><p>Satz</p><div class="gf-card-foot"></div></li>`;
const PAGE = `<main><h1>Grafiken</h1><div data-suche></div>
  <nav class="gf-themes"><ul><li><a href="#thema-lohn">Lohn</a></li><li><a href="#thema-rente">Rente</a></li></ul></nav>
  <div data-liste>
    <section class="gf-theme" id="thema-lohn"><h2>Lohn</h2><ul class="gf-cards">${card("beitragssatz", "Wie viel vom Lohn geht an die AHV?", "fact", "Lohnabzug")}</ul></section>
    <section class="gf-theme" id="thema-rente"><h2>Rente</h2><ul class="gf-cards">${card("rentenhoehe", "Wie hoch ist die Rente?", "fact", "Minimalrente")}
      ${card("babyboomer", "Wann gehen die Babyboomer in Rente?", "fact federal", "geburtenstark")}</ul></section>
  </div>
  <div class="gf-shelf" data-merkliste hidden></div></main>`;

const pause = (time = 10) => new Promise((resolve) => setTimeout(resolve, time));
const until = async (check) => {
  for (let step = 0; step < 300 && !check(); step += 1) await pause();
  assert.ok(check(), String(check));
};
const all = (selector) => [...document.querySelectorAll(selector)];
const visible = (node) => !node.closest("[hidden]");
const NOTHING = "Dazu haben wir keine Grafik gefunden. Schauen Sie in den Themen.";
const shown = () =>
  all("[data-fakt]")
    .filter(visible)
    .map((node) => node.dataset.fakt);
const status = () => document.querySelector(".gf-status").textContent;
const buttons = () => all(".gf-more button").map((node) => node.textContent);
const press = (text) =>
  all("main button, main a")
    .find((node) => visible(node) && node.textContent === text)
    .click();
const isFocused = (selector) => document.activeElement?.matches(selector) ?? false; // nie den Knoten selbst vergleichen, siehe hilfe/speicherwacht.js
const kept = () => JSON.parse(localStorage.getItem("openahv.merkliste") ?? "[]");
async function type(text) {
  const input = document.querySelector("#gf-search");
  input.value = text;
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  await pause(300);
}

let opened = 0;
let listeners = [];
async function open(hash = "", page = PAGE) {
  opened += 1;
  listeners = [];
  globalThis.addEventListener = (type_, listener) => listeners.push([type_, listener]);
  document.body.innerHTML = page;
  history.replaceState(null, "", `/grafiken${hash}`);
  const cards = all("[data-fakt]").length;
  await import(`${JS}grafiken/bibliothek.js?seite=${opened}`);
  await until(() => all(".gf-shelf-button").length === cards && !document.querySelector(".gf-shelf").hasAttribute("data-wartet"));
  await pause();
}
async function goTo(hash) {
  history.replaceState(null, "", `/grafiken${hash}`);
  for (const [type_, listener] of listeners) if (type_ === "hashchange") listener();
  await pause();
}

beforeEach(() => {
  account = null;
  // biome-ignore lint/suspicious/noDocumentCookie: Jeder Test beginnt ohne Konto.
  document.cookie = "__Host-openahv-da=; Path=/; Secure; Max-Age=0";
  localStorage.clear();
  Object.assign(search, { loads: true, there: true, loaded: 0, asked: [], before: {} });
  coarse = false;
});

test("eine Frage bringt die passenden Grafiken, die beste zuerst, und die Adresse merkt sie sich", async () => {
  await open();
  assert.deepEqual(shown(), ["beitragssatz", "rentenhoehe", "babyboomer"]);
  assert.equal(document.querySelector("label[for=gf-search]").textContent, "Welche Frage haben Sie?");
  await type("rente");
  assert.deepEqual(shown(), ["rentenhoehe", "babyboomer"]);
  assert.equal(status(), "2 Grafiken könnten passen.");
  assert.equal(location.hash, "#suche=rente");
  assert.ok(!visible(document.querySelector(".gf-themes")));
  await type("lohnabzug");
  assert.deepEqual([shown(), status()], [["beitragssatz"], "Eine Grafik könnte passen."]);
  assert.deepEqual(buttons(), ["Alle Grafiken zeigen", "Meine Frage ist nicht dabei"], "Ob sie passt, weiss nur die Person");
  assert.deepEqual(search.asked.slice(-2), [
    ["lohnabzug", "", 1, "chart"],
    ["lohnabzug", "", 1, "answer"],
  ]);
  await type("");
  assert.deepEqual([shown(), status(), location.hash], [["beitragssatz", "rentenhoehe", "babyboomer"], "", ""]);
  assert.deepEqual(
    all("[data-liste] .gf-theme").map((section) => section.querySelectorAll("[data-fakt]").length),
    [1, 2],
    "jede Karte wieder in ihrem Thema",
  );
});

test("passt nichts, zeigt sie die nächsten Fragen und nimmt einen Wunsch entgegen", async () => {
  const FOUR = PAGE.replace(
    'id="thema-rente"><h2>Rente</h2><ul class="gf-cards">',
    (start) => start + card("anderswo", "Was gilt anderswo?", "fact", "fern"),
  );
  await open("#suche=marsmenschen", FOUR);
  await until(() => status());
  assert.equal(status(), "Diese Fragen kommen Ihrer am nächsten.");
  assert.deepEqual(shown(), ["babyboomer", "rentenhoehe", "beitragssatz"], "höchstens drei, und nur Grafiken von hier");
  assert.deepEqual(
    search.asked.map(([text]) => text),
    ["marsmenschen", "marsmenschen"],
  );
  assert.deepEqual(buttons(), ["Alle Grafiken zeigen", "Meine Frage ist nicht dabei"]);
  press("Alle Grafiken zeigen");
  assert.ok(isFocused("h1"), "der Fokus fällt nicht ins Leere");
  await until(() => shown().length === 4);
  assert.equal(document.querySelector("#gf-search").value, "");
});

test("passt eine fertige Antwort, steht der Link darauf über den Karten, ob es Grafiken gibt oder nicht", async () => {
  await open("#suche=rente");
  await until(() => status());
  const answer = () => document.querySelector(".gf-answer");
  assert.deepEqual([shown().length, status()], [2, "2 Grafiken könnten passen."]);
  assert.equal(answer().textContent, "Kurze Antwort dazu: Wie hoch ist die höchste Rente?");
  assert.equal(answer().querySelector("a").getAttribute("href"), "/fragen.html#frage=rente&stelle=antwort.hoechste-rente");
  assert.deepEqual(
    all(".gf-answer, .gf-hits, [data-liste]").map((node) => node.className),
    ["gf-answer", "gf-hits", ""],
  );
  await type("grenzgaenger");
  assert.deepEqual([shown().length, status()], [3, NOTHING]);
  assert.equal(answer().textContent, "Kurze Antwort dazu: Zahlen Grenzgänger in die AHV?");
  await type("lohnabzug");
  assert.equal(answer().textContent, "", "ohne passende Antwort steht nichts da");
  await type("rente");
  press("Alle Grafiken zeigen");
  await until(() => shown().length === 3);
  assert.equal(answer().textContent, "");
  search.loads = false;
  await type("rente");
  assert.deepEqual([answer().textContent, /^Die Suche lädt gerade nicht/.test(status())], ["", true]);
});

test("eine Grafik, die es hier nicht gibt, kommt aus der Suche nicht herein", async () => {
  await open("#suche=tief");
  await until(() => status());
  assert.deepEqual([shown(), status()], [["beitragssatz", "rentenhoehe", "babyboomer"], NOTHING]);
});

test("findet sie gar nichts, bleiben alle Grafiken nach Themen stehen, und die Seite sagt es", async () => {
  await open("#suche=quantenphysik");
  await until(() => status());
  assert.deepEqual([shown().length, status()], [3, NOTHING]);
  assert.ok(visible(document.querySelector(".gf-themes")));
  assert.deepEqual(buttons(), ["Meine Frage ist nicht dabei"]);
  await type("rente");
  assert.deepEqual([shown().length, status()], [2, "2 Grafiken könnten passen."]);
  search.loads = false;
  await type("??");
  assert.deepEqual([shown().length, status()], [3, NOTHING], "auch ohne die Suche");
  await type("");
  assert.deepEqual([shown().length, status(), buttons()], [3, "", []]);
});

test("lädt die Suche nicht, zählen die Wörter auf den Karten, und die Seite sagt es", async () => {
  await open();
  search.loads = false;
  await type("Wie hoch ist die MINIMALRENTE?");
  assert.deepEqual(shown(), ["rentenhoehe"]);
  assert.match(status(), /^Die Suche lädt gerade nicht/);
  await type("Lohnabzug wie die Rente");
  assert.deepEqual(shown(), ["beitragssatz", "rentenhoehe"], "ein Wort sagt mehr, je weniger Karten es tragen");
  await type("Satz");
  assert.deepEqual([shown().length, status()], [3, NOTHING], "ein Wort, das auf jeder Karte steht, sagt nichts");
});

test("fehlt sogar die Datei der Suche, geht es genauso weiter", async () => {
  await open();
  search.there = false;
  await type("Wie hoch ist die Minimalrente?");
  assert.deepEqual(shown(), ["rentenhoehe"]);
  assert.match(status(), /^Die Suche lädt gerade nicht/);
});

test("die gespielte Suche gleicht der echten: Die Datei gibt es, und sie kennt dieselben Aufrufe", async () => {
  const real = await import(`${JS}fragen/suchlogik.js`);
  for (const name of Object.keys(globalThis.play)) assert.equal(typeof real[name], "function", name);
});

test("eine langsame alte Antwort überschreibt nie eine neue", async () => {
  await open();
  let go;
  search.before.rente = new Promise((resolve) => {
    go = resolve;
  });
  await type("rente");
  await until(() => status() === "Einen Moment");
  await type("lohnabzug");
  go();
  await pause(50);
  assert.deepEqual([shown(), status()], [["beitragssatz"], "Eine Grafik könnte passen."]);
});

test("die Suche lädt erst, wenn jemand ins Feld geht, und dann schon vor dem ersten Buchstaben", async () => {
  await open();
  assert.equal(search.loaded, 0, "wer nur schaut, lädt keine 400 Kilobyte");
  const input = document.querySelector("#gf-search");
  input.focus();
  input.dispatchEvent(new window.Event("focus"));
  await until(() => search.loaded > 0);
  assert.equal(status(), "");
});

test("mit der Eingabetaste sucht es sofort, und auf dem Handy geht die Tastatur zu", async () => {
  await open();
  const input = document.querySelector("#gf-search");
  for (const [touch, text] of [
    [false, "rente"],
    [true, "lohnabzug"],
  ]) {
    coarse = touch;
    input.focus();
    input.value = text;
    document.querySelector(".gf-search").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));
    await until(() => status() !== "" && shown().length < 3);
    assert.equal(isFocused("#gf-search"), !touch);
  }
});

test("die Merkliste zählt, zeigt, gibt sich als Link weiter und leert sich mit Rückweg", async () => {
  localStorage.setItem("openahv.merkliste", '["vorschlag:K7M2QX"]');
  await open();
  const bar = document.querySelector(".gf-shelf");
  assert.ok(bar.hidden, "ein Vorschlag auf der Liste gehört nicht hierher");
  const stars = all(".gf-shelf-button");
  assert.equal(stars[2].getAttribute("aria-label"), "Merken: Wann gehen die Babyboomer in Rente?");
  stars[2].click();
  await until(() => !bar.hidden);
  assert.equal(bar.querySelector("p").textContent, "1 Grafik auf Ihrer Merkliste");
  stars[0].click();
  await until(() => bar.querySelector("p").textContent === "2 Grafiken auf Ihrer Merkliste");
  const link = bar.querySelector("a");
  assert.equal(link.getAttribute("href"), "#gemerkt=babyboomer,beitragssatz", "in der Reihenfolge, in der sie dazukamen");

  const copied = [];
  Object.defineProperty(globalThis, "navigator", { value: { clipboard: { writeText: async (text) => void copied.push(text) } }, configurable: true });
  press("Link kopieren");
  await until(() => copied.length);
  assert.equal(copied[0], "https://openahv.test/grafiken#gemerkt=babyboomer,beitragssatz");

  await goTo("#gemerkt=babyboomer,beitragssatz");
  assert.deepEqual([shown(), status()], [["babyboomer", "beitragssatz"], "Eine Auswahl von 2 Grafiken."]);
  assert.deepEqual(buttons(), ["Alle Grafiken zeigen"], "schon alle gemerkt");
  const empty = all(".gf-shelf button").find((node) => node.textContent === "Leeren");
  empty.focus();
  empty.click();
  await until(() => bar.hidden);
  assert.deepEqual(kept(), ["vorschlag:K7M2QX"], "was keine Grafik ist, bleibt");
  assert.ok(isFocused("h1"));
  document.querySelector(".p-toast button").click();
  await until(() => !bar.hidden);
  assert.deepEqual(kept(), ["vorschlag:K7M2QX", "fakt:babyboomer", "fakt:beitragssatz"]);
  await goTo("");
  assert.equal(shown().length, 3, "mit «Zurück» steht wieder alles da");
});

test("ein geteilter Link zeigt die Auswahl, Unbekanntes darin stört nicht, und alles kommt mit einem Klick auf die eigene Liste", async () => {
  await open("#gemerkt=babyboomer,gibt-es-nicht,rentenhoehe,babyboomer,%3Cimg%3E");
  await until(() => status());
  assert.deepEqual([shown(), status()], [["babyboomer", "rentenhoehe"], "Eine Auswahl von 2 Grafiken."]);
  assert.deepEqual(kept(), [], "ein Link allein legt nichts ab");
  press("Alle auf meine Merkliste");
  await until(() => kept().length === 2);
  await until(() => !buttons().includes("Alle auf meine Merkliste"));
  assert.deepEqual(kept(), ["fakt:babyboomer", "fakt:rentenhoehe"]);
  await open("#gemerkt=gibt-es-nicht");
  assert.deepEqual([shown().length, status()], [3, ""]);
});

test("ein Sprung zu einem Thema ändert nichts", async () => {
  await open();
  await goTo("#thema-rente");
  assert.deepEqual([shown().length, status()], [3, ""]);
});

test("der Umschalter erscheint erst, wenn es verschiedene Arten gibt, und gilt auch für die Suche", async () => {
  await open();
  assert.equal(all(".p-switcher").length, 0, "nur Fakten, nichts zu wählen");
  await open("", PAGE.replace('data-arten="fact" data-woerter="Lohnabzug"', 'data-arten="computed" data-woerter="Lohnabzug"'));
  assert.deepEqual(
    all(".p-switcher button").map((node) => node.textContent),
    ["Alle", "Fakt", "Szenario des Bundes", "Rechnung"],
  );
  press("Rechnung");
  await until(() => shown().length === 1);
  assert.deepEqual(shown(), ["beitragssatz"]);
  assert.deepEqual(
    all(".gf-themes li").map((node) => node.hidden),
    [false, true],
    "ein leeres Thema hat keinen Sprung",
  );
  await type("rente");
  const OTHER = "Von dieser Art haben wir nichts dazu gefunden, von einer anderen schon.";
  await until(() => status() === OTHER);
  assert.deepEqual(
    [shown(), buttons()],
    [[], ["Alle Arten zeigen", "Alle Grafiken zeigen", "Meine Frage ist nicht dabei"]],
    "es gibt etwas dazu, nur nicht von dieser Art",
  );
  press("Alle Arten zeigen");
  await until(() => shown().length === 2);
  assert.equal(all(".p-switcher button")[0].getAttribute("aria-pressed"), "true", "der Umschalter steht wieder auf «Alle»");
  press("Rechnung");
  await type("mondlandung");
  await until(() => status() === NOTHING);
  assert.deepEqual(shown(), ["beitragssatz"], "was nur entfernt passt, gilt nicht als Treffer einer anderen Art");
});

test("«Rückgängig» nach dem Abmelden bringt nichts von der Person in den Browser", async () => {
  account = ["fakt:beitragssatz", "vorschlag:K7M2QX"];
  const { rememberSignIn, forgetSignIn } = await import(`${JS}sitzung.js?seite=${opened + 1}`);
  rememberSignIn(true);
  await open();
  await until(() => all(".gf-shelf-button[aria-pressed=true]").length === 1);
  press("Leeren");
  await until(() => all(".p-toast button").some((node) => node.textContent === "Rückgängig"));
  assert.deepEqual(account, ["vorschlag:K7M2QX"]);
  forgetSignIn({ signedOut: true });
  all(".p-toast button")
    .find((node) => node.textContent === "Rückgängig")
    .click();
  await pause(50);
  assert.deepEqual([kept(), account], [[], ["vorschlag:K7M2QX"]]);
});

test("ein Sprung zum Inhalt lässt die Suche stehen", async () => {
  await open("#suche=rente");
  await until(() => shown().length === 2);
  await goTo("#inhalt");
  assert.deepEqual([shown().length, document.querySelector("#gf-search").value], [2, "rente"]);
});

test("wer das Feld leert, während die Suche noch läuft, liest danach nicht «Einen Moment»", async () => {
  await open();
  search.before.rente = pause(900);
  await type("rente");
  await type("");
  await pause(900);
  assert.equal(status(), "");
});

test("kommen die Treffer, während jemand schon auf einer Karte ist, bleibt der Fokus dort", async () => {
  await open();
  let go;
  search.before.rente = new Promise((resolve) => {
    go = resolve;
  });
  await type("rente");
  document.querySelector('[data-fakt="babyboomer"] a').focus();
  go();
  await until(() => shown().length === 2);
  assert.ok(isFocused('[data-fakt="babyboomer"] a'));
  search.before.lohnabzug = pause(50);
  await type("lohnabzug");
  await until(() => shown().length === 1);
  assert.ok(isFocused("h1"), "die Karte ist weg, der Fokus steht beim Titel");
});

test("ein sehr langer Link sucht nur mit dem Anfang", async () => {
  await open(`#suche=${"rente".repeat(4000)}`);
  await until(() => search.asked.length > 0);
  assert.equal(search.asked[0][0].length, 500);
  assert.equal(document.querySelector("#gf-search").getAttribute("maxlength"), "500");
});

test("hängt die Leitung, zählen nach einer Weile die Wörter auf den Karten", async () => {
  const usual = globalThis.setTimeout;
  await open();
  globalThis.setTimeout = (run, time, ...more) => usual(run, time === 8000 ? 20 : time, ...more);
  search.hangs = true;
  try {
    await type("lohnabzug");
    await until(() => status().startsWith("Die Suche lädt gerade nicht"));
    assert.deepEqual(shown(), ["beitragssatz"]);
  } finally {
    search.hangs = false;
    globalThis.setTimeout = usual;
  }
});

test("mit einem Konto steht da, wo man Eigenes baut, ohne Konto und vor der dritten Stufe nicht", async () => {
  const makers = () => document.querySelector(".gf-make");
  await open();
  assert.ok(makers().hidden, "ohne Konto wäre der Link eine Sackgasse");
  // biome-ignore lint/suspicious/noDocumentCookie: Jetzt ist jemand angemeldet.
  document.cookie = "__Host-openahv-da=1; Path=/; Secure";
  account = [];
  await open();
  await until(() => !makers().hidden);
  assert.deepEqual(
    [...makers().querySelectorAll("a")].map((link) => link.getAttribute("href")),
    ["/grafik", "/folien"],
  ); // prettier-ignore
  const { stufe } = document.body.dataset;
  document.body.dataset.stufe = "2";
  await open();
  await pause(50);
  assert.ok(makers().hidden, "Die Seiten gibt es erst mit der dritten Stufe");
  document.body.dataset.stufe = stufe;
});
