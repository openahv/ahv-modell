// VORLÄUFIG (130): zeigt die Begründung als einfache Liste. Die endgültige Fassung hat Baum, Text und Platz für Notizen.

import { badge, clear, el, ready } from "../bausteine.js";

/**
 * Zeigt die Begründung eines Vorschlags. Am Arbeitsplatz und auf der Seite eines Vorschlags ist es dasselbe Bild.
 * @param {HTMLElement} host
 * @param {object} content Inhalt eines Vorschlags (Content, format 1)
 * @param {object | null} result Form Result. Null, solange nichts gerechnet ist
 * @param {{ view?: "tree" | "text", title?: string, author?: string, report?: (spot: string) => void }} [options]
 *   report: Knopf «Stimmt etwas nicht?» an jeder Stelle, bekommt die Stelle, zum Beispiel «m1»
 */
export async function showReasoning(host, content, result, { title = "", author = "", report = null } = {}) {
  await ready();
  const effect = (id) => result?.effects.find((entry) => entry.step === id) ?? null;
  clear(host).append(
    el(
      "div",
      { class: "p-voice" },
      author ? badge("opinion", author) : null,
      title ? el("h2", {}, title) : null,
      el("p", {}, content.goal?.text ?? ""),
      el(
        "ol",
        {},
        (content.steps ?? []).map((step) =>
          el(
            "li",
            { dataset: { spot: step.id } },
            el("strong", {}, step.title),
            el("p", {}, step.why),
            effect(step.id)?.legal ? el("p", { class: "p-hint" }, effect(step.id).legal.articles.join(", ")) : null,
            report ? el("button", { type: "button", class: "p-link", onclick: () => report(step.id) }, "?") : null,
          ),
        ),
      ),
    ),
  );
}
