// Was auf dem Gerät liegt: nur auf dem eigenen, nur für diese Person, und nach dem Abmelden nichts mehr.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { claim, countUnsent, forgetOld, keepOthers, openDevice } from "../../../web/static/js/plattform/arbeitsplatz/geraet.js";
import { forgetSignIn, isOwnDevice, rememberSignIn } from "../../../web/static/js/plattform/sitzung.js";
import { fakeIndexedDb } from "../hilfe/browserdatenbank.js";

const quiet = async () => {
  for (let index = 0; index < 20; index += 1) await new Promise((resolve) => setImmediate(resolve));
};
beforeEach(async () => {
  for (const name of ["openahv.konto", "openahv.konto.andere"]) globalThis.indexedDB?.deleteDatabase?.(name);
  await quiet();
  globalThis.indexedDB = fakeIndexedDb();
  const marks = new Map();
  globalThis.localStorage = {
    getItem: (name) => marks.get(name) ?? null,
    setItem: (name, value) => void marks.set(name, value),
    removeItem: (name) => void marks.delete(name),
  };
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

test("meldet sich jemand ab, bleibt liegen, was einer anderen Person gehört, bis sie wieder da ist", async () => {
  const names = async () => (await indexedDB.databases()).map(({ name }) => name);
  await (await openDevice("p1", { own: true })).write("document", "a", { text: "Von der ersten" });
  forgetSignIn(); // ihre Sitzung ist nur abgelaufen
  const second = await openDevice("p2", { own: true });
  await second.write("document", "b", { text: "Von der zweiten" });
  await second.erase("document", "b"); // inzwischen im Konto
  await second.write("note", "c", { text: "Auch von der zweiten" });
  await second.erase("note", "c");
  globalThis.fetch = async () => Response.json({ signed_in: true, stage: "full", member: { id: "p2", can: [], notices: [] } });
  rememberSignIn(true);
  const { mayLeave } = await import("../../../web/static/js/plattform/arbeitsplatz/abmelden.js"); // braucht eine Seite, darum erst hier
  assert.equal(await mayLeave(), true);
  forgetSignIn({ signedOut: true });
  await quiet();
  assert.deepEqual(await (await openDevice("p2", { own: true })).list("document"), []);
  const again = await openDevice("p1", { own: true });
  assert.deepEqual([await again.list("document"), await again.read("document", "a")], [["a"], { text: "Von der ersten" }]);
  await quiet();
  assert.deepEqual(await names(), ["openahv.konto"], "umgezogen ist nichts mehr");
  await again.write("document", "a", { text: "Weitergeschrieben" });
  await keepOthers("p2");
  await again.write("document", "a", { text: "Noch weiter" });
  assert.deepEqual(await (await openDevice("p1", { own: true })).read("document", "a"), { text: "Noch weiter" }, "das Neuere gilt");
});

test("kommt jemand dreissig Tage nicht wieder, verschwindet sein Text vom Gerät, der neuere von jemand anderem noch nicht", async (t) => {
  const DAY = 86_400_000;
  t.mock.timers.enable({ apis: ["Date"], now: 1000 * DAY });
  const due = () => Number(localStorage.getItem("openahv.andere")) / DAY;
  await (await openDevice("p1", { own: true })).write("document", "a", { text: "Von der ersten" });
  await keepOthers("p2");
  assert.equal(due(), 1030);
  await (await openDevice("p1", { own: true })).read("document", "a"); // sie war kurz wieder da
  assert.equal(localStorage.getItem("openahv.andere"), null, "dann wartet nichts mehr");
  await keepOthers("p2");
  indexedDB.deleteDatabase("openahv.konto");
  await quiet();
  t.mock.timers.setTime(1010 * DAY);
  await (await openDevice("p3", { own: true })).write("document", "b", { text: "Von der dritten" });
  await keepOthers("p2");
  indexedDB.deleteDatabase("openahv.konto");
  await quiet();
  assert.equal(due(), 1030, "das Älteste zählt");
  t.mock.timers.setTime(1030 * DAY - 1);
  await forgetOld();
  assert.equal(due(), 1030, "noch nicht");
  t.mock.timers.setTime(1030 * DAY);
  await forgetOld();
  assert.equal(due(), 1040);
  assert.deepEqual(await (await openDevice("p1", { own: true })).list("document"), []);
  assert.deepEqual(await (await openDevice("p3", { own: true })).read("document", "b"), { text: "Von der dritten" });
  await quiet();
  assert.deepEqual([localStorage.getItem("openahv.andere"), (await indexedDB.databases()).map(({ name }) => name)], [null, ["openahv.konto"]]);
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
