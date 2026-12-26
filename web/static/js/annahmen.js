// Seite «Womit das Modell rechnet»: jeder Parameter, jede Tabelle und jede Quelle des Modells.
// Alles kommt aus daten/annahmen.json (Export aus parameters/base.yaml und data/sources.yaml).

import { describeSettings, valueText } from "./beschreibung.js";
import { hasValue, pointsOf, readSettings, stagesOf } from "./einstellung.js";
import { formatDate, formatNumber, formatQuantity } from "./format.js";
import { fold } from "./suchlogik.js";
import {
  artBadge,
  clear,
  decisionCode,
  decisionLink,
  decisionList,
  el,
  formatParameter,
  laeufe,
  loadJson,
  texts,
  originText,
  parameterDetails,
  parameterSummary,
  repoFile,
  sourceList,
  stand,
  start,
  t,
} from "./kern.js";

let annahmen = null;
let config = null;
let gruppen = null;
let blatt = null; // daten/annahmenblatt.json: die fünf Teile des Blatts, vom Bau aus dem Export geschrieben
let eigene = { scenario: "base", values: {} }; // die Einstellung aus der Adresse des Rechners

function publishers(entry) {
  return [...new Set(entry.sources.map((ref) => annahmen.sources[ref.id].publisher))];
}

// Eine aufklappbare Zeile; der Inhalt entsteht erst beim Öffnen.
function entryRow(id, head, value, line2, buildBody) {
  const body = el("div", { class: "eintrag-inhalt" });
  const row = el(
    "details",
    { class: "eintrag", id },
    el("summary", {}, el("span", { class: "eintrag-name" }, head), el("span", { class: "eintrag-wert" }, value), el("span", { class: "eintrag-zeile2" }, line2.filter(Boolean).map((item) => el("span", {}, item)))),
    body,
  );
  row.addEventListener("toggle", () => {
    if (row.open && !body.firstChild) body.append(...buildBody());
  });
  return row;
}

function parameterRow(id) {
  const entry = annahmen.parameters[id];
  const line2 = [artBadge(entry.kind), originText(entry, annahmen), ...entry.decisions.map((code) => decisionCode(code, annahmen))];
  const offered = Boolean(entry.slider?.offered); // die Webseite bietet den Regler an (Entscheid Q-2.10)
  if (offered) line2.push(t("annahme.mit_regler"));
  const sheetRow = blatt.all.find((item) => item.id === id);
  line2.push(t(`blatt.typ.${sheetRow.type}`));
  const mine = ownText(id);
  if (mine) line2.push(el("strong", { class: "unterschied" }, `${t("blatt.deine")}: ${mine}`));
  const row = entryRow(`p-${id}`, entry.label, parameterSummary(entry), line2, () => [sheetDetails(sheetRow, entry), ...parameterDetails(id, annahmen)]);
  row.dataset.technisch = ["technical", "measured"].includes(sheetRow.type) ? "1" : "";
  row.dataset.suche = fold([entry.label, id, t(`art.${entry.kind}`), entry.description, ...publishers(entry), ...entry.decisions].join(" "));
  row.dataset.art = entry.kind;
  row.dataset.regler = offered ? "1" : "";
  return row;
}

// Die Parameter in den Abschnitten der Parameterdatei (daten/gruppen.json), mit Filter und Sprungleiste.
function buildParameters(host) {
  const search = el("input", { type: "search", id: "annahmen-suche", size: 30 });
  const kind = el(
    "select",
    { id: "annahmen-art" },
    el("option", { value: "" }, t("annahme.alle_arten")),
    ["official", "assumption", "calibration"].map((value) => el("option", { value }, t(`art.${value}`))),
  );
  const sliderOnly = el("input", { type: "checkbox", id: "annahmen-regler" });
  const count = el("p", { class: "klein", role: "status" });
  const sections = gruppen.parameter_sections.map((section, position) => {
    const rows = section.parameters.map(parameterRow);
    const number = el("span", { class: "klein" });
    // Technische Werte (Startwerte, Kalibrierung) sind zugeklappt.
    const technical = rows.filter((row) => row.dataset.technisch);
    const wrapper = technical.length ? el("details", { class: "technisch" }, el("summary", {}, t("blatt.technisch", { zahl: technical.length })), technical) : null;
    const node = el("details", { class: "annahmen-gruppe", id: `abschnitt-${position + 1}` }, el("summary", {}, el("h3", {}, section.title, " ", number)), rows.filter((row) => !row.dataset.technisch), wrapper);
    const jump = el("a", { href: `#abschnitt-${position + 1}` }, section.title);
    return { rows, number, node, wrapper, jump: el("li", {}, jump) };
  });
  const total = sections.reduce((sum, section) => sum + section.rows.length, 0);
  // Ein Alltagswort trifft auch die Fachwörter, für die es steht («Rentenalter» findet «Referenzalter»).
  const forms = (wanted) => [
    wanted,
    ...Object.entries(gruppen.everyday_words)
      .filter(([everyday]) => everyday.startsWith(wanted))
      .flatMap(([, technical]) => technical),
  ];
  const filter = () => {
    const wanted = fold(search.value.trim());
    const wantedForms = wanted ? forms(wanted) : [];
    let shown = 0;
    for (const section of sections) {
      let inSection = 0;
      for (const row of section.rows) {
        const hit =
          (!wanted || wantedForms.some((form) => row.dataset.suche.includes(form))) &&
          (!kind.value || row.dataset.art === kind.value) &&
          (!sliderOnly.checked || row.dataset.regler);
        row.hidden = !hit;
        inSection += Number(hit);
      }
      section.node.hidden = inSection === 0;
      if (wanted || kind.value || sliderOnly.checked) section.node.open = inSection > 0;
      if (section.wrapper) {
        const shownHere = section.rows.filter((row) => row.dataset.technisch && !row.hidden).length;
        section.wrapper.hidden = shownHere === 0;
        if (wanted && shownHere) section.wrapper.open = true;
      }
      section.jump.hidden = inSection === 0;
      section.number.textContent = `(${inSection === section.rows.length ? inSection : t("annahme.treffer_kurz", { zahl: inSection, gesamt: section.rows.length })})`;
      shown += inSection;
    }
    count.textContent = t("annahme.treffer", { zahl: shown, gesamt: total });
  };
  for (const control of [search, kind, sliderOnly]) control.addEventListener("input", filter);
  clear(host).append(
    el(
      "div",
      { class: "filter haftet" },
      el("label", { for: "annahmen-suche" }, t("annahme.suche")),
      search,
      el("label", {}, t("woher.art"), kind),
      el("label", {}, sliderOnly, t("annahme.nur_regler")),
      count,
    ),
    el("nav", { class: "sprungliste", "aria-label": t("annahme.abschnitte") }, el("p", { class: "klein" }, t("annahme.abschnitte")), el("ul", {}, sections.map((section) => section.jump))),
    ...sections.map((section) => section.node),
  );
  filter();
}

function buildTables(host) {
  const rows = Object.entries(annahmen.tables).map(([id, table]) =>
    entryRow(`t-${id}`, table.label, t("annahme.tabelle_horizont", { jahr: table.horizon }), [artBadge(table.kind), publishers(table).join(", "), ...table.decisions.map((code) => decisionCode(code, annahmen))], () => [
      el("p", {}, table.description),
      el("p", { class: "klein" }, `${t("annahme.einheit")}: ${table.unit}`),
      el("p", {}, t("annahme.tabelle_datei"), " ", repoFile(config, table.file)),
      el("h3", {}, t("woher.quellen")),
      sourceList(table.sources, annahmen),
      el("h3", {}, t("woher.entscheide")),
      decisionList(table.decisions, annahmen),
      el("h3", {}, t("woher.begruendung")),
      el("p", {}, table.rationale),
      table.set_by ? el("p", { class: "klein" }, t("annahme.festgelegt_von", { wer: t(`festgelegt.${table.set_by}`) })) : null,
    ].filter(Boolean)),
  );
  clear(host).append(...rows);
}

function buildSources(host) {
  const used = new Map();
  for (const entry of [...Object.values(annahmen.parameters), ...Object.values(annahmen.tables)]) {
    for (const ref of entry.sources) used.set(ref.id, (used.get(ref.id) ?? 0) + 1);
  }
  const groups = new Map();
  for (const [id, source] of Object.entries(annahmen.sources)) {
    if (!groups.has(source.publisher)) groups.set(source.publisher, []);
    groups.get(source.publisher).push([id, source]);
  }
  const ordered = [...groups.entries()].sort((a, b) => Number(b[1][0][1].official) - Number(a[1][0][1].official) || b[1].length - a[1].length);
  const parts = [];
  for (const [publisher, sources] of ordered) {
    parts.push(el("h3", {}, `${publisher} `, el("span", { class: "klein" }, `(${t("quelle.anzahl", { zahl: sources.length })}; ${t(sources[0][1].official ? "quelle.amtlich" : "quelle.nicht_amtlich")})`)));
    for (const [id, source] of sources) {
      parts.push(
        entryRow(`q-${id}`, source.title, `${t("quelle.abgerufen")} ${formatDate(source.retrieved)}`, [t(`quelle.art.${source.kind}`), used.has(id) ? t("quelle.gebraucht_von", { zahl: used.get(id) }) : ""], () => [
          el("p", {}, el("a", { href: source.url, rel: "noopener noreferrer" }, source.url)),
          source.table ? el("p", {}, `${t("quelle.fundstelle")}: ${source.table}`) : null,
          el("p", {}, `${t("quelle.lizenz")}: ${source.license}`),
          source.sha256 ? el("p", { class: "klein" }, `${t("quelle.pruefsumme")}: `, el("code", {}, source.sha256)) : null,
          source.redistributable ? null : el("p", { class: "klein" }, t("quelle.nicht_weitergegeben")),
          el("p", { class: "klein" }, t("annahme.name_im_modell"), " ", el("code", {}, id)),
        ].filter(Boolean)),
      );
    }
  }
  clear(host).append(...parts);
}

// Öffnet den Eintrag, auf den die Adresse zeigt (z. B. annahmen.html#p-total_fertility_rate).
function openTarget() {
  const target = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  if (location.hash === "#quellen") document.getElementById("quellen-auf").open = true;
  if (target) for (let block = target.parentElement?.closest("details"); block; block = block.parentElement?.closest("details")) block.open = true;
  if (target && target.tagName === "DETAILS") {
    target.hidden = false;
    target.open = true;
    target.scrollIntoView();
  }
}


// --- Das Blatt: Teile 1, 2, 3 und 5, Kopf, Spalte «Ihre Einstellung» ---------------------------

// Die Einstellung einer Person für einen Parameter als Text, oder null: «2055: 90,0», «66 ab 2030, 67 ab 2036» oder ein fester
// Wert. Viele Punkte oder Stufen fasst beschreibung.js zusammen.
function ownText(id) {
  const entry = annahmen.parameters[id];
  const setting = eigene.values[id];
  if (!hasValue(setting)) return null; // nur der Schalter «Start beim Messwert»: kein Wert
  if (typeof setting === "number") return entry.slider?.support_year ? `${entry.slider.support_year}: ${formatParameter(entry, setting)}` : formatParameter(entry, setting);
  const parts = setting.reform
    ? stagesOf(setting, laeufe.model.first_projection_year).map((stage) => t("blatt.reform", { wert: formatParameter(entry, stage.value), jahr: stage.start }))
    : pointsOf(setting, entry.slider.support_year).map((point) => `${point.year}: ${formatParameter(entry, point.level)}`);
  return parts.length > 3 ? valueText(annahmen, id, setting) : parts.join(", ");
}

// Die Einstellungen zu einer Zeile: auch die der Fortsetzung der Reihe («… nach 2055»).
const ownFor = (row) => [row.id, row.continued_by].filter(Boolean).map(ownText).filter(Boolean).join("; ");

// Wert mit höchstens vier gültigen Stellen, damit die Tabelle schmal bleibt; die ungerundete Zahl steht in der CSV-Datei.
const brief = (entry, value) => (value === null || value === undefined ? "–" : formatParameter(entry, Number(value.toPrecision(4))));
const valueCells = (entry, values) => blatt.years.map((year) => el("td", { class: "z" }, brief(entry, values[String(year)])));
const yearHeads = () => blatt.years.map((year) => el("th", { scope: "col", class: "z" }, String(year)));

function sourceText(source) {
  if (!source.publisher) return "";
  const text = [source.publisher, source.at, source.retrieved ? `${t("quelle.abgerufen")} ${formatDate(source.retrieved)}` : null].filter(Boolean).join(", ");
  return source.then ? `${text}. ${t("blatt.quelle_ab", { jahr: source.then.from, quelle: sourceText(source.then) })}` : text;
}

// Der Herausgeber allein: bei einer gemessenen Reihe mit amtlicher Fortsetzung beide.
const publisherText = (source) => (source.then ? `${source.publisher}, ${t("blatt.quelle_ab", { jahr: source.then.from, quelle: source.then.publisher })}` : (source.publisher ?? ""));

// Kleines Diagramm einer Annahme: gemessen (Punkte), Weg bis zum Horizont, danach die Fortsetzung des Modells.
function spark(row) {
  const width = 120;
  const height = 38;
  const model = laeufe.model;
  const first = row.past ? row.past.years[0] : model.base_year;
  const values = row.course.base;
  const all = [...values.filter((v) => v !== null), ...(row.past ? row.past.values : [])];
  const low = Math.min(...all);
  const high = Math.max(...all);
  const x = (year) => 2 + ((year - first) / (model.last_year - first)) * (width - 4);
  const y = (value) => height - 3 - ((value - low) / (high - low || 1)) * (height - 6);
  const svg = (tag, attributes) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  };
  const root = svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": t("blatt.verlauf", { name: row.label }) });
  const horizon = row.horizon ?? model.base_year;
  const zone = (a, b, kind) => b > a && root.append(svg("rect", { class: `g-band g-band-${kind}`, x: x(a), y: 0, width: x(b) - x(a), height, opacity: 0.55 }));
  if (row.past) zone(first, model.base_year, "beobachtet");
  zone(model.base_year, horizon, "amtlich");
  zone(horizon, model.last_year, "fortgeschrieben");
  const path = (from, to) =>
    model.years
      .filter((year) => year >= from && year <= to && values[year - model.base_year] !== null)
      .map((year, i) => `${i ? "L" : "M"}${x(year).toFixed(1)},${y(values[year - model.base_year]).toFixed(1)}`)
      .join("");
  root.append(svg("path", { class: "g-linie f-referenz", d: path(model.base_year, horizon) }), svg("path", { class: "g-linie f-fortsetzung", d: path(horizon, model.last_year) }));
  if (row.past) row.past.years.forEach((year, i) => root.append(svg("circle", { class: "p-referenz", cx: x(year), cy: y(row.past.values[i]), r: 1 })));
  return root;
}

function paceCell(row) {
  const display = annahmen.cards?.[row.id]?.pace_display;
  const per = row.pace?.[0]?.per_year;
  if (!display || per === null || per === undefined) return "–";
  const value = per * display.factor;
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatNumber(Math.abs(value), display.decimals)} ${t(`karte.einheit.${display.unit}`)}`;
}

const decisionLinks = (codes) => codes.map((code) => [decisionLink(code, annahmen, true), " "]);

function keyTable() {
  const showOwn = Object.keys(eigene.values).length > 0;
  const rows = blatt.key.map((row) => {
    const entry = annahmen.parameters[row.id];
    const mine = ownFor(row);
    return el(
      "tr",
      {},
      el("th", { scope: "row" }, el("a", { href: `rechner.html#regler=${encodeURIComponent(row.id)}`, title: t("blatt.karte_oeffnen") }, row.label)),
      el("td", { class: "mini" }, spark(row)),
      valueCells(entry, row.values),
      el("td", {}, paceCell(row)),
      el("td", {}, t(`blatt.typ.${row.type}`)),
      el("td", { class: "klein" }, publisherText(row.source), " ", decisionLinks(row.decisions)),
      showOwn ? el("td", { class: `eigene-spalte${mine ? " unterschied" : ""}` }, mine || "–") : null,
    );
  });
  const head = el("tr", {}, el("th", { scope: "col" }, t("blatt.annahme")), el("th", { scope: "col" }, t("blatt.verlauf_kopf")), yearHeads(), el("th", { scope: "col" }, t("karte.tempo")), el("th", { scope: "col" }, t("blatt.art")), el("th", { scope: "col" }, t("blatt.quelle")), showOwn ? el("th", { scope: "col", class: "eigene-spalte" }, t("blatt.deine")) : null);
  return el("div", { class: "tabellenrahmen" }, el("table", { class: "blatt-tabelle" }, el("thead", {}, head), el("tbody", {}, rows)));
}

function lawTable() {
  const showOwn = Object.keys(eigene.values).length > 0;
  const rows = blatt.law.map((row) => {
    const entry = annahmen.parameters[row.id];
    const mine = ownText(row.id);
    const name = entry.slider?.offered ? el("a", { href: `rechner.html#regler=${encodeURIComponent(row.id)}` }, row.label) : row.label;
    return el("tr", {}, el("th", { scope: "row" }, name), valueCells(entry, row.values), el("td", { class: "klein" }, sourceText(row.source)), showOwn ? el("td", { class: `eigene-spalte${mine ? " unterschied" : ""}` }, mine || "–") : null);
  });
  const head = el("tr", {}, el("th", { scope: "col" }, t("blatt.gesetz")), yearHeads(), el("th", { scope: "col" }, t("blatt.fundstelle")), showOwn ? el("th", { scope: "col", class: "eigene-spalte" }, t("blatt.deine")) : null);
  return el("div", { class: "tabellenrahmen" }, el("table", { class: "blatt-tabelle" }, el("thead", {}, head), el("tbody", {}, rows)));
}

function derivedTable() {
  const rows = blatt.derived.map((row) =>
    el("tr", {}, el("th", { scope: "row" }, t(`groesse.${row.id}`)), blatt.years.map((year) => el("td", { class: "z" }, formatQuantity(row.values[String(year)], row.unit, texts))), el("td", { class: "klein" }, decisionLinks(row.decisions))),
  );
  const head = el("tr", {}, el("th", { scope: "col" }, t("blatt.groesse")), yearHeads(), el("th", { scope: "col" }, t("blatt.entscheid")));
  return el("div", { class: "tabellenrahmen" }, el("table", { class: "blatt-tabelle" }, el("thead", {}, head), el("tbody", {}, rows)));
}

function bsvTable() {
  const rows = blatt.bsv.map((row) =>
    el("tr", {}, el("th", { scope: "row" }, row.label), el("td", {}, `${row.from}–${row.to}`), el("td", {}, row.same ? t("blatt.gleich") : t("blatt.abweichung", { zahl: formatNumber(row.largest_gap_points, 2) })), el("td", { class: "klein" }, row.same ? t("blatt.gleich_grund") : row.reason), el("td", { class: "klein" }, decisionLinks(row.decisions))),
  );
  const head = el("tr", {}, ["blatt.annahme", "blatt.zeitraum", "blatt.ergebnis", "blatt.grund", "blatt.entscheid"].map((key) => el("th", { scope: "col" }, t(key))));
  return el("div", { class: "tabellenrahmen" }, el("table", { class: "blatt-tabelle" }, el("thead", {}, head), el("tbody", {}, rows)));
}

// Die Werte eines Parameters in den Stichjahren, in den Szenarien tief und hoch und der Bereich des Reglers.
function sheetDetails(row, entry) {
  const slider = row.slider;
  return el(
    "div",
    { class: "tabellenrahmen" },
    el(
      "table",
      { class: "blatt-tabelle" },
      el("thead", {}, el("tr", {}, yearHeads(), el("th", { scope: "col", class: "z" }, t("karte.tief")), el("th", { scope: "col", class: "z" }, t("karte.hoch")))),
      el("tbody", {}, el("tr", {}, valueCells(entry, row.values), el("td", { class: "z" }, brief(entry, row.low)), el("td", { class: "z" }, brief(entry, row.high)))),
    ),
    el("p", { class: "klein" }, sourceText(row.source), slider ? ` · ${t("annahme.regler_bereich", { min: formatParameter(entry, slider.min), max: formatParameter(entry, slider.max) })}` : ""),
  );
}

function buildHead(host) {
  const note = el("span", { class: "klein", role: "status" });
  const link = el("button", { type: "button", class: "knopf-leise" }, t("blatt.link"));
  link.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      note.textContent = t("rechner.link_kopiert");
    } catch {
      note.textContent = location.href;
    }
  });
  const own = Object.keys(eigene.values).length;
  host.append(
    el("p", {}, el("strong", {}, `${t("blatt.szenario")}: `), t(`lauf.${eigene.scenario}`)),
    el("p", {}, el("strong", {}, `${t("blatt.version")}: `), stand.version),
    el("p", {}, el("strong", {}, `${t("blatt.datenstand")}: `), stand.sources_until),
    el("p", {}, el("strong", {}, `${t("blatt.basisjahr")}: `), String(laeufe.model.base_year)),
    el("button", { type: "button", class: "knopf-leise", onclick: () => window.print() }, t("blatt.pdf")),
    el("a", { class: "knopf-leise", href: `${document.body.dataset.root || ""}daten/annahmenblatt.csv`, download: "annahmenblatt.csv" }, t("blatt.csv")),
    link,
    note,
    own ? el("p", { class: "klein" }, t("blatt.mit_einstellung", { zahl: own }), " ", el("a", { href: "rechner.html" + location.hash }, t("blatt.zum_rechner"))) : "",
    ...describeSettings(annahmen, eigene.values, eigene.scenario).filter(({ short }) => short).map(({ short, text }) => el("p", { class: "klein" }, el("strong", {}, `${short}. `), text)),
  );
}

async function build() {
  await start();
  [annahmen, config, gruppen, blatt] = await Promise.all([loadJson("annahmen"), loadJson("seite"), loadJson("gruppen"), loadJson("annahmenblatt")]);
  annahmen.uncertain = await loadJson("unsicher");
  eigene = readSettings(annahmen, laeufe.model.official, location.hash);
  buildHead(document.getElementById("blatt-kopf"));
  document.getElementById("blatt-wichtig").append(keyTable());
  document.getElementById("blatt-gesetz").append(lawTable());
  document.getElementById("blatt-abgeleitet").append(derivedTable());
  document.getElementById("blatt-bsv").append(bsvTable());
  buildParameters(document.getElementById("annahmen-liste"));
  buildTables(document.getElementById("tabellen-liste"));
  buildSources(document.getElementById("quellen-liste"));
  document.getElementById("annahmen-stand").textContent = stand.sources_until;
  openTarget();
  addEventListener("hashchange", openTarget);
}

build().catch((error) => {
  console.error(error);
  document.getElementById("annahmen-liste").append(el("p", { class: "meldung" }, String(error.message)));
});
