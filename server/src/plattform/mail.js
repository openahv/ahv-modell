// Mails verschicken.
//
//   await mail.send({ to: "a@beispiel.test", template: "code", data: { code: "123456" } });
//
// Eine Vorlage ist reiner Text, ohne Bild und ohne Zählung. Jeder Baustein gibt die Texte seiner Mails als «mails» ab, siehe rahmen/bausteine.js.
// In Tests und auf dem Laptop landet die Mail in einem Postfach im Speicher.

import { mailText } from "../rahmen/bausteine.js";
import { clock, random } from "./index.js";
import { composeMail, sendOverSmtp } from "./smtp.js";

/** Nachgestellter Versand: `box` enthält alles, was hinausgegangen wäre. `fail` lässt den nächsten Versand scheitern, mit `onItsWay` kommt die Mail trotzdem an. */
export function fakeMail() {
  const box = [];
  const fake = {
    box,
    fail: null,
    async send({ to, template, data = {} }) {
      if (typeof to !== "string" || !to.includes("@")) throw new TypeError("Mail ohne Adresse");
      if (typeof template !== "string" || !template) throw new TypeError("Mail ohne Vorlage");
      if (!fake.fail || fake.fail.onItsWay) box.push({ to, template, data });
      if (fake.fail) throw fake.fail;
    },
  };
  return fake;
}

/**
 * Der echte Versand über das eigene Postfach. Fehlt eine Angabe, scheitert jede Mail laut, statt still zu verschwinden.
 * @param {() => Promise<Function>} connector gibt `connect` aus cloudflare:sockets
 * @param {{ server?: string, account?: string, password?: string }} mailbox server: «mail.infomaniak.com:465»
 */
export function smtpMail(connector, { server, account, password }) {
  return {
    async send({ to, template, data = {} }) {
      if (!server || !account || !password) throw new Error("Das Postfach für den Versand ist noch nicht eingerichtet");
      const [host, port = "465"] = server.split(":");
      const message = composeMail({ from: account, to, ...mailText(template, data), id: random.id(), at: clock.now() });
      await sendOverSmtp(await connector(), { host, port: Number(port), account, password }, { to, message });
    },
  };
}
