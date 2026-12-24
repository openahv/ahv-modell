// Die Seite «Fragen»: über den häufigen Fragen das Feld, darunter die Wege zum Team. Die häufigen Fragen selbst schreibt der Bau (texts/de/fragen.md).
//
// «fragen.html#frage=Wann+ist+der+Fonds+leer» sucht gleich. Was nach dem «#» steht, erfährt kein Server.

import { el, fromStage, ready } from "../bausteine.js";
import { openHelp } from "../hilfe/fenster.js";
import { textsOf } from "../texte.js";
import { showQuestions } from "./ansicht.js";

const asked = () => new URLSearchParams(location.hash.slice(1)).get("frage")?.trim() ?? "";

const [t] = await Promise.all([textsOf("fragen"), ready()]);
const page = document.getElementById("inhalt");
const host = el("section", { class: "q-big" });
const often = el("h2", {}, t("fragen.haeufig"));
page.querySelector(".vorspann").after(host, often);

const way = (title, text, target) => el("li", {}, target(el("strong", {}, title)), el("p", {}, text));
const button = (what) => (label) => el("button", { type: "button", class: "p-link", onclick: () => openHelp(what, "seite:fragen") }, label);
const link = (address) => (label) => el("a", { href: address }, label);
page.append(
  el("h2", {}, t("fragen.team")),
  el(
    "ul",
    { class: "q-ways" },
    way(t("fragen.melden"), t("fragen.melden_satz"), button("report")),
    way(t("fragen.rueckmeldung"), t("fragen.rueckmeldung_satz"), button("feedback")),
    fromStage(2) ? way(t("fragen.daraus"), t("fragen.daraus_satz"), link("meldungen")) : null,
  ),
);

const view = await showQuestions(host, { page: "fragen", question: asked() });
addEventListener("hashchange", () => {
  if (asked()) view.ask(asked());
});
