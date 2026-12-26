// Das Speichern im Browser gegen den echten Server: abgeschossene Fenster, verlorene Antworten, zwei Geräte, Stunden ohne Netz, abgelaufene Sitzung.
// Die Uhr des Browsers stellt der Test. So dauern dreissig Minuten ohne Netz keine Sekunde.

import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";
import { newDraft, openDraft, PACE, whenSaved } from "../../../web/static/js/plattform/arbeitsplatz/speichern.js";
import { valueAt, withValueAt } from "../../../web/static/js/plattform/arbeitsplatz/zusammenfuehren.js";
import { runTasks } from "../../src/plattform/aufgaben.js";
import { db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { pass, quiet, start, stopClock } from "./fenster.js";
import { proposal } from "./vorschlag-beispiel.js";

beforeEach(stopClock);
afterEach(() => mock.timers.reset());

const begin = (window, more = {}) => newDraft("proposal", { title: "Beispiel", draft: proposal() }, { ...window, ...more });
const write = (draft, text, key = "summary") => draft.change((now) => void Object.assign(now.draft, { summary: text }), { key });

test("nach einer Sekunde auf dem Gerät, nach zehn im Konto, und der Kopf sagt immer, wo", async () => {
  const { browser, inAccount } = await start();
  const laptop = await browser();
  const draft = begin(laptop.window());
  assert.deepEqual([draft.state.place, laptop.asked], ["account", 0], "ohne Änderung entsteht nichts");
  write(draft, "Neu");
  assert.equal(draft.state.place, "window");
  await pass(PACE.device);
  assert.equal(draft.state.place, "device");
  assert.equal(laptop.asked, 0);
  await pass(PACE.account - PACE.device);
  const { place, busy, problem, savedAt } = draft.state;
  assert.deepEqual([place, busy, problem, savedAt], ["account", false, null, "2027-03-01T10:00:10.000Z"]);
  assert.equal((await inAccount(draft.id)).content.summary, "Neu");
  assert.equal(laptop.entries.size, 0, "was im Konto ist, liegt nicht mehr auf dem Gerät");
  await pass(60_000);
  assert.equal(laptop.asked, 1, "ohne Änderung fragt niemand den Server");
});

test("wer ununterbrochen schreibt, speichert alle zehn Sekunden und nicht öfter", async () => {
  const { browser, inAccount } = await start();
  const laptop = await browser();
  const draft = begin(laptop.window());
  for (let index = 1; index <= 600; index += 1) {
    write(draft, `Buchstabe ${index}`);
    await pass(100, 100);
  }
  assert.ok(laptop.asked >= 5 && laptop.asked <= 7, `${laptop.asked} Anfragen in einer Minute`);
  assert.equal(draft.state.problem, null);
  await pass(PACE.account);
  assert.equal((await inAccount(draft.id)).content.summary, "Buchstabe 600");
});

for (const [name, own, most] of [
  ["auf dem eigenen Gerät, auch ohne Netz", true, PACE.device + 100],
  ["auf einem fremden Gerät, mit Netz", false, 5000],
])
  test(`20-mal mitten im Schreiben abgeschossen, ${name}: höchstens ${most} Millisekunden verloren`, async () => {
    const { browser } = await start();
    let worst = 0;
    for (let round = 0; round < 20; round += 1) {
      const laptop = await browser({ own });
      const window = laptop.window();
      const draft = begin(window, { keep: true });
      await quiet();
      if (own && round % 2) laptop.line = () => "before";
      const end = 3000 + ((round * 7919) % 20_000);
      let written = 0;
      for (let time = 0; time < end; time += 100) {
        written = time;
        write(draft, `bis ${time}`);
        await pass(100, 100);
      }
      window.shoot();
      const again = await openDraft(draft.id, laptop.window());
      const found = Number(/^bis (\d+)$/.exec(again.content.summary)?.[1] ?? 0);
      worst = Math.max(worst, written - found);
      again.close();
      if (!own) assert.equal(laptop.entries.size, 0, "auf einem fremden Gerät liegt nichts");
    }
    assert.ok(worst <= most, `${worst} Millisekunden verloren`);
  });

test("30 Minuten ohne Netz, dann ist die Sitzung abgelaufen: Nach dem Anmelden ist alles da", async () => {
  const { browser, inAccount } = await start();
  const laptop = await browser();
  const window = laptop.window();
  const draft = begin(window);
  write(draft, "Am Anfang");
  await pass(PACE.account);
  laptop.line = () => "before";
  for (let minute = 1; minute <= 30; minute += 1) {
    draft.change((now) => void Object.assign(now.draft.open[0], { text: `${now.draft.open[0].text} Minute ${minute}.` }));
    await pass(60_000, 10_000);
  }
  assert.deepEqual([draft.state.place, draft.state.problem.code], ["device", "offline"]);
  await db.run("DELETE FROM auth_session");
  laptop.line = () => "";
  await draft.resume();
  assert.deepEqual([draft.state.place, draft.state.problem.code], ["device", "not_signed_in"]);
  const asked = laptop.asked;
  write(draft, "Noch etwas");
  await pass(60_000);
  assert.equal(laptop.asked, asked, "wer abgemeldet ist, fragt nicht dauernd");
  laptop.cookie = await signIn("p1");
  await draft.resume();
  const { content } = await inAccount(draft.id);
  assert.deepEqual([content.summary, draft.state.place, draft.conflicts.length], ["Noch etwas", "account", 0]);
  assert.equal(content.open[0].text.match(/Minute \d+/g).length, 30);
});

test("zwei Geräte, 20 Versuche: Beide Fassungen bleiben, und die Person wählt", async () => {
  const { browser, inAccount, history } = await start();
  const [laptop, phone] = [await browser(), await browser()];
  const one = begin(laptop.window());
  write(one, "Anfang");
  await one.send();
  const two = await openDraft(one.id, phone.window());
  for (let round = 1; round <= 20; round += 1) {
    write(one, `Laptop ${round}`, null);
    two.change((now) => {
      now.draft.summary = `Handy ${round}`;
      now.draft.steps[0].why = `Nur das Handy ${round}`;
    });
    await one.send();
    await two.send();
    const [conflict, ...others] = two.conflicts;
    assert.deepEqual([others.length, conflict.path, conflict.kept, conflict.other], [0, ["draft", "summary"], "mine", `Laptop ${round}`]);
    assert.equal(two.content.summary, `Handy ${round}`, "der Text springt niemandem unter den Händen weg");
    const states = (await history(one.id)).map(({ summary }) => summary);
    assert.ok(states.includes(`Laptop ${round}`) && states.includes(`Handy ${round}`), "beide liegen im Verlauf");
    two.settle(conflict, { take: round % 2 === 0 });
    await two.send();
    await one.refresh();
    const wanted = round % 2 === 0 ? `Laptop ${round}` : `Handy ${round}`;
    for (const content of [(await inAccount(one.id)).content, one.content, two.content])
      assert.deepEqual([content.summary, content.steps[0].why], [wanted, `Nur das Handy ${round}`]);
    assert.deepEqual([one.conflicts, two.conflicts], [[], []]);
  }
});

test("die Änderung lag seit gestern auf dem Gerät: Die neuere vom Handy bleibt stehen, die alte steht daneben und im Verlauf", async () => {
  const { browser, history } = await start();
  const [laptop, phone] = [await browser(), await browser()];
  const window = laptop.window();
  const old = begin(window);
  write(old, "Anfang");
  await old.send();
  laptop.line = () => "before";
  write(old, "Von gestern");
  await pass(PACE.account);
  window.shoot();
  await pass(86_400_000, 3_600_000);
  phone.cookie = await signIn("p1");
  laptop.cookie = phone.cookie;
  const newer = await openDraft(old.id, phone.window());
  write(newer, "Von heute");
  await newer.send();
  laptop.line = () => "";
  const again = await openDraft(old.id, laptop.window());
  assert.equal(again.content.summary, "Von heute");
  assert.deepEqual(again.conflicts, [{ path: ["draft", "summary"], kept: "theirs", other: "Von gestern" }]);
  assert.ok((await history(old.id)).some(({ summary }) => summary === "Von gestern"));
  await pass(5000);
  again.close();
  const third = await openDraft(old.id, laptop.window());
  assert.equal(third.conflicts.length, 1, "die Wahl wartet auch nach dem Neuladen");
  third.settle(third.conflicts[0], { take: false });
  await pass(PACE.account);
  assert.equal(laptop.entries.size, 0);
});

test("Antworten gehen verloren: Es entsteht ein einziges Dokument, und niemand streitet mit sich selbst", async () => {
  const { browser, inAccount } = await start();
  const laptop = await browser();
  const draft = begin(laptop.window());
  const troubles = ["after", "after", "before", "", "after", "", "before", "after", "after", ""];
  laptop.line = () => troubles.shift() ?? "";
  for (let index = 0; index < 40; index += 1) {
    write(draft, `Stand ${index}`);
    if (index % 5 === 0) draft.change((now) => now.draft.open.push({ id: `o${200 + index}`, text: "Neu" }));
    if (index % 7 === 6) draft.change((now) => now.draft.open.pop());
    await pass(7000);
  }
  await pass(120_000);
  assert.equal(await db.value("SELECT count(*) FROM document"), 1);
  assert.deepEqual((await inAccount(draft.id)).content, draft.content);
  assert.deepEqual([draft.conflicts, draft.state.place], [[], "account"]);
});

test("ohne Netz, und niemand schreibt mehr: Es versucht es immer seltener, und sobald es geht, ist alles im Konto", async () => {
  const { browser, inAccount } = await start();
  const laptop = await browser();
  const draft = begin(laptop.window());
  laptop.line = () => "before";
  write(draft, "Das Letzte vor der Pause");
  await pass(PACE.account);
  const times = [];
  for (let second = 1, asked = laptop.asked; second <= 260; second += 1) {
    await pass(1000);
    if (laptop.asked > asked) times.push(second);
    asked = laptop.asked;
  }
  assert.deepEqual(times, [10, 30, 70, 130, 190, 250]);
  laptop.line = () => "";
  await pass(60_000);
  assert.deepEqual([(await inAccount(draft.id)).content.summary, draft.state.place], ["Das Letzte vor der Pause", "account"]);
});

test("die Kennung gehört schon etwas anderem: Dasselbe entsteht unter einer neuen, und das andere bleibt, wie es ist", async () => {
  const { browser, inAccount, server } = await start();
  await addMember("p2");
  const id = "0123456789abcdef0123456789abcdef";
  const other = { id, kind: "proposal", title: "Von jemand anderem", draft: proposal() };
  assert.equal((await server.call("POST", "/documents", other, { cookie: await signIn("p2") })).status, 201);
  const laptop = await browser();
  const draft = begin(laptop.window(), { id });
  write(draft, "Meines");
  await pass(PACE.account);
  assert.notEqual(draft.id, id);
  assert.deepEqual([(await inAccount(draft.id)).content.summary, (await inAccount(id)).title], ["Meines", "Von jemand anderem"]);
  assert.deepEqual([draft.state.place, draft.state.problem, laptop.entries.size], ["account", null, 0]);
});

test("die Antwort ging verloren, und das andere Gerät hat darauf schon weitergearbeitet", async () => {
  const { browser, inAccount } = await start();
  const [laptop, phone] = [await browser(), await browser()];
  const one = begin(laptop.window());
  write(one, "Halb");
  laptop.line = () => "after";
  await one.send();
  const two = await openDraft(one.id, phone.window());
  two.change((now) => void Object.assign(now.draft.goal, { text: "Vom Handy" }));
  await two.send();
  laptop.line = () => "";
  write(one, "Halb, jetzt ganz");
  await one.resume();
  const { content } = await inAccount(one.id);
  assert.deepEqual([content.summary, content.goal.text, one.conflicts], ["Halb, jetzt ganz", "Vom Handy", []]);
});

test("Zurück und Vor: 30 Schritte, auch über das Löschen, und Getipptes am Stück", async () => {
  const { browser } = await start();
  const draft = begin((await browser()).window());
  const before = structuredClone(draft.content);
  for (const text of ["H", "Ha", "Hal", "Hall", "Hallo"]) write(draft, text);
  assert.equal(draft.content.summary, "Hallo");
  draft.change((now) => now.draft.steps.pop(), { key: "steps/m1" });
  for (let index = 0; index < 30; index += 1) draft.change((now) => now.draft.open.push({ id: `o${300 + index}`, text: String(index) }));
  const after = structuredClone(draft.content);
  for (let index = 0; index < 30; index += 1) draft.undo();
  assert.equal(draft.undo(), "steps/m1", "die Seite erfährt, wohin sie zeigen soll");
  assert.equal(draft.content.steps.length, 1);
  draft.undo();
  assert.deepEqual([draft.content, draft.canUndo, draft.undo()], [before, false, null]);
  while (draft.canRedo) draft.redo();
  assert.deepEqual(draft.content, after);
  draft.undo();
  write(draft, "Neu");
  assert.equal(draft.canRedo, false);
});

test("zurückgenommen, was vielleicht schon im Konto ist: «Gespeichert» heisst es erst, wenn auch das Zurücknehmen dort ist", async () => {
  const { browser, inAccount } = await start();
  const laptop = await browser();
  const window = laptop.window();
  const draft = begin(window);
  write(draft, "Bleibt", null);
  await draft.send();
  laptop.line = () => "after"; // es kommt an, nur die Antwort nicht
  write(draft, "Doch nicht", null);
  await draft.send();
  draft.undo();
  assert.equal((await inAccount(draft.id)).content.summary, "Doch nicht");
  await pass(PACE.device);
  assert.equal(draft.state.place, "device");
  window.shoot();
  laptop.line = () => "";
  const again = await openDraft(draft.id, laptop.window());
  await again.send();
  assert.deepEqual([(await inAccount(draft.id)).content.summary, again.state.place], ["Bleibt", "account"]);
});

test("«Zurück» nimmt nie weg, was inzwischen vom anderen Gerät kam", async () => {
  const { browser } = await start();
  const [laptop, phone] = [await browser(), await browser()];
  const one = begin(laptop.window(), { keep: true });
  await quiet();
  const two = await openDraft(one.id, phone.window());
  write(one, "Ein");
  await one.send();
  two.change((now) => now.draft.open.push({ id: "o500", text: "Vom Handy" }));
  await two.send();
  await one.refresh();
  write(one, "Ein Satz"); // im selben Feld, kurz danach
  one.undo();
  one.undo();
  assert.deepEqual([one.content.summary, one.content.open.length], [proposal().summary, 2]);
});

test("ein anderes Gerät legt es in den Papierkorb: Nichts geht verloren, zurückholen geht, auch nach dem Leeren", async () => {
  const { browser, inAccount, server } = await start();
  const laptop = await browser();
  const draft = begin(laptop.window(), { keep: true });
  await quiet();
  const trash = () => server.call("DELETE", `/documents/${draft.id}`, null, { cookie: laptop.cookie });
  await trash();
  write(draft, "Weiter");
  await pass(PACE.account);
  assert.deepEqual([draft.state.gone, draft.state.place, draft.state.busy], [true, "device", false]);
  await draft.revive();
  assert.deepEqual([draft.state.gone, draft.state.place, (await inAccount(draft.id)).content.summary], [false, "account", "Weiter"]);

  await trash();
  const old = draft.id;
  write(draft, "Einen Monat später");
  await pass(PACE.account);
  advanceClock({ days: 31 });
  await runTasks("night");
  laptop.cookie = await signIn("p1");
  await draft.revive();
  assert.notEqual(draft.id, old);
  assert.deepEqual([(await inAccount(draft.id)).content.summary, await inAccount(old), laptop.entries.size], ["Einen Monat später", null, 0]);
});

test("auf einem fremden Gerät steht es nur in diesem Fenster: Liegt es anderswo im Papierkorb, lässt das Fenster es trotzdem nicht los", async () => {
  const { browser, inAccount, server } = await start();
  const cafe = await browser({ own: false });
  const draft = begin(cafe.window(), { keep: true });
  await quiet();
  await server.call("DELETE", `/documents/${draft.id}`, null, { cookie: cafe.cookie });
  write(draft, "Im Café geschrieben");
  let isDone = false;
  whenSaved(draft).then(() => {
    isDone = true;
  });
  await pass(PACE.foreign * 3);
  assert.deepEqual([draft.state.gone, draft.state.place, isDone], [true, "window", false]);
  await draft.revive();
  await quiet();
  assert.deepEqual([isDone, (await inAccount(draft.id)).content.summary], [true, "Im Café geschrieben"]);
});

test("ein anderes Fenster übernimmt, während noch eine Antwort fehlt: Dieses hört erst auf, wenn auch das Letzte unterwegs war", async () => {
  const { browser, inAccount } = await start();
  const laptop = await browser();
  const draft = begin(laptop.window(), { keep: true });
  await quiet();
  laptop.line = (method) => (method === "PUT" ? "after" : "");
  write(draft, "Eins");
  await draft.send();
  write(draft, "Eins und zwei");
  laptop.line = () => "";
  const done = whenSaved(draft).then(() => draft.close()); // so macht es die Seite mit einem Vorschlag, den niemand anschaut
  await draft.lose();
  await done;
  assert.equal((await inAccount(draft.id)).content.summary, "Eins und zwei");
});

test("beim Anlegen liegt es schon im Papierkorb: Die Seite erfährt es", async () => {
  const { browser, server } = await start();
  const laptop = await browser();
  const draft = begin(laptop.window());
  write(draft, "Neu");
  laptop.line = () => "after";
  await draft.send();
  await server.call("DELETE", `/documents/${draft.id}`, null, { cookie: laptop.cookie });
  laptop.line = () => "";
  await draft.resume();
  assert.equal(draft.state.gone, true);
});

test("was der Server ablehnt, bleibt auf dem Gerät und geht nach der nächsten Änderung nochmals hinaus", async () => {
  const { browser, inAccount } = await start();
  const laptop = await browser();
  const draft = begin(laptop.window(), { keep: true });
  await quiet();
  write(draft, "x".repeat(401));
  await pass(PACE.account);
  assert.deepEqual([draft.state.problem.code, draft.state.problem.field, draft.state.place], ["invalid", "draft.summary", "device"]);
  const asked = laptop.asked;
  await pass(120_000, 10_000);
  assert.equal(laptop.asked, asked, "dasselbe nochmals zu senden nützt nichts");
  write(draft, "Kürzer");
  await pass(PACE.account);
  assert.deepEqual([draft.state.problem, (await inAccount(draft.id)).content.summary], [null, "Kürzer"]);
});

test("ist das Konto voll, liegt das Neuste auf dem Gerät, kein Fenster hält es besetzt, und sobald Platz ist, geht es hinein", async () => {
  const { browser, inAccount } = await start();
  const laptop = await browser();
  const draft = begin(laptop.window());
  write(draft, "Kurz");
  await pass(PACE.account);
  await db.run("UPDATE space SET used = (SELECT allowed FROM own_space o WHERE o.owner_id = space.owner_id)");
  const words = "ä".repeat(1500);
  draft.change((now) => void Object.assign(now.draft, { turning_point: words }));
  await pass(PACE.account);
  const { problem, place } = draft.state;
  assert.deepEqual([problem.code, problem.field, place], ["too_large", "space", "device"]);
  let isDone = false;
  whenSaved(draft).then(() => {
    isDone = true;
  });
  await quiet();
  assert.equal(isDone, true, "hier hilft Warten nicht, das Fenster gibt es frei");
  draft.close();
  assert.equal((await inAccount(draft.id)).content.turning_point, "");
  const next = await openDraft(draft.id, laptop.window());
  await quiet();
  assert.deepEqual([next.content.turning_point, next.state.problem.field], [words, "space"], "nach dem Neuladen ist alles noch da");
  await db.run("UPDATE space SET used = 1");
  await next.resume();
  assert.deepEqual([(await inAccount(draft.id)).content.turning_point, next.state.place, laptop.entries.size], [words, "account", 0]);
});

test("einen früheren Stand wiederherstellen: Der jetzige liegt danach im Verlauf, und «Zurück» geht auch", async () => {
  const { browser, history, inAccount } = await start();
  const draft = begin((await browser()).window(), { keep: true });
  await quiet();
  write(draft, "Zweiter");
  await draft.send();
  await draft.name("Für die Sitzung");
  await pass(660_000, 60_000);
  write(draft, "Dritter");
  const states = await draft.states();
  assert.deepEqual(
    states.map(({ name }) => name),
    ["Für die Sitzung", ""],
  ); // prettier-ignore
  await draft.restore(states[0].revision);
  assert.deepEqual([draft.content.summary, (await inAccount(draft.id)).content.summary], ["Zweiter", "Zweiter"]);
  assert.ok((await history(draft.id)).some(({ summary }) => summary === "Dritter"));
  draft.undo();
  assert.equal(draft.content.summary, "Dritter");
  // Auch wenn der letzte Stand im Verlauf erst eine Sekunde alt ist und der Server von sich aus noch keinen neuen anlegen würde
  write(draft, "Vierter");
  await draft.restore(states[0].revision);
  assert.ok((await history(draft.id)).some(({ summary }) => summary === "Vierter"));
});

test("ein anderes Fenster übernimmt: Hier geht das Letzte noch ins Konto, danach ist nur noch lesen", async () => {
  const { browser, inAccount } = await start();
  const laptop = await browser();
  const one = begin(laptop.window(), { keep: true });
  await quiet();
  write(one, "Im ersten Fenster");
  await one.lose();
  assert.equal((await inAccount(one.id)).content.summary, "Im ersten Fenster");
  assert.equal(write(one, "Zu spät"), false);
  assert.deepEqual([one.state.readOnly, one.content.summary], [true, "Im ersten Fenster"]);
});

test("zwei Geräte, Aussetzer und Abstürze, 40 zufällige Verläufe: Jeder Text ist am Schluss noch irgendwo", async () => {
  const { browser, inAccount, history } = await start();
  let seed = 41;
  const random = (limit) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % limit;
  };
  const FIELDS = {
    summary: ["draft", "summary"],
    goal: ["draft", "goal", "text"],
    why: ["draft", "steps", "m1", "why"],
    answer: ["draft", "objections", "g1", "answer"],
  };
  const read = (draft, field) => valueAt({ draft: draft.content }, FIELDS[field]);
  for (let round = 0; round < 40; round += 1) {
    const devices = await Promise.all([1, 2].map(async (number) => ({ number, browser: await browser(), written: new Map() })));
    const first = begin(devices[0].browser.window(), { keep: true });
    await quiet();
    for (const device of devices) {
      device.browser.line = () => ["", "", "", "before", "after"][random(5)];
      device.window = device.browser.window();
      device.draft = await openDraft(first.id, device.window).catch(() => null);
    }
    first.close();
    const open = async (device) => {
      device.window = device.browser.window();
      device.draft = await openDraft(first.id, device.window).catch(() => null); // ohne Netz und ohne etwas auf dem Gerät geht die Seite nicht auf
    };
    for (let action = 0; action < 14; action += 1) {
      const device = devices[random(2)];
      const what = random(8);
      if (device.draft === null) await open(device);
      else if (what < 5) {
        const field = Object.keys(FIELDS)[random(4)];
        const text = `R${round}A${action}G${device.number}`;
        // Was diese Person hier vor sich hatte und ersetzt, ist nicht verloren
        for (const { written } of devices) if (written.get(field) === read(device.draft, field)) written.delete(field);
        device.draft.change((now) => void Object.assign(now, withValueAt(now, FIELDS[field], text)));
        device.written.set(field, text);
      } else if (what === 5) {
        await pass(1200); // ab hier liegt alles auf dem Gerät
        device.window.shoot();
        await open(device);
      } else await pass(1000 + random(15_000));
    }
    for (const device of devices) {
      device.browser.line = () => "";
      if (device.draft === null) await open(device);
      await device.draft.resume();
    }
    for (const { draft } of [...devices, ...devices]) {
      await draft.refresh();
      await draft.send();
    }
    const { content } = await inAccount(first.id);
    const everywhere = JSON.stringify([content, await history(first.id), devices.map(({ draft }) => draft.conflicts)]);
    for (const { written } of devices)
      for (const [field, text] of written) assert.ok(everywhere.includes(text), `Runde ${round}: «${text}» in ${field} ist weg`);
    for (const { draft } of devices) assert.deepEqual([draft.state.place, draft.content], ["account", content], `Runde ${round}`);
    for (const { draft } of devices) draft.close();
  }
});
