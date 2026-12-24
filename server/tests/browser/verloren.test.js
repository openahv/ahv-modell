// Unterwegs geht manches verloren: eine Antwort, die Seite beim Wechsel in die Mail, die Stunde für den ersten Schritt, der Fokus. Niemand darf danach
// festsitzen, und keine Seite darf etwas behaupten, das nicht stimmt.

import assert from "node:assert/strict";
import { test } from "node:test";
import { loseAnswer, openPage, preview, refuse } from "../hilfe/seite.js";

const CODE = "123456";
const NEW = "neu@beispiel.test";
const MAIL = "beispiel-g@beispiel.test";
const PASSWORD = "vier Velos im Regen";
const OFFLINE = "Der Server antwortet gerade nicht";

async function askForCode(options) {
  const page = await openPage("konto-erstellen", options);
  await page.fill("Mail-Adresse", NEW);
  await page.fill("Ich bin einverstanden", true);
  await page.press("Code schicken");
  await page.see("Code eingeben");
  return page;
}
async function enterCode(page) {
  await page.fill("Code aus der Mail", CODE);
  await page.press("Weiter");
  await page.see("So melden Sie sich an");
  return page;
}
const begin = async (options) => enterCode(await askForCode(options));

// ---- Eröffnen -----------------------------------------------------------------------------------------------------------------------------------------

test("die Antwort auf den Code geht verloren: Nochmals drücken genügt", async (t) => {
  const page = await askForCode();
  loseAnswer(t, "confirmEmail", { cookie: true });
  await page.fill("Code aus der Mail", CODE);
  await page.press("Weiter");
  await page.see(OFFLINE);
  await page.press("Weiter");
  await page.see("So melden Sie sich an");
});

test("der Passkey ist da, die Antwort nicht: Die Seite merkt es und zeigt die Ersatzcodes", async (t) => {
  const page = await begin();
  const times = loseAnswer(t, "addPasskey");
  await page.press("Einrichten");
  await page.see(OFFLINE);
  await page.press("Einrichten");
  await page.see("BEISP-IEL09");
  assert.equal(times(), 1, "kein zweiter Passkey auf demselben Gerät");
});

test("dasselbe mit der App", async (t) => {
  const page = await begin();
  await page.press("Passwort und App benutzen");
  await page.fill("Neues Passwort", PASSWORD);
  await page.press("Weiter");
  await page.fill("Code aus Ihrer App", CODE);
  loseAnswer(t, "addTotp");
  await page.press("Weiter");
  await page.see(OFFLINE);
  await page.press("Weiter");
  await page.see("BEISP-IEL09");
});

test("nach einer Stunde Pause geht es mit einem neuen Code weiter, auch nach dem Neuladen und ohne Einladung", async () => {
  for (const again of [false, true]) {
    let page = await begin({ stage: 2, hash: "#einladung" });
    preview.be(""); // Die Vorstufe ist abgelaufen
    if (again) page = await openPage("konto-erstellen", { keep: true, stage: 2 });
    else await page.press("Einrichten");
    await page.see("Ihr Konto gibt es schon, nur der Zugang fehlt noch");
    assert.equal(page.fieldOf("Mail-Adresse").value, NEW, "die Adresse steht schon da");
    await page.press("Code schicken");
    await page.see("Code eingeben");
    page = await openPage("konto-erstellen", { keep: true, stage: 2 }); // wieder der Wechsel in die Mail
    await enterCode(page);
    await page.press("Einrichten");
    await page.see("BEISP-IEL09");
  }
});

test("wer den Zugang schon hat und nur das Cookie verlor, findet den Weg zum Anmelden", async (t) => {
  const page = await begin();
  loseAnswer(t, "addPasskey", { cookie: true });
  await page.press("Einrichten");
  await page.see(OFFLINE);
  await page.press("Einrichten");
  await page.see("Haben Sie Fingerabdruck, Gesicht, PIN oder App hier schon eingerichtet?");
  await page.press("Dann melden Sie sich an");
  assert.equal(await page.leaves(), "/anmelden");
});

test("schweigt der Server beim Neuladen, bleibt der Stand, und ein zweiter Versuch genügt", async (t) => {
  await begin();
  refuse(t, "getSession", "offline", { after: 1 });
  const page = await openPage("konto-erstellen", { keep: true });
  await page.see(OFFLINE);
  await page.press("Nochmals versuchen");
  await page.see("Ihr Gerät fragt gleich nach");
});

test("eine gebrauchte Einladung ist keine Sackgasse", async (t) => {
  let page = await begin({ stage: 2, hash: "#einladung" });
  sessionStorage.removeItem("openahv.eroeffnen"); // ein neues Fenster, dieselbe Vorstufe
  page = await openPage("konto-erstellen", { keep: true, stage: 2, hash: "#einladung" });
  await page.see("Ihr Gerät fragt gleich nach");

  preview.be("");
  sessionStorage.removeItem("openahv.eroeffnen");
  page = await openPage("konto-erstellen", { keep: true, stage: 2, hash: "#einladung" });
  await page.fill("Mail-Adresse", NEW);
  await page.fill("Ich bin einverstanden", true);
  refuse(t, "createAccount", "invitation_needed", { field: "invitation" });
  await page.press("Code schicken");
  await page.see("Diese Einladung ist gebraucht oder abgelaufen");
  await page.press("Code schicken");
  await enterCode(page);
});

test("wer hier die Adresse eines fertigen Kontos nimmt, liest, dass es zum Anmelden geht", async () => {
  await begin({ stage: 2, hash: "#einladung" });
  preview.be("");
  const page = await openPage("konto-erstellen", { keep: true, stage: 2 });
  await page.fill("Mail-Adresse", MAIL);
  await page.press("Code schicken");
  await page.fill("Code aus der Mail", CODE);
  await page.press("Weiter");
  await page.see("Zu dieser Adresse gibt es schon ein Konto mit Zugang");
});

// ---- Ersatzcodes --------------------------------------------------------------------------------------------------------------------------------------

test("neu geladen, bevor die Ersatzcodes abgelegt sind: Die Seite fragt danach", async () => {
  let page = await begin();
  await page.press("Einrichten");
  await page.see("BEISP-IEL09");
  page = await openPage("konto-erstellen", { keep: true });
  await page.see("Haben Sie Ihre Ersatzcodes abgelegt?");
  page.hides("BEISP-IEL");
  await page.press("Neu erstellen");
  await page.see("BEISP-IEL19");
  await page.see("Ihre bisherigen Ersatzcodes gelten nicht mehr");
  page = await openPage("konto-erstellen", { keep: true });
  await page.press("Ja, sie sind abgelegt");
  await page.see("Ihr Konto ist da");
  page = await openPage("konto-erstellen", { keep: true });
  await page.see("Sie sind schon angemeldet");
});

test("ging die Antwort mit den Ersatzcodes verloren, erinnert das Konto daran", async (t) => {
  let page = await begin();
  loseAnswer(t, "renewRecoveryCodes");
  await page.press("Einrichten");
  await page.see(OFFLINE);
  page = await openPage("konto", { keep: true });
  await page.see("Haben Sie Ihre Ersatzcodes abgelegt?");
  await page.press("Ja, sie sind abgelegt");
  await page.vanishes("Haben Sie Ihre Ersatzcodes abgelegt?");
});

test("neue Ersatzcodes: Die Seite warnt vorher, und danach gibt es kein «Abbrechen» mehr", async () => {
  let page = await openPage("konto", { who: "beispiel-g", fresh: true });
  await page.press("Neu erstellen");
  await page.see("Die alten gelten dann sofort nicht mehr");
  await page.press("Schliessen");
  await page.see("10 von 10 übrig");
  page.hides("Haben Sie Ihre Ersatzcodes abgelegt?");
  await page.press("Neu erstellen");
  await page.press("Neue erstellen");
  await page.see("BEISP-IEL09");
  page.hides("Abbrechen");
  page = await openPage("konto", { keep: true });
  await page.see("Haben Sie Ihre Ersatzcodes abgelegt?");
});

test("gibt es in einem anderen Fenster schon neuere Codes, sagt es die Seite", async (t) => {
  const page = await openPage("konto", { who: "beispiel-g", fresh: true });
  await page.press("Neu erstellen");
  await page.press("Neue erstellen");
  await page.fill("Ich habe die Codes sicher abgelegt", true);
  refuse(t, "keepRecoveryCodes", "conflict");
  await page.press("Fertig");
  await page.see("Diese hier gelten nicht mehr");
});

// ---- Anmelden -----------------------------------------------------------------------------------------------------------------------------------------

async function firstStep() {
  const page = await openPage("anmelden");
  await page.fill("Mail-Adresse", MAIL);
  await page.fill("Passwort", PASSWORD);
  await page.press("Weiter");
  await page.see("Noch der Code aus der App");
  await page.fill("Code aus Ihrer App", CODE);
  return page;
}

test("angemeldet, aber die Antwort kam nie an: Der zweite Klick geht weiter", async (t) => {
  const page = await firstStep();
  loseAnswer(t, "confirmSecondFactor");
  await page.press("Anmelden");
  await page.see(OFFLINE);
  await page.press("Anmelden");
  assert.match(await page.leaves(), /^\/[a-z-]+$/);
});

test("ging auch das Cookie verloren, beginnt das Anmelden von vorn, und die Seite sagt es", async (t) => {
  const page = await firstStep();
  loseAnswer(t, "confirmSecondFactor", { cookie: true });
  await page.press("Anmelden");
  await page.see(OFFLINE);
  await page.press("Anmelden");
  await page.see("Bitte beginnen Sie nochmals");
  assert.equal(page.fieldOf("Mail-Adresse").value, MAIL);
});

test("ein Programm trägt Adresse und Passwort ein, ohne es zu melden", async () => {
  const page = await openPage("anmelden");
  page.fieldOf("Mail-Adresse").value = MAIL;
  page.fieldOf("Passwort").value = PASSWORD;
  await page.press("Weiter");
  await page.see("Noch der Code aus der App");
});

test("die Wartefrist nach dem Zurücksetzen heisst nicht «zu viele Versuche», und ein gebrauchter Ersatzcode sagt, was hilft", async (t) => {
  const page = await openPage("anmelden");
  await page.press("Ich komme nicht mehr hinein");
  await page.fill("Mail-Adresse", MAIL);
  await page.press("Mail schicken");
  await page.press("Nochmals schicken");
  await page.see("Nehmen Sie immer den Code aus der neusten");
  await page.fill("Code aus der Mail", CODE);
  await page.fill("Ersatzcode", "1-AAAAA-AAAAA");
  refuse(t, "recoverAccount", "code_wrong", { field: "recovery_code" });
  await page.press("Weiter");
  await page.see("ist schon gebraucht. Jeder funktioniert nur einmal. Nehmen Sie den nächsten");
  assert.ok(page.isWrong("Ersatzcode"));
  refuse(t, "recoverAccount", "too_many", { field: "email", retryAfter: 259_200 });
  await page.press("Weiter");
  await page.see("Das Team hat Ihren Zugang zurückgesetzt");
  page.hides("zu viele Versuche");
});

test("nach dem Ersatzcode zu lange gewartet: Es braucht den nächsten, und die Seite sagt es", async () => {
  let page = await openPage("anmelden");
  await page.press("Ich komme nicht mehr hinein");
  await page.fill("Mail-Adresse", MAIL);
  await page.press("Mail schicken");
  await page.fill("Code aus der Mail", CODE);
  await page.fill("Ersatzcode", "1-AAAAA-AAAAA");
  await page.press("Weiter");
  assert.equal(await page.leaves(), "/konto-erstellen");
  preview.be("");
  page = await openPage("konto-erstellen", { keep: true });
  await page.see("den nächsten Ersatzcode");
});

test("ein falscher Code steht beim Feld, an jedem Ort", async () => {
  let page = await openPage("anmelden");
  await page.press("Ich komme nicht mehr hinein");
  await page.fill("Mail-Adresse", MAIL);
  await page.press("Mail schicken");
  await page.fill("Code aus der Mail", "000000");
  await page.press("Weiter");
  await page.see("Dieser Code stimmt nicht");
  assert.ok(page.isWrong("Code aus der Mail"));

  page = await openPage("konto", { who: "beispiel-g", fresh: true });
  await page.press("Ändern", 1);
  await page.fill("Neue Mail-Adresse", "anders@beispiel.test");
  await page.press("Code schicken");
  await page.see("Wir haben eine Mail an anders@beispiel.test geschickt");
  await page.fill("Code aus der Mail", "000000");
  await page.press("Weiter");
  await page.see("Dieser Code stimmt nicht");
  assert.ok(page.isWrong("Code aus der Mail"));

  page = await askForCode();
  await page.fill("Code aus der Mail", "000000");
  await page.press("Weiter");
  await page.see("Dieser Code stimmt nicht");
  assert.ok(page.isWrong("Code aus der Mail"));
});

test("abmelden: Kam nur die Antwort nicht an, genügt ein zweiter Klick", async (t) => {
  const page = await openPage("anmelden", { who: "beispiel-g" });
  loseAnswer(t, "signOut");
  await page.press("Jemand anderes anmelden");
  await page.says(OFFLINE);
  await page.press("Jemand anderes anmelden");
  await page.see("Ich habe noch kein Konto");
});

test("der Link zum neuen Passwort verschwindet sofort aus der Adresse, und ein Neuladen schadet nicht", async () => {
  let page = await openPage("passwort", { hash: "#zeichen-aus-der-mail" });
  await page.see("Neues Passwort wählen");
  assert.equal(page.address(), "/passwort");
  page = await openPage("passwort", { keep: true });
  await page.fill("Neues Passwort", PASSWORD);
  await page.press("Speichern");
  await page.see("Das neue Passwort gilt");
  page = await openPage("passwort", { keep: true });
  await page.see("Dieser Link gilt nicht mehr");
  await page.see("Haben Sie Ihr neues Passwort eben gespeichert?");
});

// ---- Konto --------------------------------------------------------------------------------------------------------------------------------------------

async function pressErase(page) {
  await page.press("Löschen");
  await page.fill("Tippen Sie", "löschen");
  await page.press("Endgültig löschen");
}

test("gelöscht, aber die Antwort kam nie an: Die Seite sagt, dass das Konto weg ist", async (t) => {
  const page = await openPage("konto", { who: "beispiel-g", fresh: true });
  loseAnswer(t, "deleteAccount");
  await pressErase(page);
  await page.see("Ihr Konto ist gelöscht");
  page.hides("Safari auf iPhone");
});

test("beim Löschen behauptet die Seite nie, was sie nicht weiss", async (t) => {
  let page = await openPage("konto", { who: "beispiel-g", fresh: true });
  loseAnswer(t, "deleteAccount");
  refuse(t, "getSession", "offline");
  await pressErase(page);
  await page.says("Sind Sie dann nicht mehr angemeldet, ist Ihr Konto gelöscht");
  await pressErase(page); // Jetzt antwortet der Server wieder
  await page.see("Ihr Konto ist gelöscht");

  page = await openPage("konto", { who: "beispiel-g", fresh: true });
  refuse(t, "deleteAccount", "offline"); // Diesmal kam schon die Bitte nie an
  await pressErase(page);
  await page.says(OFFLINE);
  page.hides("Ihr Konto ist gelöscht");
  preview.be(""); // Und hier ist nur die Sitzung abgelaufen
  page = await openPage("konto", { who: "beispiel-g", fresh: true });
  preview.be("");
  await pressErase(page);
  await page.says("Bitte melden Sie sich an");
  page.hides("Ihr Konto ist gelöscht");
});

test("Gerät abmelden und Zugang entfernen: Nach einer verlorenen Antwort stimmt die Liste beim zweiten Klick", async (t) => {
  const page = await openPage("konto", { who: "beispiel-g", fresh: true });
  loseAnswer(t, "endSession");
  await page.press("Abmelden: Safari auf iPhone");
  await page.says(OFFLINE);
  await page.press("Abmelden: Safari auf iPhone");
  await page.vanishes("Safari auf iPhone");
  loseAnswer(t, "removeFactor");
  for (const text of [OFFLINE, "Das gibt es nicht oder nicht mehr"]) {
    await page.press("Entfernen: Beispielgerät");
    await page.press("Entfernen");
    await page.says(text);
  }
  await page.vanishes("Beispielgerät");
});

test("der Fokus bleibt in der Karte, auch wenn der Knopf verschwindet", async () => {
  const page = await openPage("konto", { who: "beispiel-g", fresh: true });
  await page.press("Neue App");
  await page.see("Fügen Sie dort ein Konto hinzu");
  await page.press("Abbrechen");
  await page.see("10 von 10 übrig");
  assert.equal(page.focus(), "Anmelden");
  await page.press("Abmelden: Safari auf iPhone");
  await page.vanishes("Safari auf iPhone");
  assert.equal(page.focus(), "Wo Sie angemeldet sind");
  await page.press("Ändern"); // das Profil
  await page.press("Speichern");
  await page.says("Gespeichert");
  assert.equal(page.focus(), "Öffentliches Profil");
});

test("die eigene Adresse als neue Adresse: Die Seite sagt es, statt eine Mail zu versprechen", async () => {
  const page = await openPage("konto", { who: "beispiel-g", fresh: true });
  await page.press("Ändern", 1);
  await page.fill("Neue Mail-Adresse", " Beispiel-G@beispiel.test ");
  await page.press("Code schicken");
  await page.see("Das ist schon Ihre Adresse");
  assert.ok(page.isWrong("Neue Mail-Adresse"));
});
