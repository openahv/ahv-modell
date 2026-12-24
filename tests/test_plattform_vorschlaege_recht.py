"""The way into law and the calibration in the build of the website (``web/recht/``).

The build must stop when a lever has no way into law. And a browser that computes wrong must not
slip through because a setting of the calibration does nothing.
"""

from __future__ import annotations

import copy
import importlib.util
import json
import math
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest

from ahv_model import paths, web_export, web_result
from ahv_model.model import run
from ahv_model.yaml_io import read_yaml

RECHT_DIR = paths.REPO_ROOT / "web" / "recht"
RULES: dict[str, Any] = read_yaml(RECHT_DIR / "huerden.yaml")
CASES: list[dict[str, Any]] = read_yaml(RECHT_DIR / "eichung.yaml")["cases"]


def load_script() -> Any:
    """``web/recht/bauen.py`` as a module (``web/`` is a folder of scripts, no package)."""
    spec = importlib.util.spec_from_file_location("web_recht_bauen", RECHT_DIR / "bauen.py")
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["web_recht_bauen"] = module
    spec.loader.exec_module(module)
    return module


bauen = load_script()


# --- the ways into law ---------------------------------------------------------------------------


def test_every_value_of_every_lever_of_the_law_has_a_way() -> None:
    assert bauen.rule_problems(RULES) == []
    assert set(RULES["regler"]) == set(web_result.lever_ids())


Broken = Callable[[dict[str, Any]], object]
WAY = {"stufe": "gesetz", "artikel": "Art. 1 AHVG"}


@pytest.mark.parametrize(
    ("change", "said"),
    [
        (lambda r: r["regler"].pop("minimum_pension"), "minimum_pension: der Weg ins Recht fehlt"),
        (lambda r: r["regler"].update(inflation={"wege": [WAY]}), "inflation: kein Regler"),
        (lambda r: r["regler"]["minimum_pension"].update(wege=[]), "braucht genau eine Grenze"),
        (
            lambda r: r["regler"]["minimum_pension"].update(wege=[{**WAY, "bis": 1300}]),
            "minimum_pension: jeder Weg ausser dem letzten",
        ),
        (
            lambda r: r["regler"]["minimum_pension"].update(wege=[WAY, WAY]),
            "minimum_pension: jeder Weg ausser dem letzten",
        ),
        (
            lambda r: r["regler"]["minimum_pension"].update(
                wege=[{**WAY, "bis": 1300}, {**WAY, "unter": 1300}, WAY]
            ),
            "minimum_pension: die Grenzen steigen nicht",
        ),
        (
            lambda r: r["regler"]["pensioner_allowance"]["wege"][0]["bis"].update(groesse="rente"),
            "pensioner_allowance: eine Grenze ist eine Zahl oder",
        ),
        (
            lambda r: r["regler"]["pensioner_allowance"]["wege"][0]["bis"].pop("mal"),
            "pensioner_allowance: eine Grenze ist eine Zahl oder",
        ),
        (
            lambda r: r["regler"]["minimum_pension"].update(wege=[{"stufe": "gesetz"}]),
            "minimum_pension: ein Weg braucht",
        ),
        (
            lambda r: r["regler"]["minimum_pension"].update(wege=[{**WAY, "stufe": "gesez"}]),
            "minimum_pension: ein Weg braucht",
        ),
        (
            lambda r: r["zusammen"][0].update(wenn_verschieden=["minimum_pension", "tippfehler"]),
            "sind nicht zwei Regler",
        ),
        (lambda r: r["zusammen"][0].pop("artikel"), "zusammen: eine Regel braucht"),
    ],
)
def test_a_mistake_in_the_ways_stops_the_build(
    change: Broken, said: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    broken = copy.deepcopy(RULES)
    change(broken)
    monkeypatch.setattr(bauen, "read_yaml", lambda _path: broken)
    with pytest.raises(bauen.LawError, match=said):
        bauen.load_rules()
    with pytest.raises(bauen.LawError):
        bauen.build(tmp_path)


# --- what the build writes -----------------------------------------------------------------------


def test_the_build_writes_ways_calibration_and_code(tmp_path: Path) -> None:
    bauen.build(tmp_path, {})
    folder = tmp_path / "daten" / "recht"
    names = [
        "eichung.json",
        "huerden.json",
        "referenz.json",
        "regler.json",
        "teilen-vorschlag.png",
        "web_result.py",
    ]
    assert sorted(path.name for path in folder.iterdir()) == names
    assert (folder / "web_result.py").read_bytes() == Path(web_result.__file__).read_bytes()
    known = json.loads((folder / "eichung.json").read_text(encoding="utf-8"))
    assert known == {"cases": CASES, "numbers": web_result.calibration(CASES)}
    assert all(math.isfinite(number) for number in known["numbers"])
    law = json.loads((folder / "referenz.json").read_text(encoding="utf-8"))["card"]
    fund = run(web_export.resolved_settings("base", {})).yearly["fund_ratio"]
    for year in (2050, 2070):
        assert law["fund_months"][str(year)] == pytest.approx(fund.loc[year] * 0.12, rel=1e-12)
    assert law["measures"] == law["legal_path"] == []
    ways = json.loads((folder / "huerden.json").read_text(encoding="utf-8"))
    assert "pruefen" not in json.dumps(ways), "eine Frage an die Fachperson steht auf der Seite"
    assert {lever: entry["wege"] for lever, entry in ways["regler"].items()} == {
        lever: entry["wege"] for lever, entry in RULES["regler"].items()
    }


def test_the_levers_have_the_ranges_the_model_checks() -> None:
    """The server refuses what the model would refuse, and nothing the calculator can set."""
    known = bauen.levers()
    given = web_export.inputs().parameter_set
    laws = {name: web_export.resolved_settings(name, {}) for name in web_export.OFFICIAL}
    export = {
        one.id: web_export.parameter_entry(one, given, laws) for one in given.parameters.values()
    }
    offered = {
        name: entry for name, entry in export.items() if (entry["slider"] or {}).get("offered")
    }
    assert set(known["levers"]) == set(offered)
    for name, lever in known["levers"].items():
        slider = offered[name]["slider"]
        assert lever["range"] == [slider["min"], slider["max"]], name
        assert (lever["label"], lever["unit"]) == (offered[name]["label"], offered[name]["unit"])
        assert lever["measure"] == web_result.is_measure(name)
        base = offered[name]["values"]["base"]
        assert lever["today"] == (None if isinstance(base, list) else base), name
    assert known["levers"]["reference_age_men"]["today"] == 65
    assert known["levers"]["birth_capital_financed_by_ahv"]["choices"][1] == "AHV"
    assert {name for name, one in known["assumptions"].items() if one["names"]} == set(
        web_export.inputs().assumptions.assumptions
    )


def test_a_setting_the_model_refuses_stops_the_build(tmp_path: Path) -> None:
    file = tmp_path / "eichung.yaml"
    file.write_text(
        "cases:\n  - scenario: base\n    values: {gibt_es_nicht: 1}\n", encoding="utf-8"
    )
    with pytest.raises(bauen.LawError, match=r"eichung\.yaml"):
        bauen.calibration(file)


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["scenario"])
def test_every_setting_of_the_calibration_changes_its_numbers(case: dict[str, Any]) -> None:
    """A setting without an effect would check nothing in the browser."""
    whole = web_result.calibration([case])
    for name in case["values"]:
        rest = {other: value for other, value in case["values"].items() if other != name}
        numbers = web_result.calibration([{**case, "values": rest}])
        gaps = [abs(a - b) / max(1, abs(b)) for a, b in zip(numbers, whole, strict=True)]
        assert max(gaps) > 1e-6, name
