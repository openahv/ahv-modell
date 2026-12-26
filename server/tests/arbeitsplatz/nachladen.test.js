// Der Kopf jeder Seite lädt die privaten Notizen nach, aber nur für Angemeldete. Ohne Konto geht keine einzige Anfrage hinaus.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";
import { bodyWith } from "../browser/rahmen.js";

const window = new Window({ url: "https://openahv.test/rechner" });
for (const name of ["document", "location", "Node", "CSS", "MutationObserver", "ResizeObserver"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
globalThis.addEventListener = window.addEventListener.bind(window);
Object.assign(document.body.dataset, { page: "rechner", root: "/", plattform: "an", stufe: "3" });

const texts = (part) => parse(readFileSync(new URL(`../../../web/texts/de/plattform/${part}.yaml`, import.meta.url), "utf8"));
const PERSON = { id: "p1", name: "Beispielperson G", handle: null, role: "member", verified: true, can: ["save"], notices: [] };
const asked = [];
globalThis.fetch = async (address) => {
  const path = new URL(address, location.href).pathname;
  asked.push(path);
  const [, part] = /texte-([\w-]+)\.json$/.exec(path) ?? [];
  if (part) return Response.json(texts(part));
  if (path.endsWith("/modell.json")) return Response.json({ version: "2.0.0", commit: "0".repeat(40) });
  if (path === "/api/v1/notes") return Response.json({ items: [], next: null, as_of: "2027-01-01T00:00:00.000Z" });
  return Response.json({ signed_in: true, stage: "full", needs: [], ends_at: null, member: PERSON });
};
const { rememberSignIn } = await import("../../../web/static/js/plattform/sitzung.js");

let run = 0;
async function openPage() {
  run += 1;
  document.body.innerHTML = bodyWith("<h1>Selbst rechnen</h1>");
  await import(`../../../web/static/js/plattform/rahmen.js?lauf=${run}`);
}
const until = async (check, what) => {
  for (let round = 0; round < 500; round += 1) {
    if (check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.fail(what);
};

test("ohne Konto kommt nichts, angemeldet kommen die eigenen Notizen nach", async () => {
  const entry = texts("notizen")["seite.menue"];
  await openPage();
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.deepEqual(asked, []);
  assert.ok(!document.body.textContent.includes(entry));
  rememberSignIn(true);
  await openPage();
  await until(() => document.getElementById("p-account").textContent.includes(entry), "Der Eintrag im Menü fehlt");
  await until(() => asked.includes("/api/v1/notes"), "Niemand holt die Notizen");
});
