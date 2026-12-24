// Eine veröffentlichte Grafik (/grafik/K7M2QX) oder ein Vortrag (/folien/K7M2QX), auch mit der Nummer einer Fassung dahinter. Es gelten die Zahlen vom Tag
// der Freigabe. Auf der Seite steht immer, von wem es stammt und dass es nicht von OpenAHV ist.

import { call } from "../api.js";
import { announce, badge, byline, clear, el, icon, patiently } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { formatDay } from "../zahlen.js";
import { composeDeck, drawPage } from "./folienbau.js";
import { toNode } from "./knoten.js";
import { aroundOwn } from "./rand.js";
import { axesOf, blockedBy, withoutNotes } from "./regeln.js";
import { loadOffers, MissingSeries, present as presentChart } from "./stand.js";
import { fileName, saveDeck, siteAddress } from "./mitnehmen.js";
import { present, printPages } from "./vorfuehren.js";
import { chartFile, drawChart, saveFile, tableOf } from "./zeichnen.js";

const WAY = /^\/(grafik|folien)\/([2-9A-HJKMNP-TV-Z]{6})(?:\/([1-9]\d{0,3}))?\/?$/i;

/** Was die Adresse meint. null: Hier steht kein Code, also die eigene Werkstatt. */
export function publishedFrom(path) {
  const [, kind, code, edition = null] = WAY.exec(path) ?? [];
  return code ? { kind: kind.toLowerCase() === "grafik" ? "chart" : "deck", code: code.toUpperCase(), edition } : null;
}

const button = (label, run, name, isMain = false) =>
  el("button", { type: "button", class: isMain ? "knopf p-small" : "knopf-leise p-small", onclick: run }, icon(name, 18), label);

async function showChart(host, view, t, address) {
  const { content, result, title, author } = view;
  const offers = await loadOffers();
  if (blockedBy(content, offers)) throw new MissingSeries(view.code, "blocked"); // sonst stünden zwei Einheiten auf einer Achse
  const shown = presentChart(content, result);
  const around = await aroundOwn(content, shown, { axis: axesOf(content, offers)[0] ?? "", author: author.name, address });
  const drawn = { ...shown.content, title };
  const picture = el("div", {});
  const save = async (type) => {
    try {
      saveFile(await chartFile(drawn, shown.values, type, around), `${fileName(title, t("datei.grafik"))}.${type}`);
      announce(t("nehmen.fertig"));
    } catch {
      announce(t("nehmen.ging_nicht"));
    }
  };
  clear(host).append(
    picture,
    el(
      "div",
      { class: "p-buttons gw-actions" },
      ["png", "svg", "csv"].map((type) => button(t(`nehmen.${type}`), () => save(type), type === "csv" ? "download" : "image")),
    ),
    content.opinion ? el("section", { class: "p-voice" }, badge("opinion", author.name), el("p", { class: "gd-words" }, content.opinion)) : "",
  );
  await drawChart(picture, drawn, shown.values, { ...around, heading: 2 });
}

/** Alle Zahlen einer Grafik zum Aufklappen. Die Folie selbst ist ein Bild, und das liest kein Vorleseprogramm Zahl für Zahl. */
function numbersOf({ content, values }, words) {
  const name = content.title ? `${words("seite.tabelle")}: ${content.title}` : words("seite.tabelle");
  const details = el("details", { class: "gf-numbers" }, el("summary", {}, name));
  details.addEventListener("toggle", () => details.open && details.childElementCount === 1 && details.append(tableOf({ content, values }, words)));
  return details;
}

async function showDeck(host, view, t, address) {
  const words = await textsOf("grafiken");
  const content = withoutNotes(view.content);
  const about = { author: view.author.name, address, stored: view.result };
  const pages = await composeDeck(content, about);
  clear(host).append(
    el(
      "div",
      { class: "p-buttons gw-actions" },
      button(t("folie.vorfuehren"), () => present({ t, words, content, pages, about }), "slides", true),
      button(t("folie.powerpoint"), () => saveDeck(pages, { t, words, title: view.title, author: view.author.name }), "download"),
      button(t("folie.pdf"), () => printPages(pages, words, view.title), "download"),
    ),
    el(
      "ol",
      { class: "gd-pages" },
      pages.map((page) =>
        el(
          "li",
          {},
          el("div", { class: "gd-stage" }, toNode(drawPage(page, words))),
          page.boxes.filter(({ kind }) => kind === "chart").map((box) => numbersOf(box, words)),
        ),
      ),
    ),
  );
}

/**
 * Zeigt, was andere sehen: auf der öffentlichen Seite und hinter einem geheimen Link.
 * @param {HTMLElement} host
 * @param {object} view Form PublicDocument, kind «chart» oder «deck»
 * @param {{ t: (key: string, values?: object) => string, address: string }} setup t aus wordsFor(view.kind)
 */
export async function showView(host, view, { t, address }) {
  const body = el("div", {});
  clear(host).append(
    el(
      "div",
      { class: "gd-from" },
      el("p", { class: "gf-foreign" }, t(`oeffentlich_von.${view.kind}`, { name: view.author.name })),
      byline(view.author),
      view.published_at ? el("p", { class: "p-hint" }, t("oeffentlich.stand", { tag: formatDay(view.published_at), nummer: view.edition })) : null,
      view.newest ? el("a", { href: `/${view.kind === "chart" ? "grafik" : "folien"}/${view.code}` }, t("oeffentlich.neuer")) : null,
      view.summary ? el("p", {}, view.summary) : null,
    ),
    body,
  );
  await (view.kind === "chart" ? showChart : showDeck)(body, view, t, address);
}

/** Die ganze Seite zu einem Code. */
export async function openPublished({ code, kind, edition }, { t, place }) {
  const heading = document.querySelector("main h1");
  const host = el("div", {});
  clear(place).append(host);
  const load = () => call("GET", `/public/documents/${code}${edition ? `?edition=${edition}` : ""}`);
  await patiently(host, load, (view) => {
    const isThere = view.kind === kind && view.content;
    heading.textContent = isThere ? view.title : t("oeffentlich.nichts");
    if (view.kind !== kind) return el("p", {}, t("oeffentlich.falsch"));
    if (!isThere) return el("p", {}, view.state === "withdrawn" ? t(`oeffentlich_withdrawn.${kind}`) : t(`oeffentlich_hidden.${kind}`));
    const body = el("div", {});
    showView(body, view, { t, address: siteAddress(location.pathname) }).catch((error) => {
      if (!(error instanceof MissingSeries)) globalThis.reportError?.(error);
      clear(body).append(el("p", { class: "hinweis", role: "alert" }, t("oeffentlich.kaputt")));
    });
    return body;
  });
}
