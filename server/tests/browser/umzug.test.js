// Die alte Adresse nach dem Umzug: Wer nichts gespeichert hat, landet ohne Halt auf derselben Seite der neuen. Varianten reisen im Link mit.

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { SAMPLE } from "../arbeitsplatz/rechner.js";
import { openPage, textsOf } from "../hilfe/seite.js";

const { addSolution, changeTalk, readShare, solutions, takeSolutions } = await import("../../../web/static/js/speicher.js");
const NEW = "https://neu.test";
const T = textsOf("umzug");
const annahmen = { ...SAMPLE.annahmen, uncertain: SAMPLE.unsicher };
let count = 0;

/** Öffnet eine Seite unter der alten Adresse. @param {string} host unter dieser Adresse steht der Browser */
async function openOld(host = "alt.test") {
  const page = await openPage("anmelden", { hash: "#stelle" });
  document.body.dataset.umzug = `alt.test ${NEW}`;
  Object.defineProperty(location, "host", { value: host, configurable: true });
  count += 1;
  await import(`../../../web/static/js/plattform/rahmen.js?umzug=${count}`);
  return page;
}

beforeEach(() => localStorage.clear());

test("ohne Varianten geht es gleich weiter, auf dieselbe Seite und dieselbe Stelle", async () => {
  const page = await openOld();
  assert.equal(await page.leaves(), `${NEW}/anmelden#stelle`);
});

test("unter der neuen Adresse und in einer Vorschau geschieht nichts", async () => {
  for (const host of ["neu.test", "zweig.alt.test"]) {
    const page = await openOld(host);
    await new Promise((resolve) => setTimeout(resolve, 60));
    page.stays();
  }
});

test("zwanzig Varianten kommen unter der neuen Adresse genau so an, wie sie waren, samt Namen und Text", async () => {
  for (let index = 0; index < 20; index += 1)
    addSolution({
      name: `Variante «${index}» & mehr`,
      note: index % 2 ? "Eigener Text, auch mit Umlauten: für später." : "",
      scenario: ["base", "low", "high"][index % 3],
      values: { reference_age_men: { reform: { value: 65.5 + index / 10, start: 2030, per_year: 0.25 } }, immigration: { support: 30_000 + index } },
      version: "2.0.0",
    });
  changeTalk({ title: "Mein Vortrag" });
  const before = solutions();
  const page = await openOld();
  await page.see(T["umzug.titel"]);
  page.stays();
  await page.see(T["umzug.text"].replace("{adresse}", "neu.test").replace("{zahl}", 20));
  const [take, leave] = document.querySelectorAll("dialog[open] .p-buttons a");
  assert.equal(leave.getAttribute("href"), `${NEW}/anmelden#stelle`);
  const link = new URL(take.getAttribute("href"));
  assert.deepEqual([link.origin, link.pathname, link.search], [NEW, "/vorstellen.html", ""], "was im Link steht, steht hinter dem «#»");
  localStorage.clear(); // die neue Adresse hat ihren eigenen Speicher
  const arrived = await readShare(link.hash, annahmen);
  assert.deepEqual([arrived.title, arrived.dropped, takeSolutions(arrived.varianten)], ["Mein Vortrag", 0, 20]);
  const essential = ({ name, note, scenario, values, version }) => ({ name, note, scenario, values, version });
  assert.deepEqual(solutions().map(essential), before.map(essential));
});
