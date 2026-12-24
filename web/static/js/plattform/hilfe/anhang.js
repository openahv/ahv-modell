// Was an einer Meldung hängt. Jede Angabe ist eine Zeile: Was hier nicht steht, geht nicht mit, und jede lässt sich entfernen.

import { el, icon } from "../bausteine.js";
import { loadData } from "../daten.js";
import { currentModel } from "../modell.js";
import { session } from "../sitzung.js";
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

/** Die Einstellung in Worten, eine Zeile je Regler. Ohne die Texte und Annahmen des Rechners stehen die Namen der Regler da. */
export async function settingInWords({ scenario, values }) {
  try {
    const [{ describeSettings }, kern, annahmen] = await Promise.all([
      import("../../beschreibung.js"),
      import("../../kern.js"),
      loadData("annahmen"),
    ]);
    if (!kern.laeufe) await kern.start();
    return [kern.t(`lauf.${scenario}`), ...describeSettings(annahmen, values, scenario).map(({ text }) => text)];
  } catch {
    return [scenario, ...Object.entries(values).map(([id, value]) => `${id}: ${typeof value === "object" ? JSON.stringify(value) : value}`)];
  }
}

// Im Rechner steht die Einstellung immer in der Adresse, hinter dem «#». Von anderen Seiten geht nie etwas aus der Adresse mit: Dort können Namen und
// eigene Texte stehen («Vorstellen») oder ein geheimer Link.
async function settingHere() {
  if (document.body.dataset.page !== "rechner" || location.hash.length < 2) return null;
  const [{ readSettings }, annahmen, laeufe] = await Promise.all([import("../../einstellung.js"), loadData("annahmen"), loadData("laeufe")]);
  const { scenario, values } = readSettings(annahmen, laeufe.model.official, location.hash);
  return scenario === "base" && !Object.keys(values).length ? null : { scenario, values };
}

/** Eine Frage an die KI mit ihrer Antwort. Auch die Verwaltung zeigt sie so. */
export const chatInWords = (t, chat) => [
  el("p", { class: "h-label" }, t("anhang.ki_frage")),
  el("p", {}, chat.question),
  el("p", { class: "h-label" }, t("anhang.ki_antwort")),
  el("p", { class: "h-long" }, chat.answer),
  chat.model ? el("p", { class: "p-hint" }, `${t("anhang.ki_modell")}: ${chat.model}`) : null,
];

const DISPLAY = new Set(["broken", "barrier"]);
const ABOUT_NUMBERS = new Set(["wrong_number", "wrong_answer", "broken"]);
const PERSONAL = new Set(["data_request", "security"]);
const OWN_PAGES = new Set(["meldung", "verwaltung"]); // Wer von hier schreibt, meint meist nicht diese Seite

// Wartet nie lange und scheitert nie: Fehlt eine Angabe, fehlt ihre Zeile.
const orNothing = (promise) => Promise.race([promise.catch(() => null), new Promise((resolve) => setTimeout(resolve, PATIENCE, null))]);

/**
 * Alle Angaben, die zu dieser Art von Meldung gehören.
 * @param {(key: string, values?: object) => string} t
 * @param {{ kind: string, spot: string, chat: object | null }} about
 * @returns {Promise<{ id: string, name: string, value: string, more?: unknown, put: (ticket: object) => void }[]>} put trägt die Angabe in die Meldung ein
 */
export async function attachmentsFor(t, { kind, spot, chat }) {
  const page = document.body.dataset.page ?? "";
  const title = document.title.split(" · ")[0];
  const here = OWN_PAGES.has(page) || !page ? "" : `seite:${page}`;
  const subject = spot || here;
  const [place, setting, model, member] = await Promise.all([
    subject && subject !== here ? orNothing(placeOfSpot(subject)) : null,
    PERSONAL.has(kind) || chat ? null : orNothing(settingHere()),
    ABOUT_NUMBERS.has(kind) ? orNothing(currentModel()) : null,
    orNothing(session()),
  ]);
  const words = setting && (await orNothing(settingInWords(setting)));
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
  if (here && subject !== here) rows.push({ id: "page", name: t("anhang.seite"), value: title, put: onThisPage });
  if (chat) rows.push({ id: "chat", name: t("anhang.ki"), value: chat.question, more: chatInWords(t, chat).slice(2), put: inContext("chat", chat) });
  if (words) {
    const [scenario, ...lines] = words;
    rows.push({
      id: "setting",
      name: t("anhang.einstellung"),
      value: [scenario, ...lines.slice(0, 1)].join(", "),
      more:
        lines.length > 1
          ? el(
              "ul",
              {},
              lines.map((line) => el("li", {}, line)),
            )
          : null,
      put: inContext("setting", setting),
    });
  }
  if (model) {
    const commit = model.commit.slice(0, 7);
    rows.push({
      id: "model",
      name: t("anhang.modell"),
      value: t("anhang.modell_wert", { version: model.version, commit }),
      put: inContext("model_version", `${model.version}, ${commit}`),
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

/** Eine Zeile mit Name, Wert und dem Knopf zum Entfernen. Was lang ist, lässt sich aufklappen: Nichts geht mit, das man nicht lesen kann. */
export const attachmentRow = (t, { name, value, more = null }, remove) =>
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
