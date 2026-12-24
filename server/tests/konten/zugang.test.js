// Der Zugang zum eigenen Konto ändert sich nur mit einem frischen Faktor, ein Weg hinein bleibt immer übrig, und die Person erfährt davon.

import assert from "node:assert/strict";
import { test } from "node:test";
import { compareLists } from "../../src/kern/loeschliste.js";
import { db, secondDb } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { appCode, newDevice, steady } from "../hilfe/geraet.js";
import { addApp, addPasskey, confirmedAccount, elsewhere, lastMail, newAccount, PASSWORD, passkeySignIn, passwordSignIn } from "../hilfe/konto.js";
import { newServer } from "../hilfe/server.js";
import { PARTS } from "../../src/app.js";

const MAIL = "person@beispiel.test";
const code = (answer) => answer.body?.error?.code ?? answer.status;
const queued = (id) => db.all("SELECT template FROM mail_queue WHERE member_id = ? ORDER BY id", id).then((rows) => rows.map((row) => row.template));
const kinds = async (browser) => (await browser.call("GET", "/account/events")).body.items.map((item) => item.kind);

test("der erste Faktor geht ohne vorhandenen, der zweite nur mit einem frischen", async () => {
  const server = await newServer({ stage: 2 });
  const browser = await confirmedAccount(server, MAIL);
  await addPasskey(browser);
  advanceClock({ minutes: 10 });
  assert.equal(code(await browser.call("POST", "/account/factors/passkey/start")), "fresh_factor_needed");
  assert.equal(code(await browser.call("PATCH", "/account", { password: PASSWORD })), "fresh_factor_needed");
});

test("ein zweiter Faktor steht in den Ereignissen, und die Person bekommt eine Mail", async () => {
  const server = await newServer({ stage: 2 });
  const { id, browser } = await newAccount(server, MAIL);
  assert.deepEqual(await queued(id), [], "beim Eröffnen gibt es nichts zu melden");
  await addPasskey(browser, newDevice(), "  ");
  await addApp(browser);
  assert.deepEqual(await queued(id), ["factor_added", "password_changed", "factor_added"]);
  assert.deepEqual((await kinds(browser)).slice(0, 3), ["factor_added", "password_changed", "factor_added"]);
  const { passkeys, app, password } = (await browser.call("GET", "/account/factors")).body;
  assert.deepEqual([passkeys.map((entry) => entry.name), app, password], [["Laptop", "Firefox auf Windows"], true, true]);
});

test("der letzte Faktor bleibt, auch wenn zwei Fenster gleichzeitig entfernen", async () => {
  const server = await newServer({ stage: 2 });
  const { browser, device } = await newAccount(server, MAIL);
  const second = await addPasskey(browser);
  const { passkeys } = (await browser.call("GET", "/account/factors")).body;
  const answers = await Promise.all(passkeys.map(({ id }) => browser.call("DELETE", `/account/factors/${id}`)));
  assert.deepEqual(answers.map(code).sort(), [200, "conflict"]);
  const left = await Promise.all([device, second].map((entry, index) => passkeySignIn(elsewhere(server, index + 1), entry)));
  assert.deepEqual(left.map(code).sort(), [200, "sign_in_failed"]);
  assert.equal(await secondDb.value("SELECT count(*) FROM stop_list WHERE what = 'factor_removed'"), 1);
  await compareLists();
});

test("Passwort und App gehen zusammen weg, und nur wenn ein Passkey bleibt", async () => {
  const server = await newServer({ stage: 2 });
  const only = await newAccount(server, "nur-app@beispiel.test", { passkey: false, app: true });
  assert.equal(code(await only.browser.call("DELETE", "/account/factors/app")), "conflict");
  const { id, browser } = await newAccount(server, MAIL, { app: true });
  const other = elsewhere(server);
  await passwordSignIn(other, MAIL);
  const answer = await browser.call("DELETE", "/account/factors/app");
  assert.deepEqual([answer.body.app, answer.body.password, answer.body.passkeys.length], [false, false, 1]);
  assert.equal((await other.call("GET", "/session")).body.signed_in, false, "andere Geräte sind abgemeldet");
  assert.equal(code(await passwordSignIn(elsewhere(server, 1), MAIL)), "sign_in_failed");
  assert.equal((await queued(id)).at(-1), "factor_removed");
  assert.equal(code(await browser.call("DELETE", "/account/factors/app")), "not_found");
});

test("fremde Faktoren und Sitzungen gibt es für mich nicht", async () => {
  const server = await newServer({ stage: 2 });
  const other = await newAccount(server, "andere@beispiel.test");
  const { browser } = await newAccount(server, MAIL);
  const factor = (await other.browser.call("GET", "/account/factors")).body.passkeys[0].id;
  const session = (await other.browser.call("GET", "/account/sessions")).body.items[0].id;
  const [foreign, none] = [
    await browser.call("DELETE", `/account/factors/${factor}`),
    await browser.call("DELETE", "/account/factors/gibt-es-nicht"),
  ];
  assert.deepEqual([foreign.status, foreign.body], [none.status, none.body]);
  const [taken, missing] = [
    await browser.call("DELETE", `/account/sessions/${session}`),
    await browser.call("DELETE", "/account/sessions/gibt-es-nicht"),
  ];
  assert.deepEqual([taken.status, taken.body, taken.status], [missing.status, missing.body, 404]);
  assert.equal((await other.browser.call("GET", "/session")).body.signed_in, true);
});

test("ein neues Handy ersetzt die alte App erst nach dem ersten richtigen Code", async () => {
  const server = await newServer({ stage: 2 });
  const { browser, secret } = await newAccount(server, MAIL, { passkey: false, app: true });
  const { secret: next } = (await browser.call("POST", "/account/factors/totp/start")).body;
  assert.equal(code(await browser.call("POST", "/account/factors/totp", { code: "000000" })), "code_wrong");
  const phone = elsewhere(server);
  await passwordSignIn(phone, MAIL);
  await steady();
  assert.equal((await phone.call("POST", "/session/second-factor", { code: appCode(secret) })).status, 200, "bis dahin gilt die alte");
  assert.equal((await browser.call("POST", "/account/factors/totp", { code: appCode(next) })).status, 201);
  const later = elsewhere(server, 1);
  await passwordSignIn(later, MAIL);
  assert.equal(code(await later.call("POST", "/session/second-factor", { code: appCode(secret, 1) })), "code_wrong", "danach nicht mehr");
  assert.equal((await later.call("POST", "/session/second-factor", { code: appCode(next, 1) })).status, 200);
});

test("ein neues Passwort meldet alle anderen Geräte ab, das eigene bleibt", async () => {
  const server = await newServer({ stage: 2 });
  const { browser, device } = await newAccount(server, MAIL, { app: true });
  const phone = elsewhere(server);
  await passkeySignIn(phone, device);
  assert.equal((await browser.call("PATCH", "/account", { password: "vier gelbe Velos im Schnee" })).body.stage, "full");
  assert.equal((await phone.call("GET", "/session")).body.signed_in, false);
  for (const password of ["kurz", "Sommer2026!", "Person@Beispiel.test"])
    assert.equal(code(await browser.call("PATCH", "/account", { password })), "invalid", password);
});

test("eine neue Mail-Adresse gilt erst mit ihrem Code, und die alte bekommt eine Nachricht", async () => {
  const server = await newServer({ stage: 2 });
  const { id, browser } = await newAccount(server, MAIL);
  const next = "neu@beispiel.test";
  const email = () => db.value("SELECT email FROM auth_user WHERE id = ?", id);
  assert.equal((await browser.call("PATCH", "/account", { email: "Neu@Beispiel.test" })).status, 200);
  assert.equal(await email(), MAIL);
  const { code: right } = lastMail(server, next).data;
  assert.equal(code(await browser.call("PATCH", "/account", { email: next, email_code: right === "111111" ? "222222" : "111111" })), "code_wrong");
  assert.equal(
    code(await browser.call("PATCH", "/account", { email: "dritte@beispiel.test", email_code: right })),
    "code_wrong",
    "der Code gilt nur für seine Adresse",
  );
  const other = await newAccount(server, "andere@beispiel.test");
  assert.equal(
    code(await other.browser.call("PATCH", "/account", { email: next, email_code: right })),
    "code_wrong",
    "und nur für die Person, die ihn verlangt hat",
  );
  assert.equal((await browser.call("PATCH", "/account", { email: next, email_code: right })).status, 200);
  assert.equal(await email(), next);
  assert.equal(lastMail(server, MAIL).template, "email_changed");
  const mails = server.mail.box.length;
  // Kam die Antwort nicht an, drückt die Person nochmals. Der Code ist weg, die Adresse gilt aber schon
  assert.equal((await browser.call("PATCH", "/account", { email: next, email_code: right })).status, 200);
  assert.equal(server.mail.box.length, mails, "und niemand bekommt eine zweite Nachricht");
  assert.equal(code(await browser.call("PATCH", "/account", { email: "punkt.@beispiel.test" })), "invalid", "damit könnte sich niemand anmelden");
});

test("geht die Nachricht an die alte Adresse nicht hinaus, ändert sich nichts", async () => {
  const server = await newServer({ stage: 2, strict: false });
  const { id, browser } = await newAccount(server, MAIL);
  await browser.call("PATCH", "/account", { email: "neu@beispiel.test" });
  const { code: right } = lastMail(server, "neu@beispiel.test").data;
  server.mail.fail = new Error("Postfach voll");
  assert.equal(code(await browser.call("PATCH", "/account", { email: "neu@beispiel.test", email_code: right })), "unavailable");
  assert.equal(await db.value("SELECT email FROM auth_user WHERE id = ?", id), MAIL);
});

test("eine Adresse mit Konto verrät sich auch einer angemeldeten Person nicht", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, "andere@beispiel.test");
  const { browser } = await newAccount(server, MAIL);
  const [taken, free] = [
    await browser.call("PATCH", "/account", { email: "andere@beispiel.test" }),
    await browser.call("PATCH", "/account", { email: "frei@beispiel.test" }),
  ];
  assert.deepEqual([taken.status, taken.body], [free.status, free.body]);
  assert.equal(lastMail(server, "andere@beispiel.test").template, "account_exists");
});

test("ein Konto schickt höchstens fünf Codes am Tag an neue Adressen, und raten lässt sich keiner", async () => {
  const server = await newServer({ stage: 2 });
  const { browser } = await newAccount(server, MAIL);
  const ask = (email, email_code) => browser.call("PATCH", "/account", { email, ...(email_code && { email_code }) });
  const target = "fremde@beispiel.test";
  for (let i = 0; i < 3; i += 1) assert.equal((await ask(target)).status, 200);
  const codes = server.mail.box.filter((mail) => mail.to === target).map((mail) => mail.data.code);
  assert.equal(codes.length, 2, "ging die erste Mail verloren, bringt «Nochmals» eine zweite");
  let wrong = 0;
  while (codes.includes(String(wrong).padStart(6, "0"))) wrong += 1;
  for (let i = 0; i < 10; i += 1) {
    await browser.call("PATCH", "/account", { email: target, email_code: String(wrong).padStart(6, "0") }, { address: `198.51.100.${20 + i}` });
  }
  for (const [index, right] of codes.entries())
    assert.notEqual(
      (await browser.call("PATCH", "/account", { email: target, email_code: right }, { address: `198.51.100.${60 + index}` })).status,
      200,
      "nach zehn falschen gilt auch der älteste nicht mehr",
    );
  for (let i = 0; i < 2; i += 1) assert.equal((await ask(`noch${i}@beispiel.test`)).status, 200);
  assert.equal(code(await ask("zuviel@beispiel.test")), "too_many");
});

test("dreissig Änderungen am Zugang je Tag, denn fast jede schickt eine Mail", async () => {
  const server = await newServer({ stage: 2 });
  const { browser, id } = await newAccount(server, MAIL);
  await db.run("DELETE FROM counter");
  const answers = [];
  for (let i = 0; i < 40; i += 1) answers.push(code(await browser.call("POST", "/account/factors/recovery")));
  assert.deepEqual([answers.filter((answer) => answer === 201).length, new Set(answers.slice(30))], [30, new Set(["too_many"])]);
  assert.ok((await db.value("SELECT count(*) FROM mail_queue WHERE member_id = ?", id)) <= 30);
});

test("neue Ersatzcodes machen die alten ungültig, und in der Datenbank steht keiner im Klartext", async () => {
  const server = await newServer({ stage: 2 });
  const { id, browser, recovery } = await newAccount(server, MAIL, { codes: true });
  for (const entry of recovery) assert.match(entry, /^(10|[1-9])-[2-9A-HJKMNP-TV-Z]{5}-[2-9A-HJKMNP-TV-Z]{5}$/);
  const { codes } = (await browser.call("POST", "/account/factors/recovery")).body;
  assert.equal(
    codes.some((entry) => recovery.includes(entry)),
    false,
  );
  assert.deepEqual(await queued(id), ["codes_renewed"]);
  const stored = (await db.all("SELECT code_hash FROM recovery_code")).map((row) => row.code_hash);
  assert.equal(stored.length, 10);
  for (const entry of stored) assert.match(entry, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  const phone = elsewhere(server);
  await phone.call("POST", "/session/code", { email: MAIL, purpose: "recovery" });
  const mail_code = lastMail(server, MAIL, "code").data.code;
  assert.equal(code(await phone.call("POST", "/session/recovery", { email: MAIL, mail_code, recovery_code: recovery[0] })), "code_wrong");
  assert.equal((await phone.call("POST", "/session/recovery", { email: MAIL, mail_code, recovery_code: codes[0] })).status, 200);
});

test("das Konto erinnert an die Ersatzcodes, bis die Person sagt, dass sie abgelegt sind", async () => {
  const server = await newServer({ stage: 2 });
  const { browser } = await newAccount(server, MAIL);
  const open = async () => (await browser.call("GET", "/account/factors")).body.recovery_codes_open;
  const keep = (made_at) => browser.call("PUT", "/account/factors/recovery", { made_at });
  assert.equal(await open(), null, "ohne Codes gibt es nichts zu erinnern");
  const first = (await browser.call("POST", "/account/factors/recovery")).body;
  assert.equal(await open(), first.made_at);
  advanceClock({ seconds: 5 });
  const second = (await browser.call("POST", "/account/factors/recovery")).body;
  assert.equal(code(await keep(first.made_at)), "conflict", "die Codes im alten Fenster gelten nicht mehr");
  assert.equal(await open(), second.made_at);
  const other = await newAccount(server, "andere@beispiel.test");
  assert.equal(code(await other.browser.call("PUT", "/account/factors/recovery", { made_at: second.made_at })), "conflict", "nur die eigenen");
  assert.equal((await keep(second.made_at)).status, 204);
  assert.equal(await open(), null);
  assert.equal((await keep(second.made_at)).status, 204, "ein zweiter Klick schadet nicht");
});

test("die Liste der Geräte zeigt ganze Sitzungen, und jede lässt sich einzeln beenden", async () => {
  const server = await newServer({ stage: 2 });
  const { browser, device } = await newAccount(server, MAIL, { app: true });
  const phone = elsewhere(server);
  await passkeySignIn(phone, device);
  await passwordSignIn(elsewhere(server, 1), MAIL); // Vorstufe
  const { items, next } = (await browser.call("GET", "/account/sessions")).body;
  assert.equal(next, null);
  assert.deepEqual(
    items.map((item) => [item.device, item.current]),
    [
      ["Firefox auf Windows", true],
      ["Firefox auf Windows", false],
    ],
  );
  assert.equal((await browser.call("DELETE", `/account/sessions/${items[1].id}`)).status, 204);
  assert.equal((await phone.call("GET", "/session")).body.signed_in, false);
  assert.equal((await browser.call("DELETE", `/account/sessions/${items[0].id}`)).status, 204);
  assert.equal(browser.cookie(), null, "wer sich selbst beendet, verliert auch das Cookie");
});

test("lange Listen von Ereignissen kommen in Stücken, ohne Lücke und ohne Doppeltes", async () => {
  const server = await newServer({ stage: 2 });
  await addMember("p1");
  await addMember("p2");
  for (let i = 0; i < 120; i += 1) {
    advanceClock({ minutes: 1 });
    await db.run(
      "INSERT INTO security_event (member_id, kind, at, device) VALUES (?, 'sign_in', '2027-02-01T10:00:00.000Z', ?)",
      i % 6 === 5 ? "p2" : "p1",
      String(i),
    );
  }
  const cookie = await signIn("p1");
  const seen = [];
  let cursor = null;
  do {
    const { body } = await server.call("GET", `/account/events${cursor ? `?cursor=${cursor}` : ""}`, null, { cookie });
    assert.ok(body.items.length <= 50);
    seen.push(...body.items.map((item) => Number(item.device)));
    cursor = body.next;
  } while (cursor);
  assert.deepEqual(seen, [...Array(120).keys()].filter((i) => i % 6 !== 5).reverse());
  assert.equal(code(await server.call("GET", "/account/events?cursor=abc", null, { cookie })), "invalid");
});

test("Hinweise kommen mit der Anmeldung, und gesehene kommen nicht wieder", async () => {
  let notices = [
    { kind: "new_model", code: "K7M2QX" },
    { kind: "ticket_answered", code: "M4XR7N" },
  ];
  const server = await newServer({ stage: 2, parts: { ...PARTS, meldungen: { routes: {}, noticesFor: async () => notices } } });
  await addMember("p1");
  const cookie = await signIn("p1");
  const shown = async () => (await server.call("GET", "/session", null, { cookie })).body.member.notices.map((notice) => notice.code);
  assert.deepEqual(await shown(), ["K7M2QX", "M4XR7N"]);
  const seen = [notices[0], { kind: "new_model", code: "GIBTES" }];
  assert.equal((await server.call("PUT", "/account/notices", { seen }, { cookie })).status, 204);
  assert.deepEqual(await shown(), ["M4XR7N"]);
  assert.equal(await db.value("SELECT notice_seen FROM member WHERE id = 'p1'"), '{"new_model K7M2QX":1}', "nur was es wirklich gibt");
  notices = [notices[1]];
  await server.call("PUT", "/account/notices", { seen: [notices[0]] }, { cookie });
  assert.equal(await db.value("SELECT notice_seen FROM member WHERE id = 'p1'"), '{"ticket_answered M4XR7N":1}', "was es nicht mehr gibt, fällt weg");
});
