"""The address of the calculator: which settings a link carries and what is no setting.

``web/static/js/einstellung.js`` reads the part of the address after «#». A link may name a slider
the website no longer offers (Entscheid Q-2.10, point 7) or a value outside its range; the page
leaves it out and says so. A jump mark on the page or the card of a slider is no setting, so
following one keeps the settings. The logic runs with node, as in ``tests/test_web_ux.py``.
"""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest

from ahv_model import paths, web_export

LOGIC = paths.REPO_ROOT / "web" / "static" / "js" / "einstellung.js"

SCRIPT = """
import { readFileSync } from "node:fs";
const { isTarget, readSettings, writeSettings } = await import(process.argv[2]);
const { annahmen, hashes } = JSON.parse(readFileSync(process.argv[3], "utf-8"));
const answer = hashes.map((hash) => {
  const read = readSettings(annahmen, ["base", "low", "high"], hash);
  return { target: isTarget(hash), ...read, again: writeSettings(read.scenario, read.values, "1") };
});
console.log(JSON.stringify(answer));
"""


def read(tmp_path: Path, hashes: list[str]) -> list[dict[str, Any]]:
    """What the page reads from each address (skipped without node)."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    data = web_export.inputs().parameter_set
    parameters = {
        key: {"slider": web_export.slider_entry(p, data)} for key, p in data.parameters.items()
    }
    script, content = tmp_path / "read.mjs", tmp_path / "input.json"
    logic = tmp_path / "einstellung.mjs"  # node takes the ending as the sign of a module
    shutil.copyfile(LOGIC, logic)
    script.write_text(SCRIPT, encoding="utf-8")
    content.write_text(
        json.dumps({"annahmen": {"parameters": parameters}, "hashes": hashes}), encoding="utf-8"
    )
    done = subprocess.run(
        [node, str(script), logic.as_uri(), str(content)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return json.loads(done.stdout)


def test_a_link_names_the_settings_the_calculator_leaves_out(tmp_path: Path) -> None:
    """Outside the range, no longer offered, unknown to the model, unreadable; the period and the
    scenario are no settings."""
    good, dropped = read(
        tmp_path,
        [
            "#s=low&vat_ahv_standard_rate_points=2.4&immigration=120000&von=2025&bis=2130&bsv=1",
            "#vat_ahv_standard_rate_points=9&pension_index=240&birth_capital_return_difference=0.01"
            "&reference_age_men=abc&inflation=0.02",
        ],
    )
    assert good["scenario"] == "low"
    assert good["values"] == {
        "vat_ahv_standard_rate_points": 2.4,
        "immigration": {"support": 120000},
    }
    assert good["dropped"] == []
    assert dropped["values"] == {"inflation": {"support": 0.02}}
    assert dropped["dropped"] == [
        "vat_ahv_standard_rate_points",
        "pension_index",
        "birth_capital_return_difference",
        "reference_age_men",
    ]


def test_a_link_gives_back_the_settings_it_was_written_from(tmp_path: Path) -> None:
    reform = '{"reform":{"value":67,"start":2030,"per_year":0.25}}'
    near = '{"support":1.6,"near":{"year":2032,"level":1.3},"from_measured":false}'
    first = read(tmp_path, [f"#s=high&reference_age_men={reform}&total_fertility_rate={near}"])[0]
    assert first["values"]["reference_age_men"] == json.loads(reform)
    assert first["values"]["total_fertility_rate"] == json.loads(near)
    again = read(tmp_path, [f"#{first['again']}"])[0]
    assert (again["scenario"], again["values"]) == (first["scenario"], first["values"])


def test_a_jump_mark_or_the_card_of_a_slider_is_no_setting(tmp_path: Path) -> None:
    targets = ["#inhalt", "#alle", "#regler=immigration"]
    settings = ["", "#s=low", "#immigration=120000", "#von=2025&bis=2130", "#regler=a_b&s=low"]
    answers = read(tmp_path, [*targets, *settings])
    assert [answer["target"] for answer in answers] == [True] * 3 + [False] * 5
