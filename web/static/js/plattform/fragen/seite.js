// Die Seite «Fragen»: über den häufigen Fragen das Feld, darunter die Wege zum Team. Die häufigen Fragen selbst schreibt der Bau (texts/de/fragen.md).
//
// «fragen.html#frage=Wann+ist+der+Fonds+leer» sucht gleich, mit «&stelle=antwort.fonds_leer» steht genau dieser Treffer offen da. Was nach dem «#»
// steht, erfährt kein Server.

import { el, ready } from "../bausteine.js";
import { openHelp } from "../hilfe/fenster.js";
import { textsOf } from "../texte.js";
import { showQuestions } from "./ansicht.js";

const asked = () => {
  const values = new URLSearchParams(location.hash.slice(1));
  return { question: values.get("frage")?.trim() ?? "", place: values.get("stelle") ?? "" };
};

const [t] = await Promise.all([textsOf("fragen"), ready()]);
const host = el("section", { class: "q-big" });
document.getElementById("q-page").append(host, el("h2", {}, t("fragen.haeufig")));

// Die Seite mit den Meldungen baut 134. Gibt es sie, steht sie auch im Fuss.
const hasReports = document.querySelector('.fuss a[href$="/meldungen"]') !== null;
const way = (title, text, target) => el("li", {}, target(el("strong", {}, title)), el("p", {}, text));
const button = (what) => (label) => el("button", { type: "button", class: "p-link", onclick: () => openHelp(what, "seite:fragen") }, label);
const link = (address) => (label) => el("a", { href: address }, label);
document
  .getElementById("inhalt")
  .append(
    el("h2", {}, t("fragen.team")),
    el(
      "ul",
      { class: "q-ways" },
      way(t("fragen.melden"), t("fragen.melden_satz"), button("report")),
      way(t("fragen.rueckmeldung"), t("fragen.rueckmeldung_satz"), button("feedback")),
      hasReports ? way(t("fragen.daraus"), t("fragen.daraus_satz"), link("meldungen")) : null,
    ),
  );

const view = await showQuestions(host, { page: "fragen", ...asked() });
// Fragt jemand hier weiter, passt die Adresse nicht mehr dazu. Bliebe sie stehen, täte derselbe Treffer im Fenster «Suchen» danach nichts. Folgt jemand
// einem Link, bleibt sie: So zeigt «Zurück» dieselbe Antwort nochmals.
const forget = () => location.hash && history.replaceState(null, "", location.pathname + location.search);
host.addEventListener("input", forget);
host.addEventListener("click", (event) => event.target.closest(".q-samples button, .suche-treffer button") && forget());
addEventListener("hashchange", () => {
  const { question, place } = asked();
  if (question) view.ask(question, place);
});
