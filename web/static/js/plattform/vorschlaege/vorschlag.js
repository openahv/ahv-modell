// Die Seite eines Vorschlags (/vorschlag/K7M2QX und …/2). Zuerst vier Antworten, dann die Tiefe. geteilt.js zeigt damit auch den Entwurf hinter einem
// geheimen Link. Weiss rechnet OpenAHV, sandfarben schreibt die Person. Gerechnet wird hier nichts.

import { call } from "../api.js";
import { byline, copyText, el, fromStage, patiently, payerScale, startPage, whoPays } from "../bausteine.js";
import { loadData } from "../daten.js";
import { currentModel } from "../modell.js";
import { textsOf } from "../texte.js";
import { formatDay, monthsOf, PAYERS, PERIODS } from "../zahlen.js";
import { formatNumber, formatSigned } from "../../format.js";
import { ANSWER_YEARS, fourAnswers, fundMonths, lateNote, monthsText, payersText } from "./antworten.js";
import { talkLink } from "./arten.js";
import { shorten } from "./kuerzen.js";
import { openShare } from "./teilen.js";
import { trendPicture } from "./verlauf-bild.js";
import { calculatorAddress } from "./weiteradresse.js";
import { leversKnown, settingWords } from "./worte.js";

const TABLE_YEARS = [2030, 2040, 2050, 2070];
const RUNS = ["low", "base", "high"];

const longDay = (time) =>
  new Intl.DateTimeFormat("de-CH", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Zurich" }).format(new Date(time));
const addressOf = (code, number) => `${location.origin}/vorschlag/${code}${number ? `/${number}` : ""}`;
const spotOf = (doc) => `vorschlag:${doc.code}${doc.edition ? `/${doc.edition}` : ""}`;

async function report(doc) {
  const { openHelp } = await import("../hilfe/fenster.js"); // lädt erst, wenn es jemand braucht
  // Einen Entwurf findet das Team nur mit dem geheimen Schlüssel. Er geht als eigene Angabe mit und steht nie in der Stelle, denn die bleibt gespeichert.
  if (doc.state === "shared_draft") openHelp("report", `entwurf:${doc.code}`, { shareToken: doc.share_token });
  else openHelp("report", spotOf(doc));
}
const reportLink = (ctx, doc) => el("button", { type: "button", class: "p-link v-screen", onclick: () => report(doc) }, ctx.t("vorschlag.melden"));

const section = (title, ...body) => el("section", { class: "v-section" }, el("h2", {}, title), body);
const table = (caption, head, rows) =>
  el(
    "div",
    { class: "v-scroll" },
    el(
      "table",
      {},
      el("caption", {}, caption),
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          head.map((text) => el("th", { scope: "col" }, text)),
        ),
      ),
      el(
        "tbody",
        {},
        rows.map(([name, ...values]) =>
          el(
            "tr",
            {},
            el("th", { scope: "row" }, name),
            values.map((value) => el("td", {}, value)),
          ),
        ),
      ),
    ),
  );

// ---- Einzelheiten ----------------------------------------------------------------------------------------------------------------------------

function details(ctx, result) {
  const { t } = ctx;
  const cell = (value) => monthsText(t, value);
  const without = (year, run = "base") => fundMonths(result, year, run, { law: true });
  const difference = (year) => {
    const [mine, law] = [fundMonths(result, year), without(year)];
    return mine === null || law === null ? t("vorschlag.nicht_gerechnet") : t("vorschlag.monate", { zahl: formatSigned(mine - law, 1) });
  };
  const fund = section(
    t("fonds.titel"),
    table(
      t("fonds.tabelle"),
      [t("spalte.jahr"), t("verlaufsbild.mit"), t("verlaufsbild.ohne"), t("fonds.unterschied")],
      TABLE_YEARS.map((year) => [year, cell(fundMonths(result, year)), cell(without(year)), difference(year)]),
    ),
    el("p", { class: "klein" }, t("fonds.gerundet")),
  );
  const sure = section(
    t("sicher.titel"),
    el("p", {}, t("sicher.satz")),
    ANSWER_YEARS.map((year) =>
      table(
        t("sicher.tabelle", { jahr: year }),
        [t("sicher.bevoelkerung"), t("verlaufsbild.mit"), t("verlaufsbild.ohne")],
        RUNS.map((run) => [t(`sicher.${run}`), cell(fundMonths(result, year, run)), cell(without(year, run))]),
      ),
    ),
  );
  const pays = section(
    t("last.titel"),
    result?.who_pays
      ? el("div", { class: "v-slide" }, whoPays(result.who_pays, { sum: true, large: true }))
      : el("p", {}, t("vorschlag.nicht_gerechnet")),
    el("p", {}, t("last.weitergabe")),
    el("p", {}, t("last.rentenalter")),
  );
  const pension = result?.pension?.["2050"];
  const money = (value) =>
    value === null || value === undefined ? t("vorschlag.nicht_gerechnet") : t("rente.franken", { zahl: formatNumber(value) });
  const rent = section(
    t("rente.titel"),
    table(
      t("rente.tabelle"),
      [t("rente.jahr"), t("verlaufsbild.mit"), t("verlaufsbild.ohne")],
      [["2050", money(pension?.with), money(pension?.without)]],
    ),
    el("p", { class: "klein" }, t("rente.hinweis")),
  );
  return [fund, sure, pays, rent];
}

// ---- Was genau ändert sich? -------------------------------------------------------------------------------------------------------------------

/** Monate, die eine Massnahme allein bringt. by_year steht in Prozentpunkten einer Jahresausgabe. */
const aloneMonths = (effect, year) => {
  const value = effect?.by_year[year];
  return value === null || value === undefined ? null : monthsOf(value);
};
const aloneText = (t, value) => (value === null ? t("vorschlag.nicht_gerechnet") : t("vorschlag.monate", { zahl: formatSigned(value, 1) }));

function wordsFor(ctx, content, ids) {
  return settingWords(ctx.t2, ctx.known, ctx.uncertain, content.settings.values, ids).filter(({ measure }) => measure);
}

function measureCard(ctx, content, { title, ids, effect }) {
  const { t } = ctx;
  const settings = wordsFor(ctx, content, ids);
  const values = ANSWER_YEARS.map((year) => aloneMonths(effect, year));
  const none = values.every((value) => value !== null && Math.abs(value) < 0.05);
  const entry = (label, ...text) => el("div", {}, el("dt", {}, label), el("dd", {}, text));
  const legal = effect?.legal;
  return el(
    "article",
    { class: "v-measure" },
    el("h3", {}, title),
    el(
      "dl",
      {},
      settings.map(({ name, next, now }) =>
        entry(name, next, now === null ? null : el("span", { class: "klein" }, ` ${t("massnahme.heute", { wert: now })}`)),
      ),
      entry(
        t("massnahme.weg"),
        legal
          ? [
              t(`wegkurz.${legal.path}`),
              legal.articles.length ? `: ${legal.articles.join(" · ")}` : "",
              legal.unclear ? ` ${t("brauchtes.offen")}` : "",
            ]
          : t("vorschlag.nicht_gerechnet"),
      ),
      none
        ? entry(t("massnahme.wirkung"), t("massnahme.keine_wirkung"))
        : ANSWER_YEARS.map((year, index) => entry(t("massnahme.allein", { jahr: year }), aloneText(t, values[index]))),
    ),
  );
}

const PRINT_LINES = 42; // so viele Zeilen Massnahmen haben mit dem Rest auf zwei Seiten Platz

function changes(ctx, content, result) {
  const { t, known } = ctx;
  const effects = new Map((result?.effects ?? []).map((effect) => [effect.step, effect]));
  const used = new Set(content.steps.flatMap((step) => step.levers));
  const rest = Object.keys(content.settings.values).filter((id) => !used.has(id) && known.levers[id]?.measure === true);
  const cards = content.steps.map((step) =>
    measureCard(ctx, content, { title: step.title || t("massnahme.ohne_titel"), ids: step.levers, effect: effects.get(step.id) ?? null }),
  );
  if (rest.length) cards.push(measureCard(ctx, content, { title: t("massnahme.weitere"), ids: rest, effect: effects.get("other") ?? null }));
  const together = effects.get("together");
  const own = settingWords(ctx.t2, known, ctx.uncertain, content.settings.values).filter(({ measure }) => !measure);
  // Passen die Massnahmen nicht auf zwei Seiten, fallen sie im Druck ganz weg, nie nur ein Teil.
  const lines = [...content.steps.map((step) => step.levers), ...(rest.length ? [rest] : [])].reduce((sum, ids) => sum + 4 + ids.length, 0);
  const tooLong = lines + (own.length ? own.length + 5 : 0) > PRINT_LINES; // eigene Annahmen stehen mit Titel und Satz auch da
  return [
    tooLong ? el("p", { class: "nur-druck" }, t("druck.massnahmen", { zahl: cards.length })) : null,
    el(
      "section",
      { class: `v-section${tooLong ? " v-screen" : ""}` },
      el("h2", {}, t("massnahme.titel")),
      cards.length ? cards : el("p", {}, t("massnahme.keine")),
      together
        ? el(
            "article",
            { class: "v-measure" },
            el("h3", {}, t("massnahme.zusammen")),
            el("p", {}, t("massnahme.zusammen_satz")),
            el(
              "dl",
              {},
              ANSWER_YEARS.map((year) =>
                el("div", {}, el("dt", {}, t("massnahme.jahr", { jahr: year })), el("dd", {}, aloneText(t, aloneMonths(together, year)))),
              ),
            ),
          )
        : null,
      lateNote(t, content, known),
    ),
    own.length
      ? section(
          t("annahmen.titel"),
          el("p", {}, t("annahmen.satz")),
          el(
            "ul",
            {},
            own.map(({ name, next, now }) =>
              el("li", {}, el("strong", {}, `${name}: `), next, now === null ? null : t("annahmen.statt", { heute: now })),
            ),
          ),
          ANSWER_YEARS.map((year) => el("p", {}, t("annahmen.mit", { jahr: year, satz: monthsText(t, fundMonths(result, year, "own")) }))),
        )
      : null,
  ];
}

// ---- Begründung, Stellungnahme, Person ------------------------------------------------------------------------------------------------------

/** Womit die Person anders rechnet als der Bund: «Einwanderungen pro Jahr: 130’000 statt 165’000.» */
const ownWords = ({ t2, known, uncertain }, content) =>
  settingWords(t2, known, uncertain, content.settings.values)
    .filter(({ measure }) => !measure)
    .map(({ name, next, now }) => (now === null ? `${name}: ${next}.` : t2("regler.statt", { name, neu: next, heute: now })))
    .join(" ") || null;

function reasoning(ctx, doc) {
  const { t, known, t2, uncertain } = ctx;
  const host = el("div", { "aria-busy": "true" });
  const describe = (step) =>
    settingWords(t2, known, uncertain, doc.content.settings.values, step.levers)
      .filter(({ measure }) => measure)
      .map(({ name, next }) => `${name}: ${next}`)
      .join(". ") || null;
  // Die Begründung ist der schwerste Teil und steht weit unten. Sie kommt, sobald die vier Antworten da sind.
  const draw = async () => {
    const { showReasoning } = await import("../arbeitsplatz/bild.js");
    await showReasoning(host, doc.content, doc.result ?? null, {
      view: "picture",
      title: "",
      author: doc.author.name,
      report: () => report(doc),
      describeOwn: () => ownWords(ctx, doc.content),
      describe,
      level: 3,
    });
  };
  draw().then(
    () => host.removeAttribute("aria-busy"),
    (error) => {
      host.removeAttribute("aria-busy");
      host.replaceChildren(el("p", { role: "alert" }, t("begruendung.fehlt")));
      console.error(error);
    },
  );
  return el(
    "section",
    { class: "v-section v-screen" },
    el("h2", {}, t("begruendung.titel")),
    el("p", { class: "klein" }, doc.author.name ? t("begruendung.farben", { name: doc.author.name }) : t("begruendung.farben_ohne")),
    host,
  );
}

const statement = (ctx, { statement: given }) =>
  given
    ? el(
        "section",
        { class: "v-section" },
        el("h2", {}, ctx.t("stellungnahme.titel", { name: given.by })),
        el("div", { class: "p-voice" }, el("p", { class: "v-pre" }, given.text)),
      )
    : null;

function interestList(ctx, interests) {
  const list = el("ul", {});
  // Die Worte dazu gehören dem Konto und kommen nach, denn das steht weit unten
  import("../konten/interessen.js").then(({ interestInWords }) => {
    list.append(
      ...interests.map((entry) => el("li", {}, el("strong", {}, `${ctx.konten(`gruppe.${entry.group}`)}: `), interestInWords(ctx.konten, entry))),
    );
  }, console.error);
  return list;
}

const person = (ctx, doc) =>
  el(
    "section",
    { class: "v-section v-screen" },
    el("h2", {}, ctx.t("vonwem.titel")),
    byline(doc.author),
    el("p", { class: "klein" }, ctx.t("vonwem.bestaetigt")),
    el("h3", {}, ctx.t("vonwem.interessen")),
    !doc.interests
      ? el("p", {}, ctx.t("vonwem.offen"))
      : doc.interests.length
        ? interestList(ctx, doc.interests)
        : el("p", {}, ctx.t("vonwem.keine")),
  );

// ---- Zitieren, CSV, Fassungen ------------------------------------------------------------------------------------------------------------------

function citation(ctx, doc) {
  const { t } = ctx;
  const model = doc.result?.model;
  return t(model ? "zitat.text" : "zitat.ohne", {
    name: doc.author.name,
    jahr: doc.published_at ? longDay(doc.published_at).slice(-4) : "",
    titel: doc.title,
    nummer: doc.edition,
    datum: doc.published_at ? longDay(doc.published_at) : "",
    modell: model?.version,
    stand: model?.commit.slice(0, 7),
    adresse: addressOf(doc.code, doc.edition),
  });
}

// Eine Zelle mit Text der Person steht in Anführungszeichen, sonst machte ein Strichpunkt daraus zwei Zellen, die zweite vielleicht eine Formel.
const quoted = (text) => `"${String(text).replaceAll('"', '""').replaceAll(/\s+/g, " ")}"`;

/** Alle Jahre und «Wer zahlt?», nichts gerundet. */
export function csvText(ctx, doc) {
  const { t } = ctx;
  const { result } = doc;
  const { from, to } = result.runs.base.years;
  const number = (value) => (value === null || value === undefined ? t("vorschlag.nicht_gerechnet") : String(value));
  const columns = [
    ...RUNS.map((run) => [`ohne_${t(`sicher.${run}`)}`, (year) => fundMonths(result, year, run, { law: true })]),
    ...RUNS.map((run) => [`mit_${t(`sicher.${run}`)}`, (year) => fundMonths(result, year, run)]),
    ...(result.runs.own ? [["mit_eigenen_Annahmen", (year) => fundMonths(result, year, "own")]] : []),
  ];
  const lines = [
    quoted(t("csv.kopf", { name: doc.author.name, titel: doc.title })),
    quoted(
      t("csv.stand", {
        modell: result.model.version,
        stand: result.model.commit.slice(0, 7),
        daten: formatDay(result.model.data_as_of),
        adresse: addressOf(doc.code, doc.edition),
      }),
    ),
    quoted(t("csv.fonds")),
    ["jahr", ...columns.map(([name]) => name)].join(";"),
    ...Array.from({ length: to - from + 1 }, (_, index) => [from + index, ...columns.map(([, read]) => number(read(from + index)))].join(";")),
    "",
    quoted(t("csv.zahlt")),
    ["gruppe", ...PERIODS.map((period) => t(`traeger.${period}`))].join(";"),
    ...[...PAYERS, "other"].map((name) => [t(`traeger.${name}`), ...PERIODS.map((period) => number(result.who_pays[period][name]))].join(";")),
    ...["federal", "cantons"]
      .filter(() => result.who_pays[PERIODS[0]].outside)
      .map((name) => [quoted(t(`traeger.outside_${name}`)), ...PERIODS.map((period) => number(result.who_pays[period].outside?.[name]))].join(";")),
  ];
  return `\uFEFF${lines.join("\r\n")}\r\n`; // die Kennung am Anfang, sonst zeigt Excel die Umlaute falsch
}

function download(ctx, doc) {
  const url = URL.createObjectURL(new Blob([csvText(ctx, doc)], { type: "text/csv;charset=utf-8" }));
  const link = el("a", { href: url, download: `openahv-${doc.code}-${doc.edition}.csv`, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL?.(url), 10_000);
}

// «Was ist neu?»: lädt erst jetzt die Fassung davor und die Teile zum Vergleichen.
function whatIsNew(ctx, doc, before) {
  const { t, known, uncertain } = ctx;
  const host = el("div", {});
  const button = el(
    "button",
    { type: "button", class: "knopf-leise p-small", "aria-expanded": "false" },
    t("fassungen.neu_knopf", { nummer: before }),
  );
  button.addEventListener("click", () => {
    button.setAttribute("aria-expanded", "true");
    patiently(
      host,
      async () => {
        const [{ showChanges }, names, texts, old] = await Promise.all([
          import("./freigabe.js"),
          textsOf("arbeitsplatz"),
          textsOf("vorschlaege"),
          call("GET", `/public/documents/${encodeURIComponent(doc.code)}?edition=${before}`),
        ]);
        return { showChanges, names, texts, old };
      },
      ({ showChanges, names, texts, old }) =>
        old.content
          ? [el("h3", {}, texts("unterschied.titel", { nummer: before })), showChanges({ t: texts, name: names, known, uncertain }, old, doc)]
          : el("p", {}, t("fassungen.davor_weg")),
    );
  });
  return [button, host];
}

function cite(ctx, doc) {
  const { t } = ctx;
  const isDraft = doc.state === "shared_draft";
  const text = isDraft ? null : citation(ctx, doc);
  const before = doc.editions?.find(({ number }) => number < doc.edition)?.number;
  return el(
    "section",
    { class: "v-section v-screen" },
    el("h2", {}, t("zitat.titel")),
    el("p", { class: "v-quote" }, text),
    el(
      "div",
      { class: "p-buttons" },
      el("button", { type: "button", class: "knopf-leise", onclick: () => copyText(text, t("zitat.kopiert")) }, t("zitat.kopieren")),
      el("button", { type: "button", class: "knopf-leise", onclick: () => window.print() }, t("vorschlag.drucken")),
      doc.result ? el("button", { type: "button", class: "knopf-leise", onclick: () => download(ctx, doc) }, t("csv.knopf")) : null,
    ),
    el("h3", {}, t("fassungen.titel")),
    el(
      "ul",
      {},
      doc.editions.map(({ number, state, published_at, change_note }) =>
        el(
          "li",
          {},
          number === doc.edition
            ? el("strong", {}, t("fassungen.diese", { nummer: number }))
            : el("a", { href: `/vorschlag/${doc.code}/${number}` }, t("fassungen.eine", { nummer: number })),
          `, ${longDay(published_at)}`,
          state === "withdrawn" ? `, ${t("fassungen.zurueckgezogen")}` : "",
          change_note ? `. ${t("fassungen.was_neu", { text: change_note })}` : "",
        ),
      ),
    ),
    before ? whatIsNew(ctx, doc, before) : null,
    el(
      "p",
      { class: "klein" },
      t("vorschlag.lizenz"),
      " ",
      doc.result
        ? t("vorschlag.stand", {
            daten: formatDay(doc.result.model.data_as_of),
            tag: formatDay(doc.result.computed_at),
            modell: doc.result.model.version,
            stand: doc.result.model.commit.slice(0, 7),
          })
        : t("vorschlag.nicht_gerechnet"),
      doc.same_with && doc.same_with.version !== doc.result.model.version ? ` ${t("vorschlag.stand_gleich", { modell: doc.same_with.version })}` : "",
    ),
  );
}

// ---- Heutiges Modell ---------------------------------------------------------------------------------------------------------------------------

function comparison(ctx, doc) {
  const { t } = ctx;
  if (!doc.result_now) return null;
  const list = [doc.result, doc.result_now];
  const scale = list.every((one) => one?.who_pays)
    ? payerScale(
        list.map((one) => one.who_pays),
        { sum: true },
      )
    : undefined;
  const column = (result, key) =>
    el(
      "div",
      { class: "v-column" },
      el("h3", {}, t(key, { modell: result?.model.version ?? "" })),
      ANSWER_YEARS.map((year) => el("p", {}, t("heute.fonds", { jahr: year, satz: monthsText(t, fundMonths(result, year)) }))),
      result?.who_pays
        ? [
            el("div", { class: "v-slide" }, whoPays(result.who_pays, { sum: true, scale })),
            PERIODS.map((period) => el("p", { class: "klein" }, `${t(`traeger.${period}`)}: ${payersText(t, result.who_pays[period])}`)),
          ]
        : el("p", {}, t("vorschlag.nicht_gerechnet")),
    );
  return el(
    "section",
    { class: "v-section v-screen" },
    el("h2", {}, t("heute.titel")),
    el("p", {}, t("heute.satz")),
    el("div", { class: "v-columns" }, column(doc.result, "heute.freigabe"), column(doc.result_now, "heute.jetzt")),
  );
}

// ---- Die ganze Seite --------------------------------------------------------------------------------------------------------------------------

const band = (text, ...more) => el("div", { class: "hinweis wichtig v-band", role: "note" }, el("p", {}, text, more));

function head(ctx, doc) {
  const { t } = ctx;
  const { author } = doc;
  if (!author.name) return el("p", { class: "v-from" }, `${t("teilen.beschreibung", { name: t("vorschlag.ohne_name") })}`);
  const name = author.handle ? el("a", { href: `/person/${author.handle}` }, author.name) : author.name;
  const speaks = author.speaks_for ? t("absender.fuer", { name: author.speaks_for }) : t("absender.eigener_name");
  return el("p", { class: "v-from" }, t("vorschlag.von"), " ", el("strong", {}, name), `, ${speaks}. ${t("vorschlag.nicht_von_uns")}`);
}

function bands(ctx, doc) {
  const { t } = ctx;
  return [
    doc.state === "withdrawn" ? band(t("zustand.zurueckgezogen", { datum: longDay(doc.state_since) })) : null,
    doc.state === "shared_draft" ? band(t("zustand.entwurf")) : null,
    doc.newest
      ? band(t("zustand.neuer"), " ", el("a", { href: `/vorschlag/${doc.code}/${doc.newest}` }, t("zustand.neuer_link", { nummer: doc.newest })))
      : null,
    doc.corrected_at ? band(t("zustand.berichtigt", { datum: longDay(doc.corrected_at) })) : null,
    doc.result_now ? band(t("zustand.modell_neu")) : null,
    // Das Modell ist neu, und dieser Vorschlag ist damit noch nicht gerechnet. Zurückgezogenes rechnet niemand mehr nach
    doc.state === "public" && doc.result && !doc.result_now && !doc.same_with && ctx.today && doc.result.model.fingerprint !== ctx.today.fingerprint
      ? band(t("zustand.modell_alt"))
      : null,
  ];
}

/** Zeigt ein PublicDocument mit Inhalt. Setzt Titel, Reiter und gibt die Knoten für den Platz zurück. */
export function proposalView(ctx, doc) {
  const { t } = ctx;
  const { content, result = null } = doc;
  const isDraft = doc.state === "shared_draft";
  const heading = document.querySelector("main h1");
  document.querySelector("main .v-from")?.remove();
  document.querySelector("main .v-back")?.remove();
  document.querySelector("main h1 + .v-more")?.remove();
  heading.textContent = doc.title;
  shorten(heading, [t("kurz.mehr"), t("kurz.titel")], (button) => heading.after(button));
  heading.before(head(ctx, doc));
  const name = doc.author.name || t("vorschlag.ohne_name"); // hinter einem geheimen Link, nachdem die Person ihre Einwilligung widerrufen hat
  document.title = t("vorschlag.reiter", { name, titel: doc.title });
  const url = addressOf(doc.code, doc.edition);
  // Das Ergebnis geht bis 2130, das Bild zeigt bei jedem Vorschlag dieselben Jahre wie die vier Antworten. Die späteren stehen in der Tabelle zum Laden.
  const years = result && { from: result.runs.base.years.from, to: ANSWER_YEARS.at(-1) };
  const months = (run, law) => Array.from({ length: years.to - years.from + 1 }, (_, index) => fundMonths(result, years.from + index, run, { law }));
  const model = result?.model;
  return [
    bands(ctx, doc),
    el(
      "div",
      { class: "v-top" },
      el(
        "div",
        {},
        fourAnswers({ t, words: ctx.words }, { summary: doc.summary, content, result, known: ctx.known }),
        el("p", { class: "v-check" }, t("vorschlag.pruefung")),
        el(
          "div",
          { class: "p-buttons" },
          el("a", { class: "knopf", href: calculatorAddress(ctx.known, content, isDraft ? null : `${doc.code}/${doc.edition}`) }, t("knopf.rechner")),
          isDraft ? null : el("a", { class: "knopf-leise", href: `/vergleich#${doc.code}` }, t("knopf.vergleich")),
          doc.state === "public" && doc.result && fromStage(3) ? el("a", { class: "knopf-leise", href: talkLink([doc]) }, t("knopf.vortrag")) : null,
          isDraft
            ? null
            : el("button", { type: "button", class: "knopf-leise", onclick: () => openShare(t, { name, title: doc.title, url }) }, t("knopf.teilen")),
        ),
      ),
      result ? trendPicture(t, years, months("base", false), months("base", true)) : el("p", {}, t("verlaufsbild.fehlt")),
    ),
    el("div", { class: "v-screen" }, details(ctx, result)),
    changes(ctx, content, result),
    comparison(ctx, doc),
    reasoning(ctx, doc),
    statement(ctx, doc),
    doc.author.name ? person(ctx, doc) : null,
    isDraft ? null : cite(ctx, doc),
    el("p", { class: "v-screen" }, reportLink(ctx, doc)),
    el(
      "div",
      { class: "nur-druck" },
      el("p", {}, el("strong", {}, t("teilen.beschreibung", { name }))), // auch wenn nur die letzte Seite weiterwandert
      el("p", {}, t("druck.mehr", { adresse: isDraft ? "" : url })),
      el(
        "p",
        {},
        model
          ? t("druck.stand", { modell: model.version, stand: model.commit.slice(0, 7), daten: formatDay(model.data_as_of) })
          : t("vorschlag.nicht_gerechnet"),
      ),
    ),
  ];
}

/** Alles, was die Ansicht ausser dem Dokument braucht. */
export async function contextFor(t) {
  const [words, t2, konten, known, uncertain, today] = await Promise.all([
    textsOf("begruendung"),
    textsOf("vorschlaege"),
    textsOf("konten"),
    leversKnown(),
    loadData("unsicher").catch(() => null),
    currentModel().catch(() => null),
  ]);
  return { t, words, t2, konten, known, uncertain, today };
}

const note = (...text) => el("p", { class: "hinweis", role: "status" }, text);

/** Die Zustände ohne Inhalt: gelöscht, verborgen, zurückgezogen. */
function closed(t, doc) {
  if (doc.state === "gone") return note(doc.gone_on ? t("zustand.geloescht_am", { datum: longDay(doc.gone_on) }) : t("zustand.geloescht"));
  if (doc.state === "hidden")
    return note(
      null,
      t("zustand.verborgen"),
      doc.rule ? [" ", el("a", { href: `/regeln#${encodeURIComponent(doc.rule)}` }, t("zustand.regel"))] : null,
    );
  if (doc.state === "withdrawn") return note(t("zustand.weg", { datum: doc.state_since ? longDay(doc.state_since) : "" }));
  return note(t("fehler.not_found"));
}

const [, code, number] = /\/vorschlag\/([^/]+)(?:\/(\d+))?\/?$/.exec(location.pathname) ?? [];
const ask = () => call("GET", `/public/documents/${encodeURIComponent(code)}${number ? `?edition=${number}` : ""}`);

function show({ t, place }, first) {
  let asked = first;
  return patiently(
    place,
    async () => {
      if (!code) return { doc: { state: "missing" } };
      const [mine, context] = [asked ?? ask(), contextFor(t)];
      asked = null; // beim nächsten Versuch neu fragen
      context.catch(() => {}); // Bei Gelöschtem und Verborgenem braucht es sie nicht
      try {
        const doc = await mine;
        return { doc, ctx: doc.content ? await context : null };
      } catch (error) {
        if (error.code === "gone") return { doc: { state: "gone", ...error.current } };
        if (error.code === "not_found") return { doc: { state: "missing" } }; // nochmals versuchen hilft nicht
        throw error;
      }
    },
    ({ doc, ctx }) => (doc.content ? proposalView(ctx, doc) : closed(t, doc)),
  );
}

// Nur auf der Seite eines Vorschlags selbst. geteilt.js nimmt von hier die Ansicht.
if (document.body.dataset.page === "vorschlag") {
  // Die Anfrage geht sofort hinaus und nicht erst, wenn alle Sätze da sind. Auf einem langsamen Handy ist das eine halbe Sekunde.
  const first = code ? ask() : null;
  first?.catch(() => {}); // Was daran nicht stimmt, sagt show()
  const page = await startPage("vorschlag");
  if (page) show(page, first);
}
