"""Several support points of a development and several stages of a reform (Entscheide Q-2.12,
point 7, and Q-2.13, point 7), and the small statistic on the cards of the calculator."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pytest

from ahv_model import stochastic, web_export, web_statistics
from ahv_model.developments import reform_path, staged_reform_path
from ahv_model.model import run
from ahv_model.parameters import (
    Override,
    Reform,
    ReformStage,
    Scenario,
    SourceRef,
    load_scenario,
    scenario_problems,
)

TFR = "total_fertility_rate"
AFTER = "total_fertility_rate_after_2055"
MEN = "reference_age_men"
BASE_YEAR = 2025
TWO_STAGES = {
    "reform": {
        "value": 66,
        "start": 2030,
        "per_year": 0.25,
        "then": [{"value": 67, "start": 2036, "per_year": None}],
    }
}


def problems(values: dict[str, Any]) -> list[str]:
    found = web_export.slider_problems(web_export.inputs().parameter_set, "base", values)
    return [problem["code"] for problem in found]


def births(values: dict[str, Any]) -> dict[int, float]:
    """The birth rate the model computes with, by year."""
    resolved = web_export.resolved_settings("base", values)
    return dict(zip(map(int, resolved.years), map(float, resolved[TFR]), strict=True))


# --------------------------------------------------------------------------------------
# Stages of a reform
# --------------------------------------------------------------------------------------


def test_every_stage_starts_from_the_value_reached_the_year_before() -> None:
    """65 until 2029, three months a year to 66 (2033), at once 67 in 2036."""
    path = web_export.calculate("base", {MEN: TWO_STAGES})["laws"][MEN]
    by_year = {BASE_YEAR + place: value for place, value in enumerate(path)}
    assert [by_year[year] for year in (2029, 2030, 2031, 2033, 2035, 2036, 2130)] == [
        65.0,
        65.25,
        65.5,
        66.0,
        66.0,
        67.0,
        67.0,
    ]


def test_a_stage_that_starts_in_the_middle_of_a_transition_goes_on_from_there() -> None:
    years = np.arange(2025, 2041)
    own = np.full(len(years), 65.0)
    path = staged_reform_path(own, years, [(67.0, 2030, 0.25), (65.0, 2033, 0.5)])
    assert path[years == 2032][0] == 65.75
    assert path[years == 2033][0] == 65.25
    assert path[years == 2034][0] == 65.0


def test_a_reform_with_one_stage_is_the_path_of_before() -> None:
    years = np.arange(2025, 2131)
    own = np.full(len(years), 65.0)
    one = reform_path(own, years, 67.0, 2030, 0.25)
    assert np.array_equal(staged_reform_path(own, years, [(67.0, 2030, 0.25)]), one)
    plain = {"reform": {"value": 67, "start": 2030, "per_year": 0.25}}
    empty = {"reform": {**plain["reform"], "then": []}}
    first = web_export.calculate("base", {MEN: plain})["yearly"]
    assert web_export.calculate("base", {MEN: empty})["yearly"] == first


@pytest.mark.parametrize(
    ("then", "code"),
    [
        ([{"value": 67, "start": 2030}], "bad_stages"),
        ([{"value": 67, "start": 2028}], "bad_stages"),
        ([{"value": 71, "start": 2036}], "outside_range"),
        ([{"value": "x", "start": 2036}], "not_a_number"),
        ([{"value": 67, "start": 2131}], "bad_start"),
        ([{"value": 67, "start": 2036, "per_year": 0.1}], "bad_per_year"),
        ([{"value": 67}], "bad_request"),
        ([{"value": 67, "start": 2036, "then": []}], "bad_request"),
        ("x", "bad_request"),
    ],
)
def test_a_bad_stage_is_a_named_problem(then: Any, code: str) -> None:
    reform = {"value": 66, "start": 2030, "per_year": None, "then": then}
    assert problems({MEN: {"reform": reform}}) == [code]


def test_a_scenario_file_holds_all_stages_and_all_points(tmp_path: Path) -> None:
    """The file of the website gives the numbers of the website, bit for bit."""
    values = {
        MEN: TWO_STAGES,
        TFR: {"support": 1.5, "near": [{"year": 2032, "level": 1.2}, {"year": 2045, "level": 1.4}]},
        AFTER: {"near": [{"year": 2080, "level": 1.7}]},
    }
    target = tmp_path / "eigene_einstellungen.yaml"
    target.write_text(web_export.scenario_file("base", values), encoding="utf-8")
    data = web_export.inputs()
    scenario = load_scenario(target, data.parameter_set, data.sources)
    reform = scenario.overrides[MEN].reform
    assert reform is not None and [stage.value for stage in reform.stages] == [66.0, 67.0]
    assert sorted(scenario.overrides[TFR].support or {}) == [2032, 2045, 2055]
    own = web_export.calculate("base", values)["yearly"]
    from_file = web_export.series(
        run(web_export.resolve(data.parameter_set, scenario, data.tables)).yearly
    )
    assert from_file == own


@pytest.mark.parametrize(
    ("then", "words"),
    [
        (ReformStage(value=67.0, start=2029), "beginnt nach der Stufe davor"),
        (ReformStage(value=75.0, start=2036), "ausserhalb des Reglerbereichs"),
        (ReformStage(value=67.0, start=2036, per_year=0.1), "Schritten des Reglers"),
        (ReformStage(value=67.0, start=2140), "Startjahr 2140"),
    ],
)
def test_a_scenario_file_with_a_bad_stage_is_refused(then: ReformStage, words: str) -> None:
    override = Override(
        reform=Reform(value=66.0, start=2030, then=[then]),
        kind="assumption",
        sources=[SourceRef(id="entscheid_q_2_13", at="Q-2.13")],
        rationale="Probe.",
    )
    scenario = Scenario(
        schema_version=1,
        id="probe",
        label="probe",
        description="probe",
        based_on="base",
        overrides={MEN: override},
        website_settings=True,
    )
    data = web_export.inputs()
    lines = scenario_problems(scenario, data.parameter_set, data.sources)
    assert any(words in line for line in lines), lines


# --------------------------------------------------------------------------------------
# Several support points
# --------------------------------------------------------------------------------------


def test_the_own_path_passes_through_every_point_before_and_after_the_horizon() -> None:
    values = {
        TFR: {"support": 1.5, "near": [{"year": 2045, "level": 1.4}, {"year": 2032, "level": 1.2}]},
        AFTER: {"support": 1.6, "near": [{"year": 2080, "level": 1.7}]},
    }
    path = births(values)
    wanted = {2032: 1.2, 2045: 1.4, 2055: 1.5, 2080: 1.7, 2130: 1.6}
    assert {year: path[year] for year in wanted} == pytest.approx(wanted)


def test_one_point_without_brackets_is_the_list_with_that_point() -> None:
    """Links from before the list compute as they did."""
    near = {"year": 2030, "level": 1.1}
    before = web_export.calculate("base", {TFR: {"support": 1.5, "near": near}})["yearly"]
    assert web_export.calculate("base", {TFR: {"support": 1.5, "near": [near]}})["yearly"] == before


def test_points_without_one_at_the_horizon_keep_their_distance_to_the_scenario() -> None:
    own, official = births({TFR: {"near": [{"year": 2035, "level": 1.2}]}}), births({})
    assert own[2035] == pytest.approx(1.2)
    distance = official[2035] - 1.2
    assert official[2050] - own[2050] == pytest.approx(distance)
    assert official[2100] - own[2100] == pytest.approx(distance)


def test_a_later_point_on_the_value_of_the_scenario_brings_the_path_back() -> None:
    """The point 2130 on the value of the scenario is met, if the path has left it before."""
    end = births({})[2130]
    values = {TFR: {"support": 1.1}, AFTER: {"support": end}}
    assert births(values)[2130] == pytest.approx(end)
    alone = {AFTER: {"support": end}}
    assert (
        web_export.calculate("base", alone)["yearly"] == web_export.calculate("base", {})["yearly"]
    )


@pytest.mark.parametrize(
    ("parameter", "near", "code"),
    [
        (TFR, [{"year": 2055, "level": 1.4}], "bad_near_year"),
        (AFTER, [{"year": 2055, "level": 1.4}], "bad_near_year"),
        (AFTER, [{"year": 2130, "level": 1.4}], "bad_near_year"),
        (TFR, [{"year": 2030, "level": 1.4}, {"year": 2030, "level": 1.5}], "same_year_twice"),
        (TFR, [{"year": 2030, "level": 9}], "outside_range"),
        (TFR, [], "bad_request"),
    ],
)
def test_a_bad_list_of_points_is_a_named_problem(
    parameter: str, near: list[dict[str, float]], code: str
) -> None:
    assert problems({parameter: {"near": near}}) == [code]


def test_the_effect_of_points_alone_is_split_from_the_start_at_the_measured_value() -> None:
    values = {TFR: {"near": [{"year": 2035, "level": 1.2}]}}
    levers = web_export.effects("base", values)["levers"]
    assert [lever["id"] for lever in levers] == [TFR, f"{TFR}:measured_start"]


# --------------------------------------------------------------------------------------
# The small statistic of a variable
# --------------------------------------------------------------------------------------


@pytest.fixture(scope="module")
def statistics() -> dict[str, Any]:
    return web_statistics.statistics(web_export.inputs().parameter_set)


def test_every_setting_on_its_own_names_its_own_years() -> None:
    """The card says when the money is used up with this setting alone (decision D-2.1)."""
    values: dict[str, Any] = {
        "vat_ahv_standard_rate_points": 1.6,
        "assumption.strukturfaktor": "tiefer",
    }
    result = web_export.effects("base", values)
    assert (
        result["reference"]["landmarks"]
        == web_export.calculate("base", {}, need=False)["landmarks"]
    )
    for lever in result["levers"]:
        alone = {lever["id"]: values[lever["id"]]}
        expected = web_export.calculate("base", alone, need=False)["landmarks"]
        assert lever["landmarks"] == expected
    first = [lever["landmarks"]["fund_used_up_first"] for lever in result["levers"]]
    assert len(set(first)) == 2  # the two settings move the year in different directions


def test_the_laws_of_a_run_know_the_uncertain_assumptions() -> None:
    law = {"reference_age_men": {"reform": {"value": 66, "start": 2030, "per_year": None}}}
    result = web_export.calculate("base", {"assumption.pflege": "ganz", **law}, need=False)
    assert list(result["laws"]) == ["reference_age_men"]


def test_the_past_of_a_rate_is_the_published_series_as_a_share(statistics: dict[str, Any]) -> None:
    series = stochastic.measured_series()
    for name in web_statistics.MEASURED_RATES:
        past = statistics[name]["past"]
        assert past["years"] == list(range(1994, 2026))
        assert past["values"] == pytest.approx([v / 100 for v in series[name]])
        assert past["source"] in web_export.inputs().sources.sources
        assert len(past["at"]) == len(past["years"])


def test_the_measured_rates_agree_with_the_base_case_from_2017_on(
    statistics: dict[str, Any],
) -> None:
    """The base case takes the consumer prices of 2015 and 2016 with more decimals."""
    years = np.arange(2017, BASE_YEAR + 1)
    for name in web_statistics.MEASURED_RATES:
        parameter = web_export.inputs().parameter_set[name]
        own = web_export.evaluate(parameter.spec_for("base"), years)
        past = statistics[name]["past"]
        assert past["values"][past["years"].index(2017) :] == pytest.approx(list(own), abs=1e-4)


def test_the_past_of_a_law_and_since_when_its_value_holds(statistics: dict[str, Any]) -> None:
    rate = statistics["contribution_rate_employee"]
    assert rate["past"]["values"][0] == 0.042 and rate["summary"]["since"] == 2020
    assert statistics["vat_ahv_standard_rate_points"]["summary"]["since"] == 2024
    assert MEN not in statistics  # the same value in every year of the file: no past to show


def test_the_summary_names_the_extremes_and_only_complete_means(
    statistics: dict[str, Any],
) -> None:
    births_summary = statistics[TFR]["summary"]
    assert births_summary["last"]["year"] == births_summary["lowest"]["year"] == BASE_YEAR
    assert [mean["from"] for mean in births_summary["means"]] == [2016, 1996]
    life = statistics["life_expectancy_at_birth_men"]["summary"]
    assert [mean["from"] for mean in life["means"]] == [2016]  # gaps before 2015


def test_the_view_of_the_bsv_says_whether_it_is_the_same_quantity(
    statistics: dict[str, Any],
) -> None:
    wages = statistics["real_wage_growth"]["bsv"]
    assert wages["same"] and wages["values"]["base"][0] == 0.004
    migration = statistics["immigration"]["bsv"]
    assert not migration["same"] and migration["values"]["base"][0] == 60000
    assert set(migration["values"]) == {"base", "low", "high"}


def test_the_statistic_of_every_card_is_plain_json(statistics: dict[str, Any]) -> None:
    assert json.loads(web_export.to_json(statistics)) == statistics
