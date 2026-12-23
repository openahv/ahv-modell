"""Tests of the test against the past (``src/ahv_model/hindcast.py``): inputs and methods.

The results themselves (errors, thresholds) are not fixed here; the chapter «Validierung» shows them
(``tests/test_hindcast_report.py`` holds the verdicts).
"""

from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd
import pytest

from ahv_model import hindcast, paths
from ahv_model.benefits.pension_level import deviation_of_the_structure
from ahv_model.demography.inputs import observed_population, oldest_age
from ahv_model.hindcast import (
    FIXED_AT_START,
    GROUP_PARAMETERS,
    GROUPS,
    START_LEVELS,
    TREND_PARAMETERS,
    VAT_LINK,
    Law,
    Plan,
    PlanRun,
    Threshold,
    accounting_breaks,
    bsv_forecast,
    check_threshold,
    decomposition,
    error_statistics,
    expenditure_with_flat_thirteenth,
    fund_split,
    hindcast_inputs,
    hindcast_tables,
    law_of_then,
    load_plan,
    plan_run_of_test_c,
    real_growth,
    run_errors,
    scenario_file,
    trends_until,
)
from ahv_model.model import load_inputs, run
from ahv_model.parameters import (
    PROJECTED_ONLY,
    ModelYears,
    ParameterError,
    ResolvedParameters,
    Scenario,
)
from ahv_model.px import PxTable
from ahv_model.reference import load_reference


@pytest.fixture(scope="module")
def plan() -> Plan:
    return load_plan()


def run_of(plan: Plan, start_year: int) -> PlanRun:
    return next(entry for entry in plan.runs if entry.start_year == start_year)


def test_plan_names_every_start_year_with_its_files(plan: Plan) -> None:
    assert [entry.start_year for entry in plan.runs] == [2015, 2017, 2019, 2021, 2023]
    assert {entry.start_year for entry in plan.runs if entry.required} == {2015, 2019}
    assert [threshold.id for threshold in plan.thresholds] == ["b1", "b2", "b3"]
    for entry in plan.runs:
        assert scenario_file("rueckrechnung", entry.start_year).is_file()
        assert scenario_file("vergangenheit", entry.start_year).is_file()
        assert entry.price_basis_year in (entry.start_year, entry.start_year + 1)


def test_hindcast_tables_cover_the_years_of_the_runs() -> None:
    tables = hindcast_tables()
    assert tables["population_bfs_2015"].years.tolist() == list(range(2015, 2026))
    assert tables["population_bfs_2020"].years.tolist() == list(range(2019, 2041))
    for vintage in (2015, 2020):
        rates = tables[f"labour_force_participation_bfs_{vintage}"]
        assert rates.values.shape[1:] == (2, 70)
        assert (rates.values > 0).all()
        assert (rates.values <= 100).all()


def test_with_every_input_actual_the_run_is_the_back_calculation(plan: Plan) -> None:
    """All groups actual and the law of later give test a.

    With the rule of the base case the values and tables are those of test a. In the run of the
    plan only the index levels of the start year differ (:data:`START_LEVELS`); the minimum
    pension follows the ordinances in every year, so the run gives the same results.
    """
    beside = replace(plan, index_from="last_ordinance")
    combined = hindcast_inputs(run_of(plan, 2019), beside, "later", frozenset(GROUPS))
    back = load_inputs(scenario_file("rueckrechnung", 2019))
    of_plan = hindcast_inputs(run_of(plan, 2019), plan, "later", frozenset(GROUPS))
    pd.testing.assert_frame_equal(
        run(of_plan, "actual").yearly, run(back, "actual").yearly, check_exact=True
    )
    assert combined.years.tolist() == back.years.tolist()
    for name, values in back.values.items():
        np.testing.assert_array_equal(combined.values[name], values, err_msg=name)
    assert combined.tables.keys() == back.tables.keys()
    for name, table in back.tables.items():
        np.testing.assert_array_equal(combined.tables[name].values, table.values, err_msg=name)


def test_inputs_of_the_time_replace_what_the_back_calculation_knows_later(plan: Plan) -> None:
    plan_run = run_of(plan, 2015)
    then = hindcast_inputs(plan_run, plan, "later")
    back = load_inputs(scenario_file("rueckrechnung", 2015))
    tables = hindcast_tables()
    assert then.tables["population_observed"] is tables["population_bfs_2015"]
    assert (
        then.tables["labour_force_participation"] is tables["labour_force_participation_bfs_2015"]
    )
    for name in FIXED_AT_START["population"]:
        assert (then.values[name] == back.values[name][0]).all()
    assert (then.values[VAT_LINK] == 2016).all()
    assert not np.allclose(then["inflation"][1:], back["inflation"][1:])
    np.testing.assert_array_equal(then["ahv_income_start"], back["ahv_income_start"])
    np.testing.assert_array_equal(then["pension_calibration"], back["pension_calibration"])


def test_minimum_pension_stays_on_the_ordinance_of_the_start_year(plan: Plan) -> None:
    then = hindcast_inputs(run_of(plan, 2019), plan, "later")
    assert set(then["minimum_pension"]) == {1185.0}
    assert set(then["pension_index"]) == {215.5}
    assert then["pension_index_wage_component"][0] == pytest.approx(240.0)
    assert then["pension_index_price_component"][0] == pytest.approx(191.0)


def test_law_of_then_keeps_the_start_year_and_the_old_reference_age(plan: Plan) -> None:
    plan_run = run_of(plan, 2015)
    later = hindcast_inputs(plan_run, plan, "later")
    then = law_of_then(later.values, plan_run, plan, later.years)
    for name in plan.reforms["staf"]:
        assert set(then[name]) == {later.values[name][0]}
    assert set(then["vat_ahv_standard_rate_points"]) == {1.0}
    for cohort in ("1961", "1962", "1963"):
        assert set(then[f"reference_age_women_cohort_{cohort}"]) == {64.0}
    assert set(then["widower_ruling_first_year"]) == {2026.0}
    assert then["contribution_rate_employee"][-1] < later.values["contribution_rate_employee"][-1]


def test_law_of_then_keeps_a_reform_the_version_knew(plan: Plan) -> None:
    plan_run = run_of(plan, 2019)
    later = hindcast_inputs(plan_run, plan, "later")
    then = law_of_then(later.values, plan_run, plan, later.years)
    for name in plan.reforms["staf"]:
        np.testing.assert_array_equal(then[name], later.values[name])
    assert set(then["vat_ahv_standard_rate_points"]) == {1.0}


def test_population_with_single_ages_beyond_the_open_class_is_summed() -> None:
    parameters = load_inputs(scenario_file("rueckrechnung", 2015))
    table = hindcast_tables()["population_bfs_2015"]
    with_scenario = type(parameters)(
        scenario=parameters.scenario,
        years=parameters.years,
        values=parameters.values,
        tables={**parameters.tables, "population_observed": table},
    )
    population = observed_population(with_scenario, 2020)
    open_age = oldest_age(parameters.tables["mortality_rates"])
    assert population.shape == (2, open_age + 1)
    assert population.sum() == pytest.approx(table.at_year(2020).sum())
    np.testing.assert_array_equal(population[:, :open_age], table.at_year(2020)[:, :open_age])


def test_bsv_at_current_prices_from_its_own_price_assumption(plan: Plan) -> None:
    """The method for the versions without a file at current prices, tried on 2020 and 2022."""
    frame = load_reference(paths.REFERENCE_DIR / "bsv_finanzperspektiven_jahrgaenge.csv")
    for start in (2019, 2021):
        plan_run = run_of(plan, start)
        forecast = bsv_forecast(plan_run)
        assert forecast is not None
        rows = frame[frame["vintage"].astype(str) == plan_run.bsv_vintage]
        prices = rows[rows["quantity"] == "inflation"].set_index("year")["value"] / 100
        index = 1.0
        for year in forecast["vintage"].index:
            if year > plan_run.price_basis_year:
                index *= 1 + float(prices[prices.index <= year].iloc[-1])
            rebuilt = forecast["vintage"].loc[year, "expenditure"] * index
            published = forecast["current"].loc[year, "expenditure"]
            assert rebuilt == pytest.approx(published, rel=2e-4)


def test_fund_split_adds_up() -> None:
    table = pd.DataFrame(
        {
            "pay_as_you_go_result": [100.0, -50.0, 20.0],
            "pay_as_you_go_result_actual": [90.0, -40.0, 30.0],
            "investment_result": [500.0, 400.0, -100.0],
            "investment_result_actual": [600.0, -300.0, 900.0],
            "fund": [1600.0, 1950.0, 1870.0],
            "fund_actual": [1690.0, 1350.0, 2280.0],
        },
        index=[2016, 2017, 2018],
    )
    split = fund_split(table)
    total = split["pay_as_you_go_result"] + split["investment_result"] + split["rest"]
    np.testing.assert_allclose(total, split["fund"])
    assert split.loc[2018, "pay_as_you_go_result"] == pytest.approx(10 - 10 - 10)


def test_parts_of_the_decomposition_add_up_to_the_error_of_the_run(plan: Plan) -> None:
    """Each part is the contribution of an input of the time; together they are the error (i)."""
    parts = decomposition(run_of(plan, 2019), plan)
    keys = ["price_basis", "quantity", "year"]
    total = parts[parts["kind"] == "total"].set_index(keys)["error"]
    summed = parts[parts["kind"].isin(["step", "rest"])].groupby(keys)["error"].sum()
    np.testing.assert_allclose(summed.loc[total.index].to_numpy(), total.to_numpy(), atol=1e-12)


def test_accounting_breaks_lie_only_in_the_year_the_new_accounting_restates() -> None:
    """Entscheid V-2.3: the new accounting restates 2024; no other year has a break."""
    assert list(accounting_breaks().index) == [2024]


def made_up_errors() -> pd.DataFrame:
    """Expenditure errors of two start years, model (both laws) and BSV, prices of the version.

    Start 2015 reaches horizons 1 to 3, start 2017 horizon 1; only start 2015 has a BSV value
    at horizon 3.
    """
    rows = [
        ("model", "later", 2015, 2016, 1, 0.010),
        ("model", "later", 2015, 2017, 2, -0.020),
        ("model", "later", 2015, 2018, 3, 0.031),
        ("model", "later", 2017, 2018, 1, -0.015),
        ("model", "then", 2015, 2016, 1, 0.010),
        ("model", "then", 2015, 2018, 3, 0.040),
        ("model", "then", 2017, 2018, 1, -0.030),
        ("bsv", "then", 2015, 2016, 1, 0.005),
        ("bsv", "then", 2015, 2018, 3, 0.020),
        ("bsv", "then", 2017, 2018, 1, 0.010),
    ]
    frame = pd.DataFrame(rows, columns=["source", "law", "start_year", "year", "horizon", "error"])
    return frame.assign(price_basis="vintage", quantity="expenditure")


def made_up_threshold(statistic: str, law: str) -> Threshold:
    return Threshold(
        id="x",
        quantity="expenditure",
        law=law,  # type: ignore[arg-type]
        price_basis="vintage",
        statistic=statistic,
        limits=(((1, 2), 0.02), ((3,), 0.03)),
        margin_over_bsv=0.01,
        horizons=(1, 3),
        separate_years=(2017,),
        wording="",
    )


def test_every_error_counts_each_error_against_the_limit_of_its_horizon() -> None:
    """A value exactly on the limit lies within; only the law and price basis of the threshold."""
    result = check_threshold(made_up_threshold("every_error", "later"), made_up_errors())
    assert len(result.rows) == 4
    outside = result.rows[~result.rows["within"]]
    assert list(zip(outside["start_year"], outside["year"], strict=True)) == [(2015, 2018)]
    assert not result.passed
    assert result.passed_without_separate_years is False
    on_the_limit = made_up_errors().replace({0.031: 0.03})
    assert check_threshold(made_up_threshold("every_error", "later"), on_the_limit).passed


def test_mean_absolute_by_horizon_compares_only_start_years_with_both() -> None:
    result = check_threshold(
        made_up_threshold("mean_absolute_by_horizon", "then"), made_up_errors()
    )
    rows = result.rows.set_index("horizon")
    assert rows.loc[1, "model"] == pytest.approx((0.010 + 0.030) / 2)
    assert rows.loc[1, "bsv"] == pytest.approx((0.005 + 0.010) / 2)
    assert rows.loc[1, "limit"] == pytest.approx(0.0075 + 0.01)
    assert rows.loc[3, "start_years"] == "2015"
    assert rows.loc[3, "model"] == pytest.approx(0.040)
    assert not rows.loc[3, "within"]
    assert not result.passed


def test_error_statistics_count_the_start_years_of_each_horizon() -> None:
    statistics = error_statistics(made_up_errors(), (1, 3))
    model = statistics[(statistics["source"] == "model") & (statistics["law"] == "later")]
    model = model.set_index("horizon")
    assert model.loc[1, "runs"] == 2
    assert model.loc[1, "mean"] == pytest.approx(-0.0025)
    assert model.loc[1, "mean_absolute"] == pytest.approx(0.0125)
    assert model.loc[1, "largest"] == pytest.approx(-0.015)
    assert model.loc[3, "runs"] == 1
    assert 2 not in set(statistics["horizon"])


def test_trends_by_the_rule_of_the_base_case_reproduce_the_base_case() -> None:
    """Measured up to 2025, the rule gives the trends of ``parameters/base.yaml`` (Entscheid C-3.6).

    The trend of the number of women abroad leaves 2025 out in the base case, because AHV 21 lowers
    that stock; up to 2023 no start year of the test is touched by it. The new pension of the men
    stops in 2024: their wives draw later in 2025 (Entscheid C-3.12). (1.5971 - 1.6139) / 5.
    """
    base = load_inputs("base")
    trends = trends_until(2025)
    for name in TREND_PARAMETERS:
        if name == "abroad_pension_count_ratio_trend_women":
            continue
        assert trends[name] == pytest.approx(base.at_start(name)), name
    assert trends["new_pension_trend_men"] == pytest.approx(-0.0034)
    assert trends["new_pension_trend_men"] == trends_until(2024)["new_pension_trend_men"]


def test_every_start_year_has_all_six_trends_from_its_own_data(plan: Plan) -> None:
    """Entscheid V-3.7: no trend falls back on the base case (cubes from 2001)."""
    for plan_run in plan.runs:
        trends = trends_until(plan_run.start_year)
        assert set(trends) == set(TREND_PARAMETERS)
        assert all(np.isfinite(value) for value in trends.values()), plan_run.start_year
    assert trends_until(2015) == pytest.approx(
        {
            "new_pension_trend_men": -0.0033,
            "new_pension_trend_women": -0.0020,
            "abroad_pension_ratio_trend_men": 0.0027,
            "abroad_pension_ratio_trend_women": 0.0013,
            "abroad_pension_count_ratio_trend_men": 0.0124,
            "abroad_pension_count_ratio_trend_women": 0.0063,
        }
    )


def without_years_after(cube: PxTable, last_year: int) -> PxTable:
    """The cube with every value of a year after ``last_year`` missing."""
    axis = list(cube.dimensions).index("Jahr")
    later = [i for i, year in enumerate(cube.dimensions["Jahr"]) if int(year) > last_year]
    values = cube.values.copy()
    np.moveaxis(values, axis, 0)[later] = np.nan
    return replace(cube, values=values)


def test_trends_use_no_value_after_the_start_year(monkeypatch: pytest.MonkeyPatch) -> None:
    original = hindcast._cube
    for start in (2015, 2023):
        expected = trends_until(start)
        monkeypatch.setattr(
            hindcast, "_cube", lambda source, s=start: without_years_after(original(source), s)
        )
        assert trends_until(start) == expected
        monkeypatch.setattr(hindcast, "_cube", original)


def test_trends_without_data_are_an_error(monkeypatch: pytest.MonkeyPatch) -> None:
    original = hindcast._cube
    monkeypatch.setattr(
        hindcast, "_cube", lambda source: without_years_after(original(source), 2012)
    )
    with pytest.raises(ParameterError, match="Trends bis 2015"):
        trends_until(2015)


def test_inputs_of_the_time_take_the_trends_up_to_the_start_year(plan: Plan) -> None:
    plan_run = run_of(plan, 2017)
    then = hindcast_inputs(plan_run, plan, "later")
    for name, trend in trends_until(2017).items():
        assert set(then[name]) == {trend}
    known_later = hindcast_inputs(plan_run, plan, "later", frozenset({"trends"}))
    back = load_inputs(scenario_file("rueckrechnung", 2017))
    for name in TREND_PARAMETERS:
        np.testing.assert_array_equal(known_later[name], back[name])


def test_start_year_of_test_c_runs_to_2040_with_the_law_of_2024(plan: Plan) -> None:
    plan_run = plan_run_of_test_c(plan)
    assert plan_run.start_year == 2023
    assert set(plan_run.law_then) == set(plan.reforms)
    parameters = hindcast_inputs(plan_run, plan, "later")
    assert int(parameters.years[-1]) == 2040
    assert parameters.tables["population_observed"].years[-1] == 2040
    assert set(parameters["minimum_pension"][:2]) == {1225.0}


def test_the_structural_change_of_the_time_is_the_scenario_of_the_run(plan: Plan) -> None:
    """New pensions follow the structural factor before 2040 only where it leaves the scenario
    (Entscheid C-3.7). In a run with the knowledge of the time the scenario is what the version of
    the BSV assumed, 0.3 percent for men and women in 2024. The path of the base case is knowledge
    of 2026 and has 0.6 percent for the women: measured against it, the expenditure of test c in
    2040 would be 0.16 percent lower."""
    parameters = hindcast_inputs(plan_run_of_test_c(plan), plan, "later")
    assert (deviation_of_the_structure(parameters) == 0).all()
    base = load_inputs("base")
    until_2025 = parameters.years <= 2025
    of_2026 = {
        name: np.where(until_2025, np.nan, base.scenario_paths[name][base.years == 2026][0])
        for name in PROJECTED_ONLY
    }
    assert set(of_2026["structural_factor_women"][~until_2025]) == {0.006}
    against = replace(parameters, scenario_paths={**parameters.scenario_paths, **of_2026})
    own, other = (
        run(inputs, "actual").yearly["expenditure"].to_dict()[2040]
        for inputs in (parameters, against)
    )
    assert other / own - 1 == pytest.approx(-0.0016, abs=0.00005)


def test_the_scenario_of_the_time_changes_no_run_that_ends_in_2025(plan: Plan) -> None:
    """Test b, the band of earlier forecasts and the rests of the simulation end with the last
    actual year. The BSV names the structural factor from 2026 on, so the runs stay the same bit
    for bit. Base, low, high and the back-calculation keep the path of their official scenario."""
    for plan_run in plan.runs:
        parameters = hindcast_inputs(plan_run, plan, "later", last_year=plan.last_actual_year)
        back = load_inputs(scenario_file("rueckrechnung", plan_run.start_year))
        assert all(np.isnan(back.scenario_paths[name]).all() for name in PROJECTED_ONLY)
        before = replace(parameters, scenario_paths=back.scenario_paths)
        pd.testing.assert_frame_equal(
            run(parameters, "actual").yearly, run(before, "actual").yearly, check_exact=True
        )
    for scenario in ("base", "low", "high"):
        official = load_inputs(scenario)
        for name in PROJECTED_ONLY:
            path = official.scenario_paths[name]
            assert np.isnan(path[0])
            np.testing.assert_array_equal(path[1:], official[name][1:])


OBSERVED_TABLES = (
    "population_observed",
    "labour_force_participation",
    "labour_force_participation_fte",
    "old_age_pensions_switzerland",
    "old_age_pension_sums_switzerland",
    "helplessness_allowance_sums",
    "cross_border_commuters_observed",
    "employed_persons_observed",
)
"""The tables of the back-calculation that hold observed values (statistics of 2026)."""
PERTURBATION = 1.01
"""Observed values after the start year one percent higher."""
OBSERVED_SERIES = tuple(name for names in GROUP_PARAMETERS.values() for name in names)
"""The series the back-calculation reads from the base case as actual values (inflation, real
wages, structural factors, life expectancy, minimum pension and pension index with the
components of the ordinances): the inputs of the time must replace every one of them."""


def perturbed_after(
    parameters: ResolvedParameters, names: list[str], start: int
) -> ResolvedParameters:
    """The parameters with the named values and the observed tables changed after a year."""
    later = parameters.years > start
    values = dict(parameters.values)
    for name in names:
        changed = values[name].copy()
        changed[later] *= PERTURBATION
        values[name] = changed
    tables = dict(parameters.tables)
    for name in OBSERVED_TABLES:
        table = tables[name]
        changed = table.values.copy()
        changed[table.years > start] *= PERTURBATION
        tables[name] = replace(table, values=changed)
    return replace(parameters, values=values, tables=tables)


@pytest.mark.parametrize("start", [2015, 2017, 2019, 2021, 2023])
def test_no_observed_value_after_the_start_year_changes_a_run(
    plan: Plan, start: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Every observed series of the back-calculation file (its time paths) and every observed
    table, 1 percent higher after the start year: no error of the main run changes, under either
    law. With every input actual (test a) the same change does change the errors, so the test
    reaches the inputs. A single value of the file is the value of the start year (or a start
    value) and holds in every year; it is no observation after the start year."""
    plan_run = run_of(plan, start)
    rolling = hindcast._scenario(scenario_file("rueckrechnung", start))
    series = sorted(
        {name for name, entry in rolling.overrides.items() if entry.path is not None}
        | set(OBSERVED_SERIES) - set(START_LEVELS)
    )
    assert series
    original = hindcast._resolved

    def perturbed(scenario: Scenario, years: ModelYears) -> ResolvedParameters:
        resolved = original(scenario, years)
        if scenario.id != rolling.id:
            return resolved
        return perturbed_after(resolved, series, start)

    laws: tuple[Law, ...] = ("then", "later")
    before = [run_errors(plan_run, plan, law) for law in laws]
    actual = run_errors(plan_run, plan, "later", frozenset(GROUPS))
    monkeypatch.setattr(hindcast, "_resolved", perturbed)
    for law, errors in zip(laws, before, strict=True):
        pd.testing.assert_frame_equal(run_errors(plan_run, plan, law), errors, check_exact=True)
    changed = run_errors(plan_run, plan, "later", frozenset(GROUPS))
    assert not np.allclose(changed["error"], actual["error"], rtol=0, atol=1e-6)


def test_flat_thirteenth_pension_adds_back_those_who_die_before_december(plan: Plan) -> None:
    parameters = hindcast_inputs(plan_run_of_test_c(plan), plan, "later")
    yearly = run(parameters, "actual").yearly
    flat = expenditure_with_flat_thirteenth(yearly, parameters["thirteenth_pension_twelfths"])
    mechanics = yearly["expenditure"].to_numpy(dtype=float)
    before = parameters.years < 2026
    np.testing.assert_allclose(flat[before], mechanics[before])
    old_age = yearly["old_age_pensions_switzerland"] + yearly["old_age_pensions_abroad"]
    np.testing.assert_allclose(
        (flat - mechanics + yearly["thirteenth_pension"].to_numpy())[~before],
        old_age.to_numpy()[~before] / 12,
    )


def test_real_growth_counts_seven_steps_between_eight_years() -> None:
    """From 100 in 2033 to 200 in 2040 the expenditure doubles in seven years: 10.409 percent a year,
    because 1.10409 to the seventh power is 2. What was before 2033 or in between does not count."""
    expenditure = pd.Series([7.0, 100.0, *[150.0] * 6, 200.0], index=range(2032, 2041))
    assert real_growth(expenditure) == pytest.approx(0.10409, abs=5e-6)
    one_percent = pd.Series(100 * 1.01 ** np.arange(8), index=range(2033, 2041))
    assert real_growth(one_percent) == pytest.approx(0.01)
