// Endgültig löschen, was schon erschienen, geteilt und gemeldet war. Alles daran ist sofort weg, nur der Vermerk für Zitate bleibt. Eine alte Sicherung
// bringt nichts zurück, und eine offene Meldung wartet weiter auf ihre Antwort.

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyList } from "../../src/konten/wiederherstellen.js";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { signIn } from "../hilfe/anmeldung.js";
import { send, teamMember } from "../hilfe/meldung.js";
import { approve, propose, start } from "../vorschlaege/hilfe.js";

/** Ein erschienener Vorschlag von p1. trash: in den Papierkorb, erase: von dort endgültig weg. */
async function published() {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person);
  assert.equal((await one.submit()).status, 201);
  await approve(server, team, one.code, 1);
  const trash = async () => assert.equal((await person("DELETE", `/documents/${one.id}`)).status, 204);
  const erase = async () => assert.equal((await person("POST", `/documents/${one.id}/erase`)).status, 204);
  return { server, one, trash, erase };
}

test("erschienen und geteilt: Fassungen, Ergebnis und Link sind weg, der Vermerk für Zitate bleibt, und eine alte Sicherung bringt nichts zurück", async () => {
  const { server, one, trash, erase } = await published();
  const { share_token: token } = (await one.share({ on: true })).body;
  const seen = async () => [
    (await server.call("POST", "/public/shared", { token })).status,
    (await server.call("GET", `/public/documents/${one.code}`)).status,
  ];
  assert.deepEqual(await seen(), [200, 200]);
  await trash();
  assert.deepEqual(await seen(), [404, 410]);
  await erase();
  assert.deepEqual(await seen(), [404, 410]);
  for (const table of ["document", "document_snapshot", "edition", "edition_result"])
    assert.equal(await db.value(`SELECT count(*) FROM ${table}`), 0, table);
  const cited = async () => (await db.all("SELECT code, number FROM tombstone")).map(({ code, number }) => [code, number]);
  assert.deepEqual(await cited(), [[one.code, 1]]);
  // Eine Sicherung von vorher kennt ihn noch
  const before = clock.plus({ days: -1 });
  await db.run(
    "INSERT INTO document (id, code, kind, owner_id, title, draft, created_at, updated_at) VALUES (?, ?, 'proposal', 'p1', 'Von früher', '{}', ?, ?)",
    one.id,
    one.code,
    before,
    before,
  );
  await applyList();
  assert.deepEqual([await db.value("SELECT count(*) FROM document"), await cited()], [0, [[one.code, 1]]]);
});

test("gemeldet und gleich danach gelöscht: Die Meldung bleibt offen, das Team sieht, was geschah, und nichts anderes geht an seiner Stelle zu", async () => {
  const { server, one, trash, erase } = await published();
  await server.member("p2");
  const subject = `vorschlag:${one.code}/1`;
  await send(server, { kind: "rule", subject, body: "Das ist Werbung." });
  await send(server, { kind: "insult", subject, body: "Das beleidigt mich." });
  const { code } = await send(server, { kind: "threat", subject, body: "Das ist eine Drohung.", with_account: true }, { cookie: await signIn("p2") });
  await trash();
  await erase();
  const reports = await db.all(
    "SELECT kind, state, document_id, about_id, body IS NOT NULL AS told, evidence IS NOT NULL AS copied FROM ticket ORDER BY kind",
  );
  assert.deepEqual(
    reports.map((row) => Object.values(row)),
    [
      ["insult", "new", null, "p1", 1, 1],
      ["rule", "new", null, "p1", 1, 0], // die Kopie der Stelle bleibt nur bei Rechtsgründen, so steht es auf der Datenschutzseite
      ["threat", "new", null, "p1", 1, 0], // ihre steht schon bei der Beleidigung
    ],
  );
  // Nach 24 Stunden ohne Entscheid verbirgt die Seite sonst vorläufig, was gemeldet ist
  advanceClock({ hours: 25 });
  await runTasks("5min");
  assert.equal(await db.value("SELECT hidden_at FROM profile WHERE member_id = 'p1'"), null);
  const team = await teamMember(server, "team-zwei");
  const { target, deleted, evidence, reports: shown } = (await team.look(code)).details;
  assert.deepEqual([target, deleted, evidence.title, shown.length], [null, true, "Ein Vorschlag", 3]);
  assert.equal((await team.decide(code, { do: "close", result: "no_action", message: "Der Vorschlag ist gelöscht." })).status, 200);
});
