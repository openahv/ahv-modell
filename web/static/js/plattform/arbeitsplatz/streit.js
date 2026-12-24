// Zwei Geräte haben dieselbe Stelle verschieden geändert. Hier stehen beide Fassungen nebeneinander, und die Person wählt. Es eilt nicht: Bis dahin gilt, was
// dasteht, und beide Stände liegen im Verlauf.

import { announce, clear, el, openDialog } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { lengthOf } from "./bearbeiten.js";
import { wordsOf } from "./teile.js";
import { valueAt, withValueAt } from "./zusammenfuehren.js";

const LISTS = ["steps", "alternatives", "evidence", "side_effects", "objections", "assumptions", "open"];
// Felder, die einen eigenen Namen haben. Alles andere heisst nach der Liste, in der es steht: Einwand, Beleg, offene Frage.
const FIELDS = [
  "title",
  "summary",
  "turning_point",
  "why",
  "affected",
  "why_not",
  "short",
  "at",
  "says",
  "because",
  "certainty",
  "answer",
  "comment",
  "url",
  "step",
];

const FIELDS_OF_ONE_LINE = new Set(["title", "short", "at", "url", "kind", "step"]);

/** Welche Stelle ist das? Zum Beispiel «Rentenalter 66: Warum so?». */
export function nameOfPath(t, content, path) {
  const rest = path[0] === "draft" ? path.slice(1) : path;
  const last = rest.at(-1);
  let name = "teil";
  if (rest[0] === "settings") name = rest[1] === "scenario" ? "szenario" : "regler";
  else if (rest[0] === "goal") name = "ziel";
  else if (FIELDS.includes(last)) name = last;
  else if (LISTS.includes(rest.at(last === "text" ? -3 : -2))) name = rest.at(last === "text" ? -3 : -2);
  const step = rest[0] === "steps" && rest.length > 2 ? content.steps.find(({ id }) => id === rest[1]) : null;
  return step?.title ? t("streit.bei", { titel: step.title, was: t(`stelle.${name}`) }) : t(`stelle.${name}`);
}

/** Eine Fassung zum Lesen. Ein Text steht ganz da, von einem ganzen Teil sein erster Satz, sonst, dass es eine andere Einstellung ist. */
function shown({ t, say, steps }, path, value) {
  if (value === undefined) return el("p", { class: "r-gap" }, t("streit.geloescht"));
  if (path.at(-1) === "step") return el("p", {}, steps.find(({ id }) => id === value)?.title || t("streit.ganzer"));
  if (path.at(-1) === "certainty") return el("p", {}, say(`stufe.${value ?? 0}`));
  if (value === null || value === "") return el("p", { class: "r-gap" }, t("streit.leer"));
  if (typeof value === "string") return el("p", { class: "r-words" }, wordsOf({ t: say, result: null }, value));
  const text = value.title || value.text || value.short || value.comment;
  return el("p", {}, text || t("streit.einstellung"));
}

/** Beide Texte untereinander, falls die Stelle so viel fasst. Sonst null, auch bei allem, was kein Text ist. */
export function bothTexts(content, path, now, other) {
  const place = path.slice(1).slice(-2).join(".");
  if (path[0] !== "draft" || FIELDS_OF_ONE_LINE.has(path.at(-1)) || typeof now !== "string" || typeof other !== "string" || !now || !other)
    return null;
  const both = `${now}\n${other}`;
  return both.length <= (lengthOf(content, place) ?? 0) ? both : null;
}

/** @param {{ t: Function, draft: object }} setup */
export async function compareVersions({ t, draft }) {
  const say = await textsOf("begruendung");
  const host = el("div", { class: "a-conflicts" });
  const decide = (conflict, take, text = null) => {
    if (text !== null) draft.change((now) => Object.assign(now, withValueAt(now, conflict.path, text)));
    draft.settle(conflict, { take });
    if (draft.conflicts.length) draw();
    else {
      dialog.close();
      announce(t("streit.fertig"));
    }
  };
  const draw = () =>
    clear(host).append(
      ...draft.conflicts.map((conflict) => {
        const { path, kept, other } = conflict;
        const now = valueAt({ title: draft.title, draft: draft.content }, path);
        const both = bothTexts(draft.content, path, now, other);
        const [here, there] = kept === "mine" ? ["streit.hier", "streit.dort"] : ["streit.dort", "streit.hier"];
        const side = (label, value, button, take) =>
          el(
            "div",
            {},
            el("b", {}, label),
            shown({ t, say, steps: draft.content.steps }, path, value),
            el("button", { type: "button", class: "knopf-leise p-small", onclick: () => decide(conflict, take) }, button),
          );
        return el(
          "section",
          {},
          el("h3", {}, nameOfPath(t, draft.content, path)),
          el(
            "div",
            { class: "a-versions" },
            side(t("streit.steht_da", { wo: t(here) }), now, t("streit.behalten"), false),
            side(t("streit.andere", { wo: t(there) }), other, t(other === undefined ? "streit.auch_loeschen" : "streit.nehmen"), true),
          ),
          both && el("button", { type: "button", class: "p-link", onclick: () => decide(conflict, false, both) }, t("streit.beide")),
        );
      }),
    );
  draw();
  const dialog = openDialog(t("streit.titel"), [el("p", {}, t("streit.text")), host], { keep: true });
}
