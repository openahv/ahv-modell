// «Veröffentlichen» und «Wer kann das lesen?», mit dem nachgestellten Server: die Seite /veroeffentlichen, wie eine Person sie bedient.

import assert from "node:assert/strict";
import { test } from "node:test";
import { loseAnswer, openPage, preview, refuse, textsOf, until } from "../hilfe/seite.js";

const { HANDLERS } = await import("../../../web/static/js/plattform/attrappe.js");
const { call } = await import("../../../web/static/js/plattform/api.js");

const WORDS = textsOf("einreichen");
const KONTEN = textsOf("konten");
const FILES = { "recht/regler": { levers: { retirement_age_men: { label: "Referenzalter der Männer (Jahre)" } } } };
const OWN = "#Q5KB9T";
const CONSENT = KONTEN["einwilligung.publish"];

const mine = async (code = "Q5KB9T") => {
  const { items } = await call("GET", "/documents");
  return call("GET", `/documents/${items.find((entry) => entry.code === code).id}`);
};
/** Ändert den Entwurf, wie es ein anderes Fenster täte. */
async function save(change, code = "Q5KB9T") {
  const doc = await mine(code);
  change(doc);
  await call("PUT", `/documents/${doc.id}`, { title: doc.title, draft: doc.draft, revision: doc.revision });
}
const open = (options = {}) => openPage("veroeffentlichen", { who: "beispiel-g", hash: OWN, files: FILES, ...options });
/** Öffnet die Seite, nachdem der Entwurf geändert ist. */
async function changed(change, options = {}) {
  await open(options);
  await save(change, options.code);
  return open({ ...options, keep: true });
}
const newTitle = (doc) => {
  doc.title = "Neuer Titel";
};
const newText = (doc) => {
  doc.draft.steps[0].why = "Anders begründet.";
};
/** Alles ausfüllen, was nötig ist. */
async function fill(page, { news = "Mehr erklärt." } = {}) {
  if (news !== null) await page.fill("Was ist neu?", news);
  await page.fill(CONSENT, true);
  await page.fill(WORDS["ja.lizenz"], true);
}
const editions = async (code) => (await mine(code)).editions;
/** Die Antwort des Servers zum Dokument, abgeändert. */
const tweak = (t, change) => {
  const real = HANDLERS.getDocument;
  t.mock.method(HANDLERS, "getDocument", (request) => change(structuredClone(real(request))));
};

test("die Seite zeigt Stand, Formular und frühere Fassungen, nichts ist angekreuzt", async () => {
  const page = await open();
  await page.see("Alle können Ihren Vorschlag lesen, seit");
  await page.see("So sehen es andere");
  await page.see("Fassung 1: Öffentlich,");
  await page.see(CONSENT);
  await page.see(KONTEN["einwilligung.publish_mehr"]);
  await page.see("Was ist neu?");
  assert.ok(!page.fieldOf(CONSENT).checked && !page.fieldOf(WORDS["ja.lizenz"]).checked);
});

test("nur der Text ist neu: Die Fassung erscheint sofort", async () => {
  const page = await changed(newText);
  await page.see("Die neue Fassung erscheint sofort.");
  await fill(page);
  await page.press("Veröffentlichen");
  await page.see("Fassung 2 ist erschienen.");
  await page.see("Fassung 2: Öffentlich,");
  assert.equal((await editions())[0].change_note, "Mehr erklärt.");
  assert.equal((await editions())[0].state, "public");
});

test("ein neuer Titel wartet, mit Grund und Frist, und die alte Fassung bleibt öffentlich", async () => {
  const page = await changed(newTitle);
  await page.see("Die Fassung erscheint nicht sofort.");
  await page.see(WORDS["weil.title"]);
  await page.see("Sie bekommen bis");
  await fill(page);
  await page.press("Einreichen");
  await page.see("Fassung 2 wartet auf das Team. Bis dahin bleibt die bisherige Fassung öffentlich.");
  await page.see("Die wartende Fassung sehen nur Sie und das Team.");
  await page.see("Fassung 2: Wartet auf das Team,");
});

test("ein neuer Vorschlag wartet, ohne das Feld «Was ist neu?»", async () => {
  const page = await changed(
    (doc) => {
      doc.draft.summary = "Eine erste Idee.";
    },
    { hash: "#M4XQ8T", code: "M4XQ8T" },
  );
  await page.see(WORDS["weil.new"]);
  await page.see("Nur Sie können das lesen.");
  await page.see("Das Ziel fehlt.");
  await page.see("Es ist keine Massnahme beschrieben.");
  await page.see(WORDS["leer.einwand"]);
  assert.ok(!page.has("Was ist neu?"));
  assert.equal(page.fieldOf("Zusammenfassung").value, "Eine erste Idee.");
  await fill(page, { news: null });
  await page.press("Einreichen");
  await page.see("Fassung 1 wartet auf das Team. Bis dahin ist sie nicht öffentlich.");
  await page.see("Sie und das Team können das lesen.");
});

test("jeder Grund zum Warten hat einen Satz", async (t) => {
  const all = ["new", "title", "person", "numbers", "after_decision", "open_report"];
  tweak(t, (doc) => ({ ...doc, next_edition: { waits: true, because: all, answer_by: "2027-06-05T08:00:00.000Z" } }));
  const page = await open();
  for (const reason of all) await page.see(WORDS[`weil.${reason}`]);
});

test("Platz in der Reihe, und eine wartende Fassung verliert ihn", async (t) => {
  tweak(t, (doc) => ({
    ...doc,
    editions: [{ ...doc.editions[0], number: 2, state: "waiting", published_at: null, answer_by: null, place: 4 }, ...doc.editions],
    next_edition: { waits: true, because: ["new"], answer_by: null, place: 4 },
  }));
  const page = await open();
  await page.see("Vor Ihnen warten noch 3 neue Personen.");
  await page.see("Fassung 2 wartet schon. Die neue ersetzt sie. Dabei verlieren Sie Ihren Platz in der Reihe.");
  page.hides("Sie bekommen bis");
});

test("fehlende Häkchen und Texte halten auf, mit dem Satz beim Feld", async () => {
  const page = await changed(newText);
  await page.press("Veröffentlichen");
  await page.see(WORDS["worte.neu_fehlt"]);
  assert.ok(page.isWrong("Was ist neu?"));
  await page.fill("Was ist neu?", "Mehr erklärt.");
  await page.press("Veröffentlichen");
  await page.see("Dafür braucht es Ihr ausdrückliches Ja.");
  await page.fill(CONSENT, true);
  await page.press("Veröffentlichen");
  await page.see(WORDS["ja.lizenz_fehlt"]);
  assert.equal((await editions()).length, 1);
});

test("ohne beantwortete Interessen lässt sich nicht einreichen", async (t) => {
  const real = HANDLERS.getProfile;
  t.mock.method(HANDLERS, "getProfile", (request) => ({ ...real(request), interests: null }));
  const page = await open();
  await page.see(WORDS["wer.offen"]);
  await page.see("Unter Konto ändern");
  assert.ok(![...document.querySelectorAll("button[type=submit]")].length);
});

test("sagt der Server, die Interessen fehlen, steht es mit dem Link da", async (t) => {
  const page = await changed(newText);
  await fill(page);
  refuse(t, "submitEdition", "interests_missing", { field: "interests" });
  await page.press("Veröffentlichen");
  await page.see("Bitte beantworten Sie zuerst die Frage zu Ihren Interessenbindungen. Unter Konto ändern");
});

test("für eine Organisation: nichts ist vorgewählt, und gesendet wird die Wahl", async () => {
  const page = await changed(newText, { who: "beispiel-e", hash: "#T3JQ7M", code: "T3JQ7M" });
  await page.see("für Beispiel-Verband");
  await page.see(WORDS["wer.organisation_satz"]);
  const [self, org] = [page.fieldOf("in eigenem Namen"), page.fieldOf("für Beispiel-Verband")];
  assert.ok(!self.checked && !org.checked);
  await fill(page);
  await page.press("Veröffentlichen");
  await page.see(WORDS["wer.waehlen"]);
  org.click();
  let sent = null;
  const real = HANDLERS.submitEdition;
  HANDLERS.submitEdition = (request) => {
    sent = request.body;
    return real(request);
  };
  try {
    await page.press("Veröffentlichen");
    await until(() => sent, "nichts gesendet");
  } finally {
    HANDLERS.submitEdition = real;
  }
  assert.equal(sent.on_behalf, true);
  assert.equal(sent.consent.text_version, KONTEN["einwilligung.publish_fassung"]);
  assert.equal(sent.license, "CC-BY-4.0");
});

test("ohne Organisation gibt es keine Wahl", async () => {
  const page = await open();
  await page.see("Sie sprechen in eigenem Namen.");
  assert.ok(!page.has("in eigenem Namen"));
});

test("die Antwort geht verloren: nochmals senden gibt keine zweite wartende Fassung", async (t) => {
  const page = await changed(newTitle);
  await fill(page);
  const calls = loseAnswer(t, "submitEdition");
  await page.press("Einreichen");
  await page.see("Der Server antwortet gerade nicht.");
  await page.press("Einreichen");
  await page.see("wartet auf das Team.");
  assert.equal(calls(), 2);
  assert.equal((await editions()).filter(({ state }) => state === "waiting").length, 1);
});

test("ein anderes Fenster hat gespeichert: Die Eingaben bleiben, neu laden und nochmals", async () => {
  const page = await changed(newText);
  await page.fill("Zusammenfassung", "Meine eigenen Worte.");
  await fill(page);
  await save(newTitle);
  await page.press("Veröffentlichen");
  await page.see(WORDS["fehler.geaendert"]);
  await page.press("Neu laden");
  await page.see(WORDS["weil.title"]);
  await page.see("Neuer Titel");
  assert.equal(page.fieldOf("Zusammenfassung").value, "Meine eigenen Worte.");
  assert.equal(page.fieldOf("Was ist neu?").value, "Mehr erklärt.");
  assert.ok(page.fieldOf(CONSENT).checked);
  await page.press("Einreichen");
  await page.see("Fassung 2 wartet auf das Team.");
});

test("Fehler am Entwurf nennen den Regler und führen an den Arbeitsplatz", async (t) => {
  const page = await changed(newText);
  await fill(page);
  refuse(t, "submitEdition", "invalid", { field: "draft.settings.retirement_age_men" });
  await page.press("Veröffentlichen");
  await page.see("Es liegt am Regler «Referenzalter der Männer».");
  refuse(t, "submitEdition", "invalid", { field: "draft.steps.0.title" });
  await page.press("Veröffentlichen");
  await page.see(`${WORDS["fehler.entwurf"]} Zum Arbeitsplatz`);
  refuse(t, "submitEdition", "invalid", { field: "title" });
  await page.press("Veröffentlichen");
  await page.see(WORDS["fehler.titel"]);
});

test("zu viele und Pause stehen über dem Knopf", async (t) => {
  const page = await changed(newText);
  await fill(page);
  refuse(t, "submitEdition", "too_many", { retryAfter: 120 });
  await page.press("Veröffentlichen");
  await page.see("Es geht in 2 Minuten weiter.");
  refuse(t, "submitEdition", "paused");
  await page.press("Veröffentlichen");
  await page.see("Dieser Teil der Seite macht gerade Pause.");
});

test("wartende Fassung zurücknehmen, mit Rückfrage", async () => {
  const page = await changed(newTitle);
  await fill(page);
  await page.press("Einreichen");
  await page.see("Fassung 2: Wartet auf das Team,");
  await page.press("Fassung 2 zurücknehmen");
  await page.see(WORDS["fassung.nehmen_text"]);
  await page.press("Abbrechen");
  assert.equal((await editions())[0].state, "waiting");
  await page.press("Fassung 2 zurücknehmen");
  await page.press("Zurücknehmen");
  await page.see("Fassung 2: Zurückgenommen, nie erschienen,");
  assert.deepEqual(
    (await editions()).map(({ state }) => state),
    ["withdrawn", "public"],
  );
  // das Formular steht wieder da, ohne Häkchen
  await page.see(CONSENT);
  assert.ok(!page.fieldOf(CONSENT).checked);
});

test("altes Fenster: Hat das Team inzwischen freigegeben, zieht «zurücknehmen» nichts zurück und sagt es", async (t) => {
  const page = await changed(newTitle);
  await fill(page);
  await page.press("Einreichen");
  await page.see("Fassung 2: Wartet auf das Team,");
  refuse(t, "withdrawEdition", "conflict"); // so antwortet der Server dann
  await page.press("Fassung 2 zurücknehmen");
  await page.press("Zurücknehmen");
  await page.see(WORDS["fassung.veraltet"]);
  assert.ok((await editions()).every(({ state }) => state !== "withdrawn"));
});

test("Erschienenes zurückziehen: Die Rückfrage sagt, was es bedeutet", async () => {
  const page = await open();
  await page.press("Vorschlag zurückziehen");
  await page.see(WORDS["ziehen.text"]);
  await page.press("Zurückziehen");
  await page.see("Fassung 1: Zurückgezogen,");
  await page.see(WORDS["liest.zurueckgezogen"]);
  assert.equal((await editions())[0].state, "withdrawn");
});

test("abgelehnt: Grund, Regel und Frist für den Einspruch", async (t) => {
  tweak(t, (doc) => ({
    ...doc,
    editions: [
      {
        ...doc.editions[0],
        state: "rejected",
        published_at: null,
        ended_at: "2027-05-01T08:00:00.000Z",
        reason: "Ein Satz fehlt.",
        reason_code: "interessen",
        can_object_until: "2027-11-01T08:00:00.000Z",
      },
    ],
  }));
  const page = await open();
  await page.see("Grund: Ein Satz fehlt.");
  await page.see("Einspruch ist bis");
  assert.ok(document.querySelector('a[href="/regeln#interessen"]'));
  assert.ok(![...document.querySelectorAll("button")].some((node) => node.textContent.includes("zurück")));
});

test("geheimer Link: ein, erneuern mit Rückfrage, aus", async () => {
  const page = await open();
  await page.see(WORDS["link.notizen"]);
  await page.press("Geheimen Link erstellen");
  await page.see("Den neusten Entwurf sieht auch, wer den geheimen Link hat.");
  const address = () => page.fieldOf("Geheimer Link").value;
  const first = address();
  assert.match(first, /^https:\/\/openahv\.test\/teilen#[a-z2-7]{20,}$/);
  await page.press("Link erneuern");
  await page.see(WORDS["link.frage_text"]);
  await page.press("Erneuern");
  await until(() => page.has("Geheimer Link") && address() !== first, "Link bleibt");
  assert.equal((await mine()).share_token, address().split("#")[1]);
  await page.press("Link abschalten");
  await page.vanishes("Den neusten Entwurf sieht auch");
  assert.equal((await mine()).share_token, null);
});

test("verborgen: Der Link zeigt nichts, und es steht da", async (t) => {
  tweak(t, (doc) => ({
    ...doc,
    status: "hidden",
    share_token: "abc",
    link: { state: "paused", named: true, rule: null, reason: null },
    editions: [{ ...doc.editions[0], state: "hidden" }],
  }));
  const page = await open();
  await page.see(WORDS["liest.verborgen"]);
  await page.see("Fassung 1: Verborgen,");
});

test("nach einem Verbergen durch das Team: Ein neuer Link zum geänderten Entwurf gilt, und es steht da", async (t) => {
  const link = { state: "open", named: true, rule: null, reason: null };
  tweak(t, (doc) => ({ ...doc, status: "hidden", share_token: "abc", link, editions: [{ ...doc.editions[0], state: "hidden" }] }));
  const page = await open();
  await page.see(
    "Die erschienene Fassung kann zurzeit niemand ausser Ihnen und dem Team lesen. Den neusten Entwurf sieht auch, wer den geheimen Link hat.",
  );
  page.hides(WORDS["link.pause"]);
});

test("vorläufig abgeschalteter Link zu einem Entwurf: kein Knopf, den der Server ohnehin ablehnt, und es steht da, warum", async (t) => {
  let share_token = null;
  tweak(t, (doc) => ({ ...doc, share_token, link: { state: "paused", named: true, rule: null, reason: null } }));
  for (share_token of ["abc", null]) {
    const page = await open();
    await page.see(WORDS["link.pause"]);
    page.hides(WORDS["link.wer"]);
    assert.ok(document.querySelector(".e-share button, .e-share input") === null);
  }
});

test("gesperrter Stand: kein Link und kein Knopf, aber Grund, Regel und der Weg weiter", async (t) => {
  const link = { state: "barred", named: true, rule: "respekt", reason: "Der erste Satz beschimpft jemanden." };
  tweak(t, (doc) => ({ ...doc, link }));
  const page = await open();
  await page.see(WORDS["link.gesperrt"]);
  await page.see("Grund: Der erste Satz beschimpft jemanden.");
  assert.ok(document.querySelector('.e-share a[href="/regeln#respekt"]') !== null);
  assert.ok(document.querySelector(".e-share button, .e-share input") === null);
});

test("vom Team abgeschalteter Link: kein neuer, aber Grund, Regel und Einspruch gegen genau diesen Entscheid", async (t) => {
  const received = [];
  const link = { state: "closed", named: true, rule: "respekt", reason: "Beschimpft jemanden.", can_object_until: "2999-01-01T00:00:00.000Z" };
  tweak(t, (doc) => ({ ...doc, link }));
  const page = await open();
  await page.see(WORDS["link.abgeschaltet"]);
  await page.see("Grund: Beschimpft jemanden.");
  assert.ok(document.querySelector('.e-share a[href="/regeln#respekt"]') !== null);
  assert.ok(document.querySelector(".e-share input") === null);
  const buttons = [...document.querySelectorAll(".e-share button")];
  assert.deepEqual(
    buttons.map((node) => node.textContent),
    [KONTEN["einspruch.erheben"]],
  );
  const real = HANDLERS.createTicket;
  t.mock.method(HANDLERS, "createTicket", (request) => {
    received.push([request.body.kind, request.body.subject]);
    return real(request);
  });
  buttons[0].click();
  await page.fill("Warum sind Sie nicht einverstanden?", "Das ist kein Vorwurf.");
  await page.press("Senden");
  await until(() => received.length, "Nichts gesendet");
  assert.deepEqual(received, [["appeal", "entwurf:Q5KB9T"]]);
});

test("nach einem Widerruf der Einwilligung sagt die Seite, dass der Name fehlt", async (t) => {
  tweak(t, (doc) => ({ ...doc, link: { ...doc.link, named: false } }));
  const page = await open();
  await page.see(WORDS["link.wer_ohne_name"]);
  page.hides(WORDS["link.wer"]);
});

test("ohne Bestätigung: kein Formular und kein Link, aber der Weg zum Konto", async () => {
  await open();
  preview.be("beispiel-h");
  await call("POST", "/documents", {
    id: "dokument-ohne-bestaetigung-1",
    kind: "proposal",
    title: "Meine Idee",
    draft: (await import("../../../web/static/js/plattform/arbeitsplatz/inhalt.js")).emptyProposal({
      version: "1",
      commit: "a",
      fingerprint: "a",
      data_as_of: "2026",
    }),
  }).catch(() => {});
  const [doc] = (await call("GET", "/documents")).items;
  assert.ok(doc, "Entwurf angelegt");
  const page = await open({ who: "beispiel-h", keep: true, hash: `#${doc.code}` });
  await page.see(WORDS["nicht.bestaetigt"]);
  await page.see(WORDS["nicht.teilen"]);
  assert.ok(!page.has(CONSENT));
});

test("gesperrt: Der geheime Link sagt nicht, es fehle nur die Bestätigung", async (t) => {
  const real = HANDLERS.getSession;
  t.mock.method(HANDLERS, "getSession").mock.mockImplementation((request) => {
    const answer = real(request);
    return { ...answer, member: { ...answer.member, verified: true, can: answer.member.can.filter((one) => one !== "publish") } };
  });
  const page = await open();
  await page.see(WORDS["nicht.teilen_gesperrt"]);
  page.hides(WORDS["nicht.teilen"]);
  assert.ok(!page.has(WORDS["link.ein"]));
});

test("im Team: ein Satz statt des Formulars", async (t) => {
  const real = HANDLERS.listDocuments;
  t.mock.method(HANDLERS, "listDocuments", (request) => real({ ...request, member: { id: "beispiel-g" } }));
  const get = HANDLERS.getDocument;
  t.mock.method(HANDLERS, "getDocument", (request) => get({ ...request, member: { id: "beispiel-g" } }));
  const page = await open({ who: "beispiel-team" });
  await page.see(WORDS["nicht.team"]);
  await page.see(WORDS["nicht.teilen_team"]);
});

test("ohne Code oder mit fremdem Code: eine Liste der eigenen Vorschläge", async () => {
  const page = await open({ hash: "" });
  await page.see("Welchen Vorschlag meinen Sie?");
  await page.press("Erste Idee");
  await page.see("So sehen es andere");
  const other = await open({ hash: "#K7M2QX" });
  await other.see("Zu diesem Code haben Sie keinen Vorschlag.");
});

test("im Arbeitsplatz: «Fertig» nach dem Einreichen", async () => {
  await changed(newText);
  const { showSubmit, showShare } = await import("../../../web/static/js/plattform/vorschlaege/einreichen.js");
  const doc = await mine();
  const host = document.createElement("div");
  const share = document.createElement("div");
  document.querySelector("main").replaceChildren(host, share);
  let done = null;
  await showSubmit(host, doc, { onDone: (edition) => (done = edition) });
  await showShare(share, doc);
  host.querySelector("textarea[maxlength='400']").value = "Kurz.";
  host.querySelectorAll("textarea")[1].value = "Neu.";
  for (const box of host.querySelectorAll("input[type=checkbox]")) box.click();
  host.querySelector("button[type=submit]").click();
  const button = await until(() => [...host.querySelectorAll("button")].find((node) => node.textContent === "Fertig"), "kein Fertig");
  assert.equal(done, null);
  button.click();
  assert.equal(done.number, 2);
});
