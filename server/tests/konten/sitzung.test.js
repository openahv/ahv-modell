// Was die Oberfläche über die angemeldete Person erfährt. Gilt auch für die endgültige Fassung von «konten»: Die Oberfläche fragt nur die Liste `can`.

import assert from "node:assert/strict";
import { test } from "node:test";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

const PEOPLE = {
  konto: [{}, ["save"]],
  bestaetigt: [{ verified: true, handle: "beispielperson-b" }, ["save", "share", "publish"]],
  team: [{ role: "team" }, ["save", "moderate"]],
  gesperrt: [{ verified: true, status: "blocked" }, []],
};

test("die Sitzung sagt, wer da ist und was die Person darf", async () => {
  const server = await newServer({ stage: 2 });
  for (const [id, [more, can]] of Object.entries(PEOPLE)) {
    await addMember(id, more);
    const { body } = await server.call("GET", "/session", null, { cookie: await signIn(id) });
    assert.equal(body.stage, "full");
    assert.equal(body.member.name, `Beispielperson ${id}`);
    assert.equal(body.member.verified, more.verified ?? false);
    assert.equal(body.member.handle, more.handle ?? null);
    assert.deepEqual(body.member.can, can, id);
  }
});

test("ohne Anmeldung und nach dem ersten Schritt steht kein Name da", async () => {
  const server = await newServer({ stage: 2 });
  assert.deepEqual((await server.call("GET", "/session")).body, { signed_in: false, stage: "none", needs: [], ends_at: null });
  await addMember("halb");
  await addMember("neu", { factor: "none" });
  for (const [id, needs] of [
    ["halb", "second_factor"],
    ["neu", "set_up_factor"],
  ]) {
    const { body } = await server.call("GET", "/session", null, { cookie: await signIn(id, { full: false }) });
    assert.equal(body.stage, "first_step");
    assert.deepEqual(body.needs, [needs]);
    assert.equal(body.member, undefined);
  }
});
