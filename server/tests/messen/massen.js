// Was geschieht, wenn jemand den Server mit Bitten überschüttet? 500 Registrierungen und 1000-mal «Passwort vergessen», jede von einem anderen Anschluss
// und für eine andere Adresse. Danach muss die Obergrenze der Mails halten, eine Person mit Konto trotzdem hineinkommen und eine gewöhnliche Anfrage
// gleich schnell sein wie vorher.
//
//   node tests/messen/massen.js

import { WORDING } from "../../src/konten/einwilligung.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { db } from "../../src/plattform/index.js";
import { newBrowser } from "../hilfe/geraet.js";
import { newAccount, passkeySignIn } from "../hilfe/konto.js";
import { newServer } from "../hilfe/server.js";

const server = await newServer({ stage: 3, pause: false });
setOutside(async () => new Response(""));
const person = await newAccount(server, "person@beispiel.test");
const others = await newAccount(server, "andere@beispiel.test", { passkey: false, app: true });
const mailsBefore = server.mail.box.length;
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
async function small() {
  const took = [];
  for (let i = 0; i < 100; i += 1) {
    const started = performance.now();
    await server.call("GET", "/session", null, { address: "192.0.2.1" });
    took.push(performance.now() - started);
  }
  return median(took);
}
const address = (i) => `198.51.${i % 250}.${Math.floor(i / 250) + 1}`;
const counted = (answers) => {
  const found = {};
  for (const { status, body } of answers) {
    const name = `${status} ${body?.error?.code ?? "gut"}`;
    found[name] = (found[name] ?? 0) + 1;
  }
  return Object.entries(found)
    .map(([name, count]) => `${name}: ${count}`)
    .join(", ");
};

const before = await small();
const consent = { text_version: WORDING.account };
const signups = [];
for (let i = 0; i < 500; i += 1)
  signups.push(await server.call("POST", "/account", { email: `neu-${i}@beispiel.test`, consent }, { address: address(i) }));
await server.settle();
const afterSignups = server.mail.box.length - mailsBefore;
const forgotten = [];
for (let i = 0; i < 1000; i += 1)
  forgotten.push(
    await server.call(
      "POST",
      "/password/forgot",
      { email: i % 2 ? "andere@beispiel.test" : `niemand-${i}@beispiel.test` },
      { address: address(1000 + i) },
    ),
  );
await server.settle();
const mails = server.mail.box.length - mailsBefore;
const to = server.mail.box.slice(mailsBefore).filter((mail) => mail.to === "andere@beispiel.test").length;
const after = await small();
const inside = await passkeySignIn(newBrowser(server, { address: "192.0.2.9" }), person.device);
const waiting = await db.value("SELECT count(*) FROM mail_queue");

const lines = [
  ["500 Registrierungen", counted(signups), true],
  ["davon bekamen eine Mail", `${afterSignups} (erlaubt 40 am Tag)`, afterSignups <= 40],
  ["1000-mal «Passwort vergessen»", counted(forgotten), true],
  ["Mails an die eine echte Adresse", `${to} (erlaubt 3 in der Stunde)`, to <= 3],
  ["Mails insgesamt, dazu wartende", `${mails}, ${waiting} (erlaubt 80 am Tag)`, mails + waiting <= 80],
  ["Kleine Anfrage vorher und nachher", `${before.toFixed(1)} ms, ${after.toFixed(1)} ms`, after < before * 2 + 2],
  ["Eine Person mit Passkey kommt hinein", `Status ${inside.status}`, inside.status === 200],
];
for (const [what, found, good] of lines) console.log(`${good ? "gut     " : "SCHLECHT"} ${what}: ${found}`);
process.exit(lines.every(([, , good]) => good) && others.id ? 0 : 1);
