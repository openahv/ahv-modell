// Das Profil /person/<name>: wer die Person ist, wie sie bestätigt ist, ihre Interessen und ihre Vorschläge. Ohne Bild, Logo und Zahlen zu Aufrufen.

import { call } from "../api.js";
import { el, patiently, startPage } from "../bausteine.js";
import { currentModel } from "../modell.js";
import { interestInWords } from "../konten/interessen.js";
import { textsOf } from "../texte.js";
import { formatDay } from "../zahlen.js";
import { cardOf, scaleOf, summaryWords } from "./karten.js";

const nameFromAddress = () => /^\/person\/([a-z][a-z0-9-]{2,39}|[2-9A-Z]{6})\/?$/.exec(location.pathname)?.[1] ?? null;

function show({ t, konten, place }) {
  const heading = document.querySelector("main h1");
  const host = el("div", {});
  place.append(host);
  const name = nameFromAddress();

  const fact = (label, ...content) => el("div", {}, el("dt", {}, label), el("dd", {}, content));

  // Dieselben Worte wie die Seite «nicht gefunden» der Webseite
  function missing() {
    heading.textContent = t("fehlt.titel");
    const root = document.body.dataset.root ?? "/";
    return el(
      "div",
      {},
      el("p", { class: "vorspann" }, t("fehlt.satz")),
      el(
        "ul",
        {},
        [
          ["index.html", "fehlt.start"],
          ["rechner.html", "fehlt.rechner"],
          ["fragen.html", "fehlt.fragen"],
          ["annahmen.html", "fehlt.annahmen"],
        ].map(([page, key]) => el("li", {}, el("a", { href: `${root}${page}` }, t(key)))),
      ),
    );
  }

  function interests(list) {
    if (list === null) return el("p", {}, t("profil.interessen_offen"));
    if (!list.length) return el("p", {}, t("profil.interessen_keine"));
    return el(
      "ul",
      {},
      list.map((one) => el("li", {}, el("strong", {}, konten(`gruppe.${one.group}`)), ": ", interestInWords(konten, one))),
    );
  }

  function person({ author, about, website, interests: bound, documents, words, today }) {
    heading.textContent = author.name;
    document.title = t("profil.reiter", { name: author.name });
    const proposals = documents.filter((one) => one.kind === "proposal");
    const scale = scaleOf(proposals);
    const verification = author.verified_until
      ? t("absender.bis", { satz: author.verification, datum: formatDay(author.verified_until) })
      : author.verification;
    const report = el("button", { type: "button", class: "knopf-leise p-small" }, t("profil.melden"));
    report.addEventListener("click", async () => {
      const { openHelp } = await import("../hilfe/fenster.js");
      openHelp("report", `person:${author.handle}`);
    });
    return el(
      "div",
      {},
      el("p", { class: "p-hint" }, t("profil.nicht_von_uns", { name: author.name })),
      el(
        "dl",
        { class: "p-facts" },
        author.headline ? fact(t("profil.taetigkeit"), t("absender.eigene_angabe", { taetigkeit: author.headline })) : null,
        fact(t("profil.spricht"), author.speaks_for ? t("absender.fuer", { name: author.speaks_for }) : t("absender.eigener_name")),
        verification ? fact(t("profil.bestaetigt"), verification, " ", el("span", { class: "p-hint" }, t("profil.bestaetigt_hinweis"))) : null,
        website?.startsWith("https://")
          ? fact(t("profil.webseite"), el("a", { href: website, rel: "noopener noreferrer nofollow ugc" }, website))
          : null,
      ),
      about ? el("div", { class: "p-voice v-ueber" }, el("h2", {}, t("profil.ueber", { name: author.name })), el("p", {}, about)) : null,
      el("h2", {}, t("profil.interessen")),
      interests(bound),
      el("p", { class: "p-hint" }, t("profil.interessen_hinweis")),
      el("h2", {}, t("profil.vorschlaege")),
      proposals.length
        ? el(
            "ul",
            { class: "v-liste" },
            proposals.map((item) => cardOf(item, { t, scale, words, today })),
          )
        : el("p", { class: "p-empty" }, t("profil.keine_vorschlaege")),
      el("p", {}, t("profil.stimmt_nicht"), " ", report),
    );
  }

  if (!name) {
    host.append(missing());
    return;
  }
  patiently(
    host,
    async () => {
      try {
        const answer = await call("GET", `/public/people/${encodeURIComponent(name)}`);
        if (answer.state === "hidden") return answer;
        const [words, model] = await Promise.all([summaryWords(answer.documents), currentModel().catch(() => null)]);
        return { ...answer, words, today: model?.version ?? null };
      } catch (error) {
        if (error.code === "not_found") return { state: "none" };
        throw error;
      }
    },
    (answer) => {
      if (answer.state === "none") return missing();
      if (answer.state === "hidden") return el("p", { class: "hinweis" }, t("profil.verborgen"));
      return person(answer);
    },
  );
}

const page = await startPage("vorschlaege-liste");
if (page) show({ ...page, konten: await textsOf("konten") });
