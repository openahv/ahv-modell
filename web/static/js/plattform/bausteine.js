// Gemeinsame Teile der Oberfläche. Was es hier gibt, baut kein Baustein nochmals. Alles ist mit der Tastatur bedienbar und wird vorgelesen.
//
//   Jede Seite beginnt gleich, ganz am Ende des Skripts, damit alles darüber schon da ist:
//     const page = await startPage("konten", { needs: "member" });
//     if (page) show(page);                                    page = { t, member, place }
//
//   openDialog(titel, inhalt)          Fenster in der Mitte        openPanel(titel, inhalt)     Fenster rechts
//   announce(text)                     kurze Meldung unten         askYesNo(titel, text)        Frage mit Ja und Abbrechen
//   switcher(auswahl, wert, tun, name) Umschalter                  field(name, eingabe)         Feld mit Beschriftung und Fehler
//   onSubmit(form, senden)             Formular senden             showError(form, fehler)      Fehler am richtigen Ort
//   badge("computed")                  Etikett einer Aussage       byline(author)               Absender einer Person
//   whoPays(card.who_pays)             Tabelle «Wer zahlt?»        patiently(host, laden, zeigen)   Warten, leer, Fehler
//
// Aussehen: css/plattform/plattform.css. Die Seite verbietet das Attribut «style» im HTML. Masse, die von einer Zahl abhängen, setzt node.style im Code.

import { clear, el } from "../kern.js";
import { formatSigned } from "../format.js";
import { standFor } from "./api.js";
import { onSessionChange, session } from "./sitzung.js";
import { textsOf } from "./texte.js";
import { formatDay, monthsPhrase, OTHER_FROM, PAYERS, PERIODS } from "./zahlen.js";
import { cleanField } from "./zeichen.js";

export { clear, el };

let shared = null;
let counter = 0;
function nextId(name) {
  counter += 1;
  return `p-${name}-${counter}`;
}

/** Lädt die gemeinsamen Sätze. Wer Teile von hier auf einer bisherigen Seite benutzt, wartet zuerst darauf. startPage() tut es selbst. */
export async function ready() {
  shared ??= await textsOf("gemeinsam");
  pageToasts();
  return shared;
}
function say(key, values) {
  if (shared === null) throw new Error("Zuerst auf ready() oder startPage() warten");
  return shared(key, values);
}

// ---- Stufe und Zeichen --------------------------------------------------------------------------------------------------------------------------

/** Ist diese Stufe schon offen? Was noch nicht offen ist, sieht niemand, auch keinen grauen Knopf. */
export const fromStage = (stage) => Number(document.body.dataset.stufe ?? 0) >= stage;

const PATHS = {
  back: "M7 5 3.5 8.5 7 12M4 8.5h7.5a4.5 4.5 0 0 1 0 9H9",
  forward: "M13 5l3.5 3.5L13 12M16 8.5H8.5a4.5 4.5 0 0 0 0 9H11",
  search: "M8.5 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM12.8 12.8 17 17",
  note: "M4 3.5h12v9L12.5 17H4zM12.5 17v-4.5H16",
  link: "M8.2 11.8a3 3 0 0 1 0-4.2l2.1-2.1a3 3 0 0 1 4.2 4.2l-1 1M11.8 8.2a3 3 0 0 1 0 4.2l-2.1 2.1a3 3 0 0 1-4.2-4.2l1-1",
  plus: "M10 4.5v11M4.5 10h11",
  minus: "M4.5 10h11",
  check: "M4.5 10.5 8.5 14.5 15.5 6",
  cross: "M5 5l10 10M15 5 5 15",
  arrow: "M4 10h12M11.5 5.5 16 10l-4.5 4.5",
  right: "M7.5 4.5 13 10l-5.5 5.5",
  left: "M12.5 4.5 7 10l5.5 5.5",
  down: "M5 7.5 10 12.5 15 7.5",
  sliders: "M4 6h7M15 6h1M4 14h1M9 14h7M11 4v4M5 12v4",
  line: "M3.5 15.5h13M4 12c3 0 4-6 7-6 2 0 3 2 5.5 2",
  question: "M10 17.5a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15ZM7.9 8a2.2 2.2 0 1 1 3 2.1c-.7.3-.9.7-.9 1.4M10 14.2v.01",
  clock: "M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM10 6v4.2l2.6 1.6",
  warning: "M10 3 2.5 16.5h15ZM10 8.2v4M10 14.3v.01",
  speech: "M3 4.5h14V14H9l-4 3.2V14H3Z",
  inbox: "M5 4h10l2 7v5H3v-5ZM3 11h4l1.2 2.2h3.6L13 11h4",
  ai: "m10 3 1.7 4.8 4.8 1.7-4.8 1.7L10 16l-1.7-4.8-4.8-1.7 4.8-1.7Z",
  person: "M10 10.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4ZM3.8 17c.6-3.4 3-5 6.2-5s5.6 1.6 6.2 5",
  lock: "M5 9h10v7.5H5zM7 9V6.5a3 3 0 0 1 6 0V9",
  share:
    "M7.5 9.2 12.5 6M7.5 10.8l5 3.2M5.5 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM14.5 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM14.5 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  download: "M10 3v9M6.2 8.6 10 12.4l3.8-3.8M4 16h12",
  image: "M3 4.5h14v11H3zM3.5 13l4-4 3 3 2.2-2.2L16.5 13M13 8a1 1 0 1 0 0-.01",
  slides: "M3 4h14v9.5H3zM10 13.5V17M7 17h6",
  eye: "M2.5 10S5 5.2 10 5.2 17.5 10 17.5 10 15 14.8 10 14.8 2.5 10 2.5 10ZM10 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4Z",
  pen: "M4 16l.8-3.2L13.2 4.4l2.4 2.4-8.4 8.4L4 16ZM11.6 6l2.4 2.4",
  scales: "M10 4v12M6 16h8M4 6h12M4 6 2.2 11h3.6ZM16 6l-1.8 5h3.6Z",
  star: "M10 3.5l1.9 4 4.4.6-3.2 3 .8 4.4L10 13.4l-3.9 2.1.8-4.4-3.2-3 4.4-.6z",
};

/** Ein Zeichen als Strichzeichnung. Es ist nur Beigabe: Ein Knopf, der nur ein Zeichen zeigt, braucht `aria-label`. */
export function icon(name, size = 18) {
  if (!(name in PATHS)) throw new Error(`Das Zeichen ${name} gibt es nicht`);
  const space = "http://www.w3.org/2000/svg";
  const picture = document.createElementNS(space, "svg");
  for (const [key, value] of Object.entries({ viewBox: "0 0 20 20", width: size, height: size, class: "p-icon", "aria-hidden": "true" }))
    picture.setAttribute(key, value);
  const path = document.createElementNS(space, "path");
  path.setAttribute("d", PATHS[name]);
  picture.append(path);
  return picture;
}

// ---- Fenster ------------------------------------------------------------------------------------------------------------------------------------

/**
 * Fenster in der Mitte. Escape, der Knopf und ein Klick daneben schliessen es, danach steht der Fokus wieder am alten Ort.
 * @param {string} title
 * @param {unknown} content Knoten, Text oder eine Liste davon
 * @param {{ onClose?: () => void, keep?: boolean }} [more] keep: ein Klick daneben schliesst nicht, zum Beispiel bei halb ausgefüllten Feldern
 * @returns {HTMLDialogElement} mit close()
 */
export function openDialog(title, content, { onClose = null, keep = false } = {}) {
  const id = nextId("dialog");
  const dialog = el(
    "dialog",
    { class: "p-dialog", "aria-labelledby": id },
    el(
      "div",
      { class: "p-dialog-head" },
      el("h2", { id }, title),
      el("button", { type: "button", class: "knopf-leise p-small", onclick: () => dialog.close() }, say("fenster.schliessen")),
    ),
    el("div", { class: "p-dialog-body" }, content),
    toasts(),
  );
  dialog.addEventListener("close", () => {
    pageToasts().append(...dialog.querySelectorAll(".p-toast")); // was eben gemeldet wurde, bleibt noch stehen
    dialog.remove();
    onClose?.();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog && !keep) dialog.close();
  });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

/**
 * Eine Frage mit zwei Knöpfen.
 * @param {{ yes?: string, danger?: boolean }} [more] danger: roter Knopf, für alles, was sich nicht rückgängig machen lässt
 * @returns {Promise<boolean>}
 */
export function askYesNo(title, text, { yes = say("fenster.ja"), danger = false } = {}) {
  return new Promise((resolve) => {
    let answer = false;
    const decide = (value) => {
      answer = value;
      dialog.close();
    };
    const dialog = openDialog(
      title,
      [
        el("p", {}, text),
        el(
          "div",
          { class: "p-buttons" },
          el("button", { type: "button", class: danger ? "p-danger" : "knopf", onclick: () => decide(true) }, yes),
          el("button", { type: "button", class: "knopf-leise", onclick: () => decide(false) }, say("fenster.abbrechen")),
        ),
      ],
      { onClose: () => resolve(answer) },
    );
  });
}

let panel = null;

// Auf dem Telefon deckt das Fenster rechts die ganze Seite zu. Dann ist sie auch für Tastatur und Vorleseprogramm zu, sonst liefe der Fokus unsichtbar weiter.
const phone = globalThis.matchMedia?.("(max-width: 48rem)") ?? null;
function coverPage() {
  for (const node of document.body.children)
    if (node !== panel?.node && !node.matches("dialog, .p-toasts")) node.inert = panel !== null && phone?.matches === true;
}
phone?.addEventListener("change", coverPage);

/**
 * Fenster am rechten Rand, zum Beispiel für die Hilfe. Die Seite daneben bleibt bedienbar, auf dem Telefon liegt es darüber. Es gibt immer nur eines.
 * @param {{ back?: () => void, footer?: unknown, onClose?: () => void }} [more] back: zeigt den Knopf «Zurück»
 */
export function openPanel(title, content, { back = null, footer = null, onClose = null } = {}) {
  const caller = panel ? panel.caller : document.activeElement;
  panel?.node.remove();
  panel?.watcher?.destroy();
  const id = nextId("panel");
  const button = (label, name, run) => el("button", { type: "button", "aria-label": label, onclick: run }, icon(name, 20));
  const node = el(
    "section",
    { class: "p-panel", role: "dialog", "aria-labelledby": id },
    el(
      "div",
      { class: "p-panel-head" },
      back ? button(say("fenster.zurueck"), "left", back) : null,
      el("h2", { id, tabindex: -1 }, title),
      button(say("fenster.schliessen"), "cross", closePanel),
    ),
    el("div", { class: "p-panel-body" }, content),
    footer ? el("div", { class: "p-panel-foot" }, footer) : null,
  );
  node.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closePanel();
  });
  // Auf dem Telefon schliesst die Zurück-Taste das Fenster und nicht die Seite. Browser ohne CloseWatcher blättern wie immer zurück.
  const watcher = phone?.matches && globalThis.CloseWatcher ? new globalThis.CloseWatcher() : null;
  watcher?.addEventListener("close", closePanel);
  panel = { node, caller, onClose, watcher };
  document.body.append(node);
  coverPage();
  node.querySelector("h2").focus({ preventScroll: true });
  return node;
}

export function closePanel() {
  if (!panel) return;
  const { node, caller, onClose, watcher } = panel;
  panel = null;
  watcher?.destroy();
  node.remove();
  coverPage();
  caller?.focus?.();
  onClose?.();
}

// ---- Kurze Meldung unten -----------------------------------------------------------------------------------------------------------------------

// Ein Vorleseprogramm liest nur vor, was an einem Ort erscheint, den es schon kennt. Darum steht der leere Platz von Anfang an da, auf der Seite und in jedem
// Fenster in der Mitte. Solange so ein Fenster offen ist, sieht und hört man nämlich nichts, was dahinter steht.
const toasts = (id = null) => el("div", { id, class: "p-toasts", role: "status", "aria-live": "polite" });
function pageToasts() {
  const place = document.getElementById("p-toasts") ?? toasts("p-toasts");
  if (!place.isConnected) document.body.append(place);
  return place;
}

/**
 * Sagt in einem Satz, was geschehen ist. Ein Vorleseprogramm liest ihn einmal vor.
 * @param {{ label: string, run: () => void } | null} [action] zum Beispiel «Rückgängig». Dann bleibt die Meldung länger stehen
 */
export function announce(text, action = null) {
  const place = [...document.querySelectorAll("dialog[open] .p-toasts")].at(-1) ?? pageToasts();
  clear(place);
  let timer = 0;
  const close = () => {
    clearTimeout(timer);
    toast.remove();
  };
  const wait = () => {
    clearTimeout(timer);
    timer = setTimeout(close, action ? 12_000 : 6000);
  };
  const run = () => {
    close();
    action.run();
  };
  const toast = el("div", { class: "p-toast" }, el("span", {}, text), action ? el("button", { type: "button", onclick: run }, action.label) : null);
  // Solange die Maus oder der Fokus darauf steht, verschwindet sie nicht.
  for (const name of ["pointerenter", "focusin"]) toast.addEventListener(name, () => clearTimeout(timer));
  for (const name of ["pointerleave", "focusout"]) toast.addEventListener(name, wait);
  place.append(toast);
  wait();
}

/** Kopiert einen Text und sagt es. */
export async function copyText(text, said = say("meldung.kopiert")) {
  try {
    await navigator.clipboard.writeText(text);
    announce(said);
  } catch {
    announce(say("meldung.kopieren_ging_nicht"));
  }
}

// ---- Bedienung -----------------------------------------------------------------------------------------------------------------------------------

/**
 * Umschalter: eine Auswahl aus zwei bis fünf Möglichkeiten.
 * @param {[string, string][]} options `[[wert, beschriftung], …]`
 * @param {(value: string) => void} onChange
 * @param {string} label wofür der Umschalter ist, für Vorleseprogramme
 */
export function switcher(options, value, onChange, label) {
  const buttons = options.map(([key, text]) =>
    el("button", { type: "button", "aria-pressed": String(key === value), onclick: () => choose(key) }, text),
  );
  const choose = (key) => {
    for (const [index, button] of buttons.entries()) button.setAttribute("aria-pressed", String(options[index][0] === key));
    onChange(key);
  };
  return el("div", { class: "p-switcher", role: "group", "aria-label": label }, buttons);
}

/**
 * Ein Feld mit Beschriftung, Erklärung und Platz für einen Fehler.
 * @param {string} label
 * @param {HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement} input
 * @param {{ hint?: string, name?: string }} [more] name: Feld in der Schnittstelle, damit showError() den Fehler hierhin schreibt
 */
export function field(label, input, { hint = null, name = null } = {}) {
  input.id ||= nextId("field");
  const hintId = `${input.id}-hint`;
  const errorId = `${input.id}-error`;
  input.setAttribute("aria-describedby", hint ? `${hintId} ${errorId}` : errorId);
  return el(
    "div",
    { class: "p-field", dataset: name ? { field: name } : {} },
    el("label", { for: input.id }, label),
    hint ? el("p", { id: hintId, class: "p-hint" }, hint) : null,
    input,
    el("p", { id: errorId, class: "p-error", hidden: true }),
  );
}

const inWords = (seconds) => {
  const minutes = Math.max(1, Math.ceil((seconds ?? 60) / 60));
  if (minutes < 60) return minutes === 1 ? say("wann.minute") : say("wann.minuten", { zahl: minutes });
  const hours = Math.ceil(minutes / 60);
  return hours === 1 ? say("wann.stunde") : say("wann.stunden", { zahl: hours });
};

/** Der Satz zu einem Fehler von call(). Alles, was kein ApiError ist, ist ein Fehler im Code und wird weitergeworfen. */
export function errorText(error) {
  if (typeof error?.code !== "string" || error.name !== "ApiError") throw error;
  return say(`fehler.${error.code}`, { wann: inWords(error.retryAfter) });
}

/** Entfernt alle Fehler aus einem Formular. Vor jedem Senden aufrufen. */
export function clearErrors(form) {
  for (const place of form.querySelectorAll(".p-error")) {
    place.hidden = true;
    place.textContent = "";
  }
  for (const input of form.querySelectorAll("[aria-invalid]")) input.removeAttribute("aria-invalid");
}

const SIGN_IN = new Set(["not_signed_in", "factor_missing"]);

/**
 * Zeigt einen Fehler von call() dort, wo er hingehört: beim Feld, das der Server nennt, sonst als Meldung über den Knöpfen. Ist die Sitzung abgelaufen, während
 * jemand schrieb, steht ein Link daneben, mit dem man sich in einem neuen Fenster anmeldet. Der Text bleibt hier stehen.
 * @param {HTMLElement} form
 * @param {string} [text] eigener Satz statt des allgemeinen
 */
export function showError(form, error, text = errorText(error)) {
  clearErrors(form);
  const box = error.field ? form.querySelector(`[data-field="${CSS.escape(error.field)}"]`) : null;
  let place = box?.querySelector(".p-error");
  if (!place) {
    place = form.querySelector(".p-form-error") ?? el("p", { class: "p-error p-form-error", role: "alert" });
    if (!place.isConnected) (form.querySelector(".p-buttons") ?? form.lastElementChild)?.before(place);
  }
  const input = box?.querySelector("input, textarea, select");
  // Springt der Fokus ins Feld, liest ein Vorleseprogramm den Fehler mit dem Feld vor. Steht er schon dort, liest es nur, was sich meldet.
  if (input && input === document.activeElement) place.setAttribute("role", "alert");
  else if (input) place.removeAttribute("role");
  place.textContent = text;
  if (SIGN_IN.has(error.code))
    place.append(" ", el("a", { href: "/anmelden", target: "_blank" }, say("anmelden.neues_fenster")), " ", say("anmelden.text_bleibt"));
  place.hidden = false;
  input?.setAttribute("aria-invalid", "true");
  input?.focus();
}

// Ein Fehler im Code soll in der Konsole und in Tests auffallen. Die Person liest trotzdem einen Satz und wartet nicht ewig.
function sentenceFor(error) {
  if (error?.name === "ApiError") return errorText(error);
  console.error(error);
  return say("fehler.unavailable");
}

/**
 * Sendet ein Formular, überall gleich: Solange es unterwegs ist, geht es kein zweites Mal hinaus. Alte Fehler verschwinden, ein neuer steht an seinem Ort.
 * @param {HTMLFormElement} form
 * @param {(event: SubmitEvent) => Promise<void>} run Fehler von call() einfach weiterwerfen
 */
export function onSubmit(form, run) {
  let busy = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    // Nicht «disabled»: Das nähme dem Knopf den Fokus, und wer die Tastatur benutzt, stünde wieder am Anfang der Seite.
    const button = event.submitter ?? form.querySelector("[type=submit]");
    button?.setAttribute("aria-disabled", "true");
    clearErrors(form);
    try {
      await run(event);
    } catch (error) {
      showError(form, error, sentenceFor(error));
    } finally {
      busy = false;
      button?.removeAttribute("aria-disabled");
    }
  });
}

// ---- Warten, leer, Fehler -----------------------------------------------------------------------------------------------------------------------

const rounds = new WeakMap();

/**
 * Lädt etwas und zeigt es. Bis dahin steht «Wird geladen», nach drei Sekunden ein Satz, bei einem Fehler der Grund mit «Nochmals versuchen».
 * Lädt derselbe Platz inzwischen etwas Neueres, zählt die alte Antwort nicht mehr.
 * @param {HTMLElement} host Platz auf der Seite, wird geleert. Nie page.place selbst, wenn dort noch anderes steht
 * @param {() => Promise<T>} load
 * @param {(data: T) => unknown} show gibt Knoten oder null zurück. Null heisst leer. In einer Liste fällt Leeres weg, wie bei el()
 * @param {{ empty?: unknown, patience?: number }} [more]
 * @template T
 */
export async function patiently(host, load, show, { empty = null, patience = 3000 } = {}) {
  await ready();
  const round = (rounds.get(host) ?? 0) + 1;
  rounds.set(host, round);
  const status = el("p", { class: "p-wait", role: "status" }, say("laden.laeuft"));
  clear(host).append(status);
  host.setAttribute("aria-busy", "true");
  const slow = setTimeout(() => {
    status.textContent = say("laden.dauert");
  }, patience);
  let content;
  try {
    content = show(await load()) ?? empty ?? el("p", { class: "p-empty" }, say("laden.leer"));
  } catch (error) {
    const again = () => {
      // Der Knopf verschwindet gleich. Der Fokus bleibt an diesem Ort, statt an den Anfang der Seite zu springen.
      host.tabIndex = -1;
      host.focus({ preventScroll: true });
      patiently(host, load, show, { empty, patience });
    };
    content = el(
      "div",
      { class: "hinweis", role: "alert" },
      el("p", {}, sentenceFor(error)),
      el("button", { type: "button", class: "knopf-leise p-small", onclick: again }, say("laden.nochmals")),
    );
  } finally {
    clearTimeout(slow);
  }
  if (rounds.get(host) !== round) return;
  host.removeAttribute("aria-busy");
  clear(host).append(...el("div", {}, content).childNodes); // el() lässt Leeres weg, append() schriebe dafür «null» auf die Seite
}

/**
 * Beginn jeder Seite der Plattform. Auf der Seite steht `<div data-platz></div>` dort, wo das Skript zeichnet. Titel und Einleitung stehen darüber
 * schon in der Datei, damit sie sofort da sind.
 * @param {string} part Name der Textdatei, zum Beispiel «konten»
 * @param {{ needs?: "member" | "team" | null }} [more] needs: Ohne Konto steht statt der Seite eine Aufforderung mit Link zum Anmelden
 * @returns {Promise<null | { t: (key: string, values?: object) => string, member: object | null, place: HTMLElement }>}
 *   null: Die Person ist nicht angemeldet oder darf das nicht. Die Seite sagt es schon, der Aufrufer hört auf
 */
export async function startPage(part, { needs = null } = {}) {
  const place = document.querySelector("[data-platz]");
  if (!place) throw new Error("Auf der Seite fehlt <div data-platz></div>");
  // Der Server räumt Steuerzeichen weg. Geschähe es erst dort, hielte die Seite den Unterschied für eine fremde Änderung
  document.addEventListener("input", cleanField, true);
  const [t] = await Promise.all([textsOf(part), ready()]);
  // Antwortet der Server langsam, soll niemand die leere Seite für eine Antwort halten, zum Beispiel für «nicht angemeldet».
  const status = place.firstChild ? null : el("p", { class: "p-wait", role: "status" }, say("laden.laeuft"));
  if (status) place.append(status);
  let member = null;
  let problem = null;
  try {
    member = await session();
  } catch (error) {
    problem = errorText(error);
  } finally {
    status?.remove();
  }
  if (needs && member) standFor(member.id);
  // Meldet sich in einem anderen Fenster jemand ab oder jemand anderes an, stimmt nichts mehr, was hier für diese Person steht. Es verschwindet sofort und
  // nicht erst, wenn die neue Seite da ist.
  if (needs)
    onSessionChange((now, { elsewhere }) => {
      if (!elsewhere || now?.id === member?.id) return;
      clear(place);
      location.reload();
    });
  if (!needs || (member && (needs === "member" || member.role === needs))) return { t, member, place };
  const back = encodeURIComponent(location.pathname + location.hash);
  clear(place).append(
    problem
      ? el(
          "div",
          { class: "hinweis", role: "alert" },
          el("p", {}, problem),
          el("button", { type: "button", class: "knopf-leise p-small", onclick: () => location.reload() }, say("laden.nochmals")),
        )
      : member
        ? el("p", { class: "hinweis", role: "alert" }, say("fehler.not_allowed"))
        : el(
            "div",
            { class: "hinweis" },
            el("p", {}, say("anmelden.noetig")),
            el("a", { class: "knopf", href: `/anmelden#weiter=${back}` }, say("anmelden.knopf")),
          ),
  );
  return null;
}

// ---- Aussagen und Absender ---------------------------------------------------------------------------------------------------------------------

/**
 * Etikett: Was für eine Aussage ist das? Vier Arten, jede mit ihrer Farbe und immer mit Worten.
 * @param {"fact" | "federal" | "computed" | "opinion"} kind
 * @param {string} [name] bei «opinion» die Person, von der die Deutung stammt
 */
export function badge(kind, name = "") {
  return el("span", { class: `p-badge p-badge-${kind}` }, say(`etikett.${kind}`, { name }));
}

/**
 * Absender einer Person, überall gleich: Name, für wen sie spricht, Tätigkeit als eigene Angabe, wie die Person bestätigt ist.
 * Das Wort «Experte» oder «geprüft» kommt nie vor.
 * @param {object} author Form PublicAuthor
 * @param {{ short?: boolean }} [more] short: nur Name und für wen
 */
export function byline(author, { short = false } = {}) {
  const name = author.handle ? el("a", { href: `/person/${author.handle}` }, author.name) : author.name;
  const speaks = author.speaks_for ? say("absender.fuer", { name: author.speaks_for }) : say("absender.eigener_name");
  const line = el("p", { class: "p-byline" }, el("strong", {}, name), `, ${speaks}`);
  if (short) return line;
  const verification = author.verified_until
    ? say("absender.bis", { satz: author.verification, datum: formatDay(author.verified_until) })
    : author.verification;
  return el(
    "div",
    { class: "p-author" },
    line,
    author.headline ? el("p", { class: "p-hint" }, say("absender.eigene_angabe", { taetigkeit: author.headline })) : null,
    verification ? el("p", { class: "p-hint" }, verification) : null,
  );
}

/** «Vorschlag von …, nicht von OpenAHV». Steht auf jeder Seite, jedem Druck und jeder Vorschau eines Vorschlags. */
export const notOurs = (name) => say("absender.nicht_von_uns", { name });

/** «reicht für 12 Monate» oder «es fehlen 13 Monate» */
export function monthsInWords(value) {
  const { key, number } = monthsPhrase(value);
  return say(key, { zahl: number });
}

// ---- Wer zahlt? --------------------------------------------------------------------------------------------------------------------------------

const totalOf = (entry) => [...PAYERS, "other"].reduce((sum, payer) => sum + entry[payer], 0);

// Zeilen, die nur dastehen, wenn sie auffallen: «Übriges» und was Bund oder Kantone wegen eines Topfs neben der AHV zahlen. Je mit beiden Werten.
const rareRows = (data) =>
  [
    ["other", (entry) => entry.other],
    ["outside_federal", (entry) => entry.outside?.federal ?? 0],
    ["outside_cantons", (entry) => entry.outside?.cantons ?? 0],
  ]
    .map(([name, amount]) => [name, PERIODS.map((period) => amount(data[period]))])
    .filter(([, values]) => values.some((value) => Math.abs(value) >= OTHER_FROM));

/**
 * Kleinster und grösster Wert aus mehreren Ergebnissen, damit alle Balken denselben Massstab haben.
 * @param {object[]} list Form WhoPaysPeriods
 * @param {{ sum?: boolean }} [more] sum: die Zeile «Zusammen für den Fonds» soll auch Platz haben
 */
export function payerScale(list, { sum = false } = {}) {
  const values = list.flatMap((entry) => [
    ...PERIODS.flatMap((period) => [...PAYERS.map((payer) => entry[period][payer]), ...(sum ? [totalOf(entry[period])] : [])]),
    ...rareRows(entry).flatMap(([, rare]) => rare),
  ]);
  return [Math.min(0, ...values), Math.max(0, ...values)];
}

function bar(value, [low, high], later) {
  const place = (number) => ((number - low) / (high - low || 1)) * 100;
  const zero = el("u", {});
  zero.style.left = `${place(0)}%`;
  const node = el("span", { class: `p-bar${later ? " p-later" : ""}`, "aria-hidden": "true" }, zero);
  if (Math.abs(value) < 0.05) return node;
  const length = el("i", { class: value < 0 ? "p-less" : null });
  length.style.left = `${place(Math.min(0, value))}%`;
  length.style.width = `${Math.max(0.8, Math.abs(place(value) - place(0)))}%`;
  node.prepend(length);
  return node;
}

/**
 * «Wer zahlt?» für beide Zeiträume nebeneinander, immer mit denselben fünf Gruppen in derselben Reihenfolge. Eine Farbe, keine Wertung.
 * @param {object} data Form WhoPaysPeriods, Milliarden Franken pro Jahr
 * @param {{ scale?: [number, number], sum?: boolean, large?: boolean }} [more]
 *   scale: von payerScale(), wenn mehrere Tabellen nebeneinander stehen. sum: mit der Zeile «Zusammen für den Fonds»
 */
export function whoPays(data, { sum = false, scale = payerScale([data], { sum }), large = false } = {}) {
  const row = (label, values, className = null) =>
    el(
      "tr",
      { class: className },
      el("th", { scope: "row" }, label),
      el(
        "td",
        { class: "p-bars" },
        values.map((value, index) => bar(value, scale, index > 0)),
      ),
      values.map((value) => el("td", { class: "p-number" }, formatSigned(value, 1))),
    );
  const rare = rareRows(data).map(([name, values]) => [name, row(say(`traeger.${name}`), values)]);
  const outside = rare.filter(([name]) => name !== "other").map(([, node]) => node);
  return el(
    "table",
    { class: `p-payers${large ? " p-large" : ""}` },
    el("caption", {}, say("traeger.titel"), " ", el("span", { class: "p-hint" }, say("traeger.einheit"))),
    el(
      "thead",
      {},
      el(
        "tr",
        {},
        el("td", {}),
        el("td", {}),
        PERIODS.map((period, index) =>
          el("th", { scope: "col" }, el("i", { class: `p-sample${index ? " p-later" : ""}`, "aria-hidden": "true" }), say(`traeger.${period}`)),
        ),
      ),
    ),
    el(
      "tbody",
      {},
      PAYERS.map((payer) =>
        row(
          say(`traeger.${payer}`),
          PERIODS.map((period) => data[period][payer]),
        ),
      ),
      rare.filter(([name]) => name === "other").map(([, node]) => node),
      sum
        ? row(
            say("traeger.sum"),
            PERIODS.map((period) => totalOf(data[period])),
            "p-sum",
          )
        : null,
    ),
    outside.length ? el("tfoot", {}, outside) : null,
  );
}
