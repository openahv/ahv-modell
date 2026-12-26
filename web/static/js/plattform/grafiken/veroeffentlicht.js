// Eine veröffentlichte Grafik (/grafik/K7M2QX) oder ein Vortrag (/folien/K7M2QX), auch mit der Nummer einer Fassung dahinter. Es gelten die Zahlen vom Tag
// der Freigabe. Auf der Seite steht immer, von wem es stammt und dass es nicht von OpenAHV ist.

import { call } from "../api.js";
import { announce, badge, byline, clear, copyText, el, icon, patiently } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { publicLink, spotOf } from "../vorschlaege/arten.js";
import { formatDay } from "../zahlen.js";
import { composeDeck, drawPage } from "./folienbau.js";
import { toNode } from "./knoten.js";
import { aroundOwn } from "./rand.js";
import { axesOf, blockedBy, withoutNotes } from "./regeln.js";
import { completed, loadOffers, MissingSeries, present as presentChart, resolve } from "./stand.js";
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

/** Hinter einem geheimen Link steht ein Entwurf. Dort gelten die Zahlen von heute, bei allem Veröffentlichten immer jene von der Freigabe. */
const isDraft = (view) => view.state === "shared_draft";

async function showChart(host, view, t, address) {
  const { content, result, title, author } = view;
  const offers = await loadOffers();
  if (blockedBy(content, offers)) throw new MissingSeries(view.code, "blocked"); // sonst stünden zwei Einheiten auf einer Achse
  const shown = isDraft(view) ? await resolve(content) : presentChart(content, await completed(content, result));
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

/** @returns {Promise<boolean>} Steht auf jeder Folie alles, was darauf gehört? */
async function showDeck(host, view, t, address) {
  const words = await textsOf("grafiken");
  const content = withoutNotes(view.content);
  const about = { author: view.author.name, isUnnamed: view.isUnnamed, title: view.title, address, stored: isDraft(view) ? null : view.result };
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
  return !pages.some(({ isIncomplete }) => isIncomplete);
}

/**
 * Nach einem Widerruf der Einwilligung fehlt hinter dem geheimen Link der Name. Für den Zeichner heisst «kein Absender», dass die Grafik von OpenAHV stammt:
 * Dann steht unser Zeichen darauf, und der Satz «nicht von OpenAHV» fehlt. Darum steht dort immer jemand.
 */
const withSender = (view, t) =>
  view.author.name ? view : { ...view, author: { ...view.author, name: t("oeffentlich.ohne_name") }, isUnnamed: true };

const band = (text, ...more) => el("p", { class: "hinweis wichtig", role: "note" }, text, more);

/** Was mit dieser Fassung ist, bevor jemand ihre Zahlen liest. */
const states = (view, t) => [
  isDraft(view) ? band(t("oeffentlich.entwurf")) : null,
  view.state === "withdrawn" ? band(t("oeffentlich.zurueck", { tag: formatDay(view.state_since) })) : null,
  view.newest ? band(t("oeffentlich.neuer"), " ", el("a", { href: publicLink(view) }, t("oeffentlich.neuer_link"))) : null,
  view.corrected_at ? band(t("oeffentlich.berichtigt", { tag: formatDay(view.corrected_at) })) : null,
  view.result_now ? band(t("oeffentlich.heute_anders")) : null,
];

/** Wer dahintersteht, was das Team dazu sagt und wie man etwas meldet. Dasselbe wie bei einem Vorschlag (131). */
async function showPerson(host, view, t) {
  const { statement, interests } = view;
  const konten = await textsOf("konten");
  const { interestInWords } = await import("../konten/interessen.js");
  const given = interests?.length
    ? el(
        "ul",
        {},
        interests.map((entry) => el("li", {}, el("b", {}, `${konten(`gruppe.${entry.group}`)}: `), interestInWords(konten, entry))),
      )
    : el("p", {}, interests ? t("oeffentlich.keine_interessen") : t("oeffentlich.interessen_offen"));
  const report = async () => {
    const { openHelp } = await import("../hilfe/fenster.js");
    // Einen Entwurf findet das Team nur mit dem geheimen Schlüssel. Er geht als eigene Angabe mit und steht nie in der Stelle, denn die bleibt gespeichert.
    if (isDraft(view)) await openHelp("report", `entwurf:${view.code}`, { shareToken: view.share_token });
    else await openHelp("report", spotOf(view, view.edition));
  };
  const link = `${location.origin}${publicLink(view)}`;
  clear(host).append(
    ...[
      statement
        ? el(
            "section",
            {},
            el("h2", {}, t("oeffentlich.stellungnahme", { name: statement.by })),
            el("div", { class: "p-voice" }, el("p", { class: "gd-words" }, statement.text)),
          )
        : null,
      view.isUnnamed
        ? null
        : el("section", {}, el("h2", {}, t("oeffentlich.interessen")), given, el("p", { class: "p-hint" }, t("oeffentlich.bestaetigt"))),
      isDraft(view) ? null : el("p", { class: "p-hint" }, t("oeffentlich.lizenz", { name: view.author.name })),
      el(
        "div",
        { class: "p-buttons gw-actions" },
        isDraft(view) ? null : button(t("oeffentlich.link"), () => copyText(link, t("oeffentlich.link_kopiert")), "link"),
        el("button", { type: "button", class: "p-link", onclick: report }, t("oeffentlich.melden")),
      ),
    ].filter(Boolean),
  );
}

const STYLES = ["arbeitsplatz", "grafiken", "werkstatt"];
/** Auf Seiten, die sonst keine Grafik zeigen, zum Beispiel in der Verwaltung, laden die Stile erst jetzt. */
function needStyles() {
  const known = document.head.querySelector('link[href$="/plattform.css"]')?.getAttribute("href");
  if (!known) return;
  for (const name of STYLES) {
    const href = known.replace(/plattform\.css$/, `${name}.css`);
    if (!document.head.querySelector(`link[href="${href}"]`)) document.head.append(el("link", { rel: "stylesheet", href }));
  }
}

/**
 * Nur die Grafik oder die Folien, ohne Absender. So liest sie das Team vor der Freigabe, mit den Zahlen in view.result.
 * @returns {Promise<boolean>} Fehlt nichts? Eine Folie kann eine Lücke haben, eine Grafik erscheint ganz oder gar nicht
 */
export async function showContent(host, given, { t, address }) {
  const view = withSender(given, t);
  needStyles();
  if (view.kind === "deck") return showDeck(host, view, t, address);
  await showChart(host, view, t, address);
  return true;
}

/**
 * Zeigt, was andere sehen: auf der öffentlichen Seite und hinter einem geheimen Link.
 * @param {HTMLElement} host
 * @param {object} view Form PublicDocument, kind «chart» oder «deck»
 * @param {{ t: (key: string, values?: object) => string, address: string }} setup t aus wordsFor(view.kind)
 */
export async function showView(host, given, { t, address }) {
  const view = withSender(given, t);
  const [body, person] = [el("div", {}), el("div", { class: "gd-from" })];
  clear(host).append(
    ...states(view, t).filter(Boolean),
    el(
      "div",
      { class: "gd-from" },
      el("p", { class: "gf-foreign" }, t(`oeffentlich_von.${view.kind}`, { name: view.author.name })),
      view.isUnnamed ? null : byline(view.author),
      view.published_at ? el("p", { class: "p-hint" }, t("oeffentlich.stand", { tag: formatDay(view.published_at), nummer: view.edition })) : null,
      view.summary ? el("p", {}, view.summary) : null,
    ),
    body,
    person,
  );
  // Fehlen die Sätze zum Konto, steht trotzdem die Grafik da.
  await Promise.all([showContent(body, view, { t, address }), showPerson(person, view, t).catch(console.error)]);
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
