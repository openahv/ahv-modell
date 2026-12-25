// Person bestätigen, neue Angaben, neuer Text und Einladen in der Verwaltung. Die Handler des nachgestellten Servers werden hier mit pruefkarte.js
// verdrahtet, so wie verwaltung.js es tun soll.

import assert from "node:assert/strict";
import { test } from "node:test";
import { openPage, refuse, until } from "../hilfe/seite.js";

const { HANDLERS, Refusal } = await import("../../../web/static/js/plattform/attrappe.js");
const { decideProfile, decideVerification, personCaseOf, personCases } = await import("../../../web/static/js/plattform/attrappe/pruefkarte.js");

const H = "beispiel-h";
const G = "beispiel-g";
const T = "beispiel-team";

/**
 * Verdrahtet die Prüfkarte und öffnet einen Fall. `prepare` stellt den Zustand beim ersten Laden her.
 * @returns gesendete Körper, der Zustand und die Seite
 */
async function open(t, key, prepare = () => {}) {
  const sent = [];
  const world = {};
  let ready = false;
  const setUp = (state) => {
    if (ready) return;
    ready = true;
    world.state = state;
    prepare(state);
  };
  const found = (one) => {
    if (!one) throw new Refusal("not_found");
    return one;
  };
  const by = {
    getInbox: ({ state }) => {
      setUp(state);
      const items = personCases(state);
      return { items, next: null, now: new Date().toISOString(), total: items.length, minutes: 1 };
    },
    getVerificationCase: ({ state, path }) => found(personCaseOf(state, "verification", path.id)),
    getPersonCase: ({ state, path }) => found(personCaseOf(state, "profile", path.id)),
    decideVerification: ({ state, path, body }) => {
      sent.push(body);
      decideVerification(state, path.id, body);
    },
    decidePerson: ({ state, path, body }) => {
      sent.push(body);
      if (body.decision !== "hide") return decideProfile(state, path.id, body);
      state.members.find(({ id }) => id === path.id).hidden = true;
    },
  };
  for (const [name, run] of Object.entries(by)) t.mock.method(HANDLERS, name, run);
  const page = await openPage("verwaltung", { who: T, stage: 2, fresh: true, hash: `#eingang/${key}` });
  return { page, sent, world };
}

const proof = (member, id, more) => ({
  id,
  member,
  method: "org_email",
  place: null,
  strength: "strong",
  status: "pending",
  address: "person@beispiel-hochschule.test",
  link_found: null,
  public_label: "",
  next: { do: "wait_for_team", text: "" },
  expires_at: null,
  reason: null,
  ...more,
});
const only =
  (...proofs) =>
  (state) => {
    state.verifications = [...state.verifications.filter((entry) => entry.status !== "pending"), ...proofs];
  };
const link = (id, place, address) => proof(H, id, { method: "back_link", place, strength: "weak", address, link_found: true });
const choose = (id, value) => document.querySelector(`input[name="proof-${id}"][value="${value}"]`).click();
const stored = (world, id) => world.state.verifications.find((entry) => entry.id === id);
/** Wartet auf die Meldung und bis die Liste neu geladen ist. Sonst liefe das Ende dieser Seite in den nächsten Test hinein. */
async function decided(page, said) {
  await page.says(said);
  await until(() => document.querySelector("[aria-busy=true]") === null, "Die Liste lädt noch");
}
// So heisst auch der Fall in der Liste links, der zweite ist der Knopf
const confirmPress = (page) => page.press("Person bestätigen", 1);

const VERIFY = `verification/${H}`;

test("die Prüfkarte zeigt Name, Belege und Prüfungen, und ein Link geht sicher in ein neues Fenster", async (t) => {
  const { page } = await open(t, VERIFY, only(link("eins", "own_site", "https://beispiel-seite.test/ich")));
  await page.see("Beispielperson H");
  await page.see("muss Buchstabe für Buchstabe stimmen");
  await page.see("Link auf der eigenen Webseite");
  await page.see("Dieser Beleg kann nie stark sein.");
  await page.see("Es braucht einen starken Beleg oder zwei schwache aus verschiedenen Quellen.");
  await page.see("Konto seit");
  const anchor = document.querySelector('a[href="https://beispiel-seite.test/ich"]');
  assert.equal(anchor.getAttribute("rel"), "noopener noreferrer");
  assert.equal(anchor.getAttribute("target"), "_blank");
  assert.equal(page.text().split("Gleicher Name auf der Plattform").length, 2, "die gemeinsamen Prüfungen stehen nur einmal");
});

test("eine Adresse ohne https ist kein Link", async (t) => {
  const { page } = await open(t, VERIFY, only(link("eins", "other", "http://beispiel-seite.test/ich")));
  await page.see("http://beispiel-seite.test/ich");
  assert.equal(document.querySelector('a[href^="http://"]') === null, true);
});

test("bestätigen mit einem Gespräch als starkem Beleg", async (t) => {
  const { page, sent, world } = await open(t, VERIFY, only(proof(H, "ruf", { method: "call", address: null })));
  await page.see("Kurzes Gespräch");
  choose("ruf", "strong");
  const { seen } = personCaseOf(world.state, "verification", H).details;
  await confirmPress(page);
  await decided(page, "Bestätigt: Beispielperson H");
  assert.deepEqual(sent, [{ decision: "confirm", proofs: [{ id: "ruf", strength: "strong" }], seen }]);
  assert.equal(stored(world, "ruf").status, "confirmed");
});

test("ohne genug Belege geht nichts hinaus, zwei schwache genügen", async (t) => {
  const two = [link("a", "own_site", "https://erste-seite.test/x"), link("b", "other", "https://zweite-seite.test/y")];
  const { page, sent, world } = await open(t, VERIFY, only(...two));
  await confirmPress(page);
  await page.see("Das genügt noch nicht.");
  choose("a", "weak");
  await confirmPress(page);
  await page.see("Das genügt noch nicht.");
  assert.equal(sent.length, 0);
  choose("b", "weak");
  await confirmPress(page);
  await decided(page, "Bestätigt:");
  assert.deepEqual(sent[0].proofs, [
    { id: "a", strength: "weak" },
    { id: "b", strength: "weak" },
  ]);
  assert.equal("organisation" in sent[0], false);
  assert.equal(stored(world, "b").status, "confirmed");
});

test("zwei schwache aus derselben Quelle lehnt der Server ab, und der Satz steht da", async (t) => {
  const two = [link("a", "own_site", "https://seite.test/x"), link("b", "other", "https://seite.test/y")];
  const { page } = await open(t, VERIFY, only(...two));
  await page.see("Beleg 2");
  choose("a", "weak");
  choose("b", "weak");
  await confirmPress(page);
  await page.see("Das genügt noch nicht. Es braucht einen starken Beleg oder zwei schwache aus verschiedenen Quellen.");
});

test("eine neue Organisation braucht Name, Kreis und beim starken Postfach die Seite", async (t) => {
  const { page, sent } = await open(t, VERIFY, only(proof(H, "post")));
  await page.see("Beleg 1");
  assert.equal(document.querySelector("[data-field=organisation]").hidden, true);
  choose("post", "strong");
  await page.see("Organisation zu beispiel-hochschule.test");
  await confirmPress(page);
  await page.see("Bitte nennen Sie die Organisation.");
  await page.fill("Name der Organisation", " Beispiel-Hochschule ");
  await confirmPress(page);
  await page.see("Bitte wählen Sie, wer dort ein Postfach bekommt.");
  await page.fill("Wer bekommt dort ein Postfach?", "staff");
  await confirmPress(page);
  await page.see("Bei einem starken Postfach braucht es die Seite");
  await page.fill("Seite, auf der der Name steht", "http://beispiel-hochschule.test/personen");
  await confirmPress(page);
  await page.see("Sie muss mit https beginnen");
  assert.equal(sent.length, 0);
  await page.fill("Seite, auf der der Name steht", "https://beispiel-hochschule.test/personen");
  await confirmPress(page);
  await decided(page, "Bestätigt:");
  assert.deepEqual(sent[0].organisation, {
    name: "Beispiel-Hochschule",
    audience: "staff",
    staff_page: "https://beispiel-hochschule.test/personen",
  });
});

test("zwei neue Organisationen auf einmal gehen nicht, und die Seite sagt es, bevor jemand etwas ausfüllt", async (t) => {
  const { page, sent } = await open(t, VERIFY, only(proof(H, "post"), proof(H, "zweites", { address: "person@andere-stelle.test" })));
  await page.see("Beleg 2");
  choose("post", "weak");
  await page.see("Organisation zu beispiel-hochschule.test");
  choose("zweites", "weak");
  await page.see("Zwei neue Organisationen auf einmal gehen nicht.");
  assert.equal(document.querySelector("[data-field=organisation]").hidden, true);
  await confirmPress(page);
  assert.equal(sent.length, 0);
  choose("zweites", "");
  await page.see("Organisation zu beispiel-hochschule.test");
  assert.equal(document.querySelector("[data-field=organisation]").hidden, false);
});

test("eine Seite und ein Postfach derselben Organisation zählen als eine", async (t) => {
  const staffPage = link("seite", "org_page", "https://www.beispiel-hochschule.test/personen/h");
  const { page } = await open(t, VERIFY, only(proof(H, "post"), staffPage));
  await page.see("Beleg 2");
  choose("post", "weak");
  choose("seite", "strong");
  await page.see("Organisation zu");
  assert.equal(document.querySelector("[data-field=organisation]").hidden, false);
});

test("eine bekannte Organisation mit Seite braucht keine Angaben, ohne Seite schon", async (t) => {
  const known = { domain: "beispiel-hochschule.test", name: "Beispiel-Hochschule", audience: "students", checked_at: "2027-01-01T00:00:00.000Z" };
  const { page, sent } = await open(t, VERIFY, (state) => {
    only(proof(H, "post"))(state);
    state.orgDomains = [{ ...known, staff_page: null }];
  });
  await page.see("Beleg 1");
  choose("post", "strong");
  await page.see("Organisation zu");
  assert.equal(page.fieldOf("Name der Organisation").value, "Beispiel-Hochschule");
  assert.equal(page.fieldOf("Wer bekommt dort ein Postfach?").value, "students");
  choose("post", "weak");
  assert.equal(document.querySelector("[data-field=organisation]").hidden, true);
  assert.equal(sent.length, 0);
});

test("ablehnen braucht einen Satz an die Person", async (t) => {
  const { page, sent, world } = await open(t, VERIFY, only(proof(H, "post")));
  await page.press("Ablehnen");
  await page.press("Ablehnen");
  await page.see("Bitte schreiben Sie der Person, worum es geht.");
  await page.press("Zurück", 1); // der erste führt zur Liste;
  await page.see("Person bestätigen");
  await page.press("Ablehnen");
  await page.fill("Satz an die Person", "Die Seite nennt Sie nicht.");
  const { seen } = personCaseOf(world.state, "verification", H).details;
  await page.press("Ablehnen");
  await decided(page, "Abgelehnt: Beispielperson H");
  assert.deepEqual(sent, [{ decision: "reject", reason: "Die Seite nennt Sie nicht.", seen }]);
  assert.equal(stored(world, "post").status, "rejected");
});

test("hat sich etwas geändert, lädt der Fall neu, und Wahl und Text bleiben stehen", async (t) => {
  const { page, world } = await open(t, VERIFY, only(proof(H, "post")));
  await page.see("Beleg 1");
  choose("post", "weak");
  await page.fill("Name der Organisation", "Meine Hochschule");
  await page.press("Ablehnen");
  await page.fill("Satz an die Person", "Mein Satz.");
  world.state.profiles[H].headline = "Neue Tätigkeit";
  await page.press("Ablehnen");
  await page.see("Inzwischen hat sich etwas geändert.");
  await page.see("Neue Tätigkeit");
  assert.equal(page.fieldOf("Satz an die Person").value, "Mein Satz.");
  assert.equal(document.querySelector('input[name="proof-post"][value="weak"]').checked, true);
  assert.equal(page.fieldOf("Name der Organisation").value, "Meine Hochschule");
});

test("gibt es den Fall nach dem Konflikt nicht mehr, steht das da und der Text auch", async (t) => {
  const { page, world } = await open(t, VERIFY, only(proof(H, "post")));
  await page.press("Ablehnen");
  await page.fill("Satz an die Person", "Mein Satz.");
  only()(world.state);
  await page.press("Ablehnen");
  await page.see("Diesen Fall gibt es nicht mehr.");
  await page.see("Mein Satz.");
});

test("ein Fall, den es nicht gibt, ist kein leerer Bildschirm", async (t) => {
  const { page } = await open(t, VERIFY, only(proof(H, "post")));
  await page.see("Beleg 1");
  refuse(t, "getVerificationCase", "not_found");
  location.hash = "#eingang";
  location.hash = `#eingang/${VERIFY}`;
  await page.see("Diesen Fall gibt es nicht mehr.");
});

test("über sich selbst entscheidet niemand", async (t) => {
  const { page } = await open(t, `verification/${T}`, only(proof(T, "selbst")));
  await page.see("Das sind Sie. Über sich selbst entscheidet niemand.");
  assert.equal(document.querySelector("button[type=submit]") === null, true);
  page.hides("Ablehnen");
  assert.equal(document.querySelector("input[type=radio]") === null, true);
});

// ---- Neue Angaben -------------------------------------------------------------------------------------------------------------------------------

const PROFILE = `profile/${G}`;
const waiting = (more) => (state) => {
  state.profiles[G].pending = { ...more, since: "2027-05-30T08:00:00.000Z", answer_by: "2027-06-03T08:00:00.000Z" };
  state.profiles[G].headline = "Bisherige Tätigkeit";
};

test("Angaben einzeln übernehmen, «Spricht für» nur mit Grund", async (t) => {
  const { page, sent, world } = await open(t, PROFILE, waiting({ headline: "Neue Tätigkeit", speaks_for: "Beispiel-Verband" }));
  await page.see("Bisherige Tätigkeit");
  await page.see("Neue Tätigkeit");
  await page.see("Beispiel-Verband");
  await page.press("Übernehmen");
  await page.see("Bitte halten Sie fest, wann und wie");
  assert.equal(sent.length, 0);
  await page.fill("Spricht für", false);
  const { seen } = personCaseOf(world.state, "profile", G).details;
  await page.press("Übernehmen");
  await decided(page, "Übernommen:");
  assert.deepEqual(sent, [{ decision: "approve", fields: ["headline"], seen }]);
  assert.equal(world.state.profiles[G].headline, "Neue Tätigkeit");
  assert.equal(world.state.profiles[G].pending.speaks_for, "Beispiel-Verband");
});

test("«Spricht für» übernehmen schickt den Grund mit", async (t) => {
  const { page, sent } = await open(t, PROFILE, waiting({ speaks_for: "Beispiel-Verband" }));
  await page.fill("Wann und wie hat die Organisation es bestätigt?", "Mail vom 3. Juni");
  await page.press("Übernehmen");
  await decided(page, "Übernommen:");
  assert.deepEqual({ ...sent[0], seen: "" }, { decision: "approve", fields: ["speaks_for"], reason: "Mail vom 3. Juni", seen: "" });
});

test("ohne Haken geht nichts hinaus, ablehnen gilt nur für die angehakten", async (t) => {
  const { page, sent, world } = await open(t, PROFILE, waiting({ headline: "Neue Tätigkeit", speaks_for: "Beispiel-Verband" }));
  await page.fill("Tätigkeit", false);
  await page.fill("Spricht für", false);
  await page.press("Übernehmen");
  await page.see("Bitte wählen Sie mindestens eine Angabe.");
  await page.press("Ablehnen");
  await page.see("Bitte wählen Sie mindestens eine Angabe.");
  assert.equal(sent.length, 0);
  await page.fill("Spricht für", true);
  await page.press("Ablehnen");
  await page.fill("Satz an die Person", "Das ist nicht belegt.");
  const { seen } = personCaseOf(world.state, "profile", G).details;
  await page.press("Ablehnen");
  await decided(page, "Angaben abgelehnt:");
  assert.deepEqual(sent, [{ decision: "reject", fields: ["speaks_for"], reason: "Das ist nicht belegt.", seen }]);
  assert.equal(world.state.profiles[G].pending.headline, "Neue Tätigkeit");
});

test("Konflikt bei neuen Angaben: Haken und Grund bleiben", async (t) => {
  const { page, world } = await open(t, PROFILE, waiting({ headline: "Neue Tätigkeit", speaks_for: "Beispiel-Verband" }));
  await page.fill("Tätigkeit", false);
  await page.fill("Wann und wie hat die Organisation es bestätigt?", "Am Telefon");
  world.state.profiles[G].pending.speaks_for = "Anderer Verband";
  await page.press("Übernehmen");
  await page.see("Inzwischen hat sich etwas geändert.");
  await page.see("Anderer Verband");
  assert.equal(page.fieldOf("Tätigkeit").checked, false);
  assert.equal(page.fieldOf("Wann und wie").value, "Am Telefon");
});

test("eine Person, die es nicht mehr gibt", async (t) => {
  const { page } = await open(t, PROFILE, waiting({ headline: "Neue Tätigkeit" }));
  await page.see("Neue Tätigkeit");
  refuse(t, "decidePerson", "not_found");
  refuse(t, "getPersonCase", "not_found");
  await page.press("Übernehmen");
  await page.see("Diesen Fall gibt es nicht mehr.");
});

// ---- Neuer Text ---------------------------------------------------------------------------------------------------------------------------------

const TEXT = `text_check/${G}`;
const written = (state) => {
  Object.assign(state.profiles[G], {
    about: "Ich rechne gern.",
    website: "https://beispiel-seite.test/",
    interests: [{ group: "job", organisation: "Beispiel-Verein", role: "Leitung", paid: true, until: null }],
    text_changed_at: "2027-05-30T08:00:00.000Z",
  });
};

test("den neuen Text lesen und als gelesen abhaken", async (t) => {
  const { page, sent, world } = await open(t, TEXT, written);
  await page.see("Ich rechne gern.");
  await page.see("Beispiel-Verein, Leitung, bezahlt");
  const { seen } = personCaseOf(world.state, "profile", G).details;
  await page.press("Gelesen, in Ordnung");
  await decided(page, "Gelesen: ");
  assert.deepEqual(sent, [{ decision: "text_ok", seen }]);
});

test("ein Profil verbergen braucht Regel und Satz", async (t) => {
  const { page, sent } = await open(t, TEXT, written);
  await page.press("Profil verbergen");
  await page.see("Gegen welche Regel verstösst es?");
  page.fieldOf("Täuschung").click();
  await page.fill("Satz an die Person", "Der erste Satz stimmt nicht.");
  await page.press("Profil verbergen");
  await decided(page, "Profil verborgen:");
  assert.deepEqual(sent, [{ decision: "hide", rule: "taeuschung", reason: "Der erste Satz stimmt nicht." }]);
});

test("Konflikt beim Verbergen: Regel und Satz bleiben", async (t) => {
  const { page } = await open(t, TEXT, written);
  await page.press("Profil verbergen");
  await page.see("Gegen welche Regel");
  page.fieldOf("Täuschung").click();
  await page.fill("Satz an die Person", "Mein Satz.");
  refuse(t, "decidePerson", "conflict");
  await page.press("Profil verbergen");
  await page.see("Inzwischen hat sich etwas geändert.");
  await until(() => page.fieldOf("Satz an die Person"), "das Formular steht nicht mehr da");
  assert.equal(page.fieldOf("Satz an die Person").value, "Mein Satz.");
  assert.equal(page.fieldOf("Täuschung").checked, true);
});

test("hat schon jemand gelesen, steht das da", async (t) => {
  const { page, world } = await open(t, TEXT, written);
  await page.see("Ich rechne gern.");
  world.state.profiles[G].text_changed_at = null;
  await page.press("Gelesen, in Ordnung");
  await page.see("Diesen Text hat schon jemand gelesen.");
  page.hides("Gelesen, in Ordnung");
});

// ---- Einladen -----------------------------------------------------------------------------------------------------------------------------------

async function invitations(t) {
  const sent = [];
  const real = HANDLERS.invite;
  const gone = HANDLERS.cancelInvitation;
  t.mock.method(HANDLERS, "invite", (request) => {
    sent.push(request.body);
    return real(request);
  });
  t.mock.method(HANDLERS, "cancelInvitation", (request) => {
    sent.push(request.path.id);
    return gone(request);
  });
  const page = await openPage("verwaltung", { who: T, stage: 2, fresh: true, hash: "#einladen" });
  await page.see("offen bis");
  return { page, sent };
}

async function send(page, email = "neu@beispiel-hochschule.test", organisation = "Beispiel-Institut") {
  await page.fill("Mail-Adresse", email);
  await page.fill("Organisation", organisation);
  await page.press("Einladen", 1); // der erste ist der Teil im Menü
}

test("einladen, die Liste zeigt die neue Einladung", async (t) => {
  const { page, sent } = await invitations(t);
  await page.see("nie an ein privates Postfach. Die Einladung gilt 14 Tage.");
  await send(page, " neu@beispiel-hochschule.test ");
  await page.says("Eingeladen.");
  await page.see("Beispiel-Institut");
  assert.deepEqual(sent, [{ email: "neu@beispiel-hochschule.test", organisation: "Beispiel-Institut" }]);
  assert.equal(page.fieldOf("Mail-Adresse").value, "");
});

test("privates Postfach, schon eingeladen und volle Menge sagen genau, was los ist", async (t) => {
  const { page } = await invitations(t);
  refuse(t, "invite", "invalid", { field: "email" });
  await send(page, "person@gmail.test");
  await page.see("Ein privates Postfach belegt nichts.");
  assert.equal(page.isWrong("Mail-Adresse"), true);
  refuse(t, "invite", "conflict");
  await send(page);
  await page.see("Diese Adresse ist schon eingeladen.");
  refuse(t, "invite", "too_many", { retryAfter: 86_400 });
  await send(page);
  await page.see("Die Einladungen dieser Woche oder die Mails von heute sind aufgebraucht.");
  assert.equal(page.fieldOf("Mail-Adresse").value, "neu@beispiel-hochschule.test", "der Text bleibt");
});

test("leere Felder gehen nicht hinaus", async (t) => {
  const { page, sent } = await invitations(t);
  await send(page, "", "");
  await page.see("Bitte geben Sie die Mail-Adresse an.");
  await send(page, "a@b.test", "x");
  await page.see("Bitte nennen Sie die Organisation.");
  assert.equal(sent.length, 0);
});

test("zurücknehmen erst nach der Rückfrage", async (t) => {
  const { page, sent } = await invitations(t);
  await page.press("Zurücknehmen");
  await page.see("Der Link an person@beispiel.test geht danach nicht mehr.");
  await page.press("Abbrechen");
  await page.see("offen bis");
  assert.equal(sent.length, 0);
  await page.press("Zurücknehmen");
  await page.press("Zurücknehmen");
  await page.says("Zurückgenommen.");
  await page.see("Noch keine Einladung.");
  assert.equal(sent.length, 1);
});

test("eingelöste und abgelaufene Einladungen stehen da, ohne Knopf", async (t) => {
  const entry = (more) => ({ id: "a", organisation: "Eins", email: null, created_at: "2027-05-01T00:00:00.000Z", used_at: null, ...more });
  t.mock.method(HANDLERS, "listInvitations", () => ({
    items: [
      entry({ expires_at: "2027-05-15T00:00:00.000Z" }),
      entry({ id: "b", organisation: "Zwei", expires_at: "2027-05-15T00:00:00.000Z", used_at: "2027-05-03T00:00:00.000Z" }),
    ],
    next: null,
  }));
  const page = await openPage("verwaltung", { who: T, stage: 2, fresh: true, hash: "#einladen" });
  await page.see("abgelaufen");
  await page.see("eingelöst am");
  page.hides("Zurücknehmen");
});
