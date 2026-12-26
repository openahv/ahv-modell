// Wie viel Rechenzeit braucht die nächtliche Kopie? Der Server darf in einem Lauf so lange rechnen, wie wrangler.jsonc bei «limits» sagt. Misst mit immer
// mehr Vorschlägen und rechnet aus, ab welcher Grösse es nicht mehr reicht. Das Suchen in der Datenbank zählt nicht, denn das macht bei Cloudflare ein
// anderer Rechner. Das Auspacken seiner Antwort zählt.
//
//   node tests/messen/kopie.js

import { readFileSync } from "node:fs";
import { newKeyPair, writeCopy } from "../../src/kern/sicherung.js";
import { setOutside } from "../../src/plattform/abruf.js";
import { clock, db } from "../../src/plattform/index.js";
import { advanceClock } from "../../src/plattform/uhr.js";
import { newServer } from "../hilfe/server.js";

const [, allowed] = /"cpu_ms": (\d+)/.exec(readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8"));
const words = "Das Rentenalter steigt schrittweise, die Beiträge bleiben gleich und der Bund zahlt seinen Anteil wie heute weiter".split(" ");
// Ein Text aus echten Wörtern in zufälliger Folge lässt sich etwa so gut packen wie ein geschriebener
const text = (size) => {
  const parts = [];
  for (let length = 0; length < size; ) {
    const word = words[Math.floor(Math.random() * words.length)] + (Math.random() < 0.1 ? Math.floor(Math.random() * 1e6) : "");
    parts.push(word);
    length += word.length + 1;
  }
  return parts.join(" ");
};

const server = await newServer({ pause: false });
Object.assign(server.secrets, {
  OPENAHV_ABLAGE: "https://speicher.test/eimer",
  OPENAHV_ABLAGE_KENNUNG: "x",
  OPENAHV_ABLAGE_SCHLUESSEL: "y",
  OPENAHV_KOPIE_FUER: (await Promise.all(["person-1", "person-2"].map(newKeyPair))).map((entry) => entry.open).join(", "),
});
let sent = 0;
setOutside(async (_url, { body }) => {
  sent += body?.byteLength ?? 0;
  return new Response("");
});
const EACH = 40; // so viele Vorschläge gehören zu einem Konto. Mehr als 1 MB nimmt die Datenbank von einem nicht an
const addMember = (id) =>
  db.batch([
    ["INSERT INTO auth_user (id, email, createdAt, updatedAt) VALUES (?, ?, 'x', 'x')", id, `${id}@beispiel.test`],
    ["INSERT INTO member (id, created_at) VALUES (?, 'x')", id],
  ]);
const spent = () => {
  const { user, system } = process.cpuUsage();
  return (user + system) / 1000;
};
let elsewhere = 0; // Rechenzeit der Datenbank
const { query } = server.environment.driver;
server.environment.driver.query = async (step) => {
  const before = spent();
  const answer = JSON.stringify(await query(step));
  elsewhere += spent() - before;
  return JSON.parse(answer);
};
let count = 0;
console.log(
  `Erlaubt sind ${allowed} ms.\n${"Vorschläge".padStart(10)}${"Inhalt".padStart(10)}${"abgelegt".padStart(10)}${"Rechenzeit".padStart(12)}`,
);
for (const goal of [0, 500, 2000, 4000]) {
  for (; count < goal; count += 1) {
    const owner = `p${Math.floor(count / EACH)}`;
    if (count % EACH === 0) await addMember(owner);
    await db.run(
      "INSERT INTO document (id, code, kind, owner_id, draft, created_at, updated_at) VALUES (?, ?, 'proposal', ?, ?, 'x', 'x')",
      `dokument-nummer-${10_000 + count}`,
      `C${10_000 + count}`,
      owner,
      JSON.stringify(text(20_000)),
    );
  }
  sent = 0;
  elsewhere = 0;
  advanceClock({ days: 1 });
  const before = spent();
  await writeCopy();
  const took = spent() - before - elsewhere;
  const size = (await db.value("SELECT coalesce(sum(length(draft)), 0) FROM document")) / 1e6;
  console.log(
    `${String(goal).padStart(10)}${`${size.toFixed(0)} MB`.padStart(10)}${`${(sent / 1e6).toFixed(0)} MB`.padStart(10)}${`${Math.round(took)} ms`.padStart(12)}${size ? `   reicht bis rund ${Math.round((size * Number(allowed)) / took)} MB` : ""}`,
  );
}
console.log(clock.now() ? "Eine Datenbank bei Cloudflare fasst 10'000 MB." : "");
