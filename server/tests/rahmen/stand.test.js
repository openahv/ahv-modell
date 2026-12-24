// Was die Verwaltung über den Betrieb wissen und umlegen kann, gleich aus welchem Baustein es kommt.

import assert from "node:assert/strict";
import { test } from "node:test";
import { audit, count } from "../../src/kern/index.js";
import { teamIds } from "../../src/konten/personen.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { LIMITS } from "../../src/rahmen/aufrufe.js";
import { allAmounts } from "../../src/rahmen/bausteine.js";
import { readSwitches, switchStep } from "../../src/rahmen/schalter.js";
import { addMember } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

test("Mengen für alle: gezählt wird gleich wie bei der Grenze, und nach ihrer Spanne ist wieder alles frei", async () => {
  await newServer();
  const amounts = async () => Object.fromEntries((await allAmounts()).map(({ name, used, of }) => [name, [used, of]]));
  const most = (name) => LIMITS[name].rules.find(({ per }) => per === "all").max;
  const names = ["mail", "notice", "signup", "invite"];
  const nothing = Object.fromEntries(names.map((name) => [name, [0, most(name)]]));
  assert.deepEqual(await amounts(), nothing);
  assert.deepEqual(
    (await allAmounts()).map(({ name }) => name),
    names,
    "jede Menge steht nur einmal da, Grenzen je Adresse oder Anschluss fehlen",
  );

  // Drei Mails an dieselbe Adresse, die vierte lehnt schon die Grenze je Adresse ab. Sie zählt auch für alle nicht
  for (let i = 0; i < 4; i += 1) await count("mail", { address: "a@beispiel.test", connection: "a", all: true }).catch(() => {});
  await count("mail", { address: "b@beispiel.test", connection: "b", all: true });
  assert.deepEqual(await amounts(), { ...nothing, mail: [4, most("mail")] });

  for (let i = 0; i < most("invite"); i += 1) await count("invite", { all: true });
  await assert.rejects(count("invite", { all: true }), (error) => error.code === "too_many");
  assert.deepEqual((await amounts()).invite, [most("invite"), most("invite")]);
  advanceClock({ days: 1 });
  assert.deepEqual(await amounts(), { ...nothing, invite: [most("invite"), most("invite")] }, "die Einladungen zählen eine Woche");
  advanceClock({ days: 6 });
  assert.deepEqual(await amounts(), nothing);
});

test("Notbremse: der Schritt legt eine um und nennt, wer es war, auch wenn ihre Zeile fehlt", async () => {
  await newServer();
  const before = await readSwitches();
  const lastBy = () => db.value("SELECT changed_by FROM switch WHERE name = 'registration'");
  await db.batch([switchStep("registration", false, "t1"), audit({ id: "t1" }, "switch.set", "schalter:registration", "Wartung")]);
  assert.deepEqual([await readSwitches(), await lastBy()], [{ ...before, registration: false }, "t1"]);
  await db.run("DELETE FROM switch WHERE name = 'registration'");
  await db.batch([switchStep("registration", true)]);
  assert.deepEqual([await readSwitches(), await lastBy()], [{ ...before, registration: true }, null]);
  await assert.rejects(db.batch([audit("system", "switch.set", "schalter:alles"), switchStep("alles", true)]));
  assert.equal(await db.value("SELECT count(*) FROM audit_log"), 1, "was nicht geht, steht auch nicht im Protokoll");
});

test("an das ganze Team: nur wer dazugehört und nicht gesperrt ist", async () => {
  await newServer();
  await addMember("t2", { role: "team" });
  await addMember("t1", { role: "team" });
  await addMember("t3", { role: "team", status: "blocked" });
  await addMember("p1", { verified: true });
  assert.deepEqual(await teamIds(), ["t1", "t2"]);
});
