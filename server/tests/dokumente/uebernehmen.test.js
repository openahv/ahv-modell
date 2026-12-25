// Zwei Fenster, und das eine übernimmt einen Vorschlag genau dann, wenn das andere ihn noch vom Gerät holt und schickt.

import assert from "node:assert/strict";
import { test } from "node:test";
import { claim, windowStore } from "../../../web/static/js/plattform/arbeitsplatz/geraet.js";
import { holdDraft } from "../../../web/static/js/plattform/arbeitsplatz/speichern.js";

globalThis.document = { body: { dataset: { plattform: "an" } }, addEventListener() {}, removeEventListener() {}, visibilityState: "visible" };
globalThis.addEventListener ??= () => {};
globalThis.removeEventListener ??= () => {};
const pause = () => new Promise((resolve) => setTimeout(resolve, 20));

test("was das andere Fenster inzwischen auf das Gerät schrieb, nimmt dieses nicht weg", async () => {
  for (const moment of ["GET", "PUT"]) {
    const id = `beispiel-${moment}-abcdefghijk`;
    const store = windowStore();
    const device = {
      place: "device",
      ...Object.fromEntries(["read", "write", "erase"].map((name) => [name, (kind, key, value) => store[name]([kind, key], value)])),
    };
    const state = { title: "Titel", draft: { text: "alt" } };
    const updated_at = "2027-01-01T00:00:00.000Z";
    const kept = { kind: "proposal", base: { revision: 1, updated_at, state }, sent: null, aside: null, conflicts: [], changedAt: 1 };
    await device.write("document", id, { ...kept, mine: { title: "Titel", draft: { text: "vom Gerät" } } });
    let go = () => {};
    const gate = new Promise((resolve) => (go = resolve)); // prettier-ignore
    const asked = [];
    globalThis.fetch = async (_address, { method }) => {
      asked.push(method);
      if (method === moment) await gate;
      return Response.json(method === "GET" ? { id, kind: "proposal", revision: 1, updated_at, ...state } : { revision: 2, updated_at });
    };
    const holding = holdDraft(id, { id: "p1" }, device);
    await pause();
    const other = await claim(`dokument.${id}`, () => {});
    assert.equal(other.held, false);
    await other.take();
    await pause();
    const newer = { title: "Titel", draft: { text: "vom Gerät, im anderen Fenster weitergeschrieben" } };
    await device.write("document", id, { ...kept, mine: newer });
    go();
    assert.equal(await holding, null, `${moment}: Dieses Fenster hat ihn nicht mehr`);
    await pause();
    assert.deepEqual((await device.read("document", id))?.mine, newer, moment);
    if (moment === "GET") assert.deepEqual(asked, ["GET"], "und schickt auch nichts mehr");
    other.release();
  }
});
