// Bis wann das Team antwortet. Beide Tests gehen von einer Liste aus, der Liste der Fristen und der Liste der Fälle. Was dort dazukommt, ist darum von
// selbst dabei oder macht den Test rot, bis es ein Beispiel hat.

import assert from "node:assert/strict";
import { test } from "node:test";
import { ANSWER_DAYS, answerBy } from "../../src/konten/fristen.js";
import { clock } from "../../src/plattform/index.js";
import { FORMS } from "../../src/rahmen/aufrufe.js";
import { changeSetting } from "../../src/verwaltung/einstellungen.js";
import { addMember } from "../hilfe/anmeldung.js";
import { read, send } from "../hilfe/meldung.js";
import { newServer } from "../hilfe/server.js";
import { approve, propose, start } from "../vorschlaege/hilfe.js";

for (const [kind, days] of Object.entries(ANSWER_DAYS))
  test(`Ferien des Teams verschieben auch diese Frist: ${kind}`, async () => {
    await newServer();
    const team = { id: await addMember("t1", { role: "team" }) };
    const since = clock.now();
    const due = clock.plus({ days }, since);
    const day = (more) => clock.plus({ days: days + more }, since).slice(0, 10);
    const answerWhenAway = async (from, until) => {
      await changeSetting("away_from", { value: from, reason: "Ferien" }, team);
      await changeSetting("away_until", { value: until, reason: "Ferien" }, team);
      return answerBy(kind, since);
    };
    assert.equal(await answerBy(kind, since), due, "das Team ist da");
    assert.equal(await answerWhenAway("", day(3)), `${day(4)}T00:00:00.000Z`, "mitten in den Ferien");
    assert.equal(await answerWhenAway(day(0), day(0)), `${day(1)}T00:00:00.000Z`, "genau an diesem Tag");
    assert.equal(await answerWhenAway(day(1), day(9)), due, "die Ferien beginnen erst am Tag danach");
    assert.equal(await answerWhenAway("", day(-1)), due, "die Ferien sind am Tag davor vorbei");
  });

test("in den Ferien rückt jede Art von Fall auf den Tag danach, nur Dringendes nicht, und die Person liest dasselbe Datum wie das Team", async () => {
  const server = await start();
  const [person, newcomer, team] = [await server.member("p1"), await server.member("p2", { verified: false }), await server.team()];
  const inbox = async () => (await team("GET", "/admin/inbox")).body.items;
  const succeeds = async (answer) => assert.ok((await answer).status < 300, (await answer).text);

  await succeeds(newcomer("POST", "/verifications", { method: "call" }));
  // Der neue Name wartet, der neue Text ist sofort da, und das Team schaut ihn nachher an
  await succeeds(person("PUT", "/profile", { display_name: "Beispielperson Eins", about: "Über mich", revision: 1 }));
  const [shown, waiting] = [await propose(person), await propose(person, { title: "Ein zweiter Vorschlag" })];
  await succeeds(shown.submit());
  await approve(server, team, shown.code, 1);
  await shown.edit((now) => {
    now.draft.turning_point = "Wenn die Löhne stärker steigen.";
  });
  await succeeds(shown.submit());
  await succeeds(waiting.submit());
  const [harmless, urgent] = [await send(server), await send(server, { kind: "threat", subject: "person:a" })];

  const before = new Map((await inbox()).map((one) => [`${one.kind} ${one.ref}`, one]));
  const kinds = [...before.values()].map(({ kind }) => kind);
  assert.deepEqual([...new Set(kinds)].sort(), FORMS.Case.properties.kind.enum.toSorted(), "jede Art von Fall braucht hier ein Beispiel");
  assert.equal(kinds.filter((kind) => kind === "text_check").length, 2, "neuer Text im Profil und in einer Fassung");

  await succeeds(team("PUT", "/admin/settings/away_until", { value: "2027-03-20", reason: "Ferien" }));
  const back = "2027-03-21T00:00:00.000Z";
  const after = await inbox();
  assert.equal(after.length, before.size);
  for (const { kind, ref, urgency, due_at } of after)
    assert.equal(due_at, urgency === "now" ? before.get(`${kind} ${ref}`).due_at : back, `${kind} ${ref}`);

  const { editions, next_edition } = await waiting.read();
  assert.deepEqual(
    {
      Nachweis: (await newcomer("GET", "/verifications")).body.answer_by,
      Profil: (await person("GET", "/profile")).body.pending.answer_by,
      Fassung: editions[0].answer_by,
      "nächste Fassung": next_edition.answer_by,
      Meldung: (await read(server, harmless)).due_at,
      Dringendes: (await read(server, urgent)).due_at,
    },
    { Nachweis: back, Profil: back, Fassung: back, "nächste Fassung": back, Meldung: back, Dringendes: urgent.due_at },
  );
  assert.ok(urgent.due_at < back);
});
