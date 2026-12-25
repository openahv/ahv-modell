"""Which change behind a published chart makes the team compute it again, and which does not."""

from __future__ import annotations

import importlib.util
import json
import re
import sys
import zipfile
from copy import deepcopy
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest

from ahv_model import paths

WEB = paths.REPO_ROOT / "web"


def loaded(name: str, path: Path) -> ModuleType:
    """``web/`` is a folder of scripts and no package."""
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


pruefwert = loaded("fakten_pruefwert", WEB / "fakten" / "fakten_pruefwert.py")
plattform = loaded("web_plattform_pruefwert", WEB / "plattform.py")

CHARTS = {
    "fonds": {
        "s1": {
            "id": "stand",
            "x": [2024, 2025],
            "y": [50.1, None],
            "unit": "Milliarden",
            "decimals": 1,
            "kind": "fact",
            "measured_to": 2025,
            "label": "Stand des Fonds",
            "alone": "AHV-Fonds, Ende Jahr",
            "alone_short": "AHV-Fonds",
            "axis": "Milliarden",
            "sources": ["Beispielamt, Tabelle 1."],
            "as_of": "3.12.2026",
            "guide": {"y": 50, "text": "Eine Jahresausgabe"},
            "breaks": [{"from": 2024, "to": 2025, "kind": "law", "short": "neues Recht"}],
        }
    }
}
MODEL = [
    {"id": "months", "column": "fund_ratio", "times": 0.12, "unit": "Monate", "axis": "Monate"}
]


def value_with(change: dict[str, Any]) -> str:
    charts = deepcopy(CHARTS)
    charts["fonds"]["s1"] |= change
    return pruefwert.fingerprint(charts, MODEL)


NOW = pruefwert.fingerprint(CHARTS, MODEL)


@pytest.mark.parametrize(
    "change",
    [
        {"y": [50.2, None]},
        {"y": [50.1, 0]},
        {"x": [2023, 2025]},
        {"unit": "Millionen"},
        {"label": "Stand Ende Jahr"},
        {"alone": "AHV-Fonds"},
        {"measured_to": 2024},
        {"guide": {"y": 60, "text": "Eine Jahresausgabe"}},
        {"breaks": [{"from": 2023, "to": 2025, "kind": "law", "short": "neues Recht"}]},
        {"breaks": []},
    ],
)
def test_a_new_number_year_unit_or_name_counts(change: dict[str, Any]) -> None:
    assert value_with(change) != NOW


@pytest.mark.parametrize(
    "change",
    [
        {"sources": ["Beispielamt, Tabelle 1, neue Adresse."]},
        {"as_of": "3.1.2027"},
        {"guide": {"y": 50, "text": "Die Ausgaben eines Jahres"}},
        {"breaks": [{"from": 2024, "to": 2025, "kind": "law", "short": "anderes Recht"}]},
    ],
)
def test_a_new_sentence_or_day_does_not_count(change: dict[str, Any]) -> None:
    assert value_with(change) == NOW


def test_the_order_does_not_count_but_a_chart_more_does() -> None:
    turned = {"fonds": {"s1": dict(reversed(CHARTS["fonds"]["s1"].items()))}}
    assert pruefwert.fingerprint(turned, MODEL) == NOW
    assert pruefwert.fingerprint({**CHARTS, "neu": {}}, MODEL) != NOW


def test_how_a_column_of_the_model_becomes_a_series_counts() -> None:
    """The model stays the same, and still every number of the chart is another."""
    assert pruefwert.fingerprint(CHARTS, [{**MODEL[0], "times": 12}]) != NOW
    assert pruefwert.fingerprint(CHARTS, [{**MODEL[0], "axis": "Monatsausgaben"}]) == NOW


@pytest.fixture
def dist(tmp_path: Path) -> Path:
    """The files of a build that ``write_model`` reads."""
    for folder in ("daten/fakten", "daten/plattform", "modell"):
        (tmp_path / folder).mkdir(parents=True)
    write(tmp_path / "daten/stand.json", {"version": "2.0.0", "commit": "a" * 40})
    write(tmp_path / "daten/laeufe.json", {"model": {"base_year": 2025}})
    write(tmp_path / "daten/fakten/pruefwert.json", {"fingerprint": NOW})
    pack(tmp_path, "vat: 1.5\n")
    return tmp_path


def write(path: Path, content: object) -> None:
    path.write_text(json.dumps(content), encoding="utf-8")


def pack(dist: Path, parameters: str) -> None:
    with zipfile.ZipFile(dist / plattform.MODEL_BUNDLE, "w") as archive:
        archive.writestr("parameters/base.yaml", parameters)


def models_of(dist: Path) -> tuple[dict[str, str], dict[str, str]]:
    """Build both files again: the model for proposals and the one for charts and talks."""
    plattform.write_model(dist)
    folder = dist / "daten" / "plattform"
    names = ("modell.json", "modell-grafiken.json")
    first, second = (json.loads((folder / name).read_text(encoding="utf-8")) for name in names)
    return first, second


def test_new_series_change_charts_and_never_a_proposal(dist: Path) -> None:
    proposals, charts = models_of(dist)
    assert re.fullmatch("[0-9a-f]{64}", charts["fingerprint"])
    assert charts["fingerprint"] != proposals["fingerprint"]
    assert {**charts, "fingerprint": ""} == {**proposals, "fingerprint": ""}
    write(dist / "daten/fakten/pruefwert.json", {"fingerprint": value_with({"y": [50.2, None]})})
    after, changed = models_of(dist)
    assert after == proposals
    assert changed["fingerprint"] != charts["fingerprint"]


def test_a_new_model_changes_both(dist: Path) -> None:
    before = models_of(dist)
    pack(dist, "vat: 2.0\n")
    assert [
        old["fingerprint"] == new["fingerprint"]
        for old, new in zip(before, models_of(dist), strict=True)
    ] == [False, False]


def test_charts_without_their_fingerprint_stop_the_build(dist: Path) -> None:
    """Otherwise people's charts would keep old numbers, and nobody would notice."""
    (dist / "daten/fakten/pruefwert.json").unlink()
    with pytest.raises(plattform.PlatformError, match=r"pruefwert\.json fehlt"):
        plattform.write_model(dist)


def test_a_site_without_charts_builds_too(dist: Path) -> None:
    (dist / "daten/fakten/pruefwert.json").unlink()
    (dist / "daten/fakten").rmdir()
    _, charts = models_of(dist)
    assert re.fullmatch("[0-9a-f]{64}", charts["fingerprint"])
