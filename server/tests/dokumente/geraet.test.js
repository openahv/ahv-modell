// Was auf dem Gerät liegt: nur auf dem eigenen, nur für diese Person, und nach dem Abmelden nichts mehr.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { claim, countUnsent, openDevice } from "../../../web/static/js/plattform/arbeitsplatz/geraet.js";
import { forgetSignIn, isOwnDevice, rememberSignIn } from "../../../web/static/js/plattform/sitzung.js";
import { fakeIndexedDb } from "../hilfe/browserdatenbank.js";

const quiet = async () => {
  for (let index = 0; index < 20; index += 1) await new Promise((resolve) => setImmediate(resolve));
};
beforeEach(async () => {
  globalThis.indexedDB?.deleteDatabase?.("openahv.konto");
  await quiet();
  globalThis.indexedDB = fakeIndexedDb();
  let cookie = "";
  globalThis.document = {
    body: { dataset: { plattform: "an" } },
    get cookie() {
      return cookie;
    },
    set cookie(text) {
      const [entry, ...rules] = text.split("; ");
      cookie = rules.includes("Max-Age=0") ? "" : entry;
    },
  };
});

test("auf dem eigenen Gerät bleibt es liegen, für jede Person getrennt", async () => {
  const one = await openDevice("p1", { own: true });
  assert.equal(one.place, "device");
  await one.write("document", "a", { text: "Privat" });
  await one.write("note", "n", { text: "Notiz" });
  const again = await openDevice("p1", { own: true });
  assert.deepEqual(
    [await again.read("document", "a"), await again.list("document"), await again.read("document", "b")],
    [{ text: "Privat" }, ["a"], null],
  );
  const two = await openDevice("p2", { own: true });
  assert.deepEqual([await two.read("document", "a"), await two.list("document")], [null, []]);
  assert.deepEqual([await countUnsent("p1"), await countUnsent("p2")], [2, 0]);
  await again.erase("document", "a");
  assert.equal(await countUnsent("p1"), 1);
});

test("auf einem fremden Gerät und in einem Browser ohne Datenbank lebt es nur im Fenster", async () => {
  const foreign = await openDevice("p1", { own: false });
  await foreign.write("document", "a", { text: "Privat" });
  assert.deepEqual([foreign.place, await foreign.read("document", "a")], ["window", { text: "Privat" }]);
  assert.deepEqual(await indexedDB.databases(), [], "nicht einmal eine leere Datenbank");
  assert.equal(await countUnsent("p1"), 0);
  assert.deepEqual(await indexedDB.databases(), [], "auch das Nachzählen legt keine an");
  globalThis.indexedDB = {
    open() {
      throw new DOMException("denied", "SecurityError");
    },
  };
  assert.equal((await openDevice("p1", { own: true })).place, "window");
  assert.equal(await countUnsent("p1"), 0);
});

test("wer sich abmeldet, nimmt alles mit, auch wenn der Arbeitsplatz noch offen ist", async () => {
  const device = await openDevice("p1", { own: true });
  await device.write("document", "a", { text: "Privat" });
  forgetSignIn();
  await quiet();
  assert.equal(await countUnsent("p1"), 1, "läuft nur die Sitzung ab, bleibt es liegen");
  forgetSignIn({ signedOut: true });
  await quiet();
  assert.deepEqual(await indexedDB.databases(), []);
  await device.write("document", "b", { text: "Neu" });
  assert.deepEqual(await device.list("document"), ["b"], "danach geht es von vorn");
});

test("ob es das eigene Gerät ist, hat die Person beim Anmelden gesagt", () => {
  assert.equal(isOwnDevice(), false);
  rememberSignIn(false);
  assert.equal(isOwnDevice(), false);
  rememberSignIn(true);
  assert.equal(isOwnDevice(), true);
});

test("dasselbe Dokument ist nur in einem Fenster offen, und ein anderes kann es übernehmen", async () => {
  const name = `dokument.${Math.random()}`;
  let lost = 0;
  const count = () => {
    lost += 1;
  };
  const first = await claim(name, count);
  const second = await claim(name, count);
  assert.deepEqual([first.held, second.held], [true, false]);
  await second.take();
  await quiet();
  assert.deepEqual([second.held, lost], [true, 1]);
  second.release();
  await quiet();
  const third = await claim(name, count);
  assert.deepEqual([third.held, lost], [true, 1], "wer selbst schliesst, hat nichts verloren");
  third.release();
});
