// Die Musterseite für Notizen gegen einen gespielten Server. Wer eine Seite baut, schaut hier ab, darum stimmt sie auch in den seltenen Fällen.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";
import { MODEL } from "../../../web/static/js/plattform/beispiele.js";

const window = new Window({ url: "https://openahv.test/muster-notizen" });
for (const name of ["document", "location", "Node", "CSS"]) Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
Object.assign(document.body.dataset, { root: "/", plattform: "an", stufe: "3" });
document.body.innerHTML = '<main><div data-platz=""></div></main>';

const TEXTS = new URL("../../../web/texts/de/plattform/", import.meta.url);
const MEMBER = { id: "p1", name: "Beispielperson P", handle: null, role: "member", verified: true, can: ["save"], notices: [] };
const stored = new Map();
const sent = [];
let losing = false;
let meanwhile = null; // was geschieht, während die Notiz unterwegs ist
globalThis.fetch = async (address, { method = "GET", body } = {}) => {
  const path = new URL(address, location.href).pathname;
  const texts = /texte-([a-z-]+)\.json$/.exec(path)?.[1];
  if (texts) return Response.json(parse(readFileSync(new URL(`${texts}.yaml`, TEXTS), "utf8")));
  if (path.endsWith("/modell.json")) return losing ? Promise.reject(new TypeError("Failed to fetch")) : Response.json(MODEL);
  if (path === "/api/v1/session") return Response.json({ signed_in: true, stage: "full", needs: [], ends_at: null, member: MEMBER });
  if (method === "GET") return Response.json({ items: [...stored.values()], next: null });
  // Wie der echte Server: Wer einen alten Stand schickt, bekommt den, der gerade gilt.
  const id = path.split("/").at(-1);
  const note = JSON.parse(body);
  sent.push(note);
  meanwhile?.();
  const now = stored.get(id);
  if ((now?.revision ?? 0) !== note.revision) return Response.json(now, { status: 409 });
  stored.set(id, { ...note, id, revision: note.revision + 1, updated_at: "2027-03-01T10:00:00.000Z" });
  if (sent.length === 1) throw new TypeError("Die Notiz ist da, aber die Antwort kommt nicht an");
  return Response.json(stored.get(id), { status: 201 });
};

const { rememberSignIn } = await import("../../../web/static/js/plattform/sitzung.js");
rememberSignIn(true);
await import("../../../web/static/js/plattform/muster-notizen.js");
const settled = async (check) => {
  for (let round = 0; round < 200 && !check(); round += 1) await new Promise((resolve) => setTimeout(resolve, 10));
};
const press = () => document.querySelector("form").dispatchEvent(new window.Event("submit", { cancelable: true, bubbles: true }));

test("kam die Antwort nicht an und hat sich der Text seither geändert, gilt der neue Text", async () => {
  const text = document.querySelector("textarea");
  text.value = "Erster Gedanke";
  press();
  await settled(() => document.querySelector(".p-form-error"));
  assert.match(document.querySelector(".p-form-error").textContent, /Server antwortet/);
  assert.equal(text.value, "Erster Gedanke");
  text.value = "Erster Gedanke, besser gesagt";
  press();
  await settled(() => text.value === "");
  assert.deepEqual(
    [...stored.values()].map((note) => note.body),
    ["Erster Gedanke, besser gesagt"],
  );
  assert.deepEqual(
    sent.map((note) => note.revision),
    [0, 0, 1],
  );
});

test("wer beim Speichern weiterschreibt, verliert nichts und schreibt an derselben Notiz weiter", async () => {
  const text = document.querySelector("textarea");
  text.value = "Zweiter Gedanke";
  meanwhile = () => {
    meanwhile = null;
    text.value = "Zweiter Gedanke, mit Zusatz";
  };
  press();
  await settled(() => stored.size === 2);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(text.value, "Zweiter Gedanke, mit Zusatz");
  press();
  await settled(() => text.value === "");
  assert.deepEqual(
    [...stored.values()].map((note) => note.body),
    ["Erster Gedanke, besser gesagt", "Zweiter Gedanke, mit Zusatz"],
  );
  assert.deepEqual(
    sent.slice(3).map((note) => note.revision),
    [0, 1],
  );
});

test("inzwischen hat ein anderes Gerät diese Notiz geändert: Nichts wird überschrieben, und die Seite sagt es", async () => {
  const text = document.querySelector("textarea");
  text.value = "Dritter Gedanke";
  meanwhile = () => {
    meanwhile = null;
    text.value = "Dritter Gedanke, von hier";
  };
  press();
  await settled(() => stored.size === 3);
  await new Promise((resolve) => setTimeout(resolve, 30));
  const [id, note] = [...stored].at(-1);
  stored.set(id, { ...note, body: "Dritter Gedanke, von dort", revision: 2 });
  press();
  await settled(() => document.querySelector(".p-form-error").textContent);
  assert.match(document.querySelector(".p-form-error").textContent, /Kopieren Sie zuerst/);
  assert.deepEqual([stored.get(id).body, text.value], ["Dritter Gedanke, von dort", "Dritter Gedanke, von hier"]);
});

test("lässt sich der Stand des Modells nicht laden, heisst es «offline», und der nächste Versuch holt ihn", async () => {
  const { currentModel } = await import("../../../web/static/js/plattform/modell.js?nochmals");
  losing = true;
  await assert.rejects(currentModel(), { name: "ApiError", code: "offline" });
  losing = false;
  assert.deepEqual(await currentModel(), MODEL);
});
