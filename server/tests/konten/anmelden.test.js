// Anmelden mit Passkey, mit Passwort und App, und was geschieht, wenn jemand rät.

import assert from "node:assert/strict";
import { test } from "node:test";
import { who } from "../../src/kern/index.js";
import { COOKIE } from "../../src/kern/sitzung.js";
import { sessionInLibrary } from "../../src/konten/bibliothek.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock, setClock } from "../../src/plattform/uhr.js";
import { appCode, newBrowser, newDevice } from "../hilfe/geraet.js";
import { begin, elsewhere, lastMail, newAccount, PASSWORD, passkeySignIn, passwordSignIn } from "../hilfe/konto.js";
import { newServer, ORIGIN } from "../hilfe/server.js";

const MAIL = "person@beispiel.test";
const code = (answer) => answer.body?.error?.code ?? answer.status;
const stage = async (browser) => (await browser.call("GET", "/session")).body.stage;

// ---- Passkey --------------------------------------------------------------------------------------------------------------------------------

test("ein Passkey meldet in einem Schritt an", async () => {
  const server = await newServer({ stage: 2 });
  const { device } = await newAccount(server, MAIL);
  const browser = elsewhere(server);
  const answer = await passkeySignIn(browser, device);
  assert.deepEqual([answer.status, answer.body.stage], [200, "full"]);
  assert.deepEqual([...browser.jar.keys()], [COOKIE], "das Cookie der Aufgabe ist danach weg");
  assert.equal((await browser.call("POST", "/account/factors/recovery")).status, 201, "der Passkey ist zugleich der frische Faktor");
});

test("ein Passkey gilt nur auf unserer Adresse, nur mit Finger oder PIN und nur für die gestellte Aufgabe", async () => {
  const server = await newServer({ stage: 2 });
  const { device } = await newAccount(server, MAIL);
  const browser = elsewhere(server);
  assert.equal(code(await passkeySignIn(browser, device, { origin: "https://openahv-login.test" })), "sign_in_failed");
  assert.equal(code(await passkeySignIn(browser, device, { host: "openahv-login.test" })), "sign_in_failed");
  assert.equal(code(await passkeySignIn(browser, device, { pin: false })), "sign_in_failed");
  assert.equal(code(await passkeySignIn(browser, newDevice())), "sign_in_failed", "ein fremdes Gerät");
  const { body: task } = await browser.call("POST", "/session/passkey/start");
  const response = device.signIn(task);
  const send = (from) => from.call("POST", "/session/passkey", { response, own_device: true });
  assert.equal(code(await send(newBrowser(server))), "sign_in_failed", "ein anderer Browser hat diese Aufgabe nie bekommen");
  const jar = new Map(browser.jar);
  assert.equal((await send(browser)).status, 200);
  for (const [name, value] of jar) browser.jar.set(name, value);
  assert.equal(code(await send(browser)), "sign_in_failed", "dieselbe Antwort ein zweites Mal");
});

test("eine Antwort in falscher Form ist ein Fehler der Eingabe und keine Störung", async () => {
  const server = await newServer({ stage: 2 });
  const { device } = await newAccount(server, MAIL);
  const browser = elsewhere(server);
  const { body: task } = await browser.call("POST", "/session/passkey/start");
  const good = device.signIn(task);
  for (const response of [{}, { id: good.id }, { ...good, response: null }, { ...good, id: 5 }, { ...good, type: "x" }, { ...good, response: {} }])
    assert.equal(
      code(await browser.call("POST", "/session/passkey", { response, own_device: true })),
      "invalid",
      JSON.stringify(response).slice(0, 80),
    );
  const broken = { ...good, response: { ...good.response, clientDataJSON: "x" } };
  assert.equal(code(await browser.call("POST", "/session/passkey", { response: broken, own_device: true })), "sign_in_failed");
});

// ---- Passwort und App -----------------------------------------------------------------------------------------------------------------------

test("ein Passwort allein ist nur die Vorstufe, erst der Code aus der App meldet an", async () => {
  const server = await newServer({ stage: 2 });
  const { secret } = await newAccount(server, MAIL, { passkey: false, app: true });
  const browser = elsewhere(server);
  const first = await passwordSignIn(browser, MAIL);
  assert.deepEqual([first.body.stage, first.body.needs, first.body.member], ["first_step", ["second_factor"], undefined]);
  for (const [method, path] of [
    ["GET", "/profile"],
    ["GET", "/account/factors"],
    ["GET", "/account/sessions"],
    ["GET", "/documents"],
  ])
    assert.equal(code(await browser.call(method, path)), "factor_missing", path);
  assert.equal(
    code(await browser.call("POST", "/account/factors/passkey/start")),
    "fresh_factor_needed",
    "mit dem Passwort allein kein neuer Faktor",
  );
  assert.equal(code(await browser.call("PATCH", "/account", { password: "ganz neues Passwort hier" })), "fresh_factor_needed");
  const before = browser.jar.get(COOKIE);
  const second = await browser.call("POST", "/session/second-factor", { code: appCode(secret) });
  assert.equal(second.body.stage, "full");
  assert.notEqual(browser.jar.get(COOKIE), before, "nach dem Faktor gibt es eine neue Sitzung");
  assert.equal(await db.value("SELECT count(*) FROM auth_session WHERE factorAt IS NULL"), 0, "die Vorstufe ist weg");
});

test("jeder Code aus der App gilt einmal", async () => {
  const server = await newServer({ stage: 2 });
  const { secret } = await newAccount(server, MAIL, { passkey: false, app: true });
  const used = appCode(secret);
  const [first, second] = [elsewhere(server, 1), elsewhere(server, 2)];
  for (const browser of [first, second]) await passwordSignIn(browser, MAIL);
  assert.equal((await first.call("POST", "/session/second-factor", { code: used })).status, 200);
  assert.equal(code(await second.call("POST", "/session/second-factor", { code: used })), "code_wrong");
});

test("nach fünf falschen Codes ist zehn Minuten Schluss, und ein neues Passwort beginnt von vorn", async () => {
  const server = await newServer({ stage: 2 });
  const { secret, id } = await newAccount(server, MAIL, { passkey: false, app: true });
  const thief = elsewhere(server); // kennt das Passwort
  await passwordSignIn(thief, MAIL);
  const right = appCode(secret, 1);
  const wrong = [0, 1, 2, 3, 4, 5, 6]
    .map((n) => String(n).repeat(6))
    .filter((entry) => ![-1, 0, 1, 2].some((ahead) => appCode(secret, ahead) === entry));
  for (const entry of wrong.slice(0, 5)) assert.equal(code(await thief.call("POST", "/session/second-factor", { code: entry })), "code_wrong");
  const person = newBrowser(server);
  await passwordSignIn(person, MAIL);
  assert.equal(code(await person.call("POST", "/session/second-factor", { code: right })), "too_many", "auch von einem anderen Anschluss");
  advanceClock({ minutes: 1 }); // die zehn Minuten sind noch nicht um
  await person.call("POST", "/password/forgot", { email: MAIL });
  const { token } = lastMail(server, MAIL, "password_reset").data;
  assert.equal((await person.call("POST", "/password/reset", { token, password: "vier gelbe Velos im Schnee" })).status, 204);
  assert.equal(await db.value("SELECT count(*) FROM auth_session WHERE userId = ?", id), 0, "das neue Passwort wirft die Diebin hinaus");
  assert.equal(code(await passwordSignIn(thief, MAIL)), "sign_in_failed");
  await passwordSignIn(person, MAIL, "vier gelbe Velos im Schnee");
  assert.equal((await person.call("POST", "/session/second-factor", { code: right })).status, 200);
});

test("ein richtiger Code zählt nicht, sonst wäre nach fünfmal Anmelden Schluss", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { passkey: false, app: true });
  const browser = newBrowser(server);
  for (let i = 0; i < 25; i += 1) assert.equal((await passwordSignIn(browser, MAIL)).status, 200, `Versuch ${i}`);
});

// ---- Durchprobieren -------------------------------------------------------------------------------------------------------------------------

const tally = (tries) => {
  const seen = {};
  for (const answer of tries) seen[code(answer)] = (seen[code(answer)] ?? 0) + 1;
  return seen;
};

test("tausend falsche Passwörter gegen ein Konto von tausend Anschlüssen: zwanzig werden geprüft, und die echte Person kommt trotzdem hinein", async () => {
  const server = await newServer({ stage: 2 });
  const { device, secret } = await newAccount(server, MAIL, { app: true });
  const answers = [];
  for (let i = 0; i < 1000; i += 1) {
    const browser = newBrowser(server, { address: `10.${Math.floor(i / 250)}.${i % 250}.1` });
    answers.push(await passwordSignIn(browser, MAIL, `falsches Passwort ${i}`));
  }
  assert.deepEqual(tally(answers), { sign_in_failed: 20, too_many: 980 });

  assert.equal((await passkeySignIn(newBrowser(server), device)).status, 200, "mit Passkey sofort");

  const browser = newBrowser(server);
  assert.equal(code(await passwordSignIn(browser, MAIL)), "too_many", "auch das richtige Passwort wartet");
  // Jemand anderes hat die drei Mails der Stunde schon ausgelöst
  for (let i = 0; i < 3; i += 1) await elsewhere(server).call("POST", "/session/code", { email: MAIL, purpose: "unlock" });
  advanceClock({ minutes: 9 });
  assert.equal((await browser.call("POST", "/session/code", { email: MAIL, purpose: "unlock" })).status, 202);
  advanceClock({ minutes: 9 });
  const { code: mail_code } = lastMail(server, MAIL, "code").data;
  assert.equal((await passwordSignIn(browser, MAIL, PASSWORD, { mail_code })).body.stage, "first_step");
  assert.equal((await browser.call("POST", "/session/second-factor", { code: appCode(secret, 1) })).body.stage, "full");
});

test("tausend falsche Passwörter von einem Anschluss gegen fünfhundert Konten: zwanzig werden geprüft", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { app: true });
  const attacker = elsewhere(server);
  const answers = [];
  for (let i = 0; i < 1000; i += 1)
    answers.push(await passwordSignIn(attacker, i % 500 === 0 ? MAIL : `konto${i % 500}@beispiel.test`, "Sommer2026!"));
  assert.deepEqual(tally(answers), { sign_in_failed: 20, too_many: 980 });
  assert.equal((await passwordSignIn(newBrowser(server), MAIL)).status, 200, "andere Anschlüsse merken davon nichts");
});

test("der Code aus der Mail allein öffnet nichts und erlaubt höchstens fünf Passwörter, alle Anschlüsse zusammen", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { app: true });
  const thief = elsewhere(server); // liest das Postfach mit
  await thief.call("POST", "/session/code", { email: MAIL, purpose: "unlock" });
  const { code: mail_code } = lastMail(server, MAIL, "code").data;
  const answers = [];
  for (let i = 0; i < 12; i += 1) answers.push(await passwordSignIn(elsewhere(server, 10 + i), MAIL, `falsches Passwort ${i}`, { mail_code }));
  assert.deepEqual(tally(answers), { sign_in_failed: 5, too_many: 7 });
  assert.equal(await stage(thief), "none");
});

// ---- Mails ----------------------------------------------------------------------------------------------------------------------------------

// Worum jemand für eine fremde Adresse bitten kann: ohne Konto (from) und mit einem eigenen (own)
const ASKS = {
  "einen Code zum Entsperren": ({ from }) => from.call("POST", "/session/code", { email: MAIL, purpose: "unlock" }),
  "einen Code nach verlorenem Gerät": ({ from }) => from.call("POST", "/session/code", { email: MAIL, purpose: "recovery" }),
  "ein neues Passwort": ({ from }) => from.call("POST", "/password/forgot", { email: MAIL }),
  "ein neues Konto": ({ from }) => begin(from, MAIL),
  "diese Adresse fürs eigene Konto": ({ own }) => own.call("PATCH", "/account", { email: MAIL }),
  "einen Nachweis über diese Adresse": ({ own }) => own.call("POST", "/verifications", { method: "org_email", address: MAIL }),
};
const HOUR = { minutes: 61 }; // so lange zählen die Mails vom Eröffnen mit
const askCode = (browser, purpose = "unlock") => browser.call("POST", "/session/code", { email: MAIL, purpose });

for (const [index, first] of Object.keys(ASKS).entries()) {
  test(`höchstens drei Mails je Adresse und Stunde, auch wenn jemand Fremdes um ${first} bittet, und die echte Person kommt hinein`, async () => {
    const server = await newServer({ stage: 3 });
    const lost = index % 2 === 1; // einmal mit dem Passwort, einmal mit einem Ersatzcode
    const { recovery } = await newAccount(server, MAIL, { passkey: false, app: true, codes: lost });
    const { browser: own, device } = await newAccount(server, "andere@beispiel.test");
    assert.equal((await own.call("PUT", "/profile", { display_name: "Beispielperson B", revision: 1 })).status, 200);
    advanceClock(HOUR);
    await passkeySignIn(own, device);
    server.mail.box.length = 0;
    const mails = () => server.mail.box.filter((mail) => mail.to === MAIL);

    const wishes = [first, ...Object.keys(ASKS).filter((name) => name !== first)].flatMap((what) => [what, what, what]);
    for (const [number, what] of wishes.entries()) {
      const { status, text } = await ASKS[what]({ from: elsewhere(server, 10 + number), own });
      assert.ok(status < 300, `${what}: ${text}`);
    }
    assert.equal(
      mails().length,
      3,
      mails().map((mail) => mail.data.purpose ?? mail.template),
    );
    advanceClock({ minutes: 30 }); // Codes und Links sind längst abgelaufen

    const browser = elsewhere(server, 150);
    const password = "vier gelbe Velos im Schnee";
    await browser.call("POST", "/password/forgot", { email: MAIL });
    const { token } = lastMail(server, MAIL, "password_reset").data;
    assert.equal((await browser.call("POST", "/password/reset", { token, password })).status, 204);
    await askCode(browser, lost ? "recovery" : "unlock");
    const { code: mail_code } = mails().findLast((mail) => ["unlock", "recovery"].includes(mail.data.purpose)).data;
    const { body, text } = lost
      ? await browser.call("POST", "/session/recovery", { email: MAIL, mail_code, recovery_code: recovery[0] })
      : await passwordSignIn(browser, MAIL, password, { mail_code });
    assert.equal(body.stage, "first_step", text);
    assert.equal(mails().length, 3, "auch für die echte Person geht keine vierte hinaus");
  });
}

test("ein benutzter Code oder Link macht seinen Platz frei, sonst käme die Person nur einmal in der Stunde hinein", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { app: true });
  advanceClock(HOUR);
  const attack = async (i) => {
    for (let k = 0; k < 3; k += 1) {
      await askCode(elsewhere(server, 10 + 10 * i + k));
      await ASKS["ein neues Passwort"]({ from: elsewhere(server, 100 + 10 * i + k) });
    }
  };
  let password = PASSWORD;
  for (let i = 1; i <= 3; i += 1) {
    await attack(i);
    const browser = elsewhere(server, 200 + i);
    await askCode(browser);
    const { code: mail_code } = lastMail(server, MAIL, "code").data;
    assert.equal((await passwordSignIn(browser, MAIL, password, { mail_code })).body.stage, "first_step", `Code ${i}`);
    await browser.call("POST", "/password/forgot", { email: MAIL });
    const { token } = lastMail(server, MAIL, "password_reset").data;
    password = `neues Passwort Nummer ${i}`;
    assert.equal((await browser.call("POST", "/password/reset", { token, password })).status, 204, `Link ${i}`);
  }
});

test("bestätigt der Mailserver zu spät, gilt der Code trotzdem, und es gehen nicht mehr Mails hinaus als sonst", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { app: true });
  advanceClock(HOUR);
  server.mail.box.length = 0;
  const browser = elsewhere(server);
  server.mail.fail = Object.assign(new Error("keine Antwort"), { onItsWay: true });
  for (let i = 0; i < 6; i += 1) await askCode(browser).catch(() => {});
  assert.equal(server.mail.box.length, 2);
  const { code: mail_code } = lastMail(server, MAIL, "code").data;
  assert.equal((await passwordSignIn(browser, MAIL, PASSWORD, { mail_code })).body.stage, "first_step");
});

test("sechzig fremde Bitten im selben Augenblick verdrängen die eine der echten Person nicht", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { app: true });
  advanceClock(HOUR);
  const others = (from) =>
    Array.from({ length: 30 }, (_, i) =>
      server.call("POST", "/session/code", { email: MAIL, purpose: i % 2 ? "unlock" : "recovery" }, { address: `198.51.100.${from + i}` }),
    );
  await Promise.all(others(100).slice(0, 2));
  await server.settle();
  await Promise.all([...others(1), elsewhere(server, 200).call("POST", "/password/forgot", { email: MAIL }), ...others(40)]);
  await server.settle();
  assert.equal(lastMail(server, MAIL, "password_reset")?.to, MAIL);
});

test("ein Konto ohne Passwort bekommt den Hinweis darauf auch dann, wenn jemand Fremdes die Codes auslöst", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL);
  advanceClock(HOUR);
  for (let i = 0; i < 3; i += 1) await askCode(elsewhere(server, 10 + i), "recovery");
  await elsewhere(server, 20).call("POST", "/password/forgot", { email: MAIL });
  assert.equal(lastMail(server, MAIL).template, "no_password");
});

test("wer eine Adresse kennt, verbraucht damit nie alle Mails des Tages", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { app: true });
  await newAccount(server, "andere@beispiel.test");
  for (let hour = 0; hour < 24; hour += 1) {
    advanceClock({ hours: 1, seconds: 1 });
    for (const what of ["einen Code zum Entsperren", "einen Code nach verlorenem Gerät", "ein neues Passwort"])
      for (let i = 0; i < 3; i += 1) await ASKS[what]({ from: elsewhere(server, 1 + hour * 9 + i) });
  }
  assert.equal((await elsewhere(server, 250).call("POST", "/session/code", { email: "andere@beispiel.test", purpose: "recovery" })).status, 202);
  assert.equal(server.mail.box.at(-1).to, "andere@beispiel.test");
});

test("ein einziger Anschluss verbraucht nie alle Mails des Tages, auch nicht mit vielen Adressen", async () => {
  const server = await newServer({ stage: 2, now: "2027-03-01T12:00:00.000Z" });
  const known = Array.from({ length: 5 }, (_, i) => `person${i}@beispiel.test`);
  for (const email of [...known, MAIL]) await newAccount(server, email);
  server.mail.box.length = 0;
  const attacker = elsewhere(server, 1);
  for (let hour = 0; hour < 23; hour += 1) {
    advanceClock({ hours: 1, seconds: 1 });
    for (let i = 0; i < 10; i += 1) await attacker.call("POST", "/session/code", { email: known[i % 5], purpose: "recovery" });
  }
  // Der Prüfwert des Anschlusses entsteht jeden Tag neu. Über Mitternacht hinweg sind es darum zweimal dreissig, und für die anderen bleiben zwanzig
  assert.equal(server.mail.box.length, 60);
  await askCode(elsewhere(server, 2), "recovery");
  assert.equal(server.mail.box.at(-1).to, MAIL);
});

test("ging eine Mail nicht hinaus, zählt sie nicht, und der letzte Code, der ankam, gilt weiter", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { app: true });
  advanceClock(HOUR);
  const browser = elsewhere(server);
  await askCode(browser);
  const { code: mail_code } = lastMail(server, MAIL, "code").data;
  server.mail.fail = new Error("Postfach weg");
  for (let i = 0; i < 4; i += 1) await assert.rejects(askCode(browser), /Postfach weg/);
  server.mail.fail = null;
  const before = server.mail.box.length;
  await askCode(browser);
  assert.equal(server.mail.box.length, before + 1, "sobald es wieder geht, kommt eine neue");
  assert.equal((await passwordSignIn(browser, MAIL, PASSWORD, { mail_code })).body.stage, "first_step");
});

test("ein falscher Code nennt sein Feld, sonst zeigt die Seite den Fehler am falschen Ort", async () => {
  const server = await newServer({ stage: 3 });
  const { browser } = await newAccount(server, MAIL);
  const wrong = { mail_code: "000000", recovery_code: "1-22222-22222" };
  for (const [method, path, body, field] of [
    ["POST", "/session", { email: MAIL, password: PASSWORD, own_device: false, mail_code: "000000" }, "mail_code"],
    ["POST", "/session/recovery", { email: MAIL, ...wrong }, "mail_code"],
    ["PATCH", "/account", { email: "neu@beispiel.test", email_code: "000000" }, "email_code"],
  ]) {
    const { error } = (await browser.call(method, path, body)).body;
    assert.deepEqual([error.code, error.field], ["code_wrong", field], path);
  }
});

test("wer viele Anschlüsse hat, verbraucht den Code der echten Person nicht", async () => {
  const server = await newServer({ stage: 2 });
  const { secret } = await newAccount(server, MAIL, { passkey: false, app: true });
  for (let i = 0; i < 20; i += 1) await passwordSignIn(elsewhere(server, i), MAIL, "falsch geraten");
  const browser = newBrowser(server);
  assert.equal(code(await passwordSignIn(browser, MAIL)), "too_many");
  await browser.call("POST", "/session/code", { email: MAIL, purpose: "unlock" });
  const { code: mail_code } = lastMail(server, MAIL, "code").data;
  const wrong = mail_code === "000000" ? "111111" : "000000";
  for (let i = 0; i < 100; i += 1)
    assert.equal(code(await passwordSignIn(elsewhere(server, 30 + Math.floor(i / 5)), MAIL, PASSWORD, { mail_code: wrong })), "code_wrong");
  assert.equal((await passwordSignIn(browser, MAIL, PASSWORD, { mail_code })).body.stage, "first_step");
  assert.equal((await browser.call("POST", "/session/second-factor", { code: appCode(secret) })).status, 200);
  assert.equal(code(await passwordSignIn(elsewhere(server, 99), MAIL, PASSWORD, { mail_code })), "code_wrong", "er gilt nur einmal");
});

// ---- Kein Verrat ----------------------------------------------------------------------------------------------------------------------------

test("ob es ein Konto gibt, verrät keine Antwort", async () => {
  const server = await newServer({ stage: 3 });
  await newAccount(server, MAIL, { app: true });
  await newAccount(server, "nur-passkey@beispiel.test");
  const people = [MAIL, "nur-passkey@beispiel.test", "niemand@beispiel.test"];
  const asks = {
    anmelden: (browser, email) => passwordSignIn(browser, email, "falsches Passwort"),
    entsperren: (browser, email) => browser.call("POST", "/session/code", { email, purpose: "unlock" }),
    "Gerät verloren": (browser, email) => browser.call("POST", "/session/code", { email, purpose: "recovery" }),
    "Gerät verloren, falscher Code": (browser, email) =>
      browser.call("POST", "/session/recovery", { email, mail_code: "000000", recovery_code: "1-22222-22222" }),
    "Passwort vergessen": (browser, email) => browser.call("POST", "/password/forgot", { email }),
  };
  let last = 1;
  for (const [name, ask] of Object.entries(asks)) {
    const answers = [];
    for (const email of people) {
      last += 1;
      answers.push(await ask(elsewhere(server, last), email));
    }
    const plain = answers.map(({ status, text, headers }) => JSON.stringify([status, text, [...headers.keys()].sort()]));
    assert.equal(new Set(plain).size, 1, `${name}: ${plain.join("\n")}`);
  }
  assert.equal(lastMail(server, "niemand@beispiel.test"), undefined);
});

test("Bitten für unbekannte Adressen verbrauchen den Vorrat an Mails nicht", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { app: true });
  for (let i = 0; i < 100; i += 1) await elsewhere(server, 1 + i).call("POST", "/password/forgot", { email: `niemand${i}@beispiel.test` });
  assert.equal((await elsewhere(server, 150).call("POST", "/password/forgot", { email: MAIL })).status, 202);
  assert.equal(lastMail(server, MAIL).template, "password_reset");
});

// ---- Sitzung --------------------------------------------------------------------------------------------------------------------------------

test("vor dem Anmelden gibt es kein Cookie, ausser der Aufgabe nach einem Klick auf «Anmelden»", async () => {
  const server = await newServer({ stage: 2 });
  await newAccount(server, MAIL, { app: true });
  const browser = elsewhere(server);
  await browser.call("GET", "/session");
  await browser.call("POST", "/session/code", { email: MAIL, purpose: "unlock" });
  await passwordSignIn(browser, MAIL, "falsches Passwort");
  assert.equal(browser.cookie(), null);
  const answer = await browser.call("POST", "/session/passkey/start");
  const [cookie] = answer.headers.getSetCookie();
  assert.match(cookie, /^__Host-openahv\.aufgabe=/);
  for (const part of ["Path=/", "Secure", "HttpOnly", "SameSite=Lax", "Max-Age=300"]) assert.ok(cookie.split("; ").includes(part), part);
});

test("«Das ist mein Gerät» gilt bei beiden Wegen, ohne Haken endet alles mit dem Fenster", async () => {
  const server = await newServer({ stage: 2 });
  const { device, secret } = await newAccount(server, MAIL, { app: true });
  const kept = (answer) => /Max-Age=2592000/.test(answer.headers.getSetCookie().find((line) => line.startsWith(`${COOKIE}=`)));
  assert.equal(kept(await passkeySignIn(elsewhere(server), device, { own: true })), true);
  assert.equal(kept(await passkeySignIn(elsewhere(server), device, { own: false })), false);
  for (const own_device of [true, false]) {
    const browser = elsewhere(server);
    await passwordSignIn(browser, MAIL, PASSWORD, { own_device });
    const answer = await browser.call("POST", "/session/second-factor", { code: appCode(secret, own_device ? 0 : 1) });
    assert.equal(kept(answer), own_device);
    const { ends_at } = answer.body;
    assert.equal(ends_at, clock.plus(own_device ? { days: 7 } : { hours: 2 }));
  }
});

test("abmelden beendet die Sitzung auf dem Server, mit «everywhere» alle", async () => {
  const server = await newServer({ stage: 2 });
  const { device, browser: laptop } = await newAccount(server, MAIL);
  const [phone, tablet] = [elsewhere(server, 1), elsewhere(server, 2)];
  for (const browser of [phone, tablet]) await passkeySignIn(browser, device);
  const stolen = phone.cookie();
  assert.equal((await phone.call("DELETE", "/session")).status, 204);
  assert.equal(phone.cookie(), null);
  assert.equal((await server.call("GET", "/session", null, { cookie: stolen })).body.signed_in, false, "das alte Cookie gilt nicht mehr");
  assert.equal(await stage(laptop), "full");
  assert.equal((await laptop.call("DELETE", "/session?everywhere=1")).status, 204);
  assert.equal(await stage(tablet), "none");
});

test("wer sich neu anmeldet, lässt keine alte Sitzung zurück", async () => {
  const server = await newServer({ stage: 2 });
  const { device, browser } = await newAccount(server, MAIL, { app: true });
  for (let i = 0; i < 3; i += 1) await passkeySignIn(browser, device);
  await passwordSignIn(browser, MAIL);
  assert.equal(await db.value("SELECT count(*) FROM auth_session"), 1);
});

test("die Bibliothek und unsere eigene Prüfung sehen immer dieselbe Sitzung", async (t) => {
  t.after(() => setClock("2027-03-01T10:00:00.000Z"));
  const server = await newServer({ stage: 2 });
  setClock(null); // Die Bibliothek rechnet mit der echten Uhr
  const { id, device, browser: laptop } = await newAccount(server, MAIL, { app: true });
  const phone = elsewhere(server);
  await passkeySignIn(phone, device);
  const half = elsewhere(server, 3);
  await passwordSignIn(half, MAIL);
  const good = phone.cookie();
  const cookies = {
    laptop: laptop.cookie(),
    handy: good,
    vorstufe: half.cookie(),
    leer: "",
    "falsche Unterschrift": good.replace(/.{6}$/, "AAAAA%3D"),
    "ohne Unterschrift": good.split(".")[0],
    "anderer Name": good.replace(COOKIE, "openahv"),
  };
  const compare = async (name, cookie) => {
    const ours = await who(new Request(`${ORIGIN}/api/v1/session`, { headers: { Cookie: cookie } }));
    const theirs = await sessionInLibrary(ORIGIN, cookie);
    assert.equal(ours?.session ?? null, theirs?.session.id ?? null, name);
    assert.equal(ours?.id ?? null, theirs?.user.id ?? null, name);
    return ours !== null;
  };
  const found = {};
  for (const [name, cookie] of Object.entries(cookies)) found[name] = await compare(name, cookie);
  assert.deepEqual(found, {
    laptop: true,
    handy: true,
    vorstufe: true,
    leer: false,
    "falsche Unterschrift": false,
    "ohne Unterschrift": false,
    "anderer Name": false,
  });
  await db.run("UPDATE auth_session SET expiresAt = ? WHERE userId = ? AND factorAt IS NULL", clock.plus({ seconds: -1 }), id);
  assert.equal(await compare("abgelaufen", cookies.vorstufe), false);
  await phone.call("DELETE", "/session");
  assert.equal(await compare("abgemeldet", cookies.handy), false);
});

test("vor heiklen Schritten zeigt die Person nochmals, dass sie es ist, und niemand anderes", async () => {
  const server = await newServer({ stage: 2 });
  const { device, secret, browser } = await newAccount(server, MAIL, { app: true });
  const other = await newAccount(server, "andere@beispiel.test");
  advanceClock({ minutes: 10 });
  assert.equal(code(await browser.call("POST", "/account/factors/recovery")), "fresh_factor_needed");
  const show = async (which) => {
    const { body: task } = await browser.call("POST", "/session/passkey/start");
    return browser.call("POST", "/session/refresh", { response: which.signIn(task) });
  };
  assert.equal(code(await show(other.device)), "sign_in_failed", "ein fremder Passkey genügt nicht");
  assert.equal(code(await browser.call("POST", "/account/factors/recovery")), "fresh_factor_needed");
  const sessions = await db.value("SELECT count(*) FROM auth_session");
  const shown = await show(device);
  assert.deepEqual([shown.status, shown.body.fresh_until], [200, clock.plus({ minutes: 10 })]);
  assert.equal(await db.value("SELECT count(*) FROM auth_session"), sessions, "dabei entsteht keine zusätzliche Sitzung");
  assert.equal((await browser.call("POST", "/account/factors/recovery")).status, 201);
  advanceClock({ minutes: 11 });
  assert.equal((await browser.call("POST", "/session/refresh", { code: appCode(secret) })).status, 200);
  assert.equal(code(await browser.call("POST", "/session/refresh", {})), "invalid");
});

test("falsche Passwörter stehen in den Ereignissen der Person, höchstens einmal in der Stunde", async () => {
  const server = await newServer({ stage: 2 });
  const { browser } = await newAccount(server, MAIL, { app: true });
  for (let i = 0; i < 3; i += 1) await passwordSignIn(elsewhere(server), MAIL, "falsches Passwort");
  const { body } = await browser.call("GET", "/account/events");
  assert.equal(body.items.filter((item) => item.kind === "sign_in_failed").length, 1);
  assert.equal(body.items[0].device, "Firefox auf Windows");
});
