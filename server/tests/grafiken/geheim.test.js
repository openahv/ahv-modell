// Notizen zu Folien und eine liegen gebliebene Deutung sieht nur, wer sie schrieb: nicht hinter dem geheimen Link, nicht in einer Fassung, nicht im Team.

import assert from "node:assert/strict";
import { test } from "node:test";
import { caseOf } from "../../src/oeffentlich/faelle.js";
import { clock, db } from "../../src/plattform/index.js";
import { start } from "../vorschlaege/hilfe.js";
import { FUND } from "./zahlen.js";

const SECRET = "GEHEIME-NOTIZ";
const DECK = {
  format: 1,
  slides: [
    { id: "f1", layout: "title", title: "Anfang", text: "", notes: SECRET },
    { id: "f2", layout: "chart", title: "", chart: { ...FUND, opinion: SECRET }, notes: SECRET },
  ],
};

/** Legt einen Vortrag an und gibt ihn mit den Schritten einer Person zurück. */
async function talk(person) {
  const id = "vortrag-beispiel-0001";
  const made = await person("POST", "/documents", { id, kind: "deck", title: "Mein Vortrag", draft: DECK });
  assert.equal(made.status, 201, made.text);
  return { id, code: made.body.code };
}

test("Der geheime Link zeigt keine Notizen", async () => {
  const server = await start();
  const person = await server.member("a");
  const { id } = await talk(person);
  const { body } = await person("PUT", `/documents/${id}/share`, { on: true });
  const shown = await server.call("POST", "/public/shared", { token: body.share_token });
  assert.equal(shown.status, 200, shown.text);
  assert.ok(!shown.text.includes(SECRET));
});

/** Reicht ein, was die Person gerade hat. */
async function submit(person, id) {
  const { body } = await person("GET", `/documents/${id}`);
  const asked = { revision: body.revision, summary: "Kurz gesagt.", on_behalf: false, consent: { text_version: "2027-01" }, license: "CC-BY-4.0" };
  const sent = await person("POST", `/documents/${id}/editions`, asked);
  assert.equal(sent.status, 201, sent.text);
}

test("Eine eingereichte Fassung enthält keine Notizen, auch nicht für das Team", async () => {
  const server = await start();
  const person = await server.member("a");
  const { id, code } = await talk(person);
  await submit(person, id);
  assert.ok(!(await db.value("SELECT content FROM edition")).includes(SECRET), "in der Datenbank");
  const found = await caseOf("edition", `${code}/1`);
  assert.equal(found.details.content.slides.length, 2);
  assert.ok(!JSON.stringify(found).includes(SECRET), "im Team");
  // Die Notizen selbst bleiben der Person.
  assert.ok((await person("GET", `/documents/${id}`)).text.includes(SECRET));
});

test("Ist der Vortrag erschienen, findet niemand die Notizen: Seite, Liste, Profil und Vorschau beim Teilen", async () => {
  const server = await start();
  const person = await server.member("a");
  const { id, code } = await talk(person);
  await submit(person, id);
  // Ein Ergebnis braucht es fürs Freigeben. Seine Zahlen sind hier gleichgültig, die Regeln dazu prüft tests/vorschlaege.
  await server.team("b");
  const now = clock.now();
  await db.batch([
    [
      `INSERT INTO edition_result (document_id, number, model_fingerprint, model_version, data_as_of, card, result, computed_by, computed_at)
       VALUES (?, 1, ?, '2.0.0', '2025-12-31', 'null', ?, 'b', ?)`,
      id,
      server.model("chart").fingerprint,
      JSON.stringify({ model: server.model("chart"), series: {}, computed_at: now }),
      now,
    ],
    ["UPDATE edition SET state = 'public', decided_by = 'b', decided_at = ?, published_at = ? WHERE document_id = ?", now, now, id],
  ]);
  const page = await server.call("GET", `/public/documents/${code}`);
  assert.deepEqual([page.status, page.body.content.slides.length], [200, 2], page.text);
  for (const path of [
    `/public/documents/${code}`,
    `/public/documents/${code}?edition=1`,
    "/public/documents?kind=deck",
    "/public/people/beispielperson-a",
  ])
    assert.ok(!(await server.call("GET", path)).text.includes(SECRET), path);
});

test("Eine neue Notiz heisst nicht «seither geändert», ein neuer Titel auf einer Folie schon", async () => {
  const server = await start();
  const person = await server.member("a");
  const { id } = await talk(person);
  await submit(person, id);
  const changed = async () => [
    (await person("GET", "/documents")).body.items[0].changed_since_edition,
    (await person("GET", `/documents/${id}`)).body.changed_since_edition,
  ];
  const save = async (change) => {
    const { body } = await person("GET", `/documents/${id}`);
    change(body.draft.slides[0]);
    assert.equal((await person("PUT", `/documents/${id}`, { title: body.title, draft: body.draft, revision: body.revision })).status, 200);
  };
  assert.deepEqual(await changed(), [false, false]);
  await save((slide) => {
    slide.notes = "Noch eine Notiz";
  });
  assert.deepEqual(await changed(), [false, false]);
  await save((slide) => {
    slide.title = "Neuer Anfang";
  });
  assert.deepEqual(await changed(), [true, true]);
});
