// Ganze Wege, wie ein Mensch sie geht: Konto eröffnen, Passkey oder App einrichten, wieder anmelden. Für Tests, die mehr brauchen als eine Sitzung.

import assert from "node:assert/strict";
import { WORDING } from "../../src/konten/einwilligung.js";
import { clock, db, hash, random } from "../../src/plattform/index.js";
import { appCode, newBrowser, newDevice, steady } from "./geraet.js";

export const PASSWORD = "drei blaue Velos im Regen";
const ok = (answer, status = 200) => {
  assert.equal(answer.status, status, answer.text);
  return answer.body;
};

/** Legt eine Einladung an, wie es das Team oder der Befehl auf dem Server tut. Gibt den geheimen Teil des Links zurück. */
export async function invitationTo(email, { role = "member", days = 14, organisation = "Beispiel-Hochschule", domain = "beispiel.test" } = {}) {
  const token = random.token();
  await db.run(
    "INSERT INTO invitation (id, token_hash, email, org_domain, organisation, invited_by, role, created_at, expires_at) VALUES (?, ?, ?, ?, ?, 'befehl', ?, ?, ?)",
    random.id(),
    await hash(token),
    email,
    domain,
    organisation,
    role,
    clock.now(),
    clock.plus({ days }),
  );
  return token;
}

/** Die letzte Mail an diese Adresse. */
export const lastMail = (server, to, template = null) =>
  server.mail.box.findLast((mail) => mail.to === to && (template === null || mail.template === template));

/** Beginnt ein Konto und gibt die Antwort zurück. */
export const begin = (browser, email, more = {}) => browser.call("POST", "/account", { email, consent: { text_version: WORDING.account }, ...more });

/** Bis und mit dem Code aus der Mail. Danach ist die Person im ersten Schritt. */
export async function confirmedAccount(server, email, { browser = newBrowser(server), ...invitation } = {}) {
  const { registration } = ok(await begin(browser, email, { invitation: await invitationTo(email, invitation) }), 202);
  const session = ok(await browser.call("POST", "/account/confirm", { registration, code: lastMail(server, email).data.code }));
  assert.equal(session.stage, "first_step");
  return browser;
}

export async function addPasskey(browser, device = newDevice(), name = "Laptop") {
  const options = ok(await browser.call("POST", "/account/factors/passkey/start"));
  ok(await browser.call("POST", "/account/factors/passkey", { name, response: device.register(options) }), 201);
  return device;
}

/** Richtet Passwort und App ein. Gibt den Schlüssel der App zurück. Der Code von jetzt ist danach verbraucht. */
export async function addApp(browser, password = PASSWORD) {
  ok(await browser.call("PATCH", "/account", { password }));
  const { secret } = ok(await browser.call("POST", "/account/factors/totp/start"));
  await steady();
  ok(await browser.call("POST", "/account/factors/totp", { code: appCode(secret, -1) }), 201);
  return secret;
}

/** Ein fertiges Konto auf dem Weg, den ein Mensch geht. */
export async function newAccount(server, email, { passkey = true, app = false, codes = false, ...more } = {}) {
  const browser = await confirmedAccount(server, email, more);
  const device = passkey ? await addPasskey(browser) : null;
  const secret = app ? await addApp(browser) : null;
  const recovery = codes ? ok(await browser.call("POST", "/account/factors/recovery"), 201).codes : [];
  const id = await db.value("SELECT id FROM auth_user WHERE email = ?", email);
  return { id, email, browser, device, secret, recovery };
}

export async function passkeySignIn(browser, device, { own = true, ...options } = {}) {
  const task = ok(await browser.call("POST", "/session/passkey/start"));
  return browser.call("POST", "/session/passkey", { response: device.signIn(task, options), own_device: own });
}

export const passwordSignIn = (browser, email, password = PASSWORD, more = {}) =>
  browser.call("POST", "/session", { email, password, own_device: true, ...more });

/** Ein ganz neuer Browser an einem anderen Anschluss. */
export const elsewhere = (server, last = 200) => newBrowser(server, { address: `198.51.100.${last}` });
