// Die Seite einer Faktengrafik. Bild, Sätze und Tabelle stehen schon in der Seite. Hier kommt dazu, was einen Browser braucht: Ablesen, Bilder als PNG,
// Kopieren, Merken und «Stimmt etwas nicht?».

import { announce, clear, copyText, el, icon, ready } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { shelfButton } from "./merkliste.js";
import { dateLine, dayNumber, originLine, standOf } from "./saetze.js";
import { aroundOf, chartFile, livePlot, loadFact, saveFile } from "./zeichnen.js";

const ICONS = { wide: "image", square: "image", cite: "pen", link: "link", embed: "share" };

async function start() {
  const page = document.querySelector("[data-fakt]");
  const name = page.dataset.fakt;
  const [t, fact] = await Promise.all([textsOf("grafiken"), loadFact(name), ready()]);
  const around = aroundOf(fact);
  const address = `https://${fact.address}`;

  // Der Link nennt den Stand. Wer ihn später öffnet, erfährt, wenn die Zahlen inzwischen neuer sind. Was nach dem # steht, geht an keinen Server.
  const stand = standOf(fact);
  const then = new URLSearchParams(location.hash.slice(1)).get("stand") ?? "";
  if (dayNumber(then) && dayNumber(then) < dayNumber(stand))
    page.querySelector("figure").before(el("p", { class: "hinweis" }, t("seite.link_alt", { alt: then, neu: stand })));

  livePlot(clear(page.querySelector("[data-bild]")), { ...around, content: fact.content, values: fact.values }, t);

  async function picture(button, form) {
    button.setAttribute("aria-disabled", "true");
    try {
      const blob = await chartFile(fact.content, fact.values, "png", { ...around, form });
      saveFile(blob, `openahv-${name}${form === "square" ? "-quadrat" : ""}.png`);
      announce(t("nehmen.bild_fertig"));
    } catch (error) {
      console.error(error);
      announce(t("nehmen.bild_ging_nicht"));
    } finally {
      button.removeAttribute("aria-disabled");
    }
  }
  const cite = [fact.content.statement, originLine(fact.sources, t), t("nehmen.zitat_grafik", { adresse: address }), dateLine(fact, t)];
  const actions = {
    wide: (button) => picture(button, "wide"),
    square: (button) => picture(button, "square"),
    cite: () => copyText(cite.join(" "), t("nehmen.zitat_kopiert")),
    link: () => copyText(stand ? `${address}#stand=${stand}` : address, t("nehmen.link_kopiert")),
    embed: () => copyText(`${address}.svg`, t("nehmen.einbetten_kopiert")),
  };
  for (const button of page.querySelectorAll("[data-nehmen]")) {
    const what = button.dataset.nehmen;
    button.prepend(icon(ICONS[what]));
    button.addEventListener("click", () => button.getAttribute("aria-disabled") !== "true" && actions[what](button));
    button.hidden = false;
  }

  for (const link of page.querySelectorAll("a[download]")) link.prepend(icon("download"));

  const help = async () => {
    const { openHelp } = await import("../hilfe/fenster.js");
    await openHelp("report", `grafik:${name}`);
  };
  page
    .querySelector("[data-werkzeuge]")
    .append(
      shelfButton(`fakt:${name}`, fact.content.title, t),
      el("button", { type: "button", class: "p-link", onclick: help }, t("seite.stimmt_nicht")),
    );
}

start().catch((error) => console.error(error)); // Bild, Tabelle und Dateien bleiben auch ohne dieses Skript da
