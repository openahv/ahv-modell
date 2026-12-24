"""What a card of the calculator says about a law, and how somebody finds a card.

Some laws have a value that changes over the years: The minimum pension rises in 2027, the supplement
of the transition generation comes and goes. One number for all years was wrong there. The search for
a slider knows the everyday words of the search of the whole website. Both run with node, as in
``test_web_ux.py``; without node these tests are skipped.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest

from ahv_model import paths, web_export
from ahv_model.parameters import resolve
from tests.test_web_site import build

JS_DIR = paths.REPO_ROOT / "web" / "static" / "js"
MODULES = ("beschreibung.js", "einstellung.js", "format.js", "herkunft.js", "kern.js")

SUPPLEMENT = "transition_supplement_share"
LAWS = ("minimum_pension", "reference_age_men", "thirteenth_pension_twelfths", SUPPLEMENT)

START = """
import { readFileSync } from "node:fs";
const { files, annahmen } = JSON.parse(readFileSync(process.argv[2], "utf-8"));
const node = { addEventListener() {}, close() {} };
globalThis.document = { body: { dataset: {} }, getElementById: () => node, addEventListener() {} };
globalThis.fetch = async (address) => ({ ok: true, json: async () => files[/([a-z]+)\\.json$/.exec(address)[1]] });
const { start } = await import("./kern.js");
await start();
const { idOfSetting, lawText, officialText, settingText } = await import("./beschreibung.js");
"""


def run_script(
    tmp_path: Path, script: str, content: dict[str, Any], modules: tuple[str, ...]
) -> Any:
    """What a script prints that uses modules of the website (skipped without node)."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    for name in modules:
        shutil.copyfile(JS_DIR / name, tmp_path / name)
    (tmp_path / "package.json").write_text('{"type": "module"}', encoding="utf-8")
    source, given = tmp_path / "test.js", tmp_path / "input.json"
    source.write_text(script, encoding="utf-8")
    given.write_text(json.dumps(content), encoding="utf-8")
    done = subprocess.run(
        [node, str(source), str(given)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def of_the_page() -> dict[str, Any]:
    """The part of the export of the model these functions of the page read."""
    inputs = web_export.inputs()
    data = inputs.parameter_set
    resolved = {name: resolve(data, name, inputs.tables) for name in web_export.OFFICIAL}
    years = data.years
    model = {
        "base_year": years.start,
        "first_projection_year": years.start + 1,
        "last_year": years.end,
        "official": list(web_export.OFFICIAL),
    }
    return {
        "files": {"texte": build.load_texts("de", True), "laeufe": {"model": model}, "stand": {}},
        "annahmen": {
            "parameters": {
                key: web_export.parameter_entry(data[key], data, resolved) for key in LAWS
            }
        },
    }


def test_a_law_with_a_path_shows_from_when_its_value_holds(tmp_path: Path) -> None:
    script = """
const told = Object.fromEntries(Object.keys(annahmen.parameters).map((id) => [id, lawText(annahmen, id, "base")]));
told.path = officialText(annahmen, "transition_supplement_share", "base");
console.log(JSON.stringify(told));
"""
    told = run_script(tmp_path, START + script, of_the_page(), MODULES)
    assert told["reference_age_men"] == "65"
    assert told["thirteenth_pension_twelfths"] == "1"
    assert told["minimum_pension"] == "1’280 ab 2027"
    assert told[SUPPLEMENT] == "je nach Jahr"  # it was «0 %», the value of the last year
    assert told["path"] == "0\u00a0% (2025), 100\u00a0% (2029) und 0\u00a0% (ab 2035)"


def test_a_number_that_the_law_has_in_some_years_only_is_a_setting(tmp_path: Path) -> None:
    """``#transition_supplement_share=0`` is the law without the supplement. The page left it out
    without a word, because the law ends on the same number; the model computes another fund."""
    script = """
const id = (values) => idOfSetting(annahmen, "base", values);
console.log(JSON.stringify({
  supplement: id({ transition_supplement_share: 0 }) !== id({}),
  age: id({ reference_age_men: 65 }) !== id({}),
  other_age: id({ reference_age_men: 66 }) !== id({}),
  words: settingText(annahmen, "transition_supplement_share", 0, "base"),
}));
"""
    told = run_script(tmp_path, START + script, of_the_page(), MODULES)
    assert (told["supplement"], told["age"], told["other_age"]) == (True, False, True)
    assert "100\u00a0% (2029)" in told["words"]
    law, without = (web_export.calculate("base", v) for v in ({}, {SUPPLEMENT: 0}))
    position = 2040 - web_export.inputs().parameter_set.years.start
    ratio = [run["yearly"]["fund_ratio"][position] for run in (law, without)]
    assert ratio[1] > ratio[0] + 1


def test_a_card_claims_no_constant_law_without_a_series() -> None:
    """The sentence «In den Jahren seit 2015 hat er sich nicht geändert» stood on every law without a
    series, also on the 13th pension, new since 2026."""
    texts = build.load_texts("de", True)
    assert "nicht geändert" not in texts["prognose.gesetz_ohne_reihe"]
    assert "{von}" in texts["prognose.gesetz_fest"]  # the first year of the series, not a fixed one
    script = (JS_DIR / "prognose.js").read_text(encoding="utf-8")
    [line] = [line for line in script.splitlines() if "prognose.gesetz_fest" in line]
    assert "if (past?.law)" in line
    assert "ctx.scenarioValue(id)" in script.split("const lawAt = ")[1].split("\n")[0]
    assert (
        script.count("followsLaw(") == 2
    )  # a stage is no setting only if the law agrees every year


@pytest.mark.parametrize(
    ("word", "label"),
    [
        ("rentenalter", "Referenzalter der Männer"),
        ("Zuwanderung", "Einwanderungen pro Jahr"),
        ("mwst", "Mehrwertsteuer für die AHV"),
        ("lohnbeitrag", "Beitragssatz der Arbeitnehmenden"),
        ("Lohnbeiträge", "Beitragssatz der Arbeitgebenden"),
        ("frauen rentenalter", "Referenzalter der Frauen"),
        ("xyzq", None),
    ],
)
def test_the_search_for_a_slider_knows_everyday_words(
    tmp_path: Path, word: str, label: str | None
) -> None:
    data = web_export.inputs().parameter_set
    sliders = {p.label: web_export.slider_entry(p, data) for p in data.parameters.values()}
    labels = [label for label, slider in sliders.items() if slider and slider["offered"]]
    script = """
import { readFileSync } from "node:fs";
import { fold, matches } from "./suchlogik.js";
const { labels, word, words } = JSON.parse(readFileSync(process.argv[2], "utf-8"));
console.log(JSON.stringify(labels.filter((label) => matches(fold(label), word, words))));
"""
    content = {"labels": labels, "word": word, "words": build.everyday_words("de")}
    found = run_script(tmp_path, script, content, ("suchlogik.js",))
    if label is None:
        assert found == []
    else:
        assert any(name.startswith(label) for name in found), found
    calculator = (JS_DIR / "rechner.js").read_text(encoding="utf-8")
    assert 'loadJson("gruppen")' in calculator and "matches(fold(" in calculator


def test_each_half_of_the_contribution_says_that_it_is_a_half(tmp_path: Path) -> None:
    """«Die Arbeitgebenden zahlen gleich viel dazu» stood on a slider that changes one half only.
    Whoever wanted half a percent more and set 4.6 there got half of the effect without a word."""
    employee, employer = "contribution_rate_employee", "contribution_rate_employer"
    cards = (JS_DIR / "karten.js").read_text(encoding="utf-8")
    [line] = [one for one in cards.splitlines() if one.startswith("export const PARTNERS")]
    assert json.loads(re.sub(r"(\w+):", r'"\1":', line.split("= ")[1].rstrip(";"))) == {
        employee: employer,
        employer: employee,
    }
    # Both cards are drawn when one of them changes, during a pull and after it.
    assert (JS_DIR / "rechner.js").read_text(encoding="utf-8").count("key === PARTNERS[id]") == 2
    texts = build.load_texts("de", True)
    for name in (employee, employer):
        assert "ändert nur den Satz" in texts[f"karte.heisst.{name}"]
        assert "{wert}" in texts[f"karte.partner.{name}"] and texts[f"karte.partner_knopf.{name}"]
    described = web_export.inputs().parameter_set[employee].description
    assert "zahlen gleich viel dazu" not in described

    def gain(values: dict[str, Any]) -> float:
        yearly = web_export.calculate("base", values)["yearly"]
        return yearly["contributions"][15]  # 2040

    reform = {"reform": {"value": 0.046, "start": 2030}}
    none, one, both = (
        gain(v) for v in ({}, {employee: reform}, {employee: reform, employer: reform})
    )
    assert (one - none) / (both - none) == pytest.approx(0.5, abs=0.02)
    # The same setting in another order of its parts is the same setting («zahlen gleich viel»).
    script = """
import { readFileSync } from "node:fs";
import { settingId } from "./einstellung.js";
readFileSync(process.argv[2]);
const [a, b] = [{ reform: { value: 0.046, start: 2030 } }, { reform: { start: 2030, value: 0.046, per_year: null } }];
console.log(JSON.stringify(settingId("", { wert: a }) === settingId("", { wert: b })));
"""
    assert run_script(tmp_path, script, {}, ("einstellung.js",)) is True


def test_the_page_says_how_much_of_a_result_comes_from_the_measured_start() -> None:
    """Fewer immigrants seemed to help the fund: 32.0 percent in 2040 instead of 29.8. Alone they
    lower it to 15.8; the own line starts at the measured 204,261 instead of 180,000."""
    given = {"immigration": {"support": 120000}}
    effects = web_export.effects("base", given)
    place = effects["years"].index(2040)
    alone = {lever["id"]: lever["level"][place] for lever in effects["levers"]}
    plain = effects["reference"]["level"][place]
    together = web_export.calculate("base", given)["yearly"]["fund_ratio"][place]
    assert alone["immigration"] < plain - 10 < plain + 10 < alone["immigration:measured_start"]
    assert together > plain
    text = build.load_texts("de", True)["rechner.start_anteil"]
    script = (JS_DIR / "rechner.js").read_text(encoding="utf-8")
    body = script.split("function startNotes()")[1].split("\n}\n")[0]
    [words] = re.findall(r"const words = \{(.+?)\};", body)
    named = {part.split(":")[0].strip() for part in re.split(r",(?![^(]*\))", words)}
    assert set(re.findall(r"\{(\w+)\}", text)) == named
    assert "measuredStart[id]" in body and "START_POINTS" in body
    assert "{wert}" in build.load_texts("de", True)["rechner.start_eigen"]


def test_a_fund_above_the_benchmark_of_the_law_says_so() -> None:
    texts = build.load_texts("de", True)
    assert "Richtwert im Gesetz" in texts["rechner.kachel_ueber_richtwert"]
    script = (JS_DIR / "rechner.js").read_text(encoding="utf-8")
    assert 'value > 100 ? "rechner.kachel_ueber_richtwert"' in script


WRITING = re.compile(r"\.(?:append|prepend|before|after|replaceChildren|replaceWith)\(")
OPEN, CLOSE = "([{", ")]}"


def written_parts(script: str, start: int) -> list[str]:
    """The arguments of the call whose bracket opens before ``start``, as text."""
    parts, begin, depth, quote, place = [], start, 1, "", start
    while depth:
        sign = script[place]
        if quote:
            place += sign == "\\"
            quote = "" if script[place] == quote else quote
        elif sign in "\"'`":
            quote = sign
        elif sign in OPEN:
            depth += 1
        elif sign in CLOSE:
            depth -= 1
        if (not quote and sign == "," and depth == 1) or not depth:
            parts.append(script[begin:place].strip())
            begin = place + 1
        place += 1
    return [part for part in parts if part]


def writes_null(script: str) -> list[str]:
    """Parts a script gives to ``append()`` and the like that can be ``null``."""
    return [
        part
        for match in WRITING.finditer(script)
        for part in written_parts(script, match.end())
        if re.search(r"(?::|\?\?)\s*null$", part)
    ]


def test_no_script_writes_the_word_null_into_the_page() -> None:
    """``append(null)`` writes «null»: between the groups of the search on every page and on the
    page «Annahmen». Only ``el()`` leaves out what is ``null``."""
    assert writes_null('host.append(a, b ? el("p", {}, "x, y") : null, c);') == [
        'b ? el("p", {}, "x, y") : null'
    ]
    assert writes_null('host.append(el("p", {}, b ? c : null), d ? e : "");') == []
    found = {
        path.name: parts
        for path in sorted(JS_DIR.glob("*.js"))
        if (parts := writes_null(path.read_text(encoding="utf-8")))
    }
    assert found == {}
