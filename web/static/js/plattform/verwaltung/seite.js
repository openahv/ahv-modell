// Seite «Verwaltung» (/verwaltung), nur für das Team. Jeder Teil hat eine Adresse hinter dem «#», damit eine Mail oder ein Link genau dorthin führt:
//
//   #eingang            alles, was wartet          #eingang/M4XR7N      ein Fall
//   #finden             eine Person suchen         #finden/KENNUNG      eine Person
//   #einladen           Fachpersonen einladen, ab Stufe 2
//   #protokoll          jede Handlung des Teams    #schalter            Läuft alles? Schalter, Dienst, Ferien
//
// Ein Teil ist eine Funktion (page, host) und gibt eine zurück, die zeigt, was hinter dem Schrägstrich steht.

import { clear, el, fromStage, startPage } from "../bausteine.js";
import { loadData } from "../daten.js";
import { textsOf } from "../texte.js";
import { inbox } from "./eingang.js";
import { invite } from "./einladen.js";
import { finder } from "./finden.js";
import { log } from "./protokoll.js";
import { status } from "./schalter.js";

const PARTS = { eingang: inbox, finden: finder, ...(fromStage(2) ? { einladen: invite } : {}), protokoll: log, schalter: status };
const FIRST = "eingang";

const start = await startPage("verwaltung", { needs: "team" });
if (start) {
  const { t, place } = start;
  const links = new Map(Object.keys(PARTS).map((name) => [name, el("a", { href: `#${name}` }, t(`teil.${name}`))]));
  const guide = el("li", {});
  const nav = el(
    "nav",
    { class: "v-nav", "aria-label": t("teil.titel") },
    el(
      "ul",
      {},
      [...links.values()].map((link) => el("li", {}, link)),
      guide,
    ),
  );
  // Die Anleitung zur Fassung, die hier läuft. Lädt die Adresse nicht, fehlt nur dieser Link
  Promise.all([loadData("seite"), loadData("plattform/modell")]).then(
    ([{ repo_url: address }, { commit }]) =>
      guide.append(
        el(
          "a",
          {
            href: `${address}/blob/${commit}/server/betrieb/dienst.md`,
            target: "_blank",
            rel: "noopener",
            "aria-label": t("teil.anleitung_lang"),
          },
          t("teil.anleitung"),
        ),
      ),
    () => {},
  );
  const page = {
    ...start,
    h: await textsOf("hilfe"), // Arten, Stellen und Angaben einer Meldung heissen hier wie im Fenster «Hilfe»
    /** Im Menü steht, wie viele Fälle warten. */
    count(total) {
      links.get(FIRST).textContent = total ? `${t("teil.eingang")} (${total})` : t("teil.eingang");
    },
  };
  let active = null;
  let show = null;

  const route = () => {
    const [, name, ref = ""] = /^#([a-z]+)(?:\/(.*))?$/.exec(location.hash) ?? [];
    const part = Object.hasOwn(PARTS, name ?? "") ? name : FIRST;
    if (part !== active) {
      const host = el("div", { class: `v-part v-${part}` });
      clear(place).append(nav, host);
      for (const [key, link] of links) {
        if (key === part) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      }
      active = part;
      show = PARTS[part](page, host);
    }
    show(part === name ? decodeURIComponent(ref) : "");
  };
  addEventListener("hashchange", route);
  route();
}
