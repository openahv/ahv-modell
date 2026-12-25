// Freigeben, ablehnen, verbergen über die Verwaltung. Was ein Entscheid bewirkt, prüft tests/vorschlaege. Hier geht es darum, was das Team sieht und was nicht.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { RULES } from "../../../web/static/js/plattform/verwaltung/regeln.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { approve, propose, resultFor, start } from "../vorschlaege/hilfe.js";

const errorOf = ({ status, body }) => [status, body?.error?.code, body?.error?.field ?? null];

async function waiting() {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person);
  await one.submit();
  const path = `/admin/editions/${one.code}/1`;
  return { server, person, team, one, path };
}

test("vom Eingang bis zum Freigeben und Verbergen, jeder Schritt über die Schnittstelle", async () => {
  const { server, team, one, path } = await waiting();
  const [item] = (await team("GET", "/admin/inbox")).body.items;
  assert.deepEqual([item.kind, item.ref], ["edition", `${one.code}/1`]);
  const { details } = (await team("GET", path)).body;
  assert.deepEqual([details.state, details.author_id, details.kind], ["waiting", "p1", "proposal"]);
  assert.deepEqual(errorOf(await team("POST", path, { decision: "approve" })), [409, "result_missing", null]);
  assert.equal((await team("PUT", `/admin/results/${one.code}/1`, await resultFor(server, one.code, 1))).status, 204);
  assert.equal((await team("POST", path, { decision: "approve" })).status, 204);
  assert.equal((await team("GET", "/admin/inbox")).body.total, 0);
  assert.equal((await team("GET", path)).body.details.state, "public", "auch Erschienenes lässt sich ansehen");
  advanceClock({ minutes: 1 }); // ein neuer Entscheid hat eine neue Zeit, daran erkennt ihn die Datenbank
  assert.equal((await team("POST", path, { decision: "hide", rule: "respekt" })).status, 204);
  advanceClock({ minutes: 1 });
  assert.equal((await server.call("GET", `/public/documents/${one.code}`)).body.state, "hidden");
  assert.equal((await team("POST", path, { decision: "show" })).status, 204);
  assert.equal((await server.call("GET", `/public/documents/${one.code}`)).body.state, "public");
  const log = await db.all("SELECT actor_id, action, reason FROM audit_log WHERE action LIKE 'edition.%' ORDER BY id");
  assert.deepEqual(
    log.map(({ actor_id, action, reason }) => [actor_id, action, reason]),
    [
      ["team", "edition.approve", "Zahlen nachgerechnet, keine Regel verletzt"],
      ["team", "edition.hide", "respekt"],
      ["team", "edition.show", "nochmals geprüft, keine Regel verletzt"],
    ],
  );
});

test("eine Regel gibt es, oder nichts geschieht", async () => {
  const { team, path } = await waiting();
  for (const rule of [undefined, null, "", "Anna Muster hat gemeldet"])
    assert.deepEqual(errorOf(await team("POST", path, { decision: "reject", rule })), [422, "invalid", "rule"]);
  for (const target of ["/admin/people/p1", "/admin/verifications/p1"])
    assert.deepEqual(errorOf(await team("POST", target, { decision: "hide", rule: "frei erfunden" })), [422, "invalid", "rule"]);
  assert.equal(await db.value("SELECT count(*) FROM audit_log WHERE action LIKE 'edition.%' OR action LIKE 'account.%'"), 0);
  assert.equal((await team("POST", path, { decision: "reject", rule: "gesetz", reason: "Ein Satz an die Person." })).status, 204);
  assert.equal((await team("GET", path)).body.details.state, "rejected");
});

test("die Regeln heissen überall gleich: in der Verwaltung, auf /regeln und bei den Vorschlägen", () => {
  const read = (path) => readFileSync(new URL(`../../../web/${path}`, import.meta.url), "utf8");
  const page = read("texts/de/plattform/seiten/regeln.md");
  assert.deepEqual(
    [...page.matchAll(/<li id="([a-z]+)">/g)].map(([, id]) => id),
    RULES,
  );
  assert.ok(read("static/js/plattform/vorschlaege/worte.js").includes(`const RULES = [${RULES.map((id) => `"${id}"`).join(", ")}]`));
});

test("was die Person vor dem Erscheinen zurücknimmt, sieht das Team nicht mehr", async () => {
  const { person, team, one, path } = await waiting();
  assert.equal((await person("POST", `/documents/${one.id}/editions/1/withdraw`, { what: "waiting" })).status, 200);
  assert.equal((await team("GET", path)).status, 404);
  assert.equal((await team("GET", `/admin/editions/${one.code}/2`)).status, 404);
  assert.equal((await person("GET", path)).status, 403);
});

test("eine Person zeigt neue Angaben und eigene Worte, die noch niemand las", async () => {
  const { team } = await waiting();
  assert.equal((await team("GET", "/admin/people/p1")).body.details.text, null);
  await db.run("UPDATE profile SET about = 'Ich forsche zur AHV.', text_changed_at = '2027-03-01T09:00:00.000Z' WHERE member_id = 'p1'");
  const { details } = (await team("GET", "/admin/people/p1")).body;
  assert.equal(details.text.about, "Ich forsche zur AHV.");
  assert.equal((await team("POST", "/admin/people/p1", { decision: "text_ok", seen: details.seen })).status, 204);
  assert.equal((await team("GET", "/admin/people/p1")).body.details.text, null);
});

test("verborgen ist sofort überall verborgen: Liste, Seite, jede Fassung, Profil, Vorschau beim Teilen, geheimer Link", async () => {
  const MARK = "Quittenbaum";
  const server = await start(); // den Rahmen der Seiten bringt der Helfer mit
  const [person, team, reader] = [await server.member("p1"), await server.team(), await server.member("p2")];
  const one = await propose(person, { title: `${MARK} für alle` });
  await one.submit();
  const { share_token: token } = (await one.share({ on: true })).body;
  await approve(server, team, one.code, 1);
  assert.equal((await reader("PUT", "/shelf", { items: [`vorschlag:${one.code}/1`] })).status, 204);
  const places = [
    ["GET", "/public/documents"],
    ["GET", `/public/documents?query=${MARK}`],
    ["GET", `/public/documents/${one.code}`],
    ["GET", `/public/documents/${one.code}?edition=1`],
    ["GET", "/public/people/beispielperson-p1"],
    ["POST", "/public/shared", { token }],
  ];
  const seen = async () => {
    const answers = await Promise.all(places.map(async (place) => JSON.stringify((await server.call(...place)).body)));
    return [...answers, JSON.stringify((await reader("GET", "/shelf")).body), (await server.page(`/vorschlag/${one.code}`)).text];
  };
  assert.ok((await seen()).filter((text) => text.includes(MARK)).length >= 4, "vorher steht er da");
  advanceClock({ minutes: 1 });
  const begun = performance.now();
  assert.equal((await team("POST", `/admin/editions/${one.code}/1`, { decision: "hide", rule: "respekt", reason: "x" })).status, 204);
  assert.deepEqual(
    (await seen()).filter((text) => text.includes(MARK)),
    [],
  );
  assert.ok(performance.now() - begun < 60_000);
});
