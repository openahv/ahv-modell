// Zehn gespielte Versuche, ein fremdes Konto zu übernehmen. Wer angreift, liest das Postfach der Person mit. Alle müssen scheitern.

import assert from "node:assert/strict";
import { test } from "node:test";
import { compareLists } from "../../src/kern/loeschliste.js";
import { resetWithToken } from "../../src/konten/bibliothek.js";
import { decidePerson } from "../../src/konten/entscheide.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember } from "../hilfe/anmeldung.js";
import { appCode, newDevice } from "../hilfe/geraet.js";
import { addPasskey, confirmedAccount, elsewhere, lastMail, newAccount, PASSWORD, passkeySignIn, passwordSignIn } from "../hilfe/konto.js";
import { newServer, ORIGIN } from "../hilfe/server.js";

const MAIL = "person@beispiel.test";
const code = (answer) => answer.body?.error?.code ?? answer.status;
const OTHER = "vier gelbe Velos im Schnee";

// Drinnen ist nur, wer etwas lesen darf. Eine Vorstufe zählt nicht, solange sie keinen neuen Faktor einrichten kann.
async function isInside(browser) {
  if ((await browser.call("GET", "/profile")).status === 200) return true;
  const setup = await browser.call("POST", "/account/factors/passkey/start");
  return setup.status === 200;
}
// Kommt auf die Bitte keine Mail, weil es in dieser Stunde schon drei waren, scheiterte der Versuch danach aus dem falschen Grund
const mailedCode = async (server, browser, purpose) => {
  const before = server.mail.box.length;
  await browser.call("POST", "/session/code", { email: MAIL, purpose });
  assert.ok(server.mail.box.length > before, "auf diese Bitte kam keine Mail");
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
    advanceClock({ minutes: 61 }); // die Mail vom Eröffnen zählt nicht mehr mit
    await passkeySignIn(person.browser, person.device);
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
  const mailed = await mailedCode(server, phone, "recovery");
  const answer = await recover(phone, mailed, recovery[3].toLowerCase().replaceAll("-", " "));
  assert.deepEqual([answer.status, answer.body.stage, answer.body.needs], [200, "first_step", ["set_up_factor"]]);
  assert.equal(code(await recover(elsewhere(server, 4), mailed, recovery[4])), "code_wrong", "auch der Code aus der Mail gilt nur einmal");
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

test("Einrichten zweimal abgebrochen: Auch der dritte Anlauf in derselben Stunde bekommt seinen Code", async () => {
  const server = await newServer({ stage: 2 });
  await confirmedAccount(server, MAIL);
  for (let i = 0; i < 3; i += 1) {
    const browser = elsewhere(server, 10 + i);
    assert.equal((await recover(browser, await mailedCode(server, browser, "recovery"), "")).status, 200, `Anlauf ${i + 2}`);
  }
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

test("ein Link zum Zurücksetzen, der noch unterwegs ist, überlebt «Faktoren zurücksetzen» nicht", async () => {
  const server = await newServer({ stage: 2 });
  const { id } = await newAccount(server, MAIL, { passkey: false, app: true });
  await addMember("team", { role: "team" });
  const thief = elsewhere(server); // liest das Postfach mit
  await thief.call("POST", "/password/forgot", { email: MAIL });
  const { token } = lastMail(server, MAIL, "password_reset").data;
  await decidePerson(id, { decision: "reset_factors", reason: "Konto übernommen" }, { id: "team" });
  advanceClock({ minutes: 9 });
  for (let i = 0; i < 3; i += 1) await thief.call("POST", "/password/forgot", { email: MAIL }); // die vierte Bitte belebt sonst alte Links
  assert.equal(code(await thief.call("POST", "/password/reset", { token, password: OTHER })), "gone");
  assert.equal(await db.value("SELECT count(*) FROM auth_account WHERE userId = ?", id), 0);
  assert.equal(await db.value("SELECT reset_from IS NOT NULL FROM member WHERE id = ?", id), 1);
  assert.equal(await db.value("SELECT count(*) FROM auth_token WHERE value = ?", id), 0);
});

test("ein Link zum Zurücksetzen schafft nie ein Passwort, wo keines mehr ist, und nach einer neuen Mail-Adresse gilt er nicht mehr", async () => {
  const server = await newServer({ stage: 2 });
  const { browser, id } = await newAccount(server, MAIL, { app: true });
  await browser.call("POST", "/password/forgot", { email: MAIL });
  const { token: first } = lastMail(server, MAIL, "password_reset").data;
  await db.run("DELETE FROM auth_totp WHERE userId = ?", id);
  assert.equal(code(await browser.call("POST", "/password/reset", { token: first, password: OTHER })), "gone");

  const other = await newAccount(server, "andere@beispiel.test", { app: true });
  await other.browser.call("POST", "/password/forgot", { email: other.email });
  const { token } = lastMail(server, other.email, "password_reset").data;
  await other.browser.call("PATCH", "/account", { email: "neu@beispiel.test" });
  const { code: email_code } = lastMail(server, "neu@beispiel.test", "code").data;
  assert.equal((await other.browser.call("PATCH", "/account", { email: "neu@beispiel.test", email_code })).status, 200);
  assert.equal(code(await other.browser.call("POST", "/password/reset", { token, password: OTHER })), "gone");
});

test("wer nur das Postfach liest, kann den Code aus der App nicht mit immer neuen Passwörtern erraten", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { passkey: false, app: true });
  const thief = elsewhere(server);
  let done = 0;
  for (let hour = 0; hour < 8; hour += 1) {
    await thief.call("POST", "/password/forgot", { email: MAIL });
    const { token } = lastMail(server, MAIL, "password_reset").data;
    const answer = await thief.call("POST", "/password/reset", { token, password: `${OTHER} ${hour}` });
    if (answer.status === 204) done += 1;
    else assert.equal(code(answer), "too_many");
    advanceClock({ hours: 1 });
  }
  assert.equal(done, 5);
});

test("zweimal auf «Speichern» gedrückt: Es gilt ein neues Passwort, und mit einer alten Sicherung käme nur das alte weg", async () => {
  const server = await newServer({ stage: 2 });
  const { id } = await newAccount(server, MAIL, { passkey: false, app: true });
  advanceClock({ hours: 1 });
  const browser = elsewhere(server);
  await browser.call("POST", "/password/forgot", { email: MAIL });
  const { token } = lastMail(server, MAIL, "password_reset").data;
  assert.equal((await browser.call("POST", "/password/reset", { token, password: OTHER })).status, 204);
  advanceClock({ seconds: 1 });
  // Der zweite Klick hatte den Link schon geprüft, als der erste ihn einlöste
  assert.equal(await resetWithToken(ORIGIN, id, token, OTHER), false);
  await compareLists();
  assert.equal((await passwordSignIn(elsewhere(server, 1), MAIL, OTHER)).body.stage, "first_step");
});

test("öffnet der Code allein ein Konto, zählt jede falsche Eingabe bei allen Codes, die noch gelten", async () => {
  const server = await newServer({ stage: 2 });
  const { id } = await newAccount(server, MAIL, { codes: true });
  await addMember("team", { role: "team" });
  await decidePerson(id, { decision: "reset_factors", reason: "im Gespräch neu erkannt" }, { id: "team" });
  advanceClock({ hours: 73 });
  const codes = [];
  for (let i = 0; i < 2; i += 1) codes.push(await mailedCode(server, elsewhere(server), "recovery")); // mehr gibt es in einer Stunde nicht
  let wrong = 0;
  while (codes.includes(String(wrong).padStart(6, "0"))) wrong += 1;
  for (let i = 0; i < 50; i += 1) await recover(elsewhere(server, 20 + Math.floor(i / 5)), String(wrong).padStart(6, "0"), "");
  for (const [index, right] of codes.entries())
    assert.equal(code(await recover(elsewhere(server, 100 + index), right, "")), "code_wrong", `Code ${index}`);
});

test("schützt noch ein Ersatzcode das Konto, sperrt niemand mit falschen Codes die echte Person aus", async () => {
  const server = await newServer({ stage: 2 });
  const { recovery } = await newAccount(server, MAIL, { codes: true });
  const browser = elsewhere(server);
  const right = await mailedCode(server, browser, "recovery");
  const wrong = right === "000000" ? "111111" : "000000";
  for (let i = 0; i < 100; i += 1) await recover(elsewhere(server, 20 + Math.floor(i / 5)), wrong, "1-AAAAA-AAAAA");
  assert.equal((await recover(browser, right, recovery[0])).status, 200);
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
  assert.equal(server.mail.box.filter((mail) => mail.template === "password_reset").length, 2, "der dritte Platz bleibt für einen Code frei");
  assert.equal((await browser.call("POST", "/password/reset", { token, password: OTHER })).status, 204);
});
