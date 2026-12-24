"""Small things on the pages somebody stumbled over: titles, dates, fields, tables, waiting.

Each test names what a reader saw. The scripts run with node, as in ``test_web_karten.py``; without
node these tests are skipped.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import pytest

from ahv_model import web_export
from tests.test_web_karten import JS_DIR, START, run_script
from tests.test_web_site import build

PAGES = build.TEXTS_DIR / "de" / "pages"

DOCUMENT = """
class Node {
  constructor(tag = "") { Object.assign(this, { tag, children: [], dataset: {}, handlers: {}, attributes: {}, hidden: false, classList: { toggle() {}, contains: () => false } }); }
  append(...nodes) { this.children.push(...nodes); }
  after(...nodes) { (this.followed ??= []).push(...nodes); }
  setAttribute(name, value) { this.attributes[name] = value; if (name === "hidden") this.hidden = true; }
  addEventListener(name, handler) { this.handlers[name] = handler; }
  get textContent() { return this.children.map((one) => (typeof one === "string" ? one : one.textContent)).join(""); }
  set textContent(value) { this.children = value === "" ? [] : [String(value)]; }
}
globalThis.Node = Node;
const some = new Node();
globalThis.document = { body: new Node(), getElementById: () => some, addEventListener() {}, createElement: (tag) => new Node(tag), createTextNode: (text) => { const node = new Node(); node.textContent = text; return node; } };
"""
"""As much of a page as the scripts under test touch."""


# --------------------------------------------------------------------------------------
# Titles of the page «Vorstellen»
# --------------------------------------------------------------------------------------


def test_two_slides_name_the_same_period_and_two_solutions_are_both(tmp_path: Path) -> None:
    """One slide said «mindestens bis 2070», the next «bis 2130», and «Mit allen zwei Varianten»."""
    script = """
import { compareKey, reachKey, whoKey } from "./folientitel.js";
const plain = { empty: 2045, gone: 2043 };
const reach = (good, until, own = plain, longest = { empty: 2052 }) => reachKey({ good, plain: own, longest, until }).replace("vortrag.", "");
console.log(JSON.stringify({
  compare: [[2, 2], [3, 3], [2, 0], [3, 0], [2, 1], [4, 2]].map(([all, good]) => compareKey(all, good).replace("vortrag.", "")),
  who: [[2, 2], [3, 3], [3, 1], [3, 2]].map(([all, good]) => whoKey(all, good).replace("vortrag.", "")),
  reach: [reach(2, 2070), reach(2, 2040), reach(0, 2070), reach(0, 2070, plain, { empty: null }), reach(1, 2070, { empty: null, gone: 2060 }), reach(1, 2070, { empty: null, gone: null })],
}));
"""
    told = run_script(tmp_path, script, {}, ("folientitel.js",))
    assert told["compare"] == [
        "beide_halten",
        "alle_halten",
        "keine_von_beiden",
        "keine_haelt",
        "eine_haelt",
        "einige_halten",
    ]
    assert told["who"] == ["wer_beide", "wer_alle", "wer_eine", "wer_einige"]
    assert told["reach"] == [
        "reichweite_halten",
        "reichweite_auch_ohne",
        "reichweite_laengste",
        "titel_nie_ganz",
        "reichweite_halten_ab",
        "reichweite_auch_ohne",
    ]
    texts = build.load_texts("de", True)
    assert "beiden Varianten" in texts["vortrag.beide_halten"]
    for key in ("reichweite_halten", "reichweite_halten_ab", "reichweite_auch_ohne"):
        assert "{bis}" in texts[f"vortrag.{key}"]  # the end of the period the person chose
    talk = (JS_DIR / "vorstellen.js").read_text(encoding="utf-8")
    title = talk.split("function reachTitle(")[1].split("\n}\n")[0]
    assert "state.until" in title and "last_year" not in title


def test_a_reform_is_no_assumption_and_a_foreign_one_not_yours() -> None:
    texts = build.load_texts("de", True)
    talk = (JS_DIR / "vorstellen.js").read_text(encoding="utf-8")
    assert 'isLaw(id) ? "vortrag.diese_reform" : "vortrag.eigene_annahme"' in talk
    for key in ("reform_eine", "reformen", "reformen_text", "diese_reform"):
        assert "Reform" in texts[f"vortrag.{key}"] and "nnahme" not in texts[f"vortrag.{key}"]
    card = (JS_DIR / "prognose.js").read_text(encoding="utf-8")
    assert 'ctx.readonly ? "prognose.vergleich_reform" : "prognose.vergleich_gesetz"' in card
    assert "Ihre" not in texts["prognose.vergleich_reform"]


# --------------------------------------------------------------------------------------
# Dates, fields and files
# --------------------------------------------------------------------------------------


def test_the_date_is_the_one_in_switzerland_and_a_field_keeps_a_possible_year(
    tmp_path: Path,
) -> None:
    """After midnight the page «Vorstellen» still showed yesterday. An empty field for the year of
    a stage meant the earliest year, and 2020 stayed in the field."""
    script = """
import { today, yearToUse } from "./format.js";
console.log(JSON.stringify({
  days: ["2026-12-23T22:59:00Z", "2026-12-23T23:01:00Z", "2026-07-01T22:01:00Z"].map((moment) => today(new Date(moment))),
  years: ["2020", "", " ", "abc", "2140", "2033", "2033.4"].map((text) => yearToUse(text, 2026, 2130, 2030)),
}));
"""
    told = run_script(tmp_path, script, {}, ("format.js",))
    assert told["days"] == ["2026-12-23", "2026-12-24", "2026-07-02"]
    assert told["years"] == [2026, 2030, 2030, 2030, 2130, 2033, 2033]
    assert "{jahr}" in build.load_texts("de", True)["prognose.jahr_bereich"]
    for name in ("vorstellen.js", "grafik.js"):
        assert "toISOString" not in (JS_DIR / name).read_text(encoding="utf-8")


def test_every_slider_reaches_both_ends_of_its_range() -> None:
    """The slider for the allowance stopped at 0.0498 instead of 0.05: Its steps did not fit."""
    parameter_set = web_export.inputs().parameter_set
    short = []
    for parameter in parameter_set.parameters.values():
        slider = parameter.slider
        if slider is None or not slider.offered_on_site:
            continue
        low, high = slider.site_range
        steps = (high - low) / float(slider.step)
        if abs(steps - round(steps)) > 1e-6:
            short.append((parameter.id, steps))
    assert not short


# --------------------------------------------------------------------------------------
# What the calculator says
# --------------------------------------------------------------------------------------


def test_the_start_at_the_measured_value_is_there_with_the_result() -> None:
    """The sentence came seconds after the number. The build now runs the start alone; the numbers
    are those of the effect per setting (decision L-3.5)."""
    levels = web_export.measured_start_levels()
    assert set(levels) <= set(web_export.CARDS) and "immigration" in levels
    for card, value in (("immigration", 120000), ("total_fertility_rate", 1.6)):
        effects = web_export.effects("low", {card: {"support": value}})
        [start] = [one for one in effects["levers"] if one["id"] == f"{card}:measured_start"]
        place = effects["years"].index(web_export.last_year_of_bsv_comparison())
        assert levels[card]["low"] == pytest.approx(start["level"][place], abs=1e-9)


def test_money_used_up_beside_a_fund_above_zero_is_explained() -> None:
    texts = build.load_texts("de", True)
    assert "Darlehen an die IV" in texts["rechner.kachel_nur_darlehen"]
    script = (JS_DIR / "rechner.js").read_text(encoding="utf-8")
    assert (
        "const onlyLoan = value >= 0 && valueAt(run.yearly.fund_excl_iv_debt, year) <= 0;" in script
    )
    # A fund used up in 2045 and filled again by a reform from 2048 has money again in 2070.
    later = {"reform": {"value": 0.055, "start": 2048}}
    run = web_export.calculate(
        "base", {"contribution_rate_employee": later, "contribution_rate_employer": later}, False
    )
    place = 2070 - web_export.inputs().parameter_set.years.start
    assert run["landmarks"]["fund_used_up_first"] < 2070
    assert (
        run["yearly"]["fund_excl_iv_debt"][place] > 0 and run["yearly"]["fund_ratio"][place] > 100
    )


def test_a_fund_with_no_share_pays_nothing_and_a_picture_names_the_other_lines() -> None:
    """With a share of 0 the card spoke of a limit; a saved picture had unnamed lines."""
    texts = build.load_texts("de", True)
    pots = (JS_DIR / "toepfe.js").read_text(encoding="utf-8")
    assert 'nothing ? t("topfkarte.dauer_topf_null")' in pots and "|| nothing;" in pots
    assert "0 %" in texts["topfkarte.dauer_topf_null"]
    figures = (JS_DIR / "grafik.js").read_text(encoding="utf-8")
    assert "grafik.bild_bsv" in figures and "grafik.bild_rueck" in figures
    talk = (JS_DIR / "vorstellen.js").read_text(encoding="utf-8")
    assert (
        "vortrag.reichweite_szenario" in talk
        and "{szenario}" in texts["vortrag.reichweite_szenario"]
    )


FAN = """
const { ownFanControl } = await import("./faecher.js");
let setting = "a";
let clock = 0;
Object.defineProperty(globalThis, "performance", { value: { now: () => clock } });
let done = 0;
const core = { faecher: async (step) => {
  if (step === "start") { done = 0; return { ok: true }; }
  if (step === "ergebnis") return { ok: true, result: { runs: done } };
  done += 5;
  clock += 2000;
  if (done === given.change) setting = "b";
  seen.push(status.textContent);
  return { ok: true, result: done };
} };
const seen = [];
const control = ownFanControl(() => core, () => ({}), () => setting, () => control.show(true));
const [go, , , , status] = control.node.children;
await go.handlers.click();
control.show(true);
console.log(JSON.stringify({ seen, end: status.textContent, own: control.own() !== null, runs: done }));
"""


def fan(tmp_path: Path, change: int) -> dict[str, Any]:
    texts = build.load_texts("de", True)
    files = {
        "texte": texts,
        "laeufe": {"stochastic": {"browser_runs": 100, "model": {}}},
        "stand": {},
    }
    start = START.split("const { idOfSetting")[0].replace(
        "const node = { addEventListener() {}, close() {} };\n", ""
    )
    start = re.sub(r"globalThis\.document = .*\n", DOCUMENT, start)
    script = start.replace("const { files, annahmen } =", "const { files, given } =") + FAN
    modules = ("faecher.js", "format.js", "herkunft.js", "kern.js")
    told: dict[str, Any] = run_script(
        tmp_path, script, {"files": files, "given": {"change": change}}, modules
    )
    return told


def test_the_own_fan_says_how_long_it_takes_and_why_it_ended(tmp_path: Path) -> None:
    """«10 Sekunden bis eine Minute» took two minutes, and after a change it vanished silently."""
    whole = fan(tmp_path, change=0)
    assert whole["runs"] == 100 and whole["own"]
    assert "noch rund" not in whole["seen"][1]  # the first runs say too little
    assert "noch rund 30 Sekunden" in whole["seen"][5]  # 25 of 100 runs in 10 seconds
    assert "100 Läufen" in whole["end"]
    changed = fan(tmp_path, change=30)
    assert changed["runs"] == 30 and not changed["own"]
    assert "Beendet nach 30 von 100 Läufen, weil Sie etwas geändert haben" in changed["end"]


# --------------------------------------------------------------------------------------
# A page that does not finish loading
# --------------------------------------------------------------------------------------

GUARD = """
import { readFileSync } from "node:fs";
const { waits } = JSON.parse(readFileSync(process.argv[2], "utf-8"));
const timers = [];
globalThis.setTimeout = (work, after) => timers.push({ work, after });
const handlers = {};
globalThis.addEventListener = (name, handler) => (handlers[name] = handler);
let reloads = 0;
globalThis.location = { reload: () => (reloads += 1) };
document.body.dataset = { laedtLange: "Das dauert lange.", neuLaden: "Neu laden" };
const place = new Node("p");
document.querySelector = (selector) => (selector === "[data-laedt]" && waits ? place : null);
document.getElementById = () => (place.followed ? place.followed[0] : null);
new Function(readFileSync("./wache.js", "utf-8"))();
handlers.error();
for (const timer of timers) timer.work();
const [box] = place.followed ?? [];
box?.children[1].handlers.click();
console.log(JSON.stringify({ after: timers.map((timer) => timer.after), text: box?.textContent ?? null, boxes: place.followed?.length ?? 0, reloads }));
"""


def test_a_page_that_hangs_offers_to_load_again(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """While a new version went online, the browser mixed old and new files, and «Der Rechner wird
    geladen …» stood there for ever. The guard needs no other script."""
    monkeypatch.chdir(tmp_path)
    script = GUARD.replace("const timers", DOCUMENT + "const timers", 1)
    stuck = run_script(tmp_path, script, {"waits": True}, ("wache.js",))
    assert stuck["after"][0] > stuck["after"][1]  # sooner once the browser reported an error
    assert stuck["text"] == "Das dauert lange. Neu laden"
    assert (stuck["boxes"], stuck["reloads"]) == (1, 1)
    assert run_script(tmp_path, script, {"waits": False}, ("wache.js",))["boxes"] == 0
    assert "import" not in re.sub(r"//.*", "", (JS_DIR / "wache.js").read_text(encoding="utf-8"))
    frame = (build.WEB_DIR / "templates" / "frame.html").read_text(encoding="utf-8")
    assert frame.index("js/wache.js") < frame.index('type="module"')
    for page in sorted(PAGES.glob("*.md")):
        for line in page.read_text(encoding="utf-8").splitlines():
            if re.search(r"(wird|werden) geladen …</p>", line):
                assert "<p data-laedt" in line, page.name


# --------------------------------------------------------------------------------------
# Texts
# --------------------------------------------------------------------------------------


def test_the_first_paragraph_names_one_year_for_the_reference() -> None:
    source = (PAGES / "index.md").read_text(encoding="utf-8")
    leads = re.findall(r'<p class="vorspann">.*</p>', source)
    assert len(leads) == 2  # one without the platform (@ohne) and one with it (@mit)
    for lead in leads:
        assert "fund_used_up_first base" in lead and "fund_debt_interest_first" not in lead
    assert "fund_debt_interest_first base" in source.split("## Die wichtigsten Zahlen")[1]
