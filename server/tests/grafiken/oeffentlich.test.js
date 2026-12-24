// Der ganze Weg einer Grafik und eines Vortrags durch den echten Server: einreichen, nachrechnen, freigeben, öffentlich lesen, Link teilen. Notizen zu Folien
// und eine liegen gebliebene Deutung sieht dabei nur, wer sie schrieb.

import assert from "node:assert/strict";
import { test } from "node:test";
import { decideEdition } from "../../src/oeffentlich/fassungen.js";
import { basisOf, inputOf } from "../../src/oeffentlich/grundlage.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { NUMBERS, start } from "../vorschlaege/hilfe.js";
import { FUND } from "./zahlen.js";

const SECRET = "GEHEIME-NOTIZ";
const DECK = {
  format: 1,
  slides: [
    { id: "f1", layout: "title", title: "Anfang", text: "", notes: SECRET },
    { id: "f2", layout: "chart", title: "", chart: { ...FUND, opinion: SECRET }, notes: SECRET },
  ],
};
const VALUES = { s1: { x: [2025, 2026], y: [13.6, 12.1], label: "Fonds", unit: "Monate", sources: ["Beispiel."] } };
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

/** Rechnet nach und gibt frei, wie es der Browser des Teams tut. */
async function approve(server, team, { code }, number = 1) {
  const row = await db.one(
    "SELECT e.*, d.kind FROM edition e JOIN document d ON d.id = e.document_id WHERE d.code = ? AND e.number = ?",
    code,
    number,
  );
  const model = server.model();
  const saved = await team("PUT", `/admin/results/${code}/${number}`, {
    commit: model.commit,
    basis: await basisOf(inputOf(row.kind, JSON.parse(row.content), row.summary)),
    calibration: NUMBERS,
    card: null,
    result: { model, series: VALUES, computed_at: "2027-03-01T10:00:00.000Z" },
  });
  assert.equal(saved.status, 204, saved.text);
  advanceClock({ minutes: 1 });
  await decideEdition(code, number, { decision: "approve" }, TEAM);
}
const titleOf = ({ text }) => /<title>([^<]*)<\/title>/.exec(text)[1];

test("Der geheime Link zeigt keine Notizen", async () => {
  const server = await start();
  const person = await server.member("a");
  const { id } = await make(person, "deck", DECK);
  const { body } = await person("PUT", `/documents/${id}/share`, { on: true });
  const shown = await server.call("POST", "/public/shared", { token: body.share_token });
  assert.equal(shown.status, 200, shown.text);
  assert.ok(!shown.text.includes(SECRET));
});

test("Eine Fassung enthält keine Notizen, weder in der Datenbank noch im Team noch öffentlich", async () => {
  const server = await start();
  const [person, team] = [await server.member("a"), await server.team()];
  const talk = await make(person, "deck", DECK);
  await talk.submit();
  const { caseOf } = await import("../../src/oeffentlich/faelle.js");
  assert.ok(!JSON.stringify(await caseOf("edition", `${talk.code}/1`)).includes(SECRET), "im Team");
  assert.ok(!(await db.value("SELECT content FROM edition")).includes(SECRET), "in der Datenbank");
  await approve(server, team, talk);
  const shown = await server.call("GET", `/public/documents/${talk.code}`);
  assert.deepEqual([shown.status, shown.body.kind, shown.body.state], [200, "deck", "public"]);
  assert.ok(!shown.text.includes(SECRET), "öffentlich");
  const own = await talk.read();
  assert.ok(JSON.stringify(own.draft).includes(SECRET), "Die Notizen selbst bleiben der Person");
  assert.equal(own.changed_since_edition, false, "Notizen allein machen aus dem Entwurf keinen anderen");
});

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
