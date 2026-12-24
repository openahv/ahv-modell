// Die Seite /veroeffentlichen#<Code>: wer das lesen kann, Einreichen und frühere Fassungen eines eigenen Vorschlags. Ohne Code eine Liste zum Wählen.

import { callAll } from "../api.js";
import { el, patiently, startPage } from "../bausteine.js";
import { showShare, showSubmit } from "./einreichen.js";

function show({ t, place }) {
  const box = el("div", {});
  place.append(box);

  const nameOf = (doc) => doc.title.trim() || t("seite.ohne_titel");

  function choose(items, code) {
    const mine = items.filter((doc) => doc.kind === "proposal");
    return [
      code ? el("p", { class: "hinweis", role: "alert" }, t("seite.fremd")) : null,
      mine.length
        ? [
            el("h2", {}, t("seite.waehlen")),
            el(
              "ul",
              { class: "e-list" },
              mine.map((doc) => el("li", {}, el("a", { href: `#${doc.code}` }, nameOf(doc)), ` (${doc.code})`)),
            ),
          ]
        : el("p", {}, t("seite.leer")),
      el("p", {}, el("a", { href: "/arbeitsplatz" }, t("seite.zum_arbeitsplatz"))),
    ].flat();
  }

  function one(doc) {
    const share = el("div", {});
    const submit = el("div", {});
    const drawShare = () => showShare(share, doc);
    drawShare();
    showSubmit(submit, doc, { level: 4, onChange: drawShare });
    return [
      el("p", {}, el("a", { href: "#" }, t("seite.andere"))),
      el("h2", {}, nameOf(doc)),
      el("p", {}, el("a", { href: `/arbeitsplatz#${doc.id}` }, t("seite.zum_arbeitsplatz"))),
      el("h3", {}, t("seite.wer_liest")),
      share,
      el("h3", {}, t("seite.veroeffentlichen")),
      submit,
    ];
  }

  function draw() {
    const code = location.hash.slice(1).toUpperCase();
    patiently(
      box,
      () => callAll("/documents"),
      (items) => {
        const doc = items.find((entry) => entry.code === code);
        return doc ? one(doc) : choose(items, code);
      },
    );
  }
  addEventListener("hashchange", draw);
  draw();
}

const page = await startPage("einreichen", { needs: "member" });
if (page) show(page);
