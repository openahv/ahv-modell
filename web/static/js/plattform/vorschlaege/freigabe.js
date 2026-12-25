// Was das Team beim Freigeben sieht: den Text, den Unterschied zur Fassung davor und die Zahlen, die dieser Browser währenddessen selbst rechnet (W-1).
// Zuerst rechnet er drei bekannte Beispiele (W-47). Stimmen sie nicht, legt er nichts ab, und freigeben geht nicht.

import { nameOfPath } from "../arbeitsplatz/namen.js";
import { showReasoning } from "../arbeitsplatz/bild.js";
import { call } from "../api.js";
import { announce, clear, el, errorText, field, monthsInWords, onSubmit, showError, whoPays } from "../bausteine.js";
import { loadData } from "../daten.js";
import { currentModel } from "../modell.js";
import { textsOf } from "../texte.js";
import { reasonField } from "../verwaltung/grundfeld.js";
import { calibrate, computeResult, ResultError } from "./ergebnis.js";
import { allTyped, markTyped, missing, personTexts } from "./getippt.js";
import { differences, wordChanges } from "./unterschied.js";
import { leverName, leversKnown, settingWords } from "./worte.js";

const YEARS = ["2050", "2070"];

/** Warum es kein Ergebnis gibt, in einem Satz. */
export function whyNot(t, error, known) {
  if (!(error instanceof ResultError)) return errorText(error);
  const [first] = error.problems;
  if (error.reason !== "refused") return t(`nachrechnen.${error.reason}`);
  const place = first?.parameter ? leverName(known, first.parameter) : null;
  return place ? t("nachrechnen.abgelehnt_regler", { regler: place }) : t("nachrechnen.abgelehnt");
}

// ---- Unterschied --------------------------------------------------------------------------------------------------------------------------------

const wording = (before, after) =>
  el(
    "p",
    { class: "v-changes" },
    wordChanges(before, after).map(({ kind, text }) => (kind === "same" ? text : el(kind === "gone" ? "del" : "ins", {}, text))),
  );

/** Was gegenüber einer früheren Fassung neu ist, Stelle für Stelle. Steht auch auf der Seite des Vorschlags. */
export function showChanges({ t, name, known, uncertain }, before, after) {
  const list = differences(before, after);
  if (!list.length) return el("p", { class: "p-hint" }, t("unterschied.keiner"));
  const lever = (id, text) => (text ? settingWords(t, known, uncertain, { [id]: JSON.parse(text) })[0].next : t("regler.wie_heute"));
  return el(
    "dl",
    { class: "v-diff" },
    list.flatMap(({ path, kind, before: old, after: now }) => {
      if (kind === "lever")
        return [el("dt", {}, leverName(known, path[2])), el("dd", {}, el("del", {}, lever(path[2], old)), " ", el("ins", {}, lever(path[2], now)))];
      const label = nameOfPath(name, after.content, path);
      return [el("dt", {}, label), el("dd", {}, kind === "text" ? wording(old, now) : t("unterschied.anders"))];
    }),
  );
}

// ---- Zahlen ------------------------------------------------------------------------------------------------------------------------------------------

/** @param {object | null} before Karte zum Vergleich @param {string} [name] was diese Karte ist, vorgegeben die der Fassung davor */
function numbers(t, card, before, name = t("zahlen.vorher")) {
  const { fund_months: months, fund_low_high: range } = card;
  const row = (name, values) =>
    el(
      "tr",
      {},
      el("th", { scope: "row" }, name),
      values.map((value) => el("td", {}, value === null ? t("zahlen.keine") : monthsInWords(value))),
    );
  return el(
    "div",
    { class: "v-numbers" },
    el(
      "table",
      {},
      el("caption", {}, t("zahlen.fonds")),
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          el("th", { scope: "col" }, t("zahlen.szenario")),
          YEARS.map((year) => el("th", { scope: "col" }, t("zahlen.ende", { jahr: year }))),
        ),
      ),
      el(
        "tbody",
        {},
        row(
          t("zahlen.base"),
          YEARS.map((year) => months[year]),
        ),
        row(
          t("zahlen.low"),
          YEARS.map((year) => range[year][0]),
        ),
        row(
          t("zahlen.high"),
          YEARS.map((year) => range[year][1]),
        ),
        before
          ? row(
              name,
              YEARS.map((year) => before.fund_months[year]),
            )
          : null,
      ),
    ),
    whoPays(card.who_pays, { sum: true }),
  );
}

const running = new WeakMap(); // Platz -> was dort gerade rechnet. Öffnet das Team den nächsten Fall, hört der vorige auf

function begin(host) {
  running.get(host)?.abort();
  const stop = new AbortController();
  running.set(host, stop);
  return stop;
}

const checking = () => import("../grafiken/pruefung.js"); // lädt erst mit der ersten Grafik oder dem ersten Vortrag

/** Rechnet eine Fassung. Grafik und Vortrag haben keine Karte, ihre Werte kommen aus den Fakten und dem Modell. */
async function resultOf(kind, input, { signal, onProgress }) {
  if (kind === "proposal") return computeResult(input, { signal, onProgress });
  const result = await (await checking()).valuesFor(input);
  signal.throwIfAborted();
  if (!result) throw new ResultError("missing");
  return { card: null, result };
}

/** Eicht den Browser und rechnet. */
async function compute({ kind, input }, { signal, onProgress }) {
  const calibration = await calibrate({ signal });
  return { calibration, ...(await resultOf(kind, input, { signal, onProgress })) };
}

/** Liegt schon ein Ergebnis zu dieser Fassung? Bei Grafik und Vortrag sagt es nur die Prüfliste, denn eine Karte haben sie nie. */
const isStored = ({ details, checks }) =>
  Boolean(details.card) || (details.kind !== "proposal" && checks.some(({ label, ok }) => ok && label === "Nachgerechnet"));

/** Eine erschienene Fassung, ohne Nummer die öffentliche. null: Es ist nichts erschienen */
async function publishedOf(code, number = null) {
  try {
    return await call("GET", `/public/documents/${code}${number ? `?edition=${number}` : ""}`);
  } catch (error) {
    if (["not_found", "gone"].includes(error.code)) return null;
    throw error;
  }
}

/** Die Zahlen, die zuletzt zu einer erschienenen Fassung abgelegt wurden. */
const publishedNumbers = async (code, number) => {
  const found = await publishedOf(code, number);
  return found?.result_now ?? found?.result ?? null;
};
/** Womit sich eine neue Rechnung vergleichen lässt. Wartet derselbe Inhalt nochmals, gilt sein Ergebnis auch für die öffentliche Fassung (store im Server). */
async function numbersToCompare({ code, number, input }) {
  const own = await publishedNumbers(code, number);
  if (own) return own;
  const [found, { isSameContent }] = await Promise.all([publishedOf(code), checking()]);
  return found?.content && isSameContent(found.content, input) ? (found.result_now ?? found.result ?? null) : null;
}

function progressBar(t) {
  const bar = el("progress", { max: 1, value: 0, "aria-label": t("nachrechnen.laeuft") });
  const node = el("div", { class: "v-progress" }, el("p", { class: "p-hint", role: "status" }, t("nachrechnen.laeuft")), bar);
  return { node, set: (share) => (bar.value = share) };
}

// ---- Freigeben ---------------------------------------------------------------------------------------------------------------------------------------

/**
 * Zeigt dem Team eine Fassung zum Lesen und rechnet sie im Hintergrund nach. Die Verwaltung stellt es in den geöffneten Fall. Bei «text_check» war nur der Text
 * neu, dann steht der Unterschied zuoberst, und zu rechnen gibt es nichts. Ablehnen und verbergen gehören der Verwaltung.
 * @param {HTMLElement} host
 * @param {object} item Fall in der Form Case, kind «edition» oder «text_check», ref «K7M2QX/2»
 * @param {{ onDone?: () => void }} [options] nach dem Freigeben oder nach der Nachkontrolle
 * @returns {Promise<{ stop: () => void }>} stop: hört auf zu rechnen, zum Beispiel weil der Fall zugeht
 */
export async function showApproval(host, item, { onDone = null } = {}) {
  const stop = begin(host);
  const [t, name, known, uncertain] = await Promise.all([textsOf("vorschlaege"), textsOf("arbeitsplatz"), leversKnown(), loadData("unsicher")]);
  if (stop.signal.aborted) return { stop: () => {} };
  const { details } = item;
  const isProposal = details.kind === "proposal";
  const own = isProposal ? null : await checking();
  const say = await own?.checkWords(details.kind); // die Sätze zu Grafik und Vortrag
  if (stop.signal.aborted) return { stop: () => {} };
  const reading = el("div", { class: "v-reading" });
  const typed = el("p", { class: "p-hint" });
  const place = el("section", { class: "v-computed" });
  // Bei einem Vorschlag beginnt die Begründung schon mit der Zusammenfassung
  const summary = isProposal ? null : el("p", { class: "r-words" }, details.summary);
  const sentences = own?.sentenceList(say, details.kind, details.content) ?? null;
  const changes = () =>
    own
      ? own.changeList(say, details.kind, details.previous, details, wording)
      : showChanges({ t, name, known, uncertain }, details.previous, details);
  clear(host).append(
    ...[
      details.previous ? el("section", {}, el("h3", {}, t("unterschied.titel", { nummer: details.previous.number })), changes()) : null,
      details.change_note ? el("p", {}, el("b", {}, t("unterschied.sagt")), " ", details.change_note) : null,
      el(
        "section",
        {},
        el("h3", {}, t("freigabe.lesen")),
        typed,
        el("p", {}, el("b", { class: "r-words" }, details.title)),
        summary,
        reading,
        sentences,
      ),
      place,
    ].filter(Boolean),
  );
  // Gezählt wird im Inhalt selbst. Stünde ein Satz in der Anzeige einmal anders da, hiesse es sonst zu Unrecht «keine getippten Zahlen».
  const texts = personTexts(own ? { ...details, content: own.typedParts(details.kind, details.content) } : details);
  const all = allTyped(texts);
  // In den Tabellen einer Grafik stehen nur Zahlen aus den Reihen. Dieselbe Zahl kann auch in einem Satz vorkommen, darum bleibt das Bild aussen vor.
  const partsToMark = (node) => {
    if (!own || !node.contains(reading)) return [node];
    return node === reading ? [] : [...node.children].flatMap(partsToMark);
  };
  const mark = () => {
    for (const part of partsToMark(host)) markTyped(part, texts, t("getippt.titel"));
    // Was nur im Unterschied zur alten Fassung umrandet ist, zählt nicht: Es muss dort stehen, wo die Seite es zeigt
    const isOld = (node) => node.closest(".v-diff") && !sentences?.contains(node);
    const marked = [...host.querySelectorAll(".v-typed")].filter((node) => !isOld(node)).map((node) => node.textContent);
    const lost = missing(all, marked);
    if (!all.length) typed.textContent = t("getippt.keine");
    else if (lost.length) typed.textContent = t("getippt.teils", { zahl: all.length, fehlen: lost.join(", ") });
    else typed.textContent = t(all.length === 1 ? "getippt.eine" : "getippt.viele", { zahl: all.length });
  };
  const view = isProposal
    ? await showReasoning(reading, details.content, null, { view: "text", choice: false, author: details.author.name, level: 4 })
    : null;
  mark();

  const send = async (path, method, body) => {
    await call(method, path, body);
    if (stop.signal.aborted) return;
    onDone?.();
  };
  /**
   * Hier ist schon entschieden. Erschienenes steht mit genau den Zahlen da, die öffentlich sind. Zu Abgelehntem und Verborgenem gibt der Server keine heraus,
   * dort rechnet der Browser mit dem Stand von heute und sagt es. Abgelegt wird nichts.
   */
  const showDecided = async () => {
    const stored = (await publishedOf(...item.ref.split("/")))?.result ?? null;
    const values = stored ?? (await own.valuesFor(details.content));
    if (stop.signal.aborted) return;
    if (values) await own.showResult(reading, item, values, say);
    if (!stored && !stop.signal.aborted) reading.append(el("p", { class: "p-hint" }, t(values ? "freigabe.heute" : "freigabe.ohne_bild")));
  };
  if (item.kind === "text_check") {
    const form = el("form", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t("nachkontrolle.knopf")));
    onSubmit(form, async () => {
      await send(`/admin/editions/${item.ref}`, "POST", { decision: "text_ok" });
      announce(t("nachkontrolle.fertig"));
    });
    place.append(form);
    if (own)
      showDecided().catch((error) => {
        if (!stop.signal.aborted) reading.append(el("p", { class: "p-form-error", role: "alert" }, whyNot(t, error, known)));
      });
    return { stop: () => stop.abort() };
  }

  const run = async () => {
    const progress = progressBar(t);
    clear(place).append(el("h3", {}, t("freigabe.gerechnet")), progress.node);
    try {
      const { calibration, card, result } = await compute(details, { signal: stop.signal, onProgress: progress.set });
      const before = own && details.previous ? await publishedNumbers(item.ref.split("/")[0], details.previous.number) : null;
      if (!own) view.update(details.content, result);
      else if (!(await own.showResult(reading, item, result, say))) throw new ResultError("missing");
      if (stop.signal.aborted) return;
      mark();
      const shown = own
        ? [el("p", {}, t("freigabe.grafik")), before && own.numberTable(say, details, before, result, details.previous.content)]
        : [numbers(t, card, details.card_before)];
      place.lastChild.replaceWith(...shown.filter(Boolean), approveForm({ calibration, card, result }));
    } catch (error) {
      if (stop.signal.aborted) return;
      progress.node.replaceWith(
        el("p", { class: "p-form-error", role: "alert" }, whyNot(t, error, known)),
        el("div", { class: "p-buttons" }, el("button", { type: "button", class: "knopf-leise", onclick: run }, t("nachrechnen.nochmals"))),
      );
    }
  };

  const why = await reasonField("edition.approve");
  const approveForm = ({ calibration, card, result }) => {
    const reason = el("textarea", { maxlength: 400, rows: 2 });
    const correction = el("div", { hidden: true }, field(t("berichtigung.grund"), reason, { hint: t("berichtigung.hinweis"), name: "correction" }));
    const form = el(
      "form",
      {},
      el("p", { class: "p-hint" }, t("freigabe.gilt", { version: result.model.version, stand: result.model.commit.slice(0, 7) })),
      correction,
      el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t("freigabe.knopf"))),
      why.node,
    );
    onSubmit(form, async () => {
      const body = { model_fingerprint: result.model.fingerprint, basis: details.basis, calibration, card, result };
      try {
        await call("PUT", `/admin/results/${item.ref}`, reason.value.trim() ? { ...body, correction: reason.value.trim() } : body);
      } catch (error) {
        // Es liegt schon ein anderes Ergebnis da. Eines von beiden ist falsch, und das entscheidet nie der Knopf allein.
        if (error.code !== "conflict" || !isStored(item)) throw error;
        correction.hidden = false;
        showError(form, error, t("berichtigung.anders"));
        reason.focus();
        return;
      }
      try {
        await send(`/admin/editions/${item.ref}`, "POST", { decision: "approve", ...why.read() });
      } catch (error) {
        const own = { not_verified: "freigabe.person", too_many: "freigabe.reihe", conflict: "freigabe.veraltet" }[error.code];
        if (!own) throw error;
        showError(form, error, t(own));
        return;
      }
      announce(t("freigabe.fertig"));
    });
    return form;
  };

  run();
  return { stop: () => stop.abort() };
}

// ---- Eine Zahl berichtigen ----------------------------------------------------------------------------------------------------------------------------

/**
 * Rechnet eine erschienene Fassung nochmals, zum Beispiel weil jemand eine falsche Zahl meldet, und ersetzt das abgelegte Ergebnis, wenn es falsch ist.
 * Die Verwaltung stellt es zur Meldung.
 * @param {HTMLElement} host
 * @param {object} item der Fall von GET /admin/editions/{code}/{number}, in jedem Zustand
 * @param {{ onDone?: () => void }} [options] nach dem Berichtigen
 * @returns {Promise<{ stop: () => void }>}
 */
export async function showCorrection(host, item, { onDone = null } = {}) {
  const stop = begin(host);
  const [t, known] = await Promise.all([textsOf("vorschlaege"), leversKnown()]);
  if (stop.signal.aborted) return { stop: () => {} };
  const { details } = item;
  const path = `/admin/results/${item.ref}`;
  const button = el("button", { type: "button", class: "knopf" }, t("berichtigung.rechnen"));
  const place = el("div", { class: "v-computed" }, el("p", {}, t("berichtigung.wozu")), el("div", { class: "p-buttons" }, button));
  clear(host).append(place);
  const say = (text) => el("p", { role: "status" }, text);

  const form = (body) => {
    const reason = el("textarea", { maxlength: 400, rows: 2 });
    const made = el(
      "form",
      {},
      field(t("berichtigung.grund"), reason, { hint: t("berichtigung.hinweis"), name: "correction" }),
      el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t("berichtigung.knopf"))),
    );
    onSubmit(made, async () => {
      if (!reason.value.trim()) return showError(made, { field: "correction" }, t("berichtigung.grund_fehlt"));
      await call("PUT", path, { ...body, correction: reason.value.trim() });
      made.replaceWith(say(t("berichtigung.fertig")));
      announce(t("berichtigung.fertig"));
      onDone?.();
    });
    return made;
  };

  button.addEventListener("click", async () => {
    const progress = progressBar(t);
    clear(place).append(progress.node);
    try {
      const { calibration, card, result } = await compute(details, { signal: stop.signal, onProgress: progress.set });
      const body = { model_fingerprint: result.model.fingerprint, basis: details.basis, calibration, card, result };
      if (card) clear(place).append(numbers(t, card, details.card, t("zahlen.abgelegt")));
      else {
        const { checkWords, numberTable, showResult } = await checking();
        const [words, before] = await Promise.all([checkWords(details.kind), publishedNumbers(...item.ref.split("/"))]);
        const shown = el("div", {});
        await showResult(shown, item, result, words);
        clear(place).append(shown, before ? numberTable(words, details, before, result) : "");
      }
      try {
        // Ohne «correction» nimmt der Server nur dasselbe Ergebnis an, oder das erste mit diesem Modell. So merkt man, ob etwas falsch ist
        await call("PUT", path, body);
        place.append(say(t(isStored(item) ? "berichtigung.gleich" : "berichtigung.erstes")));
      } catch (error) {
        if (error.code !== "conflict") throw error;
        place.append(el("p", { role: "alert" }, t("berichtigung.anders")), form(body));
      }
    } catch (error) {
      if (stop.signal.aborted) return;
      progress.node.remove();
      place.append(el("p", { class: "p-form-error", role: "alert" }, whyNot(t, error, known)), el("div", { class: "p-buttons" }, button));
    }
  });
  return { stop: () => stop.abort() };
}

// ---- Nach einem neuen Modell --------------------------------------------------------------------------------------------------------------------------

/**
 * Rechnet nach einem neuen Stand des Modells alles Öffentliche und Wartende nochmals. Steht in der Verwaltung unter «Zustand». Jeder Vorschlag wird einzeln
 * abgelegt. Bricht jemand ab, bleibt, was schon fertig ist.
 */
export async function showRecompute(host) {
  const stop = begin(host);
  const [t, known, model] = await Promise.all([textsOf("vorschlaege"), leversKnown(), currentModel("chart")]);
  // Dieser Prüfwert ändert sich mit dem Modell und mit den Faktengrafiken. Er sagt darum für alle Arten, ob diese Seite noch zum Server passt
  const next = (skip) => call("GET", `/admin/compute?model_fingerprint=${model.fingerprint}${skip ? `&cursor=${skip}` : ""}`);
  const body = el("tbody", {});
  const status = el("p", { class: "p-hint", role: "status" });
  const button = el("button", { type: "button", class: "knopf" }, t("alle.knopf"));
  const progress = el("progress", { max: 1, value: 0, hidden: true, "aria-label": t("nachrechnen.laeuft") });
  const table = el(
    "table",
    { class: "v-recompute", hidden: true },
    el(
      "thead",
      {},
      el(
        "tr",
        {},
        ["alle.vorschlag", "alle.2050", "alle.2070", "alle.unterschied"].map((key) => el("th", { scope: "col" }, t(key))),
      ),
    ),
    body,
  );
  clear(host).append(status, el("div", { class: "p-buttons" }, button), progress, table);

  /** Ohne Karte steht «text» da und dahinter «outcome»: bei Grafiken, bei Vorträgen und bei allem, was nicht ging. */
  const line = (item, card, text, outcome) => {
    const change = (year) => {
      const [old, now] = [item.card_before, card].map((one) => (one ? monthsInWords(one.fund_months[year]) : null));
      return old === null || old === now ? now : t("alle.statt", { neu: now, alt: old });
    };
    const isSame =
      card && item.card_before && YEARS.every((year) => monthsInWords(card.fund_months[year]) === monthsInWords(item.card_before.fund_months[year]));
    body.append(
      el(
        "tr",
        {},
        el("th", { scope: "row" }, `${item.code}/${item.number}`),
        card ? YEARS.map((year) => el("td", {}, change(year))) : el("td", { colspan: 2 }, text),
        el("td", {}, card ? t(item.card_before ? (isSame ? "alle.gleich" : "alle.neu") : "alle.erstes") : outcome),
      ),
    );
  };

  const run = async () => {
    button.disabled = true;
    clear(body);
    table.hidden = progress.hidden = false;
    let [done, left] = [0, 0]; // left: nicht gerechnet, bleibt in der Liste zuvorderst stehen
    try {
      const calibration = await calibrate({ signal: stop.signal });
      for (let page = await next(0); page.items.length; page = await next(left)) {
        for (const item of page.items) {
          status.textContent = t("alle.laeuft", { zahl: done + left + 1 });
          try {
            const before = item.kind === "proposal" ? null : await numbersToCompare(item); // vor dem Ablegen, sonst wäre es das neue
            const { card, result } = await resultOf(item.kind, item.input, { signal: stop.signal, onProgress: (share) => (progress.value = share) });
            await call("PUT", `/admin/results/${item.code}/${item.number}`, {
              model_fingerprint: result.model.fingerprint,
              basis: item.basis,
              calibration,
              card,
              result,
            });
            done += 1;
            if (card) line(item, card);
            else {
              const { numberChanges } = await checking();
              line(
                item,
                null,
                t(`alle.${item.kind}`),
                t(!before ? "alle.nicht_oeffentlich" : numberChanges(before, result).length ? "alle.neu" : "alle.gleich"),
              );
            }
          } catch (error) {
            // Nur dieser Vorschlag geht nicht. Alles andere, zum Beispiel keine Leitung oder eine neue Seite, hält an.
            if (!(error instanceof ResultError) && error.code !== "conflict") throw error;
            left += 1;
            line(item, null, error instanceof ResultError ? whyNot(t, error, known) : t("alle.geaendert"), t("alle.nicht"));
          }
        }
      }
      status.textContent = t(left ? "alle.teilweise" : "alle.fertig", { zahl: done, rest: left });
    } catch (error) {
      if (stop.signal.aborted) return;
      status.textContent = whyNot(t, error, known);
    } finally {
      progress.hidden = true;
      button.disabled = false;
    }
  };
  button.addEventListener("click", run);
  try {
    const { items, next: more } = await next(0);
    status.textContent = items.length
      ? t(more ? "alle.mehr" : items.length === 1 ? "alle.wartet_einer" : "alle.warten", { zahl: items.length })
      : t("alle.nichts");
    button.hidden = !items.length;
  } catch (error) {
    status.textContent = errorText(error);
  }
  return { stop: () => stop.abort() };
}
