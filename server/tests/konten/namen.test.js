// Namen in Texten, die länger bleiben als das Konto. Löscht jemand das Konto, darf der Name nirgends mehr stehen, auch ein ganz kurzer.

import assert from "node:assert/strict";
import { test } from "node:test";
import { decidePerson } from "../../src/konten/entscheide.js";
import { addressWithoutNames, slugOf, withoutNames } from "../../src/konten/namen.js";
import { db } from "../../src/plattform/index.js";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { newServer } from "../hilfe/server.js";

test("aus einem Satz verschwinden auch kurze Namen, und die kleinen Wörter bleiben", () => {
  const cases = [
    ["Xu Bo", "Frau Xu bat uns darum, weil Bo ihr Vorname ist.", "Frau … bat uns darum, weil … ihr Vorname ist."],
    ["Xu Bo", "XU Bo oder Bo-Xu, Xus Beleg und Xu's Seite", "… … oder …-…, … Beleg und … Seite"],
    ["Lü Bé", "Lü, Lu, Lue und Be fehlen", "…, …, … und … fehlen"],
    ["Anna Li", "Annas Name steht dort als Li Anna", "… Name steht dort als … …"],
    ["xu bo", "xu bo ist kein ganzer Name, sagt Xu", "… … ist kein ganzer Name, sagt …"],
    ["Anna de la Cruz", "Der Link de la Cruz liegt im Netz, zu alt", "Der Link de la … liegt im Netz, zu alt"],
    ["Bo Im", "Der Beleg liegt im Netz. Bo fehlt", "Der Beleg liegt im Netz. … fehlt"],
    ["E. Muster", "Es fehlt etwas. Die Person E. Muster weiss es", "Es fehlt etwas. Die Person …. … weiss es"],
    ["Bo", "Die Person Bo fehlt", "Die Person … fehlt"],
    ["Hans von der Au", "Hans von der Au hat recht, in der Tabelle von 2030 fehlt es", "… von der … hat recht, in der Tabelle von 2030 fehlt es"],
    ["Eva Von Arx", "Frau Von Arx meldet, der Wert von 2030 fehlt", "Frau … … meldet, der Wert von 2030 fehlt"],
    ["Anna muster", "Frau Muster rief an, auch muster@beispiel.test", "Frau … rief an, auch …"], // klein getippt, und doch der Nachname
    ["Anna xu", "Frau Xu rief an", "Frau … rief an"],
    ["An Do", "An Do rief an, und an der Seite fehlt es", "… … rief an, und an der Seite fehlt es"],
    ["an do", "Der Name lautet an do", "Der Name lautet … …"],
    ["Anna Müller", "Anna Mueller, anna.mueller@beispiel.test und ANNA MULLER", "… …, … und … …"],
  ];
  for (const [name, before, after] of cases) assert.equal(withoutNames(before, [name]), after, `${name}: ${before}`);
});

test("in einer Adresse zählt ein kurzer Name nur ganz, damit «/de/» stehen bleibt", () => {
  const short = (name, path) => addressWithoutNames(new URL(path, "https://www.beispiel.ch"), [name]) === "https://www.beispiel.ch/";
  for (const path of ["/personen/xu-bo", "/personen/Bo.Xu", "/xubo", "/team/boxu/", "/team?name=Xu%20Bo", "/xu_bo2"])
    assert.equal(short("Xu Bo", path), true, path);
  for (const path of ["/personen", "/about/boxen", "/xu/personen", "/bo"]) assert.equal(short("Xu Bo", path), false, path);
  for (const path of ["/de/personen", "/di/team"]) assert.equal(short("De Di", path), false, path);
  assert.equal(short("Chiara De Luca", "/de/personen"), false);
  assert.equal(short("Chiara De Luca", "/de/personen/chiara"), true);
  for (const path of ["/team/von-der-au", "/vonderau", "/hans", "/au-hans"]) assert.equal(short("Hans von der Au", path), true, path);
  for (const path of ["/kinder/der-verein", "/au/team", "/von/der"]) assert.equal(short("Hans von der Au", path), false, path);
  assert.equal(short("Bo", "/team/bo"), true);
});

test("die Adresse des Profils bleibt, wie sie war", () => {
  for (const [name, slug] of Object.entries({ "Xu Bo": "xu-bo", Bo: "person-bo", "Anna-Maria Müller": "anna-maria-mueller" }))
    assert.equal(slugOf(name), slug);
});

test("wer «Xu Bo» heisst und das Konto löscht, steht danach in keiner Tabelle mehr", async () => {
  const server = await newServer({ stage: 2 });
  await addMember("team-1", { role: "team" });
  await addMember("p1");
  await db.run("UPDATE profile SET display_name = 'Xu Bo' WHERE member_id = 'p1'");
  await decidePerson("p1", { decision: "end_sessions", reason: "Xu Bo rief an, das Telefon von Bo ist weg." }, { id: "team-1" });
  assert.equal(await db.value("SELECT reason FROM audit_log WHERE action = 'account.end_sessions'"), "… … rief an, das Telefon von … ist weg.");
  assert.equal((await server.call("DELETE", "/account", null, { cookie: await signIn("p1") })).status, 204);
  const tables = (await db.all("SELECT name FROM sqlite_master WHERE type = 'table'")).map((row) => row.name);
  for (const table of tables) assert.doesNotMatch(JSON.stringify(await db.all(["SELECT * FROM", table].join(" "))), /\b(Xu|Bo)\b/, table);
});
