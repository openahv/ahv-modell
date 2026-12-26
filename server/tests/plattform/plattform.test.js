import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runSchedule } from "../../src/app.js";
import { count } from "../../src/kern/index.js";
import { networkOf } from "../../src/plattform/anschluss.js";
import { clearTasks, lastRuns, reasonOf, runTasks, SCHEDULE, task, taskNames, withoutPersons } from "../../src/plattform/aufgaben.js";
import { clock, db, hash, keyedHash, queueMail, random, sameText, secondDb, secret } from "../../src/plattform/index.js";
import { advanceClock, setClock } from "../../src/plattform/uhr.js";
import { sendQueued } from "../../src/plattform/warteliste.js";
import { addMember } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

test("Uhr: rechnet mit Dauern, auch zurück und über den Monat hinaus", () => {
  setClock("2027-02-28T23:30:00.000Z");
  assert.equal(clock.now(), "2027-02-28T23:30:00.000Z");
  assert.equal(clock.day(), "2027-02-28");
  assert.equal(clock.plus({ hours: 1 }), "2027-03-01T00:30:00.000Z");
  assert.equal(clock.plus({ days: -30 }), "2027-01-29T23:30:00.000Z");
  assert.equal(clock.plus({ minutes: 10 }, "2027-01-01T00:00:00.000Z"), "2027-01-01T00:10:00.000Z");
  assert.equal(clock.secondsUntil("2027-02-28T23:30:10.500Z"), 11);
  assert.equal(clock.secondsUntil("2020-01-01T00:00:00.000Z"), 0);
  advanceClock({ hours: 1 });
  assert.equal(clock.day(), "2027-03-01");
  assert.throws(() => clock.plus({ stunden: 1 }), TypeError);
  setClock(null);
  assert.ok(Math.abs(Date.parse(clock.now()) - Date.now()) < 1000);
});

test("Zufall: richtige Form, gleichmässig verteilt, nichts doppelt", () => {
  const ids = new Set(Array.from({ length: 5000 }, () => random.id()));
  assert.equal(ids.size, 5000);
  for (const id of ids) assert.match(id, /^[0-9a-hjkmnp-tv-z]{26}$/);
  const counts = {};
  for (let i = 0; i < 10_000; i += 1) {
    const code = random.code();
    assert.match(code, /^[2-9A-HJKMNP-TV-Z]{6}$/);
    for (const sign of code) counts[sign] = (counts[sign] ?? 0) + 1;
  }
  assert.equal(Object.keys(counts).length, 30);
  for (const value of Object.values(counts)) assert.ok(Math.abs(value - 2000) < 250, `${value} statt rund 2000`);
  assert.match(random.token(), /^[A-Za-z0-9_-]{32}$/);
  assert.match(random.digits(6), /^\d{6}$/);
  const seen = new Set(Array.from({ length: 1000 }, () => random.int(3, 7)));
  assert.deepEqual([...seen].sort(), [3, 4, 5, 6, 7]);
});

test("Prüfwerte: bekannte Werte, je Zweck verschieden, Vergleich ohne Abkürzung", async () => {
  await newServer();
  assert.equal(await hash("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.notEqual(await keyedHash("a", "x"), await keyedHash("b", "x"));
  assert.equal(await keyedHash("a", "x"), await keyedHash("a", "x"));
  assert.equal(sameText("abc", "abc"), true);
  assert.equal(sameText("", ""), true);
  for (const [a, b] of [
    ["abc", "abd"],
    ["abc", "ab"],
    ["ab", "abc"],
    ["", "a"],
    ["a", ""],
    ["abcabc", "abc"],
  ])
    assert.equal(sameText(a, b), false, `${a} ${b}`);
  assert.throws(() => secret("GIBT_ES_NICHT"), /GIBT_ES_NICHT/);
});

test("Anschluss: IPv6 zählt je Netz, IPv4 je Adresse", () => {
  assert.equal(networkOf("203.0.113.7"), "203.0.113.7");
  assert.equal(networkOf("::ffff:203.0.113.7"), "203.0.113.7");
  assert.equal(networkOf("2001:db8:1:2:3:4:5:6"), "2001:db8:1:2");
  assert.equal(networkOf("2001:0DB8:0001:0002::1"), "2001:db8:1:2");
  assert.equal(networkOf("2001:db8::1"), "2001:db8:0:0");
  assert.equal(networkOf("::1"), "0:0:0:0");
  assert.equal(networkOf("fe80::1%eth0"), "fe80:0:0:0");
});

test("Zähler: von einem Anschluss bleibt nach einem Tag nichts, die Einladungen zählen eine Woche", async () => {
  await newServer();
  await count("sign_in", { connection: "a", address: "person@beispiel.test" });
  for (let i = 0; i < 20; i += 1) await count("invite", { all: true });
  const tooMany = (error) => error.code === "too_many";
  await assert.rejects(count("invite", { all: true }), tooMany);
  advanceClock({ days: 2 });
  assert.deepEqual(await runSchedule(SCHEDULE.hour), []);
  const left = (await db.all("SELECT name FROM counter")).map((row) => row.name);
  assert.ok(left.length > 0 && left.every((name) => name.endsWith(":all")), left.join(" "));
  await assert.rejects(count("invite", { all: true }), tooMany);
  advanceClock({ days: 8 });
  await runSchedule(SCHEDULE.hour);
  assert.equal(await db.value("SELECT count(*) FROM counter"), 0);
  await count("invite", { all: true });
});

test("Aufgaben: Ist der Riegel zu oder fehlt er, ruht alles, auch die Mails von damals", async (context) => {
  const report = context.mock.method(console, "error", () => {});
  const server = await newServer();
  await addMember("p1");
  await db.batch([queueMail("reminder", { member: "p1" })]);
  for (const sql of ["UPDATE gate SET is_open = 0", "DELETE FROM gate", "DROP TABLE gate"]) {
    await secondDb.run(sql);
    for (const cron of Object.values(SCHEDULE)) assert.deepEqual(await runSchedule(cron), [], sql);
    assert.deepEqual([server.mail.box.length, await db.value("SELECT count(*) FROM job_run")], [0, 0], sql);
    // Zugemacht hat ihn das Team. Fehlt er oder schweigt die zweite Datenbank, stünde sonst alles still, ohne dass es jemand erfährt.
    const broken = !sql.includes("is_open");
    assert.equal(report.mock.callCount(), broken ? Object.keys(SCHEDULE).length : 0, sql);
    for (const { arguments: said } of report.mock.calls) assert.match(said[0], /"what":"gate_unreadable","reason":"[^"]+"/);
    report.mock.resetCalls();
  }
  const open = await newServer();
  await addMember("p1");
  await db.batch([queueMail("reminder", { member: "p1" })]);
  assert.deepEqual(await runSchedule(SCHEDULE["5min"]), []);
  assert.equal(open.mail.box.length, 1);
});

test("Aufgaben: eine scheitert, die anderen laufen, und beides steht in der Verwaltung", async () => {
  await newServer();
  for (const name of ["mails", "zaehler"]) assert.ok(taskNames().includes(name), `${name} gehört zum Rahmen`);
  clearTasks();
  const ran = [];
  task("gut", "night", async () => ran.push("gut"));
  task("kaputt", "night", async () => {
    throw new Error("550 5.1.1 <person@beispiel.test> von 203.0.113.7 abgelehnt");
  });
  task("danach", "night", async () => ran.push("danach"));
  task("stündlich", "hour", async () => ran.push("stündlich"));
  assert.deepEqual(await runTasks("night"), ["kaputt"]);
  assert.deepEqual(ran, ["gut", "danach"]);
  const rows = await db.all("SELECT name, last_ok_at, last_error_at, last_error FROM job_run ORDER BY name");
  assert.deepEqual(
    rows.map((row) => [row.name, row.last_ok_at !== null, row.last_error_at !== null]),
    [
      ["danach", true, false],
      ["gut", true, false],
      ["kaputt", false, true],
    ],
  );
  assert.doesNotMatch(rows[2].last_error, /beispiel|203\.0/);
  await db.run("INSERT INTO job_run (name, last_ok_at) VALUES ('von früher', '2020-01-01T00:00:00.000Z')");
  const runs = await lastRuns();
  assert.deepEqual(
    runs.map((run) => [run.name, run.every, run.last_ok_at !== null, run.last_error !== ""]),
    [
      ["sicherung", null, false, false],
      ["gut", "night", true, false],
      ["kaputt", "night", false, true],
      ["danach", "night", true, false],
      ["stündlich", "hour", false, false],
    ],
  );
  assert.throws(() => task("gut", "night", async () => {}), TypeError);
  assert.throws(() => task("neu", "jährlich", async () => {}), TypeError);
});

test("Aufgaben: der Zeitplan steht genauso in wrangler.jsonc", () => {
  const text = readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8");
  const crons = JSON.parse(/"crons":\s*(\[[^\]]*\])/.exec(text)[1]);
  assert.deepEqual(crons.sort(), Object.values(SCHEDULE).sort());
});

test("Störungen: kein Name, keine Adresse, kein Anschluss, kein Schlüssel im Protokoll", () => {
  const text = withoutPersons(`Mail an person.a@beispiel.test von 2001:db8:1:2:3:4:5:6 mit ${random.token()} und ${random.id()}`);
  assert.equal(text, "Mail an <Adresse> von <Anschluss> mit <Kennung> und <Kennung>");
  assert.ok(withoutPersons("x ".repeat(500)).length <= 200);
  assert.equal(reasonOf(new TypeError("Text an person@beispiel.test")), "TypeError: Text an <Adresse>");
  // Wer etwas nicht lesen kann, zitiert es in der Meldung.
  const broken = "(Diagnose";
  for (const read of [() => JSON.parse("Meine Diagnose"), () => new RegExp(broken)])
    assert.throws(read, (error) => error.message.includes("Diagnose") && reasonOf(error) === "SyntaxError");
});

test("Warteliste: sendet, was fällig ist, genau einmal", async () => {
  const server = await newServer();
  await addMember("p1");
  await db.batch([queueMail("edition_approved", { member: "p1" }, { code: "K7M2QX" })]);
  assert.doesNotMatch(JSON.stringify(await db.all("SELECT * FROM mail_queue")), /beispiel/);
  await Promise.all([sendQueued(), sendQueued()]);
  assert.deepEqual(server.mail.box, [{ to: "p1@beispiel.test", template: "edition_approved", data: { code: "K7M2QX" } }]);
  assert.equal(await db.value("SELECT count(*) FROM mail_queue"), 0);
});

test("Warteliste: fällt der Maildienst aus, versucht sie es später wieder und gibt nach acht Mal auf", async () => {
  const server = await newServer();
  await addMember("p1");
  await db.batch([queueMail("reminder", { member: "p1" })]);
  server.mail.fail = new Error("Verbindung zu person@beispiel.test abgelehnt");
  let tries = 0;
  while ((await db.value("SELECT count(*) FROM mail_queue")) === 1) {
    await assert.rejects(sendQueued(), (error) => !/beispiel/.test(error.message));
    await sendQueued(); // zu früh, geschieht nichts
    tries += 1;
    advanceClock({ days: 2 });
  }
  assert.equal(tries, 8);
  assert.equal(server.mail.box.length, 0);
});

test("Warteliste: Bricht ein Lauf mitten im letzten Versuch ab, bleibt die Zeile nicht für immer liegen", async () => {
  await newServer();
  await addMember("p1");
  await db.batch([queueMail("reminder", { member: "p1" })]);
  await db.run("UPDATE mail_queue SET attempts = 8, next_try_at = ?", clock.plus({ minutes: 10 }));
  await sendQueued(); // noch gehört sie dem anderen Lauf
  assert.equal(await db.value("SELECT count(*) FROM mail_queue"), 1);
  advanceClock({ minutes: 11 });
  await assert.rejects(sendQueued(), /aufgegeben/, "die Verwaltung erfährt davon");
  assert.equal(await db.value("SELECT count(*) FROM mail_queue"), 0);
});

test("Warteliste: nach dem Ausfall geht sie hinaus, und wer weg ist, bekommt nichts", async () => {
  const server = await newServer();
  await addMember("p1");
  await addMember("p2");
  await db.batch([queueMail("reminder", { member: "p1" }), queueMail("reminder", { member: "p2" })]);
  server.mail.fail = new Error("weg");
  await assert.rejects(sendQueued());
  server.mail.fail = null;
  await db.run("DELETE FROM auth_user WHERE id = 'p2'");
  advanceClock({ minutes: 6 });
  await sendQueued();
  assert.deepEqual(
    server.mail.box.map((mail) => mail.to),
    ["p1@beispiel.test"],
  );
});
