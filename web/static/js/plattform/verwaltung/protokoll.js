// Das Protokoll: jede Handlung des Teams und was die Seite von selbst entschied. Ändern lässt es sich nirgends, auch hier nicht.

import { call } from "../api.js";
import { announce, clear, el, errorText, patiently } from "../bausteine.js";
import { formatMoment } from "../zahlen.js";

/** Ein Wort aus den Texten. Kommt später eine Handlung dazu, die hier noch keinen Namen hat, steht da, wie sie heisst. */
function wordOr(read, name) {
  try {
    return read();
  } catch {
    return name;
  }
}

export function log({ t }, host) {
  /** Worum es ging, wenn möglich als Link. */
  function objectOf({ object, about }) {
    const [kind, name = ""] = object.split(/:(.*)/s);
    if (kind === "meldung") return el("a", { href: `#eingang/${name}` }, t("woran.meldung", { kennung: name }));
    if (kind === "konto") return about && el("a", { href: `#finden/${encodeURIComponent(name)}` }, about);
    if (kind === "vorschlag") {
      const [code, number] = name.split("/");
      return number
        ? el("a", { href: `#eingang/edition/${name}` }, t("woran.fassung", { kennung: code, nummer: number }))
        : t("woran.vorschlag", { kennung: code });
    }
    if (kind === "entwurf") return t("woran.entwurf", { kennung: name });
    if (kind === "schalter") return wordOr(() => t(`schalter.${name}`), name);
    if (kind === "einstellung") return wordOr(() => t(`einstellung.${name}`), name);
    if (kind === "menge") return wordOr(() => t(`menge.${/^(?:chat|question)/.test(name) ? "ki" : name}`), name);
    return wordOr(() => t(`woran.${kind}`), object);
  }
  const row = (entry) =>
    el(
      "tr",
      {},
      el("td", {}, formatMoment(entry.at)),
      el("td", {}, entry.actor || t("protokoll.von_selbst")),
      el(
        "td",
        {},
        wordOr(() => t(`tat.${entry.action}`), entry.action),
      ),
      el("td", {}, objectOf(entry)),
      // Bei Dienst und Vertretung ist der neue Wert eine Person. Gespeichert ist nur ihre Kennung
      el("td", {}, entry.object.startsWith("einstellung:") && entry.about !== null ? `${entry.about}, ${entry.reason}` : entry.reason),
    );

  const body = el("tbody", {});
  const more = el("div", { class: "p-buttons" });
  function add({ items, next }) {
    body.append(...items.map(row));
    clear(more);
    if (!next) return;
    const load = async () => {
      try {
        const rows = body.childElementCount;
        add(await call("GET", `/admin/log?cursor=${encodeURIComponent(next)}`));
        // Der Knopf ist vielleicht weg. Der Fokus geht auf die erste neue Zeile
        const first = body.children[rows];
        if (first) {
          first.tabIndex = -1;
          first.focus({ preventScroll: true });
        }
      } catch (error) {
        announce(errorText(error));
      }
    };
    more.append(el("button", { type: "button", class: "knopf-leise", onclick: load }, t("protokoll.mehr")));
  }
  const place = el("div", {});
  host.append(el("h2", {}, t("teil.protokoll")), el("p", {}, t("protokoll.satz")), place);
  patiently(
    place,
    () => call("GET", "/admin/log"),
    (found) => {
      add(found);
      return [
        el(
          "table",
          { class: "v-table v-stack" },
          el(
            "thead",
            {},
            el(
              "tr",
              {},
              ["wann", "wer", "was", "woran", "grund"].map((name) => el("th", { scope: "col" }, t(`protokoll.${name}`))),
            ),
          ),
          body,
        ),
        more,
      ];
    },
  );
  return () => {};
}
