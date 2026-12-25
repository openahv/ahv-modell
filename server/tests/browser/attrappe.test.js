// Der nachgestellte Server im Browser muss sich verhalten wie der echte. Sonst baut jemand gegen etwas, das es nicht gibt.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { answer, HANDLERS, preview, Refusal } from "../../../web/static/js/plattform/attrappe.js";
import { ACCOUNTS } from "../../../web/static/js/plattform/beispiele.js";
import { CALLS } from "../../src/rahmen/aufrufe.js";
import { problemsOf } from "../../src/rahmen/formen.js";
import { STAND, serveFiles } from "../chat/hilfe.js";
import { proposal } from "../dokumente/vorschlag-beispiel.js";
import { exampleOf, pathOf } from "../hilfe/beispielwerte.js";
import { expected, ROLES } from "../hilfe/rechte.js";

const SOON = "2999-01-01T00:00:00.000Z";
const callOf = (id) => CALLS.find((call) => call.id === id);
beforeEach(() => preview.reset());

test("er kennt jeden Aufruf der Schnittstelle und keinen mehr", () => {
  assert.deepEqual(Object.keys(HANDLERS).sort(), CALLS.map((call) => call.id).sort());
});

test("er lässt genau dieselben Personen durch wie der Server, in jeder Stufe", async () => {
  // Die zehn Rollen des Servers mit den Personen der Vorschau.
  const people = {
    niemand: [""],
    "erster Schritt": ["beispiel-i", { step: "first_step", needs: ["set_up_factor"] }],
    "ohne zweiten Faktor": ["beispiel-i", { step: "first_step", needs: ["second_factor"] }],
    Konto: ["beispiel-i", { freshUntil: SOON }],
    "bestätigte Person": ["beispiel-g", { freshUntil: SOON }],
    "bestätigte Person, Faktor alt": ["beispiel-g"],
    Team: ["beispiel-team", { freshUntil: SOON }],
    "Team, Faktor alt": ["beispiel-team"],
    Gesperrt: ["beispiel-j", { freshUntil: SOON }],
  };
  const real = { ...HANDLERS };
  // Wie im Test des Servers: Der Baustein sagt nur, dass er an der Reihe war.
  for (const id of Object.keys(HANDLERS)) {
    HANDLERS[id] = () => {
      throw new Refusal("unavailable");
    };
  }
  try {
    for (const stage of [1, 2, 3]) {
      for (const [name, person] of Object.entries(people)) {
        const role = name === "Gesperrt" ? { ...ROLES[name], member: { status: "blocked" } } : ROLES[name];
        for (const call of CALLS) {
          preview.be(...person);
          const { code } = (await answer(call.method, pathOf(call), call.body ? exampleOf(call.body) : null, stage)).body.error;
          assert.equal(code === "unavailable" ? "erreicht" : code, expected(call, role, stage), `${call.id} als «${name}» in Stufe ${stage}`);
        }
      }
    }
  } finally {
    Object.assign(HANDLERS, real);
  }
});

// Ein Rundgang durch alle Aufrufe, in dieser Reihenfolge. `who` ist die Person, `at` füllt den Pfad, `body` und `query` ergänzen das Beispiel.
const G = "beispiel-g";
const TEAM = "beispiel-team";
const OWN = "dokument-q5kb9t-beispiel";
const mail = { email: "beispiel-g@beispiel.test" };
const TOUR = [
  ["getSession", {}],
  ["requestMailCode", { body: mail }],
  ["createAccount", { body: { email: "neu@beispiel.test", consent: { text_version: "2027-01" } }, keep: "registration" }],
  ["confirmEmail", { body: (kept) => ({ registration: kept.registration.registration, code: "123456" }) }],
  ["changeAccount", { stay: true, body: { password: "vier Velos im Regen" } }],
  ["startTotp", { stay: true }],
  ["addTotp", { stay: true, body: { code: "123456" } }],
  ["renewRecoveryCodes", { stay: true, keep: "codes" }],
  ["keepRecoveryCodes", { stay: true, body: (kept) => ({ made_at: kept.codes.made_at }) }],
  ["startPasskey", { stay: true }],
  ["addPasskey", { stay: true }],
  ["signOut", { stay: true }],
  ["signIn", { body: mail }],
  ["confirmSecondFactor", { stay: true, body: { code: "123456" } }],
  ["startPasskeySignIn", {}],
  ["passkeySignIn", {}],
  ["recoverAccount", { body: { email: "beispiel-a@beispiel.test", mail_code: "123456", recovery_code: "BEISP-IEL03" } }],
  ["forgotPassword", { body: mail }],
  ["resetPassword", {}],
  ["refreshFactor", { who: G, body: { code: "123456" } }],
  ["exportAccount", { who: G }],
  ["listFactors", { who: G }],
  ["removeFactor", { who: G, at: { id: "app" } }],
  ["listSessions", { who: "beispiel-b", keep: "sessions" }],
  ["endSession", { who: "beispiel-b", at: (kept) => ({ id: kept.sessions.items[1].id }) }],
  ["listSecurityEvents", { who: G }],
  ["listConsents", { who: G }],
  ["seeNotices", { who: G, body: { seen: [{ kind: "ticket_answered", code: "M4XR7N" }] } }],
  ["getProfile", { who: G }],
  ["saveProfile", { who: G, body: { display_name: "Beispielperson Gross", headline: "Neu" } }],
  ["listVerifications", { who: "beispiel-h" }],
  ["startVerification", { who: "beispiel-i", body: { method: "org_email", address: "person@beispiel-hochschule.ch" }, keep: "verification" }],
  ["completeVerification", { who: "beispiel-i", at: (kept) => ({ id: kept.verification.id }), body: { code: "123456" } }],
  ["listDocuments", { who: G }],
  ["createDocument", { who: G, body: { id: "neues-dokument-beispiel-1", kind: "proposal", draft: proposal() } }],
  ["getDocument", { who: G, at: { id: OWN } }],
  ["saveDocument", { who: G, at: { id: OWN }, body: { title: "Neuer Titel", draft: proposal(), revision: 1, aside: proposal({ summary: "" }) } }],
  ["listSnapshots", { who: G, at: { id: OWN } }],
  ["getSnapshot", { who: G, at: { id: OWN, revision: 1 } }],
  ["nameSnapshot", { who: G, at: { id: OWN, revision: 1 } }],
  ["restoreDocument", { who: G, at: { id: "neues-dokument-beispiel-1" } }], // Auch was nie weg war, kommt zurück
  ["trashDocument", { who: G, at: { id: "neues-dokument-beispiel-1" } }],
  ["eraseDocument", { who: G, at: { id: "neues-dokument-beispiel-1" } }],
  ["setShare", { who: G, at: { id: OWN }, keep: "share" }],
  ["getShared", { body: (kept) => ({ token: kept.share.share_token }) }],
  [
    "submitEdition",
    { who: G, at: { id: OWN }, body: { revision: 3, summary: "Kurz gesagt.", on_behalf: false, consent: { text_version: "2027-01" } } },
  ],
  ["listNotes", { who: G }],
  ["saveNote", { who: G, at: { id: "neue-notiz-beispiel-eins" }, body: { revision: 0 } }],
  ["deleteNote", { who: G, at: { id: "neue-notiz-beispiel-eins" } }],
  ["getShelf", { who: G }],
  ["saveShelf", { who: G, body: { items: ["vorschlag:R4TW8H"] } }],
  ["listPublished", {}],
  ["getPublished", { at: { code: "K7M2QX" } }],
  ["getPerson", { at: { handle: "beispielperson-a" } }],
  ["listOutcomes", {}],
  ["getChatStatus", {}],
  ["planChat", { body: { question: "Ist die AHV pleite?" }, keep: "plan" }],
  ["askChat", { body: ({ plan }) => ({ question: "Ist die AHV pleite?", permit: plan.permit, knowledge: STAND, places: ["antwort.fonds_leer"] }) }],
  ["createTicket", { body: (kept) => ({ subject: "entwurf:Q5KB9T", share_token: kept.share.share_token }), keep: "ticket" }],
  ["decideDraft", { who: TEAM, at: { code: "Q5KB9T" }, body: { decision: "hide", rule: "privat", reason: "Ein Satz." } }],
  ["listTickets", { who: G }],
  ["readTicketStates", { body: (kept) => ({ items: [{ code: kept.ticket.code, secret: kept.ticket.secret }] }) }],
  ["readTicket", { at: (kept) => ({ code: kept.ticket.code }), body: (kept) => ({ secret: kept.ticket.secret }) }],
  ["answerTicket", { at: (kept) => ({ code: kept.ticket.code }), body: (kept) => ({ secret: kept.ticket.secret }) }],
  ["confirmTicketEmail", { at: (kept) => ({ code: kept.ticket.code }), body: (kept) => ({ secret: kept.ticket.secret, code: "123456" }) }],
  ["getInbox", { who: TEAM, keep: "inbox" }],
  ["getTicketCase", { who: TEAM, at: (kept) => ({ code: kept.ticket.code }), keep: "case" }],
  [
    "handleTicket",
    { who: TEAM, at: (kept) => ({ code: kept.ticket.code }), body: (kept) => ({ do: "answer", seen: kept.case.details.seen, message: "Danke" }) },
  ],
  ["linkIssue", { who: TEAM, at: { code: "T8WK3C" }, body: { seen: SOON, message: "Ist bei der Entwicklung." } }],
  ["withdrawTicket", { at: (kept) => ({ code: kept.ticket.code }), body: (kept) => ({ secret: kept.ticket.secret }) }],
  ["getVerificationCase", { who: TEAM, at: { id: "beispiel-h" }, keep: "card" }],
  [
    "decideVerification",
    {
      who: TEAM,
      at: { id: "beispiel-h" },
      body: ({ card: { details } }) => ({
        decision: "confirm",
        seen: details.seen,
        proofs: details.proofs.map(({ id }) => ({ id, strength: "strong" })),
        organisation: { name: "Beispiel-Hochschule", audience: "staff", staff_page: "https://beispiel-hochschule.ch/team" },
      }),
    },
  ],
  ["getEditionCase", { who: TEAM, at: { code: "Q5KB9T", number: 2 } }],
  ["getComputeQueue", { who: TEAM, keep: "queue" }],
  ["saveResult", { who: TEAM, at: { code: "Q5KB9T", number: 2 }, body: (kept) => ({ basis: kept.queue.items[0].basis, calibration: [1] }) }],
  ["decideEdition", { who: TEAM, at: { code: "Q5KB9T", number: 2 }, body: { decision: "approve" } }],
  ["withdrawEdition", { who: G, at: { id: OWN, number: 2 }, body: { what: "published" } }],
  ["withdrawConsent", { who: G, at: { purpose: "publish" } }],
  ["findPeople", { who: TEAM, query: { query: "Beispielperson" } }],
  ["getPersonCase", { who: TEAM, at: { id: "beispiel-a" } }],
  ["decidePerson", { who: TEAM, at: { id: "beispiel-a" }, body: { decision: "block", reason: "Probe" } }],
  ["listInvitations", { who: TEAM }],
  ["invite", { who: TEAM, keep: "invitation" }],
  ["cancelInvitation", { who: TEAM, at: (kept) => ({ id: kept.invitation.id }) }],
  ["getStatus", { who: TEAM }],
  ["setSwitch", { who: TEAM, at: { name: "chat" } }],
  ["setSetting", { who: TEAM, at: { name: "chat_per_day" }, body: { value: "50", reason: "Beispiel" } }],
  ["getAuditLog", { who: TEAM }],
  ["deleteAccount", { who: "beispiel-i" }],
];

test("ein Rundgang durch alle Aufrufe: jede Antwort passt zur Schnittstelle", async (t) => {
  t.after(serveFiles()); // die KI liest die Wissensbasis der Seite
  const wrong = [];
  assert.deepEqual(TOUR.map(([id]) => id).sort(), CALLS.map((call) => call.id).sort());
  const kept = {};
  const fill = (value) => (typeof value === "function" ? value(kept) : value);
  for (const [id, { who = "", stay = false, at = {}, body = {}, query = {}, keep = null }] of TOUR) {
    const call = callOf(id);
    if (!stay) preview.be(who, { freshUntil: SOON });
    const place = fill(at);
    const path = call.path.replace(/\{(\w+)\}/g, (_, name) => encodeURIComponent(place[name] ?? exampleOf(call.params[name])));
    const search = {
      ...Object.fromEntries(
        Object.entries(call.query)
          .filter(([, entry]) => entry.required)
          .map(([name, entry]) => [name, exampleOf(entry.form)]),
      ),
      ...query,
    };
    const input = call.body ? { ...exampleOf(call.body), ...fill(body) } : null;
    if (input) assert.deepEqual(problemsOf(call.body, input), [], `${id}: Eingabe des Tests`);
    let result;
    try {
      result = await answer(call.method, Object.keys(search).length ? `${path}?${new URLSearchParams(search)}` : path, input);
    } catch (error) {
      wrong.push(error.message); // alle Mängel auf einmal nennen
      continue;
    }
    assert.ok(result.status in call.answers && result.status < 300, `${id}: ${result.status} ${JSON.stringify(result.body)}`);
    if (call.stream) {
      let events = 0;
      for await (const event of result.events) {
        assert.deepEqual(problemsOf(call.stream, event), [], `${id}: ${JSON.stringify(event)}`);
        events += 1;
      }
      assert.ok(events > 1);
    } else if (call.answers[result.status] === null) assert.equal(result.body, null, id);
    else assert.deepEqual(problemsOf(call.answers[result.status], result.body), [], id);
    if (keep) kept[keep] = result.body;
  }
  assert.deepEqual(wrong, []);
});

test("eine falsche Eingabe lehnt er ab wie der Server und nennt das Feld", async () => {
  preview.be(G, { freshUntil: SOON });
  const attempts = [
    ["PUT", "/profile", { display_name: "Beispielperson G", revision: 1, role: "team" }, 422, "role"],
    ["PUT", "/profile", { display_name: "B", revision: 1 }, 422, "display_name"],
    ["PUT", "/profile", null, 422, null],
    ["PUT", "/profile", { display_name: "Beispielperson G", revision: 1, about: "x".repeat(200_000) }, 413, null],
    ["GET", "/notes?document=a&document=b", null, 422, "document"],
    ["DELETE", "/notes/%E0%A4%A", null, 404, null],
    ["DELETE", `/notes/${"a".repeat(20)}%00`, null, 404, null],
    ["DELETE", "/notes/", null, 404, null],
    ["GET", "/public/documents", null, 422, "kind"],
    ["GET", "/public/documents?kind=proposal&farbe=blau", null, 422, "farbe"],
    ["GET", "/public/documents/klein1", null, 404, null],
    ["GET", "/gibt-es-nicht", null, 404, null],
  ];
  for (const [method, path, body, status, field] of attempts) {
    const result = await answer(method, path, body);
    assert.deepEqual([result.status, result.body.error.field], [status, field], path);
  }
});

test("zwei Geräte: Wer mit altem Stand speichert, bekommt den neuen und überschreibt nichts", async () => {
  preview.be(G);
  const path = `/documents/${OWN}`;
  const draft = proposal();
  assert.equal((await answer("PUT", path, { title: "Handy", draft, revision: 1 })).status, 200);
  const late = await answer("PUT", path, { title: "Laptop", draft, revision: 1 });
  assert.equal(late.status, 409);
  assert.equal(late.body.title, "Handy");
  assert.deepEqual(problemsOf(callOf("saveDocument").answers[409], late.body), []);
  assert.equal((await answer("GET", path)).body.title, "Handy");
});

test("was wartet, zurückgezogen oder fremd ist, sieht niemand", async () => {
  preview.be(G);
  assert.equal((await answer("POST", `/documents/${OWN}/editions/1/withdraw`, { what: "published" })).status, 200);
  preview.be("");
  const { body } = await answer("GET", "/public/documents?kind=proposal&lot=7");
  assert.equal(body.items.length, 6);
  assert.ok(!body.items.some((card) => card.code === "Q5KB9T"));
  const hint = await answer("GET", "/public/documents/Q5KB9T");
  assert.equal(hint.body.state, "withdrawn");
  assert.equal(hint.body.title, undefined);
  preview.be("beispiel-a");
  assert.equal((await answer("GET", `/documents/${OWN}`)).status, 404);
});

test("dasselbe Los gibt dieselbe Reihenfolge, ein anderes eine andere", async () => {
  const order = async (lot) => (await answer("GET", `/public/documents?kind=proposal&lot=${lot}`)).body.items.map((card) => card.code).join(" ");
  assert.equal(await order(4711), await order(4711));
  const seen = new Set();
  for (let lot = 1; lot <= 40; lot += 1) seen.add(await order(lot));
  assert.ok(seen.size > 30, `nur ${seen.size} verschiedene Reihenfolgen`);
});

test("eine gespielte Störung trifft jeden Aufruf", async () => {
  for (const code of ["paused", "too_many", "unavailable"]) {
    preview.break(code);
    const { status, body } = await answer("GET", "/public/outcomes");
    assert.ok(status >= 400);
    assert.equal(body.error.code, code);
    assert.equal(body.error.retry_after, 60);
  }
  preview.break("offline");
  assert.deepEqual(await answer("GET", "/public/outcomes"), { status: 502, body: null });
});

test("jede Beispielperson heisst so, dass sie niemand verwechselt", () => {
  for (const account of ACCOUNTS) assert.match(account.name, /^Beispielperson [A-Z]$/);
});
