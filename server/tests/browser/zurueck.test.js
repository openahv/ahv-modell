// Die Ersatzcodes stehen auf einer Seite, die auch ohne Konto geht. Wer sich danach abmeldet, darf sie mit «Zurück» nicht wiederfinden, denn der Browser
// holt die Seite so aus seinem Speicher, wie sie war. Hier läuft darum nicht die Vorschau, sondern die Seite, wie sie online ist.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/konto-erstellen" });
for (const name of ["document", "location", "history", "sessionStorage", "Node", "HTMLElement", "CSS"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
Object.assign(document.body.dataset, { root: "/", plattform: "an", stufe: "3" });

const TEXTS = new URL("../../../web/texts/de/plattform/", import.meta.url);
const CODES = Array.from({ length: 10 }, (_, index) => `${index + 1}-GEHEI-MCODE`);
let answers = {};
globalThis.fetch = async (address, { method = "GET" } = {}) => {
  const texts = /texte-([a-z-]+)\.json$/.exec(address)?.[1];
  if (texts) return Response.json(parse(readFileSync(new URL(`${texts}.yaml`, TEXTS), "utf8")));
  const answer = answers[`${method} ${new URL(address, location.href).pathname.replace("/api/v1", "")}`];
  assert.ok(answer, `unerwartete Anfrage ${method} ${address}`);
  return Response.json(answer);
};
const restored = [];
globalThis.addEventListener = (type, listener) => type === "pageshow" && restored.push(listener);
const until = async (check) => {
  for (let round = 0; round < 500 && !check(); round += 1) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(check(), document.querySelector("main").textContent.slice(0, 300));
};

test("abgemeldet, dann «Zurück»: Von den Ersatzcodes steht nichts mehr da", async (t) => {
  document.body.innerHTML = '<main><div data-platz=""></div></main>';
  const place = document.querySelector("[data-platz]");
  const reloads = [];
  t.mock.method(window.location, "reload", () => reloads.push(place.textContent));
  const member = { id: "p1", name: "Neue Person", handle: null, role: "member", verified: false, can: ["save"], notices: [] };
  answers = {
    "GET /session": { signed_in: true, stage: "full", needs: [], ends_at: null, member },
    "GET /account/factors": {
      email: "neu@beispiel.test",
      passkeys: [],
      app: false,
      recovery_codes_left: 0,
      recovery_codes_open: null,
      password: false,
    },
    "POST /account/factors/recovery": { codes: CODES, made_at: "2027-06-01T08:00:00.000Z" },
  };
  sessionStorage.setItem("openahv.eroeffnen", JSON.stringify({ step: "zugang", email: "neu@beispiel.test" }));
  await import("../../../web/static/js/plattform/konten/konto-erstellen.js");
  await until(() => place.textContent.includes(CODES[9]));

  // Auf der nächsten Seite meldet sich die Person ab. Diese hier liegt im Speicher und hört nichts davon
  // biome-ignore lint/suspicious/noDocumentCookie: steht hier für die andere Seite
  document.cookie = "__Host-openahv-da=; Path=/; Secure; Max-Age=0";
  for (const listener of restored) listener({ persisted: true });
  await until(() => reloads.length > 0);
  assert.deepEqual(reloads, [""], "schon vor dem Neuladen ist die Seite leer");
});
