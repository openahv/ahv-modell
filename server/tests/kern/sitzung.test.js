// Das Cookie und wie lange eine Sitzung gilt. Was who() daraus macht, steht in vertrag.test.js.

import assert from "node:assert/strict";
import { test } from "node:test";
import { who } from "../../src/kern/index.js";
import { COOKIE, endOf, sessionCookie, signed } from "../../src/kern/sitzung.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

const asking = (cookie) => new Request("https://openahv.test/api/v1/session", { headers: { Cookie: cookie } });
const personOf = async (cookie) => (await who(asking(cookie)))?.id ?? null;

test("ein Cookie gilt nur mit unserer Unterschrift", async () => {
  await newServer();
  await addMember("p1");
  await addMember("p2");
  const cookie = await signIn("p1");
  assert.equal(await personOf(cookie), "p1");
  const [token, signature] = decodeURIComponent(cookie.slice(COOKIE.length + 1)).split(".");
  const other = decodeURIComponent((await signIn("p2")).slice(COOKIE.length + 1)).split(".");
  const forged = [
    token, // wer nur die Datenbank kennt, kennt das Token, aber nicht die Unterschrift
    `${token}.`,
    `${token}.${"A".repeat(43)}=`,
    `${token}.${other[1]}`,
    `${other[0]}.${signature}`,
    `${token}x.${signature}`,
    `${token}.${signature.slice(0, -1)}`,
    `${token}.${signature}.${signature}`,
    `.${signature}`,
    `${"x".repeat(5000)}.${signature}`,
  ];
  for (const value of forged) assert.equal(await personOf(`${COOKIE}=${encodeURIComponent(value)}`), null, value.slice(0, 60));
  assert.equal(await personOf(`${COOKIE}=%E0%A4%A`), null);
  assert.equal(await personOf(`openahv=${cookie.slice(COOKIE.length + 1)}`), null);
});

test("ein Cookie von einem Server mit anderem Geheimnis gilt nicht", async () => {
  await newServer();
  const value = await signed("dasselbe-token");
  await newServer();
  assert.notEqual(await signed("dasselbe-token"), value);
});

test("das Cookie ist für Skripte unsichtbar, geht nur an uns und endet auf einem fremden Gerät mit dem Fenster", async () => {
  await newServer();
  const own = await sessionCookie("token", { ownDevice: true });
  const foreign = await sessionCookie("token");
  for (const cookie of [own, foreign]) {
    for (const part of ["Path=/", "Secure", "HttpOnly", "SameSite=Lax"]) assert.ok(cookie.split("; ").includes(part), part);
    assert.doesNotMatch(cookie, /Domain=/i);
  }
  assert.match(own, /Max-Age=2592000/);
  assert.doesNotMatch(foreign, /Max-Age|Expires/);
});

// [wer, Pausen in Minuten, was nach jeder Pause gilt]
const LIVES = {
  "eigenes Gerät, sechs Tage Pause": [{}, [6 * 1440], [true]],
  "eigenes Gerät, sieben Tage Pause": [{}, [7 * 1440], [false]],
  "eigenes Gerät, jeden Tag benutzt, nach dreissig Tagen Schluss": [{}, Array(30).fill(1440), [...Array(29).fill(true), false]],
  "fremdes Gerät, zwei Stunden Pause": [{ session: { ownDevice: false } }, [119, 120], [true, false]],
  "fremdes Gerät, dauernd benutzt, nach zwölf Stunden Schluss": [
    { session: { ownDevice: false } },
    Array(12).fill(60),
    [...Array(11).fill(true), false],
  ],
  "Team, eine Stunde Pause": [{ member: { role: "team" } }, [59, 60], [true, false]],
  "Team auf eigenem Gerät, dauernd benutzt, nach zwölf Stunden Schluss": [
    { member: { role: "team" } },
    Array(24).fill(30),
    [...Array(23).fill(true), false],
  ],
  "erster Schritt, nach einer Stunde Schluss, auch wenn benutzt": [{ session: { full: false } }, [30, 29, 1], [true, true, false]],
};
for (const [name, [{ member = {}, session = {} }, pauses, expected]] of Object.entries(LIVES)) {
  test(`Dauer: ${name}`, async () => {
    await newServer();
    await addMember("p1", member);
    const cookie = await signIn("p1", session);
    const seen = [];
    for (const minutes of pauses) {
      advanceClock({ minutes });
      seen.push((await personOf(cookie)) === "p1");
    }
    assert.deepEqual(seen, expected);
  });
}

test("nicht jede Anfrage schreibt, aber der Tag des letzten Besuchs stimmt", async () => {
  const server = await newServer();
  await addMember("p1");
  const cookie = await signIn("p1");
  await personOf(cookie);
  let written = 0;
  const { batch } = server.environment.driver;
  server.environment.driver.batch = (steps) => {
    written += steps.length;
    return batch(steps);
  };
  for (let i = 0; i < 20; i += 1) await personOf(cookie);
  assert.equal(written, 0);
  advanceClock({ days: 1 });
  await personOf(cookie);
  assert.equal(await db.value("SELECT last_seen_on FROM member WHERE id = 'p1'"), clock.day());
});

test("ein erster Schritt ist noch kein Besuch", async () => {
  await newServer();
  await addMember("p1");
  await personOf(await signIn("p1", { full: false }));
  assert.equal(await db.value("SELECT last_seen_on FROM member WHERE id = 'p1'"), null);
});

test("endOf nimmt immer die frühere Grenze", async () => {
  await newServer({ now: "2027-03-01T10:00:00.000Z" });
  const session = { role: "member", factorAt: "x", ownDevice: true };
  assert.equal(endOf({ ...session, createdAt: "2027-03-01T10:00:00.000Z" }), "2027-03-08T10:00:00.000Z");
  assert.equal(endOf({ ...session, createdAt: "2027-02-01T10:00:00.000Z" }), "2027-03-03T10:00:00.000Z");
});
