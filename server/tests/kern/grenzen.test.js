// Grenzen genau: kein Doppeltes am Rand einer Spanne, und wer abgelehnt wird, hält niemand anderen auf.

import assert from "node:assert/strict";
import { test } from "node:test";
import { count, reopen } from "../../src/kern/index.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { LIMITS } from "../../src/rahmen/aufrufe.js";
import { newServer } from "../hilfe/server.js";

const passes = async (times, limit, subject) => {
  let passed = 0;
  for (let i = 0; i < times; i += 1)
    await count(limit, typeof subject === "function" ? subject(i) : subject).then(
      () => {
        passed += 1;
      },
      () => {},
    );
  return passed;
};

for (const now of ["2027-03-01T10:09:59.000Z", "2027-03-01T23:59:59.000Z", "2027-02-28T23:55:00.000Z"]) {
  test(`um ${now.slice(11, 19)} geht nicht doppelt so viel durch`, async () => {
    await newServer({ now });
    const subject = { address: "person@beispiel.test" };
    assert.equal(await passes(100, "sign_in", subject), 20);
    for (let minute = 0; minute < 9; minute += 1) {
      advanceClock({ minutes: 1 });
      assert.equal(await passes(5, "sign_in", subject), 0, `nach ${minute + 1} Minuten`);
    }
    advanceClock({ minutes: 1 });
    assert.equal(await passes(100, "sign_in", subject), 20);
  });
}

test("in keinen zehn Minuten gehen mehr als zwanzig durch, auch wenn jemand gleichmässig weiter probiert", async () => {
  await newServer();
  const times = [];
  for (let second = 0; second < 3600; second += 7) {
    if ((await passes(1, "sign_in", { address: "person@beispiel.test" })) === 1) times.push(second);
    advanceClock({ seconds: 7 });
  }
  for (const [index, time] of times.entries()) assert.ok(times.slice(index).filter((entry) => entry - time < 600).length <= 20);
  assert.ok(times.length >= 100, `nur ${times.length} in einer Stunde, also hält Weiterprobieren die echte Person draussen`);
});

test("wer am Anschluss scheitert, verbraucht nichts von fremden Adressen", async () => {
  await newServer();
  const attack = (i) => ({ address: `opfer-${i % 50}@beispiel.test`, connection: "angriff" });
  assert.equal(await passes(1000, "sign_in", attack), 20);
  // Die Adressen, die nicht an die Reihe kamen, haben alle ihre zwanzig Versuche noch
  assert.equal(await passes(25, "sign_in", { address: "opfer-49@beispiel.test", connection: "daheim" }), 20);
});

test("zurückgeben: Was nicht zählen soll, zählt nicht", async () => {
  await newServer();
  const subject = { address: "person@beispiel.test", connection: "a" };
  for (let i = 0; i < 50; i += 1) await (await count("sign_in", subject))();
  assert.equal(await passes(30, "sign_in", subject), 20);
  assert.equal(await db.value("SELECT count(*) FROM counter WHERE value < 0"), 0);
});

test("hundert zugleich: genau so viele wie erlaubt", async () => {
  await newServer();
  const results = await Promise.allSettled(Array.from({ length: 100 }, () => count("sign_in", { address: "a@beispiel.test", connection: "b" })));
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 20);
  const reason = results.find((result) => result.status === "rejected").reason;
  assert.equal(reason.code, "too_many");
  assert.equal(reason.retryAfter, 600);
});

test("die Wartezeit nennt den Augenblick, in dem wieder etwas frei wird", async () => {
  await newServer();
  const subject = { connection: "a" };
  await count("mail", subject);
  advanceClock({ minutes: 20 });
  for (let i = 0; i < 9; i += 1) await count("mail", subject);
  await assert.rejects(count("mail", subject), (error) => error.retryAfter === 40 * 60);
  advanceClock({ minutes: 40 });
  await count("mail", subject);
  await assert.rejects(count("mail", subject), (error) => error.retryAfter === 20 * 60);
});

test("wieder öffnen: Danach zählt für diese eine Adresse alles von vorn, auch was vor Mitternacht war, und für andere ändert sich nichts", async () => {
  await newServer({ now: "2027-03-01T23:50:00.000Z" });
  const [mine, other] = [{ address: "a@beispiel.test" }, { address: "b@beispiel.test" }];
  for (const subject of [mine, other]) await count("mail_place", subject);
  advanceClock({ minutes: 20 });
  await assert.rejects(count("mail_place", mine), (error) => error.code === "too_many");
  await db.batch([await reopen("mail_place", mine)]);
  await count("mail_place", mine);
  for (const subject of [mine, other]) await assert.rejects(count("mail_place", subject), (error) => error.code === "too_many");
});

test("jede Grenze der Schnittstelle lässt sich zählen und endet", async () => {
  await newServer();
  for (const [name, { rules }] of Object.entries(LIMITS)) {
    const rule = rules.find((entry) => entry.then !== "puzzle");
    if (rule.max > 100) continue;
    const subject = { [rule.per]: rule.per === "all" ? true : "eins" };
    assert.equal(await passes(rule.max + 3, name, subject), Math.min(...rules.filter((entry) => subject[entry.per]).map((entry) => entry.max)), name);
  }
});
