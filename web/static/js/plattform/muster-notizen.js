// Muster für eine Seite, die nur Angemeldete sehen: laden, zeigen, anlegen, löschen. Es gibt sie nur in der Vorschau. Der Serverteil dazu liegt in
// server/src/notizen/, die Sätze in web/texts/de/plattform/muster-notizen.yaml.

import { call, callAll, newId } from "./api.js";
import { announce, askYesNo, clearErrors, el, errorText, field, patiently, showError, startPage } from "./bausteine.js";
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
  const save = el("button", { type: "submit", class: "knopf" }, t("notiz.speichern"));
  let id = newId(); // bleibt gleich, bis die Notiz sicher angekommen ist
  async function send(event) {
    event.preventDefault();
    clearErrors(form);
    save.disabled = true;
    try {
      const { version, commit } = await currentModel();
      await call("PUT", `/notes/${id}`, {
        anchor: "seite:muster-notizen",
        anchor_label: t("notiz.anker"),
        body: text.value,
        model: { version, commit },
        revision: 0,
      });
      id = newId();
      text.value = "";
      announce(t("notiz.gespeichert"));
      await refresh();
    } catch (error) {
      showError(form, error);
    } finally {
      save.disabled = false;
    }
  }
  const form = el(
    "form",
    { onsubmit: send },
    field(t("notiz.text"), text, { hint: t("notiz.text_hinweis"), name: "body" }),
    el("div", { class: "p-buttons" }, save),
  );

  // Ein gesperrtes Konto darf nichts speichern. Es sieht darum kein Feld, und bei der Liste steht der Grund.
  if (can("save")) place.append(form);
  place.append(heading, list);
  refresh();
}

// Ganz am Ende, damit alles darüber schon da ist. Ohne Konto steht hier von selbst die Aufforderung zum Anmelden, und page ist null.
const page = await startPage("muster-notizen", { needs: "member" });
if (page) show(page);
