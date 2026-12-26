// Die Bestätigung der Person: Belege, Prüfkarte, Entscheid des Teams, neue Angaben. Entscheiden tut immer ein Mensch.

import assert from "node:assert/strict";
import { test } from "node:test";
import { hasLink, hasName } from "../../src/konten/belege.js";
import { caseOf, cases } from "../../src/konten/faelle.js";
import { authorDetails, decidePerson, findPeople } from "../../src/konten/personen.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { clock, db, secondDb } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { elsewhere, invitationTo, lastMail, newAccount } from "../hilfe/konto.js";
import { report } from "../hilfe/meldung.js";
import { newServer } from "../hilfe/server.js";

const TEAM = { id: "team" };
const NAME = "Beispielperson A";
const ORG = { name: "Beispiel-Hochschule", audience: "staff", staff_page: "https://www.beispiel-hochschule.ch/personen" };
const code = (answer) => answer.body?.error?.code ?? answer.status;
const refuses = (promise, expected, field) =>
  assert.rejects(promise, (error) => {
    assert.deepEqual([error.code, error.field ?? null], [expected, field ?? null], error.message);
    return true;
  });

/** Ein Server mit Team und einer Person, die ihren Namen schon eingetragen hat. */
async function start({ name = NAME, stage = 2, ...more } = {}) {
  const server = await newServer({ stage, ...more });
  await addMember("team", { role: "team" });
  await addMember("p1");
  await db.run("UPDATE profile SET display_name = ?, headline = '' WHERE member_id = 'p1'", name);
  const cookie = await signIn("p1");
  const call = async (method, path, body = null, more = {}) => {
    const answer = await server.call(method, path, body, { cookie, ...more });
    await server.settle(); // die Mail mit dem Code geht erst nach der Antwort hinaus
    return answer;
  };
  return {
    server,
    call,
    begin: (body) => call("POST", "/verifications", body),
    done: (id, body = {}, more = {}) => call("POST", `/verifications/${id}/complete`, body, more),
  };
}
const card = async (id = "p1", kind = "verification") => (await caseOf(kind, id))?.details;
const decide = async (decision, id = "p1", kind = "verification") => {
  const details = await card(id, kind);
  return decidePerson(
    id,
    { seen: details?.seen, proofs: details?.proofs?.map((proof) => ({ id: proof.id, strength: proof.strength })), ...decision },
    TEAM,
  );
};
/** Bestätigt eine Person über das Postfach der Organisation. */
async function confirmed(options) {
  const place = await start(options);
  const { body } = await place.begin({ method: "org_email", address: "a@beispiel-hochschule.test" });
  await place.done(body.id, { code: lastMail(place.server, "a@beispiel-hochschule.test").data.code });
  await decide({ decision: "confirm", organisation: ORG });
  return place;
}
const net = (t, answers) => {
  const asked = [];
  setOutside(async (url) => {
    asked.push(url);
    return answers(url);
  });
  t.after(() => setOutside());
  return asked;
};
const page = (text) => new Response(text, { headers: { "Content-Type": "text/html" } });

// ---- Weg 1: Mail der Organisation -----------------------------------------------------------------------------------------------------------

test("Mail der Organisation: Code, Prüfkarte, Entscheid, und danach bleibt von der Adresse nur die Domain", async () => {
  const { server, call, begin, done } = await start();
  const address = "a@beispiel-hochschule.test";
  const { body: begun } = await begin({ method: "org_email", address: " A@Beispiel-Hochschule.test " });
  assert.deepEqual([begun.status, begun.next.do], ["pending", "enter_code"]);
  assert.equal(await card(), undefined, "vor dem Code sieht das Team nichts");
  const right = lastMail(server, address).data.code;
  assert.equal(code(await done(begun.id, { code: right === "000000" ? "111111" : "000000" })), "code_wrong");
  assert.equal((await done(begun.id, { code: right })).body.next.do, "wait_for_team");
  const { body: list } = await call("GET", "/verifications");
  assert.equal(list.answer_by, clock.plus({ days: 4 }));

  const [waiting] = await cases();
  assert.deepEqual([waiting.kind, waiting.ref, waiting.title, waiting.due_at], ["verification", "p1", NAME, clock.plus({ days: 4 })]);
  assert.equal((await card()).proofs[0].address, address, "bis zum Entscheid sieht das Team die Adresse");
  await decide({ decision: "confirm", organisation: ORG });

  const row = await db.one("SELECT * FROM verification WHERE member_id = 'p1'");
  assert.deepEqual([row.status, row.pending_email, row.code_hash, row.proof_domain], ["confirmed", null, null, "beispiel-hochschule.test"]);
  assert.equal(row.public_label, "Person bestätigt über die Mail-Adresse @beispiel-hochschule.test, März 2027");
  assert.equal(row.expires_at, clock.plus({ days: 730 }));
  const { body: session } = await call("GET", "/session");
  assert.deepEqual([session.member.verified, session.member.handle, session.member.can], [true, "beispielperson-a", ["save", "share", "publish"]]);
  assert.deepEqual(await cases(), []);
  assert.equal((await authorDetails("p1")).name, NAME);
  assert.equal(await db.value("SELECT template FROM mail_queue WHERE member_id = 'p1'"), "person_confirmed");
  assert.equal(await db.value("SELECT reason FROM audit_log WHERE action = 'account.confirm'"), "org_email strong");
});

test("die Domain einer Organisation muss das Team nur einmal ansehen", async () => {
  const { server, begin, done } = await confirmed();
  assert.equal((await db.one("SELECT organisation, audience, checked_by FROM org_domain")).organisation, "Beispiel-Hochschule");
  await addMember("p2");
  const cookie = await signIn("p2");
  const { body } = await server.call("POST", "/verifications", { method: "org_email", address: "b@beispiel-hochschule.test" }, { cookie });
  await server.settle();
  await server.call("POST", `/verifications/${body.id}/complete`, { code: lastMail(server, "b@beispiel-hochschule.test").data.code }, { cookie });
  const { checks } = await caseOf("verification", "p2");
  assert.equal(checks.find((entry) => entry.label === "Domain").ok, true);
  await decide({ decision: "confirm" }, "p2");
  assert.equal((await authorDetails("p2")).name, "Beispielperson p2");
  assert.ok(begin && done);
});

test("ohne Angabe zur Organisation und ohne Seite mit dem Namen bestätigt das Team keinen starken Beleg", async () => {
  const { server, begin, done } = await start();
  const { body } = await begin({ method: "org_email", address: "a@beispiel-hochschule.test" });
  await done(body.id, { code: lastMail(server, "a@beispiel-hochschule.test").data.code });
  await refuses(decide({ decision: "confirm" }), "invalid", "organisation");
  await refuses(decide({ decision: "confirm", organisation: { ...ORG, staff_page: undefined } }), "invalid", "organisation.staff_page");
  await refuses(decide({ decision: "confirm", organisation: { ...ORG, staff_page: "http://127.0.0.1/" } }), "invalid", "organisation.staff_page");
  const proofs = [{ id: body.id, strength: "weak" }];
  await refuses(decide({ decision: "confirm", organisation: ORG, proofs }), "invalid", "proofs");
});

test("auch wer hundert Codes gleichzeitig schickt, hat fünf Versuche", async () => {
  const { server, begin } = await start();
  const address = "a@beispiel-hochschule.test";
  const { body } = await begin({ method: "org_email", address });
  const right = lastMail(server, address).data.code;
  const cookie = await signIn("p1");
  const guess = (index) =>
    server.call(
      "POST",
      `/verifications/${body.id}/complete`,
      { code: index === 99 ? right : String(index + (Number(right) < 200 ? 500 : 0)).padStart(6, "0") },
      { cookie, address: `198.51.100.${index}` },
    );
  const answers = (await Promise.all(Array.from({ length: 100 }, (_, index) => guess(index)))).map(code);
  assert.deepEqual([answers.filter((answer) => answer === "code_wrong").length, answers.filter((answer) => answer === 200).length], [5, 0]);
});

test("ist das Konto schon auf die Adresse der Organisation eröffnet, braucht es keinen zweiten Code", async () => {
  const { server, begin } = await start();
  await db.run("UPDATE auth_user SET email = 'a@beispiel-hochschule.test' WHERE id = 'p1'");
  const { body } = await begin({ method: "org_email", address: "a@beispiel-hochschule.test" });
  assert.equal(body.next.do, "wait_for_team");
  assert.equal(server.mail.box.length, 0);
});

test("bis zum Entscheid sieht die Person, wohin der Code ging und welche Seite sie nannte, danach nicht mehr", async () => {
  const { call, begin, server, done } = await start();
  const site = "https://www.linkedin.com/in/beispielperson/";
  const list = async () =>
    Object.fromEntries((await call("GET", "/verifications")).body.items.map((item) => [`${item.method} ${item.status}`, item.address]));
  const { body: mailed } = await begin({ method: "org_email", address: " A@Beispiel-Hochschule.test " });
  assert.equal(mailed.address, "a@beispiel-hochschule.test");
  const { body: linked } = await begin({ method: "back_link", place: "linkedin", address: site });
  await begin({ method: "call" });
  assert.deepEqual(await list(), { "org_email pending": "a@beispiel-hochschule.test", "back_link pending": site, "call pending": null });
  await done(mailed.id, { code: lastMail(server, "a@beispiel-hochschule.test").data.code });
  await done(linked.id);
  await decide({ decision: "reject", reason: "Bitte nochmals mit einer anderen Adresse" });
  assert.deepEqual(await list(), { "org_email rejected": null, "back_link rejected": null, "call rejected": null });
});

test("nach dem Vorlegen steht da, ob wir den Link selbst gefunden haben oder ein Mensch danach schaut", async (t) => {
  const { begin, done, call } = await start();
  const found = async () => (await call("GET", "/verifications")).body.items.map((item) => item.link_found);
  const { body: own } = await begin({ method: "back_link", place: "own_site", address: "https://www.beispiel-person.ch/" });
  net(t, () => page(`<p>${NAME}</p><a href="${own.next.text}">OpenAHV</a>`));
  assert.equal(own.link_found, null);
  assert.equal((await done(own.id)).body.link_found, true);
  const { body: linked } = await begin({ method: "back_link", place: "linkedin", address: "https://www.linkedin.com/in/beispielperson/" });
  assert.equal((await done(linked.id)).body.link_found, false);
  await begin({ method: "call" });
  assert.deepEqual((await found()).sort(), [false, null, true]);
  await decide({ decision: "reject", reason: "Bitte nochmals mit einer anderen Adresse" });
  assert.deepEqual(await found(), [null, null, null]);
});

test("nach fünf falschen Codes oder zehn Minuten beginnt die Person neu, und der alte Versuch ist weg", async () => {
  const { server, begin, done } = await start();
  const address = "a@beispiel-hochschule.test";
  const sent = () => lastMail(server, address).data.code;
  const { body: first } = await begin({ method: "org_email", address });
  const old = sent();
  for (let i = 0; i < 5; i += 1) assert.equal(code(await done(first.id, { code: old === "000000" ? "111111" : "000000" })), "code_wrong");
  // Von einem anderen Anschluss, sonst hält schon die Grenze je Anschluss auf
  assert.equal(
    code(await done(first.id, { code: old }, { address: "203.0.113.8" })),
    "code_expired",
    "nach fünf falschen gilt auch der richtige nicht mehr",
  );
  const { body: second } = await begin({ method: "org_email", address });
  assert.equal(code(await done(first.id, { code: old })), "not_found");
  advanceClock({ minutes: 10 });
  assert.equal(code(await done(second.id, { code: sent() })), "code_expired", "nach zehn Minuten gilt auch der richtige nicht mehr");
  const { body: third } = await begin({ method: "org_email", address });
  advanceClock({ minutes: 9 });
  assert.equal(
    server.mail.box.filter((mail) => mail.to === address).length,
    2,
    "in dieser Stunde gingen nur zwei Mails hinaus, der letzte Code gilt wieder",
  );
  assert.equal((await done(third.id, { code: sent() })).body.next.do, "wait_for_team");
});

test("dieselbe Adresse zuerst für den Nachweis, dann fürs Konto: Jeder Code kommt an, auch die nächsten zum Anmelden", async () => {
  const { server, call, begin, done } = await start();
  const address = "a@beispiel-hochschule.test";
  const sent = () => server.mail.box.filter((mail) => mail.to === address).map((mail) => mail.data.code);
  await begin({ method: "org_email", address });
  const { body } = await begin({ method: "org_email", address }); // «Nochmals», weil die erste nicht kam
  assert.equal(sent().length, 2);
  assert.equal((await done(body.id, { code: sent().at(-1) })).body.next.do, "wait_for_team");
  assert.equal((await call("PATCH", "/account", { email: address })).status, 200);
  assert.equal(sent().length, 3);
  assert.equal((await call("PATCH", "/account", { email: address, email_code: sent().at(-1) })).status, 200);
  for (const from of [1, 2]) await elsewhere(server, from).call("POST", "/session/code", { email: address, purpose: "recovery" });
  assert.equal(sent().length, 5);
});

test("wer sich über eine Adresse bestätigen will, erfährt nie, ob sie zu einem anderen Konto gehört", async () => {
  const { server, begin } = await start();
  await addMember("fremd");
  const answers = [];
  for (const address of ["fremd@beispiel.test", "niemand@beispiel.test"]) {
    // Mit solchen Bitten füllt jemand die Plätze, wenn es das Konto gibt
    for (let i = 0; i < 4; i += 1)
      await elsewhere(server, 20 + i).call("POST", "/session/code", { email: address, purpose: i % 2 ? "unlock" : "recovery" });
    const { status, body } = await begin({ method: "org_email", address });
    answers.push(JSON.stringify([status, { ...body, id: "", address: "" }]));
  }
  assert.equal(answers[0], answers[1]);
  assert.match(answers[0], /enter_code/);
});

// ---- Weg 2: Link zurück ---------------------------------------------------------------------------------------------------------------------

test("Link zurück auf der Personenseite der Organisation: Die Seite findet Link und Namen selbst", async (t) => {
  const { call, begin, done } = await start();
  const { body } = await begin({ method: "back_link", place: "org_page", address: "www.beispiel-hochschule.ch/personen/a" });
  const { do: step, text: link } = body.next;
  assert.equal(step, "set_link");
  assert.match(link, /^https:\/\/openahv\.test\/person\/[2-9A-HJKMNP-TV-Z]{6}$/);
  let html = "<html><body><h1>Beispielperson A</h1></body></html>";
  const asked = net(t, () => page(html));
  assert.equal((await done(body.id)).body.next.do, "set_link", "noch kein Link auf der Seite");
  html = `<p>Beispielperson&nbsp;A</p><a href="${link}">Mein Profil</a>`;
  assert.equal((await done(body.id)).body.next.do, "wait_for_team");
  assert.deepEqual(asked, Array(2).fill("https://www.beispiel-hochschule.ch/personen/a"));
  const { checks } = await caseOf("verification", "p1");
  assert.deepEqual(
    checks.filter((entry) => /^Link|^Name auf dieser/.test(entry.label)).map((entry) => entry.ok),
    [true, true],
  );
  await refuses(decide({ decision: "confirm" }), "invalid", "organisation");
  await decide({ decision: "confirm", organisation: { name: ORG.name, audience: "staff" } });
  assert.equal(await db.value("SELECT domain FROM org_domain"), "beispiel-hochschule.ch");
  assert.match(
    await db.value("SELECT public_label FROM verification"),
    /^Person bestätigt über einen Link auf www\.beispiel-hochschule\.ch, März 2027$/,
  );
  assert.equal((await call("GET", "/verifications")).body.items[0].status, "confirmed");

  // Die nächste Person derselben Organisation, auf einer Unterseite: Die Domain ist bekannt
  await db.batch([
    [
      "UPDATE verification SET proof_url = 'https://institut.beispiel-hochschule.ch/a', proof_domain = 'institut.beispiel-hochschule.ch', status = 'pending'",
    ],
  ]);
  assert.equal((await caseOf("verification", "p1")).checks.find((entry) => entry.label === "Domain").ok, true);
  await decide({ decision: "confirm" });
});

test("ein Postfach bei einer Unterdomain ist nicht dasselbe wie eines bei der Hochschule", async () => {
  const { server, begin, done } = await confirmed();
  await addMember("p2");
  const cookie = await signIn("p2");
  const address = "b@student.beispiel-hochschule.test";
  const { body } = await server.call("POST", "/verifications", { method: "org_email", address }, { cookie });
  await server.settle();
  await server.call("POST", `/verifications/${body.id}/complete`, { code: lastMail(server, address).data.code }, { cookie });
  const { ok, detail } = (await caseOf("verification", "p2")).checks.find((entry) => entry.label === "Domain");
  assert.deepEqual([ok, /Wer bekommt dort ein Postfach/.test(detail)], [null, true]);
  await refuses(decide({ decision: "confirm" }, "p2"), "invalid", "organisation");
  assert.ok(begin && done);
});

test("der Link zurück bleibt derselbe, auch wenn die Person neu beginnt", async () => {
  const { begin } = await start();
  const links = [];
  for (const address of ["https://www.beispiel.ch/", "https://www.beispiel.ch/ueber", "https://andere.beispiel.ch/"])
    links.push((await begin({ method: "back_link", place: "own_site", address })).body.next.text);
  assert.equal(new Set(links).size, 1);
  assert.equal(await db.value("SELECT count(*) FROM verification"), 1);
});

test("dürfen wir die Seite nicht lesen, schaut ein Mensch nach. LinkedIn lesen wir nie selbst", async (t) => {
  const { begin, done } = await start();
  const asked = net(t, () => new Response("", { status: 403 }));
  const { body: site } = await begin({ method: "back_link", place: "org_page", address: "https://www.beispiel-hochschule.ch/a" });
  assert.equal((await done(site.id)).body.next.do, "wait_for_team");
  const { body: profile } = await begin({ method: "back_link", place: "linkedin", address: "https://www.linkedin.com/in/beispielperson-a/" });
  assert.equal((await done(profile.id)).body.next.do, "wait_for_team");
  assert.deepEqual(asked, ["https://www.beispiel-hochschule.ch/a"]);
  for (const entry of (await caseOf("verification", "p1")).checks.filter((item) => /Link/.test(item.label))) assert.equal(entry.ok, null);
});

const ORCID = "0000-0002-1825-0097";
const orcidRecord = ({ link, employer = null, given = "Beispielperson", family = "A" }) => ({
  person: {
    name: { "given-names": { value: given }, "family-name": { value: family }, "credit-name": null },
    "researcher-urls": { "researcher-url": [{ url: { value: link } }] },
  },
  "activities-summary": {
    employments: {
      "affiliation-group": [
        {
          summaries: [
            {
              "employment-summary": {
                organization: { name: "Selbst eingetragen" },
                source: { "source-orcid": { path: ORCID }, "source-client-id": null },
                "end-date": null,
              },
            },
          ],
        },
        ...(employer
          ? [
              {
                summaries: [
                  { "employment-summary": { organization: { name: employer }, source: { "source-client-id": { path: "APP-X" } }, "end-date": null } },
                ],
              },
            ]
          : []),
      ],
    },
  },
});

test("ORCID ist nur stark, wenn eine Organisation die Anstellung eingetragen hat", async (t) => {
  for (const [employer, strength] of [
    [null, "weak"],
    ["Beispiel-Hochschule", "strong"],
  ]) {
    const { begin, done } = await start();
    const { body } = await begin({ method: "back_link", place: "orcid", address: `https://orcid.org/${ORCID}` });
    const asked = net(t, () => new Response(JSON.stringify(orcidRecord({ link: body.next.text, employer }))));
    assert.equal((await done(body.id)).body.strength, strength);
    const proofs = [{ id: body.id, strength: "strong" }];
    if (employer) await decide({ decision: "confirm", proofs });
    else await refuses(decide({ decision: "confirm", proofs }), "invalid", "proofs");
    assert.deepEqual(asked, [`https://pub.orcid.org/v3.0/${ORCID}/record`]);
  }
});

test("Ort und Adresse müssen zusammenpassen", async () => {
  const { begin } = await start();
  for (const [place, address] of [
    ["org_page", "https://www.linkedin.com/in/x"],
    ["own_site", `https://orcid.org/${ORCID}`],
    ["linkedin", "https://www.beispiel.ch/"],
    ["linkedin", "https://www.linkedin.com/company/x"],
    ["orcid", "https://orcid.org/beispiel"],
    ["own_site", "http://www.beispiel.ch/"],
    ["own_site", "https://127.0.0.1/"],
    ["own_site", ""],
  ]) {
    const answer = await begin({ method: "back_link", place, address });
    assert.deepEqual([code(answer), answer.body.error.field], ["invalid", "address"], `${place} ${address}`);
  }
  assert.equal((await begin({ method: "back_link", address: "https://www.beispiel.ch/" })).body.error.field, "place");
  for (const address of ["a@gmail.com", "a@bluewin.ch", "keine-mail", "", undefined])
    assert.equal((await begin({ method: "org_email", address })).body.error.field, "address", address);
});

test("Link und Name auf einer Seite: nur der eigene, nur ganz", () => {
  return start().then(() => {
    const is = (html, wanted) => assert.equal(hasLink(html, "K7M2QX"), wanted, html);
    is('<a href="https://openahv.test/person/K7M2QX">', true);
    is("https://www.openahv.test/person/k7m2qx", true);
    is("https:&#x2F;&#x2F;openahv.test&#x2F;person&#x2F;K7M2QX", true);
    is("https://openahv.test/person/K7M2QXY", false);
    is("https://openahv.test/person/K7M2QZ", false);
    is("https://nicht-openahv.test/person/K7M2QX", false);
    is("https://openahv.test.boese.ch/person/K7M2QX", false);
    is("openahvXtest/person/K7M2QX", false);
    assert.equal(hasName("<h1>Dr. Zoë&nbsp;D’Amico-Müller</h1>", "Zoë D'Amico-Müller"), true);
    assert.equal(hasName("<script>var x = 'Beispielperson A'</script>", NAME), false, "was niemand sieht, zählt nicht");
    assert.equal(hasName("<h1>Beispielperson</h1>", NAME), false);
  });
});

test("eine böswillige Seite hält den Server nicht auf", async () => {
  await start();
  for (const html of [
    "<".repeat(1_000_000),
    "<script>".repeat(125_000),
    "<style ".repeat(140_000),
    "&amp;".repeat(200_000),
    "a ".repeat(500_000),
    "https://openahv.test/person/".repeat(35_000),
  ]) {
    const started = performance.now();
    hasLink(html, "K7M2QX");
    hasName(html, NAME);
    assert.ok(performance.now() - started < 2500, `${html.slice(0, 12)}: ${Math.round(performance.now() - started)} ms`);
  }
});

// ---- Die Regel: ein starker oder zwei schwache ----------------------------------------------------------------------------------------------

test("eine eigene Webseite genügt nie allein, zwei schwache nur aus verschiedenen Quellen", async (t) => {
  const { server, begin, done } = await start();
  let link = "";
  net(t, () => page(`${NAME} <a href="${link}">`));
  const { body: site } = await begin({ method: "back_link", place: "own_site", address: "https://www.beispielperson-a.ch/" });
  link = site.next.text;
  await done(site.id);
  await refuses(decide({ decision: "confirm" }), "invalid", "proofs");
  await refuses(decide({ decision: "confirm", proofs: [{ id: site.id, strength: "strong" }] }), "invalid", "proofs");
  await refuses(decide({ decision: "confirm", proofs: [site, site].map(({ id }) => ({ id, strength: "weak" })) }), "invalid", "proofs");
  await refuses(decide({ decision: "confirm", proofs: [] }), "invalid", "proofs");
  await refuses(decide({ decision: "confirm", proofs: [{ id: "erfunden", strength: "strong" }] }), "invalid", "proofs");

  const mailbox = async (address) => {
    const { body } = await begin({ method: "org_email", address });
    await done(body.id, { code: lastMail(server, address).data.code });
    return body.id;
  };
  const weak = (...ids) => ids.map((id) => ({ id, strength: "weak" }));
  const same = await mailbox("ich@beispielperson-a.ch");
  await refuses(decide({ decision: "confirm", organisation: ORG, proofs: weak(site.id, same) }), "invalid", "proofs");
  const other = await mailbox("a@beispiel-hochschule.test");
  await decide({ decision: "confirm", organisation: { ...ORG, audience: "students", staff_page: undefined }, proofs: weak(site.id, other) });
  assert.equal(
    await db.value("SELECT public_label FROM verification LIMIT 1"),
    "Person bestätigt über einen Link auf der eigenen Webseite www.beispielperson-a.ch und eine Mail-Adresse für Studierende @beispiel-hochschule.test, März 2027",
  );
});

/** Eine Person mit zwei starken Belegen: ein Postfach bei der Hochschule und ein Link auf der Seite des Verbands. */
async function withTwoOrganisations(t) {
  const { server, begin, done } = await start();
  const address = "a@beispiel-hochschule.test";
  const { body: mailbox } = await begin({ method: "org_email", address });
  await done(mailbox.id, { code: lastMail(server, address).data.code });
  let link = "";
  net(t, () => page(`${NAME} <a href="${link}">`));
  const { body: site } = await begin({ method: "back_link", place: "org_page", address: "https://www.beispiel-verband.ch/team/a" });
  link = site.next.text;
  await done(site.id);
  return { mailbox: { id: mailbox.id, strength: "strong" }, site: { id: site.id, strength: "strong" } };
}
const know = ({ domain = "beispiel-hochschule.test", organisation = ORG.name, audience = "staff", staff_page = ORG.staff_page } = {}) =>
  db.run(
    "INSERT INTO org_domain (domain, organisation, audience, staff_page, checked_by, checked_at) VALUES (?, ?, ?, ?, 'team-2', ?)",
    domain,
    organisation,
    audience,
    staff_page,
    clock.now(),
  );
const organisations = async () =>
  (await db.all("SELECT domain, organisation, audience, checked_by FROM org_domain ORDER BY domain")).map((row) => Object.values(row).join(", "));
const ASSOCIATION = { name: "Beispiel-Verband", audience: "mixed" };

test("was das Team zu einer Organisation angibt, ändert nie eine andere, die es schon kennt", async (t) => {
  const { mailbox, site } = await withTwoOrganisations(t);
  await know();
  await decide({ decision: "confirm", organisation: ASSOCIATION, proofs: [mailbox, site] });
  assert.deepEqual(await organisations(), [
    "beispiel-hochschule.test, Beispiel-Hochschule, staff, team-2",
    "beispiel-verband.ch, Beispiel-Verband, mixed, team",
  ]);
  assert.match(
    await db.value("SELECT public_label FROM verification LIMIT 1"),
    /die Mail-Adresse @beispiel-hochschule\.test und einen Link auf www\.beispiel-verband\.ch/,
  );
});

test("fehlt nur die Seite mit dem Namen, ergänzt das Team sie bei dieser Domain", async (t) => {
  const { mailbox, site } = await withTwoOrganisations(t);
  await know({ staff_page: null });
  await know({ domain: "beispiel-verband.ch", organisation: "Beispiel-Verband", audience: "mixed", staff_page: null });
  await refuses(decide({ decision: "confirm", proofs: [mailbox, site] }), "invalid", "organisation.staff_page");
  await decide({ decision: "confirm", organisation: ORG, proofs: [mailbox, site] });
  assert.equal(await db.value("SELECT staff_page FROM org_domain WHERE domain = 'beispiel-hochschule.test'"), ORG.staff_page);
  assert.deepEqual(await organisations(), [
    "beispiel-hochschule.test, Beispiel-Hochschule, staff, team",
    "beispiel-verband.ch, Beispiel-Verband, mixed, team-2",
  ]);
});

test("sind zwei Organisationen neu, trägt eine Angabe nie bei beiden denselben Namen ein", async (t) => {
  const { mailbox, site } = await withTwoOrganisations(t);
  await refuses(decide({ decision: "confirm", organisation: ORG, proofs: [mailbox, site] }), "invalid", "organisation");
  assert.deepEqual(await organisations(), []);
  await decide({ decision: "confirm", organisation: ORG, proofs: [mailbox] });
  assert.deepEqual(await organisations(), ["beispiel-hochschule.test, Beispiel-Hochschule, staff, team"]);
});

test("auch bei sehr langen Adressen stehen Weg und Monat im öffentlichen Satz", async (t) => {
  const { server, begin, done } = await start();
  const long = `${"sehr-langer-name.".repeat(12)}beispiel.ch`;
  let link = "";
  net(t, () => page(`${NAME} <a href="${link}">`));
  const { body: site } = await begin({ method: "back_link", place: "own_site", address: `https://${long}/` });
  link = site.next.text;
  await done(site.id);
  const address = `a@${"lang.".repeat(20)}beispiel-hochschule.test`;
  const { body: mailbox } = await begin({ method: "org_email", address });
  await done(mailbox.id, { code: lastMail(server, address).data.code });
  const proofs = [site, mailbox].map(({ id }) => ({ id, strength: "weak" }));
  await decide({ decision: "confirm", proofs, organisation: { name: ORG.name, audience: "students" } });
  const label = await db.value("SELECT public_label FROM verification LIMIT 1");
  assert.match(label, /^Person bestätigt über einen Link auf der eigenen Webseite .*… und eine Mail-Adresse für Studierende @.*…, März 2027$/);
});

test("das Gespräch: Die Person bittet darum, das Team führt es und bestätigt", async () => {
  const { begin, done } = await start();
  const { body } = await begin({ method: "call" });
  assert.equal(body.next.do, "wait_for_call");
  assert.equal((await done(body.id)).body.next.do, "wait_for_call");
  const [waiting] = await cases();
  assert.equal(waiting.minutes, 10);
  await decide({ decision: "confirm" });
  assert.equal(await db.value("SELECT public_label FROM verification"), "Person bestätigt über ein Gespräch, März 2027");
});

test("eine Einladung ist der Beleg, es fehlt nur noch der Name", async () => {
  const server = await newServer({ stage: 2 });
  await addMember("team", { role: "team" });
  const { id, browser } = await newAccount(server, "a@beispiel-hochschule.test", { domain: "beispiel-hochschule.test" });
  const { body: list } = await browser.call("GET", "/verifications");
  assert.equal(list.items[0].next.do, "enter_name");
  assert.deepEqual(await cases(), []);
  const { body: profile } = await browser.call("GET", "/profile");
  assert.equal((await browser.call("PUT", "/profile", { display_name: NAME, headline: "Forscherin", revision: profile.revision })).status, 200);
  assert.equal((await browser.call("GET", "/verifications")).body.items[0].next.do, "wait_for_team");
  assert.equal((await card(id)).proofs[0].invited, true);
  await decide({ decision: "confirm", organisation: { ...ORG, staff_page: undefined } }, id);
  assert.equal((await browser.call("GET", "/session")).body.member.verified, true);
});

test("das Team lädt ein, sieht offene Einladungen und nimmt sie zurück", async () => {
  const server = await newServer({ stage: 2 });
  await addMember("team", { role: "team" });
  const cookie = await signIn("team");
  const call = (method, path, body = null) => server.call(method, path, body, { cookie });
  const email = "a@beispiel-hochschule.test";
  const made = await call("POST", "/admin/invitations", { email, organisation: "Beispiel-Hochschule" });
  assert.equal(made.status, 201);
  assert.match(lastMail(server, email).data.token, /^[\w-]{32}$/);
  assert.equal(
    await db.value("SELECT count(*) FROM invitation WHERE token_hash = ?", lastMail(server, email).data.token),
    0,
    "der Link steht nicht in der Datenbank",
  );
  assert.equal(code(await call("POST", "/admin/invitations", { email, organisation: "Beispiel-Hochschule" })), "conflict");
  assert.equal((await call("POST", "/admin/invitations", { email: "a@gmail.com", organisation: "Beispiel-Hochschule" })).body.error.field, "email");
  assert.equal((await call("GET", "/admin/invitations")).body.items[0].email, email);
  assert.equal((await call("DELETE", `/admin/invitations/${made.body.id}`)).status, 204);
  assert.equal(code(await call("DELETE", `/admin/invitations/${made.body.id}`)), "not_found");
  assert.deepEqual((await call("GET", "/admin/invitations")).body.items, []);
  await invitationTo("x@beispiel.test", { role: "team" });
  assert.deepEqual((await call("GET", "/admin/invitations")).body.items, [], "eine Einladung ins Team steht nur im Protokoll");
  for (let i = 0; i < 19; i += 1)
    assert.equal(
      (await call("POST", "/admin/invitations", { email: `p${i}@beispiel-hochschule.test`, organisation: "Beispiel" })).status,
      201,
      String(i),
    );
  assert.equal(
    code(await call("POST", "/admin/invitations", { email: "p20@beispiel-hochschule.test", organisation: "Beispiel" })),
    "too_many",
    "zwanzig in der Woche",
  );
});

// ---- Entscheiden ----------------------------------------------------------------------------------------------------------------------------

test("das Team bestätigt nie etwas, das es nicht gesehen hat", async () => {
  const { server, call, begin, done } = await start();
  const { body } = await begin({ method: "org_email", address: "a@beispiel-hochschule.test" });
  await done(body.id, { code: lastMail(server, "a@beispiel-hochschule.test").data.code });
  const { seen, proofs } = await card();
  const { body: profile } = await call("GET", "/profile");
  await call("PUT", "/profile", { display_name: "Bekannte Beispielperson", revision: profile.revision });
  const decision = { decision: "confirm", organisation: ORG, proofs: proofs.map(({ id, strength }) => ({ id, strength })) };
  await refuses(decidePerson("p1", { ...decision, seen }, TEAM), "conflict");
  await refuses(decidePerson("p1", decision, TEAM), "invalid", "seen");
  assert.equal(await authorDetails("p1"), null);
});

/** Führt etwas aus, wenn der Entscheid schon geprüft ist und gerade gespeichert wird. */
function inTheSameSecond(t, change) {
  const { batch } = db;
  t.after(() => Object.assign(db, { batch }));
  db.batch = async (steps) => {
    db.batch = batch;
    await change();
    return batch(steps);
  };
}

test("wechselt in derselben Sekunde der Name oder der Beleg, gilt der ganze Entscheid nicht", async (t) => {
  const { begin } = await start();
  await begin({ method: "call" });
  inTheSameSecond(t, () => db.run("UPDATE profile SET display_name = 'Bekannte Beispielperson', revision = revision + 1 WHERE member_id = 'p1'"));
  await refuses(decide({ decision: "confirm" }), "conflict");
  inTheSameSecond(t, () => db.run("UPDATE verification SET id = 'ein-anderer-beleg'"));
  await refuses(decide({ decision: "confirm" }), "conflict");
  assert.equal(await authorDetails("p1"), null);
  assert.equal(await db.value("SELECT count(*) FROM mail_queue"), 0, "auch keine Mail");
  assert.equal(await db.value("SELECT count(*) FROM audit_log"), 0, "und nichts im Protokoll");
});

test("wechselt in derselben Sekunde das Profil, gilt auch dort der Entscheid nicht", async (t) => {
  const { call } = await confirmed();
  await save(call, { headline: "Ökonomin", about: "Hallo" });
  const change = (set) => inTheSameSecond(t, () => db.run(`UPDATE profile SET ${set}, revision = revision + 1 WHERE member_id = 'p1'`));
  change(`pending = '{"headline":"Bundesrätin"}'`);
  await refuses(decide({ decision: "approve" }, "p1", "profile"), "conflict");
  change("about = 'Etwas ganz anderes'");
  await refuses(decide({ decision: "text_ok" }, "p1", "text_check"), "conflict");
  assert.equal((await cases()).length, 2, "beides wartet weiterhin");
});

test("ein Nein nennt den Grund, und die Person kann es neu versuchen", async () => {
  const { server, call, begin, done } = await start();
  const { body } = await begin({ method: "org_email", address: "a@beispiel-hochschule.test" });
  await done(body.id, { code: lastMail(server, "a@beispiel-hochschule.test").data.code });
  await refuses(decide({ decision: "reject" }), "invalid", "reason");
  await decide({ decision: "reject", reason: "Der Name steht nicht auf der Webseite. Bitte einen Link zurück setzen." });
  const [item] = (await call("GET", "/verifications")).body.items;
  assert.deepEqual([item.status, item.next, item.reason.slice(0, 8)], ["rejected", null, "Der Name"]);
  assert.equal(await db.value("SELECT pending_email FROM verification"), null, "auch nach einem Nein bleibt die Adresse nicht liegen");
  assert.equal(
    await db.value("SELECT reason FROM audit_log WHERE action = 'account.reject'"),
    "der Beleg genügt nicht",
    "ins Protokoll kommt der Satz nicht, darin könnte ein Name stehen",
  );
  assert.equal((await begin({ method: "call" })).status, 201);
});

test("ein zweites Nein aus einem alten Fenster trifft nicht aus Versehen neue Angaben", async () => {
  const { call, begin } = await confirmed();
  await begin({ method: "call" });
  await save(call, { headline: "Ökonomin" });
  const { seen } = await card();
  const refusal = { decision: "reject", seen, reason: "Das Gespräch kam nicht zustande." };
  await decidePerson("p1", refusal, TEAM);
  await refuses(decidePerson("p1", refusal, TEAM), "conflict");
  assert.equal((await call("GET", "/profile")).body.pending.headline, "Ökonomin");
});

test("nur wer jetzt im Team ist, entscheidet, und nie über sich selbst", async () => {
  await confirmed();
  await addMember("p2");
  await addMember("gesperrt", { role: "team", status: "blocked" });
  const decision = { decision: "revoke", reason: "falsche Identität" };
  for (const by of [{ id: "p2" }, { id: "gesperrt" }, { id: "niemand" }, { id: "system" }, { id: "p1" }])
    await refuses(decidePerson("p1", decision, by), "not_allowed");
  await decidePerson("p1", { decision: "hide", rule: "R-1" }, { id: "system" });
  assert.equal(await db.value("SELECT hidden_by FROM profile WHERE member_id = 'p1'"), "system");
});

test("entzogen: nichts mehr öffentlich, der Grund steht im Konto, speichern geht weiter, und die Löschliste weiss es", async () => {
  const { call } = await confirmed();
  await decide({ decision: "revoke", reason: "Die Hochschule kennt diese Person nicht." });
  const { body: session } = await call("GET", "/session");
  assert.deepEqual([session.member.verified, session.member.can], [false, ["save"]]);
  assert.match((await call("GET", "/verifications")).body.items[0].reason, /kennt diese Person nicht/);
  assert.equal(await secondDb.value("SELECT what FROM stop_list WHERE subject = 'p1'"), "revoked");
  await refuses(decide({ decision: "revoke", reason: "nochmals" }), "conflict");
  assert.equal(await authorDetails("p1"), null);
});

test("nach einem Entzug kann das Team neu bestätigen, dann ist der Eintrag in der Löschliste weg", async () => {
  const { begin } = await confirmed();
  await decide({ decision: "revoke", reason: "Verwechslung" });
  await begin({ method: "call" });
  await decide({ decision: "confirm" });
  assert.equal(await secondDb.value("SELECT count(*) FROM stop_list"), 0);
  assert.deepEqual(
    (await db.all("SELECT status, method FROM verification")).map((row) => ({ ...row })),
    [{ status: "confirmed", method: "call" }],
  );
});

// ---- Profil ---------------------------------------------------------------------------------------------------------------------------------

const save = async (call, more) => {
  const { body } = await call("GET", "/profile");
  return call("PUT", "/profile", { display_name: body.pending?.display_name ?? body.display_name, revision: body.revision, ...more });
};

test("vor der ersten Bestätigung gilt alles sofort, ausser «spricht für»", async () => {
  const { call } = await start();
  const { body } = await save(call, {
    display_name: "  Beispielperson   Neu ",
    headline: "Forscherin",
    speaks_for: "Beispiel-Verband",
    about: "Hallo",
    website: "https://www.beispiel.ch",
  });
  assert.deepEqual(
    [body.display_name, body.headline, body.speaks_for, body.pending.speaks_for],
    ["Beispielperson Neu", "Forscherin", "", "Beispiel-Verband"],
  );
  assert.deepEqual([body.about, body.website, body.handle], ["Hallo", "https://www.beispiel.ch/", null]);
});

test("danach warten Name, Tätigkeit und «spricht für» auf das Team, und bis dahin gilt das Alte", async () => {
  const { call } = await confirmed();
  const { body } = await save(call, {
    display_name: "Beispielperson Verheiratet",
    headline: "Mitglied des Nationalrats",
    speaks_for: "Beispiel-Verband",
  });
  assert.deepEqual([body.display_name, body.headline, body.speaks_for], [NAME, "", ""]);
  assert.deepEqual(
    [body.pending.display_name, body.pending.headline, body.pending.speaks_for],
    ["Beispielperson Verheiratet", "Mitglied des Nationalrats", "Beispiel-Verband"],
  );
  assert.equal(body.pending.answer_by, clock.plus({ days: 4 }));
  assert.equal((await authorDetails("p1")).headline, "");
  const [waiting] = await cases();
  assert.deepEqual([waiting.kind, waiting.ref], ["profile", "p1"]);

  await refuses(decide({ decision: "approve", fields: ["speaks_for"] }, "p1", "profile"), "invalid", "reason");
  await decide({ decision: "approve", fields: ["headline"] }, "p1", "profile");
  await decide({ decision: "reject", fields: ["speaks_for"], reason: "Der Verband hat nicht geantwortet." }, "p1", "profile");
  const { body: after } = await call("GET", "/profile");
  assert.deepEqual(
    [after.headline, after.pending.display_name, after.answer.fields, after.answer.reason],
    ["Mitglied des Nationalrats", "Beispielperson Verheiratet", ["speaks_for"], "Der Verband hat nicht geantwortet."],
  );
  await decide({ decision: "approve" }, "p1", "profile");
  assert.equal((await call("GET", "/profile")).body.pending, null);
  await refuses(decide({ decision: "approve" }, "p1", "profile"), "conflict");
});

test("ein neuer Name gilt überall, auch in alten Fassungen, und der alte steht nirgends mehr", async () => {
  const { call } = await confirmed();
  await db.batch([
    [
      "INSERT INTO document (id, code, kind, owner_id, title, draft, created_at, updated_at) VALUES ('dokument-nummer-eins-xxxx', 'K7M2QX', 'proposal', 'p1', 'Titel', '{}', ?, ?)",
      clock.now(),
      clock.now(),
    ],
    [
      "INSERT INTO consent (id, member_id, purpose, object, text_version, given_at) VALUES ('c1', 'p1', 'publish', 'dokument-nummer-eins-xxxx', '2027-01', ?)",
      clock.now(),
    ],
    [
      "INSERT INTO edition (document_id, number, state, title, summary, content, basis, author_name, author_interests, consent_id, submitted_at) VALUES ('dokument-nummer-eins-xxxx', 1, 'waiting', 'Titel', '', '{}', ?, ?, '[]', 'c1', ?)",
      "a".repeat(64),
      NAME,
      clock.now(),
    ],
    // Ein abgelaufener Beleg von früher nennt den alten Namen auch
    [
      "INSERT INTO verification (id, member_id, method, strength, status, confirmed_name, requested_at) VALUES ('alt', 'p1', 'call', 'strong', 'expired', ?, ?)",
      NAME,
      clock.now(),
    ],
  ]);
  await save(call, { display_name: "Zoë Beispiel-Müller" });
  await decide({ decision: "approve" }, "p1", "profile");
  assert.equal(await db.value("SELECT author_name FROM edition"), "Zoë Beispiel-Müller");
  assert.equal((await call("GET", "/profile")).body.handle, "zoe-beispiel-mueller", "auch die Adresse folgt dem Namen");
  for (const { name: table } of await db.all("SELECT name FROM sqlite_master WHERE type = 'table'"))
    assert.doesNotMatch(JSON.stringify(await db.all(["SELECT * FROM", table].join(" "))), /Beispielperson A|beispielperson-a/, table);
  assert.equal(await secondDb.value("SELECT what FROM stop_list WHERE subject = 'p1'"), "renamed");
});

test("ändert die Person nach dem Öffnen des Falls nochmals, gilt der Entscheid nicht", async () => {
  const { call } = await confirmed();
  await save(call, { headline: "Ökonomin" });
  const { seen } = await card("p1", "profile");
  await save(call, { headline: "Bundesrätin" });
  await refuses(decidePerson("p1", { decision: "approve", seen }, TEAM), "conflict");
  assert.equal((await call("GET", "/profile")).body.headline, "");
});

test("weniger behaupten geht sofort: «spricht für» und die Tätigkeit lassen sich jederzeit leeren", async () => {
  const { call } = await confirmed();
  await save(call, { headline: "Ökonomin", speaks_for: "Beispiel-Verband" });
  await decide({ decision: "approve", reason: "Mail des Verbands vom 1. März" }, "p1", "profile");
  assert.equal((await authorDetails("p1")).speaksFor, "Beispiel-Verband");
  const { body } = await save(call, { headline: "", speaks_for: "" });
  assert.deepEqual([body.headline, body.speaks_for, body.pending], ["", "", null]);
});

test("eigene Worte erscheinen sofort und werden ein Fall für die Nachkontrolle", async () => {
  const { call } = await confirmed();
  const interests = [{ group: "board", organisation: "Beispiel-Stiftung", role: "Präsidentin", paid: true }];
  const { body } = await save(call, { about: "Neu\u202e über mich", website: "https://www.beispiel.ch", interests });
  assert.equal(body.about, "Neu über mich", "unsichtbare Zeichen fallen weg");
  assert.deepEqual(body.interests, [{ group: "board", organisation: "Beispiel-Stiftung", role: "Präsidentin", paid: true, until: null }]);
  const [waiting] = await cases();
  assert.deepEqual([waiting.kind, waiting.urgency, waiting.due_at], ["text_check", "low", clock.plus({ days: 7 })]);
  await decide({ decision: "text_ok" }, "p1", "text_check");
  assert.deepEqual(await cases(), []);
  await save(call, { about: body.about });
  assert.deepEqual(await cases(), [], "ohne Änderung gibt es keinen neuen Fall");
});

test("nach Ablauf der Bestätigung erscheint nichts Neues, Name und Tätigkeit lassen sich weiterhin vorbereiten", async () => {
  const { call } = await confirmed();
  await db.run("UPDATE verification SET status = 'expired'");
  assert.equal(code(await save(call, { about: "Neu" })), "not_verified");
  assert.equal((await save(call, { headline: "Ökonomin" })).status, 200);
  await save(call, { display_name: "Beispielperson Neu" });
  await refuses(decide({ decision: "approve" }, "p1", "profile"), "not_verified");
});

test("eine Interessenbindung ohne Rolle geht nicht, auch nicht mit unsichtbaren Zeichen", async () => {
  const { call } = await start();
  for (const interest of [
    { group: "job", role: " \u200b " },
    { group: "job", role: "Rat", until: "bald" },
    { group: "erfunden", role: "Rat" },
  ]) {
    const answer = await save(call, { interests: [interest] });
    assert.deepEqual([code(answer), answer.body.error.field.split("[")[0].split(".")[0]], ["invalid", "interests"], JSON.stringify(interest));
  }
  assert.deepEqual((await save(call, { interests: [] })).body.interests, [], "«keine» ist eine Antwort");
  assert.equal((await save(call, { interests: null })).body.interests, null);
});

test("die Verwaltung findet Personen nach Name oder Adresse und sieht, ob sie bestätigt sind", async () => {
  await confirmed();
  assert.deepEqual(
    (await findPeople("beispielperson-a")).map((row) => ({ ...row })),
    [
      {
        id: "p1",
        name: NAME,
        handle: "beispielperson-a",
        status: "active",
        verification: "Person bestätigt über die Mail-Adresse @beispiel-hochschule.test, März 2027",
      },
    ],
  );
  assert.equal((await findPeople("%")).length, 0, "Platzhalter gelten nicht");
  assert.equal((await findPeople("beispiel-hochschule")).length, 0, "nach der Mail sucht niemand");
});

test("zwei Fenster überschreiben einander nicht", async () => {
  const { call } = await start();
  const { body } = await call("GET", "/profile");
  const answers = await Promise.all(["eins", "zwei"].map((about) => call("PUT", "/profile", { display_name: NAME, about, revision: body.revision })));
  assert.deepEqual(answers.map(code).sort(), [200, "conflict"]);
});

test("dasselbe nochmals, weil die Antwort verloren ging, ist kein Widerspruch", async () => {
  const { call } = await start();
  const { revision } = (await call("GET", "/profile")).body;
  const wanted = { display_name: NAME, headline: "Ökonomie", about: "Neu", website: "https://www.beispiel-person.ch/ueber", visible: true, revision };
  const first = await call("PUT", "/profile", wanted);
  assert.equal(first.status, 200);
  assert.deepEqual(await call("PUT", "/profile", wanted).then(({ status, body }) => [status, body]), [200, first.body]);
  for (const other of [{ about: "Anders" }, { headline: "Anders" }, { visible: false }])
    assert.equal(code(await call("PUT", "/profile", { ...wanted, ...other })), "conflict", JSON.stringify(other));
});

test("ein Name in fremder Schrift, eine Webseite ohne https und fremde Felder gehen nicht", async () => {
  const { call } = await start();
  for (const [more, field] of [
    [{ display_name: "Аnna Beispiel" }, "display_name"],
    [{ display_name: "Anna <b>" }, "display_name"],
    [{ website: "https://127.0.0.1/" }, "website"],
    [{ website: "http://www.beispiel.ch" }, "website"],
    [{ handle: "ich" }, "handle"],
    [{ verified: true }, "verified"],
  ]) {
    const answer = await save(call, more);
    assert.deepEqual([code(answer), answer.body.error?.field], ["invalid", field], JSON.stringify(more));
  }
});

test("gleiche Namen bekommen eigene Adressen, und die Prüfkarte warnt", async () => {
  const { server } = await confirmed();
  await addMember("p2");
  await db.run("UPDATE profile SET display_name = 'Beispielpersón A' WHERE member_id = 'p2'");
  await server.call("POST", "/verifications", { method: "call" }, { cookie: await signIn("p2") });
  const { checks } = await caseOf("verification", "p2");
  const same = checks.find((entry) => entry.label === "Gleicher Name auf der Plattform");
  assert.equal(same.ok, false);
  assert.match(same.detail, /Beispielperson A \(\/person\/beispielperson-a\)/);
  await decide({ decision: "confirm" }, "p2");
  assert.equal(await db.value("SELECT handle FROM profile WHERE member_id = 'p2'"), "beispielperson-a-2");
});

test("verbergen und wieder zeigen: Die Person liest die Regel und den Satz des Teams", async () => {
  const { call } = await confirmed();
  const hidden = async () => (await call("GET", "/profile")).body.hidden;
  assert.equal(await hidden(), null);
  await refuses(decide({ decision: "hide" }), "invalid", "rule");
  await decide({ decision: "hide", rule: "taeuschung", reason: " Die Stelle gibt es nicht. " });
  assert.deepEqual(await hidden(), {
    preliminary: false,
    rule: "taeuschung",
    reason: "Die Stelle gibt es nicht.",
    can_object_until: clock.plus({ days: 183 }),
  });
  assert.equal(await secondDb.value("SELECT what FROM stop_list WHERE subject = 'p1'"), "hidden");
  await refuses(decide({ decision: "hide", rule: "R-2" }), "conflict");
  await decide({ decision: "show" });
  assert.equal(await hidden(), null);
  assert.equal(await secondDb.value("SELECT count(*) FROM stop_list"), 0);
  await refuses(decide({ decision: "show" }), "conflict");
});

const bySystem = () => decidePerson("p1", { decision: "hide", rule: "respekt" }, { id: "system" });

test("vorläufig verborgen: Ein Mensch kann danach endgültig verbergen, die Seite überstimmt ihn nie", async () => {
  const { call } = await confirmed();
  const hidden = async () => (await call("GET", "/profile")).body.hidden;
  await bySystem();
  assert.deepEqual(await hidden(), { preliminary: true, rule: null, reason: null, can_object_until: null });
  await refuses(bySystem(), "conflict");
  advanceClock({ hours: 1 });
  await decide({ decision: "hide", rule: "taeuschung", reason: "Die Stelle gibt es nicht." });
  assert.deepEqual(
    [(await hidden()).preliminary, (await hidden()).rule, (await hidden()).can_object_until],
    [false, "taeuschung", clock.plus({ days: 183 })],
  );
  await refuses(bySystem(), "conflict");
  await refuses(decide({ decision: "hide", rule: "taeuschung" }), "conflict");
  const mails = await db.all("SELECT template, data FROM mail_queue WHERE template LIKE 'profile_%' ORDER BY created_at, id");
  assert.deepEqual(
    mails.map(({ template, data }) => [template, JSON.parse(data)]),
    [
      ["profile_paused", {}],
      ["profile_hidden", { rule: "taeuschung" }],
    ],
  );
  const log = await db.all("SELECT actor_id FROM audit_log WHERE action = 'account.hide' ORDER BY id");
  assert.deepEqual(
    log.map((entry) => entry.actor_id),
    ["system", "team"],
  );
});

test("verbirgt ein Mensch genau dann, wenn die Seite es vorläufig tut, gilt der Mensch", async (t) => {
  await confirmed();
  inTheSameSecond(t, () => decide({ decision: "hide", rule: "taeuschung" }));
  await refuses(bySystem(), "conflict");
  assert.equal(await db.value("SELECT hidden_by FROM profile WHERE member_id = 'p1'"), "team");
});

const handedIn = async () => {
  const place = await start();
  await place.begin({ method: "call" });
  return place;
};
const ofProfile = async (call, more) => (await call("GET", "/profile", null, more)).body.hidden.can_object_until;
const ofProof = async (call, more) => (await call("GET", "/verifications", null, more)).body.items[0].can_object_until;
for (const [what, prepare, decision, until] of [
  ["das Profil verborgen", confirmed, { decision: "hide", rule: "taeuschung" }, ofProfile],
  ["die Bestätigung entzogen", confirmed, { decision: "revoke", reason: "Die Stelle gibt es nicht." }, ofProof],
  ["der Nachweis abgelehnt", handedIn, { decision: "reject", reason: "Das Gespräch kam nicht zustande." }, ofProof],
])
  test(`${what}: Die Seite nennt genau den Tag, bis zu dem der Server einen Einspruch annimmt`, async () => {
    const { call } = await prepare();
    await decide(decision);
    const last = await until(call);
    assert.equal(last, clock.plus({ days: 183 }));
    const appeal = async () => {
      const more = { cookie: await signIn("p1") };
      const answer = await call("POST", "/tickets", report({ kind: "appeal", subject: "person", body: "Das stimmt nicht." }), more);
      return [code(answer), await until(call, more)];
    };
    advanceClock({ days: 182, hours: 23, minutes: 59 });
    assert.deepEqual(await appeal(), [201, last]);
    advanceClock({ minutes: 1 });
    assert.deepEqual(await appeal(), ["conflict", null]);
  });

test("ein Einspruch steht nur dort, wo der Server ihn auch so versteht", async () => {
  const { call, begin } = await confirmed();
  advanceClock({ minutes: 1 });
  await begin({ method: "call" });
  await decide({ decision: "reject", reason: "Nicht nötig." });
  const all = async () => (await call("GET", "/verifications")).body.items.map((item) => [item.status, item.can_object_until !== null]);
  assert.deepEqual(await all(), [
    ["rejected", false],
    ["confirmed", false],
  ]);
  advanceClock({ minutes: 1 });
  await decide({ decision: "revoke", reason: "Die Stelle gibt es nicht." });
  assert.deepEqual(
    await all(),
    [
      ["rejected", false],
      ["revoked", true],
    ],
    "es zählt der letzte Entscheid",
  );
  advanceClock({ minutes: 1 });
  await decide({ decision: "hide", rule: "taeuschung" });
  assert.deepEqual(
    (await all()).map(([, isOpen]) => isOpen),
    [false, false],
    "ist das Profil verborgen, gilt ein Einspruch dem",
  );
});

test("ist das Team länger weg, sagt die Seite das Datum danach", async () => {
  const { call, begin } = await start();
  await db.run("INSERT INTO setting (name, value, changed_at, changed_by) VALUES ('away_until', '2027-03-20', ?, 'team')", clock.now());
  await begin({ method: "call" });
  assert.equal((await call("GET", "/verifications")).body.answer_by, "2027-03-21T00:00:00.000Z");
});

test("Gesperrte stehen nicht im Eingang", async () => {
  const { begin } = await start();
  await begin({ method: "call" });
  await db.run("UPDATE member SET status = 'blocked' WHERE id = 'p1'");
  assert.deepEqual(await cases(), []);
});
