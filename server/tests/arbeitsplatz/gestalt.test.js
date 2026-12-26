// Drei Regeln der Gestaltung, die man erst merkt, wenn es zu spät ist.
//
// Was in sich scrollt, hält auch das fest, was nur Vorleseprogramme lesen. Solcher Text steht mit «position: absolute» da. Hat die scrollende Fläche selbst
// keine Position, ragt er unsichtbar aus ihr hinaus, und die Seite ist auf dem Handy plötzlich dreimal so breit wie der Schirm.
//
// Ein Raster sagt, wie breit seine Spalten höchstens sind. Sonst richtet sich die Spalte nach dem längsten Wort, und ein eingefügter Link schiebt alles hinaus.
//
// Geht am Arbeitsplatz ein Fenster eines anderen Bausteins auf, lädt die Seite auch dessen Aussehen.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const PARTS = ["arbeitsplatz", "begruendung", "flaeche", "notizen"];
const SCROLLS = /overflow(-[xy])?:[^;]*\b(auto|scroll)\b/;
const PLACED = /(^|[\s;])position: (relative|sticky|absolute|fixed)/;
const WITHOUT_COLUMNS = [".r-head", ".r-questions nav", ".w-status"]; // eine Zeile von .r-row, die Liste der Fragen, ein Hinweis so breit wie sein Text

const web = new URL("../../../web/", import.meta.url);
const sheet = (part) => new URL(`static/css/plattform/${part}.css`, web);
const stylesOf = (part) => readFileSync(sheet(part), "utf8");
function rulesOf(styles) {
  const plain = styles.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, rule]) => ({ selector: selector.trim(), rule }));
}
const scrolling = (styles) => rulesOf(styles).filter(({ rule }) => SCROLLS.test(rule));
const loose = (styles) =>
  scrolling(styles)
    .filter(({ rule }) => !PLACED.test(rule))
    .map(({ selector }) => selector);
const unlimited = (styles) =>
  rulesOf(styles)
    .filter(({ rule }) => rule.includes("display: grid;") && !/grid-template(-columns)?:/.test(rule))
    .map(({ selector }) => selector)
    .filter((selector) => !WITHOUT_COLUMNS.includes(selector));

test("jede Fläche, die in sich scrollt, hat eine Position", () => {
  for (const part of PARTS) assert.deepEqual(loose(stylesOf(part)), [], `${part}.css`);
});

test("jedes Raster sagt, wie breit seine Spalten höchstens sind", () => {
  for (const part of PARTS) assert.deepEqual(unlimited(stylesOf(part)), [], `${part}.css`);
});

test("das Fenster zum Veröffentlichen sieht am Arbeitsplatz aus wie bei 131", () => {
  const scripts = new URL("static/js/plattform/arbeitsplatz/", web);
  const source = readdirSync(scripts)
    .map((name) => readFileSync(new URL(name, scripts), "utf8"))
    .join("\n");
  const opened = [...source.matchAll(/import\("\.\.\/[a-z]+\/([a-z-]+)\.js"\)/g)].map(([, name]) => name).filter((name) => existsSync(sheet(name)));
  assert.ok(opened.includes("einreichen"), "liest der Test die Skripte noch?");
  const [, styles] = /^style: (.*)$/m.exec(readFileSync(new URL("texts/de/plattform/seiten/arbeitsplatz.md", web), "utf8"));
  assert.deepEqual(
    opened.filter((name) => !styles.trim().split(" ").includes(name)),
    [],
  );
});

test("und fehlt eines davon, merken es diese beiden Tests", () => {
  const styles = PARTS.map(stylesOf).join("\n");
  const count = scrolling(styles).length;
  assert.ok(count >= 10, `nur ${count} gefunden, liest der Test die Regeln noch?`);
  assert.equal(loose(styles.replace(/position: (relative|sticky); /g, "")).length, count);
  const wide = unlimited(styles.replaceAll(" grid-template-columns: minmax(0, 1fr);", ""));
  assert.ok(wide.length >= 15, wide.join(", "));
});
