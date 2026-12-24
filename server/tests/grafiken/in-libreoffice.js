// Öffnet die zehn Testvorträge in LibreOffice und macht aus jedem ein PDF. Eine kaputte Datei gäbe keines, und eine fehlende Folie eine Seite zu wenig.
// Nicht Teil von «npm test», denn LibreOffice ist nicht überall da. Aufruf: node --disable-warning=ExperimentalWarning tests/grafiken/in-libreoffice.js

import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openPage } from "../hilfe/seite.js";
import { DECKS, deckOf, load } from "./vortraege.js";
import { FILES } from "./zahlen.js";

const J = "../../../web/static/js/plattform/";
await openPage("grafik", { files: FILES });
const { composeDeck } = await import(`${J}grafiken/folienbau.js`);
const { deckFile } = await import(`${J}grafiken/powerpoint.js`);
const { textsOf } = await import(`${J}texte.js`);
const t = await textsOf("grafiken");
const folder = mkdtempSync(join(tmpdir(), "vortraege-"));
const about = { author: "Beispielperson A", address: "openahv.test/folien/K7M2QX" };
let wrong = 0;
try {
  const wanted = {};
  for (const [name, slides] of Object.entries(DECKS)) {
    const pages = await composeDeck(deckOf(slides), about);
    wanted[name] = pages.length;
    const file = await deckFile(pages, { t, title: name, author: about.author, load });
    writeFileSync(join(folder, `${name}.pptx`), Buffer.from(await file.arrayBuffer()));
  }
  const files = Object.keys(DECKS).map((name) => join(folder, `${name}.pptx`));
  execFileSync("soffice", ["--headless", `-env:UserInstallation=file://${folder}/profil`, "--convert-to", "pdf", "--outdir", folder, ...files], {
    stdio: "inherit",
  }); // prettier-ignore
  for (const [name, count] of Object.entries(wanted)) {
    let found = 0;
    try {
      found = readFileSync(join(folder, `${name}.pdf`), "latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;
    } catch {
      // kein PDF heisst: keine Seite
    }
    if (found !== count) wrong += 1;
    console.log(`${found === count ? "gut  " : "FALSCH"} ${name}: ${found} von ${count} Seiten`);
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
process.exit(wrong ? 1 : 0);
