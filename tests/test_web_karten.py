"""What a card of the calculator says about a law, and how somebody finds a card.

Some laws have a value that changes over the years: The minimum pension rises in 2027, the supplement
of the transition generation comes and goes. One number for all years was wrong there. The search for
a slider knows the everyday words of the search of the whole website. Both run with node, as in
``test_web_ux.py``; without node these tests are skipped.
"""

from __future__ import annotations

import json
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
