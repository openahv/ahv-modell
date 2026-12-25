// /teilen#<token>: der Entwurf hinter einem geheimen Link. Der Token geht nur im Inhalt der Anfrage zum Server und steht nirgends sonst,
// weder in einem Link auf der Seite noch in einem Titel. Nur wer den Entwurf meldet, schickt ihn dem Team mit, sonst fände es ihn nicht.

import { call } from "../api.js";
import { el, patiently, startPage } from "../bausteine.js";
import { contextFor, proposalView } from "./vorschlag.js";

function show({ t, place }) {
  const token = location.hash.slice(1);
  patiently(
    place,
    async () => {
      if (!token) return { doc: null };
      try {
        const doc = await call("POST", "/public/shared", { token });
        return { doc: { ...doc, share_token: token }, ctx: await contextFor(t) }; // braucht nur, wer den Entwurf meldet
      } catch (error) {
        // Ein abgeschalteter oder falscher Link: dieselbe Antwort, ohne «Nochmals versuchen»
        if (!["not_found", "invalid"].includes(error.code)) throw error;
        return { doc: null };
      }
    },
    ({ doc, ctx }) => (doc ? proposalView(ctx, doc) : el("p", { class: "hinweis", role: "status" }, t("zustand.link"))),
  );
}

const page = await startPage("vorschlag");
if (page) {
  show(page);
  addEventListener("hashchange", () => location.reload());
}
