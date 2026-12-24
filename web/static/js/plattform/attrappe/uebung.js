// Üben mit der Stoppuhr, nur in der Vorschau: die Übungsfälle laden, je Fall die Zeit nehmen und am Schluss zeigen, wie lange es dauerte, was entschieden
// wurde und womit der Fall gut endet. Alles bleibt in diesem Fenster.

import { preview } from "../attrappe.js";
import { call } from "../api.js";
import { clear, el } from "../bausteine.js";
import { EXERCISE, isExerciseOver, readExercise, writeExercise } from "./uebungsfaelle.js";

function start(size) {
  writeExercise(size && { size, from: Date.now(), done: [] });
  preview.reset();
  preview.be("beispiel-team");
  location.hash = "";
  location.reload();
}

function minutes(t, time) {
  const seconds = Math.round(time / 1000);
  return t(seconds < 60 ? "uebung.sekunden" : "uebung.dauer", { minuten: Math.floor(seconds / 60), sekunden: seconds % 60 });
}

/** Was das Team zu jedem Fall tat, aus dem Protokoll. */
async function decisionsOf(t) {
  const { items } = await call("GET", "/admin/log");
  const said = new Map();
  for (const { action, object, reason } of items.toReversed())
    if (action.startsWith("ticket.") && action !== "ticket.show_contact") said.set(object, [t(`tat.${action}`), reason].filter(Boolean).join(": "));
  return (code) => said.get(`meldung:${code}`) ?? "";
}

/** Die Zeile über dem Eingang. finished() ruft der Eingang nach jedem Entscheid auf, mit der Kennung des Falls. */
export function exercise(t, host) {
  const button = (label, size) => el("button", { type: "button", class: "knopf-leise p-small", onclick: () => start(size) }, label);
  const show = (...content) => clear(host).append(el("div", { class: "p-buttons v-exercise" }, ...content));
  const idle = () => show(el("span", {}, t("uebung.titel")), button(t("uebung.woche"), "woche"), button(t("uebung.ansturm"), "ansturm"));
  async function result({ from, done }) {
    const decided = await decisionsOf(t);
    let before = from;
    const rows = done.map(({ code, at }) => {
      const taken = at - before;
      before = at;
      const { body, right } = EXERCISE.find((one) => one.code === code) ?? { body: code, right: "" };
      return [body.length > 70 ? `${body.slice(0, 70)}…` : body, minutes(t, taken), decided(code), right];
    });
    clear(host).append(
      el(
        "section",
        { class: "p-card" },
        el("h3", {}, t("uebung.fertig", { zahl: done.length, dauer: minutes(t, before - from) })),
        el(
          "table",
          { class: "v-table" },
          el(
            "thead",
            {},
            el(
              "tr",
              {},
              ["fall", "zeit", "entscheid", "gut"].map((name) => el("th", { scope: "col" }, t(`uebung.${name}`))),
            ),
          ),
          el(
            "tbody",
            {},
            rows.map((cells) =>
              el(
                "tr",
                {},
                cells.map((cell) => el("td", {}, cell)),
              ),
            ),
          ),
        ),
        el("div", { class: "p-buttons" }, button(t("uebung.beenden"), null)),
      ),
    );
  }
  function draw() {
    const state = readExercise();
    if (!state) return idle();
    if (isExerciseOver(state)) return result(state);
    show(
      el("span", {}, t("uebung.laeuft", { zahl: state.done.length, dauer: minutes(t, Date.now() - state.from) })),
      button(t("uebung.beenden"), null),
    );
  }
  return {
    draw,
    finished(code) {
      const state = readExercise();
      if (state) writeExercise({ ...state, done: [...state.done.filter((one) => one.code !== code), { code, at: Date.now() }] });
    },
  };
}
