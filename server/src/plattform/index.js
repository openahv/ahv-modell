// Alles, was ein Baustein von aussen braucht: Datenbank, Mail, KI, Uhr, Zufall, gebaute Dateien, geplante Aufgaben.
//
//   import { clock, db, random } from "../plattform/index.js";
//
// Dahinter steckt Cloudflare (cloudflare.js) oder Node (node.js). Die Bausteine merken davon nichts, und nur in diesem Ordner steht
// etwas von Cloudflare. So lässt sich der Server jederzeit an einen anderen Ort umziehen und ohne Konto auf dem Laptop prüfen.

import { database } from "./db.js";

let environment = null;

/**
 * Setzt die Umgebung. Das tun nur die beiden Einstiege und die Tests, nie ein Baustein.
 * @param {{ driver: object, secondDriver: object, mail: object, ai: object, files: object, brake: object, setup: object, secrets: object }} next
 */
export function useEnvironment(next) {
  environment = next;
}

function current() {
  if (!environment) throw new Error("Keine Umgebung: Zuerst useEnvironment() aufrufen");
  return environment;
}

/** Die Hauptdatenbank. Aufrufe stehen in db.js. */
export const db = database(() => current().driver);

/** Die zweite Datenbank mit Löschliste und Riegel. Nur kern/loeschliste.js und rahmen/schalter.js benutzen sie. */
export const secondDb = database(() => current().secondDriver);

/** `await mail.send({ to, template, data })`. Mails, die warten dürfen, gehen über queueMail(). */
export const mail = { send: (message) => current().mail.send(message) };

/** `await ai.ask({ models, … })`. Mehrere Modelle der Reihe nach, und die Antwort nennt, welches antwortet. Die Form steht in ki.js. */
export const ai = { ask: (request) => current().ai.ask(request) };

/** Dateien der gebauten Seite, zum Beispiel `await files.json("daten/plattform/modell.json")`. Gibt null, wenn es die Datei nicht gibt. */
export const files = {
  text: (path) => current().files.text(path),
  async json(path) {
    const text = await current().files.text(path);
    return text === null ? null : JSON.parse(text);
  },
};

/** Was für diese Umgebung gilt: `{ platform: "off" | "preview" | "on", stage: 1 | 2 | 3, hosts: string[], strict: boolean }`. */
export const setup = () => current().setup;

/** Ein geheimer Wert aus der Umgebung. Fehlt er, scheitert der Aufruf, statt still mit einem leeren weiterzumachen. */
export function secret(name) {
  const value = current().secrets[name];
  if (!value) throw new Error(`Der geheime Wert ${name} fehlt`);
  return value;
}

/** Die eingebaute Bremse. Zählt ohne Datenbank. Gibt true, solange es noch geht. */
export const brake = (key) => current().brake.allow(key);

export { clock } from "./uhr.js";
export { random } from "./zufall.js";
export { hash, keyedHash, sameText } from "./pruefwert.js";
export { task } from "./aufgaben.js";
export { queueMail } from "./warteliste.js";
