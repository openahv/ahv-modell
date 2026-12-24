// Zwei Dinge zur selben Zeit. Zwischen zwei Fragen an die Datenbank kann alles geschehen, denn jede geht über das Netz. Darum lassen diese Tests das
// Störende nicht irgendwann geschehen, sondern der Reihe nach vor jeder einzelnen Frage, bis es keine mehr gibt.

import assert from "node:assert/strict";
import { test } from "node:test";
import { eraseUnused, expireConfirmations } from "../../src/konten/aufraeumen.js";
import { caseOf } from "../../src/konten/faelle.js";
import { decidePerson } from "../../src/konten/personen.js";
import { clock, db, secondDb } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { appCode, newDevice, steady } from "../hilfe/geraet.js";
import { elsewhere, newAccount, passwordSignIn } from "../hilfe/konto.js";
import { newServer } from "../hilfe/server.js";

const TEAM = { id: "team" };
const code = (answer) => answer.body?.error?.code ?? answer.status;

/** Führt `work` aus, und genau vor der k-ten Frage an die Datenbank geschieht `intrude`. `hit` ist false, wenn es so viele Fragen gar nicht gab. */
async function interrupted(server, k, work, intrude) {
  const { driver } = server.environment;
  const { query, batch } = driver;
  let [left, hit] = [k, false];
  const before = async () => {
    left -= 1;
    if (left !== 0) return;
    hit = true;
    Object.assign(driver, { query, batch }); // Was stört, stellt selbst Fragen
    await intrude();
  };
  driver.query = (step) => before().then(() => query(step));
  driver.batch = (steps) => before().then(() => batch(steps));
  try {
    return { answer: await work(), hit };
  } finally {
    Object.assign(driver, { query, batch });
  }
}

/** Ruft `round(k)` auf, bis es keine k-te Frage mehr gibt. */
async function everywhere(round) {
  for (let k = 1; k < 60; k += 1) if (!(await round(k))) return assert.ok(k > 3, `nur ${k - 1} Stellen`);
  assert.fail("kein Ende");
}

test("wechselt der Name, während die Prüfkarte entsteht, bestätigt das Team nie einen Namen, den es nicht sah", async () => {
  await everywhere(async (k) => {
    const server = await newServer();
    await addMember("team", { role: "team" });
    await addMember("a");
    await db.run(
      "INSERT INTO verification (id, member_id, method, strength, requested_at, submitted_at) VALUES ('v1', 'a', 'call', 'strong', ?, ?)",
      clock.now(),
      clock.now(),
    );
    const cookie = await signIn("a");
    const { answer: card, hit } = await interrupted(
      server,
      k,
      () => caseOf("verification", "a"),
      () => server.call("PUT", "/profile", { display_name: "Beispielperson Bekannt", revision: 1 }, { cookie }),
    );
    await decidePerson("a", { decision: "confirm", seen: card.details.seen, proofs: [{ id: "v1", strength: "strong" }] }, TEAM).catch((error) =>
      assert.equal(error.code, "conflict"),
    );
    const confirmed = await db.value("SELECT confirmed_name FROM verification WHERE id = 'v1'");
    assert.ok(
      confirmed === null || confirmed === card.details.name,
      `Stelle ${k}: Auf der Karte stand «${card.details.name}», bestätigt ist «${confirmed}»`,
    );
    return hit;
  });
});

test("dasselbe bei neuen Angaben, die auf das Team warten", async () => {
  await everywhere(async (k) => {
    const server = await newServer();
    await addMember("team", { role: "team" });
    await addMember("a", { verified: true, handle: "beispielperson-a" });
    const cookie = await signIn("a");
    await server.call("PUT", "/profile", { display_name: "Beispielperson Harmlos", revision: 1 }, { cookie });
    const { answer: card, hit } = await interrupted(
      server,
      k,
      () => caseOf("profile", "a"),
      () => server.call("PUT", "/profile", { display_name: "Beispielperson Bekannt", revision: 2 }, { cookie }),
    );
    await decidePerson("a", { decision: "approve", seen: card.details.seen }, TEAM).catch((error) => assert.equal(error.code, "conflict"));
    const now = await db.value("SELECT display_name FROM profile WHERE member_id = 'a'");
    assert.ok(now === "Beispielperson a" || now === card.details.pending.display_name, `Stelle ${k}: übernommen ist «${now}»`);
    return hit;
  });
});

test("setzt das Team die Faktoren zurück, während jemand einen neuen einrichtet, bleibt keiner übrig", async () => {
  for (const what of ["Passkey", "App"])
    await everywhere(async (k) => {
      const server = await newServer();
      await addMember("team", { role: "team" });
      const { id, browser } = await newAccount(server, "person@beispiel.test", { passkey: what === "App", app: what === "Passkey" });
      let send;
      if (what === "Passkey") {
        const options = (await browser.call("POST", "/account/factors/passkey/start")).body;
        const response = newDevice().register(options);
        send = () => browser.call("POST", "/account/factors/passkey", { name: "Neu", response });
      } else {
        await browser.call("PATCH", "/account", { password: "vier gelbe Velos im Schnee" });
        const { secret } = (await browser.call("POST", "/account/factors/totp/start")).body;
        await steady();
        send = () => browser.call("POST", "/account/factors/totp", { code: appCode(secret) });
      }
      const { answer, hit } = await interrupted(server, k, send, () =>
        decidePerson(id, { decision: "reset_factors", reason: "Konto übernommen" }, TEAM),
      );
      if (!hit) {
        assert.equal(answer.status, 201, "ohne Störung geht es");
        return false;
      }
      const left = await db.one(
        `SELECT (SELECT count(*) FROM auth_passkey WHERE userId = ?1) + (SELECT count(*) FROM auth_totp WHERE userId = ?1) + (SELECT count(*) FROM auth_account WHERE userId = ?1) AS factors,
                (SELECT count(*) FROM auth_session WHERE userId = ?1) AS sessions, (SELECT reset_from FROM member WHERE id = ?1) AS reset_from`,
        id,
      );
      assert.deepEqual(
        { ...left },
        { factors: 0, sessions: 0, reset_from: clock.plus({ hours: 72 }) },
        `${what}, Stelle ${k}, Antwort ${answer.status}`,
      );
      return true;
    });
});

test("beginnt ein zweites Fenster mit der App von vorn, während das erste bestätigt, gilt am Ende genau eine App", async () => {
  await everywhere(async (k) => {
    const server = await newServer();
    const { id, browser, secret: old } = await newAccount(server, "person@beispiel.test", { passkey: false, app: true });
    const { secret } = (await browser.call("POST", "/account/factors/totp/start")).body;
    await steady();
    const { answer, hit } = await interrupted(
      server,
      k,
      () => browser.call("POST", "/account/factors/totp", { code: appCode(secret) }),
      () => browser.call("POST", "/account/factors/totp/start"),
    );
    assert.equal(await db.value("SELECT count(*) FROM auth_totp WHERE userId = ? AND verified = 1", id), 1, `Stelle ${k}`);
    // Es gilt die App, von der die Antwort spricht
    const other = elsewhere(server, 3);
    await passwordSignIn(other, "person@beispiel.test");
    advanceClock({ minutes: 6 }); // Der Code von eben gilt fünf Minuten lang kein zweites Mal
    const works = answer.status === 201 ? secret : old;
    assert.equal(code(await other.call("POST", "/session/second-factor", { code: appCode(works) })), 200, `Stelle ${k}, Antwort ${answer.status}`);
    return hit;
  });
});

test("läuft eine Aufgabe der Nacht zweimal zugleich, bekommt niemand zwei Mails, und niemand wird doppelt gelöscht", async () => {
  const server = await newServer();
  const mails = () =>
    db
      .all("SELECT template, count(*) AS n FROM mail_queue GROUP BY template ORDER BY template")
      .then((rows) => rows.map(({ template, n }) => `${template} ${n}`));
  const twice = (run) => Promise.all([run(), run()]);
  await addMember("a", { verified: true });
  advanceClock({ days: 725 });
  await twice(expireConfirmations);
  assert.deepEqual(await mails(), ["person_expires 1"]);
  advanceClock({ days: 10 });
  await twice(expireConfirmations);
  assert.deepEqual(await mails(), ["person_expired 1", "person_expires 1"]);
  assert.equal(await db.value("SELECT count(*) FROM audit_log WHERE action = 'account.expire'"), 1);

  await db.run("DELETE FROM mail_queue");
  await db.run("UPDATE member SET last_seen_on = ? WHERE id = 'a'", clock.day());
  await addMember("b");
  await db.run("UPDATE member SET last_seen_on = ? WHERE id = 'b'", clock.plus({ days: -701 }).slice(0, 10));
  await twice(eraseUnused);
  assert.deepEqual(await mails(), ["account_unused 1"]);
  await db.run(
    "UPDATE member SET unused_mails = 2, unused_mailed_on = ?, last_seen_on = ? WHERE id = 'b'",
    clock.plus({ days: -8 }).slice(0, 10),
    clock.plus({ days: -800 }).slice(0, 10),
  );
  server.mail.box.length = 0;
  await twice(eraseUnused);
  assert.equal(server.mail.box.filter((mail) => mail.template === "account_deleted").length, 1);
  assert.equal(await db.value("SELECT count(*) FROM audit_log WHERE action = 'account.erase'"), 1);
});

test("meldet sich jemand im letzten Augenblick wieder an, löscht der Server das Konto nicht", async () => {
  const server = await newServer();
  await everywhere(async (k) => {
    const id = `p${k}`;
    await addMember(id);
    await db.run(
      "UPDATE member SET unused_mails = 2, unused_mailed_on = ?, last_seen_on = ? WHERE id = ?",
      clock.plus({ days: -8 }).slice(0, 10),
      clock.plus({ days: -800 }).slice(0, 10),
      id,
    );
    let visited = false;
    const { hit } = await interrupted(server, k, eraseUnused, async () => {
      visited = (await db.value("SELECT 1 FROM member WHERE id = ?", id)) !== null;
      if (visited) await server.call("GET", "/session", null, { cookie: await signIn(id) });
    });
    assert.equal(await db.value("SELECT count(*) FROM member WHERE id = ?", id), visited ? 1 : 0, `Stelle ${k}`);
    assert.equal(await secondDb.value("SELECT count(*) FROM stop_list WHERE subject = ?", id), visited ? 0 : 1, `Stelle ${k}: Löschliste`);
    return hit;
  });
});
