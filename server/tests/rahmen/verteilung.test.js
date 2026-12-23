// Jeder Aufruf mit jeder Rolle, in jeder Stufe, mit jeder Bremse. Die Erwartung entsteht aus schnittstelle.yaml, darum gilt der Test auch für Aufrufe,
// die später dazukommen.

import assert from "node:assert/strict";
import { test } from "node:test";
import { db, secondDb } from "../../src/plattform/index.js";
import { CALLS, FORMS } from "../../src/rahmen/aufrufe.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { exampleOf, pathOf } from "../hilfe/beispielwerte.js";
import { newServer, ORIGIN } from "../hilfe/server.js";

// Bausteine, die nur sagen, dass sie an der Reihe waren. So prüft der Test die Verteilung und nicht den Inhalt.
const reached = { "X-Erreicht": "ja" };
const { ApiError } = await import("../../src/rahmen/fehler.js");
const PROBE = {};
for (const call of CALLS) {
  PROBE[call.part] ??= { routes: {} };
  PROBE[call.part].routes[call.id] = async () => {
    throw new ApiError("unavailable", { headers: reached });
  };
}

const PEOPLE = {
  niemand: null,
  "erster Schritt": { id: "neu", member: { factor: "none" }, session: { full: false } },
  "ohne zweiten Faktor": { id: "halb", member: {}, session: { full: false } },
  Konto: { id: "konto", member: {}, session: {} },
  "bestätigte Person": { id: "person", member: { verified: true }, session: {} },
  "bestätigte Person, Faktor alt": { id: "person2", member: { verified: true }, session: { fresh: false } },
  Team: { id: "team", member: { role: "team" }, session: {} },
  "Team, Faktor alt": { id: "team2", member: { role: "team" }, session: { fresh: false } },
  Gesperrt: { id: "gesperrt", member: { verified: true, status: "blocked" }, session: {} },
  "Gesperrtes Team": { id: "gesperrt2", member: { role: "team", status: "blocked" }, session: {} },
};

// Was gelten muss, von Hand aus den Regeln der Schnittstelle abgeleitet und nicht aus dem Code des Kerns.
function expected(call, person, stage) {
  if (call.stage > stage) return "not_found";
  if (call.right === "service") return "not_signed_in";
  const right = call.publicFrom && stage < call.publicFrom ? "member" : call.right;
  if (right === "visitor") return "erreicht";
  if (!person) return "not_signed_in";
  const { member, session } = person;
  if (right !== "first_step" && session.full === false) return "factor_missing";
  if (member.status === "blocked" && !call.whenBlocked) return "blocked";
  if (right === "verified" && !member.verified) return "not_verified";
  if (right === "team" && member.role !== "team") return "not_allowed";
  const mayFirst = right === "first_step" && member.factor === "none";
  if (call.fresh && !mayFirst && (session.full === false || session.fresh === false)) return "fresh_factor_needed";
  return "erreicht";
}

const outcome = (answer) => (answer.headers.get("X-Erreicht") ? "erreicht" : answer.body.error.code);

for (const stage of [1, 2, 3]) {
  test(`Stufe ${stage}: jeder Aufruf mit jeder Rolle`, async () => {
    const server = await newServer({ stage, parts: PROBE });
    await db.run("UPDATE switch SET is_on = 1");
    let checked = 0;
    for (const [name, person] of Object.entries(PEOPLE)) {
      let cookie = null;
      if (person) {
        await addMember(person.id, person.member);
        cookie = await signIn(person.id, person.session);
      }
      for (const call of CALLS) {
        await db.run("DELETE FROM counter");
        const answer = await server.call(call.method, pathOf(call), call.body ? exampleOf(call.body) : null, { cookie });
        assert.equal(outcome(answer), expected(call, person, stage), `${call.id} als «${name}» in Stufe ${stage}`);
        checked += 1;
      }
    }
    assert.equal(checked, CALLS.length * Object.keys(PEOPLE).length);
  });
}

test("ohne eingeschaltete Plattform gibt es keinen einzigen Aufruf", async () => {
  const server = await newServer({ platform: "off", parts: PROBE });
  for (const call of CALLS)
    assert.equal((await server.call(call.method, pathOf(call), call.body ? exampleOf(call.body) : null)).status, 404, call.id);
});

test("unter einer fremden Adresse gibt es nichts, auch nicht für Angemeldete", async () => {
  const server = await newServer({ parts: PROBE });
  await addMember("p1", { verified: true });
  const cookie = await signIn("p1");
  for (const origin of ["https://abc123.openahv.workers.dev", "https://openahv.test.evil.example", "https://openahv.test:8443"]) {
    for (const path of ["/api/v1/profile", "/vorschlag/K7M2QX", "/"]) {
      const answer = await server.page(path, { origin, cookie });
      assert.equal(answer.status, 404, `${origin}${path}`);
      assert.doesNotMatch(answer.text, /Beispielperson/);
    }
  }
});

test("ist der Riegel zu oder fehlt er, geht nichts, auch nicht für das Team", async () => {
  const server = await newServer({ parts: PROBE });
  await addMember("t1", { role: "team" });
  const cookie = await signIn("t1");
  for (const sql of ["UPDATE gate SET is_open = 0", "DELETE FROM gate", "DROP TABLE gate"]) {
    await secondDb.run(sql);
    for (const call of CALLS.filter((entry) => entry.right !== "service")) {
      const answer = await server.call(call.method, pathOf(call), call.body ? exampleOf(call.body) : null, { cookie });
      assert.equal(answer.status, 503, `${call.id} nach ${sql}`);
      assert.equal(answer.body.error.code, "paused");
      assert.ok(answer.headers.get("Retry-After"));
    }
  }
});

test("jede Notbremse hält genau das an, was zu ihr gehört", async () => {
  for (const name of ["platform", "sign_in", "registration", "publishing", "chat", "tickets"]) {
    const server = await newServer({ parts: PROBE });
    await addMember("t1", { role: "team" });
    await addMember("p1", { verified: true });
    await db.run("UPDATE switch SET is_on = 1");
    await db.run("UPDATE switch SET is_on = 0 WHERE name = ?", name);
    const cookies = { team: await signIn("t1"), verified: await signIn("p1") };
    for (const call of CALLS.filter((entry) => entry.right !== "service")) {
      await db.run("DELETE FROM counter");
      const cookie = cookies[call.right] ?? cookies.verified;
      const answer = await server.call(call.method, pathOf(call), call.body ? exampleOf(call.body) : null, { cookie });
      const stopped = (name === "platform" && !call.whenPaused) || call.switch === name || (name === "sign_in" && call.right !== "visitor");
      assert.equal(outcome(answer), stopped ? "paused" : "erreicht", `${call.id} bei angezogener Bremse ${name}`);
    }
  }
});

test("steht die Anmeldung still, gilt auch eine bestehende Sitzung nicht", async () => {
  const seen = [];
  const getSession = async ({ member }) => {
    seen.push(member?.id ?? null);
    return { signed_in: member !== null };
  };
  const server = await newServer({ parts: { konten: { routes: { getSession } } } });
  await addMember("p1");
  const cookie = await signIn("p1");
  await server.call("GET", "/session", null, { cookie });
  await db.run("UPDATE switch SET is_on = 0 WHERE name = 'sign_in'");
  await server.call("GET", "/session", null, { cookie });
  assert.deepEqual(seen, ["p1", null]);
});

test("nichts ändert sich ohne eigene Herkunft", async () => {
  const server = await newServer({ parts: PROBE });
  await addMember("t1", { role: "team", verified: true });
  const cookie = await signIn("t1");
  const attempts = [
    { headers: { Origin: "https://evil.example" } },
    { headers: { Origin: "null" } },
    { headers: { Origin: "" } },
    { headers: { "X-OpenAHV": "" } },
    { headers: { "Sec-Fetch-Site": "cross-site" } },
    { headers: { "Sec-Fetch-Site": "same-site" } },
    { headers: { "Sec-Fetch-Site": "none" } },
  ];
  for (const call of CALLS.filter((entry) => entry.method !== "GET" && entry.right !== "service")) {
    for (const attempt of attempts) {
      const answer = await server.call(call.method, pathOf(call), call.body ? exampleOf(call.body) : null, { cookie, ...attempt });
      assert.equal(answer.status, 403, `${call.id} mit ${JSON.stringify(attempt.headers)}`);
      assert.equal(answer.body.error.code, "wrong_origin");
    }
  }
  const embedded = await server.call("GET", "/profile", null, { cookie, headers: { "Sec-Fetch-Site": "cross-site" } });
  assert.equal(embedded.status, 403);
});

test("unbekannte Adressen und Methoden sehen alle gleich aus", async () => {
  const server = await newServer({ parts: PROBE });
  const texts = new Set();
  for (const [method, path] of [
    ["GET", "/gibt-es-nicht"],
    ["GET", "/"],
    ["PUT", "/session"],
    ["GET", "/documents/zu/viele/teile"],
    ["GET", "/public/documents/klein1"],
    ["GET", "/public/documents/%E0%A4%A"],
    ["DELETE", "/public/outcomes"],
  ]) {
    const answer = await server.call(method, path);
    assert.equal(answer.status, 404, `${method} ${path}`);
    texts.add(answer.text);
  }
  assert.equal(texts.size, 1);
  assert.equal((await server.page("/api/v2/session")).status, 404);
  assert.equal((await server.page("/api")).status, 404);
});

test("ein Inhalt mit falscher Form kommt nie bei einem Baustein an", async () => {
  const server = await newServer({ parts: PROBE });
  await addMember("p1", { verified: true });
  const cookie = await signIn("p1");
  const good = { display_name: "Beispielperson p1", revision: 1 };
  assert.equal((await server.call("PUT", "/profile", good, { cookie })).headers.get("X-Erreicht"), "ja");
  const bad = [
    [{ ...good, role: "team" }, "role"],
    [{ ...good, display_name: "B" }, "display_name"],
    [{ ...good, display_name: "Beispiel\0person" }, "display_name"],
    [{ ...good, revision: "1" }, "revision"],
    [{ ...good, revision: 1.5 }, "revision"],
    [{ ...good, website: "javascript:alert(1)" }, "website"],
    [{ ...good, interests: [{ group: "job", role: "x", paid: "ja" }] }, "interests.0.paid"],
    [{ revision: 1 }, "display_name"],
    ['{"display_name":"Beispielperson p1","revision":1,"__proto__":{"role":"team"}}', "?"],
    ["{", null],
    ["[]", null],
    ["null", null],
    ["", null],
    [`${"[".repeat(5000)}${"]".repeat(5000)}`, undefined],
  ];
  for (const [body, field] of bad) {
    const answer = await server.call("PUT", "/profile", body, { cookie });
    assert.equal(answer.status, 422, JSON.stringify(body).slice(0, 80));
    if (field !== undefined) assert.equal(answer.body.error.field, field);
  }
  assert.equal((await server.call("PUT", "/profile", good, { cookie, headers: { "Content-Type": "text/plain" } })).status, 422);
  assert.equal((await server.call("DELETE", "/session", { extra: 1 }, { cookie })).status, 422);
});

test("Angaben in der Adresse sind streng", async () => {
  const server = await newServer({ parts: PROBE });
  for (const search of ["?kind=proposal", "?kind=proposal&lot=17", "?kind=deck&search=Rente"])
    assert.equal(outcome(await server.call("GET", `/public/documents${search}`)), "erreicht", search);
  for (const search of [
    "",
    "?kind=alles",
    "?kind=proposal&lot=0",
    "?kind=proposal&lot=x",
    "?kind=proposal&extra=1",
    "?kind=proposal&kind=deck",
    `?kind=proposal&search=${"x".repeat(81)}`,
  ]) {
    assert.equal((await server.call("GET", `/public/documents${search}`)).status, 422, search);
  }
});

test("zu grosse Anfragen werden abgebrochen, bevor sie ganz da sind", async () => {
  const server = await newServer({ parts: PROBE });
  await addMember("p1");
  const cookie = await signIn("p1");
  let sent = 0;
  const endless = new ReadableStream({
    pull(controller) {
      sent += 65536;
      controller.enqueue(new Uint8Array(65536).fill(97));
      if (sent > 50_000_000) controller.close();
    },
  });
  const { answer } = await import("../../src/app.js");
  const request = new Request(`${ORIGIN}/api/v1/profile`, {
    method: "PUT",
    body: endless,
    duplex: "half",
    headers: { "X-OpenAHV": "1", Origin: ORIGIN, "Content-Type": "application/json", Cookie: cookie },
  });
  const response = await answer(request, { address: "203.0.113.7", later: () => {}, parts: PROBE });
  assert.equal(response.status, 413);
  assert.ok(sent < 1_000_000, `${sent} Bytes gelesen`);
  const announced = await server.call(
    "PUT",
    "/profile",
    { display_name: "Beispielperson p1", revision: 1 },
    { cookie, headers: { "Content-Length": "999999999" } },
  );
  assert.ok([413, 503].includes(announced.status));
});

test("die eingebaute Bremse greift vor jeder Datenbank", async () => {
  const server = await newServer({ parts: PROBE, brake: () => false });
  server.environment.driver = null;
  server.environment.secondDriver = null;
  for (const path of ["/session", "/gibt-es-nicht", "/public/documents?kind=proposal"]) {
    const answer = await server.call("GET", path);
    assert.equal(answer.status, 429);
    assert.equal(answer.body.error.code, "too_many");
  }
});

test("jede Antwort trägt die Kopfzeilen, die sie schützen", async () => {
  const server = await newServer({ parts: PROBE });
  for (const answer of [
    await server.call("GET", "/session"),
    await server.call("GET", "/gibt-es-nicht"),
    await server.call("POST", "/tickets", {}),
  ]) {
    assert.equal(answer.headers.get("Cache-Control"), "no-store");
    assert.equal(answer.headers.get("X-Content-Type-Options"), "nosniff");
    assert.match(answer.headers.get("Content-Security-Policy"), /default-src 'none'; frame-ancestors 'none'/);
    assert.match(answer.headers.get("Content-Type"), /^application\/json/);
    assert.equal(answer.headers.get("Set-Cookie"), null);
    assert.equal(answer.headers.get("Access-Control-Allow-Origin"), null);
  }
});

test("jeder Fehler hat dieselbe Form", async () => {
  const { problemsOf } = await import("../../src/rahmen/formen.js");
  const server = await newServer({ parts: PROBE });
  for (const [method, path, body] of [
    ["GET", "/session"],
    ["GET", "/x"],
    ["GET", "/profile"],
    ["POST", "/tickets", { a: 1 }],
    ["POST", "/tickets", "kein json"],
  ]) {
    const answer = await server.call(method, path, body ?? null);
    assert.deepEqual(problemsOf(FORMS.Error, answer.body), [], `${method} ${path}`);
  }
});
