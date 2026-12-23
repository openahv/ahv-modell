"""Module C in the whole model: start values, calibration, comparison with the BSV, properties.

The numbers that the method report and the decisions C-1 to C-7 cite are fixed here, so the text cannot
drift away from the model. The formulas themselves are tested in ``test_benefits_formulas.py``,
``test_benefits_pensioners.py`` and ``test_benefits_other.py``.
"""

from dataclasses import replace
from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.benefits import BenefitsResults
from ahv_model.benefits.yearly_table import (
    MAY_BE_NEGATIVE,
    MEAN_PENSIONS,
    NOT_EVERY_YEAR,
    YEARLY_COLUMNS,
)
from ahv_model.demography import MEN, WOMEN
from ahv_model.model import Results, load_inputs, run
from ahv_model.parameters import ParameterSet, ResolvedParameters, load_parameter_set
from ahv_model.reference import load_reference
from ahv_model.sources import load_sources
from ahv_model.validation import (
    START_FOR_BSV,
    compare_expenditure_with_bsv,
    compare_minimum_pension_with_bsv,
    explain_expenditure_gap_with_bsv,
)

SCENARIOS = ("base", "low", "high")
ACCOUNTS = paths.REFERENCE_DIR / "ahv_betriebsrechnung_detail_2015_2025.csv"


@cache
def inputs(scenario: str) -> ResolvedParameters:
    return load_inputs(scenario)


@cache
def results(scenario: str) -> Results:
    return run(inputs(scenario))


def with_values(parameters: ResolvedParameters, **changes: float) -> ResolvedParameters:
    """The same parameters with some of them set to one value in every year, as a slider does:
    on a parameter with a time path the base year keeps its value (``resolve``)."""
    values = dict(parameters.values)
    for name, value in changes.items():
        values[name] = np.full(len(parameters.years), float(value))
        if parameter_set()[name].path is not None:
            values[name][0] = parameters.values[name][0]
    return replace(parameters, values=values)


@cache
def without(rule: str) -> Results:
    """The base case with one rule switched off, for a property that the rule overlays."""
    return run(with_values(inputs("base"), **{rule: 0}))


LATER_CUT = "couple_cut_follows_wife"
"""The cut of the husbands comes later when the wives draw later (decision C-3.12); it lifts the
pensions of men below 80 and is tested in ``test_later_couple_cut.py``."""

TWO_YEAR_ENDS = "amounts_from_two_year_ends"
"""Yearly amounts from the mean of two year ends (decision C-5.8); without it the December counts."""


def year_of(scenario: str, year: int) -> dict[str, float]:
    """The yearly results of one year as plain numbers."""
    yearly = results(scenario).yearly
    position = year - int(yearly.index[0])
    return {str(name): float(yearly[name].to_numpy()[position]) for name in yearly.columns}


def accounts_2025(quantity: str) -> float:
    """One item of the accounts of 2025 (accounting rules in force since 2025)."""
    reference = load_reference(ACCOUNTS)
    lines = reference[
        (reference["quantity"] == quantity)
        & (reference["year"] == 2025)
        & (reference["accounting"] == "ab 2025")
    ]
    return float(lines["value"].iloc[0])


# --------------------------------------------------------------------------------------
# The run
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_run_gives_every_intermediate_quantity_of_module_c(scenario: str) -> None:
    yearly = results(scenario).yearly
    assert set(YEARLY_COLUMNS) <= set(yearly.columns)
    every_year = [name for name in YEARLY_COLUMNS if name not in NOT_EVERY_YEAR]
    assert not yearly[every_year].isna().any().any()
    assert (yearly["expenditure"] > 0).all()


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_expenditure_is_the_sum_of_its_items(scenario: str) -> None:
    yearly = results(scenario).yearly
    ordinary = (
        yearly["old_age_pensions_switzerland"]
        + yearly["old_age_pensions_abroad"]
        + yearly["survivor_pensions"]
        + yearly["child_pensions"]
        + yearly["transition_supplements"]
    )
    np.testing.assert_allclose(yearly["ordinary_pensions"], ordinary, rtol=1e-12)
    total = (
        yearly["ordinary_pensions"]
        + yearly["thirteenth_pension"]
        + yearly["helplessness_allowances"]
        + yearly["other_expenditure"]
    )
    np.testing.assert_allclose(yearly["expenditure"], total, rtol=1e-12)


# --------------------------------------------------------------------------------------
# Start values: the model reproduces the pension statistics of December 2025
# --------------------------------------------------------------------------------------


def test_pensioners_2025_are_those_of_the_statistics() -> None:
    """Cube px-x-1305000000_101: 810 729 men and 1 007 429 women with an old-age pension in
    Switzerland. Younger than 65 are 7 306 men and 49 812 women: 38 112 more than in the cube by
    age, which counts 11 700 widows among the women from 65 on (decision C-1.6)."""
    pensioners = results("base").benefits.pensioners[0]
    assert pensioners[MEN].sum() == pytest.approx(810_729, abs=0.5)
    assert pensioners[WOMEN].sum() == pytest.approx(1_007_429, abs=0.5)
    assert pensioners[MEN, :65].sum() == pytest.approx(7_306, abs=0.5)
    assert pensioners[WOMEN, :65].sum() == pytest.approx(38_112 + 11_700, abs=0.5)


def test_pension_sums_2025_are_those_of_the_statistics() -> None:
    """Pensioners times mean pension times the minimum pension of 1260 francs gives the sums of
    December 2025: 1 588 758 (men) and 1 991 457 thousand francs (women)."""
    benefits = results("base").benefits
    sums = (benefits.pensioners[0] * benefits.pension_level[0]).sum(axis=1) * 1260 / 1000
    assert sums[MEN] == pytest.approx(1_588_758.418, rel=1e-8)
    assert sums[WOMEN] == pytest.approx(1_991_457.060, rel=1e-8)


def test_take_up_before_and_at_the_reference_age() -> None:
    """Men draw early at a rate of 6,4 percent (7 306 pensions on the men aged 63 and 64), women
    at 5,6 percent (cohorts 1957 to 1960). In the year of the reference age 91 percent of the men
    and of the women draw a pension: the women have the ratio of the men, 0,9115 / 0,9479, on the
    94,3 percent of a year later (decision C-1.6)."""
    profile = results("base").benefits.take_up_profile
    assert results("base").benefits.first_offset == -3
    assert profile[:, 0] == pytest.approx([0, 0])
    assert profile[MEN, 1] == pytest.approx(0.0636, abs=5e-5)
    assert profile[WOMEN, 1] == pytest.approx(0.056)
    assert profile[MEN, 3] == pytest.approx(0.9115, abs=5e-5)
    assert profile[WOMEN, 3] == pytest.approx(profile[WOMEN, 4] * profile[MEN, 3] / profile[MEN, 4])
    assert profile[WOMEN, 3] == pytest.approx(0.9064, abs=5e-5)


# --------------------------------------------------------------------------------------
# AHV 21
# --------------------------------------------------------------------------------------


def test_reference_age_of_women_by_cohort() -> None:
    """Women aged 64 at the end of 2025 were born in 1961 (64 years and three months), at the
    end of 2026 in 1962, at the end of 2027 in 1963, from 2028 on in 1964 or later (65)."""
    reference_age = results("base").benefits.reference_age
    assert reference_age[:5, WOMEN, 64] == pytest.approx([64.25, 64.5, 64.75, 65, 65])
    assert reference_age[:3, WOMEN, 65] == pytest.approx([64, 64.25, 64.5])
    assert (reference_age[:, MEN] == 65).all()


def test_women_below_65_with_a_pension_fall_to_those_who_draw_early() -> None:
    """From the end of 2028 on, women younger than 65 only have a pension if they draw it early.
    The cohorts 1961 to 1969 may do so from 62 on and do it more often (decision C-1.6). Once they
    are past 65, from the end of 2034 on, the rate of early drawing times the women aged 63 and 64
    is left."""
    base = results("base")
    below_65 = base.benefits.pensioners[:, WOMEN, :65].sum(axis=1)
    assert below_65[0] == pytest.approx(49_812, abs=0.5)
    assert (np.diff(below_65[:12]) < 0).all()
    early = base.benefits.take_up_profile[WOMEN, 1]
    women = base.demography.population.population[:, WOMEN]
    of_two_ages = early * (women[:, 63] + women[:, 64])
    np.testing.assert_allclose(below_65[9:20], of_two_ages[9:20])
    assert (below_65[3:9] > 1.2 * of_two_ages[3:9]).all()


def test_supplement_of_the_transition_cohorts_rises_and_fades() -> None:
    """The supplement starts in 2025 (cohort 1961), peaks in the mid 2030s when all nine cohorts
    draw it and fades as they die. It is not adjusted to prices."""
    supplements = results("base").yearly["transition_supplements"]
    assert supplements[2025] == pytest.approx(6.01, abs=0.01)
    assert 2033 <= int(supplements.to_numpy().argmax()) + 2025 <= 2037
    assert supplements.max() == pytest.approx(402, abs=1)
    assert supplements[2080] < 1


def test_supplement_goes_to_the_women_who_did_not_draw_early() -> None:
    """End of 2029 the cohorts 1961 to 1964 have reached their reference age. Of each, 13,8
    percent of the women drew early and have no supplement; the others receive 25, 50, 75 and
    100 percent of 116 francs, reduced to 95 percent for incomplete contribution periods. Abroad the
    supplements follow the pension sums of women (13,29 percent of those in Switzerland). The
    year 2029 pays for the mean of the women at the end of 2028 and of 2029."""
    base = results("base")
    population = base.demography.population.population[:, WOMEN]
    pensioners = base.benefits.pensioners[:, WOMEN]
    share = {1961: 0.25, 1962: 0.5, 1963: 0.75, 1964: 1.0}

    def weighted_women(year: int) -> float:
        position = year - 2025
        total = 0.0
        for cohort, part in share.items():
            age = year - cohort
            entitled = pensioners[position, age] - 0.138 * population[position, age]
            total += part * max(entitled, 0.0)
        return total

    by_hand = 12 * 116 * 0.95 * (1 + 0.13295) * (weighted_women(2028) + weighted_women(2029)) / 2
    assert base.yearly["transition_supplements"][2029] * 1e6 == pytest.approx(by_hand, rel=1e-4)


def test_supplement_follows_its_two_assumptions() -> None:
    """Nobody draws early and everybody has the full contribution period: the supplements are
    higher. With a contribution ratio of 0,9 they are 0,9 / 0,95 of the base case."""
    base = results("base").yearly["transition_supplements"]
    parameters = inputs("base")
    all_entitled = run(with_values(parameters, transition_supplement_early_share=0))
    assert (
        all_entitled.yearly["transition_supplements"].loc[2026:2060] > base.loc[2026:2060]
    ).all()
    reduced = run(with_values(parameters, transition_supplement_contribution_ratio=0.9))
    np.testing.assert_allclose(reduced.yearly["transition_supplements"], base * 0.9 / 0.95)


# --------------------------------------------------------------------------------------
# Minimum pension (decisions C-4.1 to C-4.5)
# --------------------------------------------------------------------------------------


def test_minimum_pension_is_that_of_the_bsv() -> None:
    """The BSV assumes 1260, 1280, 1280 and 1305 francs for 2026 to 2029 and 1490 francs for
    2040; the model gives the same. The mean of the BSV for 2030 to 2039 is 1396 francs, that of
    the model 1396.5: it knows the assumptions of the BSV only rounded to a tenth of a percent."""
    comparison = compare_minimum_pension_with_bsv(inputs("base")).set_index("period")
    for year in ("2026", "2027", "2028", "2029", "2040"):
        assert comparison.loc[year, "model"] == comparison.loc[year, "reference"]
    assert comparison.loc["2030-2039", "model"] == pytest.approx(1396.5)
    assert comparison.loc["2030-2039", "reference"] == 1396


def test_minimum_pension_is_adjusted_every_second_year_and_never_falls() -> None:
    pension = results("base").yearly["minimum_pension"]
    assert pension.loc[2027:2041].tolist() == [
        1280, 1280, 1305, 1305, 1340, 1340, 1375, 1375, 1415, 1415, 1455, 1455, 1490, 1490, 1535,
    ]  # fmt: skip
    assert (pension.diff().dropna() >= 0).all()
    assert (pension % 5 == 0).all()


def test_minimum_pension_without_lag_misses_the_bsv() -> None:
    """Without the lag of one year the pension of 2029 would be 1325 instead of 1305 francs."""
    no_lag = run(with_values(inputs("base"), pension_index_lag_years=0)).yearly
    assert no_lag.loc[2029, "minimum_pension"] == 1325


def test_inflation_above_four_percent_brings_the_adjustment_forward() -> None:
    """Prices rise by 5 percent in 2029: the pension is adjusted in 2030 although it was
    adjusted in 2029, and the next regular adjustment follows two years later."""
    parameters = inputs("base")
    inflation = parameters["inflation"].copy()
    inflation[parameters.years == 2029] = 0.05
    pension = run(replace(parameters, values={**parameters.values, "inflation": inflation}))
    pension = pension.yearly["minimum_pension"]
    assert pension[2029] == 1305
    assert pension[2030] > pension[2029]
    assert pension[2031] == pension[2030]
    assert pension[2032] > pension[2031]


# --------------------------------------------------------------------------------------
# Calibration: the accounts of 2025
# --------------------------------------------------------------------------------------


def test_expenditure_2025_meets_the_accounts_item_by_item() -> None:
    """Ordinary pensions 52 092,06, helplessness allowances 732,26, total 53 334,92 million
    francs; the other expenditure is the rest, 510,60 million francs."""
    yearly = year_of("base", 2025)
    assert yearly["ordinary_pensions"] == pytest.approx(
        accounts_2025("ordinary_pensions"), abs=0.02
    )
    assert yearly["helplessness_allowances"] == pytest.approx(
        accounts_2025("helplessness_allowances")
    )
    assert yearly["expenditure"] == pytest.approx(accounts_2025("expenditure"), abs=0.02)
    assert yearly["other_expenditure"] == pytest.approx(510.60, abs=0.01)
    assert yearly["thirteenth_pension"] == 0


def test_calibration_factor_is_close_to_one() -> None:
    """Without the factor the pensions of 2025 (twelve times the mean of the pensions of December
    2024 and 2025, decision C-5.8) are 0,35 percent below the accounts. The factor is the booked
    pensions less the supplements of the transition cohorts, which the model computes apart,
    divided by twelve times that mean."""
    parameters = inputs("base")
    assert parameters.at_start("pension_calibration") == pytest.approx(1.003481)
    uncalibrated = run(with_values(parameters, pension_calibration=1)).yearly
    booked = accounts_2025("ordinary_pensions")
    ratio = float(uncalibrated["ordinary_pensions"][2025]) / booked
    assert ratio == pytest.approx(0.99653, abs=1e-5)
    supplements = float(uncalibrated["transition_supplements"][2025])
    of_the_mean = float(uncalibrated["ordinary_pensions"][2025]) - supplements
    assert (booked - supplements) / of_the_mean == pytest.approx(1.003481, abs=5e-7)


def test_pension_items_2025_against_the_statistics() -> None:
    """Old-age pensions in Switzerland are 82,1 percent of the ordinary pensions of 2025, those
    paid abroad 13,1 percent; survivors' pensions 4,2 and children's pensions 0,6 percent."""
    yearly = year_of("base", 2025)
    share = {name: value / yearly["ordinary_pensions"] for name, value in yearly.items()}
    assert share["old_age_pensions_switzerland"] == pytest.approx(0.8209, abs=5e-4)
    assert share["old_age_pensions_abroad"] == pytest.approx(0.1308, abs=5e-4)
    assert share["survivor_pensions"] == pytest.approx(0.0424, abs=5e-4)
    assert share["child_pensions"] == pytest.approx(0.0057, abs=5e-4)


# --------------------------------------------------------------------------------------
# Comparison with the BSV (decision D-4.1: the tolerance is a threshold)
# --------------------------------------------------------------------------------------


def test_expenditure_against_the_bsv() -> None:
    """Started like the BSV from the population of the BFS scenario (decision D-4.2), the
    expenditure lies between −0,66 (2032) and +0,69 percent (2040) off the BSV: 15 of 15 years
    within the threshold of 1 percent."""
    comparison = compare_expenditure_with_bsv(inputs("base")).set_index("year")
    assert comparison.index.tolist() == list(range(2026, 2041))
    in_percent = [-0.03, -0.02, -0.05, -0.37, -0.45, -0.54, -0.66, -0.63]
    in_percent += [-0.37, -0.26, -0.16, 0.01, 0.27, 0.49, 0.69]
    np.testing.assert_allclose(comparison["deviation"] * 100, in_percent, atol=0.006)
    assert comparison["deviation"].idxmin() == 2032
    assert int(comparison["within"].sum()) == 15
    assert comparison.index[~comparison["within"]].tolist() == []


def test_expenditure_against_the_bsv_with_the_start_of_the_bfs_scenario() -> None:
    """Started like the BSV from the population of the BFS scenario at the end of 2025 instead
    of the observed one, the expenditure lies lower: 15 of 15 years within the threshold, 2040
    with +0,69 percent the furthest off. The observed population gives 15 of 15 years within,
    from −0,51 (2032) to +0,88 percent (2040)."""
    comparison = compare_expenditure_with_bsv(inputs("base"), "bfs_scenario").set_index("year")
    observed = compare_expenditure_with_bsv(inputs("base"), "observed").set_index("year")
    assert (comparison["deviation"] < observed["deviation"]).all()
    assert int(comparison["within"].sum()) == 15
    outside = comparison.index[~comparison["within"]].tolist()
    assert outside == []
    assert comparison.loc[2040, "deviation"] == pytest.approx(0.00691, abs=5e-5)
    assert observed["within"].all()
    assert observed["deviation"].idxmin() == 2032
    assert observed.loc[2032, "deviation"] == pytest.approx(-0.00513, abs=5e-5)
    assert observed.loc[2040, "deviation"] == pytest.approx(0.00881, abs=5e-5)


def test_thirteenth_pension_against_the_bsv() -> None:
    """The 13th old-age pension lies 0,11 to 1,38 percent below the cost that the BSV shows (start
    with the population of the BFS scenario), most in 2033: year by year the gap of the old-age
    pensions as a whole. A share of 1,6 to 1,7 percent of the old-age pensions goes to persons
    who die before December and brings no 13th pension."""
    gap = explain_expenditure_gap_with_bsv(inputs("base"))
    in_percent = [-0.12, -0.16, -0.25, -0.73, -0.94, -1.14, -1.35, -1.38]
    in_percent += [-1.13, -1.04, -0.88, -0.61, -0.48, -0.24, -0.11]
    np.testing.assert_allclose(gap["thirteenth_deviation"] * 100, in_percent, atol=0.006)
    assert gap["thirteenth_deviation"].idxmin() == 2033
    np.testing.assert_allclose(gap["gap"], gap["gap_thirteenth"] + gap["gap_other"])
    no_entitlement = results("base").yearly.loc[2026:2040, "thirteenth_pension_no_entitlement"]
    assert no_entitlement.min() == pytest.approx(0.0163, abs=2e-4)
    assert no_entitlement.max() == pytest.approx(0.0171, abs=2e-4)


def test_the_calibration_factor_raises_the_thirteenth_pension() -> None:
    """The calibration factor also scales the 13th old-age pension (decision C-5.2). Started like
    the BSV from the population of the BFS scenario, it raises the pension by 14 million francs in
    2026, 17 in 2032 and 21 in 2040 (0,02 percent of the expenditure). Against the cost the BSV
    shows, the 13th pension of 2026 lies 0,12 percent below with the factor and 0,47 percent
    below without it. The method report cites these numbers."""
    parameters = inputs("base")
    yearly = run(parameters, START_FOR_BSV).yearly
    factor = pd.Series(parameters["pension_calibration"], index=yearly.index)
    raised = yearly["thirteenth_pension"] * (1 - 1 / factor)
    assert [round(raised[year]) for year in (2026, 2032, 2040)] == [14, 17, 21]
    share = raised / yearly["expenditure"]
    assert all(round(100 * share[year], 2) == 0.02 for year in (2026, 2032, 2040))
    deviation = explain_expenditure_gap_with_bsv(parameters)["thirteenth_deviation"][2026]
    assert round(100 * deviation, 2) == -0.12
    assert round(100 * ((1 + deviation) / factor[2026] - 1), 2) == -0.47


def test_first_thirteenth_pension_in_2026() -> None:
    """2026: one twelfth of the old-age pensions of the year that went to persons who are still
    alive in December."""
    yearly = year_of("base", 2026)
    old_age = yearly["old_age_pensions_switzerland"] + yearly["old_age_pensions_abroad"]
    expected = old_age * (1 - yearly["thirteenth_pension_no_entitlement"]) / 12
    assert yearly["thirteenth_pension"] == pytest.approx(expected)
    assert yearly["thirteenth_pension"] == pytest.approx(4138, abs=1)


# --------------------------------------------------------------------------------------
# Properties (decisions C-3.1 and C-3.8)
# --------------------------------------------------------------------------------------


def test_pensions_in_minimum_pensions_do_not_depend_on_real_wage_growth() -> None:
    """New pensions are revalued with the pension index, not with wages (Art. 51bis AHVV): the
    mean pension measured in minimum pensions is the same with and without real wage growth."""
    base = results("base")
    flat = run(with_values(inputs("base"), real_wage_growth=0, real_wage_growth_after_2040=0))
    for column in ("mean_pension_switzerland_men", "mean_pension_switzerland_women"):
        np.testing.assert_allclose(flat.yearly[column], base.yearly[column], rtol=1e-12)
    np.testing.assert_allclose(flat.benefits.pension_level, base.benefits.pension_level)
    assert flat.yearly["minimum_pension"][2040] < base.yearly["minimum_pension"][2040]


def test_current_pensions_follow_the_minimum_pension() -> None:
    """A cohort keeps its pension in minimum pensions but for the ageing factor, whatever
    prices and wages do: in francs it grows with the minimum pension (without the later cut of
    the husbands, decision C-3.12)."""
    base = without(LATER_CUT)
    higher = {"inflation": 0.03, "inflation_after_2040": 0.03, LATER_CUT: 0}
    inflated = run(with_values(inputs("base"), **higher))
    level = base.benefits.pension_level
    first = base.benefits.first_observed_age
    factors = base.benefits.ageing_factors
    np.testing.assert_allclose(
        level[1:, :, first + 1 : first + 30],
        level[:-1, :, first : first + 29] * factors[:, :29],
    )
    np.testing.assert_allclose(inflated.benefits.pension_level, level)
    assert inflated.yearly["minimum_pension"][2040] > base.yearly["minimum_pension"][2040]


@pytest.mark.parametrize("year", [2027, 2029, 2039])
def test_current_pensions_in_francs_rise_with_the_minimum_pension(year: int) -> None:
    """Men aged 70 at the end of the year before: their mean pension in francs changes by the
    adjustment of the minimum pension times the ageing factor of the age 70 (2027: from 1260
    to 1280 francs, 2029: from 1280 to 1305 francs), without the later cut of the husbands."""
    base = without(LATER_CUT)
    position = year - 2025
    first = base.benefits.first_observed_age
    minimum = base.yearly["minimum_pension"].to_numpy()
    francs = base.benefits.pension_level[:, MEN] * minimum[:, None]
    ageing = base.benefits.ageing_factors[MEN, 70 - first]
    adjustment = minimum[position] / minimum[position - 1]
    assert francs[position, 71] == pytest.approx(francs[position - 1, 70] * adjustment * ageing)
    assert adjustment > 1


def test_children_pensions_follow_the_old_age_pensions_times_the_share_of_the_young() -> None:
    """Children's pensions in Switzerland and abroad: the number of old-age pensions of the place
    times the share of the persons under the age limit in the population, and the minimum
    pension (decision C-2.6). With an age limit of 18 the share is that under 18. That is the rule
    without the births, the ages and the income of the parents (``test_children.py``) and with the
    December for the whole year."""
    parents = ("growth_by_births", "follows_new_pension")
    simple = {f"child_pension_{rule}": 0 for rule in parents} | {"child_pensions_by_parents_age": 0}
    for limit in (25, 18):
        others = {"child_pension_age_limit": limit, TWO_YEAR_ENDS: 0, **simple}
        parameters = with_values(inputs("base"), **others)
        outcome = run(parameters)
        yearly = outcome.yearly
        population = outcome.demography.population.population
        young = population[:, :, :limit].sum(axis=(1, 2)) / population.sum(axis=(1, 2))
        drivers = {}
        for place in ("switzerland", "abroad"):
            count = (
                yearly[f"old_age_pensioners_{place}_men"]
                + yearly[f"old_age_pensioners_{place}_women"]
            ).to_numpy()
            drivers[place] = count * young / (count[0] * young[0])
        starts = {
            place: parameters.at_start(f"child_pension_sum_{place}_start") for place in drivers
        }
        in_minimum_pensions = sum(starts[place] * drivers[place] for place in drivers) / sum(
            starts.values()
        )
        scale = yearly["minimum_pension"].to_numpy() * parameters["pension_calibration"]
        children = (yearly["child_pensions"] - yearly["spouse_supplements"]).to_numpy()
        np.testing.assert_allclose(
            children / children[0], in_minimum_pensions * scale / scale[0], rtol=1e-9
        )


def test_new_pensions_follow_the_trend_until_2040_then_the_structural_factor() -> None:
    """Men: 1,5912 minimum pensions in 2025, 0,0034 less per year until 2040 (the mean yearly
    change from 2019 to 2024, decision C-3.5). After 2040 the level grows by η times the
    structural factor each year, at most to the maximum pension (decision C-3.7). The later cut of
    the husbands comes on top and is switched off here."""
    parameters = inputs("base")
    new_level = without(LATER_CUT).yearly["new_pension_level_men"]
    assert new_level[2025] == pytest.approx(1.5912, abs=5e-5)
    assert new_level[2040] == pytest.approx(new_level[2025] - 15 * 0.0034)
    position = list(parameters.years).index(2041)
    eta = parameters["new_pension_structure_elasticity"][position]
    sigma = parameters["structural_factor_men"][position]
    assert new_level[2041] == pytest.approx(new_level[2040] * (1 + eta * sigma))
    assert (new_level.loc[2041:].diff().dropna() >= 0).all()
    assert (new_level.to_numpy() <= parameters["maximum_pension_factor"]).all()


def test_pensions_abroad_follow_those_in_switzerland() -> None:
    """Men abroad: 19,44 percent of the pension sum of the men in Switzerland in 2025, 0,18
    percentage points more per year until 2040 (least-squares line through 2015 to 2025). Their
    number: 54,30 percent of the pensions of men in Switzerland, 0,32 percentage points less
    per year. The columns by year hold the mean of two year ends, so the December rule applies
    here (decision C-5.8)."""
    yearly = without(TWO_YEAR_ENDS).yearly
    ratio = (
        yearly["mean_pension_abroad_men"]
        * yearly["old_age_pensioners_abroad_men"]
        / (yearly["mean_pension_switzerland_men"] * yearly["old_age_pensioners_switzerland_men"])
    )
    assert ratio[2025] == pytest.approx(0.19442, abs=5e-6)
    assert ratio[2040] == pytest.approx(ratio[2025] + 15 * 0.0018)
    # after 2040 the ratio stays, plus the rise of the share of the commuters (decision C-6.2),
    # the same for both sexes, for the sums and for the numbers
    rise = yearly["old_age_pensions_abroad_commuters"] / yearly["old_age_pensions_switzerland"]
    assert rise[2040] == 0
    assert ratio[2100] == pytest.approx(ratio[2040] + rise[2100])
    count = yearly["old_age_pensioners_abroad_men"] / yearly["old_age_pensioners_switzerland_men"]
    assert count[2025] == pytest.approx(0.54302, abs=5e-6)
    assert count[2040] == pytest.approx(count[2025] - 15 * 0.0032)
    assert count[2100] == pytest.approx(count[2040] + rise[2100])


# --------------------------------------------------------------------------------------
# Reference age by cohort
# --------------------------------------------------------------------------------------


def test_higher_reference_age_moves_the_cohorts_that_follow_only() -> None:
    """Reference age of men 66 from 2030 on: the base year stays as it is, men who were 65
    before 2030 keep their pension, and men aged 65 at the end of 2030 only draw early.

    Behaviour follows the law fully and the window of early drawing moves along (pass-through 1,
    minimum age follows: the upper limit of decision C-1.4)."""
    parameters = inputs("base")
    path = parameters["reference_age_men"].copy()
    path[parameters.years >= 2030] = 66
    following = {
        "reference_age_pass_through": np.ones(len(parameters.years)),
        "reference_age_pass_through_labour": np.ones(len(parameters.years)),
        "early_withdrawal_minimum_age_shift": np.ones(len(parameters.years)),
    }
    later = run(
        replace(parameters, values={**parameters.values, "reference_age_men": path, **following})
    )
    base = results("base").benefits
    pensioners = later.benefits.pensioners
    np.testing.assert_allclose(pensioners[0], base.pensioners[0])
    np.testing.assert_allclose(pensioners[5, MEN, 66:], base.pensioners[5, MEN, 66:])
    early = base.take_up_profile[MEN, 1]
    men_65 = later.demography.population.population[5, MEN, 65]
    assert pensioners[5, MEN, 65] == pytest.approx(early * men_65)
    assert later.yearly["expenditure"][2025] == pytest.approx(
        results("base").yearly["expenditure"][2025]
    )


@pytest.mark.parametrize("sex", ["men", "women"])
@pytest.mark.parametrize("reference_age", [64.0, 66.0, 67.0, 70.0])
@pytest.mark.parametrize("first_year", [2025, 2026])
def test_another_reference_age_leaves_the_base_year_as_observed(
    sex: str, reference_age: float, first_year: int
) -> None:
    """A reference age of 64, 66, 67 or 70, in every year or from 2026 on: the pensions and the
    expenditure of 2025 stay those of the statistics and of the accounts, every later year has
    a possible value, and with a higher reference age the expenditure is never higher and from
    2030 on lower (with a lower one the other way round)."""
    parameters = inputs("base")
    name = f"reference_age_{sex}"
    path = parameters[name].copy()
    path[parameters.years >= first_year] = reference_age
    other = run(replace(parameters, values={**parameters.values, name: path}))
    base = results("base")
    np.testing.assert_allclose(other.benefits.pensioners[0], base.benefits.pensioners[0])
    np.testing.assert_allclose(other.benefits.reference_age[0], base.benefits.reference_age[0])
    assert other.yearly["expenditure"][2025] == pytest.approx(base.yearly["expenditure"][2025])
    assert_base_year_as_observed(other.benefits)
    assert_possible(other.benefits.yearly, parameters["maximum_pension_factor"])
    difference = (other.yearly["expenditure"] - base.yearly["expenditure"]).loc[2026:2060]
    saving = -difference if reference_age > 65 else difference
    assert (saving > -1e-6).all()
    assert (saving.loc[2030:] > 0).all()


def test_reference_age_in_every_year_is_the_same_as_from_the_year_after_the_base_year() -> None:
    """The base year is observed: 66 in every year and 66 from 2026 on give the same run."""
    parameters = inputs("base")
    path = parameters["reference_age_men"].copy()
    path[parameters.years >= 2026] = 66
    from_2026 = run(replace(parameters, values={**parameters.values, "reference_age_men": path}))
    every_year = run(with_values(parameters, reference_age_men=66))
    np.testing.assert_allclose(every_year.benefits.pensioners, from_2026.benefits.pensioners)
    np.testing.assert_allclose(every_year.yearly["expenditure"], from_2026.yearly["expenditure"])


def test_men_who_reached_65_by_2025_keep_their_reference_age() -> None:
    """Reference age of men 67 in every year: men born up to 1960 keep 65 and their pensions;
    men born in 1961 have 67 from 2026 on and draw at most early until the end of 2027.

    Behaviour follows the law fully and the window of early drawing moves along (decision C-1.4)."""
    later = run(
        with_values(
            inputs("base"),
            reference_age_men=67,
            reference_age_pass_through=1.0,
            reference_age_pass_through_labour=1.0,
            early_withdrawal_minimum_age_shift=1.0,
        )
    )
    base = results("base").benefits
    reference_age = later.benefits.reference_age
    assert (reference_age[0, MEN] == 65).all()
    assert (reference_age[1, MEN, 66:] == 65).all() and reference_age[1, MEN, 65] == 67
    np.testing.assert_allclose(later.benefits.pensioners[1, MEN, 66:], base.pensioners[1, MEN, 66:])
    early = base.take_up_profile[MEN, 1]
    men = later.demography.population.population[:, MEN]
    assert later.benefits.pensioners[1, MEN, 65] == pytest.approx(early * men[1, 65])
    assert later.benefits.pensioners[2, MEN, 66] == pytest.approx(early * men[2, 66])
    assert later.benefits.pensioners[3, MEN, 67] > 0.9 * men[3, 67]


def test_supplement_stays_with_the_cohorts_1961_to_1969() -> None:
    """A higher reference age of women from 2040 on concerns later cohorts: the supplements of
    the transition cohorts do not change."""
    parameters = inputs("base")
    path = parameters["reference_age_women"].copy()
    path[parameters.years >= 2040] = 66
    later = run(replace(parameters, values={**parameters.values, "reference_age_women": path}))
    np.testing.assert_allclose(
        later.yearly["transition_supplements"], results("base").yearly["transition_supplements"]
    )


def test_orphan_pensions_follow_the_deaths_below_a_fixed_age() -> None:
    """Orphans' pensions follow the expected deaths of both sexes from the first contribution age
    to below the fixed age of 65 (decision C-2.5), whatever the reference age. A year pays for the
    mean of its two ends (decision C-5.8); from 2027 on both are in the table."""
    parameters, base = inputs("base"), results("base")
    first = int(parameters.at_start("contribution_first_age"))
    limit = int(parameters.at_start("orphan_driver_age_limit"))
    deaths = (base.demography.inputs.death_probability * base.demography.population.population)[:5]
    driver = deaths[:, MEN, first:limit].sum(axis=1) + deaths[:, WOMEN, first:limit].sum(axis=1)
    of_the_year = (driver[:-1] + driver[1:]) / 2
    minimum = base.yearly["minimum_pension"].to_numpy()
    scale = (minimum * parameters["pension_calibration"])[1:5]
    paid = base.yearly["orphan_pensions"].to_numpy()[1:5]
    expected = of_the_year * scale
    np.testing.assert_allclose(paid / paid[0], expected / expected[0])


# --------------------------------------------------------------------------------------
# Every value a slider allows gives possible results; impossible inputs stop with a message
# --------------------------------------------------------------------------------------


def assert_possible(yearly: pd.DataFrame, maximum_factor: np.ndarray) -> None:
    """Every value is a number and not negative (except :data:`MAY_BE_NEGATIVE`), and no mean
    pension exceeds the maximum."""
    for name in yearly.columns:
        values = yearly[name].to_numpy(dtype=float)
        if name in NOT_EVERY_YEAR:
            values = values[~np.isnan(values)]
        assert np.isfinite(values).all(), name
        if name not in MAY_BE_NEGATIVE:
            assert (values >= 0).all(), name
    for name in MEAN_PENSIONS:
        assert (yearly[name].to_numpy(dtype=float) <= maximum_factor).all(), name


@cache
def parameter_set() -> ParameterSet:
    return load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE))


def slider_edges() -> list[tuple[str, float]]:
    """Every parameter of the base file with a slider, with the two ends of it."""
    return [
        (name, float(edge))
        for name, parameter in parameter_set().parameters.items()
        if parameter.slider is not None
        for edge in (parameter.slider.min, parameter.slider.max)
    ]


IN_FORCE_IN_THE_BASE_YEAR = {
    "minimum_pension",
    "pension_index",
    "maximum_pension_factor",
    "couple_pension_cap_factor",
    "transition_supplement_share",
    "transition_supplement_mean",
    "transition_supplement_early_share",
    "transition_supplement_contribution_ratio",
    "women_take_up_rule",
    "widows_in_old_age_statistics",
    "widows_in_old_age_statistics_mean",
    "early_withdrawal_transition_first_age",
    "amounts_from_two_year_ends",
}
"""Legal values and assumptions that also hold in 2025: amounts and limits of the law and the
supplement of the transition cohorts, which is paid since 2025 (the share of 2026 belongs to the
cohort 1961, paid in 2025 already), the widows among the women from 65 on and the first age at which the
cohort 1961 could draw early (Entscheid C-1.6), and the
rule for yearly amounts, to which the calibration factor belongs (Entscheid C-5.8). A slider on another time path, such as the 13th old-age
pension, leaves the base year alone."""


def describes_the_base_year(name: str) -> bool:
    """Start values observed in the base year, calibration factors and what is in force in it."""
    parameter = parameter_set()[name]
    observed = parameter.horizon == int(inputs("base").years[0])
    return observed or parameter.kind == "calibration" or name in IN_FORCE_IN_THE_BASE_YEAR


SUPPLEMENTS = "transition_supplements"
WITH_SUPPLEMENTS = ("ordinary_pensions", "expenditure", "expenditure_2025_prices")
NOT_OBSERVED = (
    "commuter_share",
    "widower_pensions_after_ruling",
    "new_pension_credits_men",
    "new_pension_credits_women",
)
"""Columns of the base year that are no observed amount: the share of the commuters in the
labour volume of module B (sliders of module B, such as the first contribution age, move that
volume in the base year too), the part of the widowers' pensions after the ruling of the
ECHR (an assumption splits the observed sum; the sum stays), and the part of the new pension
that the child-raising and care credits give (an assumption splits the observed new pension,
decision C-3.4; the new pension stays)."""


def assert_base_year_as_observed(other: BenefitsResults) -> None:
    """The base year of module C is that of the base run.

    Pensions by age from 65 to 99, their number below 65 and from 100 on, and every amount of
    2025. One item is computed, not observed: the supplements of the transition cohorts (5
    million francs in 2025). They hang on how the pensions below 65 spread over the ages and
    may move by a fraction of a million.
    """
    base = results("base").benefits
    first = base.first_observed_age
    pensioners, expected = other.pensioners[0], base.pensioners[0]
    np.testing.assert_allclose(pensioners[:, first:100], expected[:, first:100])
    np.testing.assert_allclose(pensioners[:, :first].sum(axis=1), expected[:, :first].sum(axis=1))
    np.testing.assert_allclose(pensioners[:, 100:].sum(axis=1), expected[:, 100:].sum(axis=1))
    row, expected_row = first_row(other.yearly), first_row(base.yearly)
    supplements = row[SUPPLEMENTS] - expected_row[SUPPLEMENTS]
    assert abs(supplements) < 0.5
    for name, value in row.items():
        if name == SUPPLEMENTS or name in NOT_EVERY_YEAR or name in NOT_OBSERVED:
            continue
        shift = supplements if name in WITH_SUPPLEMENTS else 0.0
        assert value - shift == pytest.approx(expected_row[name], rel=1e-9), name


def first_row(yearly: pd.DataFrame) -> dict[str, float]:
    """The base year of a yearly table as plain numbers."""
    values = yearly.to_numpy(dtype=float)[0]
    return {str(name): float(value) for name, value in zip(yearly.columns, values, strict=True)}


@pytest.mark.parametrize(("name", "edge"), slider_edges())
def test_every_slider_end_gives_possible_results(name: str, edge: float) -> None:
    """One parameter at the lowest or highest value of its slider, in every year: no result of
    module C is missing, infinite or negative, and no mean pension exceeds the maximum
    pension. And the base year stays as observed, unless the parameter describes the base year
    itself (a start value, a calibration factor, law in force in 2025)."""
    parameters = with_values(inputs("base"), **{name: edge})
    benefits = run(parameters).benefits
    assert_possible(benefits.yearly, parameters["maximum_pension_factor"])
    if not describes_the_base_year(name):
        assert_base_year_as_observed(benefits)


def test_reference_ages_with_a_slider_do_not_describe_the_base_year() -> None:
    """Every slider for a reference age is checked against the observed base year. The reference
    ages of the law of the base year (AHV 21) are fixed: they have no slider and are not among the
    slider ends (decision Q-2.10). The shares of a rise that reach claiming and working (decision
    C-1.4) are assumptions with a slider; they act only with a rise of the reference age."""
    parameters = parameter_set().parameters
    names = [name for name in parameters if "reference_age" in name]
    assert len(names) == 10
    with_slider = [name for name in names if parameters[name].slider is not None]
    assert with_slider == [
        "reference_age_men",
        "reference_age_women",
        "reference_age_pass_through",
        "reference_age_pass_through_labour",
    ]
    assert not [name for name in with_slider if describes_the_base_year(name)]
    assert not {name for name, _ in slider_edges()} & (set(names) - set(with_slider))


def test_share_without_thirteenth_pension_is_empty_before_there_is_one() -> None:
    share = results("base").yearly["thirteenth_pension_no_entitlement"]
    assert np.isnan(share[2025])
    assert share.loc[2026:].notna().all()


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"pension_trend_last_year": 2130}, "Durchschnittliche Altersrente im Ausland"),
        ({"old_age_pensions_abroad_men": 0}, "Altersrenten im Ausland im Dezember, Männer"),
        ({"expenditure_start": 50000}, "kleiner als die ordentlichen Renten"),
        (
            {"women_take_up_rule": 0, "reference_age_women_cohort_1961": 65},
            "erreicht kein Jahrgang",
        ),
        ({"early_withdrawal_years": 0}, "kein Jahrgang unter 65 Jahren im Vorbezugsalter"),
        (
            {"women_take_up_rule": 0, "old_age_pensions_early_women": 100000},
            "Bezugsquote unter 0 oder über 1",
        ),
        ({"old_age_pensions_early_women": 200000}, "beim Vorbezug eine Quote von 1.264"),
        ({"maximum_pension_factor": 1}, "Neurente der Männer in der Schweiz"),
        (
            {"new_pension_trend_women": 0.01, "pension_trend_last_year": 2100},
            "Durchschnittliche Altersrente in der Schweiz, Frauen",
        ),
    ],
)
def test_impossible_inputs_stop_with_a_message(changes: dict[str, float], message: str) -> None:
    """Values outside the sliders that cannot be: the run stops and says what does not fit."""
    with pytest.raises(ValueError, match=message):
        run(with_values(inputs("base"), **changes))
