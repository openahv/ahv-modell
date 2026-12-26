// Ein Server mit Personen, einem Team und Vorschlägen, für die Tests rund um Fassungen. Einstellungen und Ergebnisse stammen aus den Beispielen der
// Vorschau. Das Modell der Seite ist erfunden, Commit und Stand wechselt newModel().

import assert from "node:assert/strict";
import { PROPOSALS, REFERENCE } from "../../../web/static/js/plattform/beispiele.js";
import { basisOf, inputOf } from "../../src/oeffentlich/grundlage.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

export const NUMBERS = [100.5, 0, -3, 2_400_000];
const LEVERS = {
  contribution_rate_employee: [0.03, 0.06],
  contribution_rate_employer: [0.03, 0.06],
  couple_pension_cap_factor: [1, 2],
  credit_effect_factor: [0, 2],
  federal_contribution_rate: [0.15, 0.3],
  full_pension_contribution_years: [40, 50],
  pension_index_wage_weight: [0, 1],
  reference_age_men: [63, 72],
  reference_age_women: [63, 72],
  vat_ahv_standard_rate_points: [0, 3],
  new_pension_growth: [-1, 1],
};
const modelAt = (letter, version = "2.0.0") => ({ version, commit: letter.repeat(40), fingerprint: letter.repeat(64), data_as_of: "2025-12-31" });

/** Dasselbe für Grafiken und Vorträge. Ihr Prüfwert hängt auch an den Reihen der Faktengrafiken. */
const chartModel = (model, series) => ({ ...model, fingerprint: model.fingerprint.slice(0, 32) + series.repeat(32) });

/** Was der Bau der Seite dem Server mitgibt. */
export const FILES = {
  "daten/plattform/modell.json": JSON.stringify(modelAt("a")),
  "daten/plattform/modell-grafiken.json": JSON.stringify(chartModel(modelAt("a"), "0")),
  "daten/recht/regler.json": JSON.stringify({
    levers: Object.fromEntries(Object.entries(LEVERS).map(([name, range]) => [name, { range }])),
    assumptions: { neue_renten: { names: ["andere"] } },
  }),
  "daten/recht/referenz.json": JSON.stringify({ card: Object.fromEntries(Object.entries(REFERENCE.card).filter(([name]) => name !== "model")) }),
  "daten/recht/eichung.json": JSON.stringify({ cases: [], numbers: NUMBERS }),
};

/** Der Inhalt eines Vorschlags aus der Vorschau, als frische Kopie. */
export const contentOf = (code = "K7M2QX") => structuredClone(PROPOSALS.find((one) => one.code === code).content);

/**
 * @param {object} [options] wie bei newServer
 * @returns ein Server mit `member(id)`, `team(id)`, `newModel(letter, version)`, `newSeries(letter)` und `newBuild(letter)`. model(kind): das Modell von heute
 */
export async function start(options = {}) {
  const server = await newServer({ stage: 3, ...options, files: { ...FILES, ...options.files } });
  const known = {
    text: server.environment.files.text,
    model: modelAt("a"),
    series: "0",
  };
  const modelFor = (kind = "proposal") => (kind === "proposal" ? known.model : chartModel(known.model, known.series));
  server.environment.files.text = async (path) => {
    if (path === "daten/plattform/modell.json") return JSON.stringify(modelFor());
    return path === "daten/plattform/modell-grafiken.json" ? JSON.stringify(modelFor("chart")) : known.text(path);
  };

  const as = async (id, more) => {
    await addMember(id, more);
    const cookies = { fresh: await signIn(id) };
    const ask = (method, path, body = null) => server.call(method, path, body, { cookie: cookies.fresh });
    ask.id = id;
    ask.signIn = async (how) => {
      cookies.fresh = await signIn(id, how);
    };
    return ask;
  };
  return {
    ...server,
    model: modelFor,
    /** Eine Zahl in einer Faktengrafik ist anders, das Modell ist dasselbe. */
    newSeries: (letter) => {
      known.series = letter;
    },
    newModel: (letter, version) => {
      known.model = modelAt(letter, version);
    },
    /** Die Seite ist neu gebaut, das Modell ist dasselbe. */
    newBuild: (letter) => {
      known.model = { ...known.model, commit: letter.repeat(40) };
    },
    member: (id, more = {}) => as(id, { verified: true, handle: `beispielperson-${id}`, ...more }),
    team: (id = "team") => as(id, { role: "team" }),
  };
}

let count = 0;

/** Legt einen Vorschlag an. Gibt Kennung, Code und die Schritte, die eine Person damit tut. */
export async function propose(person, { content = contentOf(), title = "Ein Vorschlag" } = {}) {
  count += 1;
  const id = `vorschlag-beispiel-${String(count).padStart(4, "0")}`;
  const made = await person("POST", "/documents", { id, kind: "proposal", title, draft: content });
  assert.equal(made.status, 201, made.text);
  const document = {
    id,
    code: made.body.code,
    read: async () => (await person("GET", `/documents/${id}`)).body,
    /** Ändert den Entwurf. */
    async edit(change) {
      const now = await document.read();
      change(now);
      const saved = await person("PUT", `/documents/${id}`, { title: now.title, draft: now.draft, revision: now.revision });
      assert.equal(saved.status, 200, saved.text);
      return saved.body.revision;
    },
    request: async (more = {}) => ({
      revision: (await document.read()).revision,
      summary: "Kurz gesagt.",
      on_behalf: false,
      consent: { text_version: "2027-01" },
      license: "CC-BY-4.0",
      ...more,
    }),
    submit: async (more = {}) => person("POST", `/documents/${id}/editions`, await document.request(more)),
    /** what: was die Person vor sich hat. Fehlt es, hat sie eben neu geladen. */
    async withdraw(number, what = null) {
      const seen = what ?? ((await document.read()).editions.find((one) => one.number === number)?.published_at === null ? "waiting" : "published");
      return person("POST", `/documents/${id}/editions/${number}/withdraw`, { what: seen });
    },
    share: (body) => person("PUT", `/documents/${id}/share`, body),
  };
  return document;
}

/** Die Karte zu einem Ergebnis. Die Beispiele sind gerundet, darum passt ihre Karte nur auf vier Stellen, und der Server verlangt neun. */
export function cardFor(card, { runs, without }) {
  const at = (run, name, year) => run.yearly[name][year - run.years.from];
  const months = (name, year) => at(runs[name], "fund_ratio", year) * 0.12;
  const both = (value) => ({ 2050: value(2050), 2070: value(2070) });
  return {
    ...card,
    fund_months: both((year) => months("base", year)),
    fund_low_high: both((year) => [months("low", year), months("high", year)]),
    pension_2050: at(runs.base, "mean_pension_2025_prices", 2050) - at(without.base, "mean_pension_2025_prices", 2050),
  };
}

/** Ändert den Fonds Ende 2050 um so viele Monate, im Ergebnis und auf der Karte. Nur auf der Karte nimmt der Server es nicht an. */
export function moreMonths(body, months) {
  const { base } = body.result.runs;
  base.yearly.fund_ratio[2050 - base.years.from] += months / 0.12;
  body.card.fund_months["2050"] += months;
}

/** Ein Ergebnis in der richtigen Form, wie es der Browser des Teams schickt. */
export async function resultFor(server, code, number, more = {}) {
  const row = await db.one("SELECT e.* FROM edition e JOIN document d ON d.id = e.document_id WHERE d.code = ? AND e.number = ?", code, number);
  const { card, result } = structuredClone(PROPOSALS[0]);
  const model = server.model();
  return {
    model_fingerprint: model.fingerprint,
    basis: await basisOf(inputOf("proposal", JSON.parse(row.content), row.summary)),
    calibration: NUMBERS,
    card: { ...cardFor(card, result), model },
    result: { ...result, model },
    ...more,
  };
}

/** Rechnet nach und gibt frei. */
export async function approve(server, team, code, number, more = {}) {
  const { decideEdition } = await import("../../src/oeffentlich/fassungen.js");
  const saved = await team("PUT", `/admin/results/${code}/${number}`, await resultFor(server, code, number, more));
  assert.equal(saved.status, 204, saved.text);
  advanceClock({ minutes: 1 });
  await decideEdition(code, number, { decision: "approve" }, { id: team.id });
  advanceClock({ minutes: 1 });
}
