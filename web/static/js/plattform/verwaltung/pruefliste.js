// Was die Seite schon geprüft hat, zu einer Person oder einer Fassung. Offen bleibt, was nur ein Mensch beurteilen kann.

import { el } from "../bausteine.js";

const LOOKS = { true: [null, "pruefung.gut"], false: ["v-bad", "pruefung.schlecht"], null: ["v-look", "pruefung.offen"] };

/** @param {{ label: string, ok: boolean | null, detail: string }[]} checks Form checks in Case. ok null: bitte selbst anschauen */
export const checkList = (t, checks) =>
  el(
    "ul",
    { class: "v-checks" },
    checks.map(({ label, ok, detail }) => {
      const [look, word] = LOOKS[ok];
      return el("li", { class: look }, el("strong", {}, label), detail ? `: ${detail}` : "", el("span", { class: "nur-vorlesen" }, ` (${t(word)})`));
    }),
  );
