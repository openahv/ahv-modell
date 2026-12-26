// Der Vergleich /vergleich#K7M2QX,R4TW8H: zwei bis vier Vorschläge nebeneinander, davor das geltende Recht. Alle Zahlen für dieselben Jahre, so wie sie
// im Ergebnis oder auf der Karte stehen. Gerechnet wird hier nichts, ausser dem Unterschied der Rente und der Umrechnung in Monate.

import { formatSigned } from "../../format.js";
import { call } from "../api.js";
import { clear, el, fromStage, monthsInWords, notOurs, patiently, startPage } from "../bausteine.js";
import { textsOf } from "../texte.js";
import { formatMonths, monthsOf, OTHER_FROM, PAYERS, PERIODS } from "../zahlen.js";
import { talkLink } from "./arten.js";
import { legalText, startsText } from "./karten.js";
import { leverName, leversKnown, settingText } from "./worte.js";

const CHOSEN_KEY = "openahv.vergleich";
const CODE = /^[2-9A-HJKMNP-TV-Z]{6}$/;
const MOST = 4;
const YEARS = [2050, 2070];
const PENSION_YEAR = "2050";

const known = (value) => typeof value === "number";
// Was nicht zu den fünf Gruppen gehört, steht nur da, wenn es bei einem der Vorschläge auffällt. Bund und Kantone zahlen bei den zwei Töpfen auch neben der
// AHV, das zählt nicht zur Summe
const RARE = ["other", "outside_federal", "outside_cantons"];
const paidBy = (entry, payer) => (payer.startsWith("outside_") ? (entry.outside?.[payer.slice("outside_".length)] ?? 0) : entry[payer]);

function codesFromHash() {
  const parts = location.hash
    .slice(1)
    .split(/[,;]|%2C/i)
    .map((part) => part.trim().toUpperCase())
    .filter(Boolean);
  return [...new Set(parts)];
}

/** Stand des Fonds Ende eines Jahres in Monaten, oder null. */
function monthsAt(run, year) {
  const ratio = run?.yearly?.fund_ratio?.[year - run.years.from];
  return known(ratio) ? monthsOf(ratio) : null;
}

const pensionChange = (result) => {
  const both = result?.pension?.[PENSION_YEAR];
  return known(both?.with) && known(both?.without) ? both.with - both.without : null;
};

async function loadDocument(code) {
  if (!CODE.test(code)) return { code, problem: "vergleich.unbekannt" };
  try {
    const document = await call("GET", `/public/documents/${code}`);
    if (document.kind !== "proposal") return { code, problem: "vergleich.kein_vorschlag" };
    if (document.state === "hidden") return { code, problem: "vergleich.verborgen" };
    if (document.state !== "public") return { code, problem: "vergleich.zurueckgezogen" };
    return { code, document, card: document.result_now ? document.card_now : document.card, result: document.result_now ?? document.result };
  } catch (error) {
    if (error.code === "not_found" || error.code === "invalid") return { code, problem: "vergleich.unbekannt" };
    if (error.code === "gone") return { code, problem: "vergleich.geloescht" };
    throw error;
  }
}

async function loadAll(codes) {
  const [list, entries, levers, leverWords] = await Promise.all([
    call("GET", "/public/documents?kind=proposal"),
    Promise.all(codes.slice(0, MOST).map(loadDocument)),
    leversKnown().catch(() => null),
    textsOf("vorschlaege"),
  ]);
  return { law: list.reference ?? null, entries, levers, leverWords };
}

function show({ t, place }) {
  const host = el("div", {});
  place.append(host);

  const go = (codes) => {
    location.hash = `#${codes.join(",")}`;
  };

  const monthsText = (value) => (known(value) ? monthsInWords(value) : t("karte.nicht"));
  const number = (value) => (known(value) ? formatMonths(value) : t("karte.nicht"));
  const fundCell = (middle, low, high) => [
    el("strong", {}, monthsText(middle)),
    el("span", { class: "p-hint v-zeile" }, t("karte.tief_hoch", { tief: number(low), hoch: number(high) })),
  ];

  function payerCell(values, scale) {
    return PERIODS.map((period, index) => {
      const value = values?.[period];
      const bar = el("span", { class: `p-bar${index ? " p-later" : ""}`, "aria-hidden": "true" });
      if (known(value)) {
        const [low, high] = scale;
        const at = (one) => ((one - low) / (high - low || 1)) * 100;
        const zero = el("u", {});
        zero.style.left = `${at(0)}%`;
        bar.append(zero);
        if (Math.abs(value) >= OTHER_FROM) {
          const length = el("i", { class: value < 0 ? "p-less" : null });
          length.style.left = `${at(Math.min(0, value))}%`;
          length.style.width = `${Math.max(0.8, Math.abs(at(value) - at(0)))}%`;
          bar.prepend(length);
        }
      }
      return el(
        "span",
        { class: "v-zeit" },
        el("span", { class: "p-hint" }, t(`traeger.${period}`)),
        " ",
        el("span", { class: "p-number" }, known(value) ? formatSigned(value, 1) : t("karte.nicht")),
        bar,
      );
    });
  }

  function together(shown, levers, leverWords) {
    if (!levers || shown.length < 2) return null;
    const changed = shown.map(
      (entry) => new Set(Object.keys(entry.document.content.settings.values).filter((id) => levers.levers[id]?.measure === true)),
    );
    const all = [...new Set(changed.flatMap((set) => [...set]))];
    const shared = all.filter((id) => changed.every((set) => set.has(id)));
    const rest = all.filter((id) => !shared.includes(id));
    // Ändern alle denselben Regler, steckt der Unterschied im Wert, zum Beispiel 66 gegen 67
    const values = (id) => {
      const texts = shown.map((entry) => settingText(leverWords, levers, id, entry.document.content.settings.values[id]));
      if (new Set(texts).size === 1) return texts[0];
      return shown.map((entry, index) => `${texts[index]} («${entry.document.title}»)`).join(", ");
    };
    const names = (id) =>
      shown
        .filter((_, index) => changed[index].has(id))
        .map((entry) => `«${entry.document.title}»`)
        .join(", ");
    return el(
      "section",
      { class: "v-gemeinsam" },
      el("h2", {}, t("gemeinsam.titel")),
      el("h3", {}, t("gemeinsam.alle")),
      shared.length
        ? el(
            "ul",
            {},
            shared.map((id) => el("li", {}, el("strong", {}, leverName(levers, id)), ": ", values(id))),
          )
        : el("p", {}, t("gemeinsam.keine")),
      el("h3", {}, t("gemeinsam.einzelne")),
      rest.length
        ? el(
            "ul",
            {},
            rest.map((id) => el("li", {}, el("strong", {}, leverName(levers, id)), ": ", names(id))),
          )
        : el("p", {}, t("gemeinsam.keine")),
      el("p", { class: "p-hint" }, t("gemeinsam.hinweis")),
    );
  }

  /** Ist eine Spalte mit einem anderen Stand des Modells gerechnet als das geltende Recht daneben? */
  const isFromOther = (law, { document, result }) => {
    const model = document.same_with ?? result?.model;
    return Boolean(model && law?.model && model.fingerprint !== law.model.fingerprint);
  };

  function table(law, shown) {
    const whoPays = [law?.who_pays, ...shown.map((entry) => entry.result?.who_pays)].filter(Boolean);
    const values = whoPays.flatMap((data) => PERIODS.flatMap((period) => [...PAYERS, ...RARE].map((payer) => paidBy(data[period], payer))));
    const scale = [Math.min(0, ...values), Math.max(0, ...values)];
    const row = (label, lawCell, cell) =>
      el(
        "tr",
        {},
        el("th", { scope: "row" }, label),
        el("td", {}, lawCell),
        shown.map((entry) => el("td", {}, cell(entry))),
      );
    const group = (label, hint) =>
      el(
        "tr",
        { class: "v-gruppe" },
        el("th", { scope: "colgroup", colspan: shown.length + 2 }, el("span", {}, label, hint ? el("span", { class: "p-hint" }, ` ${hint}`) : null)),
      );
    const marker = (entry) => {
      if (!isFromOther(law, entry)) return null;
      const model = entry.document.same_with ?? entry.result.model;
      const key = model.version === law.model.version ? "vergleich.frueherer_stand" : "vergleich.andere_fassung";
      return el("span", { class: "v-andere" }, t(key, { version: model.version, heute: law.model.version }));
    };
    const head = el(
      "tr",
      {},
      el("th", { scope: "col" }, t("vergleich.frage")),
      el("th", { scope: "col" }, t("recht.titel"), law?.model ? el("span", { class: "p-hint v-zeile" }, t("vergleich.modell", law.model)) : null),
      shown.map((entry) => {
        const { title, author } = entry.document;
        return el(
          "th",
          { scope: "col" },
          el("a", { href: `/vorschlag/${entry.code}` }, title),
          el("span", { class: "p-hint v-zeile" }, notOurs(author.name)),
          marker(entry),
          el(
            "button",
            {
              type: "button",
              class: "knopf-leise p-small",
              "aria-label": t("vergleich.entfernen_welchen", { titel: title }),
              onclick: () => go(codesFromHash().filter((code) => code !== entry.code)),
            },
            t("vergleich.entfernen"),
          ),
        );
      }),
    );
    const rare = RARE.filter((payer) => PERIODS.some((period) => whoPays.some((data) => Math.abs(paidBy(data[period], payer)) >= OTHER_FROM)));
    const pick = (data, payer) => data && Object.fromEntries(PERIODS.map((period) => [period, paidBy(data[period], payer)]));
    const body = [
      group(t("karte.fonds"), t("karte.fonds_hinweis")),
      YEARS.map((year) =>
        row(t("karte.ende", { jahr: year }), fundCell(law?.fund_months?.[year], ...(law?.fund_low_high?.[year] ?? [null, null])), (entry) => {
          const runs = entry.result?.runs;
          return fundCell(monthsAt(runs?.base, year), monthsAt(runs?.low, year), monthsAt(runs?.high, year));
        }),
      ),
      group(t("traeger.titel"), t("traeger.einheit")),
      [...PAYERS, ...rare].map((payer) =>
        row(t(`traeger.${payer}`), payerCell(pick(law?.who_pays, payer), scale), (entry) => payerCell(pick(entry.result?.who_pays, payer), scale)),
      ),
      group(t("vergleich.weiter")),
      row(t("vergleich.rente"), t("vergleich.massstab"), (entry) => {
        const change = pensionChange(entry.result);
        if (change === null) return t("karte.nicht");
        if (Math.round(change) === 0) return t("vergleich.gleich");
        return t("vergleich.franken", { zahl: formatSigned(change, 0) });
      }),
      row(t("karte.beginn"), t("vergleich.heute"), (entry) => startsText(t, entry.card)),
      row(t("karte.braucht"), t("vergleich.nichts_noetig"), (entry) => legalText(t, entry.card?.legal_path)),
      row(t("vergleich.spricht"), t("vergleich.niemand"), ({ document }) =>
        document.author.speaks_for ? t("absender.fuer", { name: document.author.speaks_for }) : t("absender.eigener_name"),
      ),
    ];
    // Auf dem Handy rollt nur die Tabelle, die erste Spalte bleibt stehen.
    return el(
      "div",
      { class: "v-rollen", tabindex: 0, role: "region", "aria-label": t("vergleich.tabelle") },
      el(
        "table",
        { class: "v-vergleich" },
        el("caption", { class: "nur-vorlesen" }, t("vergleich.tabelle")),
        el("thead", {}, head),
        el("tbody", {}, body),
      ),
    );
  }

  function view({ law, entries, levers, leverWords }) {
    const shown = entries.filter((entry) => entry.document);
    const add = el("a", { href: "/vorschlaege", class: "knopf-leise p-small" }, t("vergleich.dazu"));
    add.addEventListener("click", () => sessionStorage.setItem(CHOSEN_KEY, shown.map((entry) => entry.code).join(",")));
    const computed = shown.filter((entry) => entry.result).map((entry) => entry.document);
    const talk = computed.length && fromStage(3) ? el("a", { href: talkLink(computed), class: "knopf-leise p-small" }, t("vergleich.vortrag")) : null;
    return el(
      "div",
      {},
      entries
        .filter((entry) => entry.problem)
        .map((entry) =>
          el(
            "p",
            { class: "hinweis" },
            t(entry.problem, { code: entry.code }),
            " ",
            el(
              "button",
              { type: "button", class: "p-link", onclick: () => go(codesFromHash().filter((code) => code !== entry.code)) },
              t("vergleich.entfernen"),
            ),
          ),
        ),
      codesFromHash().length > MOST ? el("p", { class: "hinweis" }, t("vergleich.hoechstens")) : null,
      shown.length < 2 ? el("p", { class: "hinweis" }, t("vergleich.zu_wenig")) : null,
      el("p", { class: "p-buttons" }, add, talk),
      shown.length
        ? [
            shown.some((entry) => isFromOther(law, entry))
              ? el("p", { class: "hinweis" }, t("vergleich.gemischt"))
              : el("p", { class: "p-hint" }, t("vergleich.gleiches_modell")),
            el("p", { class: "p-hint v-schieben" }, t("vergleich.schieben")),
            table(law, shown),
            together(shown, levers, leverWords),
            el("p", { class: "p-hint" }, t("vergleich.grenzen")),
          ]
        : null,
    );
  }

  function draw() {
    const codes = codesFromHash();
    if (!codes.length) {
      clear(host).append(
        el("p", { class: "hinweis" }, t("vergleich.zu_wenig")),
        el("p", {}, el("a", { href: "/vorschlaege", class: "knopf-leise p-small" }, t("vergleich.dazu"))),
      );
      return;
    }
    patiently(host, () => loadAll(codes), view);
  }

  addEventListener("hashchange", draw);
  draw();
}

const page = await startPage("vorschlaege-liste");
if (page) show(page);
