"""Export for the website: the exported numbers are those of ``run()``, every number names a
source or a decision, and the sliders accept exactly what the model accepts."""

import json
import math
from collections.abc import Mapping
from dataclasses import replace
from itertools import pairwise
from typing import Any

import pandas as pd
import pytest

from ahv_model import paths, web_export
from ahv_model.model import run
from ahv_model.parameters import (
    ParameterSet,
    Scenario,
    load_parameter_set,
    load_scenario,
    resolve,
)
from ahv_model.sources import load_sources
from ahv_model.tables import load_tables
from ahv_model.web_export import (
    GAP_QUANTITIES,
    OFFICIAL,
    QUANTITIES,
    SliderError,
    calculate,
    calculate_json,
    landmarks,
    scenario_files,
    site_data,
    slider_problems,
    to_json,
)
from ahv_model.yaml_io import read_yaml


@pytest.fixture(scope="module")
def exported() -> dict[str, Any]:
    """The export as the website reads it: written as JSON and read back."""
    return json.loads(to_json(site_data()))


@pytest.fixture(scope="module")
def own_runs() -> dict[str, pd.DataFrame]:
    """Every run of the website, computed here without the export module.

    Loads sources, parameters and tables itself, as ``load_inputs`` does, and calls ``run()``.
    """
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    tables = load_tables(parameter_set, sources, paths.REPO_ROOT)
    scenarios: dict[str, str | Scenario] = {name: name for name in ("base", "low", "high")}
    for path in sorted(paths.SCENARIOS_DIR.glob("*.yaml")):
        scenario = load_scenario(path, parameter_set, sources)
        if scenario.years is None:
            scenarios[scenario.id] = scenario
    return {
        name: run(resolve(parameter_set, scenario, tables)).yearly
        for name, scenario in scenarios.items()
    }


@pytest.fixture(scope="module")
def parameter_set() -> ParameterSet:
    return web_export.inputs().parameter_set


def same(exported_values: list[float | None], column: pd.Series) -> bool:
    """True if every exported value is the float of the run, bit for bit (``None`` for NaN)."""
    expected = [None if math.isnan(v) else float(v) for v in column]
    return exported_values == expected


# --------------------------------------------------------------------------------------
# The numbers
# --------------------------------------------------------------------------------------


def test_every_exported_number_is_the_number_of_run(
    exported: dict[str, Any], own_runs: dict[str, pd.DataFrame]
) -> None:
    assert set(exported["runs"]) == set(own_runs)
    assert len(own_runs) > len(OFFICIAL)  # the scenario files are there
    for name, yearly in own_runs.items():
        entry = exported["runs"][name]
        assert set(entry["yearly"]) == {q.column for q in (*QUANTITIES, *GAP_QUANTITIES)}
        for column, values in entry["yearly"].items():
            assert len(values) == len(exported["model"]["years"])
            if column in yearly:  # the gap columns are derived for the website, see below
                assert same(values, yearly[column]), f"{name}: {column}"


def test_the_years_of_the_export_are_the_years_of_the_run(
    exported: dict[str, Any], own_runs: dict[str, pd.DataFrame]
) -> None:
    assert exported["model"]["years"] == [int(year) for year in own_runs["base"].index]
    assert exported["model"]["base_year"] == exported["model"]["years"][0]


def test_the_export_holds_every_projection_file_and_no_set_of_the_past(
    exported: dict[str, Any],
) -> None:
    files = {path.stem for path in scenario_files()}
    assert files == set(exported["runs"]) - set(OFFICIAL)
    assert "bsv_nachbau" in files
    assert not any(name.startswith(("rueckrechnung_", "vergangenheit_")) for name in files)


def test_written_csv_holds_every_column_of_the_run(tmp_path, own_runs) -> None:
    runs = web_export.site_runs()
    written = web_export.write_yearly_tables(tmp_path, runs)
    assert written == [tmp_path / f"lauf-{site_run.id}.csv" for site_run in runs]
    table = pd.read_csv(tmp_path / "lauf-base.csv", index_col="year")
    assert list(table.columns) == list(own_runs["base"].columns)
    pd.testing.assert_frame_equal(
        table, own_runs["base"], check_exact=True, check_names=False, check_dtype=False
    )


def test_landmarks_read_the_years_off_the_table() -> None:
    yearly = pd.DataFrame(
        {
            "fund_ratio": [120.0, 100.0, 99.9, 40.0, -5.0, -1.0, 3.0],
            "fund": [60.0, 55.0, 54.0, 20.0, -3.0, -1.0, 2.0],
            "iv_debt": [21.0] * 7,
            "fund_excl_iv_debt": [39.0, 34.0, 33.0, -1.0, -24.0, -22.0, -19.0],
            # 32 are tied up in the running business; what earns a return is the money invested a
            # year before plus half the result: -, 7, 1, -0.5, -33.5, -54, -51.5
            "fund_invested": [7.0, 2.0, 1.0, -33.0, -56.0, -54.0, -51.0],
            "pay_as_you_go_result": [1.0, 0.0, -2.0, -3.0, -1.0, 4.0, 5.0],
        },
        index=range(2025, 2032),
    )
    assert landmarks(yearly) == {
        "fund_below_one_expenditure_first": 2027,
        "fund_used_up_first": 2028,
        "fund_used_up_last": 2031,
        "fund_used_up_years": 4,
        "fund_debt_interest_first": 2028,
        "fund_negative_first": 2029,
        "fund_negative_last": 2030,
        "fund_negative_years": 2,
        "pay_as_you_go_negative_first": 2027,
        "solidarity_fund_empty_first": None,
    }


def test_landmarks_without_such_a_year_are_empty() -> None:
    yearly = pd.DataFrame(
        {
            "fund_ratio": [120.0, 130.0],
            "fund": [60.0, 70.0],
            "iv_debt": [10.0, 10.0],
            "fund_excl_iv_debt": [50.0, 60.0],
            "fund_invested": [40.0, 50.0],
            "pay_as_you_go_result": [1.0, 2.0],
        },
        index=[2025, 2026],
    )
    assert landmarks(yearly) == {
        "fund_below_one_expenditure_first": None,
        "fund_used_up_first": None,
        "fund_used_up_last": None,
        "fund_used_up_years": 0,
        "fund_debt_interest_first": None,
        "fund_negative_first": None,
        "fund_negative_last": None,
        "fund_negative_years": 0,
        "pay_as_you_go_negative_first": None,
        "solidarity_fund_empty_first": None,
    }


# --------------------------------------------------------------------------------------
# Source and decision of every number
# --------------------------------------------------------------------------------------


def test_every_quantity_names_columns_decisions_and_parameters_that_exist(
    exported: dict[str, Any], own_runs: dict[str, pd.DataFrame]
) -> None:
    for quantity in QUANTITIES:
        assert quantity.column in own_runs["base"].columns
        assert quantity.decisions or quantity.parameters, quantity.column
        for code in quantity.decisions:
            assert code in exported["decisions"], f"{quantity.column}: {code}"
        for parameter_id in quantity.parameters:
            assert parameter_id in exported["parameters"], f"{quantity.column}: {parameter_id}"


def test_every_parameter_names_a_source_or_a_decision_that_exists(exported: dict[str, Any]) -> None:
    for parameter_id, entry in exported["parameters"].items():
        assert entry["sources"] or entry["decisions"], parameter_id
        for ref in entry["sources"]:
            assert ref["id"] in exported["sources"], f"{parameter_id}: {ref['id']}"
            assert ref["at"], f"{parameter_id}: {ref['id']} ohne Fundstelle"
        for code in entry["decisions"]:
            assert code in exported["decisions"], f"{parameter_id}: {code}"


def test_an_official_parameter_names_an_official_source_and_an_assumption_a_decision(
    exported: dict[str, Any],
) -> None:
    for parameter_id, entry in exported["parameters"].items():
        if entry["kind"] == "official":
            assert any(exported["sources"][ref["id"]]["official"] for ref in entry["sources"])
            assert entry["set_by"] is None
        else:
            assert entry["decisions"], parameter_id
            assert entry["set_by"] in ("KI (Claude)", "Projekt OpenAHV")


def test_every_source_names_publisher_date_and_licence(exported: dict[str, Any]) -> None:
    assert len(exported["sources"]) > 50
    for source_id, source in exported["sources"].items():
        assert source["publisher"] and source["title"], source_id
        assert source["url"] and source["retrieved"] and source["license"], source_id
        assert source["kind"] in ("dataset", "publication", "law")


def test_every_deviation_of_a_scenario_file_names_its_decision(exported: dict[str, Any]) -> None:
    for name, entry in exported["runs"].items():
        if name in OFFICIAL:
            assert entry["based_on"] is None and "overrides" not in entry
            continue
        assert entry["based_on"] in OFFICIAL and entry["label"] and entry["file"]
        for parameter_id, override in entry["overrides"].items():
            assert parameter_id in exported["parameters"]
            assert (override["value"] is None) != (override["path"] is None)
            assert override["decisions"], f"{name}: {parameter_id}"
            for code in override["decisions"]:
                assert code in exported["decisions"]
            for ref in override["sources"]:
                assert ref["id"] in exported["sources"]


def test_every_decision_has_page_and_fixed_anchor(exported: dict[str, Any]) -> None:
    assert len(exported["decisions"]) > 150
    for code, decision in exported["decisions"].items():
        assert decision["anchor"] == code.lower().replace(".", "-")
        page = paths.REPO_ROOT / "docs" / "entscheidungen" / decision["page"]
        assert f'<a id="{decision["anchor"]}"></a>' in page.read_text(encoding="utf-8")


def test_tables_name_their_sources_and_the_decision_after_the_horizon(
    exported: dict[str, Any], parameter_set: ParameterSet
) -> None:
    assert set(exported["tables"]) == set(parameter_set.tables)
    for table_id, entry in exported["tables"].items():
        assert entry["sources"], table_id
        for ref in entry["sources"]:
            assert ref["id"] in exported["sources"]
        if parameter_set.tables[table_id].after_horizon:
            assert entry["decisions"], table_id


# --------------------------------------------------------------------------------------
# Parameters and slider ranges
# --------------------------------------------------------------------------------------


def test_slider_ranges_are_those_of_the_parameters(
    exported: dict[str, Any], parameter_set: ParameterSet
) -> None:
    assert set(exported["parameters"]) == set(parameter_set.parameters)
    with_slider = 0
    for parameter_id, parameter in parameter_set.parameters.items():
        entry = exported["parameters"][parameter_id]
        if parameter.slider is None:
            assert entry["slider"] is None
            continue
        with_slider += 1
        low, high = parameter.slider.site_range
        assert (entry["slider"]["min"], entry["slider"]["max"]) == (low, high)
        assert entry["slider"]["step"] == float(parameter.slider.step)
        assert entry["slider"]["offered"] == parameter.slider.offered_on_site
        assert entry["slider"]["support_year"] == web_export.support_year(parameter, parameter_set)
    assert with_slider > 100
    assert exported["parameters"]["reference_age_base_year"]["slider"] is None


def test_parameter_values_are_what_the_model_reads(
    exported: dict[str, Any], parameter_set: ParameterSet
) -> None:
    data = web_export.inputs()
    years = exported["model"]["years"]
    for scenario in OFFICIAL:
        resolved = resolve(parameter_set, scenario, data.tables)
        for parameter_id, entry in exported["parameters"].items():
            values = entry["values"].get(scenario, entry["values"]["base"])
            per_year = values if isinstance(values, list) else [values] * len(years)
            assert same(per_year, pd.Series(resolved.values[parameter_id])), parameter_id


def test_a_continuation_points_back_to_its_official_parameter(exported: dict[str, Any]) -> None:
    fertility = exported["parameters"]["total_fertility_rate"]
    assert fertility["horizon"] == 2055
    assert fertility["continued_by"] == "total_fertility_rate_after_2055"
    assert (
        exported["parameters"]["total_fertility_rate_after_2055"]["continues"]
        == "total_fertility_rate"
    )


# --------------------------------------------------------------------------------------
# Sliders
# --------------------------------------------------------------------------------------


def test_without_a_slider_value_the_result_is_the_official_scenario(
    own_runs: dict[str, pd.DataFrame],
) -> None:
    for scenario in OFFICIAL:
        result = calculate(scenario, {})
        for column, values in result["yearly"].items():
            if column in own_runs[scenario]:  # the gap columns are derived for the website
                assert same(values, own_runs[scenario][column]), f"{scenario}: {column}"
        assert result["landmarks"] == landmarks(own_runs[scenario])
        assert set(result["cards"]) == set(web_export.CARDS)


def test_sliders_give_the_numbers_of_the_scenario_files_that_set_single_values(
    exported: dict[str, Any], own_runs: dict[str, pd.DataFrame]
) -> None:
    """A scenario file whose deviations are single values is a set of slider positions, unless a
    deviation is on a development: there the slider of the website sets a support point
    (Entscheid Q-2.12 (Stützpunkte für Entwicklungen))."""
    checked = []
    for name, entry in exported["runs"].items():
        if name in OFFICIAL:
            continue
        overrides = entry["overrides"]
        if any(override["value"] is None for override in overrides.values()):
            continue
        if any(exported["parameters"][key]["slider"]["support_year"] for key in overrides):
            continue
        values = {parameter_id: override["value"] for parameter_id, override in overrides.items()}
        result = calculate(entry["based_on"], values)
        for column, numbers in result["yearly"].items():
            if column in own_runs[name]:  # the gap columns are derived for the website
                assert same(numbers, own_runs[name][column]), f"{name}: {column}"
        checked.append(name)
    assert "alternative_mwst_real_fest" in checked
    assert len(checked) >= 5


def test_a_slider_on_a_time_path_leaves_the_base_year(own_runs: dict[str, pd.DataFrame]) -> None:
    result = calculate("base", {"contribution_rate_employee": 0.05})
    base = own_runs["base"]["contributions"].to_dict()
    contributions = dict(zip(base, result["yearly"]["contributions"], strict=True))
    assert contributions[2025] == base[2025]
    assert contributions[2026] > base[2026]


@pytest.mark.parametrize(
    ("based_on", "values", "code"),
    [
        ("base", {"no_such_parameter": 1.0}, "unknown_parameter"),
        ("base", {"reference_age_base_year": 66.0}, "no_slider"),
        ("base", {"total_fertility_rate": {"support": 3.0}}, "outside_range"),
        ("base", {"total_fertility_rate": {"support": float("nan")}}, "not_a_number"),
        ("base", {"total_fertility_rate": {"support": "1.5"}}, "not_a_number"),
        ("base", {"total_fertility_rate": {"support": True}}, "not_a_number"),
        ("medium", {}, "unknown_scenario"),
    ],
)
def test_slider_values_the_model_does_not_accept_are_rejected(
    based_on: str, values: dict[str, Any], code: str
) -> None:
    with pytest.raises(SliderError) as error:
        calculate(based_on, values)
    assert [problem["code"] for problem in error.value.problems] == [code]


def test_every_problem_of_the_slider_values_is_listed_at_once() -> None:
    with pytest.raises(SliderError) as error:
        calculate(
            "base", {"total_fertility_rate": {"support": 0.1}, "reference_age_base_year": 60.0}
        )
    assert sorted(problem["code"] for problem in error.value.problems) == [
        "no_slider",
        "outside_range",
    ]
    outside = next(p for p in error.value.problems if p["code"] == "outside_range")
    assert (outside["min"], outside["max"], outside["value"]) == (0.8, 2.5, 0.1)


def test_the_ends_of_a_slider_are_inside_its_range(parameter_set: ParameterSet) -> None:
    slider = parameter_set["fund_real_return_after_2040"].slider
    assert slider is not None
    for end in (slider.min, slider.max):
        setting = {"support": end}
        assert calculate("base", {"fund_real_return_after_2040": setting})["yearly"]["fund"]


def test_calculate_json_answers_like_calculate() -> None:
    values = {"fund_real_return_after_2040": {"support": 0.03}}
    answer = json.loads(calculate_json(json.dumps({"based_on": "base", "values": values})))
    assert answer["ok"] is True
    assert answer["result"] == json.loads(to_json(calculate("base", values)))


@pytest.mark.parametrize(
    "request_text",
    [
        '{"based_on": "base", "values": {"total_fertility_rate": {"support": 9}}}',
        "[1, 2]",
        '{"values": 3}',
        "not json",
    ],
)
def test_calculate_json_returns_problems_as_data(request_text: str) -> None:
    answer = json.loads(calculate_json(request_text))
    assert answer["ok"] is False
    assert answer["problems"][0]["code"] in ("outside_range", "bad_request")


STOPPING_VALUES = {"commuter_pension_lag": 40, "pension_trend_last_year": 2025}
"""Two slider values, each inside its range, that do not fit together: the trend of the pensions
abroad would need commuters of 1985, and the series of the commuters starts later."""


def test_the_model_stops_a_run_whose_slider_values_do_not_fit_together() -> None:
    parameter_set = web_export.inputs().parameter_set
    assert slider_problems(parameter_set, "low", STOPPING_VALUES) == []
    with pytest.raises(ValueError, match="pension_trend_last_year oder commuter_pension_lag"):
        calculate("low", STOPPING_VALUES)


def test_calculate_json_returns_the_message_when_the_model_stops() -> None:
    request = to_json({"based_on": "low", "values": STOPPING_VALUES})
    answer = json.loads(calculate_json(request))
    assert set(answer) == {"ok", "message"} and answer["ok"] is False
    assert "pension_trend_last_year oder commuter_pension_lag" in answer["message"]


# --------------------------------------------------------------------------------------
# What the pages say about a slider: where its path starts, whether it acts alone
# --------------------------------------------------------------------------------------


def test_a_path_that_continues_an_official_series_starts_after_its_horizon(
    exported: dict[str, Any],
) -> None:
    """The calculator writes «ab 2056» for such a slider, not «ab 2026»."""
    parameters = exported["parameters"]
    base_year = exported["model"]["base_year"]
    first_projection_year = base_year + 1
    continued = 0
    for parameter_id, entry in parameters.items():
        values = entry["values"]["base"]
        if not entry["has_path"]:
            assert entry["path_start"] is None, parameter_id
        elif entry["continues"] is None:
            # observed since the base year or earlier, or an official assumption from the year after
            assert entry["path_start"] <= first_projection_year, parameter_id
        else:
            continued += 1
            start = entry["path_start"]
            assert start == parameters[entry["continues"]]["horizon"] + 1, parameter_id
            # before its start the list only repeats the first value; the model does not read it
            assert set(values[: start - base_year]) == {values[start - base_year]}, parameter_id
    assert continued >= 2


def test_sliders_without_effect_change_no_number_and_the_others_are_not_listed(
    exported: dict[str, Any],
) -> None:
    without_effect = web_export.sliders_without_effect()
    sliders = {key for key, entry in exported["parameters"].items() if entry["slider"]}
    assert set(without_effect) < sliders and len(without_effect) == len(set(without_effect))
    for parameter_id in ("total_fertility_rate", "reference_age_men", "inflation_after_2040"):
        assert parameter_id not in without_effect
    unchanged = calculate("base", {})["yearly"]
    for parameter_id in without_effect[:3]:
        slider = exported["parameters"][parameter_id]["slider"]
        for value in (slider["min"], slider["max"]):
            setting = web_export.site_settings({parameter_id: value})
            assert calculate("base", setting)["yearly"] == unchanged, parameter_id
    assert calculate("base", {"reference_age_men": 66.0})["yearly"] != unchanged


# --------------------------------------------------------------------------------------
# The years before the projection: official values, the back-calculation, periods
# --------------------------------------------------------------------------------------

REFERENCE_FILES = (
    paths.REFERENCE_DIR / "ahv_betriebsrechnung_detail_2015_2025.csv",
    paths.REFERENCE_DIR / "bfs_bevoelkerung_2015_2025.csv",
    paths.REFERENCE_DIR / "ahv_minimalrente_2001_2026.csv",
)


def test_what_only_charts_use_is_cited_nowhere_in_the_model(exported: dict[str, Any]) -> None:
    """The website leaves these out of its list, so no number of the model may rest on them."""
    listed = read_yaml(paths.REPO_ROOT / "web" / "fakten" / "quellen.yaml")["sources"]
    only = {name for name, entry in listed.items() if entry.get("charts_only")}
    assert only and only <= set(exported["sources"])
    numbers = json.dumps({key: entry for key, entry in exported.items() if key != "sources"})
    assert not [name for name in only if f'"{name}"' in numbers]


@pytest.fixture(scope="module")
def official_lines() -> set[tuple[str, int, float, str, str]]:
    """Every line of the reference files, read here as plain CSV, without the export module."""
    lines = set()
    for path in REFERENCE_FILES:
        frame = pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8")
        for line in frame.to_dict("records"):
            lines.add(
                (
                    line["quantity"],
                    int(line["year"]),
                    float(line["value"]),
                    line["source_id"],
                    line["at"],
                )
            )
    return lines


def test_every_observed_value_stands_in_its_official_source(
    exported: dict[str, Any], official_lines: set[tuple[str, int, float, str, str]]
) -> None:
    observed = exported["observed"]
    years = observed["years"]
    assert years == list(range(years[0], exported["model"]["base_year"] + 1)) and len(years) > 5
    checked = 0
    for column, entry in observed["quantities"].items():
        assert len(entry["values"]) == len(years), column
        for part in entry["parts"]:
            for year, value, at in zip(years, part["values"], part["at"], strict=True):
                assert (part["quantity"], year, value, part["source"], at) in official_lines, (
                    f"{column}: {part['quantity']} {year}"
                )
                checked += 1
        if entry["rule"] is None:  # a value as published: one official item, unchanged
            assert len(entry["parts"]) == 1 and entry["values"] == entry["parts"][0]["values"]
    assert checked > 200


def test_observed_amounts_take_one_accounting_per_year(exported: dict[str, Any]) -> None:
    """Up to 2023 the old accounting, 2024 the adjusted new one, then the new one (V-2.3)."""
    observed = exported["observed"]
    by_year = dict(zip(observed["years"], observed["accounting"], strict=True))
    assert by_year[2023] == "bis 2024" and by_year[2024] == "ab 2025 (angepasst)"
    assert by_year[2025] == "ab 2025"
    frame = pd.read_csv(REFERENCE_FILES[0], dtype=str, keep_default_na=False, encoding="utf-8")
    funds = frame[(frame["quantity"] == "fund") & (frame["price_basis"] == "laufende Preise")]
    for year, value in zip(
        observed["years"], observed["quantities"]["fund"]["values"], strict=True
    ):
        line = funds[(funds["year"] == str(year)) & (funds["accounting"] == by_year[year])]
        assert [float(v) for v in line["value"]] == [value], year


def test_observed_indicators_are_the_formulas_of_the_model_on_official_values(
    exported: dict[str, Any],
) -> None:
    quantities = exported["observed"]["quantities"]

    def values(column: str) -> list[float]:
        return quantities[column]["values"]

    for place in range(len(exported["observed"]["years"])):
        fund, expenditure = values("fund")[place], values("expenditure")[place]
        result = values("pay_as_you_go_result")[place]
        assert values("fund_ratio")[place] == pytest.approx(100 * fund / expenditure, rel=1e-12)
        assert values("pay_as_you_go_share")[place] == pytest.approx(
            100 * result / expenditure, rel=1e-12
        )
        aged, working = values("population_65_plus")[place], values("population_20_64")[place]
        assert values("old_age_dependency_ratio")[place] == pytest.approx(
            100 * aged / working, rel=1e-12
        )
        income, change = (
            part["values"][place] for part in quantities["investment_result"]["parts"]
        )
        assert values("investment_result")[place] == pytest.approx(income + change, rel=1e-12)
    rules = {column: entry["rule"] for column, entry in quantities.items() if entry["rule"]}
    assert rules == {
        "fund_ratio": "fund_ratio",
        "pay_as_you_go_share": "pay_as_you_go_share",
        "old_age_dependency_ratio": "old_age_dependency_ratio",
        "investment_result": "investment_result",
    }


def test_the_observed_base_year_is_the_start_of_the_projection(exported: dict[str, Any]) -> None:
    """The charts join the observed line and the projection in the base year."""
    base = exported["runs"]["base"]["yearly"]
    compared = 0
    for column, entry in exported["observed"]["quantities"].items():
        assert column in base, column  # only columns the website shows
        assert not column.endswith("_2025_prices"), column  # official figures: current prices
        if base[column][0] is not None:
            assert entry["values"][-1] == pytest.approx(base[column][0], rel=1e-5), column
            compared += 1
    assert compared >= 12


def test_observed_values_name_official_sources_and_decisions_that_exist(
    exported: dict[str, Any],
) -> None:
    observed = exported["observed"]
    for code in exported["back_calculation"]["decisions"]:
        assert code in exported["decisions"], code
    named = set()
    for column, entry in observed["quantities"].items():
        named |= set(entry["decisions"])
        assert ("V-2.3" in entry["decisions"]) == entry["accounts"], column
        assert ("D-3.1" in entry["decisions"]) == (entry["rule"] in web_export.INDICATORS), column
        for part in entry["parts"]:
            source = exported["sources"][part["source"]]
            assert source["official"] is True, f"{column}: {part['source']}"
            assert part["label"] and all(part["at"]), column
    assert named == set(web_export.OBSERVED_DECISIONS) <= set(exported["decisions"])


def test_the_back_calculation_is_the_run_of_the_model_from_its_own_base_year(
    exported: dict[str, Any],
) -> None:
    from ahv_model.back_calculation import back_calculation_inputs

    back = exported["back_calculation"]
    yearly = run(back_calculation_inputs(), "actual").yearly
    assert back["years"] == [int(year) for year in yearly.index] == exported["observed"]["years"]
    assert (paths.REPO_ROOT / back["file"]).is_file()
    assert set(back["yearly"]) == set(web_export.BACK_CALCULATION_COLUMNS)
    for column, values in back["yearly"].items():
        assert column in exported["quantities"] and not column.endswith("_2025_prices")
        assert values == [float(value) for value in yearly[column]], column


def test_periods_read_the_years_off_the_table() -> None:
    yearly = pd.DataFrame(
        {
            "fund_excl_iv_debt": [50.0, 20.0, 5.0, -1.0, -8.0, -20.0, -30.0],
            # rises: 0.2, 0.5, 1.0, 0.6, 0.4, 0.1 -> at least half of the largest: 2022 to 2024
            "old_age_dependency_ratio": [30.0, 30.2, 30.7, 31.7, 32.3, 32.7, 32.8],
        },
        index=range(2020, 2027),
    )
    assert web_export.periods(yearly) == {
        "until_fund_used_up": {"from": 2020, "to": 2023},
        "fastest_ageing": {"from": 2021, "to": 2024},
    }
    yearly["fund_excl_iv_debt"] = 1.0  # never below zero
    yearly["old_age_dependency_ratio"] = [30.0, 31.0, 31.1, 31.2, 31.3, 32.2, 32.3]
    # the largest rise is the first; a later strong rise after a gap does not belong to it
    assert web_export.periods(yearly) == {
        "until_fund_used_up": None,
        "fastest_ageing": {"from": 2020, "to": 2021},
    }


def test_the_periods_of_the_runs_fit_their_landmarks(exported: dict[str, Any]) -> None:
    model = exported["model"]
    for name, entry in exported["runs"].items():
        until = entry["periods"]["until_fund_used_up"]
        used_up = entry["landmarks"]["fund_used_up_first"]
        assert (until is None) == (used_up is None), name
        if until is not None:
            assert until == {"from": model["base_year"], "to": used_up}, name
        ageing = entry["periods"]["fastest_ageing"]
        assert model["base_year"] <= ageing["from"] < ageing["to"] <= model["last_year"], name
    assert exported["runs"]["high"]["periods"]["until_fund_used_up"] is None
    assert calculate("base", {})["periods"] == exported["runs"]["base"]["periods"]


# --------------------------------------------------------------------------------------
# The financial perspectives of the BSV next to the model
# --------------------------------------------------------------------------------------

BSV_FILE = paths.REFERENCE_DIR / "bsv_finanzperspektiven_2026.csv"
BSV_EARLIER_FILES = (
    paths.REFERENCE_DIR / "bsv_finanzperspektiven_jahrgaenge.csv",
    paths.REFERENCE_DIR / "bsv_finanzperspektiven_2024.csv",
)
CURRENT_PRICES = "laufende Preise"
PRICES_OF_2025 = "konstante Preise 2025"


def reference_lines(path, **wanted: str) -> set[tuple[str, int, float, str, str]]:
    """The lines of a reference file with the given values, read here as plain CSV."""
    frame = pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8")
    for column, value in wanted.items():
        frame = frame[frame[column] == value]
    return {
        (line["quantity"], int(line["year"]), float(line["value"]), line["source_id"], line["at"])
        for line in frame.to_dict("records")
    }


def part_lines(part: dict[str, Any], years: list[int]) -> set[tuple[str, int, float, str, str]]:
    return {
        (part["quantity"], year, value, part["source"], at)
        for year, value, at in zip(years, part["values"], part["at"], strict=True)
    }


def test_every_value_of_the_bsv_stands_in_its_table_in_the_price_basis_of_its_column(
    exported: dict[str, Any],
) -> None:
    """Current prices under the name of the column, prices of 2025 under ``_2025_prices``."""
    bsv = exported["bsv"]
    years = bsv["years"]
    assert years == list(range(exported["model"]["base_year"], years[-1] + 1)) and len(years) > 10
    # only the reference scenario: low and high of the BSV are not those of the model (Q-3.1)
    assert set(bsv["scenarios"]) == {"base"}
    checked = 0
    for scenario, columns in bsv["scenarios"].items():
        common = {"variant": "geltende_ordnung", "scenario": scenario}
        official = {
            CURRENT_PRICES: reference_lines(BSV_FILE, price_basis=CURRENT_PRICES, **common),
            PRICES_OF_2025: reference_lines(BSV_FILE, price_basis=PRICES_OF_2025, **common),
        }
        for column, entry in columns.items():
            assert column in exported["quantities"], column
            basis = PRICES_OF_2025 if column.endswith("_2025_prices") else CURRENT_PRICES
            for part in entry["parts"]:
                assert part_lines(part, years) <= official[basis], f"{scenario}: {column}"
                checked += len(years)
            if entry["rule"] is None:
                assert len(entry["parts"]) == 1 and entry["values"] == entry["parts"][0]["values"]
    assert checked > 250  # 17 published items over 16 years in the reference scenario


def test_the_values_of_the_bsv_are_those_the_model_compares_itself_with(
    exported: dict[str, Any],
) -> None:
    from ahv_model.validation import bsv_table

    base = exported["bsv"]["scenarios"]["base"]
    for column, quantity in web_export.BSV_AMOUNTS.items():
        assert base[column]["values"] == [
            float(v) for v in bsv_table(quantity, "base", CURRENT_PRICES)
        ]
        real = [float(v) for v in bsv_table(quantity, "base", PRICES_OF_2025)]
        assert base[f"{column}_2025_prices"]["values"] == real, column
    for column in ("expenditure", "fund", "fund_ratio"):  # the BSV starts from the same accounts
        observed = exported["observed"]["quantities"][column]["values"][-1]
        assert base[column]["values"][0] == pytest.approx(observed, rel=2e-3), column
    for place in range(len(exported["bsv"]["years"])):
        result = base["pay_as_you_go_result"]["values"][place]
        expenditure = base["expenditure"]["values"][place]
        assert base["pay_as_you_go_share"]["values"][place] == pytest.approx(
            100 * result / expenditure, rel=1e-12
        )
    assert base["pay_as_you_go_share"]["rule"] == "pay_as_you_go_share"
    assert base["fund_ratio"]["rule"] is None  # the BSV publishes it itself


def test_earlier_perspectives_are_shown_only_where_the_bsv_published_current_prices(
    exported: dict[str, Any],
) -> None:
    bsv = exported["bsv"]
    amounts = {"expenditure", "revenue_excl_capital_income", "pay_as_you_go_result", "fund"}
    frames = [
        pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8")
        for path in BSV_EARLIER_FILES
    ]
    lines = pd.concat(frames, ignore_index=True)
    lines = lines[lines["quantity"].isin(amounts)]
    nominal = set(lines[lines["price_basis"] == CURRENT_PRICES]["vintage"])
    assert set(bsv["earlier"]) == nominal and len(nominal) >= 2
    assert set(bsv["not_comparable"]) == set(lines["vintage"]) - nominal
    assert bsv["not_comparable"]  # versions at the prices of their own year exist and are named
    for vintage, entry in bsv["earlier"].items():
        official = set()
        for path in BSV_EARLIER_FILES:
            official |= reference_lines(path, vintage=vintage, price_basis=CURRENT_PRICES)
        years = entry["years"]
        assert years[-1] <= exported["model"]["base_year"], vintage
        for column, quantity in entry["quantities"].items():
            for part in quantity["parts"]:
                assert part_lines(part, years) <= official, f"{vintage}: {column}"
        for place in range(len(years)):
            fund = entry["quantities"]["fund"]["values"][place]
            expenditure = entry["quantities"]["expenditure"]["values"][place]
            assert entry["quantities"]["fund_ratio"]["values"][place] == pytest.approx(
                100 * fund / expenditure, rel=1e-12
            )


def test_the_values_of_the_bsv_name_official_sources_and_decisions_that_exist(
    exported: dict[str, Any],
) -> None:
    bsv = exported["bsv"]
    entries = [entry for columns in bsv["scenarios"].values() for entry in columns.values()]
    entries += [e for vintage in bsv["earlier"].values() for e in vintage["quantities"].values()]
    named = set()
    for entry in entries:
        named |= set(entry["decisions"])
        for part in entry["parts"]:
            assert exported["sources"][part["source"]]["official"] is True, part["source"]
            assert part["label"] and all(part["at"])
    assert named == set(web_export.BSV_DECISIONS) <= set(exported["decisions"])


# --------------------------------------------------------------------------------------
# The financing need
# --------------------------------------------------------------------------------------


def _fund_ratio(based_on: str, settings: dict[str, Any], year: int) -> float:
    """The fund ratio of a run of the website with these settings."""
    return float(calculate(based_on, settings)["yearly"]["fund_ratio"][year - 2025])


def _reached(
    based_on: str, values: Mapping[str, Any], instrument: str, points: float, start: int, year: int
) -> float:
    """The fund with the points as a payment of its own from the start on, on top of the settings."""
    base = web_export.resolved_settings(based_on, values)
    step = {
        "vat_points": {web_export.NEED_VAT: 1.0},
        "contribution_points": dict.fromkeys(web_export.NEED_CONTRIBUTIONS, 1 / 200),
    }[instrument]
    paths = {n: base[n] + points * each * (base.years >= start) for n, each in step.items()}
    return float(run(replace(base, values={**base.values, **paths})).yearly["fund_ratio"][year])


def _raise(value: float, start: int, per_year: float | None = None) -> dict[str, Any]:
    transition = {} if per_year is None else {"per_year": per_year}
    return {"reform": {"value": value, "start": start, **transition}}


DEBT, VAT = "fund_debt_real_interest", web_export.NEED_VAT
WAGES = {name: _raise(0.045, 2040) for name in web_export.NEED_CONTRIBUTIONS}


@pytest.mark.parametrize(
    ("based_on", "values", "start", "year"),
    [
        pytest.param("base", {}, 2030, 2050, id="without a setting"),
        pytest.param("low", {}, 2030, 2070, id="beyond the end of the slider"),
        pytest.param("low", {DEBT: 0.05}, 2030, 2070, id="debt at 5 percent"),
        pytest.param("low", {DEBT: 0.0}, 2030, 2100, id="debt at 0 percent"),
        pytest.param("low", {"fund_real_return": {"support": 0.015}}, 2030, 2050, id="low return"),
        pytest.param("base", {VAT: _raise(1.8, 2040)}, 2030, 2050, id="own VAT from 2040 on"),
        pytest.param("base", {VAT: _raise(1.8, 2030, 0.1)}, 2030, 2050, id="own VAT in steps"),
        pytest.param("base", {VAT: 1.8}, 2030, 2050, id="own VAT as a number"),
        pytest.param("base", WAGES, 2030, 2050, id="own contribution from 2040 on"),
    ],
)
def test_the_financing_need_hits_the_target_in_a_run_of_its_own(
    based_on: str, values: dict[str, Any], start: int, year: int
) -> None:
    """The points shown, paid from the start shown on top of the settings, end on 100 percent."""
    need = calculate(based_on, values, {"start": start, "year": year})["financing_need"]
    assert need["gap"] is True
    for instrument in ("vat_points", "contribution_points"):
        reached = _reached(based_on, values, instrument, need[instrument], start, year)
        assert reached == pytest.approx(100.0, abs=web_export.NEED_TOLERANCE), instrument


def test_the_fund_is_a_straight_line_in_the_points_only_while_it_has_money() -> None:
    """Without help the fund of the base case is empty before 2050, and an empty fund has no costs
    of management. The first half point therefore moves it a little more than the next two, which
    move it by the same amount. A single run and a rule of three would miss the target."""
    ratios = [_reached("base", {}, "vat_points", points, 2030, 2050) for points in (0, 0.5, 1, 1.5)]
    steps = [after - before for before, after in pairwise(ratios)]
    assert steps[1] == pytest.approx(steps[2], rel=1e-9)
    assert 1e-4 < steps[0] / steps[1] - 1 < 1e-3


def test_without_a_gap_the_financing_need_says_so() -> None:
    data = web_export.inputs()
    yearly = run(resolve(data.parameter_set, "high", data.tables)).yearly
    result = web_export.financing_need("high", {}, yearly, target=50.0)
    assert result["gap"] is False
    assert result["vat_points"] == 0.0 and result["contribution_points"] == 0.0


def test_the_financing_need_depends_on_the_settings_and_names_the_set_instrument() -> None:
    base = calculate("base", {})["financing_need"]
    raised = calculate("base", {"reference_age_men": 66.0})["financing_need"]
    assert raised["vat_points"] != base["vat_points"]
    value = {web_export.NEED_VAT: {"reform": {"value": 1.9, "start": 2030}}}
    setting = calculate("base", value)["financing_need"]
    assert setting["on_top_of"] == [web_export.NEED_VAT]


def test_the_financing_need_refuses_a_start_after_the_target_year() -> None:
    with pytest.raises(ValueError, match="Zieljahr"):
        calculate("base", {}, {"start": 2060, "year": 2050})


def test_the_gap_columns_hold_the_negative_result_and_the_points() -> None:
    """The cut of the expenditure is the gap over one minus the share of the Confederation, which
    pays 20.2 percent of the expenditure and so pays less when it falls (Art. 103 AHVG)."""
    yearly = calculate("base", {})["yearly"]
    gap = yearly["financing_gap_2025_prices"]
    result = yearly["pay_as_you_go_result_2025_prices"]
    cut = yearly["financing_gap_expenditure_cut_2025_prices"]
    assert all(g == pytest.approx(max(0.0, -r)) for g, r in zip(gap, result, strict=True))
    assert cut == pytest.approx([g / (1 - 0.202) for g in gap])
    assert all(v >= 0 for v in yearly["financing_gap_vat_points"])
    assert all(v >= 0 for v in yearly["financing_gap_contribution_points"])
