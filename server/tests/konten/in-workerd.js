// Anmelden in der echten Laufzeit von Cloudflare: Argon2id, Passkey und die Bibliothek auf D1. Ruft tests/werk/in-workerd.js auf.

import assert from "node:assert/strict";
import { setPassword } from "../../src/konten/bibliothek.js";
import { db } from "../../src/plattform/index.js";
import { signIn } from "../hilfe/anmeldung.js";
import { newDevice } from "../hilfe/geraet.js";
import { readMail } from "../hilfe/postfach.js";

const PASSWORD = "drei blaue Velos im Regen";

/** @param {{ send: Function, origin: string, postbox: { mails: object[] } }} server gibt Prüfungen als [Name, Funktion] zurück */
export function accountChecks({ send, origin, postbox }) {
  // Der Prüfstand nimmt https an und reicht die Anfrage ohne weiter. Der Server sieht darum http, und das Gerät muss dieselbe Adresse nennen.
  const seen = { origin: origin.replace("https:", "http:"), host: new URL(origin).host };
  const post = async (path, body, cookie = null) => {
    const answer = await send(`/api/v1${path}`, { method: "POST", body, headers: cookie ? { Cookie: cookie } : {} });
    const cookies = answer.headers.getSetCookie().map((line) => line.split(";")[0]);
    return { status: answer.status, body: await answer.json().catch(() => null), cookies };
  };
  return [
    [
      "ein Konto eröffnen, mit einer echten Mail über SMTP",
      async () => {
        const email = "neu@beispiel.test";
        const begun = await post("/account", { email, consent: { text_version: "2027-01" } });
        assert.equal(begun.status, 202, JSON.stringify(begun.body));
        for (let i = 0; i < 50 && !postbox.mails.length; i += 1) await new Promise((resolve) => setTimeout(resolve, 100));
        assert.equal(postbox.mails[0]?.to, email);
        const [, code] = /Ihr Code lautet: (\d{6})/.exec(readMail(postbox.mails[0].raw).text);
        const confirmed = await post("/account/confirm", { ...begun.body, code });
        assert.deepEqual([confirmed.status, confirmed.body.needs], [200, ["set_up_factor"]], JSON.stringify(confirmed.body));
      },
    ],
    [
      "ein Passwort aus Node gilt auch hier, und umgekehrt",
      async () => {
        await setPassword(origin, "beispiel-g", PASSWORD);
        const email = await db.value("SELECT email FROM auth_user WHERE id = 'beispiel-g'");
        const right = await post("/session", { email, password: PASSWORD, own_device: false });
        assert.deepEqual([right.status, right.body.stage], [200, "first_step"], JSON.stringify(right.body));
        const wrong = await post("/session", { email, password: "etwas ganz anderes", own_device: false });
        assert.equal(wrong.body.error.code, "sign_in_failed");
      },
    ],
    [
      "Passkey einrichten, abmelden, wieder anmelden",
      async () => {
        const device = newDevice();
        const session = await signIn("beispiel-g");
        const setup = await post("/account/factors/passkey/start", null, session);
        assert.equal(setup.status, 200, JSON.stringify(setup.body));
        const added = await post(
          "/account/factors/passkey",
          { name: "Laptop", response: device.register(setup.body, seen) },
          [session, ...setup.cookies].join("; "),
        );
        assert.equal(added.status, 201, JSON.stringify(added.body));
        const task = await post("/session/passkey/start");
        const entered = await post("/session/passkey", { response: device.signIn(task.body, seen), own_device: true }, task.cookies.join("; "));
        assert.deepEqual([entered.status, entered.body.stage], [200, "full"], JSON.stringify(entered.body));
      },
    ],
    [
      "zehn Ersatzcodes entstehen in einer Anfrage",
      async () => {
        const answer = await post("/account/factors/recovery", null, await signIn("beispiel-g"));
        assert.equal(answer.status, 201, JSON.stringify(answer.body));
        assert.equal(answer.body.codes.length, 10);
      },
    ],
    [
      "fünfzehn Anmeldungen zugleich stören einander nicht",
      async () => {
        const email = await db.value("SELECT email FROM auth_user WHERE id = 'beispiel-g'");
        const answers = await Promise.all(Array.from({ length: 15 }, () => post("/session", { email, password: PASSWORD, own_device: false })));
        assert.deepEqual([...new Set(answers.map((answer) => answer.status))].sort(), [200], JSON.stringify(answers.map((answer) => answer.status)));
      },
    ],
  ];
}
