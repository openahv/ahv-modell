// Der ganze Weg einer Grafik und eines Vortrags durch den echten Server: einreichen, nachrechnen, freigeben, öffentlich lesen, Link teilen. Dass Notizen zu
// Folien dabei nie nach aussen kommen, prüft geheim.test.js.

import assert from "node:assert/strict";
import { test } from "node:test";
import { decideEdition, waitingResults } from "../../src/oeffentlich/fassungen.js";
import { basisOf, inputOf } from "../../src/oeffentlich/grundlage.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { approve as approveProposal, NUMBERS, propose, resultFor, start } from "../vorschlaege/hilfe.js";
import { FUND } from "./zahlen.js";

const SECRET = "GEHEIME-NOTIZ";
const DECK = {
  format: 1,
  slides: [
    { id: "f1", layout: "title", title: "Anfang", text: "", notes: SECRET },
    { id: "f2", layout: "chart", title: "", chart: { ...FUND, opinion: SECRET }, notes: SECRET },
  ],
};
const VALUES = {
  s1: {
    x: [2025, 2026],
    y: [13.6, 12.1],
    label: "Fonds",
    unit: "Monate",
    sources: ["Beispiel, Version 2.0.0, Stand aaaaaaaaaa."],
    as_of: "3.12.2026",
    guide: { y: 12, text: "Eine Jahresausgabe" },
    breaks: [{ from: 2025, to: 2026, kind: "law", short: "neues Recht" }],
  },
};
const TEAM = { id: "team" };
let count = 0;

/** Legt ein Dokument an und gibt die Schritte zurück, die eine Person damit tut. */
async function make(person, kind, draft, title = "Mein Titel") {
  count += 1;
  const id = `${kind}-beispiel-${String(count).padStart(8, "0")}`;
  const made = await person("POST", "/documents", { id, kind, title, draft });
  assert.equal(made.status, 201, made.text);
  const read = async () => (await person("GET", `/documents/${id}`)).body;
  const submit = async () => {
    const { revision } = await read();
    const sent = await person("POST", `/documents/${id}/editions`, {
      revision,
      summary: "Kurz gesagt.",
      on_behalf: false,
      consent: { text_version: "2027-01" },
      license: "CC-BY-4.0",
    });
    assert.equal(sent.status, 201, sent.text);
    return sent.body;
  };
  return { id, code: made.body.code, read, submit };
}

/** Legt gerechnete Werte ab, wie es der Browser des Teams tut. */
async function keepResult(server, team, { code }, { number = 1, series = VALUES } = {}) {
  const row = await db.one(
    "SELECT e.*, d.kind FROM edition e JOIN document d ON d.id = e.document_id WHERE d.code = ? AND e.number = ?",
    code,
    number,
  );
  const model = server.model("chart");
  const saved = await team("PUT", `/admin/results/${code}/${number}`, {
    model_fingerprint: model.fingerprint,
    basis: await basisOf(inputOf(row.kind, JSON.parse(row.content), row.summary)),
    calibration: NUMBERS,
    card: null,
    result: { model, series, computed_at: "2027-03-01T10:00:00.000Z" },
  });
  assert.equal(saved.status, 204, saved.text);
  advanceClock({ minutes: 1 });
}
/** Rechnet nach und gibt frei. */
async function approve(server, team, { code }, number = 1) {
  await keepResult(server, team, { code }, { number });
  await decideEdition(code, number, { decision: "approve" }, TEAM);
  advanceClock({ minutes: 1 }); // Was danach gerechnet wird, ist nie das Ergebnis von der Freigabe
}
const titleOf = ({ text }) => /<title>([^<]*)<\/title>/.exec(text)[1];

test("Eine Grafik erscheint mit den Zahlen von der Freigabe, und der Link sagt, von wem sie ist", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const chart = await make(person, "chart", { ...FUND, opinion: "So sehe ich das." }, "Reicht das Geld?");
  const sent = await chart.submit();
  assert.equal(sent.state, "waiting");
  assert.equal((await server.page(`/grafik/${chart.code}`)).status, 404, "Vor der Freigabe gibt es die Seite nicht");
  await approve(server, team, chart);
  const { body } = await server.call("GET", `/public/documents/${chart.code}`);
  assert.deepEqual([body.kind, body.result.series, body.card, body.content.opinion], ["chart", VALUES, null, "So sehe ich das."]);
  const page = await server.page(`/grafik/${chart.code}`);
  assert.deepEqual([page.status, titleOf(page)], [200, "Grafik von Beispielperson p1: Reicht das Geld? · OpenAHV"]);
  assert.match(page.text, /og:description" content="Grafik von Beispielperson p1, nicht von OpenAHV\. /);
  assert.match(page.text, /og:image" content="[^"]+teilen-grafik\.png"/);
  assert.equal((await server.page(`/grafik/${chart.code}/1`)).headers.get("X-Robots-Tag"), "noindex");
  // Unter der Adresse der Vorträge gibt es keine Grafik, auch wenn der Code stimmt.
  assert.equal((await server.page(`/folien/${chart.code}`)).status, 404);
  assert.equal((await server.page(`/vorschlag/${chart.code}`)).status, 404);
});

test("Verborgenes, Zurückgezogenes und Gelöschtes nennt beim Teilen niemanden", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const NAMES = /Beispielperson|Mein Titel/;
  const [hidden, back, gone] = [await make(person, "deck", DECK), await make(person, "deck", DECK), await make(person, "deck", DECK)];
  for (const talk of [hidden, back, gone]) {
    await talk.submit();
    await approve(server, team, talk);
  }
  assert.equal(titleOf(await server.page(`/folien/${hidden.code}`)), "Vortrag von Beispielperson p1: Mein Titel · OpenAHV");
  await decideEdition(hidden.code, 1, { decision: "hide", rule: "respekt", reason: "Beispiel." }, TEAM);
  await person("POST", `/documents/${back.id}/editions/1/withdraw`, { what: "published" });
  await person("DELETE", `/documents/${gone.id}`);
  const seen = [];
  for (const { code } of [hidden, back, gone]) {
    const page = await server.page(`/folien/${code}`);
    assert.doesNotMatch(page.text, NAMES);
    assert.equal(page.headers.get("X-Robots-Tag"), "noindex");
    seen.push([page.status, titleOf(page)]);
  }
  assert.deepEqual(seen, [
    [200, "Zurzeit nicht sichtbar · OpenAHV"],
    [200, "Zurückgezogen · OpenAHV"],
    [410, "Gelöscht · OpenAHV"],
  ]);
});

test("Neues Modell, dieselben Zahlen: Nur Quelle und Abrufdatum sind anders, und die Seite spricht nicht von neueren Zahlen", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const chart = await make(person, "chart", FUND);
  await chart.submit();
  await approve(server, team, chart);
  const seen = async () => (await server.call("GET", `/public/documents/${chart.code}`)).body;
  server.newModel("b", "2.1.0");
  const text = { sources: ["Beispiel, Version 2.1.0, Stand bbbbbbbbbb."], as_of: "3.1.2027" };
  await keepResult(server, team, chart, { series: { s1: { ...VALUES.s1, ...text } } });
  const same = await seen();
  assert.deepEqual([same.result_now, same.same_with?.version], [null, "2.1.0"]);
  server.newModel("c", "2.2.0");
  await keepResult(server, team, chart, { series: { s1: { ...VALUES.s1, y: [13.6, 12.2] } } });
  const other = await seen();
  assert.deepEqual([other.result.series.s1.y[1], other.result_now.series.s1.y[1]], [12.1, 12.2]);
});

test("Neue Zahl in einer Faktengrafik, dasselbe Modell: Grafik und Vortrag sind neu zu rechnen, ein Vorschlag nie", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const [chart, talk, proposal] = [await make(person, "chart", FUND), await make(person, "deck", DECK), await propose(person)];
  for (const one of [chart, talk, proposal]) await one.submit();
  for (const one of [chart, talk]) await approve(server, team, one);
  await approveProposal(server, team, proposal.code, 1);
  const ask = (kind) => team("GET", `/admin/compute?model_fingerprint=${server.model(kind).fingerprint}`);
  const queue = async () => (await ask("chart")).body.items.map(({ kind }) => kind).sort();
  const seen = async ({ code }) => (await server.call("GET", `/public/documents/${code}`)).body;
  assert.deepEqual([await queue(), await waitingResults()], [[], 0]);

  const old = server.model("chart").fingerprint;
  server.newSeries("1");
  assert.deepEqual([await queue(), await waitingResults()], [["chart", "deck"], 2]);
  // Ein Browser mit der alten Seite hat die alten Zahlen und darf nichts ablegen und nichts holen
  assert.equal((await team("GET", `/admin/compute?model_fingerprint=${old}`)).status, 409);
  await assert.rejects(keepResult({ ...server, model: () => ({ ...server.model(), fingerprint: old }) }, team, chart), /outdated/);

  await keepResult(server, team, chart, { series: { s1: { ...VALUES.s1, y: [13.6, 12.5] } } });
  const reworded = { guide: { y: 12, text: "Neuer Satz" }, breaks: [{ ...VALUES.s1.breaks[0], short: "Neuer Satz" }], as_of: "1.2.2027" };
  await keepResult(server, team, talk, { series: { s1: { ...VALUES.s1, ...reworded } } });
  assert.deepEqual([await queue(), await waitingResults()], [[], 0]);
  // Oben stehen die Zahlen vom Tag der Freigabe. Eine neue Zahl löst den Hinweis aus, ein neuer Satz nicht
  const [changed, same] = [await seen(chart), await seen(talk)];
  assert.deepEqual([changed.result.series.s1.y[1], changed.result_now.series.s1.y[1]], [12.1, 12.5]);
  assert.deepEqual([same.result_now, same.same_with.fingerprint], [null, server.model("deck").fingerprint]);
  assert.deepEqual([(await seen(proposal)).result_now, (await seen(proposal)).same_with.fingerprint], [null, server.model().fingerprint]);

  // Ein Richtwert ist im Bild eine Linie. Liegt sie anderswo, ist das eine neue Zahl
  server.newSeries("2");
  await keepResult(server, team, talk, { series: { s1: { ...VALUES.s1, guide: { ...VALUES.s1.guide, y: 6 } } } });
  assert.equal((await seen(talk)).result_now.series.s1.guide.y, 6);

  server.newModel("b", "2.1.0");
  assert.deepEqual([await queue(), await waitingResults()], [["chart", "deck", "proposal"], 3]);
});

test("Ändert sich die Faktengrafik vor der Freigabe, gilt das alte Ergebnis nicht mehr", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const [chart, proposal] = [await make(person, "chart", FUND), await propose(person)];
  for (const one of [chart, proposal]) await one.submit();
  await keepResult(server, team, chart);
  assert.equal((await team("PUT", `/admin/results/${proposal.code}/1`, await resultFor(server, proposal.code, 1))).status, 204);
  const isComputed = async ({ code }) =>
    (await team("GET", `/admin/editions/${code}/1`)).body.checks.find(({ label }) => label === "Nachgerechnet").ok;
  assert.deepEqual([await isComputed(chart), await isComputed(proposal)], [true, true]);
  server.newSeries("1");
  assert.deepEqual([await isComputed(chart), await isComputed(proposal)], [false, true]);
  await assert.rejects(decideEdition(chart.code, 1, { decision: "approve" }, TEAM), { code: "result_missing" });
  await decideEdition(proposal.code, 1, { decision: "approve" }, TEAM);
});
