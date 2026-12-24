// Seite «Was wurde daraus?» (/meldungen): was aus Meldungen geworden ist, in den Worten des Teams, ohne Namen und ohne den Text einer Meldung. Wie viele
// dasselbe gemeldet haben, steht hier nie.

import { callAll } from "../api.js";
import { el, patiently, startPage, switcher } from "../bausteine.js";
import { entryOf, linkTo } from "../fragen/suchlogik.js";
import { openHelp } from "./fenster.js";
import { placeOfSpot } from "./stellen.js";

const RESULTS = ["fixed", "explained", "as_intended"];
const LOOK = { known: "federal", fixed: "good", explained: "computed", as_intended: "computed" };
const month = new Intl.DateTimeFormat("de-CH", { timeZone: "UTC", month: "long", year: "numeric" });
const monthInWords = (text) => month.format(new Date(`${text}-15T12:00:00.000Z`));

const { t, place } = await startPage("hilfe");

async function outcomeRow({ code, spot, outcome, result, month: at, version, decision }) {
  const about = spot ? await placeOfSpot(spot).catch(() => null) : null;
  const why = decision ? await entryOf(decision.toLowerCase()).catch(() => null) : null;
  return el(
    "li",
    { id: code },
    el(
      "p",
      { class: "p-hint" },
      el("span", { class: `p-badge p-badge-${LOOK[result]}` }, t(`ergebnis.${result}`)),
      " ",
      about ? [about.link ? el("a", { href: about.link }, about.label) : about.label, ", "] : null,
      monthInWords(at),
    ),
    el("p", {}, outcome),
    el(
      "p",
      { class: "p-hint" },
      why ? [el("a", { href: linkTo(why.link) }, t("daraus.entscheid", { nummer: decision })), ", "] : null,
      [version ? t("daraus.version", { version }) : null, t("daraus.meldung", { kennung: code })].filter(Boolean).join(", "),
    ),
  );
}

const outcomeList = (rows) => el("ul", { class: "h-outcomes" }, rows);

async function show(items) {
  const entries = await Promise.all(items.map(async (item) => ({ result: item.result, node: await outcomeRow(item) })));
  const known = entries.filter(({ result }) => result === "known");
  const done = entries.filter(({ result }) => result !== "known");
  const list = el("div", { "aria-live": "polite" });
  const choose = (wanted) => {
    const shown = done.filter(({ result }) => !wanted || result === wanted).map(({ node }) => node);
    list.replaceChildren(shown.length ? outcomeList(shown) : el("p", { class: "p-empty" }, t("daraus.keine")));
  };
  choose("");
  const options = [["", t("daraus.alle")], ...RESULTS.map((result) => [result, t(`ergebnis.${result}`)])];
  return [
    known.length ? [el("h2", {}, t("daraus.bekannt")), outcomeList(known.map(({ node }) => node))] : [],
    done.length ? [el("h2", {}, t("daraus.erledigt")), el("p", {}, switcher(options, "", choose, t("daraus.filter"))), list] : [],
  ].flat();
}

const host = el("div", {});
place.append(
  host,
  el("p", { class: "p-buttons" }, el("button", { type: "button", class: "knopf-leise", onclick: () => openHelp("report") }, t("daraus.melden"))),
);
await patiently(
  host,
  async () => show(await callAll("/public/outcomes")),
  (nodes) => (nodes.length ? nodes : null),
  { empty: el("p", { class: "p-empty" }, t("daraus.leer")) },
);
