// Die Wege einer Person durch Konto und Anmelden, so wie sie jemand geht. Der Server ist nachgestellt, gleich.test.js hält ihn dem echten gleich.

import assert from "node:assert/strict";
import { test } from "node:test";
import { openPage, preview, textsOf } from "../hilfe/seite.js";

const { answer, HANDLERS } = await import("../../../web/static/js/plattform/attrappe.js");

const CODE = "123456";
const PASSWORD = "vier Velos im Regen";
const MAIL = "beispiel-g@beispiel.test";
const TEXTS = textsOf("konten");
const HELP = textsOf("hilfe");

/** Das Team tut dazwischen etwas. Gibt zurück, was der Server antwortet. */
async function byTeam(method, path, body = null) {
  const before = preview.who;
  preview.be("beispiel-team", { freshUntil: "2999-01-01T00:00:00.000Z" });
  const { status, body: content } = await answer(method, path, body);
  assert.ok(status < 300, `${path}: ${status} ${JSON.stringify(content)}`);
  preview.be(before);
  return content;
}

// ---- Eröffnen -----------------------------------------------------------------------------------------------------------------------------------------

/** Mail, Einwilligung und Code. Danach fehlt nur noch der Zugang. */
async function begin(options) {
  const page = await openPage("konto-erstellen", options);
  await page.fill("Mail-Adresse", "neu@beispiel.test");
  await page.fill("Ich bin einverstanden", true);
  await page.press("Code schicken");
  await page.see("eine Mail an neu@beispiel.test geschickt");
  await page.fill("Code aus der Mail", "123 456"); // so zeigen es manche Programme
  await page.press("Weiter");
  await page.see("So melden Sie sich an");
  return page;
}

test("ein Konto mit Passkey braucht Mail, Haken, Code, einen Griff ans Gerät und die abgelegten Ersatzcodes", async () => {
  const page = await begin();
  await page.press("Einrichten");
  await page.see("Zehn Ersatzcodes");
  assert.match(page.text(), /neu@beispiel\.test/);
  await page.press("Herunterladen");
  const file = await page.leaves();
  assert.equal(file.name, "openahv-ersatzcodes.txt");
  assert.equal((await file.text).match(/BEISP-IEL\d\d/g).length, 10);
  await page.press("Weiter");
  await page.see("Zehn Ersatzcodes"); // ohne Haken geht es nicht weiter
  await page.fill("Ich habe die Codes sicher abgelegt", true);
  await page.press("Weiter");
  await page.see("Ihr Konto ist da");
  await page.see("Person bestätigen");
  assert.equal(sessionStorage.getItem("openahv.eroeffnen"), null, "danach bleibt im Browser nichts davon");
});

test("ohne Einwilligung geht keine Adresse hinaus", async () => {
  const page = await openPage("konto-erstellen");
  await page.fill("Mail-Adresse", "neu@beispiel.test");
  await page.press("Code schicken");
  await page.see("Ihre Mail");
  page.hides("geschickt");
  assert.equal(page.fieldOf("Ich bin einverstanden").checked, false, "der Haken ist nie schon gesetzt");
});

test("ein Konto mit Passwort und App: ein häufiges Passwort geht nicht, und der Schlüssel lässt sich auch eintippen", async () => {
  const page = await begin();
  await page.press("Passwort und App benutzen");
  await page.fill("Neues Passwort", "Passwort123");
  await page.press("Weiter");
  await page.see("wurde irgendwo schon gestohlen");
  await page.fill("Neues Passwort", PASSWORD);
  await page.press("Weiter");
  await page.see("App verbinden");
  assert.match(document.querySelector("main svg[role=img]").getAttribute("aria-label"), /^Bild mit dem Schlüssel für die App/);
  await page.press("Das Bild geht nicht? Schlüssel eintippen");
  await page.see("BEIS PIEL");
  await page.fill("Code aus Ihrer App", "000000");
  await page.press("Weiter");
  await page.see("Dieser Code stimmt nicht");
  await page.fill("Code aus Ihrer App", CODE);
  await page.press("Weiter");
  await page.see("Zehn Ersatzcodes");
});

test("wer mitten im Eröffnen neu lädt, macht am selben Ort weiter", async () => {
  let page = await openPage("konto-erstellen");
  await page.fill("Mail-Adresse", "neu@beispiel.test");
  await page.fill("Ich bin einverstanden", true);
  await page.press("Code schicken");
  await page.see("Code eingeben");
  page = await openPage("konto-erstellen", { keep: true });
  await page.see("eine Mail an neu@beispiel.test geschickt");
  await page.press("Nochmals schicken");
  await page.see("Nehmen Sie den Code aus der neusten Mail");
  await page.fill("Code aus der Mail", CODE);
  await page.press("Weiter");
  await page.see("So melden Sie sich an");
  page = await openPage("konto-erstellen", { keep: true });
  await page.see("So melden Sie sich an");
});

test("bis Stufe 3 braucht es eine Einladung, und ihr Zeichen verschwindet sofort aus der Adresse", async () => {
  let page = await openPage("konto-erstellen", { stage: 2 });
  await page.see("Einladung");
  assert.equal(page.has("Mail-Adresse"), false);
  page = await openPage("konto-erstellen", { stage: 2, hash: "#zeichen-der-einladung" });
  await page.see("Ihre Mail");
  assert.equal(page.address(), "/konto-erstellen");
});

// ---- Anmelden -----------------------------------------------------------------------------------------------------------------------------------------

test("anmelden mit Passkey ist ein Klick, und es geht dorthin zurück, woher man kam", async () => {
  const page = await openPage("anmelden", { hash: "#weiter=/konto%23person" });
  await page.press("Mit Fingerabdruck, Gesicht oder PIN");
  assert.equal(await page.leaves(), "/konto#person");
});

test("eine fremde Adresse in «weiter» führt nie von der Seite weg", async () => {
  const tricks = [
    "https://boese.test/",
    "//boese.test/",
    "/\\boese.test",
    "javascript:alert(1)",
    "/\t/boese.test",
    "/x/..//boese.test",
    "/.//boese.test",
  ];
  for (const wanted of [...tricks, "/x/..\\\\boese.test", "/%2e%2e//boese.test/konto"]) {
    const page = await openPage("anmelden", { hash: `#weiter=${encodeURIComponent(wanted)}` });
    await page.press("Mit Fingerabdruck, Gesicht oder PIN");
    assert.match(await page.leaves(), /^\/[a-z-]+$/, wanted);
  }
});

test("anmelden mit Passwort und App, die Mail bleibt beim Wechsel der Ansicht stehen", async () => {
  const page = await openPage("anmelden");
  await page.fill("Mail-Adresse", MAIL);
  await page.fill("Passwort", PASSWORD);
  await page.press("Weiter");
  await page.see("Noch der Code aus der App");
  await page.press("Zurück");
  await page.see("Willkommen zurück");
  assert.equal(page.fieldOf("Mail-Adresse").value, MAIL);
  assert.equal(page.fieldOf("Passwort").value, "", "ein Passwort bleibt nie stehen");
  await page.fill("Passwort", PASSWORD);
  await page.press("Weiter");
  await page.see("Noch der Code aus der App");
  await page.fill("Code aus Ihrer App", CODE);
  await page.press("Anmelden");
  assert.match(await page.leaves(), /^\/(?:arbeitsplatz|konto)$/);
});

test("eine Adresse ohne Konto und ein falsches Passwort sagen dasselbe", async () => {
  const page = await openPage("anmelden");
  await page.fill("Mail-Adresse", "niemand@beispiel.test");
  await page.fill("Passwort", PASSWORD);
  await page.press("Weiter");
  await page.see("Mail oder Passwort stimmt nicht");
});

test("nach zu vielen falschen Versuchen bietet die Seite einen Code per Mail an", async () => {
  const page = await openPage("anmelden");
  await page.fill("Mail-Adresse", MAIL);
  await page.fill("Passwort", PASSWORD);
  preview.break("too_many");
  await page.press("Weiter");
  await page.see("Jemand hat zu oft ein falsches Passwort eingetippt");
  preview.break("");
  await page.press("Code schicken");
  await page.see("ist jetzt eine Mail unterwegs");
  await page.fill("Code aus der Mail", "000000");
  await page.press("Weiter");
  await page.see("Dieser Code stimmt nicht");
  await page.fill("Code aus der Mail", CODE);
  await page.press("Weiter");
  await page.see("Noch der Code aus der App");
});

test("Passwort vergessen: Die Seite sagt bei jeder Adresse dasselbe", async () => {
  const seen = new Set();
  for (const mail of [MAIL, "niemand@beispiel.test"]) {
    const page = await openPage("anmelden");
    await page.press("Passwort vergessen");
    await page.fill("Mail-Adresse", mail);
    await page.press("Mail schicken");
    await page.see("Gibt es zu dieser Adresse ein Konto");
    seen.add(page.text());
  }
  assert.equal(seen.size, 1);
});

test("Gerät verloren: Code aus der Mail und ein Ersatzcode, danach ein neuer Zugang", async () => {
  let page = await openPage("anmelden");
  await page.press("Ich komme nicht mehr hinein");
  await page.fill("Mail-Adresse", MAIL);
  await page.press("Mail schicken");
  await page.see("ist jetzt eine Mail unterwegs");
  await page.fill("Code aus der Mail", CODE);
  await page.press("Weiter");
  await page.see("Für dieses Konto braucht es dazu einen Ersatzcode"); // die Mail allein genügt nicht
  await page.fill("Ersatzcode", "beisp-iel03");
  await page.press("Weiter");
  assert.equal(await page.leaves(), "/konto-erstellen");
  page = await openPage("konto-erstellen", { keep: true });
  await page.see("So melden Sie sich an");
  await page.see("Neuer Zugang zu Ihrem Konto");
  for (const text of ["Konto erstellen", "Mit einem Konto speichern Sie"]) page.hides(text); // Es entsteht kein zweites Konto
  await page.press("Einrichten");
  await page.see("Zehn Ersatzcodes");
  await page.see("Ihre bisherigen Ersatzcodes gelten nicht mehr");
  await page.fill("Ich habe die Codes sicher abgelegt", true);
  await page.press("Weiter");
  await page.see("Sie sind wieder in Ihrem Konto");
  await page.see("Ihre Arbeit ist noch da");
  page.hides("Person bestätigen"); // Beispielperson G ist es schon
  page = await openPage("konto", { keep: true });
  page.hides("Safari auf iPhone");
  await page.press("Was mit dem Konto geschah");
  await page.see("Mit einem Ersatzcode angemeldet");
});

test("gesperrt und Gerät verloren: Die Seite verspricht nichts, wofür man angemeldet sein müsste, und zeigt den Weg zum Team", async () => {
  const page = await openPage("anmelden");
  await page.press("Ich komme nicht mehr hinein");
  await page.fill("Mail-Adresse", "beispiel-j@beispiel.test");
  await page.press("Mail schicken");
  await page.fill("Code aus der Mail", CODE);
  await page.fill("Ersatzcode", "beisp-iel03");
  await page.press("Weiter");
  await page.see("Solange das so ist, gibt es keinen neuen Zugang");
  page.hides("weiterhin herunterladen");
  assert.equal(document.querySelector('.p-place a[href="/meldung"], main a[href="/meldung"]')?.textContent, "Dem Team schreiben");
});

test("auch ohne Ersatzcode zurück: Wer schon einen Namen hat, liest nicht, das Konto sei neu", async () => {
  const again = async (who) => {
    preview.be(who, { step: "first_step", needs: ["set_up_factor"] }); // das Team hat den Zugang zurückgesetzt, oder das Einrichten brach ab
    sessionStorage.setItem("openahv.eroeffnen", JSON.stringify({ step: "zugang", email: MAIL, again: true, lost: false }));
    const page = await openPage("konto-erstellen", { keep: true });
    await page.see("Neuer Zugang zu Ihrem Konto");
    await page.press("Einrichten");
    await page.fill("Ich habe die Codes sicher abgelegt", true);
    await page.press("Weiter");
    return page;
  };
  await openPage("anmelden");
  await (await again("beispiel-g")).see("Sie sind wieder in Ihrem Konto");
  await begin(); // ein neues Konto, noch ohne Namen
  await (await again(preview.who)).see("Ihr Konto ist da");
});

test("schon angemeldet: weiter, oder jemand anderes. Kommt das Abmelden nicht an, sagt es die Seite", async () => {
  const page = await openPage("anmelden", { who: "beispiel-g" });
  await page.see("Beispielperson G");
  preview.break("offline");
  await page.press("Jemand anderes anmelden");
  await page.says("Der Server antwortet gerade nicht");
  assert.equal(preview.who, "beispiel-g");
  preview.break("");
  await page.press("Jemand anderes anmelden");
  await page.see("Ich habe noch kein Konto");
  assert.equal(preview.who, "");
});

/** Ein Browser, in dem Ungesendetes liegt. Er kann nur sagen, was da ist. */
function browserWith(...keys) {
  const soon = (result) => ({ result, addEventListener: (name, run) => name === "success" && queueMicrotask(run) });
  const store = { getAllKeys: () => soon(keys) };
  const database = { addEventListener() {}, transaction: () => ({ objectStore: () => store }) };
  return { databases: async () => [{ name: "openahv.konto" }], open: () => soon(database) };
}

test("schon angemeldet, und etwas liegt nur auf diesem Gerät: «Jemand anderes anmelden» fragt zuerst nach", async (t) => {
  globalThis.indexedDB = browserWith(["beispiel-g", "document", "entwurf"]);
  t.after(() => delete globalThis.indexedDB);
  const page = await openPage("anmelden", { who: "beispiel-g" });
  await page.press("Jemand anderes anmelden");
  await page.see("nicht in Ihrem Konto");
  await page.press("Abbrechen");
  assert.equal(preview.who, "beispiel-g", "niemand ist abgemeldet");
  await page.press("Jemand anderes anmelden");
  await page.press(textsOf("arbeitsplatz")["abmelden.trotzdem"]);
  await page.see("Ich habe noch kein Konto");
  assert.equal(preview.who, "");
});

test("ein neues Passwort mit dem Link aus der Mail, und ein alter Link sagt, was zu tun ist", async () => {
  let page = await openPage("passwort", { hash: "#zeichen-aus-der-mail" });
  await page.fill("Neues Passwort", "12345678");
  await page.press("Speichern");
  await page.see("wurde irgendwo schon gestohlen");
  await page.fill("Neues Passwort", PASSWORD);
  await page.press("Speichern");
  await page.see("Das neue Passwort gilt");
  assert.equal(page.address(), "/passwort");
  page = await openPage("passwort", { hash: "#abgelaufen" });
  await page.fill("Neues Passwort", PASSWORD);
  await page.press("Speichern");
  await page.see("Dieser Link gilt nicht mehr");
});

// ---- Konto --------------------------------------------------------------------------------------------------------------------------------------------

test("wer mit «#zugang» kommt, bleibt bei dieser Karte, während die oberen noch laden, und nur bis zum ersten Griff", async (t) => {
  const jumps = [];
  t.mock.method(HTMLElement.prototype, "scrollIntoView", function () {
    jumps.push(this.id);
  });
  const { ResizeObserver: real } = globalThis;
  let grow = null;
  globalThis.ResizeObserver = class {
    constructor(run) {
      grow = run;
    }
    observe(what) {
      assert.ok(what.querySelector("#person") && what.querySelector("#zugang"), "beobachtet alle Karten");
    }
    disconnect() {
      grow = null;
    }
  };
  t.after(() => {
    globalThis.ResizeObserver = real;
  });
  const page = await openPage("konto", { who: "beispiel-g", hash: "#zugang" });
  await page.see("Ersatzcodes");
  assert.deepEqual(jumps, ["zugang"]);
  grow();
  assert.deepEqual(jumps, ["zugang", "zugang"]);
  document.dispatchEvent(new Event("wheel"));
  assert.equal(grow, null);
});

test("heikle Schritte fragen nochmals nach dem Gerät oder der App, und Abbrechen ändert nichts", async () => {
  const page = await openPage("konto", { who: "beispiel-g" });
  await page.press("Neu erstellen");
  await page.press("Neue erstellen");
  await page.see("Sind Sie es?");
  await page.press("Schliessen");
  await page.see("Zehn Ersatzcodes");
  page.hides("BEISP-IEL");
  await page.press("Abbrechen");
  await page.press("Neu erstellen");
  await page.press("Neue erstellen");
  await page.fill("Code aus Ihrer App", CODE);
  await page.press("Weiter");
  await page.see("BEISP-IEL09");
});

test("die Mail-Adresse ändert sich erst mit dem Code an die neue Adresse", async () => {
  const page = await openPage("konto", { who: "beispiel-g", fresh: true });
  await page.see(MAIL);
  await page.press("Ändern", 1);
  await page.fill("Neue Mail-Adresse", "anders@beispiel.test");
  await page.press("Code schicken");
  await page.fill("Code aus der Mail", "000000");
  await page.press("Weiter");
  await page.see("Dieser Code stimmt nicht");
  await page.fill("Code aus der Mail", CODE);
  await page.press("Weiter");
  await page.see("anders@beispiel.test");
  page.hides(MAIL);
});

test("den letzten Zugang kann niemand entfernen, einen von zweien schon", async () => {
  const page = await openPage("konto", { who: "beispiel-g", fresh: true });
  await page.press("Entfernen: Beispielgerät");
  await page.see("Damit können Sie sich dann nicht mehr anmelden");
  await page.press("Entfernen");
  await page.says("Entfernt. Alle anderen Geräte sind abgemeldet");
  await page.vanishes("Beispielgerät");
  await page.see("Passwort und Appeingerichtet");
  page.hides("Entfernen"); // beim letzten gibt es den Knopf nicht mehr
});

test("ein Gerät abmelden, und überall", async () => {
  const page = await openPage("konto", { who: "beispiel-g" });
  await page.see("Safari auf iPhone");
  await page.press("Abmelden: Safari auf iPhone");
  await page.says("Dort ist jetzt niemand mehr angemeldet");
  await page.vanishes("Safari auf iPhone");
  await page.see("Firefox auf Windows");
  await page.press("Überall abmelden");
  await page.see("Auch auf diesem Gerät");
  await page.press("Überall abmelden");
  assert.equal(await page.leaves(), "/");
  assert.equal(preview.who, "");
});

/** Schreibt den Einspruch im Fenster «Hilfe» und schickt ihn ab. */
async function object(page) {
  await page.press("Einspruch erheben");
  await page.fill(HELP["einspruch.text"], "Die Angabe stimmt, siehe Webseite.");
  await page.press(HELP["senden.knopf"]);
  await page.see(HELP["gesendet.titel"]);
}

test("verborgenes Profil: Die Person liest Regel und Satz, und der Einspruch geht mit einem Klick", async () => {
  let page = await openPage("konto", { who: "beispiel-g" });
  await page.see("Interessenbindungen");
  page.hides("verborgen");
  await byTeam("POST", "/admin/people/beispiel-g", { decision: "hide", rule: "taeuschung", reason: "Die Stelle gibt es nicht." });
  page = await openPage("konto", { who: "beispiel-g", keep: true });
  await page.see("Das Team hat Ihr Profil verborgen");
  await page.see("Grund: Die Stelle gibt es nicht.");
  assert.equal(document.querySelector('a[href="/regeln#taeuschung"]')?.textContent, "Diese Regel ist gemeint");
  await page.see("Möglich bis");
  await object(page);
});

test("gesperrtes Konto: Auch hier geht der Einspruch mit einem Klick", async () => {
  const page = await openPage("konto", { who: "beispiel-j" });
  await page.see("Den Grund haben wir Ihnen per Mail geschrieben");
  await page.see("Dann entscheidet eine andere Person im Team");
  await object(page);
});

test("abgelehnter Nachweis: Der Grund steht da, und ein Einspruch geht auch hier", async () => {
  await openPage("konto", { who: "beispiel-h" });
  const { details } = await byTeam("GET", "/admin/verifications/beispiel-h");
  await byTeam("POST", "/admin/verifications/beispiel-h", { decision: "reject", seen: details.seen, reason: "Das Gespräch kam nicht zustande." });
  const page = await openPage("konto", { who: "beispiel-h", keep: true });
  await page.see("Das Gespräch kam nicht zustande.");
  await object(page);
});

test("vorläufig verborgen: Es gibt noch nichts, wogegen sich ein Einspruch richtet", async (t) => {
  t.mock.method(HANDLERS, "getProfile", ({ state }) => ({
    ...state.profiles["beispiel-g"],
    hidden: { preliminary: true, rule: null, reason: null, can_object_until: null },
  }));
  const page = await openPage("konto", { who: "beispiel-g" });
  await page.see("Ihr Profil ist vorläufig verborgen, bis ein Mensch im Team es angeschaut hat");
  page.hides("Einspruch erheben");
});

test("die Ereignisse stehen in Worten da", async () => {
  const page = await openPage("konto", { who: "beispiel-g" });
  await page.press("Was mit dem Konto geschah");
  await page.see("Falsches Passwort");
  await page.see("Chrome auf Android");
});

test("alles herunterladen gibt eine Datei mit allem", async () => {
  const page = await openPage("konto", { who: "beispiel-g", fresh: true });
  await page.press("Herunterladen");
  const { name, text } = await page.leaves();
  assert.match(name, /^openahv-meine-daten-\d{4}-\d\d-\d\d\.json$/);
  const data = JSON.parse(await text);
  assert.equal(data.konten.account.email, MAIL);
  assert.ok(data.dokumente.documents.length > 0);
});

test("eine Einwilligung zurückziehen nimmt den Vorschlag von der Seite, der Wortlaut steht dabei", async () => {
  const page = await openPage("konto", { who: "beispiel-g", fresh: true });
  await page.press("Ansehen");
  await page.see("Alle dürfen diesen Vorschlag mit meinem Namen");
  await page.press("Einwilligung zurückziehen");
  await page.see("verschwinden von der Seite");
  await page.press("Einwilligung zurückziehen");
  await page.says("Der Vorschlag ist nicht mehr öffentlich");
  await page.vanishes("Alle dürfen diesen Vorschlag");
  await page.see("Ich bin einverstanden, dass OpenAHV meine Vorschläge, Notizen und Folien speichert");
  await page.see("Die zwei Personen, die den Server betreiben, könnten sie technisch lesen"); // der ganze Wortlaut, nicht nur der erste Satz
  await page.press("Konto löschen");
  await page.see("Das lässt sich nicht rückgängig machen");
});

test("löschen braucht das richtige Wort, danach ist man abgemeldet", async () => {
  const page = await openPage("konto", { who: "beispiel-g", fresh: true });
  await page.press("Löschen");
  await page.see("höchstens drei Jahre");
  await page.press("Zuerst alles herunterladen");
  assert.match((await page.leaves()).name, /^openahv-meine-daten/);
  await page.fill("Tippen Sie", "weg");
  await page.press("Endgültig löschen");
  await page.see("Hier muss genau «löschen» stehen");
  assert.equal(preview.who, "beispiel-g");
  await page.fill("Tippen Sie", " Löschen ");
  await page.press("Endgültig löschen");
  await page.see("Ihr Konto ist gelöscht");
  assert.equal(preview.who, "");
});

test("ein gesperrtes Konto kann seine Daten herunterladen und löschen, sonst nichts", async () => {
  const page = await openPage("konto", { who: "beispiel-j" });
  await page.see("gesperrt");
  await page.see("Alles herunterladen");
  await page.see("Konto löschen");
  for (const text of ["Person bestätigen", "Öffentliches Profil", "Dazunehmen", "Überall abmelden"]) page.hides(text);
  await page.press("Herunterladen");
  await page.see("Sind Sie es?");
  await page.fill("Code aus Ihrer App", CODE);
  await page.press("Weiter");
  assert.match((await page.leaves()).name, /^openahv-meine-daten/);
});

// ---- Person und Profil --------------------------------------------------------------------------------------------------------------------------------

test("eine Person bestätigen: zuerst der Name, dann der Code aus dem Postfach der Organisation", async () => {
  const page = await openPage("konto", { who: "beispiel-i" });
  await page.press("Mail Ihrer Organisation");
  await page.fill("Mail-Adresse bei der Organisation", "person@gmail.com");
  await page.press("Code schicken");
  await page.see("Mail-Adresse bei der Organisation");
  page.hides("angefangen");
  await page.fill("Mail-Adresse bei der Organisation", "person@beispiel-hochschule.ch");
  await page.press("Code schicken");
  await page.see("angefangen");
  await page.fill("Code aus der Mail", CODE);
  await page.press("Weiter");
  await page.see("liegt beim Team");
  await page.see("Sie bekommen eine Antwort bis");
  page.hides("Dieser Weg genügt nicht allein");
});

test("ein angefangener Weg zeigt, wohin der Code ging, und lässt sich wiederholen oder ändern", async () => {
  const page = await openPage("konto", { who: "beispiel-i" });
  const send = async (address) => {
    await page.fill("Mail-Adresse bei der Organisation", address);
    await page.press("Code schicken");
    await page.see(`Ein Code an ${address} ist unterwegs`);
  };
  await page.press("Mail Ihrer Organisation");
  await send("persn@beispiel-hochschule.ch"); // vertippt
  assert.equal(page.has("Mail-Adresse bei der Organisation"), false, "die anderen Wege sind jetzt zugeklappt");
  await page.press("Andere Adresse oder anderen Weg nehmen");
  await page.press("Mail Ihrer Organisation");
  await send("person@beispiel-hochschule.ch");
  page.hides("persn@");
  await page.press("Nochmals schicken");
  await page.says("Nehmen Sie den Code aus der neusten Mail");
  await page.fill("Code aus der Mail", CODE);
  await page.press("Weiter");
  await page.see("Jemand aus unserem Team vergleicht Ihre Angaben");
});

test("ein Link auf der eigenen Webseite allein genügt nicht, und das sagt die Seite", async () => {
  const page = await openPage("konto", { who: "beispiel-i" });
  await page.press("Link auf einer Webseite");
  await page.fill("Was für eine Seite ist es?", "own_site");
  await page.fill("Adresse der Seite", "https://www.beispiel-person.ch/");
  await page.press("Weiter");
  await page.see("Setzen Sie diesen Link auf die Seite https://www.beispiel-person.ch/");
  page.hides("Sie können die Seite nicht selbst ändern?");
  await page.press("Der Link steht dort");
  await page.see("Dieser Weg genügt nicht allein");
  await page.see("Wir haben den Link gefunden");
});

test("wer seine Seite nicht selbst ändern kann, bekommt einen Text für die Person, die sie betreut", async () => {
  const page = await openPage("konto", { who: "beispiel-i" });
  await page.press("Link auf einer Webseite");
  await page.fill("Adresse der Seite", "https://www.beispiel-hochschule.ch/personen/a");
  assert.equal(page.fieldOf("Was für eine Seite ist es?").value, "", "nichts ist vorgewählt");
  await page.press("Weiter");
  page.hides("angefangen");
  await page.fill("Was für eine Seite ist es?", "org_page");
  await page.press("Weiter");
  await page.press("Sie können die Seite nicht selbst ändern?");
  await page.see("«Guten Tag. Können Sie bitte auf der Seite https://www.beispiel-hochschule.ch/personen/a diesen Link zu mir ergänzen? https://");
});

test("LinkedIn lesen wir nicht selbst, und das sagt die Seite", async () => {
  const page = await openPage("konto", { who: "beispiel-i" });
  await page.press("Link auf einer Webseite");
  await page.fill("Was für eine Seite ist es?", "linkedin");
  await page.fill("Adresse der Seite", "https://www.linkedin.com/in/beispielperson/");
  await page.press("Weiter");
  await page.see("Bei LinkedIn und ORCID geht das im Profil");
  await page.press("Der Link steht dort");
  await page.see("darum schaut ein Mensch nach dem Link");
  page.hides("Wir haben den Link gefunden");
});

test("das Gespräch geht ohne LinkedIn, ohne Organisation und ohne Webseite", async () => {
  const page = await openPage("konto", { who: "beispiel-i" });
  await page.press("Kurzes Gespräch");
  await page.press("Gespräch wünschen");
  await page.see("Wir schicken Ihnen per Mail zwei Termine zur Wahl");
});

test("wer neu ist, gibt zuerst den Namen ein, und die Seite fragt kein zweites Mal danach", async () => {
  let page = await begin();
  await page.press("Einrichten");
  await page.see("Zehn Ersatzcodes");
  page = await openPage("konto", { keep: true });
  await page.press("Link auf einer Webseite");
  await page.fill("Was für eine Seite ist es?", "own_site");
  await page.fill("Adresse der Seite", "https://www.beispiel-person.ch/");
  await page.press("Weiter");
  await page.see("Bitte geben Sie zuerst Ihren Namen ein");
  await page.fill("Vorname und Name", "Person 007");
  await page.press("Weiter");
  await page.see("Dieser Name geht nicht");
  assert.ok(page.isIn("Vorname und Name"));
  assert.equal(page.fieldOf("Adresse der Seite").value, "https://www.beispiel-person.ch/", "was schon da stand, bleibt");
  await page.fill("Vorname und Name", "Beispielperson Neu");
  await page.press("Weiter");
  await page.press("Der Link steht dort");
  await page.see("Welcher Weg passt zu Ihnen?"); // ein zweiter Beleg fehlt noch, die Wahl steht offen da
  assert.equal(page.has("Vorname und Name"), false);
  await page.see("Beispielperson Neu");
});

test("ein neuer Name wartet auf das Team, Interessen gelten sofort", async () => {
  const page = await openPage("konto", { who: "beispiel-g" });
  await page.press("Ändern");
  await page.fill("Vorname und Name", "Beispielperson Gross");
  await page.press("Nein, keine");
  await page.press("Speichern");
  await page.see("Neu «Beispielperson Gross»");
  await page.see("Das Team antwortet bis");
  await page.see("InteressenbindungenKeine"); // Titel und Antwort stehen nebeneinander
});

test("bezahlt oder ehrenamtlich sagt die Person selbst, und niemand steht aus Versehen als ehrenamtlich da", async () => {
  const page = await openPage("konto", { who: "beispiel-i" });
  await page.press("Angaben ergänzen");
  await page.press("Ja");
  await page.fill("Aufgabe", "Mitglied");
  await page.press("Speichern");
  await page.see("Bezahlt oder ehrenamtlich?"); // Das Formular geht so nicht weg
  await page.fill("Bezahlt oder ehrenamtlich?", "no");
  await page.press("Speichern");
  await page.see("Mitglied, ehrenamtlich");
  await page.press("Ändern");
  assert.equal(page.fieldOf("Bezahlt oder ehrenamtlich?").value, "no");
  await page.fill("Bezahlt oder ehrenamtlich?", "yes");
  await page.press("Speichern");
  await page.see("Mitglied, bezahlt");
});

test("im Team gibt es kein öffentliches Profil und nichts zu bestätigen", async () => {
  const page = await openPage("konto", { who: "beispiel-team" });
  await page.see("Ihr Name");
  for (const text of ["Person bestätigen", "Öffentliches Profil", "Interessen"]) page.hides(text);
  await page.fill("Vorname und Name", "Beispielperson Tee");
  await page.press("Speichern");
  await page.see("Ihr Name");
});

test("vor Stufe 2 steht nichts von Bestätigung da, denn sie ist noch nicht offen", async () => {
  const page = await openPage("konto", { who: "beispiel-i", stage: 1 });
  await page.see("Meine Daten");
  page.hides("Person bestätigen");
});

// ---- Texte --------------------------------------------------------------------------------------------------------------------------------------------

test("bei Personen steht nie «Experte», «geprüft» oder «verifiziert»", () => {
  for (const [key, text] of Object.entries(TEXTS)) assert.doesNotMatch(text, /Expert|geprüfte? Person|verifizier/i, key);
});
