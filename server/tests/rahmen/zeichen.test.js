// Unsichtbare Zeichen: Aus U+000B wird ein Umbruch, der Rest verschwindet, bevor etwas gespeichert wird. Server und Vorschau machen dasselbe.

import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanAll, cleanText } from "../../../web/static/js/plattform/zeichen.js";
import { CALLS, FORMS } from "../../src/rahmen/aufrufe.js";
import { contentOf, start } from "../vorschlaege/hilfe.js";

const { answer } = await import("../../../web/static/js/plattform/attrappe.js");
const { openPage, preview } = await import("../hilfe/seite.js");
const { readField } = await import("../../../web/static/js/plattform/arbeitsplatz/feld.js");

test("nur was stört, verschwindet", () => {
  assert.equal(cleanText("oben\u000bunten"), "oben\nunten");
  assert.equal(cleanText("a\u0000b\u0001c\u0008d\u000ce\u001ff\u007fg\u0085h\u009fi"), "abcdefghi");
  assert.equal(cleanText("halb\ud83d und\ude00 nie\ufffe\uffff"), "halb und nie");
  const good = "Zeile\r\nzwei\tSpalte, 1,8\u00a0Mia., weich\u00adtrennen, 👩‍👩‍👧 𝄞 é e\u0301 «ß» …";
  assert.equal(cleanText(good), good);
});

test("in einem ganzen Wert, egal wie tief, und ohne ihn selbst zu ändern", () => {
  const given = { a: ["x\u0001", { b: "y\u000bz", c: 1.5, d: null, e: false }], password: "p\u0001\u000b" };
  const before = structuredClone(given);
  assert.deepEqual(cleanAll(given), { a: ["x", { b: "y\nz", c: 1.5, d: null, e: false }], password: "p\u0001\u000b" });
  assert.deepEqual(given, before);
});

test("jedes Passwort der Schnittstelle bleibt, wie es getippt ist", () => {
  const found = new Set();
  const look = (form) => {
    if (form === null || typeof form !== "object") return;
    for (const [name, inner] of Object.entries(form.properties ?? {}))
      if (/pass(?:word|phrase)|kennwort/i.test(name) && inner.type === "string") found.add(name);
    for (const inner of Object.values(form)) look(inner);
  };
  look(FORMS);
  for (const { body } of CALLS) look(body);
  assert.deepEqual([...found], ["password"]);
  for (const name of found) assert.equal(cleanAll({ [name]: "\u0007" })[name], "\u0007");
});

const DECK = {
  format: 1,
  slides: [
    { id: "f1", layout: "text", title: "Titel\u000bzwei", text: "Oben\u000bunten\u0001", points: ["Punkt\u0008"], notes: "Notiz\u000bzwei\u001f" },
  ],
};
const CLEAN = {
  format: 1,
  slides: [{ id: "f1", layout: "text", title: "Titel\nzwei", text: "Oben\nunten", points: ["Punkt"], notes: "Notiz\nzwei" }],
};

/** Legt an, speichert nochmals und liest zurück. Beides muss sauber sein, beim echten Server und beim nachgestellten. */
async function throughServer(ask) {
  const id = "folien-zeichen-00000001";
  const made = await ask("POST", "/documents", { id, kind: "deck", title: "Mein\u0007 Vortrag", draft: DECK });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  const saved = await ask("PUT", `/documents/${id}`, { revision: made.body.revision, title: "Neu\u000berer", draft: DECK });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const { title, draft } = (await ask("GET", `/documents/${id}`)).body;
  assert.deepEqual([made.body.title, title, draft], ["Mein Vortrag", "Neu\nerer", CLEAN]);
  // Die Länge zählt, was gespeichert wird. Und was der Server schon immer ablehnt, geht weiter nicht hinein
  const long = await ask("POST", "/documents", { id: "folien-zeichen-00000002", kind: "deck", title: `T${"\u0001".repeat(300)}`, draft: CLEAN });
  assert.equal(long.body.title, "T");
  for (const title_ of ["null\u0000", "halb\ud83d"])
    assert.equal((await ask("POST", "/documents", { id: "folien-zeichen-00000003", kind: "deck", title: title_, draft: CLEAN })).status, 422);
  const named = { ...CLEAN, slides: [{ ...CLEAN.slides[0], "a\u000bb": 1 }] };
  const refused = await ask("POST", "/documents", { id: "folien-zeichen-00000003", kind: "deck", title: "Name", draft: named });
  assert.deepEqual([refused.status, refused.body.error.field], [422, "draft.slides.0.?"]);
}

test("im Browser sind sie schon weg, bevor etwas gespeichert wird: in jedem Feld und auf jeder Seite", async () => {
  const text = document.createElement("div");
  text.append("Oben\u000bun", "ten\u0001");
  assert.equal(readField(text), "Oben\nunten");
  await openPage("veroeffentlichen", { who: "beispiel-g" });
  for (const [name, wanted] of [
    ["textarea", "A\nB"],
    ["input", "A B"],
  ]) {
    const field = document.createElement(name);
    document.body.append(field);
    field.value = "A\u0002\u000bB";
    field.dispatchEvent(new Event("input"));
    assert.equal(field.value, wanted);
    field.remove();
  }
});

test("der Server speichert keines davon", async () => {
  const server = await start();
  const person = await server.member("p1");
  await throughServer(person);
  const content = contentOf();
  content.turning_point = "Vorher\u000bnachher\u0002";
  const id = "vorschlag-zeichen-000001";
  assert.equal((await person("POST", "/documents", { id, kind: "proposal", title: "Vorschlag", draft: content })).status, 201);
  assert.equal((await person("GET", `/documents/${id}`)).body.draft.turning_point, "Vorher\nnachher");
});

test("die Vorschau ebenso", async () => {
  preview.reset();
  preview.be("beispiel-g");
  await throughServer(answer);
});
