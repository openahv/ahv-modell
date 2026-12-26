// Jeder Eintrag im Protokoll sagt, warum. Sonst weiss nach drei Jahren niemand mehr, weshalb jemand freigab, verbarg oder einlud. Hier löst ein Mensch jede
// Handlung einmal aus, die es gibt. Kommt eine neue dazu, fehlt sie hier, und der Test wird rot. Einen leeren Grund nimmt auch die Datenbank nicht an.
//
// Und nichts bleibt aus: Die Liste der Aufrufe kommt aus der Schnittstelle. Was dort mit dem Recht «team» steht, schreibt eine Zeile oder steht mit einem Grund
// in WITHOUT_LINE.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";
import { FIXED } from "../../../web/static/js/plattform/verwaltung/gruende.js";
import { run } from "../../betrieb/befehl.js";
import { audit } from "../../src/kern/index.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { CALLS, FORMS } from "../../src/rahmen/aufrufe.js";
import { addMember } from "../hilfe/anmeldung.js";
import { newAccount } from "../hilfe/konto.js";
import { report } from "../hilfe/meldung.js";
import { propose, resultFor, start } from "../vorschlaege/hilfe.js";

const TEXTS = parse(readFileSync(new URL("../../../web/texts/de/plattform/verwaltung.yaml", import.meta.url), "utf8"));
const PRIVATE = "Geheimwort"; // steht in jedem Text, den eine Person schreibt. Im Protokoll darf es nirgends vorkommen
const NAME = "Beispielperson";
const RULE = { rule: "privat", reason: `${NAME} Eins nennt eine Adresse.` };

const TEAM_CALLS = CALLS.filter(({ right }) => right === "team");
const callAt = (method, path) =>
  TEAM_CALLS.find((call) => call.method === method && new RegExp(`^${call.path.replace(/\{\w+\}/g, "[^/]+")}$`).test(path.split("?")[0]));
const lines = () => db.value("SELECT count(*) FROM audit_log");

/** Schreibt mit, welcher Aufruf des Teams gelang, welcher Entscheid darin stand und wie viele Zeilen im Protokoll danach mehr waren. */
const watched = (by, calls) =>
  Object.assign(async (method, path, body) => {
    const before = await lines();
    const answer = await by(method, path, body);
    if (answer.status < 300) calls.push({ id: callAt(method, path).id, method, said: body?.decision ?? body?.do, added: (await lines()) - before });
    return answer;
  }, by);

/** Eine Person mit einem Vorschlag, der wartet, zwei im Team und jemand, der meldet. */
async function scene() {
  const server = await start({ pause: false });
  const [person, other] = [await server.member("p1"), await server.member("p2")];
  const calls = [];
  const [team, second] = [watched(await server.team("team"), calls), watched(await server.team("team-2"), calls)];
  // Ein Name wie im Betrieb, ohne Ziffer
  await db.run("UPDATE profile SET display_name = ? WHERE member_id = 'p1'", `${NAME} Eins`);
  await db.run("UPDATE verification SET confirmed_name = ? WHERE member_id = 'p1'", `${NAME} Eins`);
  const one = await propose(person, { title: `Vorschlag ${PRIVATE}` });
  assert.equal((await one.submit()).status, 201);
  const ok = async (answer, status = 204) => {
    const { status: got, text, body } = await answer;
    assert.equal(got, status, text);
    advanceClock({ minutes: 1 });
    return body;
  };
  const edition = (decision, number = 1, by = team) => ok(by("POST", `/admin/editions/${one.code}/${number}`, decision));
  const s = {
    ...{ server, person, other, team, second, one, ok, edition, calls },
    async publish() {
      await ok(team("PUT", `/admin/results/${one.code}/1`, await resultFor(server, one.code, 1)));
      await edition({ decision: "approve" });
    },
    people: async (decision, id = "p1", by = team) => ok(by("POST", `/admin/people/${id}`, decision)),
    send: async (more = {}, by = other) => ok(by("POST", "/tickets", report({ with_account: true, body: `Text ${PRIVATE}`, ...more })), 201),
    look: async (code, by = team) => (await ok(by("GET", `/admin/tickets/${code}`), 200)).details,
    async ticket(code, decision, by = team) {
      return ok(by("POST", `/admin/tickets/${code}`, { seen: (await s.look(code, by)).seen, ...decision }), 200);
    },
    async reportedLink() {
      const { share_token } = await ok(one.share({ on: true }), 200);
      return s.send({ kind: "private_data", subject: `entwurf:${one.code}`, share_token });
    },
    gate: (decision, by = team) => ok(by("POST", `/admin/drafts/${one.code}`, decision)),
    /** Wer noch nicht bestätigt ist, mit einem Beleg, der auf das Team wartet. */
    async waiting() {
      await addMember("p3");
      const proof =
        "INSERT INTO verification (id, member_id, method, strength, status, requested_at, submitted_at) VALUES ('beleg', 'p3', 'call', 'strong', 'pending', ?1, ?1)";
      await db.run(proof, clock.now());
      const { details } = await ok(team("GET", "/admin/verifications/p3"), 200);
      return (decision) => ok(team("POST", "/admin/verifications/p3", { seen: details.seen, ...decision }));
    },
    /** Die Person ändert ihr Profil. Danach entscheidet das Team über das, was es gesehen hat. */
    async profile(change) {
      const { revision, display_name } = await ok(person("GET", "/profile"), 200);
      await ok(person("PUT", "/profile", { display_name, revision, ...change }), 200);
      const { profile } = (await ok(team("GET", "/admin/people/p1"), 200)).details;
      const seen = profile?.seen ?? (await ok(team("GET", "/admin/people/p1"), 200)).details.seen;
      return (decision) => s.people({ seen, ...decision });
    },
    async command(line, answers = []) {
      const lines = [];
      const tools = { say: (text) => lines.push(text), ask: async () => answers.shift() ?? "", askSecret: async () => "" };
      const status = await run(line.split(" "), {
        ...tools,
        open: async () => ({ environment: server.environment, folder: null, close: async () => {} }),
        values: {},
      });
      assert.equal(status, 0, lines.join("\n"));
    },
  };
  return s;
}

const STEPS = {
  "edition.approve": (s) => s.publish(),
  "edition.reject": (s) => s.edition({ decision: "reject", ...RULE }),
  async "edition.hide"(s) {
    await s.publish();
    await s.edition({ decision: "hide", ...RULE });
  },
  async "edition.show"(s) {
    await STEPS["edition.hide"](s);
    await s.edition({ decision: "show" });
  },
  async "edition.statement"(s) {
    await s.publish();
    await s.edition({ decision: "statement", statement: { text: `Stimmt nicht. ${PRIVATE}`, by: `${NAME} Q` } });
  },
  async "edition.statement_gone"(s) {
    await STEPS["edition.statement"](s);
    await s.edition({ decision: "statement", statement: { text: "", by: "" } });
  },
  async "edition.text_ok"(s) {
    await s.publish();
    assert.equal(
      (await s.ok(s.one.submit({ summary: `Anders gesagt. ${PRIVATE}` }), 201)).state,
      "public",
      "wer nur den Text ändert, erscheint sofort",
    );
    await s.edition({ decision: "text_ok" }, 2);
  },
  async "draft.close"(s) {
    await s.reportedLink();
    await s.gate({ decision: "hide", ...RULE });
  },
  async "draft.open"(s) {
    await STEPS["draft.close"](s);
    await s.gate({ decision: "show" });
  },
  async "draft.read"(s) {
    const { evidence } = await s.look((await s.reportedLink()).code);
    assert.ok(evidence.text);
  },
  "result.store": async (s) => s.ok(s.team("PUT", `/admin/results/${s.one.code}/1`, await resultFor(s.server, s.one.code, 1))),
  async "result.correct"(s) {
    await s.publish();
    const wrong = await resultFor(s.server, s.one.code, 1);
    const { base } = wrong.result.runs;
    base.yearly.fund_ratio[2050 - base.years.from] += 1 / 0.12; // ein Monat mehr, im Ergebnis und auf der Karte
    wrong.card.fund_months["2050"] += 1;
    await s.ok(s.team("PUT", `/admin/results/${s.one.code}/1`, { ...wrong, correction: `Falscher Browser bei ${NAME} Eins` }));
  },
  "account.confirm": async (s) => (await s.waiting())({ decision: "confirm", proofs: [{ id: "beleg", strength: "strong" }] }),
  "account.reject": async (s) => (await s.waiting())({ decision: "reject", reason: `${NAME} p3 war nicht erreichbar.` }),
  "account.approve_changes": async (s) => (await s.profile({ headline: `Forschung ${PRIVATE}` }))({ decision: "approve" }),
  "account.reject_changes": async (s) =>
    (await s.profile({ headline: `Forschung ${PRIVATE}` }))({ decision: "reject", fields: ["headline"], reason: "Das ist Werbung." }),
  "account.rename": async (s) => (await s.profile({ display_name: `${NAME} Neu` }))({ decision: "approve" }),
  "account.text_ok": async (s) => (await s.profile({ about: `Über mich ${PRIVATE}` }))({ decision: "text_ok" }),
  "account.revoke": (s) => s.people({ decision: "revoke", ...RULE }),
  "account.hide": (s) => s.people({ decision: "hide", ...RULE }),
  async "account.show"(s) {
    await STEPS["account.hide"](s);
    await s.people({ decision: "show" });
  },
  "account.block": (s) => s.people({ decision: "block", reason: `${NAME} Eins hat gedroht.` }),
  async "account.unblock"(s) {
    await STEPS["account.block"](s);
    await s.people({ decision: "unblock", reason: "geklärt" });
  },
  "account.end_sessions": (s) => s.people({ decision: "end_sessions", reason: "Gerät gestohlen" }),
  "account.reset_factors": (s) => s.people({ decision: "reset_factors", reason: "Handy verloren" }),
  "account.accept_invitation": (s) => newAccount(s.server, "neu@beispiel.test", { role: "team" }),
  "account.erase": (s) => s.ok(s.person("DELETE", "/account")),
  "account.end_team": (s) => s.command("team-beenden team-2@beispiel.test", ["ja"]),
  "account.change_mail": (s) => s.command("konto-adresse p1@beispiel.test neu@beispiel.test", ["ja"]),
  "invitation.create": (s) =>
    s.ok(s.team("POST", "/admin/invitations", { email: "person@beispiel-hochschule.test", organisation: `Hochschule ${PRIVATE}` }), 201),
  async "invitation.cancel"(s) {
    const { id } = await STEPS["invitation.create"](s);
    await s.ok(s.team("DELETE", `/admin/invitations/${id}`));
  },
  "ticket.take": async (s) => s.ticket((await s.send()).code, { do: "take" }),
  async "ticket.take_over"(s) {
    const { code } = await s.send();
    await s.ticket(code, { do: "take" });
    await s.ticket(code, { do: "take", over: true }, s.second);
  },
  "ticket.answer": async (s) => s.ticket((await s.send()).code, { do: "answer", message: `Danke, ${NAME} p2.` }),
  "ticket.ask": async (s) => s.ticket((await s.send()).code, { do: "ask", message: "Welche Zahl?" }),
  "ticket.close": async (s) => s.ticket((await s.send()).code, { do: "close", result: "explained", message: "So ist es." }),
  async "ticket.outcome"(s) {
    const { code } = await s.send();
    await s.ticket(code, { do: "close", result: "fixed", message: "Danke.", outcome: "Die Zahl ist berichtigt.", outcome_public: true });
    await s.ticket(code, { do: "outcome", outcome: "Die Zahl stimmt wieder." });
  },
  async "ticket.merge"(s) {
    const [first, other] = [await s.send(), await s.send({ subject: "zahl:andere" })];
    await s.ticket(first.code, { do: "merge", into: other.code });
  },
  async "ticket.issue"(s) {
    const { code } = await s.send();
    const { seen } = await s.look(code);
    await s.ok(s.team("POST", `/admin/tickets/${code}/issue`, { number: 7, seen, message: "Wir schauen es an." }));
  },
  "ticket.show_contact": async (s) => s.ok(s.team("GET", `/admin/tickets/${(await s.send()).code}?contact=question`), 200),
  "switch.set": (s) => s.ok(s.team("PUT", "/admin/switches/chat", { on: false, reason: "zu teuer" })),
  "setting.set": (s) => s.ok(s.team("PUT", "/admin/settings/chat_per_day", { value: "50", reason: "zu teuer" })),
  "gate.close": (s) => s.command("riegel-zu Probe"),
  async "gate.open"(s) {
    await STEPS["gate.close"](s);
    await s.command("riegel-auf");
  },
};
/** Das tut die Seite von selbst. «list.forget» braucht eine zurückgesetzte Datenbank, das geht in tests/betrieb/befehle.test.js. */
const BY_ITSELF = [
  "account.expire",
  "backup.missing",
  "backup.restored",
  "chat.stopped",
  "inbox.due",
  "limit.warn",
  "list.forget",
  "ticket.issue_closed",
];

test("hier steht jede Handlung, die im Protokoll vorkommen kann", () => {
  const known = Object.keys(TEXTS)
    .filter((key) => key.startsWith("tat."))
    .map((key) => key.slice(4));
  assert.deepEqual([...Object.keys(STEPS), ...BY_ITSELF].sort(), known.sort());
});

const done = new Map();
/** Löst eine Handlung aus, höchstens einmal je Lauf. Zurück kommt, was danach im Protokoll steht, und jeder Aufruf des Teams dazu. */
async function perform(action) {
  if (!done.has(action)) {
    const s = await scene();
    await STEPS[action](s);
    done.set(action, { rows: await db.all("SELECT action, reason FROM audit_log"), calls: s.calls });
  }
  return done.get(action);
}

for (const action of Object.keys(STEPS))
  test(`im Protokoll steht ein Grund, ohne Namen und ohne Worte der Person: ${action}`, async () => {
    const { rows } = await perform(action);
    assert.ok(
      rows.some((row) => row.action === action),
      `Diese Handlung steht nicht im Protokoll, nur ${rows.map((row) => row.action).join(", ")}`,
    );
    for (const { action: name, reason } of rows) {
      assert.ok(reason.trim(), `${name}: kein Grund`);
      assert.doesNotMatch(reason, new RegExp(`${PRIVATE}|${NAME}|@`), name);
    }
  });

/** Was das Team nur liest und darum keine Zeile braucht, mit dem Grund. Der Test darunter schaut nach, dass wirklich nichts Privates darin steht. */
const WITHOUT_LINE = {
  getInbox: ["/admin/inbox", "zeigt, was auf das Team wartet, und dorthin hat es jemand geschickt"],
  getVerificationCase: ["/admin/verifications/p3", "den Beleg hat die Person zum Prüfen eingereicht, und der Entscheid steht im Protokoll"],
  getEditionCase: ["/admin/editions/{code}/1", "die Fassung hat die Person eingereicht. Was sie vorher zurücknahm, gibt der Aufruf nicht heraus"],
  getComputeQueue: ["/admin/compute?model_fingerprint={fingerprint}", "nur eingereichte Fassungen, ohne die Sätze der Person"],
  findPeople: ["/admin/people?query=beispiel", "nur, was auf dem Profil steht, und der Stand des Kontos"],
  getPersonCase: ["/admin/people/p1", "nur das Profil und was die Person zum Prüfen eingereicht hat, ohne Mail-Adresse"],
  listInvitations: ["/admin/invitations", "die Adressen hat das Team selbst eingetragen"],
  getStatus: ["/admin/status", "nur Zahlen und Schalter"],
  getAuditLog: ["/admin/log", "das Protokoll selbst"],
};

test("jeder Aufruf des Teams aus der Schnittstelle schreibt eine Zeile oder steht mit Grund auf der Ausnahmeliste", async () => {
  const calls = [];
  for (const action of Object.keys(STEPS)) for (const call of (await perform(action)).calls) calls.push({ action, ...call });
  // Derselbe Aufruf kann einmal schreiben und einmal nicht, darum zählt jeder einzelne
  const silent = calls.filter(({ method, added }) => method !== "GET" && added === 0).map(({ action, id }) => `${id} bei ${action}`);
  assert.deepEqual(silent, [], "änderte etwas, und im Protokoll steht nichts");
  const kinds = TEAM_CALLS.map(({ body }) => FORMS[body?.$ref]?.properties).flatMap((form) => (form?.decision ?? form?.do)?.enum ?? []);
  const said = new Set(calls.map((call) => call.said));
  assert.deepEqual(
    [...new Set(kinds)].filter((kind) => !said.has(kind)),
    [],
    "diesen Entscheid löst hier noch niemand aus",
  );
  const written = new Set(calls.filter(({ added }) => added > 0).map(({ id }) => id));
  const missing = TEAM_CALLS.filter(({ id }) => !written.has(id) && !Object.hasOwn(WITHOUT_LINE, id)).map(({ id }) => id);
  assert.deepEqual(missing, [], "ändert etwas oder zeigt Privates, und im Protokoll steht nichts");
  for (const [id, [, why]] of Object.entries(WITHOUT_LINE)) {
    assert.equal(TEAM_CALLS.find((call) => call.id === id)?.method, "GET", `${id}: Ohne Zeile geht nur, was nichts ändert`);
    assert.ok(why && !written.has(id), id);
  }
});

test("was auf der Ausnahmeliste steht, zeigt nichts Privates", async () => {
  const s = await scene();
  await s.waiting();
  await s.publish();
  const secrets = { draft: "Entwurfswort", mail: "leise@beispiel.test", name: "Beispielperson Leise" };
  // Nach dem Einreichen schreibt die Person weiter, und jemand ohne Konto meldet den Entwurf
  await s.one.edit(({ draft }) => {
    draft.steps[0].why = `Noch ein ${secrets.draft} dazu.`;
  });
  const { share_token } = await s.ok(s.one.share({ on: true }), 200);
  const about = { kind: "private_data", subject: `entwurf:${s.one.code}`, share_token, reporter_name: secrets.name, reply_email: secrets.mail };
  const { code } = await s.ok(s.server.call("POST", "/tickets", report(about)), 201);
  const mails = await db.all("SELECT email FROM auth_user");
  const words = [...Object.values(secrets), ...mails.map(({ email }) => email)];
  const read = async (path) => {
    const { status, text } = await s.team("GET", path.replace("{code}", s.one.code).replace("{fingerprint}", s.server.model("chart").fingerprint));
    assert.equal(status, 200, text);
    return words.filter((word) => text.includes(word));
  };
  assert.deepEqual(await read(`/admin/tickets/${code}`), [secrets.draft], "die Probe findet, was im Fall steht. Das ist im Protokoll");
  for (const [id, [path]] of Object.entries(WITHOUT_LINE)) assert.deepEqual(await read(path), [], id);
});

test("ohne Grund entsteht kein Eintrag, weder im Server noch in der Datenbank", async () => {
  await start();
  for (const reason of [undefined, "", "  "]) assert.throws(() => audit("system", "edition.hide", "vorschlag:K7M2QX/1", reason), /fehlt der Grund/);
  const insert = "INSERT INTO audit_log (at, actor_id, action, object, reason) VALUES (?, 'team', 'edition.approve', 'vorschlag:K7M2QX/1', ?)";
  await assert.rejects(db.run(insert, clock.now(), " "));
  assert.equal(await db.value("SELECT count(*) FROM audit_log"), 0);
});

const reasonOf = (action) => db.value("SELECT reason FROM audit_log WHERE action = ? ORDER BY id DESC LIMIT 1", action);

test("ein eigener Satz ersetzt den festen, und ein Name darin fällt weg", async () => {
  const s = await scene();
  await s.ok(s.team("PUT", `/admin/results/${s.one.code}/1`, await resultFor(s.server, s.one.code, 1)));
  await s.edition({ decision: "approve", reason: `  Quelle mit ${NAME} Eins\n geklärt.  ` });
  assert.equal(await reasonOf("edition.approve"), "Quelle mit … … geklärt.");
  await s.edition({ decision: "hide", ...RULE });
  assert.equal(await reasonOf("edition.hide"), RULE.rule, "der Satz an die Person steht nie im Protokoll");
  await s.edition({ decision: "show", reason: "Die Adresse ist weg." });
  assert.equal(await reasonOf("edition.show"), "Die Adresse ist weg.");
  await s.edition({ decision: "hide", ...RULE });
  await s.edition({ decision: "show", reason: "   " });
  assert.equal(await reasonOf("edition.show"), FIXED["edition.show"]);
});

test("nach einem Einspruch steht von selbst die Nummer des Falls da: Fassung, Link und Profil", async () => {
  const s = await scene();
  const appeal = async (subject) => (await s.send({ kind: "appeal", subject }, s.person)).code;
  await s.publish();
  await s.edition({ decision: "hide", ...RULE });
  const edition = await appeal(`vorschlag:${s.one.code}/1`);
  await s.edition({ decision: "show" }, 1, s.second);
  assert.equal(await reasonOf("edition.show"), `nach Einspruch, Fall ${edition}`);

  for (const by of [s.team, s.second]) await by.signIn(); // Entscheiden braucht einen frischen Faktor
  await s.reportedLink();
  await s.gate({ decision: "hide", ...RULE });
  const link = await appeal(`entwurf:${s.one.code}`);
  await s.gate({ decision: "show" }, s.second);
  assert.equal(await reasonOf("draft.open"), `nach Einspruch, Fall ${link}`, "nicht der Fall zur Fassung, obwohl der noch offen ist");

  for (const by of [s.team, s.second]) await by.signIn();
  await s.people({ decision: "hide", ...RULE });
  const profile = await appeal("person");
  await s.people({ decision: "show" }, "p1", s.second);
  assert.equal(await reasonOf("account.show"), `nach Einspruch, Fall ${profile}`);
});
