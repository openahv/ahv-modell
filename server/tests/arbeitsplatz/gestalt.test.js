// Was in sich scrollt, hält auch das fest, was nur Vorleseprogramme lesen. Solcher Text steht mit «position: absolute» da. Hat die scrollende Fläche selbst
// keine Position, ragt er unsichtbar aus ihr hinaus, und die Seite ist auf dem Handy plötzlich dreimal so breit wie der Schirm.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const PARTS = ["arbeitsplatz", "begruendung", "flaeche", "notizen"];
const SCROLLS = /overflow(-[xy])?:[^;]*\b(auto|scroll)\b/;
const PLACED = /(^|[\s;])position: (relative|sticky|absolute|fixed)/;

const stylesOf = (part) => readFileSync(new URL(`../../../web/static/css/plattform/${part}.css`, import.meta.url), "utf8");
const scrolling = (styles) =>
  [...styles.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , rule]) => SCROLLS.test(rule));
const loose = (styles) =>
  scrolling(styles)
    .filter(([, , rule]) => !PLACED.test(rule))
    .map(([, selector]) => selector.trim());

test("jede Fläche, die in sich scrollt, hat eine Position", () => {
  for (const part of PARTS) assert.deepEqual(loose(stylesOf(part)), [], `${part}.css`);
});

test("und fehlt sie irgendwo, merkt es dieser Test", () => {
  const styles = PARTS.map(stylesOf).join("\n");
  const count = scrolling(styles).length;
  assert.ok(count >= 10, `nur ${count} gefunden, liest der Test die Regeln noch?`);
  assert.equal(loose(styles.replace(/position: (relative|sticky); /g, "")).length, count);
});
