// Passwörter: wie sie geschützt sind und welche der Server ablehnt.

import assert from "node:assert/strict";
import { argon2Sync } from "node:crypto";
import { test } from "node:test";
import { isCommon } from "../../src/konten/haeufig.js";
import { checkPassword } from "../../src/konten/regeln.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { hashPassword, verifyPassword } from "../../src/plattform/passwort.js";

const MAIL = "person@beispiel.test";

test("Argon2id mit 19 MiB und 2 Durchläufen, jedes Mal mit neuem Salz", async () => {
  const [first, second] = [await hashPassword("ein langer Satz als Passwort"), await hashPassword("ein langer Satz als Passwort")];
  assert.match(first, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$[\w+/]{22}\$[\w+/]{43}$/);
  assert.notEqual(first, second);
  assert.equal(await verifyPassword(first, "ein langer Satz als Passwort"), true);
  assert.equal(await verifyPassword(first, "ein langer Satz als passwort"), false);
});

test("die Rechnung ist dieselbe wie im eingebauten Argon2id von Node", async () => {
  const hash = await hashPassword("Zürich, 23 Grad");
  const [, , , , salt, tag] = hash.split("$");
  const again = argon2Sync("argon2id", {
    message: "Zürich, 23 Grad",
    nonce: Buffer.from(salt, "base64"),
    parallelism: 1,
    tagLength: 32,
    memory: 19_456,
    passes: 2,
  });
  assert.equal(again.toString("base64").replace(/=+$/, ""), tag);
});

test("dasselbe Zeichen anders geschrieben ist dasselbe Passwort", async () => {
  const hash = await hashPassword("Caf\u00e9 am Eck");
  assert.equal(await verifyPassword(hash, "Cafe\u0301 am Eck"), true);
});

test("ein kaputter oder masslos teurer Prüfwert stimmt nie", async () => {
  const good = await hashPassword("irgendein Passwort");
  for (const hash of [
    null,
    "",
    "x",
    "$argon2id$",
    good.slice(0, -1),
    good.replace("m=19456", "m=999999"),
    good.replace("t=2", "t=99"),
    good.replace("argon2id", "argon2i"),
  ])
    assert.equal(await verifyPassword(hash, "irgendein Passwort"), false, String(hash));
});

// Aus bekannten Listen häufiger Passwörter, dazu, was man hierzulande tippt
const COMMON =
  `12345678 123456789 1234567890 11111111 00000000 12341234 87654321 password password1 Password1! P@ssw0rd passwort Passwort1 passwort123
qwertyui qwertz123 qwerty123 1q2w3e4r asdfghjkl yxcvbnm1 iloveyou iloveyou1 sunshine princess1 football1 baseball superman1 trustno1 welcome1
Welcome2026 letmein1 dragon123 monkey123 michael1 jennifer computer starwars1 whatever samsung1 hallo123 hallohallo schatz123 geheim123
Sommer2026! Winter2027 Schweiz1291 Zürich2027 fcbasel1893 Fussball10 abcdefgh abcd1234 aaaaaaaa 01.01.1980 19801231 0791234567 admin123 test1234`.split(
    /\s+/,
  );
const missed = COMMON.filter((password) => !isCommon(password));

test("häufige Passwörter fallen auch ohne Netz durch", () => {
  assert.deepEqual(missed, []);
});

test("gute Passwörter gehen, auch einfache Sätze", () => {
  const good = [
    "drei blaue Velos im Regen",
    "Kaffee um halb sieben",
    "xK7-mQ2-pLw",
    "Mein Hund heisst Balu und bellt",
    "korrektpferdbatterie",
    "Sommerferien am Bodensee",
    "8Fische,2Boote",
    "ZugfahrtNachChur!",
  ];
  assert.deepEqual(good.filter(isCommon), []);
});

const digest = async (text) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text))), (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
const refuses = (promise) => assert.rejects(promise, (error) => error.code === "invalid" && error.field === "password");

test("ein gestohlenes Passwort wird abgelehnt, und hinaus gehen nur fünf Zeichen eines Prüfwerts", async (t) => {
  t.after(() => setOutside());
  const stolen = "drei blaue Velos im Regen";
  const asked = [];
  setOutside(async (url) => {
    asked.push(url);
    return new Response(`0000000000000000000000000000000000A:3\r\n${(await digest(stolen)).slice(5)}:42\r\n`);
  });
  await refuses(checkPassword(stolen, MAIL));
  await checkPassword("vier gelbe Velos im Schnee", MAIL);
  for (const url of asked) assert.match(url, /^https:\/\/api\.pwnedpasswords\.com\/range\/[0-9A-F]{5}$/);
});

test("Füllzeilen zählen nicht, und ohne den Dienst geht es weiter", async (t) => {
  t.after(() => setOutside());
  const password = "drei blaue Velos im Regen";
  setOutside(async () => new Response(`${(await digest(password)).slice(5)}:0`));
  await checkPassword(password, MAIL);
  setOutside(async () => new Response("", { status: 503 }));
  await checkPassword(password, MAIL);
  setOutside();
  await checkPassword(password, MAIL);
});

test("ein häufiges lehnt der Server auch dann ab, wenn der Dienst für gestohlene schweigt", async () => {
  setOutside();
  for (const password of ["passwort", "Passwort123", "sommer2027", "12345678"]) await refuses(checkPassword(password, MAIL));
});

test("die eigene Mail und der Name der Seite sind kein Passwort", async () => {
  setOutside();
  for (const password of ["person@beispiel.test", "Person@Beispiel.test", "OpenAHV-2027", "Open-AHV-ist-gut"])
    await refuses(checkPassword(password, MAIL));
  await refuses(checkPassword("vorname.name", "vorname.name@beispiel.test"));
});
