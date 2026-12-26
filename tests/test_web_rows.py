"""The rows that open on «Womit das Modell rechnet»: no link or button inside their head line.

The head line of such a row (``<summary>``) is itself a button. A link inside it can hardly be
reached with the keyboard or a screen reader (axe «nested-interactive»), and short links side by
side were too small to tap («target-size»). The script of the page runs with node and a stand-in
document; without node the test is skipped.
"""

from __future__ import annotations

import shutil
from pathlib import Path

from ahv_model import paths
from tests.test_web_karten import run_script
from tests.test_web_site import Built, built

__all__ = ["built"]  # the site is built once for the tests of this file

PAGE = """
import { readFileSync } from "node:fs";
const { dist } = JSON.parse(readFileSync(process.argv[2], "utf-8"));
class Node {
  constructor(tag = "") { Object.assign(this, { tag, children: [], dataset: {}, handlers: {}, attributes: {}, style: {}, value: "", hidden: false, open: false, classList: { add() {}, remove() {}, toggle() {}, contains: () => false } }); }
  get firstChild() { return this.children[0] ?? null; }
  append(...nodes) { this.children.push(...nodes.map((node) => (typeof node === "string" ? text(node) : node))); }
  removeChild(node) { this.children.splice(this.children.indexOf(node), 1); }
  setAttribute(name, value) { this.attributes[name] = String(value); if (name === "id") this.id = String(value); }
  addEventListener(name, handler) { this.handlers[name] = handler; }
  get textContent() { return this.children.map((one) => one.textContent).join(""); }
  set textContent(value) { this.children = [Object.assign(new Node(), { text: String(value) })]; Object.defineProperty(this.children[0], "textContent", { value: String(value) }); }
}
globalThis.Node = Node;
const places = new Map();
const text = (value) => Object.defineProperty(new Node(), "textContent", { value });
globalThis.document = { body: new Node("body"), createElement: (tag) => new Node(tag), createElementNS: (_, tag) => new Node(tag), createTextNode: text, addEventListener() {}, getElementById: (id) => places.get(id) ?? places.set(id, new Node("div")).get(id) };
globalThis.location = { hash: "", href: "" };
globalThis.addEventListener = () => {};
globalThis.fetch = async (address) => ({ ok: true, json: async () => JSON.parse(readFileSync(`${dist}/${address}`, "utf-8")) });
await import("./annahmen.js");
for (let i = 0; i < 400 && !places.get("annahmen-stand")?.children.length; i += 1) await new Promise((done) => setTimeout(done, 25));

const walk = (node, visit) => { visit(node); node.children.forEach((child) => walk(child, visit)); };
const under = (node, test) => { const found = []; walk(node, (one) => one !== node && test(one) && found.push(one)); return found; };
const rows = [];
for (const place of places.values()) walk(place, (node) => node.tag === "details" && node.children[0]?.tag === "summary" && rows.push(node));
const active = (node) => ["a", "button", "input", "select", "textarea", "label"].includes(node.tag);
const inside = rows.flatMap((row) => under(row.children[0], active).map((node) => `${row.id}: ${node.tag} ${node.textContent}`));
// Every decision a head line names is a link in the opened row.
const unreachable = [];
let codes = 0;
for (const row of rows.filter((one) => one.className === "eintrag")) {
  const named = under(row.children[0], (node) => node.className === "entscheid-kennung").map((node) => node.textContent);
  row.open = true;
  row.handlers.toggle?.();
  const links = under(row, (node) => node.tag === "a" && node.className?.startsWith("entscheid")).map((node) => node.textContent);
  codes += named.length;
  for (const code of named) if (!links.some((link) => link.startsWith(`${code} `))) unreachable.push(`${row.id}: ${code}`);
}
console.log(JSON.stringify({ rows: rows.length, codes, inside, unreachable }));
"""


def test_no_row_that_opens_holds_a_link_or_a_button(built: Built, tmp_path: Path) -> None:
    shutil.copytree(built.dist / "js", tmp_path, dirs_exist_ok=True)
    told = run_script(tmp_path, PAGE, {"dist": built.dist.as_posix()}, ())
    assert told["rows"] > 100 and told["codes"] > 100  # the page was built
    assert told["inside"] == []
    assert told["unreachable"] == []


def test_short_links_side_by_side_are_large_enough_to_tap() -> None:
    """24 by 24 pixels (WCAG 2.2, «Target Size»)."""
    style = (paths.REPO_ROOT / "web" / "static" / "css" / "site.css").read_text(encoding="utf-8")
    [rule] = [line for line in style.splitlines() if line.startswith("a.entscheid.kurz {")]
    assert "min-width: 1.5rem" in rule and "min-height: 1.5rem" in rule
