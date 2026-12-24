// Der Kopf jeder Seite, wenn die Plattform eingeschaltet ist. Er läuft auch auf allen bisherigen Seiten und darf dort nie etwas aufhalten.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { bodyWith } from "./rahmen.js";

const window = new Window({ url: "https://openahv.test/rechner" });
for (const name of ["document", "location", "localStorage", "sessionStorage", "Node", "CSS", "KeyboardEvent", "MouseEvent"])
  Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
Object.assign(document.body.dataset, { page: "rechner", root: "/", plattform: "an", stufe: "3" });

const { forgetSignIn, rememberSignIn } = await import("../../../web/static/js/plattform/sitzung.js");
const byId = (id) => document.getElementById(id);
const pause = (time) => new Promise((resolve) => setTimeout(resolve, time));

let asked = [];
let answer = null;
globalThis.fetch = (address, options = {}) => {
  const path = new URL(address, location.href).pathname;
  asked.push(`${options.method ?? "GET"} ${path}`);
  return answer(path, options);
};
const PERSON = { id: "p1", name: "Beispielperson G", handle: "beispielperson-g", role: "member", verified: true, can: ["save"], notices: [] };
const signedIn = (member) => async () => Response.json({ signed_in: true, stage: "full", needs: [], ends_at: null, member });

beforeEach(() => {
  forgetSignIn();
  asked = [];
  answer = async (path) => assert.fail(`niemand fragt nach ${path}`);
  document.body.innerHTML = bodyWith("<h1>Selbst rechnen</h1>");
});

// Jede Seite führt das Skript einmal aus. Mit einer neuen Nummer läuft es hier nochmals.
let run = 0;
async function openPage() {
  run += 1;
  await import(`../../../web/static/js/plattform/rahmen.js?lauf=${run}`);
  await pause(20);
}

test("ohne Konto: keine einzige Anfrage, «Anmelden» und «Hilfe» stehen da", async () => {
  await openPage();
  assert.deepEqual(asked, []);
  assert.equal(byId("p-sign-in").hidden, false);
  assert.equal(byId("p-account").hidden, true);
  assert.equal(byId("p-help").hidden, false);
});

test("angemeldet: der Name und nur, was diese Person angeht", async () => {
  rememberSignIn(true);
  answer = signedIn(PERSON);
  await openPage();
  assert.deepEqual(asked, ["GET /api/v1/session"]);
  assert.equal(byId("p-sign-in").hidden, true);
  assert.equal(byId("p-account").hidden, false);
  assert.equal(byId("p-account-name").textContent, "Beispielperson G");
  assert.equal(byId("p-profile").getAttribute("href"), "/person/beispielperson-g");
  const hidden = [...document.querySelectorAll("[data-p-only]")].filter((entry) => entry.hidden).map((entry) => entry.dataset.pOnly);
  assert.deepEqual(hidden, ["team"]);
});

test("Team: die Verwaltung steht da, ein öffentliches Profil nicht", async () => {
  rememberSignIn(false);
  answer = signedIn({ ...PERSON, role: "team", verified: false, handle: null });
  await openPage();
  const shown = [...document.querySelectorAll("[data-p-only]")].filter((entry) => !entry.hidden).map((entry) => entry.dataset.pOnly);
  assert.deepEqual(shown, ["team"]);
});

test("der Server schweigt: Nichts wartet auf ihn, und nichts Falsches steht da", async () => {
  rememberSignIn(true);
  answer = () => new Promise(() => {});
  const outcome = await Promise.race([openPage().then(() => "fertig"), pause(500).then(() => "wartet")]);
  assert.equal(outcome, "fertig", "die Seite wartet auf den Server");
  assert.equal(byId("p-sign-in").hidden, true, "vielleicht ist jemand angemeldet, darum noch kein «Anmelden»");
  assert.equal(byId("p-account").hidden, true);
  assert.equal(byId("p-help").hidden, false);
});

for (const [name, reply] of [
  ["fehlt", async () => Promise.reject(new TypeError("Failed to fetch"))],
  [
    "schickt die Startseite mit Status 200",
    async () => new Response("<!doctype html><title>Start</title>", { headers: { "Content-Type": "text/html" } }),
  ],
  ["macht Pause", async () => Response.json({ error: { code: "paused", field: null, retry_after: null, task: null } }, { status: 503 })],
])
  test(`der Server ${name}: «Anmelden» steht da, ohne Fehler`, async () => {
    rememberSignIn(true);
    answer = reply;
    await openPage();
    assert.equal(byId("p-sign-in").hidden, false);
    assert.equal(byId("p-account").hidden, true);
  });

test("die Sitzung ist abgelaufen: Dieses Gerät vergisst sie und fragt nie wieder", async () => {
  rememberSignIn(true);
  answer = async () => Response.json({ signed_in: false, stage: "none", needs: [], ends_at: null, member: null });
  await openPage();
  assert.equal(byId("p-sign-in").hidden, false);
  await openPage();
  assert.equal(asked.length, 1);
});

test("das Menü des Kontos schliesst mit Escape und mit einem Klick daneben", async () => {
  rememberSignIn(true);
  answer = signedIn(PERSON);
  await openPage();
  const account = byId("p-account");
  account.open = true;
  account.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.equal(account.open, false);
  assert.equal(document.activeElement, account.querySelector("summary"));
  account.open = true;
  account.querySelector("ul").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  assert.equal(account.open, true);
  document.querySelector("main").dispatchEvent(new MouseEvent("click", { bubbles: true }));
  assert.equal(account.open, false);
});

test("abmelden: Der Server vergisst die Sitzung, dann dieses Gerät", async () => {
  rememberSignIn(true);
  answer = signedIn(PERSON);
  await openPage();
  answer = async () => new Response(null, { status: 204 });
  byId("p-sign-out").click();
  await pause(20);
  assert.equal(asked.at(-1), "DELETE /api/v1/session");
  assert.equal(localStorage.length + sessionStorage.length, 0);
  assert.equal(byId("p-account").hidden, true);
});
