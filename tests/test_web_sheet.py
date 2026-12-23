"""The sheet «Womit das Modell rechnet» and the pace of the cards (Entscheid G-3.6, Q-2.12, Q-2.14).

The page of the website and its CSV file are written from one structure
(:func:`ahv_model.web_sheet.assumption_sheet`). The tests show that every parameter appears exactly
once, that every value equals the resolved parameter or the run of the model, and that the CSV file
and the structure of the page say the same.
"""

from __future__ import annotations

import csv
import importlib.util
import io
import re
import sys
from functools import cache
from typing import Any

import pytest

from ahv_model import paths, web_export, web_sheet
from ahv_model.parameters import BASE, resolve


@cache
def build_module() -> Any:
    """``web/build.py`` (not a package) under a name of its own."""
    spec = importlib.util.spec_from_file_location(
        "web_build_sheet", paths.REPO_ROOT / "web" / "build.py"
    )
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["web_build_sheet"] = module
    spec.loader.exec_module(module)
    return module


@cache
def site_data() -> dict[str, Any]:
    return web_export.site_data()


@cache
def sheet() -> dict[str, Any]:
    data = site_data()
    return web_sheet.assumption_sheet(data, build_module().parameter_sections(data["parameters"]))


def test_every_parameter_stands_exactly_once_in_part_four() -> None:
    ids = [row["id"] for row in sheet()["all"]]
    assert sorted(ids) == sorted(site_data()["parameters"])
    assert len(ids) == len(set(ids))


def test_every_value_of_part_four_is_the_resolved_parameter() -> None:
    inputs = web_export.inputs()
    resolved = resolve(inputs.parameter_set, BASE, inputs.tables)
    years = [int(year) for year in resolved.years]
    parameters = site_data()["parameters"]
    for row in sheet()["all"]:
        if parameters[row["id"]]["continued_by"]:
            continue  # an official series and its continuation are one course (tested below)
        values = resolved.values[row["id"]]
        for year in web_sheet.SAMPLE_YEARS:
            expected = float(values[years.index(year)])
            shown = row["values"][str(year)]
            # A start value of the base year has no value afterwards: the export writes None for NaN.
            assert (shown is None and expected != expected) or shown == expected, (row["id"], year)


def test_a_series_and_its_continuation_are_one_course_with_the_change_at_the_horizon() -> None:
    parameters = site_data()["parameters"]
    years = site_data()["model"]["years"]
    for row in sheet()["all"]:
        entry = parameters[row["id"]]
        if not entry["continued_by"]:
            continue
        follow = parameters[entry["continued_by"]]
        for year in web_sheet.SAMPLE_YEARS:
            source = follow if year > entry["horizon"] else entry
            values = source["values"]["base"]
            expected = values[years.index(year)] if isinstance(values, list) else values
            assert row["values"][str(year)] == expected, (row["id"], year)


def test_the_key_assumptions_that_are_cards_carry_the_values_of_the_run() -> None:
    run = site_data()["runs"]["base"]["cards"]
    years = site_data()["model"]["years"]
    for row in sheet()["key"]:
        if row["type"] != "development":
            continue
        for year in web_sheet.SAMPLE_YEARS:
            assert row["values"][str(year)] == run[row["id"]]["values"][years.index(year)]


def test_part_three_values_are_those_of_the_run_not_assumptions() -> None:
    yearly = site_data()["runs"]["base"]["yearly"]
    years = site_data()["model"]["years"]
    for row in sheet()["derived"]:
        assert row["id"] in site_data()["quantities"]
        for year in web_sheet.SAMPLE_YEARS:
            assert row["values"][str(year)] == yearly[row["id"]][years.index(year)]


def test_part_two_names_only_official_values_with_a_source_location() -> None:
    parameters = site_data()["parameters"]
    for row in sheet()["law"]:
        assert parameters[row["id"]]["kind"] == "official"
        assert row["source"]["publisher"] and row["source"]["at"]


def test_the_source_beside_a_value_states_this_value_not_one_of_the_past() -> None:
    """The sources of a parameter with values since 2015 go by year. The sheet showed the first:
    «4,2 Prozent, gültig 2015 bis 2019» beside 4,35 percent (finding LU-9 of December 2026)."""
    rows = {row["id"]: row for row in sheet()["all"]}
    stated = {
        "contribution_rate_employee": "4,35 Prozent, geltende Fassung",
        "contribution_rate_employer": "4,35 Prozent, geltende Fassung",
        "federal_contribution_rate": "20,2 Prozent, geltende Fassung",
        "vat_ahv_standard_rate_points": "1,4 proportionale Prozentpunkte",
        "vat_demography_point_ahv_share": "der gesamte Ertrag geht an die AHV",
        "minimum_pension": "1260 Franken, geltende Fassung",
        "pension_index": "229,1 Punkte, geltende Fassung",
        "iv_debt_interest": "2,1 Prozent",
    }
    for name, words in stated.items():
        assert words in rows[name]["source"]["at"], (name, rows[name]["source"]["at"])
    for part in ("key", "law", "all"):
        for row in sheet()[part]:
            location = row["source"]["at"] or ""
            assert not re.search(r"gültig (bis|2015)", location), (row["id"], location)


def test_a_measured_series_with_an_official_continuation_names_both_sources() -> None:
    """Wages and prices: measured by the BFS up to the base year, then assumptions of the BSV."""
    both = [row for row in sheet()["all"] if row["source"]["then"]]
    assert {row["id"] for row in both} == {"real_wage_growth", "inflation"}
    for row in both:
        measured, then = row["source"], row["source"]["then"]
        assert "BFS" in measured["publisher"] and "BSV" in then["publisher"]
        assert "2015 bis 2025" in measured["at"] and "«2026» bis «2040»" in then["at"]
        assert then["from"] == 2026


@pytest.mark.parametrize(
    ("location", "value", "found"),
    [
        ("Art. 5 Abs. 1, S. 6 (4,35 Prozent, geltende Fassung)", 4.35, True),
        ("Art. 5 Abs. 1, S. 5 (4,2 Prozent, gültig 2015 bis 2019)", 4.35, False),
        ("S. 3 (derzeit 1,4 Prozentpunkte)", 1.4, True),
        ("S. 3 (derzeit 1,45 Prozentpunkte)", 1.4, False),
        ("Art. 3 (1260 Franken ab 1.1.2025)", 1260.0, True),
        ("Art. 3 (11260 Franken)", 1260.0, False),
        ("Art. 4 (229,1 Punkte)", 229.0, False),
        (None, 1.0, False),
    ],
)
def test_a_location_states_a_number(location: str | None, value: float, found: bool) -> None:
    assert web_sheet.states(location, value) == found


def test_the_csv_file_and_the_structure_of_the_page_say_the_same() -> None:
    table = list(csv.DictReader(io.StringIO(web_sheet.sheet_csv(sheet()))))
    assert [line["id"] for line in table] == [row["id"] for row in sheet()["all"]]
    for line, row in zip(table, sheet()["all"], strict=True):
        assert line["type"] == row["type"]
        assert line["set_by"] == (row["set_by"] or "")
        for year in web_sheet.SAMPLE_YEARS:
            value = row["values"][str(year)]
            assert line[f"value_{year}"] == ("" if value is None else repr(value))
        assert line["decisions"] == " ".join(row["decisions"])
        assert line["location"].startswith(row["source"]["at"] or "")
        then = row["source"]["then"]
        assert then is None or line["location"].endswith(f"; {then['at']}")


def test_the_bsv_rows_call_an_adopted_assumption_equal_and_give_the_gap_of_the_others() -> None:
    rows = sheet()["bsv"]
    assert {row["id"] for row in rows} == set(web_sheet.BSV_PARAMETERS.values())
    for row in rows:
        assert row["same"] == (row["largest_gap_points"] <= web_sheet.BSV_TOLERANCE)
        assert (row["from"], row["to"]) == (2026, 2040)


def test_the_pace_of_a_card_is_the_slope_of_its_first_segment_and_turns_back_into_the_support() -> (
    None
):
    """With the start on the path of the scenario its own pace gives its own support point."""
    result = web_export.calculate(BASE, {})["cards"]
    for card in web_export.CARDS:
        per_year = result[card]["pace"][0]["per_year"]
        support = web_export.pace_support(BASE, card, per_year, {"from_measured": False})
        horizon = web_export.card_points(web_export.inputs().parameter_set)[card][1]
        years = site_data()["model"]["years"]
        assert support == pytest.approx(result[card]["values"][years.index(horizon)], rel=1e-9)


@pytest.mark.parametrize(
    ("card", "per_year"),
    [
        ("total_fertility_rate", -0.005),
        ("immigration", -1000.0),
        ("emigration", 500.0),
        ("life_expectancy_at_birth_men", 0.08),
    ],
)
@pytest.mark.parametrize("form", ["default", "official_start", "near"])
def test_the_pace_a_reader_types_is_the_pace_of_the_line(
    card: str, per_year: float, form: str
) -> None:
    """The line starts at the measured value (1.28 children, not 1.40) or passes through a near
    point; the typed pace is that of this line, not of the path of the scenario."""
    official = web_export.calculate(BASE, {})["cards"][card]["values"][5]
    setting = {
        "default": None,
        "official_start": {"from_measured": False},
        "near": {"near": {"year": 2030, "level": official}},
    }[form]
    support = web_export.pace_support(BASE, card, per_year, setting)
    own = web_export.calculate(BASE, {card: {**(setting or {}), "support": support}})
    assert own["cards"][card]["pace"][0]["per_year"] == pytest.approx(per_year, rel=1e-6)


def test_a_flow_has_no_pace_from_the_base_year_but_from_its_first_value() -> None:
    result = web_export.calculate(BASE, {})["cards"]["immigration"]["pace"][0]
    assert result["from"] == site_data()["model"]["base_year"] + 1
    assert result["per_year"] is not None


def test_every_card_has_a_display_of_its_pace_and_the_json_request_is_answered() -> None:
    cards = site_data()["cards"]
    assert set(cards) == set(web_export.CARDS)
    assert all(cards[card]["pace_display"]["factor"] for card in cards)
    answer = web_export.pace_support_json('{"based_on":"base","card":"emigration","per_year":100}')
    assert '"ok":true' in answer
    assert '"ok":false' in web_export.pace_support_json(
        '{"based_on":"base","card":"nope","per_year":1}'
    )
    assert '"ok":false' in web_export.pace_support_json("not json")


def test_the_mean_of_a_rate_to_its_horizon_is_the_mean_of_its_years() -> None:
    parameters = site_data()["parameters"]
    years = site_data()["model"]["years"]
    entry = parameters["inflation"]
    values = entry["values"]["base"]
    inside = [values[i] for i, year in enumerate(years) if years[0] < year <= entry["horizon"]]
    assert entry["mean_to_horizon"] == pytest.approx(sum(inside) / len(inside))
    assert parameters["reference_age_men"]["mean_to_horizon"] is None
