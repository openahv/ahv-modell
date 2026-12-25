// /teilen#<token>: der Entwurf hinter einem geheimen Link. Der Token geht nur im Inhalt der Anfrage zum Server und steht nirgends sonst,
// weder in einem Link auf der Seite noch in einem Titel. Nur wer den Entwurf meldet, schickt ihn dem Team mit, sonst fände es ihn nicht.

import { call } from "../api.js";
import { clear, el, patiently, startPage } from "../bausteine.js";
import { contextFor, proposalView } from "./vorschlag.js";

/** Eine Grafik oder ein Vortrag. In der Adresse unter dem Bild steht nie der Token, sonst ginge er mit jedem gespeicherten Bild mit. */
async function showOwn(host, doc, t) {
  const body = el("div", {});
  host.append(el("h2", {}, doc.title), body);
  try {
    const [{ showView }, { wordsFor }, { siteAddress }] = await Promise.all([
      import("../grafiken/veroeffentlicht.js"),
      import("../grafiken/werkbank.js"),
      import("../grafiken/mitnehmen.js"),
    ]);
    await showView(body, doc, { t: await wordsFor(doc.kind), address: siteAddress("/teilen") });
  } catch (error) {
    console.error(error);
    clear(body).append(el("p", { class: "hinweis", role: "alert" }, t("zustand.unfertig")));
  }
}

function show({ t, place }) {
  const token = location.hash.slice(1);
  patiently(
    place,
    async () => {
      if (!token) return { doc: null };
      try {
        const doc = await call("POST", "/public/shared", { token });
        return { doc: { ...doc, share_token: token }, ctx: doc.kind === "proposal" ? await contextFor(t) : null }; // braucht nur, wer den Entwurf meldet
      } catch (error) {
        // Ein abgeschalteter oder falscher Link: dieselbe Antwort, ohne «Nochmals versuchen»
        if (!["not_found", "invalid"].includes(error.code)) throw error;
        return { doc: null };
      }
    },
    ({ doc, ctx }) => {
      if (!doc) return el("p", { class: "hinweis", role: "status" }, t("zustand.link"));
      if (ctx) return proposalView(ctx, doc);
      const host = el("div", {});
      showOwn(host, doc, t);
      return host;
    },
  );
}

const page = await startPage("vorschlag");
if (page) {
  show(page);
  addEventListener("hashchange", () => location.reload());
}
