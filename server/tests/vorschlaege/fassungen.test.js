// Fassungen: einreichen, sofort erscheinen oder warten, zurückziehen, entscheiden. Was dabei nie geschehen darf, steht hier zuerst.

import assert from "node:assert/strict";
import { test } from "node:test";
import { compareLists, goneBefore } from "../../src/kern/loeschliste.js";
import { decideEdition, editionsOf, nextEdition } from "../../src/oeffentlich/fassungen.js";
import { caseOf, cases, exportFor, noticesFor } from "../../src/oeffentlich/index.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { sendQueued } from "../../src/plattform/warteliste.js";
import { mailText } from "../../src/rahmen/bausteine.js";
import { approve, contentOf, moreMonths, propose, resultFor, start } from "./hilfe.js";

const TEAM = { id: "team" };
// Spätere Stufen einer Reform stehen im Rechner unter «then». Als Name in einem Objekt verbietet es die Prüfung des Codes, darum so.
const staged = (later) => JSON.parse(`{"reform": {"value": 1.9, "start": 2030, "then": ${JSON.stringify(later)}}}`);
const fails = (code, field) => (error) => error.name === "ApiError" && error.code === code && (field === undefined || error.field === field);
const errorOf = ({ status, body }) => [status, body?.error?.code, body?.error?.field ?? null];

/** Ein Server, eine Person mit einem freigegebenen Vorschlag und das Team. */
async function published() {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person);
  await one.submit();
  await approve(server, team, one.code, 1);
  return { server, person, team, one };
}
const tellTeam = (one, about = "p1", kind = "threat") =>
  db.run(
    `INSERT INTO ticket (id, code, secret_hash, client_key, kind, body, context, state, document_id, about_id, evidence, due_at, created_at, updated_at)
     VALUES ('meldung-eins', 'M23456', 'x', 'y', ?, 'Beispiel', '{}', 'new', ?, ?, 'Beispiel', ?, ?, ?)`,
    kind,
    one.id,
    about,
    clock.now(),
    clock.now(),
    clock.now(),
  );

test("die erste Fassung wartet, friert alles ein und erscheint erst mit Ergebnis und Entscheid", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person, { title: "Ein Vorschlag " });
  assert.deepEqual((await one.read()).next_edition, { waits: true, because: ["new"], answer_by: "2027-03-05T10:00:00.000Z" });
  const { status, body } = await one.submit({ change_note: " neu " });
  assert.equal(status, 201);
  assert.deepEqual(body, {
    number: 1,
    state: "waiting",
    title: "Ein Vorschlag ",
    summary: "Kurz gesagt.",
    change_note: "neu",
    submitted_at: "2027-03-01T10:00:00.000Z",
    published_at: null,
    ended_at: null,
    answer_by: "2027-03-05T10:00:00.000Z",
    reason_code: null,
    reason: null,
    can_object_until: null,
    card: null,
    card_now: null,
  });
  const row = await db.one("SELECT * FROM edition");
  assert.equal(row.content, JSON.stringify((await one.read()).draft), "sonst stimmt «seither geändert» nicht");
  assert.equal(row.author_name, "Beispielperson p1");
  assert.equal(row.author_headline, "Tätigkeit");
  assert.equal(row.author_interests, "[]");
  assert.equal((await one.read()).changed_since_edition, false);

  await assert.rejects(decideEdition(one.code, 1, { decision: "approve" }, TEAM), fails("result_missing"));
  await approve(server, team, one.code, 1);
  const after = await one.read();
  assert.equal(after.status, "public");
  assert.equal(after.public_edition, 1);
  assert.equal(after.editions[0].state, "public");
  assert.notEqual(after.editions[0].card, null);
  assert.equal(after.editions[0].card_now, null);
  assert.deepEqual(await db.one("SELECT actor_id, action, object, reason FROM audit_log WHERE action LIKE 'edition.%'"), {
    actor_id: "team",
    action: "edition.approve",
    object: `vorschlag:${one.code}/1`,
    reason: "Zahlen nachgerechnet, keine Regel verletzt",
  });
});

test("ein Ergebnis von einem früheren Stand des Modells genügt nicht zum Freigeben", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person);
  await one.submit();
  await team("PUT", `/admin/results/${one.code}/1`, await resultFor(server, one.code, 1));
  server.newModel("b", "2.1.0");
  await assert.rejects(decideEdition(one.code, 1, { decision: "approve" }, TEAM), fails("result_missing"));
});

test("eine verlorene Antwort: Dasselbe nochmals einreichen gibt keine zweite Fassung", async () => {
  const server = await start();
  const person = await server.member("p1");
  const one = await propose(person);
  const [first, second] = [await one.submit(), await one.submit()];
  assert.equal(second.status, 201);
  assert.deepEqual(second.body, first.body);
  assert.equal(await db.value("SELECT count(*) FROM edition"), 1);
  assert.equal(await db.value("SELECT count(*) FROM consent WHERE purpose = 'publish'"), 1);
});

test("zwei Fenster reichen zugleich ein: Es gibt eine Fassung oder einen Konflikt, nie zwei gleiche Nummern", async () => {
  const server = await start();
  const person = await server.member("p1");
  const one = await propose(person);
  const request = await one.request();
  const answers = await Promise.all([1, 2, 3].map((n) => person("POST", `/documents/${one.id}/editions`, { ...request, summary: `Fenster ${n}` })));
  const good = answers.filter(({ status }) => status === 201);
  assert.ok(good.length >= 1);
  for (const other of answers.filter(({ status }) => status !== 201)) assert.deepEqual(errorOf(other), [409, "conflict", null]);
  assert.equal(await db.value("SELECT count(*) FROM edition WHERE state = 'waiting' AND withdrawn_at IS NULL"), 1);
  assert.equal(await db.value("SELECT count(DISTINCT number) = count(*) FROM edition"), 1);
});

test("einreichen geht nur mit dem Stand, den die Person gesehen hat", async () => {
  const server = await start();
  const one = await propose(await server.member("p1"));
  const old = await one.request();
  await one.edit((now) => {
    now.title = "Anders";
  });
  assert.deepEqual(errorOf(await one.submit({ revision: old.revision })), [409, "conflict", null]);
});

test("ohne Titel, Zusammenfassung, Einwilligung oder Interessen erscheint nichts", async () => {
  const server = await start();
  const person = await server.member("p1");
  const one = await propose(person, { title: "Ab" });
  assert.deepEqual(errorOf(await one.submit()), [422, "invalid", "title"]);
  await one.edit((now) => {
    now.title = "Lang genug";
  });
  assert.deepEqual(errorOf(await one.submit({ summary: "   " })), [422, "invalid", "summary"]);
  assert.deepEqual(errorOf(await one.submit({ consent: { text_version: "2020-01" } })), [422, "consent_missing", "consent"]);
  assert.deepEqual(errorOf(await one.submit({ license: "CC0" })), [422, "invalid", "license"]);
  assert.deepEqual(errorOf(await one.submit({ on_behalf: true })), [422, "invalid", "on_behalf"]);
  await db.run("UPDATE profile SET interests = NULL WHERE member_id = 'p1'");
  assert.deepEqual(errorOf(await one.submit()), [422, "interests_missing", "interests"]);
  assert.equal(await db.value("SELECT count(*) FROM edition"), 0);
  assert.equal(await db.value("SELECT count(*) FROM consent WHERE purpose = 'publish'"), 0);
});

test("wer nicht bestätigt ist, im Team ist oder ein fremdes Dokument nimmt, reicht nichts ein", async () => {
  const server = await start();
  const [person, other, unknown] = [await server.member("p1"), await server.member("p2"), await server.member("p3", { verified: false })];
  const one = await propose(person);
  const request = await one.request();
  assert.deepEqual(errorOf(await other("POST", `/documents/${one.id}/editions`, request)), [404, "not_found", null]);
  const mine = await propose(unknown);
  assert.deepEqual(errorOf(await mine.submit()), [403, "not_verified", null]);
  assert.deepEqual(errorOf(await mine.share({ on: true })), [403, "not_verified", null]);
  await db.run("UPDATE member SET role = 'team' WHERE id = 'p2'");
  await other.signIn();
  const theirs = await propose(other);
  assert.deepEqual(errorOf(await theirs.submit()), [403, "not_allowed", null]);
});

test("Fälschungen: Zahlen im Inhalt und unmögliche Werte nimmt der Server nicht an", async () => {
  const server = await start();
  const person = await server.member("p1");
  const lever = "vat_ahv_standard_rate_points";
  const withValue = (value) => (content) => {
    content.settings.values[lever] = value;
  };
  const forged = [
    withValue({ reform: { value: 1.9, start: 2030, result: 123456 } }),
    withValue({ reform: { value: 1.9, start: 2030 }, fund_ratio: 999 }),
    withValue({ reform: { value: 99, start: 2030 } }),
    withValue({ reform: { value: -1, start: 2030 } }),
    withValue({ reform: { value: 1.9, start: 1 } }),
    withValue(staged([{ value: 2, start: 2040, fund: 1 }])),
    withValue(staged({ fund: 1 })),
    withValue("1.9"),
    withValue({}),
    withValue([1.9]),
    withValue(true),
    withValue({ support: 1, near: [{ year: 2040, level: 1, number: 7 }] }),
    (content) => {
      content.settings.values.fund_ratio_2050 = 999;
    },
    (content) => {
      content.settings.values["assumption.neue_renten"] = "999 Prozent";
    },
    (content) => {
      content.settings.values["assumption.erfunden"] = "andere";
    },
    (content) => {
      content.steps[0].written_for = { [lever]: { result: 999 } };
    },
    (content) => {
      content.steps[0].alternatives = [{ id: "x1", text: "", why_not: "", settings: { scenario: "base", values: { [lever]: 99 } } }];
    },
  ];
  for (const [index, change] of forged.entries()) {
    const content = contentOf();
    change(content);
    const one = await propose(person, { content });
    const [status, code, field] = errorOf(await one.submit());
    assert.deepEqual([status, code], [422, "invalid"], `Fälschung ${index}`);
    assert.match(field, /^draft\.(settings|steps\.0\.(written_for|alternatives\.0\.settings))\./, `Fälschung ${index}`);
    assert.equal(await db.value("SELECT count(*) FROM edition"), 0);
    await db.run("DELETE FROM document");
  }
  // Fremde Felder daneben nimmt schon das Speichern nicht an
  for (const more of [{ result: { fund: 1 } }, { card: {} }, { effects: [1] }]) {
    const answer = await person("POST", "/documents", {
      id: "gefaelscht-beispiel-1",
      kind: "proposal",
      title: "Falsch",
      draft: { ...contentOf(), ...more },
    });
    assert.equal(answer.status, 422);
  }
  const one = await propose(person);
  for (const more of [{ card: {} }, { result: {} }, { state: "public" }])
    assert.equal((await one.submit(more)).status, 422, "der Aufruf kennt kein Feld für ein Ergebnis");
});

test("nur Text ist neu: Die Fassung erscheint sofort und übernimmt die Zahlen, das Team schaut nachher hin", async () => {
  const { one } = await published();
  await one.edit((now) => {
    now.draft.turning_point = "Wenn die Löhne stärker steigen.";
  });
  assert.deepEqual((await one.read()).next_edition, { waits: false, because: [], answer_by: null });
  const { body } = await one.submit({ change_note: "Ein Satz mehr" });
  assert.deepEqual([body.number, body.state], [2, "public"]);
  assert.deepEqual(body.card, (await one.read()).editions[1].card);
  assert.deepEqual(await db.all("SELECT number, copied_from FROM edition_result ORDER BY number"), [
    { number: 1, copied_from: null },
    { number: 2, copied_from: 1 },
  ]);
  const [found] = await cases();
  assert.deepEqual([found.kind, found.ref, found.urgency], ["text_check", `${one.code}/2`, "low"]);
  await decideEdition(one.code, 2, { decision: "text_ok" }, TEAM);
  assert.deepEqual(await cases(), []);
  await assert.rejects(decideEdition(one.code, 2, { decision: "text_ok" }, TEAM), fails("conflict"));
});

test("was sonst neu ist, wartet, und die Seite sagt vorher warum", async () => {
  const changes = {
    title: (now) => {
      now.title = "Anderer Titel";
    },
    "numbers Einstellung": (now) => {
      now.draft.settings.values.vat_ahv_standard_rate_points.reform.value = 1.8;
    },
    "numbers Ziel": (now) => {
      now.draft.goal.tests = [{ quantity: "fund_ratio", year: 2040, min: 100 }];
    },
    "numbers Aufteilung": (now) => {
      now.draft.steps[0].levers = [];
    },
    "numbers Marke im Text": (now) => {
      now.draft.turning_point = "Ende 2050 sind es [[q fund_ratio alles 2050]].";
    },
  };
  for (const [name, change] of Object.entries(changes)) {
    const { one } = await published();
    await one.edit(change);
    assert.deepEqual((await one.read()).next_edition.because, [name.split(" ")[0]], name);
    assert.equal((await one.submit()).body.state, "waiting", name);
  }
});

test("eine Marke in der Zusammenfassung gehört zur Grundlage", async () => {
  const { one } = await published();
  assert.equal((await one.submit({ summary: "Ende 2050 [[q fund_ratio alles 2050]]" })).body.state, "waiting");
});

test("neue Angaben zur Person oder eine andere Stimme warten", async () => {
  const { server, one } = await published();
  await db.run("UPDATE profile SET headline = 'Neue Tätigkeit' WHERE member_id = 'p1'");
  assert.deepEqual((await one.read()).next_edition.because, ["person"]);
  assert.equal((await one.submit()).body.state, "waiting");
  await db.run(
    "UPDATE profile SET headline = 'Tätigkeit', speaks_for = 'Beispielverband', speaks_for_confirmed_at = ? WHERE member_id = 'p1'",
    clock.now(),
  );
  assert.equal((await one.submit({ on_behalf: true })).body.state, "waiting");
  assert.equal(await db.value("SELECT author_speaks_for FROM edition ORDER BY number DESC LIMIT 1"), "Beispielverband");
  assert.ok(server);
});

test("nach einem Ablehnen, Verbergen oder Zurückziehen und bei einer dringenden Meldung wartet auch neuer Text", async () => {
  const text = (now) => {
    now.draft.turning_point = `Neu um ${clock.now()}`;
  };
  const before = {
    reject: async (one) => {
      await one.edit((now) => {
        now.title = "Mit einer Drohung";
      });
      await one.submit();
      await decideEdition(one.code, 2, { decision: "reject", rule: "respekt" }, TEAM);
      await one.edit((now) => {
        now.title = "Ein Vorschlag";
      });
      return ["after_decision"];
    },
    hide: async (one) => {
      await decideEdition(one.code, 1, { decision: "hide", rule: "respekt" }, TEAM);
      return ["after_decision"];
    },
    withdraw: async (one) => {
      await one.withdraw(1);
      return ["after_decision"];
    },
    report: async (one) => {
      await tellTeam(one);
      return ["open_report"];
    },
  };
  for (const [name, happen] of Object.entries(before)) {
    const { one } = await published();
    const because = await happen(one);
    advanceClock({ hours: 1 });
    await one.edit(text);
    assert.deepEqual((await one.read()).next_edition.because, because, name);
    assert.equal((await one.submit()).body.state, "waiting", name);
  }
});

test("kommt zwischen Nachsehen und Schreiben eine Meldung dazu, wartet die Fassung, statt verloren zu gehen", async () => {
  const { server, one } = await published();
  await one.edit((now) => {
    now.draft.turning_point = "Neu.";
  });
  const { batch } = server.environment.driver;
  let first = true;
  server.environment.driver.batch = async (steps) => {
    if (first && steps.some(({ sql }) => sql.includes("INSERT INTO edition ("))) {
      first = false;
      await tellTeam(one);
    }
    return batch(steps);
  };
  const { status, body } = await one.submit();
  assert.deepEqual([status, body.state], [201, "waiting"]);
});

test("eine neue Fassung ersetzt die wartende, und die alte wird nie öffentlich", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person);
  await one.submit();
  await one.submit({ summary: "Besser gesagt." });
  assert.deepEqual(
    (await one.read()).editions.map(({ number, state }) => [number, state]),
    [
      [2, "waiting"],
      [1, "withdrawn"],
    ],
  );
  assert.deepEqual(
    (await cases()).map(({ ref }) => ref),
    [`${one.code}/2`],
  );
  assert.deepEqual(errorOf(await team("PUT", `/admin/results/${one.code}/1`, await resultFor(server, one.code, 1))), [409, "conflict", null]);
  await assert.rejects(decideEdition(one.code, 1, { decision: "approve" }, TEAM), fails("conflict"));
});

test("zurückziehen: Wartendes nur für sich, Erschienenes alles zusammen, und es steht auf der Löschliste", async () => {
  const { one } = await published();
  await one.edit((now) => {
    now.title = "Zweiter Titel";
  });
  await one.submit();
  const waiting = await one.withdraw(2);
  assert.deepEqual([waiting.status, waiting.body.state], [200, "withdrawn"]);
  assert.equal((await one.read()).status, "public");
  assert.equal(await goneBefore(one.id, "withdrawn"), false);

  await one.submit({ summary: "Nochmals." });
  const all = await one.withdraw(1);
  assert.deepEqual([all.status, all.body.state], [200, "withdrawn"]);
  assert.deepEqual(
    (await one.read()).editions.map(({ state }) => state),
    ["withdrawn", "withdrawn", "withdrawn"],
  );
  assert.equal(await goneBefore(one.id, "withdrawn"), true);
  assert.equal((await one.withdraw(1)).status, 200, "nochmals dasselbe ändert nichts");
  await assert.rejects(decideEdition(one.code, 3, { decision: "approve" }, TEAM), fails("conflict"));
  await compareLists();
});

test("ein altes Fenster zieht nie den ganzen Vorschlag zurück", async () => {
  const { server, team, one } = await published();
  await one.edit((now) => {
    now.title = "Zweiter Titel";
  });
  await one.submit();
  await approve(server, team, one.code, 2); // das Fenster der Person zeigt noch «wartet»
  assert.deepEqual(errorOf(await one.withdraw(2, "waiting")), [409, "conflict", null]);
  assert.deepEqual(
    (await one.read()).editions.map(({ state }) => state),
    ["public", "public"],
  );
  assert.equal(await goneBefore(one.id, "withdrawn"), false);
  assert.equal((await one.withdraw(2, "published")).body.state, "withdrawn");
});

test("zurückziehen geht nicht bei Fremdem, Abgelehntem und Unbekanntem", async () => {
  const server = await start();
  const [person, other] = [await server.member("p1"), await server.member("p2")];
  await server.team();
  const one = await propose(person);
  await one.submit();
  assert.equal((await other("POST", `/documents/${one.id}/editions/1/withdraw`, { what: "waiting" })).status, 404);
  assert.equal((await one.withdraw(7)).status, 404);
  await decideEdition(one.code, 1, { decision: "reject", rule: "respekt", reason: " Bitte ohne Beleidigung. " }, TEAM);
  assert.deepEqual(errorOf(await one.withdraw(1)), [409, "conflict", null]);
  const [edition] = await editionsOf(one.id);
  assert.deepEqual(
    [edition.state, edition.reason_code, edition.reason, edition.can_object_until?.slice(0, 10), edition.ended_at],
    ["rejected", "respekt", "Bitte ohne Beleidigung.", "2027-08-31", clock.now()],
  );
});

test("verbergen trifft alle Fassungen, zeigen macht es rückgängig, und die Löschliste weiss beides", async () => {
  const { one } = await published();
  await one.edit((now) => {
    now.draft.turning_point = "Neu.";
  });
  await one.submit();
  advanceClock({ minutes: 1 });
  await assert.rejects(decideEdition(one.code, 1, { decision: "hide" }, TEAM), fails("invalid", "rule"));
  await decideEdition(one.code, 1, { decision: "hide", rule: "respekt" }, TEAM);
  assert.deepEqual(await db.all("SELECT DISTINCT state FROM edition"), [{ state: "hidden" }]);
  assert.equal((await one.read()).status, "hidden");
  assert.equal(await goneBefore(one.id, "hidden"), true);
  await assert.rejects(decideEdition(one.code, 2, { decision: "hide", rule: "respekt" }, TEAM), fails("conflict"));
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 2, { decision: "show" }, TEAM);
  assert.deepEqual(await db.all("SELECT DISTINCT state, reason_code FROM edition"), [{ state: "public", reason_code: null }]);
  assert.equal((await one.read()).status, "public");
  assert.equal(await goneBefore(one.id, "hidden"), false);
  advanceClock({ minutes: 1 });
  await compareLists();
  assert.equal(await goneBefore(one.id, "hidden"), false);
});

test("die Seite selbst darf nur vorläufig verbergen, dagegen braucht es keinen Einspruch", async () => {
  const { one } = await published();
  for (const decision of ["approve", "reject", "show", "statement", "text_ok"])
    await assert.rejects(decideEdition(one.code, 1, { decision, rule: "respekt" }, "system"), fails("not_allowed"));
  await decideEdition(one.code, 1, { decision: "hide", rule: "respekt" }, "system");
  assert.equal((await editionsOf(one.id))[0].can_object_until, null);
  assert.equal(await db.value("SELECT template FROM mail_queue ORDER BY id DESC LIMIT 1"), "edition_paused");
});

test("vorläufig Verborgenes verbirgt ein Mensch endgültig, für alle Fassungen, mit Regel, Mail und Einspruch", async () => {
  const { server, one } = await published();
  await server.team("team2");
  await one.edit((now) => {
    now.draft.turning_point = "Neu.";
  });
  await one.submit();
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 2, { decision: "hide", rule: "respekt" }, "system");
  await assert.rejects(decideEdition(one.code, 2, { decision: "hide", rule: "respekt" }, "system"), fails("conflict"));
  await assert.rejects(decideEdition(one.code, 2, { decision: "hide" }, TEAM), fails("invalid", "rule"));
  advanceClock({ hours: 2 });
  const hide = (by, rule) => decideEdition(one.code, 2, { decision: "hide", rule, reason: "Ein Satz." }, by);
  // Zwei zugleich: Der erste Entscheid gilt, der zweite überschreibt ihn nicht
  const done = await Promise.allSettled([hide(TEAM, "taeuschung"), hide({ id: "team2" }, "werbung")]);
  assert.deepEqual(done.map(({ status }) => status).sort(), ["fulfilled", "rejected"]);
  const [by, rule] = done[0].status === "fulfilled" ? [TEAM.id, "taeuschung"] : ["team2", "werbung"];
  assert.deepEqual(await db.all("SELECT DISTINCT state, decided_by, decided_at, reason_code, reason FROM edition"), [
    { state: "hidden", decided_by: by, decided_at: clock.now(), reason_code: rule, reason: "Ein Satz." },
  ]);
  for (const edition of await editionsOf(one.id)) assert.ok(edition.can_object_until > clock.now());
  assert.deepEqual(await db.all("SELECT actor_id, reason FROM audit_log WHERE action = 'edition.hide' ORDER BY at"), [
    { actor_id: "system", reason: "respekt" },
    { actor_id: by, reason: rule },
  ]);
  assert.deepEqual(await db.all("SELECT template FROM mail_queue WHERE template IN ('edition_paused', 'edition_hidden') ORDER BY id"), [
    { template: "edition_paused" },
    { template: "edition_hidden" },
  ]);
  advanceClock({ minutes: 1 });
  await assert.rejects(hide(TEAM, "respekt"), fails("conflict"));
  await assert.rejects(hide("system", "respekt"), fails("conflict"));
  assert.equal(await goneBefore(one.id, "hidden"), true);
});

test("ist eine neuere Fassung schon frei, verbirgt der endgültige Entscheid auch sie", async () => {
  const { server, team, one } = await published();
  await decideEdition(one.code, 1, { decision: "hide", rule: "respekt" }, "system");
  await one.edit((now) => {
    now.title = "Zweiter Titel";
  });
  await one.submit();
  await approve(server, team, one.code, 2);
  assert.equal((await one.read()).status, "public");
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 1, { decision: "hide", rule: "taeuschung" }, TEAM);
  assert.deepEqual(await db.all("SELECT DISTINCT state, decided_by, reason_code FROM edition"), [
    { state: "hidden", decided_by: TEAM.id, reason_code: "taeuschung" },
  ]);
  assert.equal((await one.read()).status, "hidden");
});

test("Entscheid und Rückzug zugleich: Es steht nie etwas im Protokoll, das nicht geschah", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person);
  await one.submit();
  await team("PUT", `/admin/results/${one.code}/1`, await resultFor(server, one.code, 1));
  const [decision] = await Promise.allSettled([decideEdition(one.code, 1, { decision: "approve" }, TEAM), one.withdraw(1, "waiting")]);
  const [edition] = await editionsOf(one.id);
  // Sie wollte eine wartende zurücknehmen. Ist sie inzwischen erschienen, geschieht nichts, und die Person erfährt es
  const isApproved = decision.status === "fulfilled";
  assert.equal(edition.state, isApproved ? "public" : "withdrawn");
  assert.equal(await db.value("SELECT count(*) FROM audit_log WHERE action LIKE 'edition.%'"), isApproved ? 1 : 0);
  assert.equal(await db.value("SELECT count(*) FROM mail_queue"), isApproved ? 1 : 0);
  assert.equal(edition.published_at !== null, isApproved);
  assert.equal(await goneBefore(one.id, "withdrawn"), false);
  assert.equal(await db.value("SELECT public_edition FROM document"), isApproved ? 1 : null);
});

test("zwei im Team entscheiden zugleich: Nur ein Entscheid gilt", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  await server.team("team2");
  const one = await propose(person);
  await one.submit();
  await team("PUT", `/admin/results/${one.code}/1`, await resultFor(server, one.code, 1));
  const done = await Promise.allSettled([
    decideEdition(one.code, 1, { decision: "approve" }, TEAM),
    decideEdition(one.code, 1, { decision: "reject", rule: "respekt" }, { id: "team2" }),
  ]);
  assert.deepEqual(done.map(({ status }) => status).sort(), ["fulfilled", "rejected"]);
  assert.equal(await db.value("SELECT count(*) FROM audit_log WHERE action LIKE 'edition.%'"), 1);
});

test("ist die Bestätigung abgelaufen oder entzogen, gibt das Team nichts frei", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person);
  await one.submit();
  await team("PUT", `/admin/results/${one.code}/1`, await resultFor(server, one.code, 1));
  await db.run("UPDATE verification SET status = 'expired' WHERE member_id = 'p1'");
  await assert.rejects(decideEdition(one.code, 1, { decision: "approve" }, TEAM), fails("not_verified"));
  assert.equal(await db.value("SELECT count(*) FROM audit_log WHERE action LIKE 'edition.%'"), 0);
});

test("die Stellungnahme steht am Vorschlag, bleibt bei einer neuen Fassung und lässt sich wegnehmen", async () => {
  const { one } = await published();
  const statement = { text: " Das stimmt so nicht. ", by: "Beispielperson X" };
  await assert.rejects(
    decideEdition(one.code, 1, { decision: "statement", statement: { text: "Ohne Namen" } }, TEAM),
    fails("invalid", "statement.by"),
  );
  await decideEdition(one.code, 1, { decision: "statement", statement }, TEAM);
  await decideEdition(one.code, 1, { decision: "statement", statement }, TEAM);
  assert.deepEqual(await db.all("SELECT body, by_name FROM statement"), [{ body: "Das stimmt so nicht.", by_name: "Beispielperson X" }]);
  await decideEdition(one.code, 1, { decision: "statement", statement: { text: "", by: "" } }, TEAM);
  assert.equal(await db.value("SELECT count(*) FROM statement"), 0);
});

test("neue Personen: höchstens so viele in sieben Tagen, der Reihe nach, und wer wartet, sieht den Platz", async () => {
  const server = await start();
  const team = await server.team();
  await db.run("INSERT INTO setting (name, value, changed_at, changed_by) VALUES ('new_publishers_per_week', '1', ?, 'team')", clock.now());
  const ones = [];
  for (const id of ["p1", "p2", "p3"]) {
    const one = await propose(await server.member(id));
    assert.equal((await nextEdition(one.id)).place, ones.length || undefined, "der Platz, bevor sie einreicht");
    const { body } = await one.submit();
    assert.deepEqual([body.place, body.answer_by === null], [ones.length || undefined, ones.length > 0]);
    ones.push(one);
    advanceClock({ minutes: 1 });
  }
  const refs = async () => (await cases()).map(({ ref }) => ref);
  assert.deepEqual(await refs(), [`${ones[0].code}/1`]);
  await team("PUT", `/admin/results/${ones[1].code}/1`, await resultFor(server, ones[1].code, 1));
  await assert.rejects(decideEdition(ones[1].code, 1, { decision: "approve" }, TEAM), fails("too_many"), "vorziehen kann niemand");
  await approve(server, team, ones[0].code, 1);
  assert.deepEqual(await refs(), []);
  assert.equal((await editionsOf(ones[1].id))[0].place, 1);
  assert.equal((await editionsOf(ones[2].id))[0].place, 2);
  // Wer schon dabei ist, wartet nie in dieser Reihe
  const more = await propose(await server.member("p4"));
  assert.equal((await nextEdition(more.id)).place, 3);
  await ones[0].edit((now) => {
    now.title = "Noch einer";
  });
  assert.equal((await ones[0].submit()).body.place, undefined);
  advanceClock({ days: 8 });
  assert.deepEqual(await refs(), [`${ones[1].code}/1`, `${ones[0].code}/2`]);
});

test("der Fall zeigt dem Team alles zum Lesen und Rechnen, auch die Fassung davor", async () => {
  const { one, server } = await published();
  await one.edit((now) => {
    now.title = "Neuer Titel";
  });
  await one.submit({ change_note: "Titel" });
  const found = await caseOf("edition", `${one.code}/2`);
  assert.deepEqual([found.kind, found.ref, found.title, found.due_at], ["edition", `${one.code}/2`, "Neuer Titel", clock.plus({ days: 4 })]);
  assert.deepEqual(
    found.checks.map(({ ok }) => ok),
    [true, false],
  );
  assert.equal(found.details.author_id, "p1");
  assert.equal(found.details.previous.title, "Ein Vorschlag");
  assert.equal(found.details.basis, (await resultFor(server, one.code, 2)).basis);
  assert.equal(await caseOf("edition", `${one.code}/9`), null);
  assert.equal(await caseOf("profile", "p1"), null);
  assert.equal(await caseOf("text_check", "p1"), null);
});

test("gesperrte Personen stehen nicht im Eingang", async () => {
  const server = await start();
  const one = await propose(await server.member("p1"));
  await one.submit();
  await db.run("UPDATE member SET status = 'blocked' WHERE id = 'p1'");
  assert.deepEqual(await cases(), []);
});

test("fehlt die Datei zum Modell, fehlt nur ein Hinweis, und anmelden geht trotzdem", async () => {
  const { server, one } = await published();
  const { text } = server.environment.files;
  server.environment.files.text = async (path) => (path === "daten/plattform/modell.json" ? null : text(path));
  assert.deepEqual(await noticesFor("p1"), [{ kind: "edition_decided", code: `${one.code} 1 public` }]);
});

test("Hinweise: jeder Entscheid und jedes neue Ergebnis hat einen eigenen Code", async () => {
  const { server, person, team, one } = await published();
  assert.deepEqual(await noticesFor("p1"), [{ kind: "edition_decided", code: `${one.code} 1 public` }]);
  await person("PUT", "/account/notices", { seen: await noticesFor("p1") });
  const seen = async () => (await person("GET", "/session")).body.member.notices;
  assert.deepEqual(await seen(), []);
  await decideEdition(one.code, 1, { decision: "hide", rule: "respekt" }, TEAM);
  assert.deepEqual(await seen(), [{ kind: "edition_decided", code: `${one.code} 1 hidden` }]);
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 1, { decision: "show" }, TEAM);

  server.newModel("b", "2.1.0");
  await team.signIn();
  const same = await resultFor(server, one.code, 1);
  await team("PUT", `/admin/results/${one.code}/1`, same);
  assert.deepEqual(
    (await noticesFor("p1")).filter(({ kind }) => kind === "new_model"),
    [],
    "neuer Stand, gleiche Zahlen",
  );
  server.newModel("c", "2.2.0");
  const other = await resultFor(server, one.code, 1);
  moreMonths(other, 1);
  await team("PUT", `/admin/results/${one.code}/1`, other);
  assert.deepEqual(
    (await noticesFor("p1")).filter(({ kind }) => kind === "new_model"),
    [{ kind: "new_model", code: `${one.code} 2.2.0` }],
  );
  const [edition] = await editionsOf(one.id);
  assert.equal(edition.card_now.fund_months["2050"], edition.card.fund_months["2050"] + 1);
});

test("«Meine Daten» enthält jede Fassung mit Inhalt, Interessen und Stellungnahme", async () => {
  const { one, person } = await published();
  await decideEdition(one.code, 1, { decision: "statement", statement: { text: "Beispiel", by: "Beispielperson X" } }, TEAM);
  const { editions } = await exportFor("p1");
  assert.equal(editions.length, 1);
  assert.deepEqual(editions[0].statement, { text: "Beispiel", by: "Beispielperson X" });
  assert.deepEqual(editions[0].content, (await one.read()).draft);
  assert.deepEqual((await exportFor("p2")).editions, []);
  assert.ok(person);
});

test("jede Mail kommt an, ohne Titel und ohne Namen", async () => {
  const { server, one } = await published();
  await decideEdition(one.code, 1, { decision: "hide", rule: "respekt" }, "system");
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 1, { decision: "show" }, TEAM);
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 1, { decision: "hide", rule: "respekt" }, TEAM);
  await one.edit((now) => {
    now.title = "Zweiter Titel";
  });
  await one.submit();
  await decideEdition(one.code, 2, { decision: "reject", rule: "respekt" }, TEAM);
  await sendQueued();
  const texts = server.mail.box.map(({ template, data }) => Object.values(mailText(template, data)).join("\n"));
  assert.equal(texts.length, 5);
  for (const text of texts) {
    assert.match(text, new RegExp(one.code));
    assert.doesNotMatch(text, /Beispielperson|Ein Vorschlag|Zweiter Titel|undefined|–|;/);
  }
});

test("der geheime Link: einschalten, erneuern, ausschalten, und zwei Fenster bekommen denselben", async () => {
  const server = await start();
  const one = await propose(await server.member("p1"));
  const both = await Promise.all([one.share({ on: true }), one.share({ on: true })]);
  const [first, second] = both.map(({ body }) => body.share_token);
  assert.equal(first, second);
  assert.match(first, /^[\w-]{32}$/);
  assert.equal((await one.share({ on: true })).body.share_token, first);
  const next = (await one.share({ on: true, renew: true })).body.share_token;
  assert.notEqual(next, first);
  assert.equal((await one.share({ on: false })).body.share_token, null);
});
