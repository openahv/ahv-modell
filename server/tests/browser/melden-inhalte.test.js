// Einen Vorschlag, ein Profil oder einen Entwurf melden, und was das Team damit tut. Der Server ist nachgestellt, gleich.test.js hält ihn dem echten gleich.

import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { openPage, preview, until } from "../hilfe/seite.js";

const { HANDLERS } = await import("../../../web/static/js/plattform/attrappe.js");
const { call } = await import("../../../web/static/js/plattform/api.js");
const { closePanel } = await import("../../../web/static/js/plattform/bausteine.js");
Object.assign(globalThis, { innerWidth: 1280, innerHeight: 800 });
const { openHelp } = await import("../../../web/static/js/plattform/hilfe/fenster.js");

const FILES = {
  "plattform/modell": { version: "2.0.0", commit: "a".repeat(40), data_as_of: "2025-12-31" },
  seite: { repo_url: "https://github.com/beispiel/modell", quellcode_oeffentlich: true },
};
const LATER = { freshUntil: "2999-01-01T00:00:00.000Z" };
const VON_WEM = "Der betroffenen Person sagen wir von uns aus nicht, wer gemeldet hat.";
afterEach(() => {
  closePanel();
  localStorage.clear();
  sessionStorage.clear();
});

async function report(t, spot, more, options = {}) {
  const received = [];
  const real = HANDLERS.createTicket;
  t.mock.method(HANDLERS, "createTicket", (request) => {
    received.push(request.body);
    return real(request);
  });
  const page = await openPage("meldungen", { files: FILES, stage: 3, fresh: true, ...options });
  await openHelp("report", spot, more);
  await page.see("Was ist es?");
  const choices = () => [...document.querySelectorAll(".p-panel [name=kind]")].map(({ value }) => value);
  return { page, choices, sent: () => received.at(-1) };
}

test("einen Vorschlag melden: nichts ist vorgewählt, eine andere Meinung ist kein Grund, und die Stelle steht in Worten da", async (t) => {
  const { page, choices, sent } = await report(t, "vorschlag:K7M2QX/2");
  assert.deepEqual(choices(), ["wrong_number", "insult", "threat", "private_data", "identity", "rule", "unlawful"]);
  assert.equal(document.querySelector(".p-panel [name=kind]:checked") === null, true);
  await page.see("Eine andere Meinung ist kein Grund zum Melden.");
  await page.see("Vorschlag K7M2QX, Fassung 2");
  await page.fill("Was stimmt nicht?", "Der dritte Satz.");
  await page.press("Senden");
  await page.see("Bitte wählen Sie, was es ist.");
  assert.equal(sent(), undefined);
  page.fieldOf("Beleidigung oder Vorwurf").click();
  await page.see("innert zwei Arbeitstagen");
  await page.see(VON_WEM);
  await page.press("Senden");
  await page.see("Danke, das hilft.");
  page.hides("Code aus der Mail");
  const { client_key: _key, ...rest } = sent();
  assert.deepEqual(rest, {
    kind: "insult",
    subject: "vorschlag:K7M2QX/2",
    body: "Der dritte Satz.",
    context: { page: "meldungen" },
    wants_reply: true,
  });
});

test("zu einem Profil gehört keine falsche Zahl", async (t) => {
  const { page, choices } = await report(t, "person:beispielperson-g");
  assert.deepEqual(choices(), ["insult", "threat", "private_data", "identity", "rule", "unlawful"]);
  await page.see("Profil «beispielperson-g»");
});

test("eine Drohung mit Name und Adresse: Der Code bestätigt sie, ein falscher nicht", async (t) => {
  const { page, sent } = await report(t, "vorschlag:K7M2QX/2");
  page.fieldOf("Drohung").click();
  await page.see("rufen Sie zuerst die Polizei: 117");
  await page.see("Mit Name und bestätigter Mail-Adresse darf die Seite den Inhalt vorläufig verbergen");
  await page.fill("Was stimmt nicht?", "Im zweiten Absatz.");
  await page.fill("Ihr Name, freiwillig", "Beispielperson Z");
  await page.fill("Mail-Adresse, freiwillig", "person-z@beispiel.test");
  await page.press("Senden");
  await page.see("Ein Code ist unterwegs an Ihre Mail-Adresse.");
  assert.deepEqual([sent().reporter_name, sent().reply_email], ["Beispielperson Z", "person-z@beispiel.test"]);
  await page.fill("Code aus der Mail", "12");
  await page.press("Bestätigen");
  await page.see("Der Code hat sechs Ziffern.");
  await page.fill("Code aus der Mail", "000 000");
  await page.press("Bestätigen");
  await page.see("Dieser Code stimmt nicht.");
  await page.fill("Code aus der Mail", "123 456");
  await page.press("Bestätigen");
  await page.see("Danke, Ihre Mail-Adresse ist bestätigt.");
});

test("wechselt der Grund zu einer Zahl, geht der Name nicht mit", async (t) => {
  const { page, sent } = await report(t, "vorschlag:K7M2QX/2");
  page.fieldOf("Drohung").click();
  await page.fill("Ihr Name, freiwillig", "Beispielperson Z");
  page.fieldOf("Eine Zahl oder Aussage ist falsch").click();
  await page.fill("Was stimmt nicht?", "Die Zahl ist zu hoch.");
  await page.see("Version 2.0.0");
  await page.press("Senden");
  await page.see("Danke, das hilft.");
  assert.equal("reporter_name" in sent(), false);
});

test("ein Entwurf: Der geheime Link steht als eigene Zeile da, geht nur einmal mit und liegt nie im Browser", async (t) => {
  const { page, sent } = await report(t, "entwurf:Q5KB9T", { shareToken: "geheimer-link-des-entwurfs" });
  await page.see("Entwurf Q5KB9T, nur mit geheimem Link sichtbar");
  await page.see("Wir speichern den Link nicht.");
  page.fieldOf("Gegen das Gesetz").click();
  await page.fill("Was stimmt nicht?", "Der Text ist abgeschrieben.");
  assert.equal(JSON.stringify([{ ...localStorage }, { ...sessionStorage }]).includes("geheimer-link"), false);
  await page.press("Senden");
  await page.see("Danke, das hilft.");
  assert.equal(sent().share_token, "geheimer-link-des-entwurfs");
  assert.equal(JSON.stringify([{ ...localStorage }, { ...sessionStorage }]).includes("geheimer-link"), false);
  assert.equal(document.body.textContent.includes("geheimer-link"), false);
});

test("wer den Link entfernt, sendet ihn nicht", async (t) => {
  const { page, sent } = await report(t, "entwurf:Q5KB9T", { shareToken: "geheimer-link-des-entwurfs" });
  await page.see("Wir speichern den Link nicht.");
  await page.press("Geheimer Link entfernen");
  page.fieldOf("Gegen das Gesetz").click();
  await page.fill("Was stimmt nicht?", "Der Text ist abgeschrieben.");
  await page.press("Senden");
  await page.see("Danke, das hilft.");
  assert.equal("share_token" in sent(), false);
});

// ---- Beim Team ------------------------------------------------------------------------------------------------------------------------------

let last = 0;
/** Jemand meldet, dann öffnet das Team den Fall. */
async function caseOf(kind, subject, { count = 1 } = {}) {
  await openPage("verwaltung", { who: "", stage: 3, fresh: true, files: FILES });
  const before = await call("GET", "/public/documents/K7M2QX"); // so sehen es alle, bevor jemand meldet
  let first = null;
  for (let index = 0; index < count; index += 1) {
    last += 1;
    const body = { client_key: `schluessel-inhalt-melden-${last}`, kind, subject, body: `Bitte anschauen, Nummer ${index}.`, context: {} };
    const sent = await call("POST", "/tickets", body);
    first ??= sent;
  }
  preview.be("beispiel-team", LATER);
  const page = await openPage("verwaltung", { stage: 3, files: FILES, hash: `#eingang/${first.code}`, keep: true });
  await page.see("Worum es geht");
  return { page, code: first.code, before };
}
const stateOf = async (code) => (await call("GET", `/public/documents/${code}`)).state;
const ticket = async (code) => (await call("GET", `/admin/tickets/${code}`)).details;

test("hundert Meldungen sind ein Fall, der Vorschlag bleibt sichtbar, und die Zahl steht nur beim Team", async () => {
  const { page, code, before } = await caseOf("insult", "vorschlag:K7M2QX/2", { count: 100 });
  await page.see("100 Meldungen");
  assert.equal((await call("GET", "/admin/inbox")).items.filter(({ ref }) => ref === code).length, 1);
  assert.equal(before.state, "public");
  assert.deepEqual(await call("GET", "/public/documents/K7M2QX"), before, "öffentlich ist nichts anders");
});

test("verbergen: Regel vorgewählt, Satz an beide, und danach ist der Fall zu", async () => {
  const { page, code } = await caseOf("insult", "vorschlag:K7M2QX/2");
  await page.see("Kopie aus dem Augenblick der Meldung");
  await page.press("Verbergen");
  await page.see("Alle erschienenen Fassungen und der geheime Link sind sofort zu.");
  assert.equal(page.fieldOf("Beleidigungen, Drohungen und Vorwürfe").checked, true);
  await page.press("Verbergen");
  await page.see("Bitte schreiben Sie der Person, worum es geht.");
  assert.equal(await stateOf("K7M2QX"), "public", "Halbes geht nicht hinaus");
  await page.fill("Satz an die Person", "Der dritte Satz beschimpft jemanden.");
  await page.press("Verbergen");
  await page.says("Erledigt:");
  assert.equal(await stateOf("K7M2QX"), "hidden");
  const { state, result, reports } = await ticket(code);
  assert.deepEqual([state, result], ["closed", "hidden"]);
  assert.match(reports[0].messages.at(-1).body, /geprüft und verborgen/);
});

test("«Bleibt sichtbar» verlangt einen Grund, und der Vorschlag bleibt, wie er ist", async () => {
  const { page, code } = await caseOf("rule", "vorschlag:K7M2QX/2");
  await page.press("Bleibt sichtbar");
  await page.see("Antwort");
  const words = page.fieldOf("Antwort");
  assert.match(words.value, /Sie bleibt sichtbar\. Der Grund: \[Grund\]/);
  words.value = words.value.replace("[Grund]", "Es ist harte Kritik an einer Sache");
  words.dispatchEvent(new Event("input", { bubbles: true }));
  await page.press("Senden");
  await page.says("Erledigt:");
  assert.equal((await ticket(code)).result, "kept");
  assert.equal(await stateOf("K7M2QX"), "public");
});

test("hat es inzwischen jemand anderes verborgen, schliesst derselbe Klick nur noch die Meldung", async () => {
  const { page, code } = await caseOf("insult", "vorschlag:K7M2QX/2");
  await page.press("Verbergen");
  await page.fill("Satz an die Person", "Ein Satz.");
  await call("POST", "/admin/editions/K7M2QX/2", { decision: "hide", rule: "respekt", reason: "Schneller." });
  await page.press("Verbergen");
  await page.says("Erledigt:");
  assert.equal((await ticket(code)).result, "hidden");
});

test("ein Profil verbergen", async () => {
  const { page, code } = await caseOf("identity", "person:beispielperson-g");
  await page.see("Beispielperson G");
  await page.press("Verbergen");
  await page.see("Das Profil ist sofort zu, die Vorschläge der Person bleiben.");
  assert.equal(page.fieldOf("Täuschung").checked, true);
  await page.fill("Satz an die Person", "Wir konnten nicht prüfen, wer Sie sind.");
  await page.press("Verbergen");
  await page.says("Erledigt:");
  assert.equal((await call("GET", "/admin/people/beispiel-g")).details.hidden, true);
  assert.equal((await ticket(code)).target.state, "hidden");
});

test("was vorläufig zu ist, sagt es zuoberst und verlangt einen Entscheid", async (t) => {
  const real = HANDLERS.getTicketCase;
  t.mock.method(HANDLERS, "getTicketCase", (request) => {
    const one = structuredClone(real(request));
    if (one.details.target) Object.assign(one.details.target, { state: "hidden", paused: true });
    return one;
  });
  const { page } = await caseOf("threat", "vorschlag:K7M2QX/2");
  await page.see("vorläufig verborgen");
  await page.see("Bitte entscheiden Sie jetzt.");
  await page.see("Bleibt sichtbar");
});

// ---- Einspruch ------------------------------------------------------------------------------------------------------------------------------

const HIDE = { decision: "hide", rule: "taeuschung", reason: "Die Quelle fehlt." };
/** Der eigene Vorschlag ist verborgen, und die Person schreibt einen Einspruch. */
async function objection() {
  await openPage("meldungen", { files: FILES, stage: 3, fresh: true });
  preview.be("beispiel-team-2", LATER);
  await call("POST", "/admin/editions/K7M2QX/2", HIDE);
  preview.be("beispiel-a", LATER);
  const page = await openPage("meldungen", { files: FILES, stage: 3, keep: true });
  await openHelp("appeal", "vorschlag:K7M2QX/2");
  return page;
}
async function openObjection(who) {
  preview.be(who, LATER);
  const { ref } = (await call("GET", "/admin/inbox")).items.find(({ details }) => details.kind === "appeal");
  const page = await openPage("verwaltung", { stage: 3, files: FILES, hash: `#eingang/${ref}`, keep: true });
  await page.see("Worum es geht");
  return { page, code: ref };
}

test("Einspruch: Das Konto geht immer mit, eine andere Person heisst ihn gut, und der Vorschlag ist wieder da", async () => {
  const page = await objection();
  await page.see("Eine andere Person im Team entscheidet");
  await page.see("Ihr Konto");
  assert.equal(document.querySelectorAll(".p-panel .h-attached button").length, 0, "nichts davon lässt sich weglassen");
  await page.fill("Warum sind Sie nicht einverstanden?", "Die Quelle steht in der Fussnote.");
  await page.press("Senden");
  await page.see("Danke, das hilft.");
  closePanel();

  const first = await openObjection("beispiel-team-2");
  await first.page.see("Über den Einspruch entscheidet eine andere Person im Team.");
  first.page.hides("Einspruch gutheissen");
  const { page: desk, code } = await openObjection("beispiel-team");
  await desk.see("Entschieden nach der Regel: Täuschung");
  await desk.see("Die Quelle fehlt.");
  desk.hides("Zu anderem Fall");
  await desk.press("Einspruch gutheissen");
  await desk.see("sofort wieder zu sehen");
  await desk.press("Einspruch gutheissen");
  await desk.says("Erledigt:");
  assert.equal(await stateOf("K7M2QX"), "public");
  assert.equal((await ticket(code)).result, "fixed");
});

test("bleibt der Entscheid, braucht es einen Grund, und die Person liest «der Entscheid bleibt»", async () => {
  const page = await objection();
  await page.fill("Warum sind Sie nicht einverstanden?", "Ich sehe es anders.");
  await page.press("Senden");
  await page.see("Danke, das hilft.");
  closePanel();
  const { page: desk, code } = await openObjection("beispiel-team");
  await desk.press("Entscheid bleibt");
  const words = desk.fieldOf("Antwort");
  words.value = words.value.replace("[Grund]", "Die Fussnote nennt keine Quelle");
  words.dispatchEvent(new Event("input", { bubbles: true }));
  await desk.press("Senden und weiter");
  await desk.says("Erledigt:");
  assert.equal(await stateOf("K7M2QX"), "hidden");
  preview.be("beispiel-a", LATER);
  const mine = await openPage("meldung", { stage: 3, files: FILES, hash: `#${code}`, keep: true });
  await mine.see("der Entscheid bleibt");
});

test("ohne Entscheid gibt es keinen Einspruch, und die Seite sagt es", async () => {
  await openPage("meldungen", { files: FILES, stage: 3, fresh: true });
  preview.be("beispiel-a", LATER);
  const page = await openPage("meldungen", { files: FILES, stage: 3, keep: true });
  await openHelp("appeal", "vorschlag:K7M2QX/2");
  await page.fill("Warum sind Sie nicht einverstanden?", "Einfach so.");
  await page.see("Ihr Konto");
  await page.press("Senden");
  await page.see("Hier gibt es keinen Entscheid, gegen den Sie Einspruch erheben können.");
  assert.equal(page.fieldOf("Warum sind Sie nicht einverstanden?").value, "Einfach so.");
});

test("Einspruch zum eigenen Profil: «Ihr Profil», und es steht da, dass es das Konto braucht", async () => {
  await openPage("meldungen", { files: FILES, stage: 3, fresh: true });
  preview.be("beispiel-team-2", LATER);
  await call("POST", "/admin/people/beispiel-g", { decision: "hide", rule: "werbung", reason: "Bitte ohne Werbung für das Buch." });
  preview.be("beispiel-g", LATER);
  const page = await openPage("meldungen", { files: FILES, stage: 3, keep: true });
  await openHelp("appeal", "person");
  await page.see("Ihr Profil");
  await page.see("Einen Einspruch senden Sie immer mit Ihrem Konto.");
  page.hides("Ein Konto braucht es nicht.");
  await page.fill("Warum sind Sie nicht einverstanden?", "Das Buch ist weg.");
  await page.press("Senden");
  await page.see("Danke, das hilft.");
  closePanel();
  const { page: desk } = await openObjection("beispiel-team");
  await desk.see("Profil einer Person");
  await desk.see("Bitte ohne Werbung für das Buch.");
});

test("Einspruch gegen eine Sperre: Die Stelle heisst so, und wer ihn gutheisst, hebt die Sperre mit demselben Knopf auf", async () => {
  await openPage("meldungen", { files: FILES, stage: 3, fresh: true });
  preview.be("beispiel-team-2", LATER);
  await call("POST", "/admin/people/beispiel-g", { decision: "block", reason: "Mehrere Drohungen." });
  preview.be("beispiel-g", LATER);
  const page = await openPage("konto", { files: FILES, stage: 3, keep: true });
  await page.press("Einspruch erheben"); // der Knopf auf «Konto und Sicherheit», denn mehr sieht ein gesperrtes Konto nicht
  await page.see("Einen Einspruch senden Sie immer mit Ihrem Konto.");
  assert.ok(document.querySelector(".p-panel .h-attached").textContent.includes("Sperre Ihres Kontos"));
  await page.fill("Warum sind Sie nicht einverstanden?", "Das war nicht ich.");
  await page.press("Senden");
  await page.see("Danke, das hilft.");
  closePanel();
  const { page: desk, code } = await openObjection("beispiel-team");
  await desk.see("Sperre eines Kontos");
  await desk.see("gesperrt");
  await desk.see("Mehrere Drohungen.");
  await desk.press("Einspruch gutheissen");
  await desk.see("War es gestohlen, rufen Sie die Person zuerst an.");
  await desk.press("Einspruch gutheissen");
  await desk.says("Erledigt:");
  assert.equal((await ticket(code)).result, "fixed");
  assert.equal((await call("GET", "/admin/people/beispiel-g")).details.status, "active");
});

// ---- Entwurf hinter einem geheimen Link ---------------------------------------------------------------------------------------------------------

/** Beispielperson G teilt einen Entwurf, und jemand meldet ihn mit dem gültigen Link. */
async function reportedDraft(kind = "private_data") {
  await openPage("meldungen", { files: FILES, stage: 3, fresh: true });
  preview.be("beispiel-g", LATER);
  const { id, code } = (await call("GET", "/documents")).items.find((one) => one.code === "Q5KB9T");
  const { share_token: token } = await call("PUT", `/documents/${id}/share`, { on: true });
  preview.be("", LATER);
  const body = {
    client_key: `schluessel-entwurf-${kind}-0001`,
    kind,
    subject: `entwurf:${code}`,
    share_token: token,
    body: "Hier steht meine Adresse.",
    context: {},
  };
  const sent = await call("POST", "/tickets", body);
  preview.be("beispiel-team", LATER);
  const desk = await openPage("verwaltung", { stage: 3, files: FILES, hash: `#eingang/${sent.code}`, keep: true });
  await desk.see("Worum es geht");
  return { desk, id, code, token, ticketCode: sent.code };
}

test("Entwurf: Im Fall steht, von wem er ist, und das Team schaltet den Link mit Regel und Satz ab", async () => {
  const { desk, code, ticketCode } = await reportedDraft();
  await desk.see(`Entwurf ${code}`);
  await desk.see("Link ist an");
  await desk.see("Er ist von Beispielperson G");
  await desk.see("Den Entwurf sieht das Team nicht");
  desk.hides("Verbergen");
  await desk.press("Link abschalten");
  await desk.see("Ihren Entwurf behält sie.");
  await desk.press("Link abschalten");
  await desk.see("Bitte schreiben Sie der Person, worum es geht.");
  await desk.fill("Satz an die Person", "Auf Folie zwei steht eine Adresse.");
  await desk.press("Link abschalten");
  await desk.says("Erledigt:");
  assert.equal((await ticket(ticketCode)).result, "hidden");
  assert.equal(
    (await call("GET", "/admin/log")).items.some(({ action, object }) => action === "draft.close" && object === `entwurf:${code}`),
    true,
  );
});

test("ist der Link abgeschaltet, lässt ihn das Team in derselben Meldung wieder zu", async () => {
  const { desk, code, ticketCode } = await reportedDraft();
  await desk.press("Link abschalten");
  await desk.fill("Satz an die Person", "Auf Folie zwei steht eine Adresse.");
  await desk.press("Link abschalten");
  await desk.says("Erledigt:");
  await until(() => !location.hash.includes(ticketCode), "Der nächste Fall öffnet sich nicht");
  const again = await openPage("verwaltung", { stage: 3, files: FILES, hash: `#eingang/${ticketCode}`, keep: true });
  await again.see("Link abgeschaltet");
  await again.press("Link wieder zulassen");
  await again.says("Der Link ist wieder zugelassen.");
  await again.see("Link ist an");
  again.hides("Link wieder zulassen");
  assert.equal((await call("GET", "/admin/log")).items[0].object, `entwurf:${code}`);
});

test("Einspruch gegen den abgeschalteten Link: Gutheissen lässt ihn im selben Schritt wieder zu", async () => {
  const { code } = await reportedDraft();
  preview.be("beispiel-team-2", LATER);
  await call("POST", `/admin/drafts/${code}`, { decision: "hide", rule: "privat", reason: "Eine Adresse steht da." });
  preview.be("beispiel-g", LATER);
  const page = await openPage("meldungen", { files: FILES, stage: 3, keep: true });
  await openHelp("appeal", `entwurf:${code}`);
  await page.see(`Entwurf ${code}`);
  await page.fill("Warum sind Sie nicht einverstanden?", "Es ist die Adresse unserer Stelle.");
  await page.press("Senden");
  await page.see("Danke, das hilft.");
  closePanel();
  const { page: desk, code: ticketCode } = await openObjection("beispiel-team");
  await desk.see("Eine Adresse steht da.");
  desk.hides("Link wieder zulassen");
  await desk.press("Einspruch gutheissen");
  await desk.see("Der geheime Link geht danach sofort wieder.");
  await desk.press("Einspruch gutheissen");
  await desk.says("Erledigt:");
  assert.equal((await ticket(ticketCode)).result, "fixed");
  assert.equal((await ticket(ticketCode)).target.state, "public");
});

const reopen = (code) => openPage("verwaltung", { stage: 3, files: FILES, hash: `#eingang/${code}`, keep: true });

test("Entwurf im Papierkorb: Der Fall sagt es, und das Team schaltet den Link trotzdem ab", async () => {
  const { id, ticketCode } = await reportedDraft();
  preview.be("beispiel-g", LATER);
  await call("DELETE", `/documents/${id}`);
  preview.be("beispiel-team", LATER);
  const desk = await reopen(ticketCode);
  await desk.see("Der Entwurf liegt im Papierkorb.");
  desk.hides("Bleibt sichtbar");
  await desk.press("Link abschalten");
  await desk.fill("Satz an die Person", "Auf Folie zwei steht eine Adresse.");
  await desk.press("Link abschalten");
  await desk.says("Erledigt:");
  assert.equal((await ticket(ticketCode)).result, "hidden");
  preview.be("beispiel-g", LATER);
  await call("POST", `/documents/${id}/restore`);
  await assert.rejects(call("PUT", `/documents/${id}/share`, { on: true }), { code: "conflict" });
});

test("ist der gemeldete Vorschlag gelöscht, steht es im Fall, und er endet weder «verborgen» noch «bleibt sichtbar»", async () => {
  await openPage("meldungen", { files: FILES, stage: 3, fresh: true });
  const report = {
    client_key: "schluessel-geloescht-0001",
    kind: "private_data",
    subject: "vorschlag:Q5KB9T/1",
    body: "Meine Adresse.",
    context: {},
  };
  preview.be("", LATER);
  const { code } = await call("POST", "/tickets", report);
  preview.be("beispiel-g", LATER);
  const { id } = (await call("GET", "/documents")).items.find((one) => one.code === "Q5KB9T");
  await call("DELETE", `/documents/${id}`);
  preview.be("beispiel-team", LATER);
  const desk = await reopen(code);
  await desk.see("Das Gemeldete ist endgültig gelöscht.");
  await desk.see("Kopie aus dem Augenblick der Meldung");
  for (const word of ["Verbergen", "Bleibt sichtbar"]) desk.hides(word);
  await desk.press("Antworten");
  const offered = [...desk.fieldOf("Danach").options].map((option) => option.value);
  assert.deepEqual(offered, ["no_action", "ask", "open"]);
});

test("zurückgezogen bleibt lesbar: Der Fall sagt es, und verbergen geht weiter", async () => {
  await openPage("meldungen", { files: FILES, stage: 3, fresh: true });
  const report = { client_key: "schluessel-zurueck-0001", kind: "private_data", subject: "vorschlag:Q5KB9T/1", body: "Meine Adresse.", context: {} };
  preview.be("", LATER);
  const { code } = await call("POST", "/tickets", report);
  preview.be("beispiel-g", LATER);
  const { id } = (await call("GET", "/documents")).items.find((one) => one.code === "Q5KB9T");
  await call("POST", `/documents/${id}/editions/1/withdraw`, { what: "published" });
  preview.be("beispiel-team", LATER);
  const desk = await reopen(code);
  await desk.see("Mit einem Vermerk bleibt es trotzdem für alle lesbar");
  await desk.press("Verbergen");
  await desk.fill("Satz an die Person", "Auf Seite zwei steht eine Adresse.");
  await desk.press("Verbergen");
  await desk.says("Erledigt:");
  assert.deepEqual([(await ticket(code)).result, (await ticket(code)).target.state], ["hidden", "hidden"]);
});
