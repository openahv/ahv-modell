// Die Karte eines Vorschlags, für Liste, Startseite und Profil dieselbe. Alle sind gleich gross und im selben Massstab. Reihenfolge und Zahlen kommen vom Server.

import { call } from "../api.js";
import { splitMarks } from "../arbeitsplatz/inhalt.js";
import { byline, clear, el, monthsInWords, payerScale, ready, whoPays } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { formatMonths } from "../zahlen.js";

const YEARS = ["2050", "2070"];
const LAST_YEAR = 2070; // bis dahin zeigen die Zahlen der Karte
const WAYS = ["constitution", "law", "ordinance"]; // vom höchsten Weg zum tiefsten

const known = (value) => typeof value === "number";

/** Fonds Ende 2050 und 2070 mit dem mittleren, tiefen und hohen Szenario. Fehlt eine Zahl, steht «nicht gerechnet». */
export function fundTable(t, card) {
  const number = (value) => (known(value) ? formatMonths(value) : t("karte.nicht"));
  return el(
    "table",
    { class: "v-fonds" },
    el("caption", {}, t("karte.fonds"), " ", el("span", { class: "p-hint" }, t("karte.fonds_hinweis"))),
    el(
      "thead",
      {},
      el(
        "tr",
        {},
        YEARS.map((year) => el("th", { scope: "col" }, t("karte.ende", { jahr: year }))),
      ),
    ),
    el(
      "tbody",
      {},
      el(
        "tr",
        {},
        YEARS.map((year) => {
          const value = card?.fund_months?.[year];
          return el("td", { class: "v-mitte" }, known(value) ? monthsInWords(value) : t("karte.nicht"));
        }),
      ),
      el(
        "tr",
        {},
        YEARS.map((year) => {
          const [low, high] = card?.fund_low_high?.[year] ?? [null, null];
          return el("td", { class: "p-hint" }, t("karte.tief_hoch", { tief: number(low), hoch: number(high) }));
        }),
      ),
    ),
  );
}

/** «ein Gesetz», «die Verfassung», mit dem Zusatz, wenn eine Rechtsfrage offen ist. */
export function legalText(t, path) {
  const way = WAYS.find((one) => path?.includes(one));
  const unclear = path?.includes("unclear");
  if (!way) return t(unclear ? "weg.unklar" : "karte.nicht");
  return unclear ? t("weg.mit_offen", { weg: t(`weg.${way}`) }) : t(`weg.${way}`);
}

/** Ab wann sich etwas ändert. Was erst nach 2070 beginnt, steht ausdrücklich da. */
export function startsText(t, card) {
  const { starts, latest_start: latest } = card ?? {};
  if (!known(starts)) return t("karte.nicht");
  if (starts > LAST_YEAR) return t("beginn.spaet", { jahr: starts });
  if (!known(latest) || latest === starts) return t("beginn.ab", { jahr: starts });
  return t(latest > LAST_YEAR ? "beginn.teil_spaet" : "beginn.stufen", { jahr: starts, letzte: latest });
}

/**
 * Die Zusammenfassungen dürfen Zahlen des Modells tragen. Gibt für jeden Vorschlag die Wörter mit den eingesetzten Zahlen.
 * @returns {Promise<(item: object) => unknown>}
 */
export async function summaryWords(items) {
  if (!items.some(({ summary }) => summary.includes("[["))) return (item) => item.summary;
  const [{ wordsOf }, say] = await Promise.all([import("../arbeitsplatz/teile.js"), textsOf("begruendung")]);
  return (item) => {
    // Ohne Zahl heisst ein Jahr «nie» nur, wenn das Ergebnis da ist und der ganze Vorschlag gemeint ist. Sonst «nicht gerechnet».
    const effects = splitMarks(item.summary)
      .filter((part) => part.run && !(item.card && ["alles", "ohne"].includes(part.run)))
      .map(({ run }) => ({ step: run, by_year: {} }));
    return wordsOf({ t: say, result: { placeholders: item.placeholders ?? {}, effects } }, item.summary);
  };
}

const isOlder = (card, today) => Boolean(today && card?.model && card.model.fingerprint !== today.fingerprint);

/** Womit die Karte gerechnet ist, falls nicht mit dem heutigen Modell. Eine neue Version braucht es dafür nicht. */
function olderText(t, { model }, today) {
  const values = { alt: model.version, neu: today.version };
  return t(model.version === today.version ? "karte.frueherer_stand" : "karte.anderes_modell", values);
}

/** Der gemeinsame Massstab der Balken über alle Karten. */
export function scaleOf(items) {
  const list = items.map((item) => item.card?.who_pays).filter(Boolean);
  return list.length ? payerScale(list) : [0, 0];
}

/**
 * @param {object} item Form PublicCard
 * @param {{ t: Function, scale: [number, number], words?: (item: object) => unknown, heading?: string, foot?: unknown, full?: boolean, today?: object }} more
 *   today: das heutige Modell. Rechnete die Karte mit einem anderen, steht es darauf
 *   full: false lässt weg, wofür es die Sätze aus vorschlaege-liste.yaml braucht. So macht es die Startseite, die nur eine Anfrage stellt
 */
export function cardOf(item, { t, scale, words = (one) => one.summary, heading = "h3", foot = null, full = true, today = null }) {
  const { author, card } = item;
  const name = author.handle ? el("a", { href: `/person/${author.handle}` }, author.name) : author.name;
  const speaks = () => (author.speaks_for ? t("absender.fuer", { name: author.speaks_for }) : t("absender.eigener_name"));
  return el(
    "li",
    { class: "p-card v-karte", dataset: { code: item.code } },
    el(heading, {}, el("a", { href: `/vorschlag/${item.code}` }, item.title)),
    full
      ? el("p", { class: "p-byline" }, t("karte.von"), " ", el("strong", {}, name), `, ${speaks()}. ${t("karte.nicht_von_uns")}`)
      : byline(author, { short: true }),
    full && author.headline ? el("p", { class: "p-hint" }, t("absender.eigene_angabe", { taetigkeit: author.headline })) : null,
    el("p", { class: "v-summary" }, words(item)),
    full ? fundTable(t, card) : compactFund(t, card),
    isOlder(card, today) ? el("p", { class: "p-hint v-andere" }, olderText(t, card, today)) : null,
    card?.who_pays ? el("div", { class: "v-slide" }, whoPays(card.who_pays, { scale })) : el("p", { class: "p-hint" }, t("karte.traeger_nicht")),
    full
      ? el(
          "dl",
          { class: "v-angaben" },
          el("div", {}, el("dt", {}, t("karte.braucht")), el("dd", {}, legalText(t, card?.legal_path))),
          el("div", {}, el("dt", {}, t("karte.beginn")), el("dd", {}, startsText(t, card))),
        )
      : null,
    full && item.more?.length
      ? el(
          "p",
          { class: "v-mehr p-hint" },
          t("karte.weitere"),
          " ",
          item.more.map((other, index) => [index ? ", " : "", el("a", { href: `/vorschlag/${other.code}` }, other.title)]),
        )
      : null,
    foot,
  );
}

// Die Startseite kennt nur die gemeinsamen Sätze. «t» braucht es nur, wenn eine Zahl fehlt.
function compactFund(t, card) {
  return YEARS.map((year) => {
    const value = card?.fund_months?.[year];
    return el("p", { class: "p-hint" }, `${year}: `, known(value) ? monthsInWords(value) : t("karte.nicht"));
  });
}

/**
 * Zeigt ausgeloste Vorschläge, alle gleich gross und im selben Massstab.
 * @param {HTMLElement} host
 * @param {{ count?: number, search?: string, lot?: number, patience?: number }} [options] patience: Millisekunden, danach bleibt der Platz leer
 * @returns {Promise<number>} wie viele neue Karten da sind. 0 heisst: keine oder kein Server. Dann bleibt stehen, was vorher dort stand
 */
export async function showCards(host, { count = 3, search = "", lot = null, patience = 3000 } = {}) {
  const shared = await ready();
  const query = new URLSearchParams({ kind: "proposal", ...(search ? { search } : {}), ...(lot ? { lot } : {}) });
  let items = [];
  let reference = null;
  try {
    ({ items, reference = null } = await call("GET", `/public/documents?${query}`, null, { patience }));
  } catch (error) {
    if (error.name !== "ApiError") throw error;
  }
  const shown = items.slice(0, count);
  if (!shown.length) return 0;
  const incomplete = shown.some(({ card }) => YEARS.some((year) => !known(card?.fund_months?.[year])) || !card?.who_pays);
  const today = reference?.model ?? null;
  const t = incomplete || shown.some(({ card }) => isOlder(card, today)) ? await textsOf("vorschlaege-liste") : shared;
  const words = await summaryWords(shown);
  const scale = scaleOf(shown);
  clear(host).append(
    el(
      "ul",
      { class: "kacheln" },
      shown.map((item) => cardOf(item, { t, scale, words, full: false, today })),
    ),
  );
  return shown.length;
}
