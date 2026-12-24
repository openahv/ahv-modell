// Was die Seiten zum Konto teilen: Felder, ein Formular mit einem Knopf, der Umgang mit dem Gerät und wohin es nach dem Anmelden geht.

import { ApiError, call } from "../api.js";
import { clear, el, field, onSubmit, showError } from "../bausteine.js";
import { rememberSignIn } from "../sitzung.js";
import { PasskeyError } from "./passkey.js";

export const mailInput = (value = "") => el("input", { type: "email", autocomplete: "email", maxlength: 254, required: true, value });

/** Sechs Ziffern. Ein Leerzeichen in der Mitte stört nicht, so zeigen es manche Apps. */
export function codeField(label, { hint = null, name = "code" } = {}) {
  const input = el("input", { class: "p-code", inputmode: "numeric", autocomplete: "one-time-code", maxlength: 7, required: true });
  return { node: field(label, input, { hint, name }), input, read: () => input.value.replace(/\s/g, "") };
}

/** Ein Passwort, das man auf Wunsch lesen kann. Einfügen geht immer. */
export function passwordField(t, label, { hint = null, isNew = false } = {}) {
  const input = el("input", {
    type: "password",
    autocomplete: isNew ? "new-password" : "current-password",
    minlength: isNew ? 8 : null,
    maxlength: 256,
    required: true,
  });
  const node = field(label, input, { hint, name: "password" });
  const turn = ({ target }) => {
    input.type = target.checked ? "text" : "password";
  };
  node.append(el("label", { class: "p-check p-reveal" }, el("input", { type: "checkbox", onchange: turn }), t("passwort.zeigen")));
  return { node, input };
}

/**
 * Ein Formular mit einem Hauptknopf.
 * @param {unknown} content @param {string} label @param {(form: HTMLFormElement) => Promise<void>} run
 * @param {unknown} [more] weitere Knöpfe daneben
 */
export function formOf(content, label, run, more = null) {
  const form = el("form", {}, content, el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, label), more));
  onSubmit(form, () => run(form));
  return form;
}

export const quietButton = (label, run) => el("button", { type: "button", class: "knopf-leise", onclick: run }, label);
export const linkButton = (label, run) => el("button", { type: "button", class: "p-link", onclick: run }, label);

/** Lässt das Gerät fragen. Bricht die Person dort ab, steht der Grund im Formular, und es kommt null zurück. */
export async function withDevice(t, form, run) {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof PasskeyError)) throw error;
    showError(form, error, t(`passkey.${error.reason}`));
    return null;
  }
}

/** Derselbe Fehler mit einem Satz, der hier besser passt. */
export function explain(form, error, code, text) {
  if (!(error instanceof ApiError) || error.code !== code) throw error;
  showError(form, error, text);
}

/** Wechselt den Inhalt eines Platzes. Der Fokus geht auf die neue Überschrift, damit ein Vorleseprogramm dort weiterliest. */
export function turnTo(place, title, ...content) {
  const heading = el("h2", { tabindex: -1 }, title);
  const isFirst = place.childNodes.length === 0;
  clear(place).append(heading, ...content.flat(Infinity).filter(Boolean));
  if (!isFirst) heading.focus({ preventScroll: true });
  if (!isFirst) heading.scrollIntoView({ block: "nearest" });
  return heading;
}

/**
 * Vor dem Neuzeichnen: Steht der Fokus in diesem Teil der Seite, geht er auf die Überschrift der Karte. Sonst verschwände er mit dem Knopf, und wer die
 * Tastatur oder ein Vorleseprogramm benutzt, stünde wieder am Anfang der Seite.
 */
export function toCard(host) {
  const heading = host.contains(document.activeElement) ? host.closest("section")?.querySelector("h2") : null;
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

/** Beendet eine Sitzung. Kennt der Server sie nicht mehr, ist es schon geschehen, und nur die Antwort kam nie an. */
export async function signOut(path = "/session") {
  try {
    await call("DELETE", path);
  } catch (error) {
    if (error.code !== "not_signed_in") throw error;
  }
}

/** Speichert einen Text als Datei auf dem Gerät der Person. */
export function saveFile(name, content, type = "text/plain;charset=utf-8") {
  const address = URL.createObjectURL(new Blob([content], { type }));
  const link = el("a", { href: address, download: name, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
}

/** Gibt es diese Seite in diesem Bau? Das Menü des Kontos oben rechts weiss es, es entsteht beim Bauen. */
export const hasPage = (address) => document.querySelector(`#p-account a[href="${address}"]`) !== null;

/**
 * Wohin nach dem Anmelden. `wanted` steht in der Adresse und kann von überall kommen, darum zählt nur eine Seite von hier. Zwei Schrägstriche am Anfang
 * führten auf eine fremde Seite, und die entstehen auch erst beim Ausrechnen, zum Beispiel aus «/x/..//fremd.example».
 */
export function targetAfter(member, wanted) {
  if (!member.can.length) return "/konto"; // gesperrt: Dort gibt es noch Herunterladen und Löschen
  if (wanted?.startsWith("/")) {
    const url = new URL(wanted, location.origin);
    if (url.origin === location.origin && !url.pathname.startsWith("//")) return url.pathname + url.hash;
  }
  const first = member.role === "team" ? "/verwaltung" : "/arbeitsplatz";
  return hasPage(first) ? first : "/konto";
}

/** Nach dem Anmelden: Der Browser merkt sich, dass jemand da ist, nie wer. */
export const welcome = (ownDevice) => rememberSignIn(ownDevice);

// Wer mitten im Eröffnen die Mail öffnet, verliert auf dem Handy manchmal die Seite. Bis zum Schluss steht darum der Stand in diesem Fenster, danach nichts.
const PLACE = "openahv.eroeffnen";
export const progress = {
  read() {
    try {
      return JSON.parse(sessionStorage.getItem(PLACE)) ?? {};
    } catch {
      return {};
    }
  },
  keep(state) {
    try {
      sessionStorage.setItem(PLACE, JSON.stringify(state));
    } catch {
      // Ohne Speicher geht es auch, nur überlebt es dann kein Neuladen
    }
  },
  forget() {
    try {
      sessionStorage.removeItem(PLACE);
    } catch {
      // siehe oben
    }
  },
};
