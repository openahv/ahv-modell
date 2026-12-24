// Der «Link zurück» holt Adressen, die jemand eingetippt hat. Hier steht, was er nicht holt. Dazu Domains und Namen, die täuschen sollen.

import assert from "node:assert/strict";
import { test } from "node:test";
import { pageOf, publicUrl } from "../../src/konten/abruf.js";
import { distance, hasForeignLetters, isPrivateMail, lookalikeOf, rootOf } from "../../src/konten/domains.js";
import { cleanName, coreOf, isName, slugOf } from "../../src/konten/namen.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { newServer } from "../hilfe/server.js";

const INTERNAL =
  `https://localhost/ https://localhost.localdomain.local/ https://127.0.0.1/ https://127.1/ https://0x7f.0.0.1/ https://2130706433/ https://017700000001/
  https://0/ https://10.0.0.1/ https://192.168.1.1/ https://172.16.0.1/ https://169.254.169.254/latest/meta-data/ https://100.100.100.200/ https://[::1]/ https://[::ffff:127.0.0.1]/
  https://[fd00::1]/ https://metadata.google.internal/ https://router.lan/ https://drucker.local/ https://server.corp/ https://intranet/ https://a.home.arpa/ https://x.onion/
  https://beispiel.test/ https://localhost./ https://beispiel.ch./ https://1.1.1.1/ https://١٢٧.0.0.1/ https://127。0。0。1/`.split(/\s+/);

test("interne Adressen gehen in keiner Schreibweise", () => {
  for (const address of INTERNAL) assert.equal(publicUrl(address), null, address);
});

test("nur https, ohne Port, ohne Anmeldung in der Adresse", () => {
  for (const address of [
    "http://beispiel.ch/",
    "ftp://beispiel.ch/",
    "file:///etc/passwd",
    "javascript:alert(1)",
    "data:text/html,x",
    "https://beispiel.ch:8443/",
    "https://benutzer:geheim@beispiel.ch/",
    "https://benutzer@beispiel.ch/",
    `https://beispiel.ch/${"x".repeat(500)}`,
    "",
    "https://",
    "https://keinpunkt/",
  ])
    assert.equal(publicUrl(address), null, address);
  assert.equal(publicUrl(" www.beispiel.ch/team#anna ").href, "https://www.beispiel.ch/team");
  assert.equal(publicUrl("https://bücher.ch/").hostname, "xn--bcher-kva.ch");
});

const page = (text, options = {}) => new Response(text, { status: 200, headers: { "Content-Type": "text/html" }, ...options });
const redirect = (to) => new Response(null, { status: 302, headers: { Location: to } });
async function withNet(t, answers) {
  await newServer();
  const asked = [];
  setOutside(async (url, options) => {
    asked.push(url);
    assert.equal(options.redirect, "manual");
    assert.deepEqual(Object.keys(options.headers).sort(), ["Accept", "User-Agent"], "mehr erfährt die fremde Seite nicht");
    return answers(url);
  });
  t.after(() => setOutside());
  return asked;
}

test("jede Weiterleitung wird neu geprüft, nach dreien ist Schluss", async (t) => {
  for (const address of INTERNAL.slice(0, 8)) {
    const asked = await withNet(t, () => redirect(address));
    assert.deepEqual(await pageOf("https://beispiel.ch/"), { state: "missing" }, address);
    assert.equal(asked.length, 1, `${address} wurde geholt`);
  }
  const asked = await withNet(t, (url) => redirect(`${url}x`));
  assert.deepEqual(await pageOf("https://beispiel.ch/"), { state: "missing" });
  assert.equal(asked.length, 4);
  await withNet(t, (url) => (url.endsWith("/ziel") ? page("da") : redirect("/ziel")));
  assert.equal((await pageOf("https://beispiel.ch/")).text, "da");
});

test("die eigene Seite zählt nie, sonst fände sich der Link immer", async (t) => {
  const asked = await withNet(t, () => page("https://openahv.test/person/K7M2QX"));
  await newServer({ hosts: ["openahv.ch"] });
  for (const address of ["https://openahv.ch/person/K7M2QX", "https://www.openahv.ch/", "https://alt.openahv.ch/"])
    assert.deepEqual(await pageOf(address), { state: "missing" });
  assert.deepEqual(asked, []);
});

test("riesige und endlose Seiten brechen ab", async (t) => {
  let sent = 0;
  const endless = () =>
    new ReadableStream({
      pull(controller) {
        sent += 100_000;
        controller.enqueue(new Uint8Array(100_000).fill(97));
      },
    });
  await withNet(t, () => page(endless()));
  const { state, text } = await pageOf("https://beispiel.ch/");
  assert.deepEqual([state, text.length], ["read", 1_000_000]);
  assert.ok(sent < 2_000_000, `${sent} Bytes geholt`);
});

test("eine Seite, die schweigt, hält den Server nicht auf", async (t) => {
  await newServer();
  setOutside((_url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))));
  t.after(() => setOutside());
  const started = performance.now();
  assert.deepEqual(await pageOf("https://beispiel.ch/"), { state: "closed" });
  assert.ok(performance.now() - started < 7000);
});

test("gibt es nicht, darf ich nicht lesen und ist da sind drei verschiedene Antworten", async (t) => {
  for (const [status, state] of [
    [404, "missing"],
    [410, "missing"],
    [403, "closed"],
    [999, "closed"],
    [503, "closed"],
  ]) {
    await withNet(t, () => (status === 999 ? { status, ok: false, headers: new Headers(), body: null } : page("", { status })));
    assert.equal((await pageOf("https://beispiel.ch/")).state, state, status);
  }
  await withNet(t, () => {
    throw new TypeError("fetch failed");
  });
  assert.equal((await pageOf("https://gibt-es-nicht.ch/")).state, "missing");
});

test("private Postfächer sind keine Organisation", () => {
  for (const domain of [
    "gmail.com",
    "googlemail.com",
    "gmx.ch",
    "gmx.net",
    "bluewin.ch",
    "outlook.com",
    "hotmail.ch",
    "yahoo.fr",
    "proton.me",
    "icloud.com",
    "web.de",
    "mailinator.com",
    "mail.gmx.ch",
  ])
    assert.equal(isPrivateMail(domain), true, domain);
  for (const domain of ["unisg.ch", "student.unisg.ch", "parl.ch", "green-economy.ch", "web.ch", "beispiel-verband.ch"])
    assert.equal(isPrivateMail(domain), false, domain);
});

test("eine ähnliche Domain fällt auf, eine echte nicht", () => {
  for (const [domain, meant] of [
    ["unisg.com", "unisg.ch"],
    ["un1sg.ch", "unisg.ch"],
    ["uinsg.ch", "unisg.ch"],
    ["uni-sg.ch", "unisg.ch"],
    ["ethz-zuerich.ch", "ethz.ch"],
    ["uzh-mail.ch", "uzh.ch"],
    ["uzh.ch.beispiel.com", "uzh.ch"],
    ["avenir-suise.ch", "avenir-suisse.ch"],
    ["economiesuise.ch", "economiesuisse.ch"],
    ["parl-ch.com", "parl.ch"],
  ])
    assert.equal(lookalikeOf(domain), meant, domain);
  for (const domain of ["unisg.ch", "student.unisg.ch", "bsv.admin.ch", "beispiel-verband.ch", "bucher.ch", "gemeinde-chur.ch"])
    assert.equal(lookalikeOf(domain), null, domain);
  assert.equal(lookalikeOf("beispielverbamd.ch", ["beispielverband.ch"]), "beispielverband.ch", "auch neben Domains, die das Team kennt");
  assert.equal(hasForeignLetters(publicUrl("https://unіsg.ch/").hostname), true, "mit kyrillischem і");
  assert.equal(rootOf("www.law.ox.ac.uk"), "ox.ac.uk");
  assert.equal(distance("kitten", "sitting"), 3);
});

test("Namen stehen in lateinischer Schrift, mit allen Akzenten, die es hier gibt", () => {
  for (const name of [
    "Beispielperson A",
    "Zoë D’Amico-Müller",
    "Łukasz Żółć",
    "Nguyễn Văn An",
    "Şükrü Öz",
    "José Mª García",
    "Prof. Dr. Anna O'Neill",
  ].map(cleanName))
    assert.equal(isName(name), true, name);
  for (const name of [
    "Аnna Muster",
    "Anna Mυster",
    "Anna Muster 🙂",
    "Anna1",
    "@anna",
    "Anna\u200bMuster",
    "安娜",
    "ᴀnna",
    "<b>Anna</b>",
    "",
    " ",
  ].map(cleanName))
    assert.equal(isName(name), false, name);
  assert.equal(cleanName("  Ａｎｎａ   Muster "), "Anna Muster", "breite Zeichen werden gewöhnliche");
});

test("zwei Namen, die gleich aussehen, haben denselben Kern", () => {
  for (const [a, b] of [
    ["Anna Müller", "anna muller"],
    ["Anna Müller", "Müller Anna"],
    ["Łukasz Beispiel", "Lukasz Beispiel"],
    ["Anna-Maria Muster", "Anna Maria Muster"],
    ["Zoe D’Amico", "Zoë D'Amico"],
  ])
    assert.equal(coreOf(a), coreOf(b), `${a} / ${b}`);
  assert.notEqual(coreOf("Anna Muster"), coreOf("Anna Mustermann"));
});

test("die Adresse des Profils entsteht aus dem Namen", () => {
  for (const [name, slug] of [
    ["Beispielperson A", "beispielperson-a"],
    ["Zoë D’Amico-Müller", "zoe-damico-mueller"],
    ["Łukasz Żółć", "lukasz-zolc"],
    ["Bo", "person-bo"],
    ["Ø. Å", "o-a"],
    ["X".repeat(80), "x".repeat(36)],
  ]) {
    assert.equal(slugOf(name), slug);
    assert.match(slugOf(name), /^[a-z][a-z0-9-]{2,39}$/);
  }
});
