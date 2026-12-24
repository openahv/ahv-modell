// Muster für eine Seite, die nur Angemeldete sehen: laden, zeigen, anlegen, löschen. Es gibt sie nur in der Vorschau. Der Serverteil dazu liegt in
// server/src/notizen/, die Sätze in web/texts/de/plattform/muster-notizen.yaml.

import { call, callAll, newId } from "./api.js";
import { announce, askYesNo, el, errorText, field, onSubmit, patiently, startPage } from "./bausteine.js";
import { currentModel } from "./modell.js";
import { can } from "./sitzung.js";
import { formatMoment } from "./zahlen.js";

function show({ t, place }) {
  const heading = el("h2", { tabindex: -1 }, t("notiz.eigene"));
  const list = el("div", {});
  const refresh = () => patiently(list, () => callAll("/notes"), showNotes, { empty: el("p", { class: "p-empty" }, t("notiz.leer")) });
  const showNotes = (notes) => (notes.length ? el("ul", { class: "kacheln" }, notes.toReversed().map(showNote)) : null);

  function showNote(note) {
    const title = note.anchor_label || note.anchor;
    // Mehrere gleiche Knöpfe brauchen einen Namen, der sagt, worum es geht.
    const remove = el(
      "button",
      { type: "button", class: "knopf-leise p-small", "aria-label": t("notiz.loeschen_welche", { titel: title }), onclick: () => erase(note) },
      t("notiz.loeschen"),
    );
    return el(
      "li",
      { class: "p-note" },
      el("strong", {}, title),
      el("p", {}, note.body),
      el("p", { class: "p-hint" }, t("notiz.zeit", { zeit: formatMoment(note.updated_at) })),
      remove,
    );
  }

  async function erase(note) {
    if (!(await askYesNo(t("notiz.frage"), t("notiz.frage_text"), { yes: t("notiz.loeschen"), danger: true }))) return;
    try {
      await call("DELETE", `/notes/${encodeURIComponent(note.id)}`);
    } catch (error) {
      // «not_found» heisst: Ein anderes Gerät hat sie schon gelöscht. Weg ist weg.
      if (error.code !== "not_found") {
        announce(errorText(error));
        return;
      }
    }
    announce(t("notiz.geloescht"));
    await refresh();
    heading.focus(); // der Knopf von vorhin ist weg, der Fokus braucht einen neuen Ort
  }

  const text = el("textarea", { maxlength: 4000, required: true });
  const form = el(
    "form",
    {},
    field(t("notiz.text"), text, { hint: t("notiz.text_hinweis"), name: "body" }),
    el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t("notiz.speichern"))),
  );
  let id = newId(); // bleibt gleich, bis die Notiz sicher angekommen ist
  let revision = 0;
  onSubmit(form, async () => {
    const { version, commit } = await currentModel();
    const body = text.value;
    const note = { anchor: "seite:muster-notizen", anchor_label: t("notiz.anker"), body, model: { version, commit }, revision };
    let saved;
    try {
      saved = await call("PUT", `/notes/${id}`, note);
    } catch (error) {
      if (error.code !== "conflict" || revision > 0) throw error;
      // Beim letzten Versuch kam nur die Antwort nicht an, und seither hat sich der Text geändert. Niemand sonst kennt diese Kennung, also gilt er.
      saved = await call("PUT", `/notes/${id}`, { ...note, revision: error.current.revision });
    }
    // Wer beim Speichern weiterschrieb, behält seinen Text und schreibt an derselben Notiz weiter.
    if (text.value === body) {
      [id, revision] = [newId(), 0];
      text.value = "";
    } else revision = saved.revision;
    announce(t("notiz.gespeichert"));
    await refresh();
  });

  // Ein gesperrtes Konto darf nichts speichern. Es sieht darum kein Feld, und bei der Liste steht der Grund.
  if (can("save")) place.append(form);
  place.append(heading, list);
  refresh();
}

// Ganz am Ende, damit alles darüber schon da ist. Ohne Konto steht hier von selbst die Aufforderung zum Anmelden, und page ist null.
const page = await startPage("muster-notizen", { needs: "member" });
if (page) show(page);
