// Bis wann das Team antwortet. Der Test geht die Liste der Fristen durch, darum ist jede neue von selbst dabei.

import assert from "node:assert/strict";
import { test } from "node:test";
import { ANSWER_DAYS, answerBy } from "../../src/konten/fristen.js";
import { clock } from "../../src/plattform/index.js";
import { changeSetting } from "../../src/verwaltung/einstellungen.js";
import { addMember } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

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
