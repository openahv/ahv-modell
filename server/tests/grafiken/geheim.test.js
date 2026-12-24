// Notizen zu Folien und eine liegen gebliebene Deutung sieht nur, wer sie schrieb: nicht hinter dem geheimen Link, nicht in einer Fassung, nicht im Team.

import assert from "node:assert/strict";
import { test } from "node:test";
import { db } from "../../src/plattform/index.js";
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

test("Eine eingereichte Fassung enthält keine Notizen, auch nicht für das Team", async () => {
  const server = await start();
  const [person, team] = [await server.member("a"), await server.team()];
  const { id, code } = await talk(person);
  const { body } = await person("GET", `/documents/${id}`);
  const asked = { revision: body.revision, summary: "Kurz gesagt.", on_behalf: false, consent: { text_version: "2027-01" }, license: "CC-BY-4.0" };
  const sent = await person("POST", `/documents/${id}/editions`, asked);
  assert.equal(sent.status, 201, sent.text);
  assert.ok(!(await db.value("SELECT content FROM edition")).includes(SECRET), "in der Datenbank");
  const found = await team("GET", `/admin/cases/edition/${code}~1`);
  assert.ok(!found.text.includes(SECRET), "im Team");
  // Die Notizen selbst bleiben der Person.
  assert.ok((await person("GET", `/documents/${id}`)).text.includes(SECRET));
});
