// Die Seite «Muster»: alle gemeinsamen Teile auf einmal, zum Ansehen und Ausprobieren. Es gibt sie nur in der Vorschau.

import { call } from "./api.js";
import { showReasoning } from "./arbeitsplatz/bild.js";
import { PEOPLE, PROPOSALS } from "./beispiele.js";
import {
  announce,
  askYesNo,
  badge,
  byline,
  copyText,
  el,
  field,
  icon,
  monthsInWords,
  notOurs,
  openDialog,
  patiently,
  showError,
  startPage,
  switcher,
  whoPays,
} from "./bausteine.js";
import { openHelp } from "./hilfe/fenster.js";
import { can, session } from "./sitzung.js";
import { showCards } from "./vorschlaege/karten.js";

const page = await startPage("muster");
const { t, host } = page;
const part = (title, ...content) => el("section", {}, el("h2", {}, title), content);
const button = (text, run, kind = "knopf-leise") => el("button", { type: "button", class: kind, onclick: run }, text);
const [person] = PEOPLE;
const proposal = PROPOSALS.at(-1);

const mail = el("input", { type: "email", autocomplete: "off" });
const form = el(
  "form",
  { onsubmit: (event) => event.preventDefault() },
  field(t("muster.mail"), mail, { hint: t("muster.mail_hinweis"), name: "email" }),
  el(
    "div",
    { class: "p-buttons" },
    button(t("muster.fehler_feld"), () =>
      call("PUT", "/profile", { email: "falsch" }).catch((error) => showError(form, Object.assign(error, { field: "email" }))),
    ),
  ),
);
const waiting = el("div", { class: "p-card" });
const cards = el("div", {});
const reasoning = el("div", {});
const who = el("p", {});

host.querySelector("[data-platz]").append(
  part(t("muster.wer"), who),
  part(
    t("muster.knoepfe"),
    el(
      "div",
      { class: "p-buttons" },
      button(t("muster.haupt"), () => announce(t("muster.geklickt")), "knopf"),
      button(t("muster.neben"), () => announce(t("muster.geklickt"), { label: t("meldung.rueckgaengig"), run: () => announce(t("muster.zurueck")) })),
      button(
        t("muster.gefahr"),
        () => askYesNo(t("muster.frage"), t("muster.frage_text"), { danger: true, yes: t("muster.loeschen") }).then((yes) => announce(String(yes))),
        "p-danger",
      ),
      button(t("muster.kopieren"), () => copyText("Beispiel")),
    ),
    switcher(
      [
        ["a", t("muster.eins")],
        ["b", t("muster.zwei")],
      ],
      "a",
      (value) => announce(value),
      t("muster.umschalter"),
    ),
  ),
  part(
    t("muster.fenster"),
    el(
      "div",
      { class: "p-buttons" },
      button(t("muster.mitte"), () => openDialog(t("muster.fenster"), el("p", {}, t("muster.frage_text")))),
      button(t("muster.rechts"), () => openHelp()),
    ),
  ),
  part(t("muster.feld"), form),
  part(t("muster.etiketten"), el("p", {}, badge("fact"), " ", badge("federal"), " ", badge("computed"), " ", badge("opinion", person.name))),
  part(t("muster.absender"), byline(person), el("p", {}, notOurs(person.name))),
  part(
    t("muster.monate"),
    el(
      "ul",
      {},
      [15.8, 1, 0.5, 0.1, -0.6, -1, -13.4].map((value) => el("li", {}, monthsInWords(value))),
    ),
  ),
  part(t("muster.traeger"), el("div", { class: "p-card" }, whoPays(proposal.card.who_pays, { sum: true, large: true }))),
  part(t("muster.laden"), waiting),
  part(t("muster.karten"), cards),
  part(t("muster.begruendung"), reasoning),
  part(
    t("muster.zeichen"),
    el(
      "p",
      {},
      ["search", "note", "check", "warning", "ai", "person", "lock", "share"].map((name) => icon(name, 24)),
    ),
  ),
);
session().then(
  (member) => {
    who.textContent = member ? `${member.name}, ${["save", "share", "publish", "moderate"].filter(can).join(", ")}` : t("vorschau.besuch");
  },
  () => {
    who.textContent = t("fehler.offline");
  },
);
patiently(
  waiting,
  () => call("GET", "/public/outcomes"),
  ({ items }) =>
    items.length
      ? el(
          "ul",
          {},
          items.map((item) => el("li", {}, item.outcome)),
        )
      : null,
);
showCards(cards, { count: 3, lot: 7 });
showReasoning(reasoning, proposal.content, proposal.result, { title: proposal.title, author: PEOPLE.at(-1).name });
