// Was an einer Meldung hängt. Jede Angabe ist eine Zeile: Was hier nicht steht, geht nicht mit, und jede lässt sich entfernen.

import { el, icon } from "../bausteine.js";
import { loadData } from "../daten.js";
import { currentModel } from "../modell.js";
import { session } from "../sitzung.js";
import { linkTo } from "../fragen/suchlogik.js";
import { isOwnModel } from "./angaben.js";
import { placeOfSpot } from "./stellen.js";

const PATIENCE = 4000; // Millisekunden. Was bis dahin nicht da ist, steht nicht in der Liste und geht nicht mit

const BROWSERS = [
  ["Edge", /\bEdg(?:A|iOS)?\/(\d+)/],
  ["Opera", /\b(?:OPR|OPiOS)\/(\d+)/],
  ["Samsung Internet", /\bSamsungBrowser\/(\d+)/],
  ["Firefox", /\b(?:Firefox|FxiOS)\/(\d+)/],
  ["Chrome", /\b(?:Chrome|CriOS)\/(\d+)/],
  ["Safari", /\bVersion\/(\d+)\S* .*\bSafari\//],
];
const SYSTEMS = [
  ["iPhone", /\biPhone\b/],
  ["iPad", /\biPad\b/],
  ["Android", /\bAndroid\b/],
  ["Windows", /\bWindows\b/],
  ["Mac", /\bMac OS X\b/],
  ["Linux", /\bLinux\b/],
];

/** «Firefox 150 auf Windows». Mehr braucht niemand, um einen Fehler der Anzeige nachzustellen. */
export function browserInWords(agent = navigator.userAgent) {
  const [browser, version] = BROWSERS.map(([name, pattern]) => [name, pattern.exec(agent)?.[1]]).find(([, found]) => found) ?? [
    "Unbekannter Browser",
    "",
  ];
  const system = SYSTEMS.find(([, pattern]) => pattern.test(agent))?.[0];
  return [browser, version, system && `auf ${system}`].filter(Boolean).join(" ");
}

/**
 * Eine Einstellung in Worten, zuerst der Verlauf, dann eine Zeile je Regler, und die Adresse, die sie im Rechner öffnet. Ohne die Texte und Annahmen des
 * Rechners stehen die Namen der Regler da.
 * @returns {Promise<{ lines: string[], link: string | null }>}
 */
export async function settingInWords({ scenario, values }) {
  try {
    const [{ describeSettings }, { writeSettings }, kern, annahmen] = await Promise.all([
      import("../../beschreibung.js"),
      import("../../einstellung.js"),
      import("../../kern.js"),
      loadData("annahmen"),
    ]);
    if (!kern.laeufe) await kern.start();
    const lines = describeSettings(annahmen, values, scenario).map(({ text }) => text);
    const { version } = await currentModel();
    return {
      lines: [kern.t(`lauf.${scenario}`), ...lines],
      link: linkTo(`rechner.html#${writeSettings(annahmen, scenario, values, version)}`),
    };
  } catch {
    const raw = Object.entries(values).map(([id, value]) => `${id}: ${typeof value === "object" ? JSON.stringify(value) : value}`);
    return { lines: [scenario, ...raw], link: null };
  }
}

// Im Rechner steht die Einstellung immer in der Adresse, hinter dem «#». Von anderen Seiten geht nie etwas aus der Adresse mit: Dort können Namen und
// eigene Texte stehen («Vorstellen») oder ein geheimer Link.
async function settingFrom({ page, hash }) {
  if (page !== "rechner" || hash.length < 2) return null;
  const [{ readSettings }, annahmen, laeufe] = await Promise.all([import("../../einstellung.js"), loadData("annahmen"), loadData("laeufe")]);
  const { scenario, values } = readSettings(annahmen, laeufe.model.official, hash);
  return scenario === "base" && !Object.keys(values).length ? null : { scenario, values };
}

const listOf = (lines) =>
  el(
    "ul",
    {},
    lines.map((line) => el("li", {}, line)),
  );

/** Die Antwort der KI mit allem, was dazu mitgeht: Belege, gerechnete Einstellungen, Modell und Stand der Texte. */
async function chatDetails(t, { answer, citations = [], runs = [], model, knowledge }) {
  const settings = await Promise.all(runs.map(async (run) => (await settingInWords(run)).lines.join(", ")));
  const part = (key, content) => [el("p", { class: "h-label" }, t(key)), content];
  return [
    part("anhang.ki_antwort", el("p", { class: "h-long" }, answer)),
    citations.length ? part("anhang.ki_belege", listOf(citations.map(({ title, address }) => [title, address].filter(Boolean).join(", ")))) : null,
    settings.length ? part("anhang.ki_rechnungen", listOf(settings)) : null,
    model || knowledge ? part("anhang.ki_modell", el("p", {}, [model, knowledge].filter(Boolean).join(", "))) : null,
  ];
}

/** «mittlerer Verlauf, Referenzalter 66». Bei mehreren Reglern stehen alle darunter zum Aufklappen. */
function settingRow(t, { lines, link }, label = null) {
  const value = lines.slice(0, 2).join(", ");
  return {
    name: t("anhang.einstellung"),
    value: link && label ? [value, " ", el("a", { href: link, target: "_blank", rel: "noopener" }, label)] : value,
    more: lines.length > 2 ? listOf(lines) : null,
  };
}

const DISPLAY = new Set(["broken", "barrier"]);
const ABOUT_NUMBERS = new Set(["wrong_number", "wrong_answer", "broken"]);
const PERSONAL = new Set(["data_request", "security"]);
const OWN_PAGES = new Set(["meldung", "verwaltung"]); // Wer von hier schreibt, meint meist nicht diese Seite

/** Die Seite, die gerade offen ist. Was hinter dem «#» steht, gehört nur beim Rechner dazu, sonst kann es geheim sein. */
export function pageHere() {
  const page = document.body.dataset.page ?? "";
  return { page, title: document.title.split(" · ")[0], hash: page === "rechner" ? location.hash : "" };
}

// Wartet nie lange und scheitert nie: Fehlt eine Angabe, fehlt ihre Zeile.
const orNothing = (promise) => Promise.race([promise.catch(() => null), new Promise((resolve) => setTimeout(resolve, PATIENCE, null))]);

/**
 * Alle Angaben, die zu dieser Art von Meldung gehören.
 * @param {(key: string, values?: object) => string} t
 * @param {{ kind: string, spot: string, shareToken?: string | null, chat: object | null, from?: ReturnType<typeof pageHere> }} about from: wo die Person zu schreiben begann
 * @returns {Promise<{ id: string, name: string, value: string, more?: unknown, put: (ticket: object) => void }[]>} put trägt die Angabe in die Meldung ein
 */
export async function attachmentsFor(t, { kind, spot, shareToken = null, chat, from = pageHere() }) {
  const { page, title } = from;
  const here = OWN_PAGES.has(page) || !page ? "" : `seite:${page}`;
  const subject = spot || here;
  const [place, setting, model, member] = await Promise.all([
    subject && subject !== here ? orNothing(placeFor(t, { kind, subject, isOwn: true })) : null,
    PERSONAL.has(kind) || chat ? null : orNothing(settingFrom(from)),
    ABOUT_NUMBERS.has(kind) ? orNothing(currentModel()) : null,
    orNothing(session()),
  ]);
  const words = setting && (await orNothing(settingInWords(setting)));
  const details = chat && (await orNothing(chatDetails(t, chat)));
  const inContext = (key, value) => (ticket) => {
    ticket.context[key] = value;
  };
  const onThisPage = inContext("page", page);
  const rows = [];
  if (subject)
    rows.push({
      id: "subject",
      name: t(subject === here ? "anhang.seite" : "anhang.stelle"),
      value: subject === here ? title : (place?.label ?? subject),
      put(ticket) {
        ticket.subject = subject;
        if (subject === here) onThisPage(ticket);
      },
    });
  if (shareToken)
    rows.push({
      id: "link",
      name: t("anhang.link"),
      value: t("anhang.link_wert"),
      put(ticket) {
        if (ticket.subject) ticket.share_token = shareToken;
      },
    });
  if (here && subject !== here) rows.push({ id: "page", name: t("anhang.seite"), value: title, put: onThisPage });
  // Lässt sich etwas nicht zeigen, geht es nicht mit
  if (details) rows.push({ id: "chat", name: t("anhang.ki"), value: chat.question, more: details, put: inContext("chat", chat) });
  if (words) rows.push({ id: "setting", ...settingRow(t, words), put: inContext("setting", setting) });
  if (model) {
    const written = `${model.version}, ${model.commit.slice(0, 7)}`;
    rows.push({
      id: "model",
      name: t("anhang.modell"),
      value: modelInWords(t, written),
      put: inContext("model_version", written),
    });
  }
  if (DISPLAY.has(kind)) {
    const value = t("anhang.geraet_wert", { browser: browserInWords(), breite: globalThis.innerWidth ?? 0, hoehe: globalThis.innerHeight ?? 0 });
    rows.push({ id: "device", name: t("anhang.geraet"), value, put: inContext("device", value) });
  }
  if (member)
    rows.push({
      id: "account",
      name: t("anhang.konto"),
      value: t("anhang.konto_wert", { name: member.name }),
      put(ticket) {
        ticket.with_account = true;
      },
    });
  return rows;
}

const modelInWords = (t, text) => {
  const [version, commit] = text.split(", ");
  return t("anhang.modell_wert", { version, commit });
};

/** Beim Einspruch gegen einen Entscheid über sie selbst liest die Person «Ihr Profil» oder «Sperre Ihres Kontos», das Team «Profil einer Person». */
async function placeFor(t, { kind, subject, isOwn }) {
  const own = { person: t("stelle.ihr_profil"), konto: t("stelle.ihre_sperre") }[subject];
  return isOwn && kind === "appeal" && own ? { label: own, link: null } : placeOfSpot(subject);
}

/** Was an einer gesendeten Meldung hängt, in denselben Worten wie beim Senden. */
async function attachedOf(t, { kind, subject, context }, isOwn) {
  const place = async (spot) => {
    const { label, link } = await placeFor(t, { kind, subject: spot, isOwn }).catch(() => ({ label: spot, link: null }));
    return link ? el("a", { href: link, target: "_blank", rel: "noopener" }, label) : label;
  };
  const { page, setting, chat, model_version: model, device } = context;
  const words = setting && (await settingInWords(setting));
  return [
    subject ? { name: t("anhang.stelle"), value: await place(subject) } : null,
    page && `seite:${page}` !== subject ? { name: t("anhang.seite"), value: await place(`seite:${page}`) } : null,
    chat ? { name: t("anhang.ki"), value: chat.question, more: await chatDetails(t, chat) } : null,
    words ? settingRow(t, words, t("anhang.oeffnen")) : null,
    model ? { name: t("anhang.modell"), value: isOwnModel(model) ? modelInWords(t, model) : model } : null,
    device ? { name: t("anhang.geraet"), value: device } : null,
  ].filter(Boolean);
}

/** Eine Zeile mit Name, Wert und dem Knopf zum Entfernen. Was lang ist, lässt sich aufklappen: Nichts geht mit, das man nicht lesen kann. */
export const attachmentRow = (t, { name, value, more = null }, remove = null) =>
  el(
    "li",
    {},
    el(
      "div",
      {},
      el("p", { class: "h-label" }, name),
      el("p", {}, value),
      more ? el("details", {}, el("summary", {}, t("anhang.zeigen")), more) : null,
    ),
    remove ? el("button", { type: "button", "aria-label": t("anhang.entfernen", { was: name }), onclick: remove }, icon("cross", 16)) : null,
  );

/**
 * Die Liste zu einer gesendeten Meldung, für die Person und für das Team. Sie steht sofort da und füllt sich, sobald die Namen der Stellen geladen sind.
 * @param {{ subject: string, context: object }} ticket
 * @param {{ isOpen?: boolean, isOwn?: boolean }} [options] isOpen: was sich aufklappen lässt, ist schon offen. isOwn: Die Person selbst liest es
 * @returns {HTMLElement | null} null, wenn nichts mitging
 */
export function attachedList(t, ticket, { isOpen = false, isOwn = false } = {}) {
  if (!ticket.subject && !Object.keys(ticket.context).length) return null;
  const list = el("ul", { class: "h-attached", "aria-busy": "true" });
  attachedOf(t, ticket, isOwn).then((attached) => {
    list.append(...attached.map((row) => attachmentRow(t, row)));
    for (const details of list.querySelectorAll("details")) details.open = isOpen;
    list.removeAttribute("aria-busy");
  });
  return list;
}
