"""Cap on the two old-age pensions of a married couple (decision C-3.11)."""

from __future__ import annotations

import itertools
import json
from dataclasses import replace
from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model.benefits.couple_cap import lift_of_new_pensions, lifted, share_undone
from ahv_model.model import run
from ahv_model.parameters import resolve
from ahv_model.web_export import calculate, inputs, slider_scenario
from tests.helpers import load_script

SCRIPT = load_script("plafonierung")
START = 2030
LIFT_COLUMNS = ["couple_cap_lift_men", "couple_cap_lift_women"]


@cache
def yearly(values_json: str = "{}") -> pd.DataFrame:
    """The yearly table of a run with settings of the website, cached by their JSON."""
    data = inputs()
    scenario = slider_scenario(data.parameter_set, "base", json.loads(values_json))
    return run(resolve(data.parameter_set, scenario or "base", data.tables)).yearly


def cap_from(cap: float, start: int = START, per_year: float | None = None) -> str:
    reform: dict[str, float] = {"value": cap, "start": start}
    if per_year is not None:
        reform["per_year"] = per_year
    return json.dumps({"couple_pension_cap_factor": {"reform": reform}})


def cost(values_json: str, column: str = "expenditure") -> pd.Series:
    """Change of a column against the base case, million francs."""
    return yearly(values_json)[column] - yearly()[column]


def parameter(name: str) -> float:
    return float(inputs().parameter_set[name].value or 0.0)


# ---- the base case ----------------------------------------------------------------------------


def test_the_current_cap_lifts_no_pension() -> None:
    base = yearly()
    for column in LIFT_COLUMNS:
        assert (base[column] == 0.0).all()


def test_a_cap_equal_to_current_law_changes_nothing_to_the_last_bit() -> None:
    """A reform to 150 percent is the base case, bit for bit."""
    same = yearly(cap_from(1.5))
    pd.testing.assert_frame_equal(same, yearly(), check_exact=True)


def test_without_a_lift_the_levels_stay_the_same_object_values() -> None:
    level = np.array([[[1.4, 1.6], [1.5, 1.7]]])
    result = lifted(level, np.zeros((1, 2)), np.array([2.0]))
    assert np.array_equal(result, level)


# ---- the form: costs of the Federal Council ---------------------------------------------------


def test_the_form_is_the_least_squares_fit_to_the_tables_of_the_federal_council() -> None:
    assert SCRIPT.fitted_form() == parameter("couple_cap_form")


@pytest.mark.parametrize("table", ["COST_2030", "COST_2035"])
def test_the_form_meets_each_cost_of_the_federal_council_within_two_and_a_half_points(
    table: str,
) -> None:
    costs = getattr(SCRIPT, table)
    for cap, amount in costs.items():
        share = float(share_undone(np.array([cap]), 1.5, parameter("couple_cap_form"))[0])
        assert abs(share - amount / costs[2.0]) < 0.025


def test_the_form_gives_the_couples_no_longer_capped_like_the_federal_council() -> None:
    """At 160, 180 and 190 percent 19, 64 and 78 percent of the capped couples are no longer capped."""
    k = parameter("couple_cap_form")
    still = {1.6: 0.81, 1.8: 0.36, 1.9: 0.22}
    for cap, share in still.items():
        x = (cap - 1.5) / 0.5
        assert abs((1 - x) ** (k - 1) - share) < 0.07


def test_a_cap_of_twice_the_maximum_pension_undoes_the_whole_cut() -> None:
    assert share_undone(np.array([2.0]), 1.5, 1.94)[0] == 1.0
    assert share_undone(np.array([1.5]), 1.5, 1.94)[0] == 0.0


def test_a_cap_below_current_law_stops_the_run() -> None:
    with pytest.raises(ValueError, match=r"C-3\.11"):
        share_undone(np.array([1.5, 1.4]), 1.5, 1.94)


# ---- share and trend from the statistics ------------------------------------------------------


def test_the_shares_are_the_capped_couples_over_the_old_age_pensions_of_2025() -> None:
    assert round(SCRIPT.share_2025(SCRIPT.PENSIONS_MEN), 4) == parameter("couple_cap_share_men")
    assert round(SCRIPT.share_2025(SCRIPT.PENSIONS_WOMEN), 4) == parameter("couple_cap_share_women")


def test_the_trends_are_the_slopes_of_the_couples_share_2015_to_2024() -> None:
    assert round(SCRIPT.share_trend(SCRIPT.PENSIONS_MEN), 4) == parameter(
        "couple_cap_share_trend_men"
    )
    assert round(SCRIPT.share_trend(SCRIPT.PENSIONS_WOMEN), 4) == parameter(
        "couple_cap_share_trend_women"
    )


# ---- calibration against the Federal Council --------------------------------------------------


def test_lifting_the_cap_from_2030_costs_the_share_of_the_federal_council_in_2030() -> None:
    """3843 of 62 978 million francs, 6.10 percent of the expenditure (annex of the message)."""
    share = cost(cap_from(2.0))[START] / yearly()["expenditure"][START]
    assert abs(share - SCRIPT.target_share()) < 0.0001


def test_the_amount_of_2030_is_within_three_percent_of_the_federal_council() -> None:
    """4112 million francs at current prices; the model computes lower expenditure (−2.4 percent)."""
    amount = cost(cap_from(2.0))[START]
    assert abs(amount / SCRIPT.LIFTING_CURRENT_PRICES[START] - 1) < 0.03


def test_the_path_2031_to_2035_follows_the_federal_council_within_a_tenth_of_a_point() -> None:
    lifted_cost = cost(cap_from(2.0))
    base = yearly()["expenditure"]
    for year, amount in SCRIPT.LIFTING_BY_YEAR.items():
        council = amount / SCRIPT.EXPENDITURE_WITHOUT[year]
        assert abs(lifted_cost[year] / base[year] - council) < 0.001


def test_the_mean_cut_is_about_the_300_francs_of_the_federal_administration() -> None:
    assert 285 < SCRIPT.checks()["cut_francs_2023"] < 315


def test_the_calibration_of_the_file_is_the_one_of_the_script() -> None:
    current, _, calibrated = SCRIPT.calibrated_cut()
    assert calibrated == current


# ---- the effect -------------------------------------------------------------------------------


def test_the_effect_rises_with_the_cap_and_is_zero_at_150_percent() -> None:
    caps = np.round(np.arange(1.5, 2.0001, 0.05), 2)
    costs = [cost(cap_from(float(cap)))[START] for cap in caps]
    assert costs[0] == 0.0
    assert all(later > earlier for earlier, later in itertools.pairwise(costs))


def test_the_effect_starts_in_the_start_year() -> None:
    change = cost(cap_from(1.75))
    assert (change.loc[: START - 1] == 0.0).all()
    assert (change.loc[START:] > 0).all()


def test_a_transition_raises_the_cost_step_by_step() -> None:
    """From 150 to 200 percent in steps of 10 points per year: 200 percent in the fifth year.

    The cost is the same as at once from the sixth year on: the 13th pension of a year deducts the
    pensions of those who died, which come from the December before (decision C-5.3).
    """
    stepwise = cost(cap_from(2.0, per_year=0.1))
    at_once = cost(cap_from(2.0))
    assert all(0 < stepwise[year] < at_once[year] for year in range(START, START + 4))
    assert stepwise[START + 4] == pytest.approx(at_once[START + 4], rel=1e-3)
    assert stepwise[START + 5] == pytest.approx(at_once[START + 5], rel=1e-12)


def test_the_federal_contribution_follows_the_extra_expenditure() -> None:
    change = cost(cap_from(2.0))
    federal = cost(cap_from(2.0), "federal_contribution")
    rate = resolve(inputs().parameter_set, "base", inputs().tables)["federal_contribution_rate"]
    years = yearly().index
    for year in (START, 2040, 2070):
        share = federal[year] / change[year]
        assert share == pytest.approx(rate[list(years).index(year)], abs=1e-9)


def test_the_old_age_pensions_rise_and_the_survivors_pensions_do_not() -> None:
    change = cost(cap_from(2.0), "old_age_pensions_switzerland")
    assert change[START] > 0
    assert (cost(cap_from(2.0), "survivor_pensions") == 0.0).all()


def test_the_mean_pensions_stay_below_the_maximum_pension_at_200_percent() -> None:
    table = yearly(cap_from(2.0, start=2026))
    for column in ("mean_pension_switzerland_men", "mean_pension_switzerland_women"):
        assert (table[column] < 2.0).all()


@pytest.mark.parametrize("cap", [float(v) for v in np.round(np.arange(1.5, 2.0001, 0.05), 2)])
def test_every_step_of_the_slider_runs_without_a_stop_on_the_website(cap: float) -> None:
    values = {"couple_pension_cap_factor": {"reform": {"value": cap, "start": 2027}}}
    assert calculate("base", values)["yearly"]


@pytest.mark.parametrize("based_on", ["low", "high"])
def test_the_ends_of_the_slider_run_with_other_levers(based_on: str) -> None:
    values = {
        "couple_pension_cap_factor": {"reform": {"value": 2.0, "start": 2026, "per_year": 0.05}},
        "credit_effect_factor": {"reform": {"value": 2.0, "start": 2027}},
        "reference_age_women": {"reform": {"value": 67.0, "start": 2030, "per_year": 0.25}},
    }
    assert calculate(based_on, values)["yearly"]


# ---- edges: exactly 200 percent, every year, the base year ------------------------------------


@pytest.mark.parametrize("cap", [1.999, 2.0])
def test_a_cap_up_to_exactly_twice_the_maximum_pension_from_2026_runs(cap: float) -> None:
    table = yearly(cap_from(cap, start=2026))
    for column in ("expenditure", "new_pension_level_men", *LIFT_COLUMNS):
        assert np.isfinite(table[column]).all()
    assert (table.loc[2026:, LIFT_COLUMNS] > 0).all().all()


def test_the_base_year_is_never_lifted() -> None:
    table = yearly(cap_from(2.0, start=2026))
    first = table.index.get_loc(2025)
    assert np.array_equal(
        table.to_numpy(dtype=float)[first], yearly().to_numpy(dtype=float)[first], equal_nan=True
    )
    assert not table[LIFT_COLUMNS].to_numpy()[first].any()


def test_a_cap_of_200_percent_in_every_year_with_the_base_year_changes_nothing() -> None:
    """The slider end set in every year, the base year included: the base year then has no cap,
    so there is no cut in the statistics to undo, and nothing is lifted (no division by zero)."""
    data = inputs()
    parameters = resolve(data.parameter_set, "base", data.tables)
    values = {**parameters.values}
    values["couple_pension_cap_factor"] = np.full(len(parameters.years), 2.0)
    table = run(replace(parameters, values=values)).yearly
    assert (table[LIFT_COLUMNS] == 0.0).all().all()
    assert np.isfinite(table["new_pension_level_men"]).all()


# ---- only for new pensions ----------------------------------------------------------------------


def only_new(cap: float) -> str:
    return json.dumps({**json.loads(cap_from(cap)), "couple_cap_new_pensions_only": 1})


def test_the_switch_alone_changes_nothing_to_the_last_bit() -> None:
    switch = yearly(json.dumps({"couple_cap_new_pensions_only": 1}))
    pd.testing.assert_frame_equal(switch, yearly(), check_exact=True)


def test_only_cohorts_that_draw_from_the_start_year_on_get_the_raise() -> None:
    """Two years, ages 65 to 67, raise from the second year on: only the cohort of 65 is new."""
    stock = np.ones((2, 1, 68))
    result = lift_of_new_pensions(
        np.array([[0.0], [0.06]]), np.array([0.0, 1.0]), stock, entry_age=65, decline=0.0
    )
    assert not result[0].any()
    assert result[1, 0, 65:].tolist() == [0.06, 0.0, 0.0]


def test_the_age_profile_gives_the_youngest_cohort_more_than_the_mean() -> None:
    stock = np.zeros((1, 1, 90))
    stock[0, 0, 65:] = np.linspace(2.0, 0.5, 25)
    result = lift_of_new_pensions(np.array([[0.05]]), np.array([1.0]), stock, 65, 0.031)
    young_first = result[0, 0, 65:]
    assert not young_first[1:].any()  # the first year of the model: only the cohort of 65 is new
    assert young_first[0] > 0.05
    weights = np.exp(-0.031 * np.arange(25))
    mean = (stock[0, 0, 65:] * weights).sum() / stock[0, 0, 65:].sum()
    assert young_first[0] == pytest.approx(0.05 / mean)


def test_the_age_profile_is_the_one_of_the_script_and_meets_the_bsv() -> None:
    """Fitted to the series of the BSV of 9 December 2026, 2030 to 2040 (234 to 2290 million francs),
    counted like the BSV: every year within 8 percent. The older profile of 0.031 misses 2030 by a
    third. The model itself pays the new pensions of a year for half of it on average."""
    decline = parameter("couple_cap_age_decline")
    assert SCRIPT.calibrated_decline() == decline
    as_the_bsv = SCRIPT.new_only_as_the_bsv_counts(decline)
    for year, value in SCRIPT.NEW_ONLY_2026.items():
        assert as_the_bsv[year] == pytest.approx(value, rel=0.08), year
    assert SCRIPT.distance_to_the_bsv(0.031) > 4 * SCRIPT.distance_to_the_bsv(0.005)
    own = cost(only_new(2.0), "expenditure_2025_prices")
    assert own[2030] / as_the_bsv[2030] == pytest.approx(0.5, abs=0.03)


def test_the_cost_of_new_pensions_only_grows_to_the_cost_for_all_pensions() -> None:
    part = cost(only_new(2.0)).loc[START:] / cost(cap_from(2.0)).loc[START:]
    assert (part.loc[2030:2060].diff().iloc[1:] > 0).all()
    assert part[2030] < 0.1
    assert part[2080] == pytest.approx(1.0, abs=0.002)
    assert not cost(only_new(2.0)).loc[: START - 1].any()


@pytest.mark.parametrize("cap", [1.55, 1.75, 2.0])
def test_the_new_pensions_only_run_without_a_stop(cap: float) -> None:
    table = yearly(only_new(cap))
    assert (table["fund_ratio"].notna()).all()
