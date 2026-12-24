// Eine Seite für Angemeldete, während sich etwas ändert: abmelden, «Zurück», ein zweites Fenster, ein Server, der schweigt. Zwei Dinge gelten immer. Wer
// sich abgemeldet hat, hinterlässt nichts, was die nächste Person sieht. Und wessen Sitzung nur abgelaufen ist, verliert keinen Text.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { afterEach, beforeEach, test } from "node:test";
import { Window } from "happy-dom";
import { parse } from "yaml";

const window = new Window({ url: "https://openahv.test/arbeitsplatz" });
for (const name of ["document", "location", "Node", "CSS"]) Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
Object.assign(document.body.dataset, { root: "/", plattform: "an", stufe: "3" });

const TEXTS = new URL("../../../web/texts/de/plattform/", import.meta.url);
const pause = (time = 30) => new Promise((resolve) => setTimeout(resolve, time));
// Wartet, bis es stimmt, höchstens fünf Sekunden. Auf einem ausgelasteten Gerät dauert alles länger. Dass etwas ausbleibt, prüft danach eine feste Pause.
async function until(check) {
  for (let round = 0; round < 500 && !check(); round += 1) await pause(10);
  await pause();
}
const memberOf = (id) => ({ id, name: `Beispielperson ${id}`, handle: null, role: "member", verified: true, can: ["save"], notices: [] });
let who = "p1"; // wen der Server kennt. Null: die Sitzung ist abgelaufen
let before = null; // worauf die nächste Antwort wartet
let silent = false;
let asked = 0;
globalThis.fetch = async (address) => {
  const texts = /texte-([a-z-]+)\.json$/.exec(address)?.[1];
  if (texts) return Response.json(parse(readFileSync(new URL(`${texts}.yaml`, TEXTS), "utf8")));
  asked += 1;
  const answer = { signed_in: who !== null, stage: who === null ? "none" : "full", needs: [], ends_at: null, member: who && memberOf(who) };
  const waiting = before;
  before = null;
  await waiting;
  if (silent) throw new TypeError("Failed to fetch");
  return Response.json(answer);
};

// Jedes Fenster führt alle Skripte für sich aus: eigenes Gedächtnis, eigene Zuhörer, dasselbe Cookie. Wer in einem Fenster etwas lädt, bleibt darin.
registerHooks({
  resolve(name, context, next) {
    const found = next(name, context);
    const number = /\?fenster=\d+$/.exec(context.parentURL ?? "")?.[0];
    return number && found.url.includes("/js/plattform/") ? { ...found, url: found.url + number } : found;
  },
});
const channels = [];
const { BroadcastChannel } = globalThis;
globalThis.BroadcastChannel = class extends BroadcastChannel {
  constructor(name) {
    super(name);
    channels.push(this);
  }
};
let opened = 0;
async function newWindow() {
  opened += 1;
  const restored = [];
  globalThis.addEventListener = (type, listener) => type === "pageshow" && restored.push(listener);
  const folder = "../../../web/static/js/plattform";
  const { forgetSignIn, onSessionChange, rememberSignIn } = await import(`${folder}/sitzung.js?fenster=${opened}`);
  const { startPage } = await import(`${folder}/bausteine.js?fenster=${opened}`);
  return { forgetSignIn, onSessionChange, rememberSignIn, startPage, back: () => restored.forEach((listener) => void listener({ persisted: true })) };
}

// So sieht das Merkzeichen aus, nachdem sich seither jemand neu angemeldet hat. Eine Seite im Speicher des Browsers hört davon nichts.
const signedInSince = (number) => {
  // biome-ignore lint/suspicious/noDocumentCookie: steht hier für ein anderes Fenster
  document.cookie = `__Host-openahv-da=eigen.${number}; Path=/; Secure`;
};
const place = () => document.querySelector("[data-platz]");

let reloads = [];
beforeEach((context) => {
  // biome-ignore lint/suspicious/noDocumentCookie: Jeder Test beginnt ohne Konto.
  document.cookie = "__Host-openahv-da=; Path=/; Secure; Max-Age=0";
  [who, before, silent, asked, reloads] = ["p1", null, false, 0, []];
  document.body.innerHTML = '<main><div data-platz=""></div></main>';
  // Was im Moment des Neuladens noch dasteht, sieht man, bis die neue Seite da ist.
  context.mock.method(window.location, "reload", () => reloads.push(place().textContent));
});
afterEach(() => {
  for (const channel of channels.splice(0)) channel.close();
});

async function openWithNote() {
  const here = await newWindow();
  here.rememberSignIn(true);
  const page = await here.startPage("gemeinsam", { needs: "member" });
  assert.equal(page.member.id, "p1");
  page.place.append("Private Notiz");
  asked = 0;
  return here;
}

test("abgemeldet, dann «Zurück»: Das Private ist weg, noch bevor die Seite neu lädt", async () => {
  const here = await openWithNote();
  here.forgetSignIn({ signedOut: true });
  here.back();
  await until(() => reloads.length);
  assert.deepEqual([reloads, asked], [[""], 0]);
});

test("nur abgelaufen, dann «Zurück»: Der Text steht noch da", async () => {
  const here = await openWithNote();
  here.forgetSignIn();
  here.back();
  await pause();
  assert.deepEqual([reloads, asked, place().textContent], [[], 0, "Private Notiz"]);
});

test("«Zurück», und seither ist nichts geschehen: Die Seite bleibt, und niemand fragt den Server", async () => {
  const here = await openWithNote();
  here.back();
  await pause();
  assert.deepEqual([reloads, asked, place().textContent], [[], 0, "Private Notiz"]);
});

test("«Zurück», seither neu angemeldet: Dieselbe Person behält alles, jemand anderes sieht nichts davon", async () => {
  const here = await openWithNote();
  signedInSince("aaaaaaaa");
  here.back();
  await until(() => asked === 1);
  assert.deepEqual([reloads, asked, place().textContent], [[], 1, "Private Notiz"]);
  who = "p2";
  signedInSince("bbbbbbbb");
  here.back();
  await until(() => reloads.length);
  assert.deepEqual([reloads, asked], [[""], 2]);
});

test("«Zurück», seither neu angemeldet, und der Server schweigt: Im Zweifel ist das Private weg", async () => {
  const here = await openWithNote();
  signedInSince("cccccccc");
  silent = true;
  here.back();
  await until(() => reloads.length);
  assert.deepEqual(reloads, [""]);
});

test("im anderen Fenster neu angemeldet, und die Antwort kommt nicht an: Hier bleibt der Text stehen", async () => {
  await openWithNote();
  const other = await newWindow();
  silent = true;
  other.rememberSignIn(true);
  await until(() => asked === 1);
  assert.deepEqual([reloads, asked, place().textContent], [[], 1, "Private Notiz"]);
});

test("während die Seite lädt, meldet sich im anderen Fenster jemand ab: Die alte Antwort zählt nicht mehr", async () => {
  const here = await newWindow();
  here.rememberSignIn(true);
  const other = await newWindow();
  const { promise, resolve: answerNow } = Promise.withResolvers();
  before = promise;
  const heard = new Promise((resolve) => here.onSessionChange(resolve));
  const loading = here.startPage("gemeinsam", { needs: "member" });
  await until(() => asked === 1);
  assert.match(place().textContent, /geladen/, "eine leere Seite hielte jemand für «nicht angemeldet»");
  other.forgetSignIn({ signedOut: true });
  await heard;
  answerNow();
  assert.ok((await loading) === null, "die Seite zeigt noch die Person von vorhin"); // «equal» schriebe beim Scheitern den ganzen Baum der Seite aus
  assert.match(place().textContent, /anmelden/i);
  assert.doesNotMatch(place().textContent, /geladen/);
  await pause();
  assert.deepEqual(reloads, []);
});

for (const [name, fails] of [
  ["", false],
  [", auch wenn die erste Frage scheitert", true],
])
  test(`während die Seite lädt, meldet sich im anderen Fenster jemand anderes an: Sie gehört dieser Person${name}`, async () => {
    const here = await newWindow();
    here.rememberSignIn(true);
    const other = await newWindow();
    const { promise, resolve: answerNow, reject: breakNow } = Promise.withResolvers();
    before = promise;
    const loading = here.startPage("gemeinsam", { needs: "member" });
    await until(() => asked === 1);
    who = "p2";
    other.rememberSignIn(true);
    await until(() => asked === 2);
    if (fails) breakNow(new TypeError("Failed to fetch"));
    else answerNow();
    const page = await loading;
    assert.equal(page?.member.id, "p2");
    await pause();
    assert.deepEqual([reloads, asked], [[], 2]);
  });
