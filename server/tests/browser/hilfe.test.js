// Das Fenster «Hilfe» und die Seiten «Meine Meldungen» und «Was wurde daraus?», so wie jemand sie benutzt. Der Server ist nachgestellt, gleich.test.js
// hält ihn dem echten gleich. Zwei Versprechen stehen im Mittelpunkt: Gesendet wird genau, was dasteht, und kein Text geht verloren.

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { loseAnswer, openPage, preview, refuse } from "../hilfe/seite.js";

const FILES = {
  "plattform/modell": { version: "2.0.0", commit: "a".repeat(40), data_as_of: "2025-12-31" },
  texte: { "groesse.fund_ratio": "Stand des Fonds", "lauf.base": "mittlerer Verlauf" },
  seite: { repo_url: "https://github.com/beispiel/modell", quellcode_oeffentlich: true },
};
// Erst jetzt, denn sie brauchen den nachgebauten Browser aus seite.js
const { HANDLERS } = await import("../../../web/static/js/plattform/attrappe.js");
const { closePanel } = await import("../../../web/static/js/plattform/bausteine.js");
Object.assign(globalThis, { innerWidth: 1280, innerHeight: 800 });
const { openHelp, receipt } = await import("../../../web/static/js/plattform/hilfe/fenster.js");
const { forgetSignIn, rememberSignIn, session } = await import("../../../web/static/js/plattform/sitzung.js");
const { textsOf } = await import("../../../web/static/js/plattform/texte.js");
afterEach(() => {
  closePanel();
  localStorage.clear();
  sessionStorage.clear();
});

/** Öffnet eine Seite und darauf das Fenster. Gibt auch zurück, was der Server bekam. */
async function help(t, what, spot, { more, ...options } = {}) {
  const received = [];
  const real = HANDLERS.createTicket;
  t.mock.method(HANDLERS, "createTicket", (request) => {
    received.push(request.body);
    return real(request);
  });
  const page = await openPage("meldungen", { files: FILES, stage: 1, ...options });
  document.title = "Was wurde daraus? · OpenAHV";
  await openHelp(what, spot, more);
  const panel = () => document.querySelector(".p-panel");
  const rows = () =>
    Object.fromEntries(
      [...panel().querySelectorAll(".h-attached > li")].map((row) => [...row.querySelectorAll("div > p")].map((node) => node.textContent)),
    );
  return { page, received, panel, rows, sent: () => received.at(-1) };
}

test("gesendet wird genau, was dasteht: ohne Konto, ohne Mail, mit jeder Angabe als eigener Zeile", async (t) => {
  const { page, received, rows, sent } = await help(t, "report", "wert:fund_ratio/base/2050");
  await page.see("Wird mitgeschickt");
  await page.see("Version 2.0.0");
  assert.deepEqual(rows(), {
    Stelle: "Stand des Fonds, mittlerer Verlauf, 2050",
    Seite: "Was wurde daraus?",
    Modell: "Version 2.0.0, Kennung aaaaaaa",
  });
  await page.fill("Was stimmt nicht?", "  Das ist zu hoch.  ");
  await page.press("Senden");
  await page.see("Danke, das hilft.");
  assert.equal(received.length, 1);
  const { client_key: key, ...rest } = sent();
  assert.match(key, /^[a-z2-7]{26}$/);
  assert.deepEqual(rest, {
    kind: "wrong_number",
    subject: "wert:fund_ratio/base/2050",
    body: "Das ist zu hoch.",
    context: { page: "meldungen", model_version: "2.0.0, aaaaaaa" },
    wants_reply: true,
  });
});

test("jede Zeile lässt sich entfernen, und dann geht sie nicht mit", async (t) => {
  const { page, rows, sent } = await help(t, "report", "wert:fund_ratio/base/2050");
  await page.see("Version 2.0.0");
  await page.press("Modell entfernen");
  assert.equal(page.focus(), "Wird mitgeschickt", "der Fokus bleibt bei der Liste");
  await page.press("Stelle entfernen");
  await page.press("Seite entfernen");
  assert.deepEqual(rows(), {});
  await page.see("Nur Ihr Text.");
  await page.fill("Was stimmt nicht?", "Nur das hier");
  await page.press("Senden");
  await page.see("Danke");
  const { client_key: _key, ...rest } = sent();
  assert.deepEqual(rest, { kind: "wrong_number", body: "Nur das hier", context: {}, wants_reply: true });
});

test("wer sich beim Entfernen vertut, macht es rückgängig", async (t) => {
  const { page, rows } = await help(t, "report", "wert:fund_ratio/base/2050");
  await page.see("Version 2.0.0");
  await page.press("Modell entfernen");
  await page.says("Modell geht nicht mit");
  assert.equal("Modell" in rows(), false);
  document.querySelector(".p-toast button").click();
  assert.equal("Modell" in rows(), true);
});

test("Gerät und Fenster stehen nur dabei, wenn es um die Anzeige geht", async (t) => {
  const { page, rows } = await help(t, "report", "");
  await page.see("Version 2.0.0");
  assert.equal("Gerät" in rows(), false);
  page.fieldOf("Etwas funktioniert nicht").click();
  await page.see("Fenster 1280 mal 800");
  page.fieldOf("Es geht um meine Daten").click();
  await page.see("Wir schauen das innert 24 Stunden an.");
  assert.deepEqual(Object.keys(rows()), ["Seite"], "bei den eigenen Daten nur, was dazu gehört");
});

test("mit Konto steht das Konto als Zeile da, und ohne die Zeile weiss die Meldung nichts davon", async (t) => {
  const first = await help(t, "report", "", { who: "beispiel-g" });
  await first.page.see("Beispielperson G");
  assert.equal(first.page.has("Mail-Adresse, freiwillig"), false, "mit Konto braucht es keine Adresse");
  await first.page.fill("Was stimmt nicht?", "Mit Konto");
  await first.page.press("Senden");
  await first.page.see("Angemeldet finden Sie die Antwort auch unter «Meine Meldungen»");
  assert.equal(first.sent().with_account, true);

  await openHelp("report");
  await first.page.see("Beispielperson G");
  await first.page.press("Ihr Konto entfernen");
  await first.page.fill("Was stimmt nicht?", "Ohne Konto");
  await first.page.press("Antwort auch per Mail bekommen");
  await first.page.fill("Mail-Adresse, freiwillig", "privat@beispiel.test");
  await first.page.press("Senden");
  await first.page.see("Danke");
  assert.equal("with_account" in first.sent(), false);
  assert.equal(first.sent().reply_email, "privat@beispiel.test");
});

test("die Antwort der KI geht ganz sichtbar mit: Frage, Antwort, Belege, Modell", async (t) => {
  const chat = {
    question: "Wie lange reicht das Geld?",
    answer: "Bis 2040.",
    citations: [{ title: "Rechner", address: "rechner.html" }],
    runs: [],
    model: "Beispielmodell",
    knowledge: "abc1234",
  };
  const { page, panel, sent } = await help(t, "report", "ki:antwort", { more: { chat } });
  await page.see("Die Antwort der KI stimmt nicht");
  await page.see("Wie lange reicht das Geld?");
  for (const part of ["Bis 2040.", "Rechner, rechner.html", "Beispielmodell, abc1234"]) assert.ok(panel().textContent.includes(part), part);
  await page.fill("Was stimmt nicht?", "Es reicht länger.");
  await page.press("Senden");
  await page.see("Danke");
  assert.deepEqual([sent().kind, sent().subject, sent().context.chat], ["wrong_answer", "ki:antwort", chat]);
});

test("eine AHV-Nummer verlässt den Browser nicht", async (t) => {
  const { page, received } = await help(t, "report", "");
  await page.fill("Was stimmt nicht?", "Meine Nummer 756.1234.5678.97 stimmt nicht");
  await page.see("Das sieht nach einer AHV-Nummer aus");
  await page.press("Senden");
  await page.see("Wir brauchen sie nie");
  assert.equal(page.isWrong("Was stimmt nicht?"), true);
  assert.equal(received.length, 0);
  await page.press("Nummer entfernen");
  assert.equal(page.fieldOf("Was stimmt nicht?").value, "Meine Nummer stimmt nicht");
  await page.press("Senden");
  await page.see("Danke");
  assert.equal(received.length, 1);
});

test("ohne Text geht nichts hinaus, und die Seite sagt warum", async (t) => {
  const { page, received } = await help(t, "report", "");
  await page.press("Senden");
  await page.see("Bitte schreiben Sie ein paar Worte dazu.");
  assert.equal(page.isIn("Was stimmt nicht?"), true);
  assert.equal(received.length, 0);
});

test("ist der Server weg, bleibt der Text, und der zweite Versuch meldet nichts doppelt", async (t) => {
  const { page, received } = await help(t, "report", "");
  await page.fill("Was stimmt nicht?", "Ein langer, wichtiger Text");
  preview.break("offline");
  await page.press("Senden");
  await page.see("Der Server antwortet gerade nicht. Ihr Text bleibt hier stehen.");
  assert.equal(page.fieldOf("Was stimmt nicht?").value, "Ein langer, wichtiger Text");
  // Auch wer das Fenster schliesst und später wiederkommt, findet ihn
  closePanel();
  await openHelp("report", "");
  assert.equal(page.fieldOf("Was stimmt nicht?").value, "Ein langer, wichtiger Text");
  preview.break("");
  await page.press("Senden");
  await page.see("Danke");
  assert.equal(received.length, 1);
  await openHelp("report", "");
  assert.equal(page.fieldOf("Was stimmt nicht?").value, "", "nach dem Senden beginnt es leer");
});

test("geht die Antwort des Servers verloren, entsteht beim zweiten Mal keine zweite Meldung", async (t) => {
  const { page } = await help(t, "report", "");
  await page.fill("Was stimmt nicht?", "Verloren unterwegs");
  t.mock.restoreAll();
  loseAnswer(t, "createTicket");
  await page.press("Senden");
  await page.see("Nochmals senden");
  await page.press("Nochmals senden");
  await page.see("Danke");
  const { items } = await HANDLERS.getInbox({ query: {}, state: JSON.parse(sessionStorage.getItem("openahv.vorschau")) });
  const mine = items.filter(({ title }) => title === "Verloren unterwegs");
  assert.equal(mine.length, 1);
  assert.equal(mine[0].count, 1);
});

test("wer zwischendurch etwas anderes öffnet, verliert seinen Text nicht und findet ihn in der Hilfe wieder", async (t) => {
  const { page } = await help(t, "report", "grafik:fonds");
  await page.fill("Was stimmt nicht?", "Ein langer Text zur Grafik, an dem ich schon lange schreibe");
  await openHelp("feedback", "");
  assert.equal(page.fieldOf("Was möchten Sie uns sagen?").value, "");
  await page.fill("Was möchten Sie uns sagen?", "Und noch eine Idee");
  await openHelp("report", "");
  assert.equal(page.fieldOf("Was stimmt nicht?").value, "", "zu einer anderen Stelle gehört ein anderer Text");
  await openHelp();
  await page.press("Weiterschreiben");
  assert.equal(page.fieldOf("Was möchten Sie uns sagen?").value, "Und noch eine Idee", "der neuste zuerst");
  await openHelp("report", "grafik:fonds");
  assert.equal(page.fieldOf("Was stimmt nicht?").value, "Ein langer Text zur Grafik, an dem ich schon lange schreibe");
  await page.see("Grafik «fonds»");
});

test("wer auf einer anderen Seite weiterschreibt, meint immer noch die Seite, auf der der Text begann", async (t) => {
  const { page, rows, sent } = await help(t, "report", "");
  await page.fill("Was stimmt nicht?", "Hier fehlt etwas");
  closePanel();
  document.body.dataset.page = "fragen";
  document.title = "Häufige Fragen · OpenAHV";
  await openHelp();
  await page.press("Weiterschreiben");
  await page.see("Version 2.0.0");
  assert.equal(rows().Seite, "Was wurde daraus?");
  await page.press("Senden");
  await page.see("Danke");
  assert.equal(sent().subject, "seite:meldungen");
  assert.equal(sent().context.page, "meldungen");
  await openHelp("report", "");
  await page.see("Version 2.0.0");
  assert.equal(rows().Seite, "Häufige Fragen", "ein neuer Text gehört zur Seite, die offen ist");
});

test("eine Frage an die KI erbt nie den Text zu einer anderen", async (t) => {
  const about = (question) => ({ chat: { question, answer: "Ja.", citations: [], runs: [] } });
  const { page } = await help(t, "report", "ki:antwort", { more: about("Reicht das Geld?") });
  await page.fill("Was stimmt nicht?", "Es reicht nicht.");
  await openHelp("report", "ki:antwort", about("Steigt das Rentenalter?"));
  assert.equal(page.fieldOf("Was stimmt nicht?").value, "");
  await openHelp();
  await page.press("Weiterschreiben");
  await page.see("Reicht das Geld?");
  assert.equal(page.fieldOf("Was stimmt nicht?").value, "Es reicht nicht.");
});

test("eine entfernte Zeile bleibt entfernt, auch wer das Fenster zumacht und wiederkommt", async (t) => {
  const { page, rows, sent } = await help(t, "report", "", { who: "beispiel-g" });
  await page.see("Beispielperson G");
  await page.press("Ihr Konto entfernen");
  await page.fill("Was stimmt nicht?", "Ohne meinen Namen");
  closePanel();
  await openHelp("report", "");
  await page.see("Version 2.0.0");
  assert.equal("Ihr Konto" in rows(), false);
  await page.press("Senden");
  await page.see("Danke");
  assert.equal("with_account" in sent(), false);
});

test("wer schneller ist als die Leitung, sieht zuerst, was mitgeht, und sendet dann", async (t) => {
  let arrive;
  const stand = new Promise((resolve) => {
    arrive = resolve;
  });
  const { page, panel, received, rows, sent } = await help(t, "report", "antwort:fonds_leer", { files: { ...FILES, stand } });
  // see() und press() warten, bis nichts mehr lädt. Dieser Mensch wartet nicht
  const isLoading = panel().textContent.includes("Wird noch geladen.");
  page.fieldOf("Was stimmt nicht?").value = "Zu hoch";
  panel().querySelector("[type=submit]").click();
  arrive({ commit_short: "abc" });
  assert.ok(isLoading);
  await page.see("Jetzt steht unter «Wird mitgeschickt», was mitgeht.");
  assert.equal(received.length, 0);
  assert.equal(rows().Stelle, "Antwort «fonds_leer»");
  await page.press("Senden");
  await page.see("Danke");
  assert.equal(sent().subject, "antwort:fonds_leer");
});

test("ist die Anmeldung beim Schreiben abgelaufen, verspricht die Quittung kein Konto", async (t) => {
  const { page } = await help(t, "report", "", { who: "beispiel-g" });
  await page.see("Beispielperson G");
  await page.fill("Was stimmt nicht?", "Lange geschrieben");
  preview.be("");
  await page.press("Senden");
  await page.see("Ihre Anmeldung war abgelaufen.");
  page.hides("Angemeldet finden Sie die Antwort");
});

test("merkt sich der Browser nichts, sagt es die Quittung", async (t) => {
  const { page } = await help(t, "report", "");
  await page.fill("Was stimmt nicht?", "Im strengen Browser");
  const real = globalThis.localStorage;
  const refused = () => {
    throw new Error("nicht erlaubt");
  };
  globalThis.localStorage = { getItem: refused, setItem: refused, removeItem: refused };
  try {
    await page.press("Senden");
    await page.see("Dieser Browser merkt sich nichts. Kopieren Sie den Link");
    assert.equal(page.has("Auf diesem Gerät merken"), false);
  } finally {
    globalThis.localStorage = real;
  }
});

test("eine halbe Mail-Adresse hält das Senden auf, und das Feld geht auf", async (t) => {
  const { page, panel, received } = await help(t, "report", "");
  await page.see("Version 2.0.0");
  await page.fill("Was stimmt nicht?", "Bitte antworten");
  await page.press("Antwort auch per Mail bekommen");
  await page.fill("Mail-Adresse, freiwillig", "privat@");
  panel().querySelector(".h-mail").open = false;
  await page.press("Senden");
  await page.see("Diese Mail-Adresse stimmt noch nicht.");
  assert.equal(panel().querySelector(".h-mail").open, true);
  assert.equal(received.length, 0);
});

test("macht das Team Pause, sagt es die Seite, und der Text bleibt", async (t) => {
  const { page } = await help(t, "report", "");
  await page.fill("Was stimmt nicht?", "Trotzdem wichtig");
  t.mock.restoreAll();
  refuse(t, "createTicket", "paused", { retryAfter: 3600 });
  await page.press("Senden");
  await page.see("Meldungen machen gerade Pause.");
  assert.equal(page.fieldOf("Was stimmt nicht?").value, "Trotzdem wichtig");
});

test("eine Rückmeldung ohne Haken will keine Antwort und fragt nach keiner Adresse", async (t) => {
  const { page, sent } = await help(t, "feedback", "seite:rechner");
  assert.equal(page.fieldOf("Ich möchte eine Antwort").checked, false, "der Haken ist nie schon gesetzt");
  assert.equal(page.has("Mail-Adresse, freiwillig"), false);
  await page.see("Eine Antwort bekommen Sie nicht.");
  await page.fill("Was möchten Sie uns sagen?", "Sehr verständlich.");
  await page.press("Senden");
  await page.see("Ein Mensch liest es.");
  await page.see("Ihr Link zur Meldung");
  assert.deepEqual([sent().kind, sent().wants_reply], ["feedback", false]);

  await openHelp("feedback", "");
  await page.fill("Ich möchte eine Antwort", true);
  await page.see("Ein Mensch antwortet meist innert 14 Tagen.");
  await page.fill("Was möchten Sie uns sagen?", "Gibt es das auf Französisch?");
  await page.press("Senden");
  await page.see("Ein Mensch schaut sie an");
  assert.equal(sent().wants_reply, true);
});

test("die Quittung zeigt Kennung und Link, und dieses Gerät merkt sich nur, was es darf", async (t) => {
  const { page, panel } = await help(t, "report", "");
  await page.fill("Was stimmt nicht?", "Ein Text, der nirgends gemerkt wird");
  await page.press("Senden");
  await page.see("Ihr Link zur Antwort");
  assert.equal(page.focus(), "Gesendet", "ein Vorleseprogramm liest die Quittung");
  const link = panel().querySelector(".h-link a").getAttribute("href");
  const [, code, secret] = /^\/meldung#([2-9A-Z]{6})\.(\w+)$/.exec(link);
  const kept = JSON.parse(localStorage.getItem("openahv.meldungen"));
  assert.deepEqual(kept, [{ code, secret, kind: "wrong_number", at: kept[0].at }]);
  assert.ok(!localStorage.getItem("openahv.meldungen").includes("Text"));
  await page.fill("Auf diesem Gerät merken", false);
  assert.equal(localStorage.getItem("openahv.meldungen"), null);
});

test("was mit dem Konto gesendet ist, liegt nie im Browser. Die Antwort meldet sich trotzdem", async (t) => {
  const { page } = await help(t, "report", "", { who: "beispiel-g" });
  await page.fill("Was stimmt nicht?", "Mit meinem Konto");
  await page.press("Senden");
  await page.see("Angemeldet finden Sie die Antwort auch unter «Meine Meldungen».");
  assert.equal(page.has("Auf diesem Gerät merken"), false);
  assert.equal(page.has("Dieser Browser merkt sich nichts"), false);
  assert.equal(localStorage.length, 0, "sonst läse es nach dem Abmelden die nächste Person");
  const real = HANDLERS.getSession;
  t.mock.method(HANDLERS, "getSession", (request) => {
    const answer = structuredClone(real(request));
    answer.member.notices = [{ kind: "ticket_answered", code: "NEUE22" }];
    return answer;
  });
  await openPage("meldungen", { files: FILES, stage: 1, who: "beispiel-g" });
  await openHelp();
  await page.see("1 neue Antwort");
});

/** Führt aus, was nur im echten Betrieb geschieht. In der Vorschau ist es immer das eigene Gerät. */
function forReal(run) {
  document.body.dataset.plattform = "";
  try {
    return run();
  } finally {
    document.body.dataset.plattform = "vorschau";
  }
}

test("auf einem fremden Gerät bleibt nur etwas liegen, wenn jemand den Haken selbst setzt", async (t) => {
  const { page } = await help(t);
  const [texts, sent] = [await textsOf("hilfe"), { code: "NEUE22", secret: "a".repeat(32), kind: "broken", due_at: "2027-06-08T10:00:00.000Z" }];
  const show = (ownDevice) => {
    localStorage.clear();
    document.querySelector("main").replaceChildren(
      ...forReal(() => {
        if (ownDevice === null)
          forgetSignIn(); // die Sitzung ist abgelaufen
        else rememberSignIn(ownDevice);
        return receipt(texts, sent);
      }).filter(Boolean),
    );
    closePanel();
    return page.fieldOf("Auf diesem Gerät merken");
  };
  t.after(() => forReal(() => forgetSignIn()));
  for (const ownDevice of [true, null]) {
    assert.equal(show(ownDevice).checked, true);
    assert.ok(localStorage.getItem("openahv.meldungen").includes("NEUE22"));
  }
  for (const ownDevice of [false, null]) {
    assert.equal(show(ownDevice).checked, false, "fremd bleibt es auch nach dem Ende der Sitzung");
    assert.equal(localStorage.length, 0);
  }
  await page.see("dass dieses Gerät nicht Ihnen gehört");
  await page.fill("Auf diesem Gerät merken", true);
  assert.ok(localStorage.getItem("openahv.meldungen").includes("NEUE22"), "wer es ausdrücklich will, darf");
});

test("wer sich abmeldet, lässt keinen angefangenen Text zurück. Läuft nur die Sitzung ab, bleibt er", async (t) => {
  const { page } = await help(t, "report", "");
  await page.fill("Was stimmt nicht?", "Noch nicht fertig");
  forReal(() => forgetSignIn());
  assert.ok(sessionStorage.getItem("openahv.entwuerfe").includes("Noch nicht fertig"));
  forReal(() => forgetSignIn({ signedOut: true }));
  assert.equal(sessionStorage.getItem("openahv.entwuerfe"), null);
});

/** In einem anderen Fenster hat sich die Person abgemeldet, und diese Seite erfährt es, zum Beispiel weil «Zurück» sie wieder holt. */
async function signedOutElsewhere() {
  // biome-ignore lint/suspicious/noDocumentCookie: So steht das Merkzeichen im Browser, solange jemand angemeldet ist
  document.cookie = "__Host-openahv-da=eigen.7f3k9a2m; Path=/; Secure";
  await session({ renew: true });
  // biome-ignore lint/suspicious/noDocumentCookie: und so nimmt es das andere Fenster weg
  document.cookie = "__Host-openahv-da=; Path=/; Secure; Max-Age=0";
  forReal(() => window.dispatchEvent(Object.assign(new window.Event("pageshow"), { persisted: true })));
}

test("nach dem Abmelden steht auch in einem anderen Fenster keine Meldung mehr da", async (t) => {
  const { page, panel } = await help(t, "report", "", { who: "beispiel-g" });
  await page.fill("Was stimmt nicht?", "Mein halber Text");
  await signedOutElsewhere();
  assert.equal(panel() === null, true, "das Fenster mit dem Text ist zu");
  await openHelp("report", "");
  await page.fill("Was stimmt nicht?", "Mit meinem Konto");
  await page.press("Senden");
  await page.see("Ihr Link zur Antwort");
  await signedOutElsewhere();
  assert.equal(panel() === null, true, "die Quittung mit dem Link auch");
  const mine = await openPage("meldung", { files: FILES, stage: 1, who: "beispiel-g", keep: true });
  await mine.see("Meldung ");
  assert.ok(document.querySelector("main").textContent.length > 100);
  await signedOutElsewhere();
  assert.equal(document.querySelector("[data-platz]").textContent, "");
  assert.equal(await mine.leaves(), "neu laden");
});

test("wer in einer Rückmeldung eigene Daten löschen will, kommt mit einem Klick zur Frist von 24 Stunden", async (t) => {
  const { page, sent } = await help(t, "feedback", "");
  await page.fill("Was möchten Sie uns sagen?", "Die neue Grafik gefällt mir.");
  assert.equal(page.has("Ihre eigenen Daten"), false);
  await page.fill("Was möchten Sie uns sagen?", "Bitte löschen Sie alle meine Daten.");
  await page.see("Dann schauen wir es innert 24 Stunden an.");
  await page.press("Ja, es geht um meine Daten");
  await page.see("Wir schauen das innert 24 Stunden an.");
  assert.equal(page.has("Ich möchte eine Antwort"), false, "die bekommt sie auf jeden Fall");
  await page.press("Doch nur eine Rückmeldung");
  await page.see("Eine Antwort bekommen Sie nicht.");
  await page.press("Ja, es geht um meine Daten");
  closePanel();
  await openHelp("feedback", "");
  await page.see("Das kommt zuerst dran");
  await page.press("Senden");
  await page.see("Danke");
  assert.deepEqual([sent().kind, sent().wants_reply, sent().body], ["data_request", true, "Bitte löschen Sie alle meine Daten."]);
});

test("der Eingang der Hilfe nennt alle Wege, und «Meine Meldungen» erst, wenn es welche geben kann", async (t) => {
  const { page, panel } = await help(t);
  await page.see("oder dem Team schreiben");
  for (const way of ["Etwas stimmt nicht", "Rückmeldung geben"]) await page.see(way);
  assert.equal(page.focus(), "Hilfe");
  assert.match(panel().querySelector(".h-pension a").href, /^https:\/\/www\.ahv-iv\.ch/);
  await page.press("Etwas stimmt nicht");
  await page.see("Was ist es?");
  await page.press("Zurück");
  await page.see("oder dem Team schreiben");
});

test("gibt es eine neue Antwort, steht es im Eingang der Hilfe", async (t) => {
  localStorage.setItem(
    "openahv.meldungen",
    JSON.stringify([{ code: "M4XR7N", secret: "beispiel-M4XR7N", kind: "feedback", at: "2027-05-20T09:00:00.000Z" }]),
  );
  const { page } = await help(t);
  await page.see("1 neue Antwort");
});

// ---- Meine Meldungen ------------------------------------------------------------------------------------------------------------------------

const keep = (...codes) =>
  localStorage.setItem(
    "openahv.meldungen",
    JSON.stringify(codes.map((code) => ({ code, secret: `beispiel-${code}`, kind: "feedback", at: "2027-05-20T09:00:00.000Z" }))),
  );
const openTicket = (code, options = {}) => openPage("meldung", { hash: `#${code}.beispiel-${code}`, files: FILES, stage: 1, ...options });

test("ohne Link und ohne gemerkte Meldung bietet die Seite an, dem Team zu schreiben", async () => {
  const page = await openPage("meldung", { files: FILES, stage: 1 });
  await page.see("Auf diesem Gerät ist keine Meldung gemerkt.");
  await page.press("Etwas stimmt nicht");
  await page.see("Was ist es?");
});

test("die Liste zeigt, was sich das Gerät gemerkt hat, auch was es nicht mehr gibt", async () => {
  keep("M4XR7N", "T8WK3C", "ZZZZZZ");
  const page = await openPage("meldung", { files: FILES, stage: 1 });
  await page.see("Meldung M4XR7N");
  await page.see("neue Antwort");
  await page.see("Diese Meldung gibt es nicht mehr.");
  await page.press("Meldung ZZZZZZ nicht mehr merken");
  await page.vanishes("ZZZZZZ");
  assert.equal(JSON.parse(localStorage.getItem("openahv.meldungen")).length, 2);
});

test("mit Konto stehen auch dessen Meldungen da, jede einmal", async () => {
  keep("M4XR7N", "T8WK3C");
  const page = await openPage("meldung", { who: "beispiel-g", files: FILES });
  await page.see("Meldung T8WK3C");
  assert.equal(page.text().split("Meldung M4XR7N").length, 2);
});

test("eine Meldung: Verlauf, Stand und Link zur Entwicklung, und «Team OpenAHV» statt eines Namens", async () => {
  const page = await openTicket("Y6DM5E");
  await page.see("bei der Entwicklung");
  await page.see("Team OpenAHV");
  await page.see("Eintrag 41 auf GitHub");
  assert.equal(document.querySelector("main h1").textContent, "Meldung Y6DM5E");
  assert.equal(document.querySelector(".h-remark a").getAttribute("href"), "https://github.com/beispiel/modell/issues/41");
  await page.press("Mitgeschickte Angaben");
  await page.see("Chrome 151 auf Android");
});

test("Adressen in unserer Antwort sind Links, was von aussen kommt, bleibt reiner Text", async (t) => {
  const real = HANDLERS.readTicket;
  t.mock.method(HANDLERS, "readTicket", (request) => {
    const ticket = real(request);
    const at = ticket.created_at;
    return {
      ...ticket,
      body: "Siehe https://boese.test/a",
      messages: [
        {
          author: "team",
          body: "Nachlesen: https://openahv.test/fragen#fonds. Oder javascript:alert(1) und «https://a.test/x?y=1».",
          created_at: at,
        },
        { author: "sender", body: "Und https://boese.test/b", created_at: at },
      ],
    };
  });
  const page = await openTicket("Y6DM5E");
  await page.see("Und https://boese.test/b");
  const links = [...document.querySelectorAll(".h-talk li:not(.h-remark) a")];
  assert.deepEqual(
    links.map((link) => [link.getAttribute("href"), link.textContent]),
    ["https://openahv.test/fragen#fonds", "https://a.test/x?y=1"].map((address) => [address, address]),
  );
});

test("die eigenen Meldungen stehen zuoberst, und eine geöffnete beginnt oben mit ihrem Titel", async () => {
  keep("Y6DM5E");
  const page = await openPage("meldung", { files: FILES, stage: 1 });
  await page.see("Meldung Y6DM5E");
  assert.deepEqual(
    [...document.querySelectorAll("main h2")].map((title) => title.textContent),
    ["Ihre Meldungen", "Dem Team schreiben"],
  );
  document.documentElement.scrollTop = 500;
  location.hash = "#Y6DM5E.beispiel-Y6DM5E";
  await page.see("Team OpenAHV");
  assert.equal(page.focus(), "Meldung Y6DM5E");
  assert.equal(document.documentElement.scrollTop, 0);
});

test("wer nicht mehr ins Konto kommt, findet den Weg auf der Seite, und die Art ist schon gewählt", async () => {
  const way = "Es geht um mein Konto oder meine Daten";
  const first = await openPage("meldung", { files: FILES, stage: 1 });
  await first.see("Dem Team schreiben");
  first.hides(way);
  const page = await openPage("meldung", { files: FILES, stage: 2 });
  const chosen = () => document.querySelector('.p-panel [name="kind"]:checked').value;
  await page.press("Etwas stimmt nicht");
  await page.fill("Was stimmt nicht?", "Die Zahl zum Fonds ist falsch.");
  closePanel();
  await page.press(way);
  await page.see("Was möchten Sie wissen oder ändern?");
  assert.equal(chosen(), "data_request");
  assert.equal(page.fieldOf("Was stimmt nicht?").value, "", "ein angefangener Text zu etwas anderem steht nicht darin");
  await page.fill("Was stimmt nicht?", "Mein Konto ist gesperrt.");
  closePanel();
  await openHelp();
  await page.press("Weiterschreiben");
  assert.deepEqual([chosen(), page.fieldOf("Was stimmt nicht?").value], ["data_request", "Mein Konto ist gesperrt."]);
  closePanel();
  await page.press("Etwas stimmt nicht");
  assert.deepEqual(
    [chosen(), page.fieldOf("Was stimmt nicht?").value],
    ["wrong_number", "Die Zahl zum Fonds ist falsch."],
    "und er geht nicht verloren",
  );
});

test("wer eine Meldung vergessen lässt, verliert den Weg zur Antwort, darum fragt die Seite nach", async () => {
  keep("Y6DM5E");
  const page = await openPage("meldung", { files: FILES, stage: 1 });
  await page.see("Meldung Y6DM5E");
  await page.press("Meldung Y6DM5E nicht mehr merken");
  await page.see("Ohne ihren Link kommen Sie danach nicht mehr zur Antwort.");
  await page.press("Abbrechen");
  assert.ok(localStorage.getItem("openahv.meldungen").includes("Y6DM5E"));
  await page.press("Meldung Y6DM5E nicht mehr merken");
  await page.press("Nicht mehr merken");
  await page.vanishes("Meldung Y6DM5E");
  assert.equal(localStorage.getItem("openahv.meldungen"), null);
});

test("eine begonnene Antwort steht nach dem Neuladen noch da", async () => {
  let page = await openTicket("N8SB6Q");
  await page.see("wir haben eine Frage");
  await page.fill("Ihre Antwort", "2035, mittlerer");
  page = await openTicket("N8SB6Q", { keep: true });
  await page.see("wir haben eine Frage");
  assert.equal(page.fieldOf("Ihre Antwort").value, "2035, mittlerer");
  await page.press("Senden");
  await page.says("Ihre Nachricht ist angekommen.");
  await page.see("Noch etwas dazu?");
  assert.equal(page.fieldOf("Noch etwas dazu?").value, "");
});

test("auf eine Frage des Teams antworten, und nach dem Abschluss nochmals schreiben", async (t) => {
  let page = await openTicket("N8SB6Q");
  await page.see("wir haben eine Frage");
  await page.fill("Ihre Antwort", "2035, mittlerer Verlauf");
  loseAnswer(t, "answerTicket");
  await page.press("Senden");
  await page.see("Ihr Text bleibt hier stehen");
  await page.press("Senden");
  await page.see("in Arbeit");
  assert.equal(page.text().split("2035, mittlerer Verlauf").length, 2, "sie steht nur einmal da");
  page = await openTicket("M4XR7N");
  await page.see("behoben");
  await page.see("Behoben in Version 2.0.0");
  await page.fill("Noch etwas dazu?", "Auf dem Handy steht noch das alte Wort.");
  await page.press("Senden");
  await page.see("in Arbeit");
  assert.equal(page.focus(), "Meldung M4XR7N");
});

test("löschen fragt nach, und danach ist sie weg", async (t) => {
  keep("T8WK3C");
  const page = await openTicket("T8WK3C");
  await page.press("Jetzt löschen");
  await page.see("Das lässt sich nicht rückgängig machen.");
  await page.press("Abbrechen");
  await page.see("Meldung");
  await page.press("Jetzt löschen");
  loseAnswer(t, "withdrawTicket");
  await page.press("Endgültig löschen");
  await page.says("Der Server antwortet");
  await page.press("Jetzt löschen");
  await page.press("Endgültig löschen");
  await page.says("Die Meldung ist gelöscht.");
  assert.equal(page.address(), "/meldung");
  assert.equal(localStorage.getItem("openahv.meldungen"), null);
});

test("ein falscher Link sagt nur, dass es die Meldung nicht gibt", async () => {
  const page = await openPage("meldung", { hash: "#M4XR7N.falscher-schluessel", files: FILES, stage: 1 });
  await page.see("Vielleicht fehlt ein Stück des Links.");
  page.hides("Prozent");
});

// ---- Was wurde daraus? ----------------------------------------------------------------------------------------------------------------------

test("die öffentliche Liste trennt Bekanntes von Erledigtem, filtert und zeigt nie den Text einer Meldung", async () => {
  const page = await openPage("meldungen", { files: FILES, stage: 1 });
  await page.see("Bekannt, noch nicht behoben");
  await page.see("Auf schmalen Bildschirmen überdeckt der Hinweis die Legende.");
  await page.see("Version 2.0.0, Meldung M4XR7N");
  page.hides("verwirrend"); // aus dem Text der Person
  await page.press("bewusst so");
  await page.vanishes("von 100 Franken");
  await page.see("mit den Ausgaben desselben Jahres");
  await page.press("alle");
  await page.see("von 100 Franken");
  await page.press("Etwas melden");
  await page.see("Was ist es?");
});

test("auf langsamer Leitung stehen Antwort und Liste da, bevor die grosse Datei mit den Titeln ankommt", async () => {
  const files = { ...FILES, stand: new Promise(() => {}) }; // die Suche beginnt mit dieser Datei
  let page = await openPage("meldungen", { files, stage: 1 });
  await page.see("Auf schmalen Bildschirmen überdeckt der Hinweis die Legende.");
  page = await openTicket("Y6DM5E", { files });
  await page.see("Es ist bei der Entwicklung.");
  await page.see("Eintrag 41 auf GitHub");
});
