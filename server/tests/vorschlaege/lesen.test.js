// Was andere sehen: Liste mit Los, Vorschlag in jedem Zustand, Profil, geheimer Link, Vorschau beim Teilen. Und dass nichts Privates darunter ist.

import assert from "node:assert/strict";
import { test } from "node:test";
import { caseOf } from "../../src/oeffentlich/faelle.js";
import { decideEdition } from "../../src/oeffentlich/fassungen.js";
import { drawn, placesOf } from "../../src/oeffentlich/lesen.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { approve, contentOf, propose, resultFor, start } from "./hilfe.js";

const TEAM = { id: "team" };
const hide = { decision: "hide", rule: "respekt", reason: "GRUNDWORT" };
const read = (server, path) => server.call("GET", `/public${path}`);
const codesOf = ({ body }) => body.items.map(({ code }) => code);

async function published(options) {
  const server = await start(options);
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person);
  await one.submit();
  await approve(server, team, one.code, 1);
  return { server, person, team, one };
}

test("die Seite eines Vorschlags: alles, was sie zeigt, und keine Kennung der Person", async () => {
  const { server, one } = await published();
  const { status, body, text, headers } = await read(server, `/documents/${one.code}`);
  assert.equal(status, 200);
  assert.deepEqual([body.state, body.edition, body.newest, body.title, body.summary], ["public", 1, null, "Ein Vorschlag", "Kurz gesagt."]);
  assert.deepEqual(body.author, {
    name: "Beispielperson p1",
    handle: "beispielperson-p1",
    headline: "Tätigkeit",
    speaks_for: "",
    verification: "Person bestätigt über die Mail-Adresse @beispiel.test, März 2027",
    verified_until: null,
  });
  assert.deepEqual(body.content, { ...contentOf(), summary: "Kurz gesagt." });
  assert.notEqual(body.result, null);
  assert.equal(body.result_now, null);
  for (const secret of [one.id, '"p1"', "consent", "computed_by", '"team"', "basis"]) assert.ok(!text.includes(secret), secret);
  assert.match(headers.get("Cache-Control"), /no-store/);
});

test("der Lebenslauf: jede Adresse in jedem Zustand", async () => {
  const { server, person, one } = await published();
  const at = async (path) => {
    const { status, body } = await read(server, `/documents/${path}`);
    return [status, body.state ?? body.error?.code ?? body.gone_on, body.edition ?? null, body.newest ?? null];
  };
  const { code } = one;
  assert.deepEqual(await at("ZZZZZZ"), [404, "not_found", null, null]);
  assert.deepEqual(await at(`${code}?edition=2`), [404, "not_found", null, null]);
  await one.edit((now) => {
    now.draft.turning_point = "Neu.";
  });
  await one.submit();
  assert.deepEqual(await at(code), [200, "public", 2, null]);
  assert.deepEqual(await at(`${code}?edition=1`), [200, "public", 1, 2]);
  await one.edit((now) => {
    now.title = "Wartet noch";
  });
  await one.submit();
  assert.deepEqual(await at(`${code}?edition=3`), [404, "not_found", null, null], "was wartet, gibt es für andere nicht");

  await decideEdition(code, 2, hide, TEAM);
  for (const path of [code, `${code}?edition=1`]) {
    const { body, text } = await read(server, `/documents/${path}`);
    assert.deepEqual(body, { code, kind: "proposal", state: "hidden", state_since: null, rule: "respekt" });
    assert.doesNotMatch(text, /GRUNDWORT|Beispielperson|Vorschlag"/);
  }
  advanceClock({ minutes: 1 });
  await decideEdition(code, 2, { decision: "show" }, TEAM);
  await one.withdraw(1);
  const notice = await read(server, `/documents/${code}`);
  assert.deepEqual(notice.body, { code, kind: "proposal", state: "withdrawn", state_since: clock.now() });
  const quoted = await read(server, `/documents/${code}?edition=1`);
  assert.deepEqual([quoted.body.state, quoted.body.title, quoted.body.newest], ["withdrawn", "Ein Vorschlag", null]);

  await person("DELETE", `/documents/${one.id}`);
  for (const path of [code, `${code}?edition=1`, `${code}?edition=2`]) {
    const { status, body } = await read(server, `/documents/${path}`);
    assert.equal(status, 410);
    assert.deepEqual(Object.keys(body).sort(), ["code", "gone_on", "kind"]);
  }
  assert.deepEqual(await at(`${code}?edition=3`), [404, "not_found", null, null], "sie war nie öffentlich");
});

test("gesperrt, abgelaufen und entzogen: zu, mit Datum offen, zu", async () => {
  const { server, one } = await published();
  const state = async () => (await read(server, `/documents/${one.code}`)).body;
  await db.run("UPDATE member SET status = 'blocked' WHERE id = 'p1'");
  assert.deepEqual([(await state()).state, (await state()).rule], ["hidden", null]);
  assert.deepEqual((await read(server, "/people/beispielperson-p1")).body, { state: "hidden" });
  await db.run("UPDATE member SET status = 'active' WHERE id = 'p1'");
  advanceClock({ days: 731 });
  assert.equal((await state()).author.verified_until, await db.value("SELECT expires_at FROM verification"), "auch wenn die Aufgabe noch nicht lief");
  await db.run("UPDATE verification SET status = 'revoked' WHERE member_id = 'p1'");
  assert.equal((await state()).state, "hidden");
});

test("altes und neues Ergebnis: Das von der Freigabe bleibt, das neue kommt dazu, und eine Berichtigung nennt ihr Datum", async () => {
  const { server, team, one } = await published();
  const page = async () => (await read(server, `/documents/${one.code}`)).body;
  server.newModel("b", "2.1.0");
  const same = await resultFor(server, one.code, 1);
  await team("PUT", `/admin/results/${one.code}/1`, same);
  assert.deepEqual([(await page()).result_now, (await page()).same_with.version], [null, "2.1.0"], "gleiche Zahlen");
  server.newModel("c", "2.2.0");
  advanceClock({ minutes: 1 });
  const other = await resultFor(server, one.code, 1);
  other.result.pension = { ...other.result.pension, probe: [1] };
  assert.equal((await team("PUT", `/admin/results/${one.code}/1`, other)).status, 204);
  const both = await page();
  assert.deepEqual([both.result.model.version, both.result_now.model.version, both.same_with, both.corrected_at], ["2.0.0", "2.2.0", null, null]);
  assert.equal(both.card.model.version, "2.0.0");
  advanceClock({ minutes: 1 });
  other.result.pension.probe = [2];
  assert.equal((await team("PUT", `/admin/results/${one.code}/1`, { ...other, correction: "Rechenfehler" })).status, 204);
  assert.equal((await page()).corrected_at, clock.now());
  assert.equal((await page()).result.model.version, "2.0.0");
});

test("nichts Privates: Ein Markierungswort aus Entwurf, Notiz, wartender und abgelehnter Fassung steht nirgends", async () => {
  const { server, person, one } = await published();
  const secret = "GEHEIMWORT";
  await one.edit((now) => {
    now.title = `${secret} Titel`;
    now.draft.open = [{ id: "o77", text: secret }];
  });
  await person("PUT", "/notes/geheime-notiz-beispiel-1", {
    anchor: "entscheid:C-1.4",
    body: secret,
    document: one.id,
    model: { version: "2.0.0", commit: "a".repeat(40) },
    revision: 0,
  });
  await one.submit({ summary: secret, change_note: secret });
  const other = await propose(person, { title: secret });
  await other.submit();
  await decideEdition(other.code, 1, { decision: "reject", rule: "respekt", reason: secret }, TEAM);
  await one.share({ on: true });
  const paths = [
    "/documents?kind=proposal",
    `/documents?kind=proposal&search=${secret}`,
    `/documents/${one.code}`,
    `/documents/${one.code}?edition=1`,
    `/documents/${one.code}?edition=2`,
    `/documents/${other.code}`,
    "/people/beispielperson-p1",
  ];
  for (const path of paths) assert.ok(!(await read(server, path)).text.includes(secret), path);
  for (const path of [`/vorschlag/${one.code}`, `/vorschlag/${one.code}/2`, `/vorschlag/${other.code}`, "/person/beispielperson-p1"])
    assert.ok(!(await server.page(path)).text.includes(secret), path);
});

test("der geheime Link zeigt den Entwurf ohne Konto, und nach Ausschalten, Erneuern, Verbergen und Sperren nichts mehr", async () => {
  const { server, one } = await published({ stage: 2 });
  const open = (token) => server.call("POST", "/public/shared", { token });
  const token = (await one.share({ on: true })).body.share_token;
  const { status, body } = await open(token);
  assert.deepEqual([status, body.state, body.result, body.author.handle], [200, "shared_draft", null, ""]);
  assert.deepEqual(body.content, contentOf());
  await db.run("UPDATE profile SET interests = NULL WHERE member_id = 'p1'");
  assert.equal((await open(token)).body.interests, null, "nicht beantwortet ist nicht «keine»");
  assert.equal((await open(`${token}x`)).status, 404);
  const next = (await one.share({ on: true, renew: true })).body.share_token;
  assert.equal((await open(token)).status, 404);
  await decideEdition(one.code, 1, hide, TEAM);
  assert.equal((await open(next)).status, 404);
  advanceClock({ minutes: 1 });
  await decideEdition(one.code, 1, { decision: "show" }, TEAM);
  assert.equal((await open(next)).status, 404, "nach einem Entscheid erstellt nur die Person selbst einen neuen");
  const last = (await one.share({ on: true })).body.share_token;
  assert.equal((await open(last)).status, 200);
  await db.run("UPDATE member SET status = 'blocked' WHERE id = 'p1'");
  assert.equal((await open(last)).status, 404);
  await db.run("UPDATE member SET status = 'active' WHERE id = 'p1'");
  await one.share({ on: false });
  assert.equal((await open(last)).status, 404);
});

test("die Liste: Suche, Filter, Seiten und dieselbe Reihenfolge beim selben Los", async () => {
  const server = await start();
  const team = await server.team();
  await db.run("INSERT INTO setting (name, value, changed_at, changed_by) VALUES ('new_publishers_per_week', '1000', ?, 'team')", clock.now());
  const codes = {};
  for (let n = 1; n <= 23; n += 1) {
    const person = await server.member(`p${n}`);
    const one = await propose(person, {
      title: n === 7 ? "Älter werden, länger arbeiten" : `Vorschlag ${n}`,
      content: contentOf(n === 8 ? "R4TW8H" : "K7M2QX"),
    });
    await one.submit({ summary: n === 9 ? "Ende 2050 [[q fund_ratio alles 2050]]" : "Kurz." });
    await team.signIn();
    await approve(server, team, one.code, 1);
    codes[n] = one.code;
  }
  const list = (query) => read(server, `/documents?kind=proposal&${query}`);
  const first = await list("lot=4831");
  assert.deepEqual([first.body.items.length, first.body.next, first.body.lot], [20, "20", 4831]);
  assert.deepEqual(codesOf(await list("lot=4831")), codesOf(first));
  assert.notDeepEqual(codesOf(await list("lot=4832")), codesOf(first));
  const second = await list("lot=4831&cursor=20");
  assert.deepEqual([second.body.items.length, second.body.next], [3, null]);
  assert.equal(new Set([...codesOf(first), ...codesOf(second)]).size, 23);
  assert.equal((await list("cursor=20")).status, 422, "ohne Los wäre die zweite Seite eine andere Mischung");
  assert.deepEqual(codesOf(await list("search=alter%20ARBEITEN")), [codes[7]], "ohne Umlaute und Gross");
  assert.deepEqual(codesOf(await list("search=beispielperson%20p12")), [codes[12]]);
  assert.deepEqual(codesOf(await list("search=gibtesnicht")), []);
  assert.equal((await list("speaks_for=organisation")).body.items.length, 0);
  assert.equal((await list(`since=${clock.day()}`)).body.items.length, 20);
  assert.equal((await list("since=2027-04-01")).body.items.length, 0);
  assert.equal((await list("path=ordinance")).body.items.length, 0);
  assert.equal((await list("lever=vat_ahv_standard_rate_points")).body.items.length, 20);
  assert.equal((await list("lever=gibt_es_nicht")).body.items.length, 0);
  const marked = (await list(`search=2050`)).body.items[0];
  assert.deepEqual(Object.keys(marked.placeholders), ["q fund_ratio alles 2050"]);
  assert.equal(first.body.reference.model.commit, "a".repeat(40));
  assert.equal((await read(server, "/documents")).status, 422);
  assert.deepEqual((await read(server, "/documents?kind=chart")).body.items, []);
});

test("wer die Zusammenfassung erst beim Einreichen kürzt, dessen alter Satz geht nirgends hinaus", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  const one = await propose(person);
  await one.edit((now) => {
    now.draft.summary = "Zuerst stand hier Gestrichenes.";
  });
  await one.submit({ summary: "Kurz." });
  const waiting = await caseOf("edition", `${one.code}/1`);
  assert.equal(waiting.details.content.summary, "Kurz.");
  assert.ok(!JSON.stringify(waiting).includes("Gestrichenes"));
  await approve(server, team, one.code, 1);
  const { body, text } = await read(server, `/documents/${one.code}`);
  assert.equal(body.content.summary, "Kurz.");
  assert.ok(!text.includes("Gestrichenes"));
  assert.ok((await one.read()).draft.summary.includes("Gestrichenes"), "der Entwurf bleibt, wie er ist");
});

test("neu ist ein Vorschlag nur beim ersten Erscheinen, ein neues Komma macht ihn nicht wieder neu", async () => {
  const { server, person, one } = await published();
  const since = async () => (await read(server, `/documents?kind=proposal&lot=1&since=${clock.day()}`)).body.items.length;
  assert.equal(await since(), 1);
  advanceClock({ days: 40 });
  await person.signIn();
  await one.edit((now) => {
    now.draft.turning_point = "Neu.";
  });
  assert.equal((await one.submit()).body.state, "public");
  assert.equal(await since(), 0);
  const [only] = (await read(server, "/documents?kind=proposal&lot=1")).body.items;
  assert.deepEqual([only.edition, only.more], [2, []], "die alte Fassung steht nicht daneben");
  await one.submit({ summary: "Ganz anders." });
  const finds = async (word) => (await read(server, `/documents?kind=proposal&lot=1&search=${word}`)).body.items.length;
  assert.deepEqual([await finds("anders"), await finds("kurz")], [1, 0], "die Suche findet nur, was heute dasteht");
});

test("ein Platz je Person und je Organisation, und die andern stehen als Zeile daneben", async () => {
  const { server, person, team, one } = await published();
  const more = await propose(person, { title: "Noch einer" });
  await more.submit();
  await approve(server, team, more.code, 1);
  const { body } = await read(server, "/documents?kind=proposal&lot=1");
  assert.equal(body.items.length, 1);
  const shown = body.items[0];
  assert.deepEqual([shown.code, shown.more[0].code].sort(), [one.code, more.code].sort());
  const only = (await read(server, "/documents?kind=proposal&lot=1&search=noch%20einer")).body.items;
  assert.deepEqual([only.length, only[0].code, only[0].more[0].code], [1, more.code, one.code]);
});

const row = (n, speaksFor = "") => ({ code: `C${n}`, handle: `person-${n}`, author_name: `P${n}`, author_speaks_for: speaksFor });

test("wer für zwei Dinge spricht, bekommt keinen zweiten Platz, und Gross oder Klein macht keine neue Organisation", () => {
  const rows = [row(1), row(1, "Verband X"), row(2, "verband x "), row(3), ...Array.from({ length: 40 }, () => row(4))];
  assert.deepEqual([...placesOf(rows).values()].map((all) => all.length).sort(), [1, 3, 40]);
  // Die Reihenfolge der Zeilen ändert die Namen der Plätze nicht, sonst käme durch neues Veröffentlichen ein neues Los
  assert.deepEqual([...placesOf(rows).keys()].sort(), [...placesOf(rows.toReversed()).keys()].sort());
});

test("fair: 100 Vorschläge, 1000 Lose, jeder steht 60- bis 140-mal unter den ersten zehn", async () => {
  const rows = [
    ...Array.from({ length: 98 }, (_, n) => row(n)),
    ...Array.from({ length: 40 }, () => row(500)),
    ...Array.from({ length: 10 }, (_, n) => row(600 + n, "Verband Y")),
  ];
  const names = [...placesOf(rows).keys()];
  assert.equal(names.length, 100);
  const seen = new Map(names.map((name) => [name, 0]));
  for (let lot = 1; lot <= 1000; lot += 1) for (const name of (await drawn(lot, names)).slice(0, 10)) seen.set(name, seen.get(name) + 1);
  const counts = [...seen.values()];
  assert.ok(Math.min(...counts) >= 60 && Math.max(...counts) <= 140, `${Math.min(...counts)} bis ${Math.max(...counts)}`);
});

test("gleich: Derselbe Vorschlag von zwei Personen gibt dieselbe Antwort, bis auf Name, Bestätigung und Interessen", async () => {
  const server = await start();
  const team = await server.team();
  const answers = [];
  for (const [id, speaksFor, interests] of [
    ["p1", "Partei Rot", '[{"group": "party", "organisation": "Partei Rot", "role": "Mitglied"}]'],
    ["p2", "Partei Blau", "[]"],
  ]) {
    const person = await server.member(id);
    await db.run(
      "UPDATE profile SET speaks_for = ?, speaks_for_confirmed_at = ?, interests = ? WHERE member_id = ?",
      speaksFor,
      clock.now(),
      interests,
      id,
    );
    const one = await propose(person);
    await one.submit({ on_behalf: true });
    await approve(server, team, one.code, 1);
    answers.push((await read(server, `/documents/${one.code}`)).body);
  }
  const rest = answers.map(({ author, interests, code, state_since, published_at, editions, ...body }) => {
    assert.ok(author && interests && code && state_since && published_at && editions);
    return body;
  });
  assert.deepEqual(rest[0], rest[1]);
});

test("das Profil: nur mit etwas Öffentlichem, auch über die Kennung aus dem Link zurück", async () => {
  const server = await start();
  const [person, team] = [await server.member("p1"), await server.team()];
  await db.run("UPDATE profile SET link_code = 'Q7RST2', about = 'Über mich' WHERE member_id = 'p1'");
  assert.equal((await read(server, "/people/beispielperson-p1")).status, 404);
  assert.equal((await read(server, "/people/Q7RST2")).status, 404);
  assert.equal((await server.page("/person/Q7RST2")).status, 404);
  const one = await propose(person);
  await one.submit();
  await approve(server, team, one.code, 1);
  const { body } = await read(server, "/people/beispielperson-p1");
  assert.deepEqual([body.state, body.about, body.documents.map(({ code }) => code)], ["public", "Über mich", [one.code]]);
  assert.deepEqual((await read(server, "/people/Q7RST2")).body, body);
  await db.run("UPDATE profile SET visible = 0 WHERE member_id = 'p1'");
  assert.equal((await read(server, "/people/beispielperson-p1")).status, 404);
  assert.equal((await read(server, `/documents/${one.code}`)).body.author.handle, "", "kein Link, der ins Leere führt");
});

test("beim Teilen beginnt der Titel mit der Person, und Verborgenes und Gelöschtes nennt niemanden", async () => {
  const { server, person, one } = await published();
  const title = ({ text }) => /<title>([^<]*)<\/title>/.exec(text)[1];
  const page = await server.page(`/vorschlag/${one.code}`);
  assert.equal(page.status, 200);
  assert.equal(title(page), "Vorschlag von Beispielperson p1: Ein Vorschlag · OpenAHV");
  assert.match(page.text, /og:title" content="Vorschlag von Beispielperson p1: Ein Vorschlag"/);
  assert.match(page.text, /og:description" content="Vorschlag von Beispielperson p1, nicht von OpenAHV/);
  assert.match(page.text, /og:image" content="[^"]+teilen-vorschlag\.png"/);
  assert.doesNotMatch(
    page.text.match(/<head>[\s\S]*<\/head>/)[0].replace(/<title>.*?<\/title>|content="[^"]*og[^"]*"/g, ""),
    /\d+ (?:Monate|Prozent|Milliarden)/,
  );
  assert.equal(page.headers.get("X-Robots-Tag"), null);
  assert.equal((await server.page(`/vorschlag/${one.code}/1`)).headers.get("X-Robots-Tag"), "noindex");
  await decideEdition(one.code, 1, hide, TEAM);
  const closed = await server.page(`/vorschlag/${one.code}`);
  assert.equal(title(closed), "Zurzeit nicht sichtbar · OpenAHV");
  assert.doesNotMatch(closed.text, /Beispielperson|Ein Vorschlag/);
  await person("DELETE", `/documents/${one.id}`);
  const gone = await server.page(`/vorschlag/${one.code}`);
  assert.deepEqual([gone.status, title(gone)], [410, "Gelöscht · OpenAHV"]);
  assert.doesNotMatch(gone.text, /Beispielperson|Ein Vorschlag/);
  assert.equal((await server.page("/vorschlag/ZZZZZZ")).status, 404);
});

test("vor der Stufe für alle verrät der Rahmen keinen Titel, und lesen braucht ein Konto", async () => {
  const { server, person, one } = await published({ stage: 2 });
  assert.equal((await read(server, `/documents/${one.code}`)).status, 401);
  assert.equal((await person("GET", `/public/documents/${one.code}`)).status, 200);
  const page = await server.page(`/vorschlag/${one.code}`);
  assert.doesNotMatch(page.text, /Beispielperson|Ein Vorschlag/);
  assert.equal(page.headers.get("X-Robots-Tag"), "noindex");
});
