// Ein Konto eröffnen: nur mit ausdrücklichem Ja, nur mit dem Code aus der Mail und bis Stufe 3 nur mit einer Einladung.

import assert from "node:assert/strict";
import { test } from "node:test";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { newBrowser } from "../hilfe/geraet.js";
import { addApp, addPasskey, begin, confirmedAccount, elsewhere, invitationTo, lastMail, newAccount } from "../hilfe/konto.js";
import { newServer } from "../hilfe/server.js";

const MAIL = "person@beispiel.test";
const code = (answer) => answer.body?.error?.code;
const rows = async () =>
  Object.fromEntries(
    await Promise.all(["auth_user", "member", "profile", "consent", "mail_code"].map(async (table) => [table, await db.value(TABLES[table])])),
  );
const TABLES = {
  auth_user: "SELECT count(*) FROM auth_user",
  member: "SELECT count(*) FROM member",
  profile: "SELECT count(*) FROM profile",
  consent: "SELECT count(*) FROM consent",
  mail_code: "SELECT count(*) FROM mail_code",
};
const NOTHING = { auth_user: 0, member: 0, profile: 0, consent: 0, mail_code: 0 };

test("mit Passkey: Einladung, Code, Passkey, Ersatzcodes, fertig", async () => {
  const server = await newServer({ stage: 2 });
  const browser = newBrowser(server);
  const invitation = await invitationTo(MAIL);
  const begun = await begin(browser, MAIL, { invitation });
  assert.equal(begun.status, 202);
  assert.deepEqual(await rows(), { ...NOTHING, mail_code: 1 }, "vor dem Code gibt es kein Konto");
  assert.equal(browser.cookie(), null, "vor dem Code gibt es kein Cookie");

  const { template, data } = lastMail(server, MAIL);
  assert.equal(template, "code");
  assert.match(data.code, /^\d{6}$/);
  const confirmed = await browser.call("POST", "/account/confirm", { registration: begun.body.registration, code: data.code });
  assert.deepEqual([confirmed.status, confirmed.body.stage, confirmed.body.needs], [200, "first_step", ["set_up_factor"]]);
  assert.equal(code(await browser.call("GET", "/profile")), "factor_missing", "die Vorstufe darf nichts lesen");

  await addPasskey(browser);
  const { body: session } = await browser.call("GET", "/session");
  assert.deepEqual([session.stage, session.needs, session.member.role, session.member.verified], ["full", [], "member", false]);
  assert.deepEqual(session.member.can, ["save"]);
  const { body: recovery } = await browser.call("POST", "/account/factors/recovery");
  assert.equal(new Set(recovery.codes).size, 10);
  const { body: factors } = await browser.call("GET", "/account/factors");
  assert.equal(factors.passkeys[0].name, "Laptop");
  assert.deepEqual([factors.passkeys.length, factors.app, factors.password, factors.recovery_codes_left], [1, false, false, 10]);
  assert.deepEqual(await rows(), { auth_user: 1, member: 1, profile: 1, consent: 1, mail_code: 0 });
  assert.equal(await db.value("SELECT email FROM invitation"), null, "nach dem Einlösen bleibt die Adresse der Einladung nicht liegen");
});

test("mit Passwort und App: angemeldet erst nach dem ersten Code aus der App", async () => {
  const server = await newServer({ stage: 2 });
  const browser = await confirmedAccount(server, MAIL);
  assert.equal((await browser.call("POST", "/account/factors/totp/start")).body.error.field, "password", "zuerst das Passwort");
  await addApp(browser);
  assert.equal((await browser.call("GET", "/session")).body.stage, "full");
  assert.match(await db.value("SELECT password FROM auth_account"), /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  assert.doesNotMatch(await db.value("SELECT secret FROM auth_totp"), /^[A-Z2-7]+$/, "der Schlüssel der App liegt verschlüsselt da");
});

test("ohne Ja nimmt der Server nichts an, auch nicht mit einem Ja zu einem alten Wortlaut", async () => {
  const server = await newServer({ stage: 3 });
  const browser = newBrowser(server);
  for (const body of [
    { email: MAIL },
    { email: MAIL, consent: null },
    { email: MAIL, consent: true },
    { email: MAIL, consent: {} },
    { email: MAIL, consent: { text_version: "" } },
    { email: MAIL, consent: { text_version: "2026-01" } },
  ]) {
    const answer = await browser.call("POST", "/account", body);
    assert.equal(answer.status, 422, JSON.stringify(body));
  }
  assert.deepEqual(await rows(), NOTHING);
  assert.equal(server.mail.box.length, 0);
});

test("das Ja steht mit Wortlaut und dem Zeitpunkt da, an dem es gegeben wurde", async () => {
  const server = await newServer({ stage: 3 });
  const browser = newBrowser(server);
  const given = clock.now();
  const { registration } = (await begin(browser, MAIL)).body;
  advanceClock({ minutes: 4 });
  await browser.call("POST", "/account/confirm", { registration, code: lastMail(server, MAIL).data.code });
  assert.deepEqual(await db.one("SELECT purpose, text_version, given_at FROM consent"), {
    purpose: "account",
    text_version: "2027-01",
    given_at: given,
  });
});

test("bis Stufe 3 braucht es eine Einladung, und sie gilt nur für ihre Adresse, 14 Tage und einmal", async () => {
  for (const stage of [1, 2]) {
    const server = await newServer({ stage });
    const browser = newBrowser(server);
    assert.equal(code(await begin(browser, MAIL)), "invitation_needed");
    assert.equal(code(await begin(browser, MAIL, { invitation: "erfunden" })), "invitation_needed");
    const invitation = await invitationTo(MAIL);
    const foreign = await begin(browser, "andere@beispiel.test", { invitation });
    assert.deepEqual([code(foreign), foreign.body.error.field], ["invalid", "email"]);
    const old = await invitationTo("alt@beispiel.test");
    for (const days of [14, 1]) {
      advanceClock({ days });
      assert.equal(code(await begin(browser, "alt@beispiel.test", { invitation: old })), "invitation_needed");
    }
  }
  const server = await newServer({ stage: 2 });
  const invitation = await invitationTo(MAIL);
  const [first, second] = [newBrowser(server), newBrowser(server)];
  const begun = [(await begin(first, MAIL, { invitation })).body, (await begin(second, MAIL, { invitation })).body];
  const codes = server.mail.box.map((mail) => mail.data.code);
  assert.equal((await first.call("POST", "/account/confirm", { ...begun[0], code: codes[0] })).status, 200);
  assert.notEqual((await second.call("POST", "/account/confirm", { ...begun[1], code: codes[1] })).status, 200);
  assert.equal((await rows()).member, 1);
  assert.equal(code(await begin(newBrowser(server), MAIL, { invitation })), "invitation_needed");
});

test("eine Einladung, die das Team inzwischen zurückgezogen hat, ergibt kein Konto", async () => {
  const server = await newServer({ stage: 2 });
  const browser = newBrowser(server);
  const { registration } = (await begin(browser, MAIL, { invitation: await invitationTo(MAIL) })).body;
  await db.run("DELETE FROM invitation");
  assert.equal(code(await browser.call("POST", "/account/confirm", { registration, code: lastMail(server, MAIL).data.code })), "code_expired");
  assert.equal((await rows()).auth_user, 0);
});

test("ein Teamkonto entsteht nur mit einer Einladung dafür, nie durch eine Angabe in der Anfrage", async () => {
  const server = await newServer({ stage: 1 });
  const { id } = await newAccount(server, "team@beispiel.test", { role: "team" });
  assert.equal(await db.value("SELECT role FROM member WHERE id = ?", id), "team");
  assert.equal(await db.value("SELECT count(*) FROM audit_log WHERE action = 'account.accept_invitation' AND object = ?", `konto:${id}`), 1);
  const browser = newBrowser(server);
  const invitation = await invitationTo(MAIL);
  for (const more of [{ role: "team" }, { status: "active" }, { confirmed: true }]) {
    const answer = await begin(browser, MAIL, { invitation, ...more });
    assert.equal(answer.status, 422);
  }
});

test("gibt es zur Adresse schon ein Konto, ist die Antwort dieselbe, und nur die Mail sagt es", async () => {
  const server = await newServer({ stage: 3 });
  await newAccount(server, MAIL);
  const browser = elsewhere(server);
  const known = await begin(browser, MAIL);
  const unknown = await begin(browser, "neu@beispiel.test");
  assert.equal(known.status, unknown.status);
  assert.deepEqual(Object.keys(known.body), Object.keys(unknown.body));
  assert.equal(known.body.registration.length, unknown.body.registration.length);
  assert.equal(lastMail(server, MAIL).template, "account_exists");
  const guess = (registration) => browser.call("POST", "/account/confirm", { registration, code: "000000" });
  const [first, second] = [await guess(known.body.registration), await guess(unknown.body.registration)];
  assert.deepEqual([first.status, first.body], [second.status, second.body]);
});

test("ein Code gilt zehn Minuten, einmal und nur für die Registrierung, zu der er gehört", async () => {
  const server = await newServer({ stage: 3 });
  const [mine, other] = [newBrowser(server), elsewhere(server)];
  const { registration } = (await begin(mine, MAIL)).body;
  const { data } = lastMail(server, MAIL);
  const foreign = (await begin(other, "andere@beispiel.test")).body.registration;
  assert.equal(code(await other.call("POST", "/account/confirm", { registration: foreign, code: data.code })), "code_wrong");
  assert.equal(code(await other.call("POST", "/account/confirm", { registration: "gibt-es-nicht", code: data.code })), "code_wrong");
  advanceClock({ minutes: 10 });
  assert.equal(code(await mine.call("POST", "/account/confirm", { registration, code: data.code })), "code_expired");
  const again = (await begin(mine, MAIL)).body.registration;
  const fresh = lastMail(server, MAIL).data.code;
  assert.equal((await mine.call("POST", "/account/confirm", { registration: again, code: fresh })).status, 200);
  await addPasskey(mine);
  assert.equal(code(await mine.call("POST", "/account/confirm", { registration: again, code: fresh })), "code_wrong");
});

test("kommt die Antwort auf den Code nie an, geht es beim zweiten Klick am selben Ort weiter", async () => {
  const server = await newServer({ stage: 2 });
  const browser = newBrowser(server);
  const early = (await begin(browser, MAIL, { invitation: await invitationTo(MAIL) })).body.registration;
  const earlyCode = lastMail(server, MAIL).data.code;
  const { registration } = (await begin(browser, MAIL, { invitation: await invitationTo(MAIL) })).body;
  const answer = { registration, code: lastMail(server, MAIL).data.code };
  assert.equal((await browser.call("POST", "/account/confirm", answer)).status, 200);

  const same = newBrowser(server); // Mit der Antwort fehlt auch das Cookie
  const second = await same.call("POST", "/account/confirm", answer);
  assert.deepEqual([second.status, second.body.stage, second.body.needs], [200, "first_step", ["set_up_factor"]]);
  assert.equal(await db.value("SELECT count(*) FROM member"), 1, "ein Konto, nicht zwei");
  assert.equal(await db.value("SELECT count(*) FROM auth_session"), 1, "die Sitzung, die nie ankam, gilt nicht mehr");
  assert.equal(
    code(await same.call("POST", "/account/confirm", { registration: early, code: earlyCode })),
    "code_wrong",
    "ältere Codes gelten nicht mehr",
  );
  assert.equal(code(await same.call("POST", "/account/confirm", { ...answer, registration: "geraten" })), "code_wrong");

  await addPasskey(same);
  assert.equal(code(await newBrowser(server).call("POST", "/account/confirm", answer)), "code_wrong", "mit einem Zugang öffnet der Code nichts mehr");
});

test("fünf falsche Codes sperren nur den eigenen Anschluss, die echte Person kommt weiter", async () => {
  const server = await newServer({ stage: 3 });
  const browser = newBrowser(server);
  const { registration } = (await begin(browser, MAIL)).body;
  const right = lastMail(server, MAIL).data.code;
  const wrong = right === "000000" ? "111111" : "000000";
  const attacker = elsewhere(server);
  for (let i = 0; i < 5; i += 1) assert.equal(code(await attacker.call("POST", "/account/confirm", { registration, code: wrong })), "code_wrong");
  assert.equal(code(await attacker.call("POST", "/account/confirm", { registration, code: right })), "too_many");
  assert.equal((await browser.call("POST", "/account/confirm", { registration, code: right })).status, 200);
});

test("nach zehn falschen Eingaben gilt ein Code gar nicht mehr, auch nicht der richtige", async () => {
  const server = await newServer({ stage: 3 });
  const browser = newBrowser(server);
  const { registration } = (await begin(browser, MAIL)).body;
  const right = lastMail(server, MAIL).data.code;
  const wrong = right === "000000" ? "111111" : "000000";
  for (let i = 0; i < 10; i += 1) await elsewhere(server, 10 + Math.floor(i / 5)).call("POST", "/account/confirm", { registration, code: wrong });
  assert.equal(code(await browser.call("POST", "/account/confirm", { registration, code: right })), "code_wrong");
});

test("ging keine Mail hinaus, zählt es nicht als neues Konto. Sonst verbrauchte ein Anschluss die vierzig des Tages", async () => {
  const server = await newServer({ stage: 3 });
  const greedy = elsewhere(server);
  for (let i = 0; i < 10; i += 1) await greedy.call("POST", "/password/forgot", { email: `viele${i}@beispiel.test` });
  for (let i = 0; i < 3; i += 1) assert.equal(code(await begin(greedy, `neu${i}@beispiel.test`)), "too_many");
  assert.equal(await db.value("SELECT coalesce(sum(value), 0) FROM counter WHERE name LIKE 'signup:%'"), 0);
});

test("löst jemand anderes die drei Mails der Stunde aus, gilt der letzte Code auch für die echte Person", async () => {
  const server = await newServer({ stage: 3 });
  const attacker = elsewhere(server);
  for (let i = 0; i < 3; i += 1) await begin(attacker, MAIL);
  assert.equal(server.mail.box.length, 2, "der dritte Platz bleibt für einen Link frei");
  advanceClock({ minutes: 30 });
  const browser = newBrowser(server);
  const { registration } = (await begin(browser, MAIL)).body;
  assert.equal(server.mail.box.length, 2, "eine weitere Mail geht nicht hinaus");
  const answer = await browser.call("POST", "/account/confirm", { registration, code: lastMail(server, MAIL).data.code });
  assert.equal(answer.status, 200, answer.text);
});

test("nach dem Eröffnen gehen in derselben Stunde noch zwei Codes hinaus. Sonst bekäme die Person nach einer fremden Bitte keinen mehr", async () => {
  const server = await newServer({ stage: 2 });
  await confirmedAccount(server, MAIL);
  server.mail.box.length = 0;
  for (const from of [1, 2]) await elsewhere(server, from).call("POST", "/session/code", { email: MAIL, purpose: "recovery" });
  assert.equal(server.mail.box.length, 2);
});

test("ab dem vierten Konto je Anschluss braucht es eine Rechenaufgabe, mit einer Einladung nie", async () => {
  const server = await newServer({ stage: 3 });
  const browser = newBrowser(server);
  for (let i = 0; i < 3; i += 1) assert.equal((await begin(browser, `p${i}@beispiel.test`)).status, 202);
  const stopped = await begin(browser, "p4@beispiel.test");
  assert.equal(code(stopped), "task_needed");
  assert.ok(stopped.body.error.task);
  assert.equal((await begin(browser, "p5@beispiel.test", { invitation: await invitationTo("p5@beispiel.test") })).status, 202);
});

test("neue Konten verbrauchen nie alle Mails des Tages", async () => {
  const server = await newServer({ stage: 3 });
  let sent = 0;
  for (let i = 0; i < 60; i += 1) if ((await begin(elsewhere(server, 1 + (i % 250)), `p${i}@beispiel.test`)).status === 202) sent += 1;
  assert.equal(sent, 40);
  assert.equal(server.mail.box.length, 40);
});

test("eine Adresse, die sich nie bestätigt, ist nach spätestens zwei Stunden weg", async () => {
  const server = await newServer({ stage: 3 });
  const { runSchedule } = await import("../../src/app.js");
  await begin(newBrowser(server), MAIL);
  advanceClock({ hours: 1, minutes: 1 });
  await runSchedule("7 * * * *");
  assert.deepEqual(await rows(), NOTHING);
});

test("Adressen, mit denen sich später niemand anmelden könnte, gehen schon hier nicht", async () => {
  const server = await newServer({ stage: 3 });
  for (const email of ["a&b@beispiel.test", "zwei..punkte@beispiel.test", ".vorne@beispiel.test", "umlaut@bücher.test"])
    assert.equal((await begin(newBrowser(server), email)).status, 422, email);
});
