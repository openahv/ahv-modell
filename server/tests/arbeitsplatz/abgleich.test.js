// Die Seite dem neuen Bild angleichen: Danach steht genau das neue Bild da, und was gleich blieb, sind noch dieselben Knoten.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Window } from "happy-dom";

const window = new Window({ url: "https://openahv.test/arbeitsplatz" });
for (const name of ["document", "Node"]) Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
const { document } = window;
const { adapt, adaptKeepingFocus } = await import("../../../web/static/js/plattform/arbeitsplatz/abgleich.js");
const { el } = await import("../../../web/static/js/kern.js");

const list = (ids, more = {}) =>
  el(
    "ul",
    {},
    ids.map((id) =>
      el(
        "li",
        { dataset: { spot: id }, class: more[id] ? "neu" : null },
        el("span", {}, more[id] ?? id),
        el("button", { dataset: { do: `weg ${id}` } }, "x"),
      ),
    ),
  );
const show = (node) => {
  document.body.replaceChildren(node);
  return node;
};

test("umordnen, dazunehmen und weglegen: Jeder Eintrag bleibt derselbe Knoten", () => {
  const node = show(list(["a", "b", "c", "d"]));
  const before = new Map(Array.from(node.children, (child) => [child.dataset.spot, child]));
  const wanted = list(["d", "x", "b", "a"], { b: "geändert" });
  const html = wanted.outerHTML;
  adapt(node, wanted);
  assert.equal(node.outerHTML, html);
  for (const child of node.children) if (child.dataset.spot !== "x") assert.ok(child === before.get(child.dataset.spot), child.dataset.spot);
});

test("tausend zufällige Paare: Danach steht immer genau das neue Bild da", () => {
  let seed = 3;
  const random = (limit) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % limit;
  };
  const tree = (depth = 0) =>
    el(
      ["div", "p", "span"][random(3)],
      {
        class: random(3) ? null : `k${random(3)}`,
        dataset: random(2) ? {} : { spot: `s${random(6)}${depth}${random(1000)}` },
        title: random(4) ? null : "Titel",
      },
      depth < 3 ? Array.from({ length: random(4) }, () => (random(3) ? tree(depth + 1) : `Text ${random(5)}`)) : `Blatt ${random(9)}`,
    );
  for (let round = 0; round < 1000; round += 1) {
    const node = show(el("section", {}, tree(), tree()));
    const wanted = el("section", {}, tree(), tree());
    const copy = wanted.cloneNode(true);
    adapt(node, wanted);
    assert.ok(node.isEqualNode(copy), `Runde ${round}`);
    assert.equal(node.textContent, copy.textContent);
  }
});

test("Fokus und Aufgeklapptes überstehen eine Änderung, auch wenn der Teil wandert", () => {
  const picture = (ids) =>
    el(
      "div",
      {},
      ids.map((id) =>
        el("div", { dataset: { spot: id } }, el("details", {}, el("summary", {}, id)), el("button", { dataset: { do: `hoch ${id}` } }, "hoch")),
      ),
    );
  const node = show(picture(["a", "b"]));
  const button = node.querySelector('[data-do="hoch b"]');
  node.querySelector("[data-spot=b] details").open = true;
  button.focus();
  adaptKeepingFocus(node, picture(["b", "a"]));
  assert.ok(document.activeElement === button);
  assert.equal(node.firstElementChild.dataset.spot, "b");
  assert.equal(node.querySelector("[data-spot=b] details").open, true);
  assert.equal(node.querySelector("[data-spot=a] details").open, false);
});

test("Masse in node.style wandern mit", () => {
  const bar = (width) => {
    const node = el("i", {});
    node.style.width = width;
    return node;
  };
  const node = show(el("div", {}, bar("10%")));
  const { firstChild } = node;
  adapt(node, el("div", {}, bar("35%")));
  assert.ok(node.firstChild === firstChild);
  assert.equal(firstChild.style.width, "35%");
});

test("was jemand dazugestellt hat, bleibt direkt hinter seinem Nachbarn, auch wenn davor und danach etwas dazukommt", () => {
  const node = show(list(["a", "b", "c"]));
  const extra = el("button", { dataset: { extra: "" } }, "Zahl einfügen");
  node.children[1].after(extra);
  for (const ids of [
    ["a", "b", "c"],
    ["neu", "a", "b", "c"],
    ["neu", "a", "b", "auch neu", "c", "d"],
    ["b", "d"],
  ]) {
    adapt(node, list(ids));
    assert.equal(extra.previousElementSibling.dataset.spot, "b", ids.join());
    assert.deepEqual(
      [...node.children].filter((child) => child !== extra).map((child) => child.dataset.spot),
      ids,
    );
  }
  adapt(node, list(["d"]));
  assert.ok(!extra.isConnected, "ohne seinen Nachbarn hat es hier nichts mehr zu tun");
});
