// «Was wurde daraus?» lesen alle, und der Satz bleibt für immer. Nennt das Team darin die Person, die gemeldet hat, geht ihr Name, sobald die Meldung nicht
// mehr zu ihr gehört: wenn sie das Konto löscht, die Meldung zurückzieht oder die Frist abläuft. Der Satz selbst bleibt.

import assert from "node:assert/strict";
import { test } from "node:test";
import { nameLeavesOutcomes } from "../../src/meldungen/offen.js";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { send, teamMember } from "../hilfe/meldung.js";
import { newServer } from "../hilfe/server.js";

const SAID = "Beispielperson hat recht, Beispielpersons Rechnung stimmt. Die Zahl ist berichtigt.";
const CLEAN = "… hat recht, … Rechnung stimmt. Die Zahl ist berichtigt.";
const MAIL = { reply_email: "P1@beispiel.test" };

async function setUp() {
  const server = await newServer({ stage: 1 });
  const team = await teamMember(server);
  await addMember("p1", { verified: true });
  const own = { cookie: await signIn("p1") };
  const lines = async () => new Map((await server.call("GET", "/public/outcomes")).body.items.map(({ code, outcome }) => [code, outcome]));
  const say = async ({ code }) => {
    const answer = await team.decide(code, { do: "close", result: "fixed", message: "Danke.", outcome: SAID, outcome_public: true });
    assert.equal(answer.status, 200, answer.text);
  };
  return { server, team, own, lines, say };
}
const account = { with_account: true };

test("mit dem Konto geht der Name aus allem, was die Person gemeldet hat, und die Antwort bleibt", async () => {
  const { server, own, lines, say } = await setUp();
  const mine = await send(server, { ...account, subject: "zahl:eins" }, own);
  const sameAddress = await send(server, { ...MAIL, subject: "zahl:zwei" });
  const other = await send(server, { reply_email: "andere@beispiel.test", subject: "zahl:drei" });
  for (const sent of [mine, sameAddress, other]) await say(sent);
  await db.batch([...(await nameLeavesOutcomes("p1")), ["DELETE FROM auth_user WHERE id = 'p1'"]]);
  const now = await lines();
  assert.deepEqual([now.get(mine.code), now.get(sameAddress.code), now.get(other.code)], [CLEAN, CLEAN, SAID]);
});

test("auch wenn der Satz bei der Meldung einer anderen Person im selben Fall steht", async () => {
  const { server, own, lines, say } = await setUp();
  const first = await send(server);
  advanceClock({ minutes: 1 });
  await send(server, account, own);
  await say(first);
  await db.batch(await nameLeavesOutcomes("p1"));
  assert.equal((await lines()).get(first.code), CLEAN);
  assert.equal(await db.value("SELECT count(*) FROM ticket WHERE outcome = ?", SAID), 0, "auch bei keiner, die nicht öffentlich ist");
});

test("wer nie etwas gemeldet hat, ändert nichts, auch ohne Profil", async () => {
  const { server, lines, say } = await setUp();
  const sent = await send(server);
  await say(sent);
  await db.run("DELETE FROM profile WHERE member_id = 'p1'");
  assert.deepEqual(await nameLeavesOutcomes("p1"), []);
  assert.equal((await lines()).get(sent.code), SAID);
});

test("ohne Profil geht der bestätigte Name trotzdem", async () => {
  const { server, own, lines, say } = await setUp();
  const mine = await send(server, account, own);
  await say(mine);
  await db.run("DELETE FROM profile WHERE member_id = 'p1'");
  await db.batch(await nameLeavesOutcomes("p1"));
  assert.equal((await lines()).get(mine.code), CLEAN);
});

test("zieht die Person die Meldung zurück, bleibt der Satz ohne ihren Namen", async () => {
  const { server, own, lines, say } = await setUp();
  const mine = await send(server, account, own);
  await say(mine);
  assert.equal((await server.call("POST", `/tickets/${mine.code}/withdraw`, { secret: mine.secret }, own)).status, 204);
  assert.equal((await lines()).get(mine.code), CLEAN);
});

test("läuft die Frist ab, geht der Name, bevor niemand mehr weiss, von wem die Meldung kam", async () => {
  const { server, own, lines, say } = await setUp();
  const mine = await send(server, { ...account, subject: "zahl:eins" }, own);
  const sameAddress = await send(server, { ...MAIL, subject: "zahl:zwei" });
  for (const sent of [mine, sameAddress]) await say(sent);
  advanceClock({ days: 31 });
  await runTasks("night");
  const soon = await lines();
  assert.deepEqual([soon.get(mine.code), soon.get(sameAddress.code)], [SAID, CLEAN], "nach dreissig Tagen geht nur die Adresse");
  advanceClock({ days: 340 });
  await runTasks("night");
  assert.equal(await db.value("SELECT count(*) FROM ticket WHERE member_id IS NOT NULL"), 0);
  assert.equal((await lines()).get(mine.code), CLEAN);
});
