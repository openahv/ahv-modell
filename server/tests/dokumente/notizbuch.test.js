// Das Notizbuch im Browser gegen den echten Server: abgeschossene Fenster, verlorene Antworten, zwei Geräte, Stunden ohne Netz. Am Schluss steht immer jeder
// Text da, den jemand geschrieben und nicht selbst gelöscht hat, und keiner zweimal.

import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { openNotebook } from "../../../web/static/js/plattform/arbeitsplatz/notizbuch.js";
import { isInAccount, newDraft, openDraft, PACE } from "../../../web/static/js/plattform/arbeitsplatz/speichern.js";
import { db } from "../../src/plattform/index.js";
import { pass, quiet, start, stopClock } from "./fenster.js";
import { proposal } from "./vorschlag-beispiel.js";

beforeEach(stopClock);
afterEach(() => mock.timers.reset());

const MODEL = { version: "2.0.0", commit: "0".repeat(40) };
const noteAt = (body, more = {}) => ({ anchor: "regler:reference_age_men", anchor_label: "Referenzalter Männer", model: MODEL, body, ...more });
const inAccount = async () => (await db.all("SELECT body FROM note WHERE deleted_at IS NULL ORDER BY body")).map(({ body }) => body);
const textsOf = (notebook) => notebook.all.map(({ body }) => body).sort();
async function opened(window, more = {}) {
  const notebook = openNotebook({ ...window, ...more });
  await notebook.open().catch(() => {});
  return notebook;
}

test("schreiben, ändern, löschen, zurückholen: zuerst auf dem Gerät, dann im Konto", async () => {
  const { browser } = await start();
  const laptop = await browser();
  const notebook = await opened(laptop.window());
  assert.deepEqual([notebook.isLoaded, notebook.all.length, notebook.state.place], [true, 0, "account"]);
  const id = notebook.write(noteAt("Nachfragen"));
  assert.equal(notebook.state.place, "window");
  await pass(PACE.device);
  assert.equal(notebook.state.place, "device");
  await pass(PACE.account - PACE.device);
  assert.deepEqual([notebook.state.place, await inAccount(), laptop.entries.size], ["account", ["Nachfragen"], 0]);
  notebook.write({ id, body: "Nachfragen in der Kommission" });
  assert.equal(notebook.at("regler:reference_age_men")[0].body, "Nachfragen in der Kommission");
  await pass(PACE.account);
  assert.deepEqual(await inAccount(), ["Nachfragen in der Kommission"]);
  const undo = notebook.remove(id);
  assert.equal(notebook.all.length, 0);
  assert.equal(undo(), id, "noch bevor es hinausging");
  await pass(PACE.account);
  assert.deepEqual(await inAccount(), ["Nachfragen in der Kommission"]);
  const late = notebook.remove(id);
  await pass(PACE.account);
  assert.deepEqual(await inAccount(), []);
  assert.notEqual(late(), id, "eine gelöschte Kennung vergibt der Server nicht nochmals");
  await pass(PACE.account);
  assert.deepEqual([await inAccount(), textsOf(notebook)], [["Nachfragen in der Kommission"], ["Nachfragen in der Kommission"]]);
});

test("was nie im Konto ankam, muss dort niemand löschen, und eine leere Notiz geht nicht hinaus", async () => {
  const { browser } = await start();
  const laptop = await browser();
  const notebook = await opened(laptop.window());
  const before = laptop.asked;
  notebook.remove(notebook.write(noteAt("Doch nicht")));
  const id = notebook.write(noteAt("  "));
  await pass(60_000);
  assert.equal(laptop.asked, before);
  notebook.write({ id, body: "Jetzt schon" });
  await pass(PACE.account);
  assert.deepEqual(await inAccount(), ["Jetzt schon"]);
});

test("ist das Konto voll, wartet nur die neue Notiz. Gelöschte gehen zuerst und machen ihr Platz", async () => {
  const { browser } = await start();
  const laptop = await browser();
  const notebook = await opened(laptop.window());
  const [long, short] = ["x".repeat(3000), "Kurz"].map((body) => notebook.write(noteAt(body)));
  await pass(PACE.account);
  await db.run("UPDATE space SET used = (SELECT allowed FROM own_space o WHERE o.owner_id = space.owner_id)");
  notebook.write(noteAt("Eine mehr"));
  notebook.write({ id: short, body: "Kurz, geändert" });
  await pass(PACE.account);
  const { problem, place, busy } = notebook.state;
  assert.deepEqual([problem.code, problem.field, place, busy], ["too_large", "space", "device", false]);
  assert.deepEqual(await inAccount(), ["Kurz, geändert", "x".repeat(3000)], "was nicht grösser wird, geht trotzdem");
  const { asked } = laptop;
  await pass(120_000, 10_000);
  assert.equal(laptop.asked, asked, "dasselbe nochmals zu senden nützt nichts");
  notebook.remove(long);
  await pass(PACE.account);
  assert.deepEqual(await inAccount(), ["Eine mehr", "Kurz, geändert"]);
  assert.deepEqual([notebook.state.problem, notebook.state.place, laptop.entries.size], [null, "account", 0]);
});

test("im vollen Konto fragt es nicht alle zehn Sekunden wieder, auch wenn eine andere Notiz noch auf ihren Vorschlag wartet", async () => {
  const { browser } = await start();
  const laptop = await browser();
  const notebook = await opened(laptop.window(), { isThere: async () => false });
  await db.run("UPDATE space SET used = (SELECT allowed FROM own_space o WHERE o.owner_id = space.owner_id)");
  const id = notebook.write(noteAt("Kein Platz"));
  notebook.write(noteAt("Wartet auf ihren Vorschlag", { document: "vorschlag-nur-hier-beispiel" }));
  await pass(PACE.account);
  assert.equal(notebook.state.problem.field, "space");
  const { asked } = laptop;
  await pass(120_000, 10_000);
  assert.equal(laptop.asked, asked);
  await notebook.resume();
  assert.ok(laptop.asked > asked, "wer es selbst nochmals versucht, bekommt eine Antwort");
  notebook.remove(id);
  await pass(PACE.account);
  assert.equal(notebook.state.problem, null, "ohne diese Notiz ist auch das Problem weg");
});

test("fünfhundert Notizen lädt es einmal, danach holt es nur, was sich änderte", async () => {
  const { browser } = await start();
  const [laptop, phone] = [await browser(), await browser()];
  const one = await opened(laptop.window());
  for (let index = 0; index < 500; index += 1) one.write(noteAt(`Notiz ${index}`));
  await one.send();
  await quiet();
  assert.equal((await inAccount()).length, 500);
  await pass(60_000); // Ein Abgleich greift dreissig Sekunden zurück. Was eben erst dazukam, käme nochmals
  const two = await opened(phone.window());
  assert.equal(two.all.length, 500);
  const asked = phone.asked;
  await pass(60_000);
  const [first] = two.all;
  one.write({ id: first.id, body: "Geändert" });
  one.remove(one.all.at(-1).id);
  await one.send();
  await two.refresh();
  assert.equal(phone.asked - asked, 1);
  assert.deepEqual([two.all.length, two.get(first.id).body], [499, "Geändert"]);
});

test("zwei Geräte ändern dieselbe Notiz: Beide Texte stehen nachher da, auf beiden Geräten", async () => {
  const { browser } = await start();
  const [laptop, phone] = [await browser(), await browser()];
  const one = await opened(laptop.window());
  const id = one.write(noteAt("Am Anfang"));
  await one.send();
  const two = await opened(phone.window());
  one.write({ id, body: "Vom Laptop" });
  two.write({ id, body: "Vom Handy" });
  await one.send();
  await two.send();
  assert.equal(two.get(id).body, "Vom Handy", "wer schreibt, dem springt der Text nicht weg");
  await one.refresh();
  for (const notebook of [one, two]) assert.deepEqual(textsOf(notebook), ["Vom Handy", "Vom Laptop"]);
  assert.deepEqual(await inAccount(), ["Vom Handy", "Vom Laptop"]);
});

test("einer löscht, der andere schreibt daran: Der Text bleibt, egal wer zuerst ankommt", async () => {
  const { browser } = await start();
  const [laptop, phone] = [await browser(), await browser()];
  const one = await opened(laptop.window());
  const ids = ["Eins", "Zwei", "Drei"].map((body) => one.write(noteAt(body)));
  await one.send();
  const two = await opened(phone.window());
  // Zuerst gelöscht, dann geschrieben
  one.remove(ids[0]);
  await one.send();
  two.write({ id: ids[0], body: "Eins, weitergeschrieben" });
  await two.send();
  assert.equal(two.get(ids[0]).body, "Eins, weitergeschrieben", "das Feld auf der Seite findet seine Notiz weiter");
  two.write({ id: ids[0], body: "Eins, fertig" });
  await two.send();
  // Ohne Netz gelöscht, inzwischen geschrieben
  laptop.line = () => "before";
  one.remove(ids[1]);
  await one.send();
  two.write({ id: ids[1], body: "Zwei, weitergeschrieben" });
  await two.send();
  laptop.line = () => "";
  await one.resume();
  // Zuerst geschrieben, dann auf dem anderen Gerät gelöscht, das davon noch nichts weiss
  two.write({ id: ids[2], body: "Drei, weitergeschrieben" });
  await two.send();
  one.remove(ids[2]);
  await one.send();
  const all = ["Drei, weitergeschrieben", "Eins, fertig", "Zwei, weitergeschrieben"];
  assert.deepEqual(await inAccount(), all);
  assert.equal(one.get(ids[2]).body, "Drei, weitergeschrieben", "sie steht wieder da, mit dem neuen Text");
  for (const notebook of [one, two]) {
    await notebook.refresh();
    assert.deepEqual(textsOf(notebook), all);
  }
});

test("eine Antwort ging verloren: Danach steht die Notiz einmal da, auch wenn schon weitergeschrieben wurde", async () => {
  const { browser } = await start();
  const laptop = await browser();
  const notebook = await opened(laptop.window());
  laptop.line = (method) => (method === "PUT" ? "after" : "");
  const id = notebook.write(noteAt("Halb"));
  await notebook.send();
  assert.equal(notebook.state.problem.code, "offline");
  notebook.write({ id, body: "Halb und ganz" });
  await notebook.send();
  notebook.write({ id, body: "Halb und ganz und fertig" });
  laptop.line = () => "";
  await notebook.resume();
  assert.deepEqual([await inAccount(), textsOf(notebook)], [["Halb und ganz und fertig"], ["Halb und ganz und fertig"]]);
});

test("ein Fenster stürzt ab: Das nächste macht dort weiter, wo das Gerät es weiss", async () => {
  const { browser } = await start();
  const laptop = await browser();
  const window = laptop.window();
  const notebook = await opened(window);
  laptop.line = (method) => (method === "PUT" ? "after" : "");
  const id = notebook.write(noteAt("Erster Satz."));
  await pass(PACE.account);
  notebook.write({ id, body: "Erster Satz. Zweiter Satz." });
  const gone = notebook.write(noteAt("Kommt weg"));
  await pass(PACE.device + 100);
  notebook.remove(gone);
  await pass(PACE.device + 100);
  window.shoot();
  laptop.line = () => "";
  const next = await opened(laptop.window());
  assert.deepEqual([textsOf(next), await inAccount()], [["Erster Satz. Zweiter Satz."], ["Erster Satz. Zweiter Satz."]]);
});

test("gelöscht bleibt gelöscht, auch wenn die Antwort auf das Speichern verloren ging und die Seite neu lädt", async () => {
  for (const isKnown of [false, true]) {
    const { browser } = await start();
    const laptop = await browser();
    const window = laptop.window();
    const notebook = await opened(window);
    const id = notebook.write(noteAt("Privat"));
    if (isKnown) {
      await notebook.send();
      notebook.write({ id, body: "Privat, weg damit" });
    }
    laptop.line = (method) => (method === "PUT" ? "after" : "");
    await notebook.send();
    laptop.line = () => "before";
    notebook.remove(id);
    for (let again = 0; again < 40; again += 1) await notebook.send(); // eine Stunde ohne Leitung
    window.shoot();
    laptop.line = () => "";
    const next = await opened(laptop.window());
    await pass(PACE.account);
    assert.deepEqual([textsOf(next), await inAccount()], [[], []], isKnown ? "eine geänderte" : "eine neue");
  }
});

test("ein neuer Vorschlag liegt nach dem Neuladen nur auf dem Gerät: Seine Notiz wartet auf ihn und bleibt bei ihm", async () => {
  const { browser } = await start();
  const laptop = await browser();
  laptop.line = () => "before";
  const window = laptop.window();
  const draft = newDraft("proposal", { title: "Neu", draft: proposal() }, { ...window, keep: true });
  const notebook = await opened(window, { isThere: (id) => isInAccount(window.device, id) });
  notebook.write(noteAt("Zum Vorschlag", { document: draft.id }));
  await pass(PACE.account);
  window.shoot();
  laptop.line = () => "";
  const later = laptop.window();
  const next = await opened(later, { isThere: (id) => isInAccount(later.device, id) });
  await pass(PACE.account);
  assert.deepEqual(await inAccount(), [], "sie geht nicht voraus");
  await openDraft(draft.id, later);
  await pass(PACE.account);
  assert.deepEqual([next.all.map(({ document }) => document), await inAccount()], [[draft.id], ["Zum Vorschlag"]]);
});

test("zu einem neuen Vorschlag wartet die Notiz, bis er im Konto steht, und weiss von einem gelöschten nachher nichts mehr", async () => {
  const { browser } = await start();
  const laptop = await browser();
  const window = laptop.window();
  const draft = newDraft("proposal", { title: "Neu", draft: proposal() }, window);
  let isThere = false;
  const notebook = await opened(window, { isThere: async () => isThere });
  const id = notebook.write(noteAt("Zum Vorschlag", { document: draft.id }));
  const other = notebook.write(noteAt("Ohne Vorschlag"));
  await pass(PACE.account);
  assert.deepEqual(await inAccount(), ["Ohne Vorschlag"], "die andere wartet nicht mit");
  draft.change((now) => void Object.assign(now.draft, { summary: "Los" }));
  await draft.send();
  isThere = true;
  await pass(PACE.account);
  assert.deepEqual([(await inAccount()).length, notebook.get(id).document, notebook.get(other).document], [2, draft.id, null]);
  const bodiesFor = (document) => notebook.at("regler:reference_age_men", document).map(({ body }) => body);
  assert.equal(bodiesFor(draft.id).length, 2, "die zu diesem Vorschlag und die zu keinem");
  assert.equal(bodiesFor("dokument-ganz-anderes").length, 1, "nur die zu keinem");
  const late = notebook.write(noteAt("Zu spät", { document: "gibtesnichtgibtesnicht" }));
  await pass(PACE.account);
  assert.deepEqual([notebook.get(late).document, notebook.state.problem, (await inAccount()).length], [null, null, 3]);
});

test("wer weiterschreibt, während die Seite nach dem Vorschlag schaut, verliert keinen Buchstaben", async () => {
  const { browser } = await start();
  const window = (await browser()).window();
  const draft = newDraft("proposal", { title: "Neu", draft: proposal() }, window);
  draft.change((now) => void Object.assign(now.draft, { summary: "Los" }));
  await draft.send();
  let meanwhile = () => {};
  const isThere = async () => {
    meanwhile();
    meanwhile = () => {};
    return true;
  };
  const notebook = await opened(window, { isThere });
  const id = notebook.write(noteAt("Erst", { document: draft.id }));
  meanwhile = () => notebook.write({ id, body: "Erst und mehr" });
  await pass(PACE.account);
  await pass(PACE.account);
  assert.deepEqual([await inAccount(), notebook.get(id).body, notebook.state.place], [["Erst und mehr"], "Erst und mehr", "account"]);
});

test("ist ein Vorschlag endgültig gelöscht, geht auch von seinen Notizen nichts mehr hinaus, was hier wartet oder gerade unterwegs ist", async () => {
  const { browser } = await start();
  const document = "vorschlag-weg-beispiel-1";
  // Der Vorschlag geht, während die Notiz wartet, während die Seite nach ihm schaut und während die Notiz unterwegs ist
  for (const moment of ["waiting", "looking", "sending"]) {
    const laptop = await browser();
    const window = laptop.window();
    let notebook = null;
    const goes = (now) => now === moment && notebook?.forget(document);
    const isThere = async () => goes("looking") || moment !== "waiting";
    const ask = async (method, ...rest) => {
      if (method === "PUT") goes("sending");
      return window.ask(method, ...rest);
    };
    notebook = await opened(window, { isThere, ask });
    const problems = [];
    notebook.subscribe(() => notebook.state.problem && problems.push(notebook.state.problem.code));
    const id = notebook.write(noteAt("Zum gelöschten Vorschlag", { document }));
    await pass(PACE.account);
    goes("waiting");
    await pass(PACE.account);
    assert.deepEqual([notebook.get(id), notebook.all.length, notebook.state], [null, 0, { place: "account", busy: false, problem: null }], moment);
    assert.deepEqual([laptop.entries.size, await inAccount(), problems], [0, [], []], moment);
  }
});

test("auf einem fremden Gerät bleibt nichts liegen, und die Seite weiss, was noch fehlt", async () => {
  const { browser } = await start();
  const cafe = await browser({ own: false });
  const notebook = await opened(cafe.window());
  cafe.line = () => "before";
  notebook.write(noteAt("Im Café"));
  await pass(PACE.foreign);
  assert.deepEqual([notebook.state.place, notebook.state.problem.code, cafe.entries.size], ["window", "offline", 0]);
  cafe.line = () => "";
  await notebook.resume();
  assert.deepEqual([notebook.state.place, await inAccount()], ["account", ["Im Café"]]);
});

test("zweihundert zufällige Verläufe auf zwei Geräten: Kein Text geht verloren, keiner steht doppelt da", { timeout: 240_000 }, async () => {
  let seed = 9;
  const random = (limit) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % limit;
  };
  const { browser } = await start();
  const machines = [await browser(), await browser()];
  const books = await Promise.all(machines.map((machine) => opened(machine.window())));
  let counter = 0;
  for (let round = 0; round < 200; round += 1) {
    const wanted = new Set(textsOf(books[0]));
    assert.deepEqual(textsOf(books[1]), [...wanted].sort());
    for (let step = 0; step < 6; step += 1) {
      const which = random(2);
      const book = books[which];
      machines[which].line = () => ["", "", "before", "after"][random(4)];
      const what = random(5);
      const some = book.all[random(Math.max(1, book.all.length))];
      if (what < 2 || !some) {
        counter += 1;
        book.write(noteAt(`Text ${counter}`));
        wanted.add(`Text ${counter}`);
      } else if (what === 2) {
        // Was diese Notiz auf dem anderen Gerät inzwischen wurde, bleibt daneben stehen
        counter += 1;
        book.write({ id: some.id, body: `Text ${counter}` });
        wanted.delete(some.body);
        wanted.add(`Text ${counter}`);
      } else if (what === 3) {
        book.remove(some.id);
        wanted.delete(some.body);
      } else await book.send();
      if (random(3) === 0) await quiet();
    }
    for (const machine of machines) machine.line = () => "";
    for (let again = 0; again < 3; again += 1) for (const book of books) await book.resume();
    const now = await inAccount();
    const label = `Runde ${round}`;
    for (const text of wanted) assert.ok(now.includes(text), `${label}: «${text}» fehlt`);
    assert.equal(new Set(now).size, now.length, `${label}: doppelt ${now.join(", ")}`);
    for (const book of books) assert.deepEqual([textsOf(book), book.state.place], [now, "account"], label);
  }
});
