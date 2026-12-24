// Zehn gespielte Versuche, ein fremdes Konto zu übernehmen. Wer angreift, liest das Postfach der Person mit. Alle müssen scheitern.

import assert from "node:assert/strict";
import { test } from "node:test";
import { decidePerson } from "../../src/konten/entscheide.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember } from "../hilfe/anmeldung.js";
import { appCode, newDevice } from "../hilfe/geraet.js";
import { addPasskey, confirmedAccount, elsewhere, lastMail, newAccount, PASSWORD, passkeySignIn, passwordSignIn } from "../hilfe/konto.js";
import { newServer } from "../hilfe/server.js";

const MAIL = "person@beispiel.test";
const code = (answer) => answer.body?.error?.code ?? answer.status;
const OTHER = "vier gelbe Velos im Schnee";

// Drinnen ist nur, wer etwas lesen darf. Eine Vorstufe zählt nicht, solange sie keinen neuen Faktor einrichten kann.
async function isInside(browser) {
  if ((await browser.call("GET", "/profile")).status === 200) return true;
  const setup = await browser.call("POST", "/account/factors/passkey/start");
  return setup.status === 200;
}
const mailedCode = async (server, browser, purpose) => {
  await browser.call("POST", "/session/code", { email: MAIL, purpose });
  return lastMail(server, MAIL, "code")?.data.code;
};
const recover = (browser, mail_code, recovery_code) => browser.call("POST", "/session/recovery", { email: MAIL, mail_code, recovery_code });

const ATTACKS = {
  async "«Passwort vergessen» bei einem Konto nur mit Passkey"({ server, thief }) {
    await thief.call("POST", "/password/forgot", { email: MAIL });
    assert.equal(lastMail(server, MAIL).template, "no_password", "statt eines Links kommt ein Hinweis");
    assert.equal(lastMail(server, MAIL, "password_reset"), undefined);
  },
  async "neues Passwort über den Link, dann anmelden ohne App"({ server, thief }) {
    await thief.call("POST", "/password/forgot", { email: MAIL });
    const { token } = lastMail(server, MAIL, "password_reset").data;
    assert.equal((await thief.call("POST", "/password/reset", { token, password: OTHER })).status, 204);
    assert.equal((await passwordSignIn(thief, MAIL, OTHER)).body.stage, "first_step");
  },
  async "derselbe Link ein zweites Mal"({ server, thief, person }) {
    await person.browser.call("POST", "/password/forgot", { email: MAIL });
    const { token } = lastMail(server, MAIL, "password_reset").data;
    assert.equal((await person.browser.call("POST", "/password/reset", { token, password: OTHER })).status, 204);
    assert.equal(code(await thief.call("POST", "/password/reset", { token, password: "noch ein anderes Passwort" })), "gone");
    assert.equal(code(await passwordSignIn(thief, MAIL, "noch ein anderes Passwort")), "sign_in_failed");
  },
  async "ein Link nach elf Minuten"({ server, thief }) {
    await thief.call("POST", "/password/forgot", { email: MAIL });
    advanceClock({ minutes: 11 });
    const { token } = lastMail(server, MAIL, "password_reset").data;
    assert.equal(code(await thief.call("POST", "/password/reset", { token, password: OTHER })), "gone");
    assert.equal(code(await passwordSignIn(thief, MAIL, OTHER)), "sign_in_failed");
  },
  async "«Gerät verloren» nur mit dem Code aus der Mail"({ server, thief }) {
    const mail = await mailedCode(server, thief, "recovery");
    for (const guess of ["", "1-22222-22222", "10-ABCDE-FGHJK", "' OR 1=1"])
      assert.equal(code(await recover(thief, mail, guess)), "code_wrong", guess);
  },
  async "«Gerät verloren» mit einem Ersatzcode, der schon benutzt ist"({ server, thief, person }) {
    const used = person.recovery[0];
    assert.equal((await recover(person.browser, await mailedCode(server, person.browser, "recovery"), used)).status, 200);
    await addPasskey(person.browser);
    assert.equal(code(await recover(thief, await mailedCode(server, thief, "recovery"), used)), "code_wrong");
  },
  async "«Gerät verloren» mit dem Ersatzcode einer anderen Person"({ server, thief }) {
    const mine = await newAccount(server, "diebin@beispiel.test", { codes: true });
    assert.equal(code(await recover(thief, await mailedCode(server, thief, "recovery"), mine.recovery[0])), "code_wrong");
  },
  async "ein Code zum Entsperren als Code für «Gerät verloren»"({ server, thief, person }) {
    const mail = await mailedCode(server, thief, "unlock");
    assert.equal(code(await recover(thief, mail, person.recovery[0])), "code_wrong");
  },
  async "die Aufgabe für den eigenen Passkey mit dem fremden Konto vertauschen"({ server, thief, person }) {
    const own = await confirmedAccount(server, "diebin@beispiel.test", { browser: thief });
    const { body: options } = await own.call("POST", "/account/factors/passkey/start");
    const device = newDevice();
    const response = device.register({ ...options, user: { ...options.user, name: MAIL } });
    const task = [...own.jar].find(([name]) => name.endsWith(".aufgabe"));
    // Die Aufgabe der Diebin im Browser der Person: Der Passkey der Diebin darf nicht am Konto der Person landen
    person.browser.jar.set(...task);
    assert.equal(code(await person.browser.call("POST", "/account/factors/passkey", { name: "x", response })), "invalid");
    person.browser.jar.delete(task[0]);
    assert.equal(code(await passkeySignIn(elsewhere(server, 9), device)), "sign_in_failed");
    own.clear();
  },
  async "das Team zum Zurücksetzen überreden und sofort einrichten"({ server, thief, person }) {
    await addMember("team", { role: "team" });
    const early = await mailedCode(server, thief, "recovery");
    await decidePerson(person.id, { decision: "reset_factors", reason: "hat angerufen" }, { id: "team" });
    assert.equal(code(await recover(thief, early, "")), "too_many", "auch ein Code von vorher hilft nicht");
    server.mail.box.length = 0;
    await thief.call("POST", "/session/code", { email: MAIL, purpose: "recovery" });
    assert.equal(lastMail(server, MAIL).template, "factors_reset", "vor Ablauf der 72 Stunden gibt es keinen Code");
    assert.equal(code(await recover(thief, "000000", "")), "code_wrong");
    advanceClock({ hours: 71 });
    assert.equal(await mailedCode(server, thief, "recovery"), undefined);
  },
};

for (const [name, attack] of Object.entries(ATTACKS)) {
  test(`Übernahme scheitert: ${name}`, async () => {
    const server = await newServer({ stage: 2 });
    const onlyPasskey = name.includes("nur mit Passkey");
    const person = await newAccount(server, MAIL, { app: !onlyPasskey, codes: true });
    server.mail.box.length = 0;
    const thief = elsewhere(server);
    await attack({ server, thief, person });
    assert.equal(await isInside(thief), false, "die Diebin ist draussen");
  });
}

// ---- Und die echte Person kommt hinein ------------------------------------------------------------------------------------------------------

test("Gerät verloren: Code aus der Mail und ein Ersatzcode zusammen, danach ist jeder alte Zugang weg", async () => {
  const server = await newServer({ stage: 2 });
  const { browser, device, id, recovery } = await newAccount(server, MAIL, { app: true, codes: true });
  const phone = elsewhere(server);
  const answer = await recover(phone, await mailedCode(server, phone, "recovery"), recovery[3].toLowerCase().replaceAll("-", " "));
  assert.deepEqual([answer.status, answer.body.stage, answer.body.needs], [200, "first_step", ["set_up_factor"]]);
  assert.equal((await browser.call("GET", "/session")).body.signed_in, false, "alle anderen Geräte sind abgemeldet");
  assert.equal(code(await passkeySignIn(elsewhere(server, 1), device)), "sign_in_failed", "der alte Passkey gilt nicht mehr");
  assert.equal(code(await passwordSignIn(elsewhere(server, 2), MAIL)), "sign_in_failed", "das Passwort allein genügte sonst für einen neuen Faktor");
  const fresh = await addPasskey(phone);
  assert.equal((await phone.call("GET", "/account/factors")).body.recovery_codes_left, 9);
  assert.equal((await passkeySignIn(elsewhere(server, 3), fresh)).status, 200);
  const events = (await phone.call("GET", "/account/events")).body.items.map((item) => item.kind);
  assert.ok(events.includes("recovery_used"));
  assert.equal(await db.value("SELECT count(*) FROM mail_queue WHERE member_id = ? AND template = 'recovery_used'", id), 1);
});

test("Einrichten abgebrochen: Mit dem Code aus der Mail geht es weiter, solange das Konto nie einen Faktor hatte", async () => {
  const server = await newServer({ stage: 2 });
  await confirmedAccount(server, MAIL);
  const browser = elsewhere(server);
  const answer = await recover(browser, await mailedCode(server, browser, "recovery"), "");
  assert.deepEqual([answer.status, answer.body.needs], [200, ["set_up_factor"]]);
  await addPasskey(browser);
  const thief = elsewhere(server, 1);
  assert.equal(code(await recover(thief, await mailedCode(server, thief, "recovery"), "")), "code_wrong", "danach nicht mehr");
});

test("alles verloren und vom Team neu erkannt: nach 72 Stunden genügt der Code aus der Mail, bis ein neuer Faktor da ist", async () => {
  const server = await newServer({ stage: 2 });
  const { id, device } = await newAccount(server, MAIL, { codes: true });
  await addMember("team", { role: "team" });
  await decidePerson(id, { decision: "reset_factors", reason: "im Gespräch neu erkannt" }, { id: "team" });
  assert.equal(code(await passkeySignIn(elsewhere(server, 1), device)), "sign_in_failed");
  advanceClock({ hours: 72 });
  const browser = elsewhere(server);
  assert.equal((await recover(browser, await mailedCode(server, browser, "recovery"), "")).status, 200);
  await addPasskey(browser);
  assert.equal(await db.value("SELECT reset_from FROM member WHERE id = ?", id), null);
  const thief = elsewhere(server, 2);
  assert.equal(code(await recover(thief, await mailedCode(server, thief, "recovery"), "")), "code_wrong");
});

test("ein gesperrtes Konto verliert beim Wiederherstellen nicht den letzten Zugang", async () => {
  const server = await newServer({ stage: 2 });
  const { id, device, recovery } = await newAccount(server, MAIL, { codes: true });
  await addMember("team", { role: "team" });
  await decidePerson(id, { decision: "block", reason: "Drohung" }, { id: "team" });
  const browser = elsewhere(server);
  assert.equal(code(await recover(browser, await mailedCode(server, browser, "recovery"), recovery[0])), "blocked");
  assert.equal((await passkeySignIn(browser, device)).body.stage, "full");
});

test("nach einem neuen Passwort bleibt die App nötig, und der alte Code aus der App gilt nicht nochmals", async () => {
  const server = await newServer({ stage: 2 });
  const { secret } = await newAccount(server, MAIL, { passkey: false, app: true });
  const browser = elsewhere(server);
  const used = appCode(secret);
  await passwordSignIn(browser, MAIL, PASSWORD);
  await browser.call("POST", "/session/second-factor", { code: used });
  await browser.call("POST", "/password/forgot", { email: MAIL });
  const { token } = lastMail(server, MAIL, "password_reset").data;
  assert.equal(
    code(await browser.call("POST", "/password/reset", { token, password: "Sommer2026!" })),
    "invalid",
    "zu einfach, der Link gilt weiter",
  );
  assert.equal((await browser.call("POST", "/password/reset", { token, password: OTHER })).status, 204);
  assert.equal((await browser.call("GET", "/session")).body.signed_in, false);
  await passwordSignIn(browser, MAIL, OTHER);
  assert.equal(code(await browser.call("POST", "/session/second-factor", { code: used })), "code_wrong");
});

test("hat jemand die drei Mails der Stunde verbraucht, gilt der letzte Link für die echte Person weiter", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { passkey: false, app: true });
  for (let i = 0; i < 3; i += 1) await elsewhere(server).call("POST", "/password/forgot", { email: MAIL });
  advanceClock({ minutes: 40 });
  const browser = elsewhere(server, 1);
  await browser.call("POST", "/password/forgot", { email: MAIL });
  const { token } = lastMail(server, MAIL, "password_reset").data;
  assert.equal(server.mail.box.filter((mail) => mail.template === "password_reset").length, 3);
  assert.equal((await browser.call("POST", "/password/reset", { token, password: OTHER })).status, 204);
});
