// Eine Antwort der KI auf dem Bildschirm, Stück für Stück, so wie gespraech.js sie freigibt: Sätze mit ihren Stellen, eine Einstellung zum Rechnen, Beispiele
// oder ein fester Satz. Was fehlt oder schiefging, steht ebenso da.

import { decimalsOf, formatNumber } from "../../format.js";
import { ApiError } from "../api.js";
import { clear, el, errorText } from "../bausteine.js";
import { answerTo } from "./gespraech.js";
import { number } from "./modell.js";
import { knowledge, linkTo, opensHere, yearsOf } from "./suchlogik.js";

const DAY = 86_400_000;
export const SERVICES = { cloudflare: "Cloudflare", infomaniak: "Infomaniak" };

/** Eine Uhrzeit in der Schweiz für «bis … Uhr»: «1» oder «14.30». */
export function clock(time) {
  const parts = new Intl.DateTimeFormat("de-CH", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Zurich" });
  const [hour, minute] = ["hour", "minute"].map((name) => parts.formatToParts(time).find(({ type }) => type === name).value);
  return minute === "00" ? String(Number(hour)) : `${Number(hour)}.${minute}`;
}
// Die Tagesmenge beginnt um Mitternacht nach Weltzeit von vorn.
const nextDay = () => new Date(Math.ceil((Date.now() + 1) / DAY) * DAY);

// Eine Stelle als Link. Eine fertige Antwort und eine Karte mit Zahlen gehen gleich hier auf.
const targetOf = (place, onOpen, more, ...content) =>
  opensHere(place)
    ? el("button", { type: "button", class: "p-link", ...more, onclick: () => onOpen(place.id) }, content)
    : el("a", { ...more, href: linkTo(place.link) }, content);

// Die Stellen unter der Antwort, in der Reihenfolge, in der die Sätze sie nennen. mark(): die kleine Zahl hinter einem Satz. listed: dieselben Stellen für
// eine Meldung ans Team
function sources(t, onOpen) {
  const numbers = new Map();
  const listed = [];
  const list = el("ol", {});
  const box = el("div", { class: "q-sources", hidden: true }, el("p", { class: "q-label" }, t("ki.stellen")), list);
  const where = ({ title, page }) => (page === title ? null : el("span", { class: "q-where" }, page));
  // Eine fertige Antwort stützt sich selbst auf Stellen, zum Beispiel auf einen Artikel im Gesetz. Sie stehen gleich dabei.
  const behind = ({ read = [] }) =>
    read.length
      ? el(
          "ul",
          {},
          read.map((one) => el("li", {}, el("a", { href: linkTo(one.link) }, one.title), where(one))),
        )
      : null;
  const add = (place) => {
    numbers.set(place.id, numbers.size + 1);
    listed.push({ title: place.title.slice(0, 200), address: linkTo(place.link).slice(0, 300) });
    list.append(el("li", {}, targetOf(place, onOpen, {}, place.title), where(place), behind(place)));
    box.hidden = false;
  };
  const mark = (place) => {
    if (!numbers.has(place.id)) add(place);
    const label = { "aria-label": t("ki.stelle", { zahl: numbers.get(place.id), titel: place.title }) };
    return el("sup", {}, targetOf(place, onOpen, label, String(numbers.get(place.id))));
  };
  return { box, mark, listed, numberOf: (place) => numbers.get(place.id) };
}

// Der Satz, wenn der Server nicht will. Die Suche geht immer weiter.
function troubleText(t, error) {
  if (!(error instanceof ApiError)) {
    console.error(error);
    return t("fehler.unavailable");
  }
  if (error.code === "too_many") return t("ki.pause", { zeit: clock(new Date(Date.now() + (error.retryAfter ?? 3600) * 1000)) });
  return errorText(error);
}

/**
 * Fragt die KI und zeigt, was kommt.
 * @param {(key: string, values?: object) => string} t
 * @param {{ question: string, earlier: string[], page: string, settings?: object | null, status: { model: string, stage: string }, onOpen: (id: string) => void,
 *   onAgain: () => void, onReport: (what: "report" | "feedback", chat: object) => void }} talk onReport: bekommt die Frage mit allem, was dazu dasteht (Form
 *   chat in TicketContext der Schnittstelle)
 * @returns {{ node: HTMLElement, stop: () => void, finished: Promise<{ wentOut: boolean, error: ApiError | null }> }}
 *   wentOut: ob die Frage den Browser verliess. error: warum es keine oder nur eine halbe Antwort gibt
 */
export function askAndShow(t, { question, earlier, page, settings = null, status, onOpen, onAgain, onReport }) {
  const stop = new AbortController();
  const { box: places, mark, numberOf, listed } = sources(t, onOpen);
  const busy = el(
    "p",
    { class: "q-busy" },
    el("span", { role: "status" }, t("ki.schreibt")),
    el("span", { class: "q-dots", "aria-hidden": "true" }, el("span", {}), el("span", {}), el("span", {})),
  );
  const badge = el("p", { class: "q-badge" }, t("ki.marke"));
  const text = el("div", { class: "q-text", "aria-live": "polite" });
  const more = el("div", {});
  // Der feste Satz und die Beispiele stehen ausserhalb der Plätze, die ein Vorleseprogramm mitliest. Hier hört es sie.
  const heard = el("p", { class: "nur-vorlesen", role: "status" });
  const notes = el("div", { class: "q-notes", "aria-live": "polite" });
  const node = el(
    "article",
    { class: "p-card q-answer q-ki", "aria-busy": "true" },
    badge,
    el("h3", { tabindex: -1 }, question),
    text,
    more,
    busy,
    heard,
    notes,
    places,
  );
  const note = (...content) => notes.append(el("p", {}, content));
  const link = (label, run) => el("button", { type: "button", class: "p-link", onclick: run }, label);
  // Was in eine Meldung ans Team kommt. Die Person sieht dort alles, bevor sie es sendet.
  const said = [];
  const runs = [];
  let author = "";
  const report = async (what) => {
    const { commit } = await knowledge();
    const answer = (said.join(" ") || t("ki.nichts_belegt")).slice(0, 8000);
    onReport(what, { question, answer, citations: listed.slice(0, 10), runs: runs.slice(0, 3), model: author, knowledge: commit });
  };
  let held = 0;
  let isFixed = false; // gerade steht nur der feste Satz da
  let isChecked = false; // es steht ein Text da, den die KI ausgewählt hat
  let isEmpty = true; // es steht noch nichts da, was die Frage beantwortet

  const show = {
    personal({ kind }) {
      badge.remove();
      note(t(`ki_privat.${kind}`));
    },
    repeated() {},
    // Aus dem Gesetz steht kein Wort da, nur wo es steht.
    article({ places: [place] }) {
      isChecked = true;
      text.append(el("p", {}, targetOf(place, onOpen, {}, place.title), ". ", t("ki.artikel")));
      said.push(`${place.title}. ${t("ki.artikel")}`);
    },
    language: ({ language }) => note(el("span", { lang: language }, t(`ki_sprache.${language}`))),
    fixed({ text: sentence, place }) {
      badge.textContent = t("ki.marke_fest");
      said.push(sentence);
      text.before(el("p", { class: "q-fixed" }, sentence));
      heard.textContent = sentence;
      isFixed = true;
      if (place) more.append(el("p", {}, targetOf(place, onOpen, {}, t("ki.mehr_dazu", { titel: place.title }))));
    },
    sentence({ parts, places: cited }) {
      const pieces = parts.map((part) => {
        if (typeof part === "string") return part;
        if (part.isTitle) return el("strong", {}, part.label);
        return part.origin ? number(t, [part.label, part.origin]) : part.label;
      });
      // Nach dem festen Satz zu einer Rechtsfrage wählt die KI die allgemeine Regel aus. Was von wem ist, muss man sehen.
      if (isFixed) text.before(el("p", { class: "q-badge" }, t("ki.marke")));
      isFixed = false;
      isChecked = true;
      text.append(el("p", {}, pieces, cited.map(mark)));
      const plain = parts.map((part) => part.label ?? part).join("");
      said.push(`${plain} ${cited.map((place) => `[${numberOf(place)}]`).join("")}`);
    },
    run({ scenario, values, megabytes }) {
      if (!said.length) more.after(text); // Was die KI dazu sagt, steht dann unter dem Ergebnis
      const spot = el("div", {}, el("p", { class: "q-busy", role: "status" }, t("laden.laeuft")));
      more.append(spot);
      const load = async () => {
        const [{ runCard }, { rules }] = await Promise.all([import("./rechnen.js"), knowledge()]);
        return runCard(t, { scenario, values }, { page, years: yearsOf(question, rules), megabytes });
      };
      load().then(
        ({ node: card, setting }) => {
          runs.push(setting);
          clear(spot).append(card);
        },
        (error) => {
          console.error(error);
          clear(spot).append(el("p", { class: "hinweis", role: "alert" }, t("fragen.laedt_nicht")));
        },
      );
    },
    limits({ name, min, max, step, percent }) {
      const scale = percent ? 100 : 1;
      const [low, high, by] = [min, max, step]
        .map((value) => Number((value * scale).toPrecision(6)))
        .map((value) => formatNumber(value, decimalsOf(value)));
      note(t("ki.grenzen", { name, von: low, bis: high, schritt: by }));
    },
    options({ entries }) {
      const list = entries.map((entry) => el("li", {}, targetOf(entry, onOpen, {}, entry.title)));
      const asks = t(list.length ? "ki.welcher_wert" : "ki.kein_wert");
      more.append(el("p", {}, asks), el("ul", {}, list));
      heard.textContent = asks;
    },
    unknown({ text: sentence }) {
      said.push(sentence);
      note(
        sentence,
        " ",
        link(t("ki.weitergeben"), () => report("feedback")),
      );
    },
    late: () => note(t(isEmpty ? "ki.zu_langsam" : "ki.abgebrochen"), " ", link(t("ki.nochmals"), onAgain)),
    held() {
      held += 1;
    },
    done({ provider, model }) {
      if (held) note(isEmpty ? t("ki.nichts_belegt") : held === 1 ? t("ki.satz_fehlt") : t("ki.saetze_fehlen", { zahl: held }));
      if (!model) return;
      author = `${model}, ${SERVICES[provider] ?? provider}`;
      const isSmall = status.stage === "small" || model !== status.model;
      const words = { modell: model, dienst: SERVICES[provider] ?? provider, zeit: clock(nextDay()) };
      node.append(
        el("p", { class: "klein" }, isChecked ? `${t("ki.geprueft")} ` : "", t(isSmall ? "ki.modell_klein" : "ki.modell", words)),
        el(
          "div",
          { class: "p-buttons" },
          link(t("fragen.stimmt_nicht"), () => report("report")),
        ),
      );
    },
  };

  const run = async () => {
    let wentOut = true;
    let isOver = false;
    try {
      for await (const event of answerTo({ question, earlier, page, settings, signal: stop.signal })) {
        if (event.type === "personal") wentOut = false;
        show[event.type](event);
        if (!["held", "done", "late", "language"].includes(event.type)) isEmpty = false;
        isOver ||= ["personal", "done", "late"].includes(event.type);
      }
      if (!isOver) note(t("ki.abgebrochen")); // jemand hat schon das Nächste gefragt
      return { wentOut, error: null };
    } catch (error) {
      const again = error.code === "outdated" ? link(t("ki.neu_laden"), () => location.reload()) : link(t("ki.nochmals"), onAgain);
      note(isEmpty ? "" : `${t("ki.abgebrochen")} `, troubleText(t, error), error.code === "too_many" ? null : [" ", again]);
      return { wentOut, error };
    } finally {
      busy.remove();
      node.removeAttribute("aria-busy");
    }
  };
  return { node, stop: () => stop.abort(), finished: run() };
}
