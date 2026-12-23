// Seiten, in die der Server Titel und Vorschau setzt.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { db, secondDb } from "../../src/plattform/index.js";
import { ApiError } from "../../src/rahmen/fehler.js";
import { PAGE_POLICY } from "../../src/rahmen/kopfzeilen.js";
import { newServer } from "../hilfe/server.js";

const CODE = "([2-9A-HJKMNP-TV-Z]{6})";
const FOUND = {
  K7M2QX: {
    status: 200,
    title: "Vorschlag von Beispielperson A: Kosten verteilen",
    description: "Nicht von OpenAHV. Spricht in eigenem Namen.",
    image: "/bild/vorschlag.png",
    index: true,
  },
  R4TW8H: { status: 200, title: `"><script>alert(1)</script> $& $1 ${"x".repeat(400)}`, description: `' onload='x' <b>\n\n fett`, index: true },
  N9CF3P: { status: 410, index: false },
  Q5KB9T: { status: 200, index: false },
};
const parts = {
  oeffentlich: {
    routes: {},
    pages: [
      {
        pattern: new RegExp(`^/vorschlag/${CODE}(?:/([1-9]\\d{0,3}))?$`),
        file: "vorschlag.html",
        stage: 2,
        publicFrom: 3,
        preview: async ([code]) => FOUND[code] ?? null,
      },
    ],
  },
};

test("setzt Titel, Beschreibung und Bild, mit der richtigen Adresse", async () => {
  const server = await newServer({ parts });
  const page = await server.page("/vorschlag/K7M2QX/2");
  assert.equal(page.status, 200);
  assert.match(page.text, /<title>Vorschlag von Beispielperson A: Kosten verteilen · OpenAHV<\/title>/);
  assert.match(page.text, /<meta name="description" content="Nicht von OpenAHV\. Spricht in eigenem Namen\.">/);
  assert.match(page.text, /<meta property="og:title" content="Vorschlag von Beispielperson A: Kosten verteilen">/);
  assert.match(page.text, /<meta property="og:url" content="https:\/\/openahv\.test\/vorschlag\/K7M2QX\/2">/);
  assert.match(page.text, /<meta property="og:image" content="https:\/\/openahv\.test\/bild\/vorschlag\.png">/);
  assert.equal(page.text.match(/<title>/g).length, 1);
  assert.equal(page.headers.get("X-Robots-Tag"), null);
});

test("fremder Text bleibt Text und ist kurz", async () => {
  const server = await newServer({ parts });
  const { text } = await server.page("/vorschlag/R4TW8H");
  assert.doesNotMatch(text, /<script>|<b>|onload='/);
  assert.match(text, /&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt; \$&amp; \$1/);
  assert.ok(/<title>([^<]*)<\/title>/.exec(text)[1].length < 330);
});

test("Gelöschtes gibt 410 ohne Titel, Unbekanntes 404 mit der Fehlerseite", async () => {
  const server = await newServer({ parts });
  const gone = await server.page("/vorschlag/N9CF3P");
  assert.equal(gone.status, 410);
  assert.match(gone.text, /<title>Rahmen · OpenAHV<\/title>/);
  assert.match(gone.text, /<meta name="robots" content="noindex">/);
  for (const path of ["/vorschlag/AAAAAA", "/vorschlag/klein1", "/vorschlag/K7M2QX/0", "/vorschlag/K7M2QX/2/3", "/vorschlag/", "/person/niemand"]) {
    const missing = await server.page(path);
    assert.equal(missing.status, 404, path);
    assert.match(missing.text, /Nicht gefunden/);
  }
});

test("vor der Stufe gibt es die Seite nicht, und bis sie für alle offen ist, verrät sie keinen Titel", async () => {
  assert.equal((await (await newServer({ parts, stage: 1 })).page("/vorschlag/K7M2QX")).status, 404);
  const closed = await (await newServer({ parts, stage: 2 })).page("/vorschlag/K7M2QX");
  assert.equal(closed.status, 200);
  assert.doesNotMatch(closed.text, /Beispielperson/);
  assert.equal(closed.headers.get("X-Robots-Tag"), "noindex");
  assert.equal((await (await newServer({ parts, stage: 2 })).page("/vorschlag/AAAAAA")).status, 200, "auch hier kein Hinweis, ob es ihn gibt");
  assert.equal((await (await newServer({ parts, platform: "off" })).page("/vorschlag/K7M2QX")).status, 404);
});

test("bei Pause oder Störung kommt der Rahmen ohne Vorschau", async () => {
  const server = await newServer({ parts });
  await db.run("UPDATE switch SET is_on = 0 WHERE name = 'platform'");
  assert.doesNotMatch((await server.page("/vorschlag/K7M2QX")).text, /Beispielperson/);
  await db.run("UPDATE switch SET is_on = 1 WHERE name = 'platform'");
  await secondDb.run("UPDATE gate SET is_open = 0");
  const locked = await server.page("/vorschlag/K7M2QX");
  assert.equal(locked.status, 200);
  assert.doesNotMatch(locked.text, /Beispielperson/);
  const broken = await newServer({
    parts: {
      oeffentlich: { routes: {}, pages: [{ ...parts.oeffentlich.pages[0], preview: async () => Promise.reject(new ApiError("unavailable")) }] },
    },
  });
  assert.equal((await broken.page("/vorschlag/K7M2QX")).status, 200);
});

test("niemand kann eine Seite einbetten, und die Regel ist dieselbe wie im gebauten Rahmen", async () => {
  const server = await newServer({ parts });
  const { headers } = await server.page("/vorschlag/K7M2QX");
  assert.equal(headers.get("X-Frame-Options"), "DENY");
  assert.equal(headers.get("Content-Security-Policy"), `${PAGE_POLICY}; frame-ancestors 'none'`);
  const frame = readFileSync(new URL("../../../web/templates/frame.html", import.meta.url), "utf8");
  assert.ok(frame.includes(`content="${PAGE_POLICY}"`));
});

test("HEAD gibt dasselbe ohne Inhalt, andere Methoden gibt es nicht", async () => {
  const server = await newServer({ parts });
  const head = await server.page("/vorschlag/K7M2QX", { method: "HEAD" });
  assert.deepEqual([head.status, head.text], [200, ""]);
  assert.equal((await server.page("/vorschlag/K7M2QX", { method: "POST" })).status, 404);
});
