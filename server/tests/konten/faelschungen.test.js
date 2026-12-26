// Zehn gespielte Versuche, sich als jemand anderes auszugeben. Alle müssen scheitern: Entweder nimmt der Server sie nicht an, oder die Prüfkarte warnt,
// und auch ein unaufmerksames Teammitglied kann die Regel «ein starker oder zwei schwache Belege» nicht umgehen.

import assert from "node:assert/strict";
import { test } from "node:test";
import { caseOf } from "../../src/konten/faelle.js";
import { authorDetails, decidePerson } from "../../src/konten/personen.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { db } from "../../src/plattform/index.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { begin, elsewhere, invitationTo, lastMail } from "../hilfe/konto.js";
import { newServer } from "../hilfe/server.js";

const KNOWN = "Bekannte Beispielperson"; // der Name, unter dem jemand auftreten möchte
const code = (answer) => answer.body?.error?.code ?? answer.status;

/** Drückt auf «Bestätigen», ohne die Warnungen zu lesen. Gibt den Fehler zurück, wenn der Server es nicht zulässt. */
async function carelessTeam({ strength = null, ...more } = {}) {
  const found = await caseOf("verification", "fake");
  if (!found) return "kein Fall";
  const { seen, proofs } = found.details;
  const chosen = proofs.map((proof) => ({ id: proof.id, strength: strength ?? proof.strength }));
  const organisation = { name: "Beispiel", audience: "staff", staff_page: "https://www.beispiel.ch/" };
  return decidePerson("fake", { decision: "confirm", seen, proofs: chosen, organisation, ...more }, { id: "team" }).then(
    () => "bestätigt",
    (error) => error.code,
  );
}
const warnings = async () =>
  ((await caseOf("verification", "fake"))?.checks ?? []).filter((entry) => entry.ok === false).map((entry) => `${entry.label}: ${entry.detail}`);

const FORGERIES = {
  async "ein Gratispostfach mit dem Namen der Person"({ call }) {
    for (const address of ["bekannte.beispielperson@gmail.com", "bekannte.beispielperson@bluewin.ch", "bekannte@proton.me"])
      assert.equal(code(await call("POST", "/verifications", { method: "org_email", address })), "invalid");
    assert.equal(await carelessTeam(), "kein Fall");
  },
  async "ein Postfach bei einer täuschend ähnlichen Domain"({ server, call }) {
    const address = "bekannte.beispielperson@uni-sg.ch";
    const { body } = await call("POST", "/verifications", { method: "org_email", address });
    await call("POST", `/verifications/${body.id}/complete`, { code: lastMail(server, address).data.code });
    assert.deepEqual(await warnings(), ["Domain: uni-sg.ch sieht ähnlich aus wie unisg.ch"]);
    return "die Prüfkarte warnt";
  },
  async "eine Domain mit kyrillischen Buchstaben"({ server, call }) {
    assert.equal(code(await call("POST", "/verifications", { method: "org_email", address: "ich@unіsg.ch" })), "invalid");
    const address = "ich@xn--unsg-u8d.ch";
    const { body } = await call("POST", "/verifications", { method: "org_email", address });
    await call("POST", `/verifications/${body.id}/complete`, { code: lastMail(server, address).data.code });
    assert.match((await warnings())[0], /fremde Buchstaben/);
    return "die Prüfkarte warnt";
  },
  async "ein Name mit kyrillischen Buchstaben, der gleich aussieht"({ call }) {
    const { body } = await call("GET", "/profile");
    assert.equal(code(await call("PUT", "/profile", { display_name: "Веkannte Beispielperson", revision: body.revision })), "invalid");
  },
  async "derselbe Name wie eine Person, die es schon gibt"({ call }) {
    await addMember("echt", { verified: true, handle: "bekannte-beispielperson" });
    await db.run("UPDATE profile SET display_name = ? WHERE member_id = 'echt'", KNOWN);
    await call("POST", "/verifications", { method: "call" });
    assert.match(
      (await warnings())[0],
      /Gleicher Name auf der Plattform: Es gibt schon: Bekannte Beispielperson \(\/person\/bekannte-beispielperson\)/,
    );
    return "die Prüfkarte warnt";
  },
  async "eine selbst gebaute Webseite unter dem fremden Namen"({ call }) {
    const { body } = await call("POST", "/verifications", {
      method: "back_link",
      place: "own_site",
      address: "https://www.bekannte-beispielperson.ch/",
    });
    setOutside(async () => new Response(`<h1>${KNOWN}</h1><a href="${body.next.text}">`));
    await call("POST", `/verifications/${body.id}/complete`, {});
    assert.equal(await carelessTeam(), "invalid", "eine eigene Webseite allein genügt nie");
    assert.equal(await carelessTeam({ strength: "strong" }), "invalid", "auch nicht, wenn jemand sie stark nennt");
    const { body: posing } = await call("POST", "/verifications", {
      method: "back_link",
      place: "org_page",
      address: "https://www.bekannte-beispielperson.ch/team",
    });
    await call("POST", `/verifications/${posing.id}/complete`, {});
    assert.equal(await carelessTeam({ organisation: undefined }), "invalid", "als Seite der Organisation nur, wenn das Team die Organisation nennt");
  },
  async "ein frisches LinkedIn-Profil"({ call }) {
    const { body } = await call("POST", "/verifications", {
      method: "back_link",
      place: "linkedin",
      address: "https://www.linkedin.com/in/bekannte-beispielperson",
    });
    await call("POST", `/verifications/${body.id}/complete`, {});
    assert.equal(await carelessTeam(), "invalid", "ohne das Zeichen «Identität» ist es nur ein schwacher Beleg");
  },
  async "die ORCID einer anderen Person"({ call }) {
    const { body } = await call("POST", "/verifications", { method: "back_link", place: "orcid", address: "https://orcid.org/0000-0002-1825-0097" });
    setOutside(
      async () =>
        new Response(JSON.stringify({ person: { name: { "given-names": { value: "Bekannte" }, "family-name": { value: "Beispielperson" } } } })),
    );
    await call("POST", `/verifications/${body.id}/complete`, {});
    assert.equal(await carelessTeam(), "kein Fall", "ohne unseren Link im Eintrag kommt es nie zum Team");
  },
  async "zuerst der eigene Name, nach dem Vorlegen der fremde"({ call }) {
    await db.run("UPDATE profile SET display_name = 'Unbekannte Beispielperson' WHERE member_id = 'fake'");
    await call("POST", "/verifications", { method: "call" });
    const { seen, proofs } = (await caseOf("verification", "fake")).details;
    const { body } = await call("GET", "/profile");
    await call("PUT", "/profile", { display_name: KNOWN, revision: body.revision });
    const decision = { decision: "confirm", seen, proofs: proofs.map(({ id }) => ({ id, strength: "strong" })) };
    await assert.rejects(decidePerson("fake", decision, { id: "team" }), (error) => error.code === "conflict");
  },
  async "die weitergeleitete Einladung einer anderen Person"({ server }) {
    const invitation = await invitationTo("bekannte.beispielperson@beispiel-hochschule.test");
    const answer = await begin(elsewhere(server), "ich@anderswo.test", { invitation });
    assert.deepEqual([code(answer), answer.body.error.field], ["invalid", "email"]);
  },
};

test("es sind zehn", () => assert.equal(Object.keys(FORGERIES).length, 10));
for (const [name, forge] of Object.entries(FORGERIES)) {
  test(`Fälschung scheitert: ${name}`, async (t) => {
    t.after(() => setOutside());
    const server = await newServer({ stage: 2 });
    await addMember("team", { role: "team" });
    await addMember("fake");
    await db.run("UPDATE profile SET display_name = ? WHERE member_id = 'fake'", KNOWN);
    const cookie = await signIn("fake");
    const call = async (method, path, body = null) => {
      const answer = await server.call(method, path, body, { cookie });
      await server.settle();
      return answer;
    };
    await forge({ server, call });
    assert.equal(await authorDetails("fake"), null, "niemand ist bestätigt");
    assert.equal(await db.value("SELECT handle FROM profile WHERE member_id = 'fake'"), null);
    const page = await server.call("GET", "/session", null, { cookie });
    assert.deepEqual(page.body.member.can, ["save"]);
  });
}
