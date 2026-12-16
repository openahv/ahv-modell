// Seite «Annahmen und Quellen»: jeder Parameter, jede Tabelle und jede Quelle des Modells.
// Alles kommt aus daten/annahmen.json (Export aus parameters/base.yaml und data/sources.yaml).

import { formatDate } from "./format.js";
import { fold } from "./suchlogik.js";
import {
  artBadge,
  clear,
  decisionLink,
  decisionList,
  el,
  loadJson,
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
  const line2 = [artBadge(entry.kind), originText(entry, annahmen), ...entry.decisions.map((code) => decisionLink(code, annahmen, true))];
  const offered = Boolean(entry.slider?.offered); // die Webseite bietet den Regler an (Entscheid Q-2.10)
  if (offered) line2.push(t("annahme.mit_regler"));
  const row = entryRow(`p-${id}`, entry.label, parameterSummary(entry), line2, () => parameterDetails(id, annahmen));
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
    const node = el("section", { class: "annahmen-gruppe", id: `abschnitt-${position + 1}` }, el("h3", {}, section.title, " ", number), rows);
    const jump = el("a", { href: `#abschnitt-${position + 1}` }, section.title);
    return { rows, number, node, jump: el("li", {}, jump) };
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
    entryRow(`t-${id}`, table.label, t("annahme.tabelle_horizont", { jahr: table.horizon }), [artBadge(table.kind), publishers(table).join(", "), ...table.decisions.map((code) => decisionLink(code, annahmen, true))], () => [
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
  if (target && target.tagName === "DETAILS") {
    target.hidden = false;
    target.open = true;
    target.scrollIntoView();
  }
}

async function build() {
  await start();
  [annahmen, config, gruppen] = await Promise.all([loadJson("annahmen"), loadJson("seite"), loadJson("gruppen")]);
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
