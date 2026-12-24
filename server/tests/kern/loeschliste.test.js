// Der nächtliche Vergleich der beiden Datenbanken (W-42).

import assert from "node:assert/strict";
import { test } from "node:test";
import { compareLists, forgetGone, rememberGone } from "../../src/kern/loeschliste.js";
import { decidePerson } from "../../src/konten/personen.js";
import { clock, db, secondDb } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { seed } from "../../werkzeuge/beispiele.js";
import { addMember } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

const listed = async () =>
  (await secondDb.all("SELECT subject, what FROM stop_list ORDER BY what, subject")).map((row) => `${row.what} ${row.subject}`);
const REASON = { reason: "Test" };

test("was beim ersten Mal nicht ankam, steht am Morgen da, mit dem Zeitpunkt des Entscheids", async () => {
  await newServer();
  const documents = await seed();
  const [first, second, third] = Object.values(documents);
  const owner = await db.value("SELECT owner_id FROM document WHERE id = ?", second);
  const decided = clock.now();
  await db.batch([
    [
      "UPDATE edition SET state = 'hidden', reason_code = 'regel', decided_by = 'system', decided_at = ? WHERE document_id = ? AND state = 'public'",
      decided,
      first,
    ],
    ["UPDATE edition SET withdrawn_at = ? WHERE document_id = ? AND state = 'public'", decided, second],
    ["UPDATE document SET deleted_at = ? WHERE id = ?", decided, third],
    ["UPDATE profile SET hidden_at = ?, hidden_by = 'system', hidden_rule = 'regel' WHERE member_id = ?", decided, owner],
    ["UPDATE verification SET status = 'revoked', decided_at = ? WHERE member_id = ?", decided, owner],
    ["UPDATE member SET status = 'blocked' WHERE id = ?", owner],
  ]);
  advanceClock({ hours: 5 });
  await compareLists();
  const expected = [
    ["blocked", owner],
    ["blocked", "beispiel-j"], // schon in den Beispielen gesperrt
    ["editions_erased", third],
    ["hidden", first],
    ["hidden", owner],
    ["revoked", owner],
    ["withdrawn", second],
  ].map(([what, subject]) => `${what} ${subject}`);
  assert.deepEqual(await listed(), expected.sort());
  assert.equal(await secondDb.value("SELECT at FROM stop_list WHERE what = 'withdrawn'"), decided);
  await compareLists();
  assert.equal((await listed()).length, expected.length);
});

test("Entscheide, die nur noch im Protokoll stehen, holt er dort", async () => {
  await newServer();
  await addMember("team-1", { role: "team" });
  await addMember("person");
  await decidePerson("person", { decision: "reset_factors", ...REASON }, { id: "team-1" });
  await secondDb.run("DELETE FROM stop_list");
  await compareLists();
  assert.deepEqual(await listed(), ["factor_removed person"]);
});

test("nach 60 Tagen fällt ein Eintrag weg, ausser jemand ist noch gesperrt", async () => {
  await newServer();
  await addMember("team-1", { role: "team" });
  await addMember("person");
  await rememberGone("weg", "erased");
  await decidePerson("person", { decision: "block", ...REASON }, { id: "team-1" });
  advanceClock({ days: 59 });
  await compareLists();
  assert.deepEqual(await listed(), ["blocked person", "erased weg"]);
  advanceClock({ days: 2 });
  await compareLists();
  assert.deepEqual(await listed(), ["blocked person"]);
});

test("ist Gelöschtes oder Gesperrtes wieder da, meldet er es laut und vergisst nichts", async () => {
  await newServer();
  await addMember("person");
  for (const what of ["erased", "blocked"]) {
    await rememberGone("person", what);
    await assert.rejects(compareLists(), /1 Einträge der Löschliste/);
    assert.deepEqual(await listed(), [`${what} person`]);
    await forgetGone("person", what);
  }
  await compareLists();
});

test("ein späterer Eintrag zählt, ein früherer ändert nichts", async () => {
  await newServer({ now: "2027-03-10T10:00:00.000Z" });
  await rememberGone("dok", "hidden");
  advanceClock({ days: -5 });
  await rememberGone("dok", "hidden");
  assert.equal(await secondDb.value("SELECT at FROM stop_list"), "2027-03-10T10:00:00.000Z");
});
