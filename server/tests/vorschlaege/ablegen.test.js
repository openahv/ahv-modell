// Ergebnisse ablegen: nur aus dem Team, nur mit dem Modell der Seite, nur mit richtiger Eichung. Ersetzen nur als Berichtigung mit Grund.

import assert from "node:assert/strict";
import { test } from "node:test";
import { decideEdition, waitingResults } from "../../src/oeffentlich/fassungen.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { approve, contentOf, moreMonths, NUMBERS, propose, resultFor, start } from "./hilfe.js";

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
      model_fingerprint: "a".repeat(64),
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
    [{ model_fingerprint: "b".repeat(64) }, [409, "outdated", null]],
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
  const other = { version: "2.0.0", commit: "a".repeat(40), fingerprint: "b".repeat(64), data_as_of: "2025-12-31" };
  assert.deepEqual(errorOf(await save(change("result", "model", other))), [422, "invalid", "result.model"]);
  assert.deepEqual(errorOf(await save(change("card", "model", other))), [422, "invalid", "result.model"]);
  const doubled = (body) => {
    body.card.who_pays["2030_2050"].employees *= 2;
  };
  assert.deepEqual(errorOf(await save(doubled)), [422, "invalid", "card.who_pays"]);
  const more =
    (years, run = null) =>
    (body) => {
      if (run === null) body.card.fund_months[years] += 1e-6;
      else body.card.fund_low_high[years][run] += 1e-6;
    };
  assert.deepEqual(errorOf(await save(more("2050"))), [422, "invalid", "card.fund_months"]);
  assert.deepEqual(errorOf(await save(more("2070"))), [422, "invalid", "card.fund_months"]);
  assert.deepEqual(errorOf(await save(more("2070", 1))), [422, "invalid", "card.fund_low_high"]);
  assert.deepEqual(errorOf(await save(change("card", "pension_2050", 12))), [422, "invalid", "card.pension_2050"]);
  const onlyResult = (body) => {
    body.result.runs.low.yearly.fund_ratio[2050 - body.result.runs.low.years.from] += 1;
  };
  assert.deepEqual(errorOf(await save(onlyResult)), [422, "invalid", "card.fund_low_high"], "umgekehrt auch");
  const refused = (body) => {
    delete body.result.runs.high;
    body.card.fund_low_high["2050"][1] = null;
  };
  assert.deepEqual(
    errorOf(await save(refused)),
    [422, "invalid", "card.fund_low_high"],
    "2070 steht noch eine Zahl zu einem Lauf, den es nicht gibt",
  );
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
    moreMonths(body, 1);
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
    [
      { action: "result.store", reason: "gerechnet mit Modell 2.0.0 (aaaaaaa)" },
      { action: "result.correct", reason: "Falscher Browser" },
    ],
    "auch das erste Ablegen steht da, und wer dasselbe nochmals schickt, schreibt keine zweite Zeile",
  );
});

test("im Protokoll steht zu jeder Fassung, wer sie mit welchem Modell gerechnet hat, auch wenn zwei dieselben Zahlen bekommen", async () => {
  const { server, team, one, save } = await waiting();
  const log = async () =>
    (await db.all("SELECT actor_id, object, reason FROM audit_log WHERE action = 'result.store' ORDER BY id")).map((row) =>
      Object.values(row).join(" | "),
    );
  const about = (number) => `team | vorschlag:${one.code}/${number} | `;
  await save();
  await decideEdition(one.code, 1, { decision: "approve" }, { id: "team" });
  assert.equal((await one.submit({ summary: "Anders gesagt." })).status, 201);
  assert.deepEqual(await log(), [`${about(1)}gerechnet mit Modell 2.0.0 (aaaaaaa)`], "den neuen Text hat niemand gerechnet, er übernahm die Zahlen");
  server.newModel("b", "2.1.0");
  await team("PUT", `/admin/results/${one.code}/2`, await resultFor(server, one.code, 2));
  const again = "neu gerechnet mit Modell 2.1.0 (bbbbbbb)";
  assert.deepEqual((await log()).slice(1), [`${about(1)}${again}`, `${about(2)}${again}`]);
});

test("die Liste zum Nachrechnen nennt jede Grundlage einmal und nie einen Satz der Person", async () => {
  const { server, person, team, one } = await waiting();
  const ask = (fingerprint = server.model("chart").fingerprint, more = "") => team("GET", `/admin/compute?model_fingerprint=${fingerprint}${more}`);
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
  assert.deepEqual(errorOf(await ask("b".repeat(64))), [409, "outdated", null]);
  assert.deepEqual(errorOf(await ask(undefined, "&cursor=x")), [422, "invalid", "cursor"]);
  assert.equal((await person("GET", `/admin/compute?model_fingerprint=${"a".repeat(64)}`)).status, 403);
});

test("neu gebaute Seite, gleiches Modell: Nichts gilt als veraltet, und niemand rechnet nochmals", async () => {
  const { server, team, one } = await waiting();
  await approve(server, team, one.code, 1);
  server.newBuild("b");
  assert.equal(await waitingResults(), 0);
  const queue = await team("GET", `/admin/compute?model_fingerprint=${server.model("chart").fingerprint}`);
  assert.deepEqual([queue.status, queue.body.items], [200, []]);
  const { body } = await server.call("GET", `/public/documents/${one.code}`);
  assert.deepEqual([body.result_now, body.card_now, body.result.model.commit], [null, null, "a".repeat(40)]);
});

test("mitten im Rechnen neu gebaut: Dasselbe Modell genügt, und die Seite nennt den Commit, der jetzt gilt", async () => {
  const { server, team, one } = await waiting();
  const body = await resultFor(server, one.code, 1); // vom Browser mit der alten Seite
  server.newBuild("b");
  assert.equal((await team("PUT", `/admin/results/${one.code}/1`, body)).status, 204);
  assert.equal((await team("PUT", `/admin/results/${one.code}/1`, body)).status, 204, "nochmals gesendet ändert nichts");
  await decideEdition(one.code, 1, { decision: "approve" }, { id: "team" });
  const { card, result } = (await server.call("GET", `/public/documents/${one.code}`)).body;
  assert.deepEqual([card.model, result.model], [server.model(), server.model()]);
});

test("Version und Commit im Ergebnis glaubt der Server dem Browser nicht", async () => {
  const { server, team, one } = await waiting();
  const body = await resultFor(server, one.code, 1);
  const invented = { version: "9.9.9", commit: "Wahlwerbung", fingerprint: server.model().fingerprint, data_as_of: "1999-12-31" };
  await team("PUT", `/admin/results/${one.code}/1`, {
    ...body,
    card: { ...body.card, model: invented },
    result: { ...body.result, model: invented },
  });
  const row = await db.one("SELECT card, result, model_version, data_as_of FROM edition_result");
  assert.deepEqual([JSON.parse(row.card).model, JSON.parse(row.result).model], [server.model(), server.model()]);
  assert.deepEqual([row.model_version, row.data_as_of], ["2.0.0", "2025-12-31"]);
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
  const queue = async () =>
    (await team("GET", `/admin/compute?model_fingerprint=${server.model("chart").fingerprint}`)).body.items.map(({ number }) => number);
  assert.deepEqual(await queue(), [2]);
  advanceClock({ minutes: 1 });
  const body = await resultFor(server, one.code, 2);
  moreMonths(body, 2);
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
  const first = await team("GET", `/admin/compute?model_fingerprint=${server.model("chart").fingerprint}`);
  assert.deepEqual([first.body.items.length, first.body.next], [20, "20"]);
  const second = await team("GET", `/admin/compute?model_fingerprint=${server.model("chart").fingerprint}&cursor=20`);
  assert.deepEqual([second.body.items.length, second.body.next], [3, null]);
});
