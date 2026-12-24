"""The series people may put into charts of their own (``web/fakten/eigene.yaml``).

* Every series a chart shows has a name that says enough beside series of other charts.
* Francs of different years are different units, so no two of them share an axis.
* What the workshop offers matches the files it loads the values from.
"""

from __future__ import annotations

import importlib
import json
import re
import sys
from pathlib import Path
from typing import Any

import pytest

from ahv_model import paths
from ahv_model.yaml_io import read_yaml

WEB = paths.REPO_ROOT / "web"
if str(WEB / "fakten") not in sys.path:
    sys.path.insert(0, str(WEB / "fakten"))

# ``web/fakten`` is a folder of scripts, no package.
eigene: Any = importlib.import_module("fakten_eigene")
CHARTS: dict[str, Any] = importlib.import_module("fakten_daten").load_facts()
OWN = eigene.load_own()
SHOWN = {(name, key) for name, chart in CHARTS.items() for key, _ in chart.shown()}


@pytest.fixture
def names(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Any:
    """Writes the file with one change and returns what the build complains about."""

    def change(old: str, new: str) -> list[str]:
        text = eigene.OWN_FILE.read_text(encoding="utf-8")
        assert text.count(old) == 1, old
        path = tmp_path / "eigene.yaml"
        path.write_text(text.replace(old, new), encoding="utf-8")
        monkeypatch.setattr(eigene, "OWN_FILE", path)
        eigene.load_own.cache_clear()
        return eigene.own_problems(CHARTS)

    yield change
    eigene.load_own.cache_clear()


def test_every_shown_series_has_a_name_and_every_name_a_series() -> None:
    assert eigene.own_problems(CHARTS) == []
    named = {(name, key) for name, keys in OWN.series.items() for key in keys}
    assert named == {(name, key) for name, key in SHOWN if name not in OWN.never}


def test_the_build_stops_when_a_name_is_missing_or_too_many(names: Any) -> None:
    assert names("    ziffer: {name: Kinder je Frau}\n", "") == [
        "eigene.yaml: kinder-je-frau/ziffer: der Name für eigene Grafiken fehlt"
    ]


def test_the_build_stops_for_a_series_nobody_shows(names: Any) -> None:
    line = "    ziffer: {name: Kinder je Frau}\n"
    assert names(line, line + "    erfunden: {name: Erfunden}\n") == [
        "eigene.yaml: kinder-je-frau/erfunden: diese Reihe zeigt niemand"
    ]


def test_francs_must_say_of_which_year(names: Any) -> None:
    old = "short: AHV-Ausgaben, axis: Milliarden Franken von damals}"
    assert names(old, "short: AHV-Ausgaben}") == [
        "eigene.yaml: einnahmen-und-ausgaben/aus: «axis» sagt nicht, zu welchen Preisen"
    ]


def test_an_axis_holds_one_unit_only() -> None:
    units: dict[str, set[str]] = {}
    for name, keys in OWN.series.items():
        for key, one in keys.items():
            unit = CHARTS[name].series[key].text.unit
            units.setdefault(one.axis or unit, set()).add(unit)
    for size in OWN.model.values():
        units.setdefault(size.axis or size.unit, set()).add(size.unit)
    assert {axis: found for axis, found in units.items() if len(found) > 1} == {}


def test_names_differ_unless_the_numbers_are_the_same() -> None:
    """Two charts may show the same series. Then the name is the same, and so is every number."""
    seen: dict[str, dict[float, float]] = {}
    for name, keys in OWN.series.items():
        for key, one in keys.items():
            values = dict(CHARTS[name].series[key].values)
            if one.name in seen:
                shared = seen[one.name].keys() & values.keys()
                assert shared
                for year in shared:
                    assert values[year] == pytest.approx(seen[one.name][year]), one.name
            seen.setdefault(one.name, values)


def test_scenarios_of_offices_name_the_office() -> None:
    for name, keys in OWN.series.items():
        for key, one in keys.items():
            series = CHARTS[name].series[key]
            last = max(series.values)
            if (series.measured_to or 0) < last:
                words = r"BFS|BSV|OpenAHV|Jährige|Wirkung|13\. Altersrente"
                assert re.search(words, one.name), (name, key, one.name)


def test_what_the_model_offers_are_columns_of_the_website() -> None:
    from ahv_model.web_export import QUANTITIES

    known = {quantity.column: quantity for quantity in QUANTITIES}
    for key, size in OWN.model.items():
        assert size.column in known, key
        # Francs always in prices of 2025, otherwise inflation alone would make every line rise.
        assert ("Franken" in size.unit) == size.column.endswith("_2025_prices"), key
    assert OWN.model["fund_months"].times == pytest.approx(12 / 100)


def offered() -> dict[str, Any]:
    return eigene.offered(CHARTS, {chart.fact.group: "Thema" for chart in CHARTS.values()})


def test_the_list_for_the_workshop() -> None:
    listed = offered()
    json.dumps(listed)
    found = {(fact["name"], one["id"]): one for fact in listed["facts"] for one in fact["series"]}
    assert found.keys() == {(n, k) for n, k in SHOWN if n not in OWN.never}
    for (name, key), one in found.items():
        years = list(CHARTS[name].series[key].values)
        assert one["from"] <= years[0] + 1 and one["to"] >= int(years[-1]), (name, key)
        assert one["from"] < one["to"]
        assert len(one["alone_short"]) <= 26
    assert not {fact["name"] for fact in listed["facts"] if fact["series"]} & set(OWN.never)


def test_only_offered_series_carry_the_fields_the_workshop_reads() -> None:
    chart = CHARTS[OWN.never[0]]
    assert eigene.own_name(chart, chart.shown()[0][0]) == {}
    line = CHARTS["kinder-je-frau"]
    assert eigene.own_name(line, "ziffer") == {
        "alone": "Kinder je Frau",
        "alone_short": "",
        "axis": "Kinder",
    }


TEXTS = WEB / "texts" / "de" / "plattform"


@pytest.mark.parametrize("name", ["werkstatt", "grafiken"])
def test_sentences_are_plain(name: str) -> None:
    for key, text in read_yaml(TEXTS / f"{name}.yaml").items():
        assert not re.search(r"[–—;ß]", text), key


def test_every_sentence_of_the_workshop_is_used() -> None:
    folder = WEB / "static" / "js" / "plattform"
    files = [*(folder / "grafiken").glob("*.js"), *(folder / "arbeitsplatz").glob("*.js")]
    code = "\n".join(path.read_text(encoding="utf-8") for path in files)
    for key in read_yaml(TEXTS / "werkstatt.yaml"):
        plain = re.sub(r"^(?:chart|deck)\.", "", key)
        group, _, last = plain.rpartition(".")
        assert f'"{plain}"' in code or f"`{group}.${{" in code, f"{key} ({last})"
