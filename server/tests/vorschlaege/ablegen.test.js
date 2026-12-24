// Ergebnisse ablegen: nur aus dem Team, nur mit dem Modell der Seite, nur mit richtiger Eichung. Ersetzen nur als Berichtigung mit Grund.

import assert from "node:assert/strict";
import { test } from "node:test";
import { waitingResults } from "../../src/oeffentlich/fassungen.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { approve, contentOf, NUMBERS, propose, resultFor, start } from "./hilfe.js";

const errorOf = ({ status, body }) => [status, body?.error?.code, body?.error?.field ?? null];

async function waiting() {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person);
  await one.submit();
  const path = `/admin/results/${one.code}/1`;
  const save = async (change = () => {}) => {
    const body = await resultFor(server, one.code, 1);
    return team("PUT", path, change(body) ?? body);
  };
  return { server, person, team, one, path, save };
}

test("ein richtiges Ergebnis wird abgelegt, mit Modell, Person und Tag", async () => {
  const { save } = await waiting();
  assert.equal((await save()).status, 204);
  const { card, result, ...row } = await db.one("SELECT * FROM edition_result");
  assert.deepEqual(
    { ...row, document_id: "" },
    {
      document_id: "",
      number: 1,
      model_commit: "a".repeat(40),
      model_version: "2.0.0",
      data_as_of: "2025-12-31",
      computed_by: "team",
      computed_at: "2027-03-01T10:00:00.000Z",
      copied_from: null,
      corrected_at: null,
    },
  );
  assert.equal(JSON.parse(card).model.commit, "a".repeat(40));
  assert.ok(JSON.parse(result).effects.length > 1);
});

test("was nicht zur Seite, zur Fassung oder zur Eichung passt, nimmt der Server nicht an", async () => {
  const { save } = await waiting();
  const wrong = [
    [{ commit: "b".repeat(40) }, [409, "outdated", null]],
    [{ basis: "0".repeat(64) }, [409, "conflict", null]],
    [{ calibration: [] }, [422, "invalid", "calibration"]],
    [{ calibration: NUMBERS.slice(1) }, [422, "invalid", "calibration"]],
    [{ calibration: NUMBERS.with(0, 100.5 * (1 + 3e-9)) }, [422, "invalid", "calibration"]],
    [{ card: null }, [422, "invalid", "card"]],
    [{ correction: "Zuerst falsch" }, [422, "invalid", "correction"]],
  ];
  for (const [more, expected] of wrong) assert.deepEqual(errorOf(await save((body) => ({ ...body, ...more }))), expected);
  const change = (part, name, value) => (body) => {
    body[part][name] = value;
  };
  const other = { version: "2.0.0", commit: "b".repeat(40), data_as_of: "2025-12-31" };
  assert.deepEqual(errorOf(await save(change("result", "model", other))), [422, "invalid", "result.model"]);
  assert.deepEqual(errorOf(await save(change("card", "model", other))), [422, "invalid", "result.model"]);
  const doubled = (body) => {
    body.card.who_pays["2030_2050"].employees *= 2;
  };
  assert.deepEqual(errorOf(await save(doubled)), [422, "invalid", "card.who_pays"]);
  assert.equal(await db.value("SELECT count(*) FROM edition_result"), 0);
});

test("die Person selbst legt nie ein Ergebnis ab, auch das Team nicht ohne frischen Faktor", async () => {
  const { server, person, team, path, one } = await waiting();
  const body = await resultFor(server, one.code, 1);
  assert.deepEqual(errorOf(await person("PUT", path, body)), [403, "not_allowed", null]);
  assert.equal((await server.call("PUT", path, body)).status, 401);
  await team.signIn({ fresh: false });
  assert.deepEqual(errorOf(await team("PUT", path, body)), [403, "fresh_factor_needed", null]);
  await team.signIn();
  assert.equal((await team("PUT", "/admin/results/ZZZZZZ/1", body)).status, 404);
});

test("dasselbe nochmals ist kein Fehler, etwas anderes schon, und berichtigen braucht einen Grund", async () => {
  const { save, team } = await waiting();
  const change = (more) => (body) => {
    body.card.fund_months["2050"] += 1;
    Object.assign(body, more);
  };
  assert.equal((await save()).status, 204);
  assert.equal((await save()).status, 204, "die Antwort ging verloren");
  assert.deepEqual(errorOf(await save(change())), [409, "conflict", null]);
  assert.deepEqual(errorOf(await save(change({ correction: "  " }))), [422, "invalid", "correction"]);
  assert.deepEqual(errorOf(await save((body) => ({ ...body, correction: "Nichts neu" }))), [409, "conflict", null]);
  advanceClock({ hours: 1 });
  await team.signIn();
  assert.equal((await save(change({ correction: "Falscher Browser" }))).status, 204);
  const row = await db.one("SELECT computed_at, corrected_at FROM edition_result");
  assert.deepEqual({ ...row }, { computed_at: "2027-03-01T10:00:00.000Z", corrected_at: "2027-03-01T11:00:00.000Z" });
  assert.deepEqual(
    (await db.all("SELECT action, reason FROM audit_log")).map((entry) => ({ ...entry })),
    [{ action: "result.correct", reason: "Falscher Browser" }],
  );
});

test("die Liste zum Nachrechnen nennt jede Grundlage einmal und nie einen Satz der Person", async () => {
  const { server, person, team, one } = await waiting();
  const ask = (commit = server.model().commit, more = "") => team("GET", `/admin/compute?commit=${commit}${more}`);
  const secret = "GEHEIMWORT";
  const content = contentOf("R4TW8H");
  content.steps[0].why = `${secret} [[q fund_ratio alles 2050]]`;
  content.open = [{ id: "o9", text: secret }];
  const other = await propose(person, { content, title: secret });
  await other.submit({ summary: `${secret} [[m fund_used_up_first alles]]` });
  const { status, body, text } = await ask();
  assert.equal(status, 200);
  assert.deepEqual(
    body.items.map(({ code, number }) => [code, number]),
    [
      [one.code, 1],
      [other.code, 1],
    ],
  );
  assert.doesNotMatch(text, new RegExp(secret));
  assert.deepEqual(body.items[1].input.marks, ["[[m fund_used_up_first alles]]", "[[q fund_ratio alles 2050]]"]);
  assert.deepEqual(errorOf(await ask("b".repeat(40))), [409, "outdated", null]);
  assert.deepEqual(errorOf(await ask(undefined, "&cursor=x")), [422, "invalid", "cursor"]);
  assert.equal((await person("GET", `/admin/compute?commit=${"a".repeat(40)}`)).status, 403);
});

test("nach einem neuen Modell: Ein Ergebnis gilt für alle Fassungen mit derselben Grundlage, das alte bleibt", async () => {
  const { server, team, one } = await waiting();
  await approve(server, team, one.code, 1);
  await one.edit((now) => {
    now.draft.turning_point = "Neu.";
  });
  await one.submit();
  assert.equal(await waitingResults(), 0);
  server.newModel("b", "2.1.0");
  assert.equal(await waitingResults(), 2);
  const queue = async () => (await team("GET", `/admin/compute?commit=${"b".repeat(40)}`)).body.items.map(({ number }) => number);
  assert.deepEqual(await queue(), [2]);
  advanceClock({ minutes: 1 });
  const body = await resultFor(server, one.code, 2);
  body.card.fund_months["2050"] += 2;
  assert.equal((await team("PUT", `/admin/results/${one.code}/2`, body)).status, 204);
  assert.deepEqual(await queue(), []);
  assert.equal(await waitingResults(), 0);
  for (const edition of (await one.read()).editions) assert.equal(edition.card_now.fund_months["2050"], edition.card.fund_months["2050"] + 2);
  assert.equal(await db.value("SELECT count(*) FROM edition_result"), 4);
});

test("mehr als eine Seite: Der Zeiger führt durch alle", async () => {
  const { server, person, team } = await waiting();
  await db.run("DELETE FROM document");
  for (let n = 0; n < 23; n += 1) {
    if (n === 9 || n === 18) await db.run("DELETE FROM counter");
    const one = await propose(person);
    assert.equal((await one.submit()).status, 201);
  }
  const first = await team("GET", `/admin/compute?commit=${server.model().commit}`);
  assert.deepEqual([first.body.items.length, first.body.next], [20, "20"]);
  const second = await team("GET", `/admin/compute?commit=${server.model().commit}&cursor=20`);
  assert.deepEqual([second.body.items.length, second.body.next], [3, null]);
});
