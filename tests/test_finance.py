"""Module D: revenue, investment result, fund and indicators (decisions of group D)."""

from __future__ import annotations

import itertools
from dataclasses import replace
from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model import model, paths
from ahv_model.back_calculation import BACK_CALCULATION_FILE
from ahv_model.docs_finance import FINANCE_PARAMETERS
from ahv_model.finance import run_finance
from ahv_model.finance.drivers import drivers_of_result
from ahv_model.finance.fund import (
    EXPENDITURE_ITEMS,
    REVENUE_ITEMS,
    carry_fund_forward,
    check_accounts,
    investment_result,
    iv_debt_path,
    nominal_return,
)
from ahv_model.finance.indicators import pay_as_you_go_share, workers_per_pensioner
from ahv_model.finance.revenue import (
    fixed_then_with_income,
    grown,
    income_growth,
    levied,
    points_received,
    vat_base_growth,
    vat_points_for_ahv,
)
from ahv_model.finance_comparison import (
    alternatives_after_comparison,
    investment_formula_alternative,
    investment_formula_fund_gap,
    vat_variant_check,
)
from ahv_model.model import Results, load_inputs, run
from ahv_model.parameters import (
    ParameterError,
    ParameterSet,
    ResolvedParameters,
    load_parameter_set,
)
from ahv_model.reference import load_reference
from ahv_model.scenarios import KEY_QUANTITIES, key_quantities
from ahv_model.sources import load_sources
from ahv_model.validation import BSV_CURRENT_PRICES, bsv_table


@cache
def inputs() -> ResolvedParameters:
    return load_inputs("base")


@cache
def results() -> Results:
    return run(inputs())


# --------------------------------------------------------------------------------------
# Formulas with numbers by hand
# --------------------------------------------------------------------------------------


def test_vat_points_for_the_ahv_by_law() -> None:
    """0.83 · 1 + (1 − 1) = 0.83 up to 2019; 1 · 1 + 0 = 1 in 2020; 1 · 1 + (1.4 − 1) = 1.4."""
    points = vat_points_for_ahv(
        np.array([1.0, 1.0, 1.4]), np.array([1.0, 1.0, 1.0]), np.array([0.83, 1.0, 1.0])
    )
    np.testing.assert_allclose(points, [0.83, 1.0, 1.4], rtol=0, atol=1e-12)


def test_vat_base_grows_with_the_assumption_then_with_the_income() -> None:
    """Year 1: (1 + 0.016)(1 + 0.006) = 1.022096; year 2 follows the income: 105 / 100."""
    factor = vat_base_growth(
        np.array([np.nan, 0.016, np.nan]),
        np.array([0.0, 0.006, 0.01]),
        np.array([1.0, 1.02, 1.05]),
        np.array([False, False, True]),
        np.zeros(3),
    )
    np.testing.assert_allclose(factor[1:], [1.022096, 1.05], rtol=0, atol=1e-12)


def test_vat_base_falls_behind_the_income_with_a_ratio_trend() -> None:
    """With the income: 1.05 · (1 − 0.0021) = 1.047795; before the link year the trend does not
    act: (1 + 0.016)(1 + 0.006) = 1.022096."""
    factor = vat_base_growth(
        np.array([np.nan, 0.016, np.nan]),
        np.array([0.0, 0.006, 0.01]),
        np.array([1.0, 1.02, 1.05]),
        np.array([False, False, True]),
        np.full(3, -0.0021),
    )
    np.testing.assert_allclose(factor[1:], [1.022096, 1.047795], rtol=0, atol=1e-12)


def test_grown_keeps_the_start_and_multiplies_the_factors() -> None:
    np.testing.assert_allclose(grown(100.0, np.array([9.0, 1.1, 1.2])), [100.0, 110.0, 132.0])


def test_other_revenue_is_fixed_then_follows_the_income() -> None:
    """353 fixed in years 1 and 2, then times 1.03: 363.59."""
    values = fixed_then_with_income(
        353.0, np.array([1.0, 1.02, 1.02, 1.03]), np.array([False, False, False, True])
    )
    np.testing.assert_allclose(values, [353.0, 353.0, 353.0, 363.59], rtol=0, atol=1e-9)


def test_income_growth_of_the_base_year_is_one() -> None:
    np.testing.assert_allclose(income_growth(np.array([100.0, 102.0, 104.04])), [1.0, 1.02, 1.02])


def test_investment_result_on_the_capital_without_iv_debt_and_half_the_result() -> None:
    """F(0) = 60 000, D = 10 000, U(1) = −2000, ρ_nom = 3 %: K = 0.03 · (50 000 − 1000) = 1470;
    F(1) = 60 000 − 2000 + 1470 = 59 470."""
    debt = np.array([10000.0, 10000.0])
    account = carry_fund_forward(60000.0, debt, np.array([500.0, -2000.0]), np.array([0, 0.03]))
    assert np.isnan(account.investment_result[0])
    assert account.investment_result[1] == pytest.approx(1470.0, abs=1e-9)
    assert account.fund[1] == pytest.approx(59470.0, abs=1e-9)
    assert account.operating_result[1] == pytest.approx(-530.0, abs=1e-9)


def test_the_debt_of_the_iv_bears_interest_and_the_money_tied_up_bears_none() -> None:
    """Entscheid D-2.6: F = 60 000, D = 10 000, 5000 tied up, U = −2000, ρ_nom = 3 %, c = 0.1 %,
    ι = 2 %: K = 0.03 · (50 000 − 5000 − 1000) − 0.001 · 50 000 + 0.02 · 10 000 = 1320 − 50 + 200.
    A fund without wealth has no costs: F = 8000: 0.04 · (−2000 − 5000 − 1000) + 200 = −120."""
    terms = {"tied_up": 5000.0, "cost_rate": 0.001, "loan_rate": 0.02}
    rich = investment_result(0.03, 60000.0, 10000.0, -2000.0, 0.04, **terms)
    assert rich == pytest.approx(1470.0)
    poor = investment_result(0.03, 8000.0, 10000.0, -2000.0, 0.04, **terms)
    assert poor == pytest.approx(-120.0)


def test_the_money_tied_up_follows_the_contributions() -> None:
    """Entscheid D-2.6: 5316.26 Mio. francs at the end of 2025, 13.5228 % of the contributions of
    the year. The 13th pension of 2026 does not move it."""
    yearly = results().yearly
    tied_up = yearly["fund_excl_iv_debt"] - yearly["fund_invested"]
    assert tied_up[2025] == pytest.approx(5316.26, abs=0.05)
    np.testing.assert_allclose(tied_up, 0.135228 * yearly["contributions"], rtol=1e-9)
    assert tied_up[2026] / tied_up[2025] < 1.03 < yearly["expenditure"][2026] / 53_334.92


def test_interest_of_the_iv_and_costs_of_the_fund_before_the_base_year() -> None:
    """The IV paid 1 % in 2016 and 2017 and 0.5 % until 2023; the costs of the fund were part of
    the expenditure until 2024 (Entscheid D-2.6)."""
    parameters = load_inputs(BACK_CALCULATION_FILE)
    interest = pd.Series(parameters["iv_debt_interest"], index=parameters.years)
    assert interest[2016] * 12_229.422 == pytest.approx(122.294, abs=0.001)
    assert interest[2017] * 11_406.234 == pytest.approx(114.062, abs=0.001)
    assert interest[2018] * 10_284.204 == pytest.approx(51.421, abs=0.001)
    assert interest[2024] * 10_284.204 == pytest.approx(215.968, abs=0.001)
    costs = pd.Series(parameters["fund_cost_rate"], index=parameters.years)
    assert (costs.loc[:2024] == 0).all()
    assert costs[2025] == 0.0009


def test_nominal_return_is_real_return_and_inflation() -> None:
    """(1 + 0.02)(1 + 0.01) − 1 = 0.0302."""
    assert nominal_return(np.array([0.02]), np.array([0.01]))[0] == pytest.approx(0.0302)


def test_points_received_carry_three_quarters_of_a_change_in_its_first_year() -> None:
    """1.4 → 1.8 points in 2027 with s = 0.75: 1.4, 1.4, 1.7, 1.8 (Entscheid D-1.3)."""
    points = np.array([1.4, 1.4, 1.8, 1.8])
    received = points_received(points, np.full(4, 0.75))
    np.testing.assert_allclose(received, [1.4, 1.4, 1.7, 1.8], atol=1e-12)


def test_levied_points_are_zero_after_the_last_year() -> None:
    years = np.array([2034, 2035, 2036, 2037])
    points = levied(np.full(4, 1.4), years, np.full(4, 2035.0))
    np.testing.assert_array_equal(points, [1.4, 1.4, 0.0, 0.0])
    received = points_received(points, np.full(4, 0.75))
    np.testing.assert_allclose(received, [1.4, 1.4, 0.35, 0.0], atol=1e-12)  # Q4 2035 in 2036


def test_iv_debt_falls_by_the_repayment_and_not_below_zero() -> None:
    debt = iv_debt_path(10000.0, np.array([0.0, 3000.0, 3000.0, 5000.0]))
    np.testing.assert_allclose(debt, [10000.0, 7000.0, 4000.0, 0.0])


def test_investment_result_is_one_formula() -> None:
    """0.03 · (60 000 − 10 000 − 2000 / 2) = 1470."""
    assert investment_result(0.03, 60000.0, 10000.0, -2000.0) == pytest.approx(1470.0)


def accounts_frame(fund: list[float]) -> pd.DataFrame:
    """Three years with every item 1 except contributions 10 and expenditure items 2:
    revenue 14, expenditure 8, investment result 1, so the fund rises by 7 a year."""
    frame = pd.DataFrame(index=pd.Index([2025, 2026, 2027], name="year"))
    for item in REVENUE_ITEMS:
        frame[item] = 10.0 if item == "contributions" else 1.0
    for item in EXPENDITURE_ITEMS:
        frame[item] = 2.0
    frame["investment_result"] = [np.nan, 1.0, 1.0]
    frame["revenue_excl_capital_income"] = 14.0
    frame["expenditure"] = 8.0
    frame["pay_as_you_go_result"] = 6.0
    frame["operating_result"] = [np.nan, 7.0, 7.0]
    frame["fund"] = fund
    return frame


def test_accounts_hold_with_independent_sums() -> None:
    check_accounts(accounts_frame([100.0, 107.0, 114.0]))


@pytest.mark.parametrize(
    ("fund", "year"),
    [
        ([100.0, 107.0, 115.0], "2027"),
        ([100.0, np.nan, 114.0], "2026"),
        ([100.0, 106.0, 113.0], "2026"),
    ],
)
def test_accounts_fail_for_a_wrong_or_missing_value(fund: list[float], year: str) -> None:
    """The last case is a fund carried forward without one revenue item of 1."""
    with pytest.raises(AssertionError, match=year):
        check_accounts(accounts_frame(fund))


# --------------------------------------------------------------------------------------
# The model
# --------------------------------------------------------------------------------------


def accounts_2025() -> pd.Series:
    reference = load_reference(paths.REFERENCE_DIR / "ahv_betriebsrechnung_detail_2015_2025.csv")
    lines = reference[(reference["year"] == 2025) & (reference["accounting"] == "ab 2025")]
    return lines.set_index("quantity")["value"]


def test_base_year_revenue_equals_the_accounts() -> None:
    """Every part and the total of 2025 are those of the operating account."""
    yearly = results().yearly.loc[2025].to_dict()
    booked = accounts_2025().to_dict()
    for column, item in (
        ("contributions", "contributions"),
        ("federal_contribution", "federal_contribution"),
        ("vat_revenue", "vat"),
        ("casino_levy", "casino_levy"),
        ("other_revenue", "regress"),
        ("revenue_excl_capital_income", "revenue_excl_capital_income"),
        ("fund", "fund"),
    ):
        assert float(yearly[column]) == pytest.approx(float(booked[item]), abs=0.01), column


def test_fund_identity_holds_in_every_year_and_scenario() -> None:
    for scenario in ("base", "low", "high"):
        yearly = run(load_inputs(scenario)).yearly
        change = yearly["fund"].diff().iloc[1:]
        result = yearly["operating_result"].iloc[1:]
        np.testing.assert_allclose(change, result, rtol=1e-12, atol=1e-9)  # a year may be near 0


def test_prices_of_2025_divide_by_the_price_index() -> None:
    yearly = results().yearly
    np.testing.assert_allclose(
        yearly["fund_2025_prices"], yearly["fund"] / yearly["price_index"], rtol=1e-12
    )


@pytest.mark.parametrize("scenario", ["base", "low", "high"])
def test_formula_of_the_investment_result_on_the_numbers_of_the_bsv(scenario: str) -> None:
    """Entscheid D-2.3: on the tables of the BSV (current prices) the formula misses its
    investment result by up to 21 Mio. francs per year in 2026–2035, in all three scenarios.
    That is more than the rounding to 1 Mio.: the formula holds approximately, not exactly."""
    parameters = load_inputs(scenario)
    reference = load_reference(paths.REFERENCE_DIR / "bsv_finanzperspektiven_2026.csv")
    lines = reference[
        (reference["variant"] == "geltende_ordnung")
        & (reference["scenario"] == scenario)
        & (reference["price_basis"] == "laufende Preise")
    ]
    table = lines.pivot_table(index="year", columns="quantity", values="value")
    rate = pd.Series(
        nominal_return(parameters["fund_real_return"], parameters["inflation"]),
        index=parameters.years,
    )
    debt = parameters.at_start("iv_debt_to_ahv")
    years = list(range(2026, 2036))
    formula = pd.Series(
        investment_result(
            rate[years].to_numpy(),
            table["fund"].shift(1)[years].to_numpy(),
            debt,
            table["pay_as_you_go_result"][years].to_numpy(),
            tied_up=0.135228 * table["contributions"].shift(1)[years].to_numpy(),
            cost_rate=0.0009,
            loan_rate=0.021,
        ),
        index=years,
    )
    gap = formula - table["investment_result"][years]
    assert gap.abs().max() < 21


@pytest.mark.parametrize(("scenario", "expected"), [("base", -181), ("low", -221), ("high", -408)])
def test_formula_carried_over_the_results_of_the_bsv_misses_its_fund_2040_slightly(
    scenario: str, expected: float
) -> None:
    """The fund of the BSV carried forward with its results and the formula of the model lies
    some hundred million francs from its own fund in 2040, under 1 % of a year's expenditure."""
    assert investment_formula_fund_gap(load_inputs(scenario)) == pytest.approx(expected, abs=1)


def test_vat_yield_per_point_in_2025() -> None:
    """4735.24 Mio. francs for 1.4 points: 3382.3 Mio. francs per point."""
    yearly = results().yearly
    assert yearly.loc[2025, "vat_yield_per_point"] == pytest.approx(4735.23972003 / 1.4)


def test_indicators_follow_their_formulas() -> None:
    yearly = results().yearly
    np.testing.assert_allclose(
        yearly["fund_ratio"], 100 * yearly["fund"] / yearly["expenditure"], rtol=1e-12
    )
    np.testing.assert_allclose(
        yearly["old_age_dependency_ratio"],
        100 * yearly["population_65_plus"] / yearly["population_20_64"],
        rtol=1e-12,
    )
    np.testing.assert_allclose(
        yearly["required_vat_points"],
        -yearly["pay_as_you_go_result"] / yearly["vat_yield_per_point"],
        rtol=1e-12,
    )
    np.testing.assert_allclose(
        yearly["pay_as_you_go_share"],
        100 * yearly["pay_as_you_go_result"] / yearly["expenditure"],
        rtol=1e-12,
    )
    workers = sum(
        yearly[f"{name}_{sex}"]
        for name in ("contributing_labour_force", "cross_border_commuters")
        for sex in ("men", "women")
    )
    pensions = sum(
        yearly[f"old_age_pensioners_{place}_{sex}"]
        for place in ("switzerland", "abroad")
        for sex in ("men", "women")
    )
    np.testing.assert_allclose(yearly["workers_per_pensioner"], workers / pensions, rtol=1e-12)
    # «Was 2040 nötig wäre» on the start page: the contribution points that close the gap
    calibration = inputs().at_start("contribution_calibration")
    np.testing.assert_allclose(
        yearly["required_contribution_points"],
        -100 * yearly["pay_as_you_go_result"] / (calibration * yearly["ahv_income"]),
        rtol=1e-12,
    )
    # Art. 35 AHVG: the two pensions of a couple are at most 150 percent of the maximum pension
    np.testing.assert_allclose(
        yearly["couple_pension_cap"], 1.5 * yearly["maximum_pension"], rtol=1e-12
    )
    # the mean of all old-age pensions weighs men and women, in Switzerland and abroad, by number
    sums = sum(
        yearly[f"mean_pension_{place}_{sex}"] * yearly[f"old_age_pensioners_{place}_{sex}"]
        for place in ("switzerland", "abroad")
        for sex in ("men", "women")
    )
    np.testing.assert_allclose(yearly["mean_old_age_pension"], sums / pensions, rtol=1e-12)


def test_pay_as_you_go_share_by_hand() -> None:
    """A deficit of 5 on expenditure of 100 is −5 percent; a surplus of 3 on 60 is +5 percent."""
    share = pay_as_you_go_share(np.array([-5.0, 3.0]), np.array([100.0, 60.0]))
    np.testing.assert_allclose(share, [-5.0, 5.0])


def test_workers_per_pensioner_by_hand() -> None:
    """300 000 contributors for 100 000 pensions are three per pension."""
    np.testing.assert_allclose(
        workers_per_pensioner(np.array([300_000.0, 150_000.0]), np.array([100_000.0, 100_000.0])),
        [3.0, 1.5],
    )


def test_key_quantities_of_the_sensitivity_are_columns_of_the_yearly_table() -> None:
    years = [2040, 2100]
    key = key_quantities(inputs(), years)
    assert list(key.columns) == list(KEY_QUANTITIES)
    for name in KEY_QUANTITIES:
        np.testing.assert_allclose(key[name], results().yearly.loc[years, name])


def test_drivers_add_up_to_the_change_of_the_result() -> None:
    yearly = results().yearly
    parts = drivers_of_result(yearly, 2030, 2040)
    real = yearly["pay_as_you_go_result"] / yearly["price_index"]
    assert parts["total"] == pytest.approx(float(real[2040] - real[2030]), abs=1e-6)


def test_drivers_split_the_expenditure_with_the_mean_of_the_two_years() -> None:
    """By hand: 10 → 12 pensions, 10 → 12 francs per pension at prices of 2025. The midpoint
    rule gives each part −11 · 2 = −22; weights of the first or the last year would give −20 and
    −24."""
    years = [2030, 2040]
    yearly = pd.DataFrame(
        {
            "price_index": [1.0, 1.25],
            "expenditure": [100.0, 144.0 * 1.25],
            "old_age_pensioners_mean_switzerland_men": [10.0, 12.0],
            "old_age_pensioners_mean_switzerland_women": [0.0, 0.0],
            "old_age_pensioners_mean_abroad_men": [0.0, 0.0],
            "old_age_pensioners_mean_abroad_women": [0.0, 0.0],
            "contributions": [0.0, 0.0],
            "federal_contribution": [0.0, 0.0],
            "vat_revenue": [0.0, 0.0],
            "casino_levy": [0.0, 0.0],
            "other_revenue": [0.0, 0.0],
        },
        index=years,
    )
    parts = drivers_of_result(yearly, 2030, 2040)
    assert parts["pensioners"] == pytest.approx(-22.0)
    assert parts["pension_level"] == pytest.approx(-22.0)
    assert parts["total"] == pytest.approx(-44.0)


def with_values(**changes: float) -> ResolvedParameters:
    """The base case with some parameters set to one value in every year, as a slider does: on
    a parameter with a time path the base year keeps its value (``resolve``)."""
    base = inputs()
    values = {name: np.full(len(base.years), value) for name, value in changes.items()}
    for name, array in values.items():
        if parameter_set()[name].path is not None:
            array[0] = base.values[name][0]
    return replace(base, values={**base.values, **values})


def test_vat_link_year_moves_only_the_vat_and_only_from_then_on() -> None:
    linked = run(with_values(vat_income_link_year=2030.0)).yearly
    before = results().yearly
    np.testing.assert_allclose(linked.loc[:2029, "vat_revenue"], before.loc[:2029, "vat_revenue"])
    assert (linked.loc[2030:2040, "vat_revenue"] != before.loc[2030:2040, "vat_revenue"]).any()
    for column in ("casino_levy", "other_revenue"):
        np.testing.assert_allclose(linked[column], before[column])


def test_other_revenue_link_year_moves_only_casino_levy_and_other_revenue() -> None:
    linked = run(with_values(other_revenue_income_link_year=2030.0)).yearly
    before = results().yearly
    np.testing.assert_allclose(linked["vat_revenue"], before["vat_revenue"])
    for column in ("casino_levy", "other_revenue"):
        np.testing.assert_allclose(linked.loc[:2029, column], before.loc[:2029, column])
        assert (linked.loc[2030:2040, column] != before.loc[2030:2040, column]).any()


def test_without_link_the_vat_grows_with_its_real_growth_after_2040() -> None:
    """Link year 2131 = never: after 2040 the yield of a point grows with 1.4 % real growth and
    inflation; the other revenue stays at its nominal value of 2025 (Entscheid D-1.5, Entscheid D-1.6)."""
    parameters = with_values(vat_income_link_year=2131.0, other_revenue_income_link_year=2131.0)
    yearly = run(parameters).yearly
    years = parameters.years
    growth = (
        yearly["vat_yield_per_point"].to_numpy()[1:] / yearly["vat_yield_per_point"].to_numpy()[:-1]
    )
    later = years[1:] > 2040
    expected = (1 + parameters["vat_real_growth"][1:]) * (1 + parameters["inflation"][1:])
    np.testing.assert_allclose(growth[later], expected[later], rtol=1e-12)
    assert np.allclose(parameters["vat_real_growth"][years > 2040], 0.014)
    assert (yearly["casino_levy"] == yearly.loc[2025, "casino_levy"]).all()


def test_without_the_vat_after_2035_only_the_fourth_quarter_comes_in_2036() -> None:
    yearly = run(with_values(vat_levied_until=2035.0)).yearly
    before = results().yearly
    np.testing.assert_allclose(yearly.loc[:2035, "vat_revenue"], before.loc[:2035, "vat_revenue"])
    points = yearly["vat_points_for_ahv"]
    assert points[2036] == pytest.approx(0.25 * 1.4) and points[2037] == 0.0
    assert (yearly.loc[2037:, "vat_revenue"] == 0.0).all()


def test_a_repayment_of_the_iv_raises_the_investment_result_from_the_year_after() -> None:
    yearly = run(with_values(iv_debt_repayment=1000.0)).yearly
    before = results().yearly
    assert yearly.loc[2026, "investment_result"] == pytest.approx(
        before.loc[2026, "investment_result"]
    )
    later, earlier = yearly["investment_result"], before["investment_result"]
    assert float(later[2027]) > float(earlier[2027])
    assert float(yearly["iv_debt"][2026]) == pytest.approx(float(before["iv_debt"][2025]) - 1000.0)


# --------------------------------------------------------------------------------------
# VAT variant of the BSV, accounting totals, slider edges of the VAT points
# --------------------------------------------------------------------------------------


@cache
def vat_variant() -> pd.DataFrame:
    return vat_variant_check(inputs())


def test_vat_variant_full_years_within_rounding_first_year_three_quarters() -> None:
    """Entscheid D-1.3: 12 of 12 years of full effect (2029–2040) within the rounding of
    the BSV; in the first year (2028) the raise reaches 75 % of its full effect in the model and
    79 % at the BSV (shown, no threshold)."""
    frame = vat_variant()
    full = frame[frame["full_effect"]]
    assert list(full.index) == list(range(2029, 2041))
    assert full["within"].astype(bool).all()
    first = frame[frame["first_year"]]
    assert list(first.index) == [2028]
    model_first = float(first["model_share"].iloc[0]) / float(full["model_share"].iloc[0])
    bsv_first = float(first["bsv_share"].iloc[0]) / float(full["bsv_share"].iloc[0])
    assert model_first == pytest.approx(0.75, abs=1e-9)
    assert bsv_first == pytest.approx(0.7904, abs=1e-4)


def test_vat_variant_sees_a_change_of_the_first_year() -> None:
    """A full effect in the first year (s = 1) changes the first year only."""
    base = inputs()
    values = {**base.values, "vat_first_year_share": np.full(len(base.years), 1.0)}
    frame = vat_variant_check(replace(base, values=values))
    first = frame[frame["first_year"]]
    full = frame[frame["full_effect"]]
    ratio = float(first["model_share"].iloc[0]) / float(full["model_share"].iloc[0])
    assert ratio == pytest.approx(1.0, abs=1e-9)
    np.testing.assert_allclose(full["model_share"], vat_variant().loc[full.index, "model_share"])


@pytest.mark.parametrize(
    "column",
    ["revenue_excl_capital_income", "expenditure", "pay_as_you_go_result", "operating_result"],
)
def test_accounts_fail_when_a_total_is_not_the_sum_of_its_items(column: str) -> None:
    """The totals are checked against the sums of the item columns too."""
    yearly = results().yearly.copy()
    yearly[column] = yearly[column] + np.where(yearly.index == 2030, 1.0, 0.0)
    with pytest.raises(AssertionError, match=column):
        check_accounts(yearly)


def slider_edge(name: str, side: str) -> float:
    slider = parameter_set().parameters[name].slider
    assert slider is not None
    return float(slider.min if side == "min" else slider.max)


@cache
def parameter_set() -> ParameterSet:
    return load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE))


def test_vat_points_at_real_slider_edges_stop_with_a_message_when_negative() -> None:
    """Fewest points for the AHV, most in the demography percent, none of it to the AHV:
    negative points from 2026 on stop the run with a message that names the parameters."""
    edges = {
        "vat_ahv_standard_rate_points": ("vat_ahv_standard_rate_points", "min"),
        "vat_demography_points": ("vat_demography_points", "max"),
        "vat_demography_point_ahv_share": ("vat_demography_point_ahv_share", "min"),
    }
    changes = {name: slider_edge(of, side) for name, (of, side) in edges.items()}
    with pytest.raises(ParameterError, match="negativ"):
        run(with_values(**changes))


def test_zero_vat_points_from_2026_leave_the_base_year_and_end_the_vat_after_one_quarter() -> None:
    """A slider at zero points changes the years after the base year only. 2026 still receives
    the fourth quarter of 2025: (1 − s) · 1.4 points with s = 3/4, so 0.35 points; from 2027 none."""
    yearly = run(with_values(vat_ahv_standard_rate_points=0.0)).yearly
    base = results().yearly
    assert yearly["vat_revenue"].iloc[0] == pytest.approx(base["vat_revenue"].iloc[0])
    assert yearly.at[2026, "vat_points_for_ahv"] == pytest.approx(0.35)
    assert (yearly.loc[2027:, "vat_revenue"] == 0).all()


def test_every_run_checks_the_accounts(monkeypatch: pytest.MonkeyPatch) -> None:
    """``run`` checks the accounts of the finished table: a fund one million francs too high from
    2030 on stops the run in 2030."""
    finance = model.run_finance

    def fund_too_high(parameters: ResolvedParameters, yearly: pd.DataFrame) -> pd.DataFrame:
        frame = finance(parameters, yearly)
        frame.loc[2030:, "fund"] += 1.0
        return frame

    monkeypatch.setattr(model, "run_finance", fund_too_high)
    with pytest.raises(AssertionError, match="Buchhaltung verletzt im Jahr 2030"):
        run(inputs())


# --------------------------------------------------------------------------------------
# The value of a point and the financing need against the report on AHV 2030 (Entscheid D-3.2)
# --------------------------------------------------------------------------------------

PRICES_2024 = 1.002
"""Prices of 2025 per price of 2024: the inflation of 2025 in the model (parameter ``inflation``)."""


def test_a_vat_point_and_a_contribution_point_bring_what_the_bsv_says() -> None:
    """Report on AHV 2030 of 20.5.2026 (source ``bsv_ahv2030_erlaeuternder_bericht_2026``), p. 104,
    table 4, year 2040 at prices of 2024: 0.7 and 0.9 points of VAT bring 3010 and 3870 million
    (4300 per point), 0.3 and 0.2 points of the contribution rate 1730 and 1150 (5767 and 5750).
    The model stays within 1.5 percent."""
    yearly = results().yearly
    rate = 100 * float(inputs()["contribution_rate_employee"][0] * 2)
    vat = yearly["vat_yield_per_point"] / yearly["price_index"] / PRICES_2024
    contribution = yearly["contributions_2025_prices"] / rate / PRICES_2024
    for points, amount in ((0.7, 3010.0), (0.9, 3870.0), (0.4, 1720.0)):
        assert points * vat.loc[2040] == pytest.approx(amount, rel=0.015)
    for points, amount in ((0.3, 1730.0), (0.2, 1150.0)):
        assert points * contribution.loc[2040] == pytest.approx(amount, rel=0.015)


def test_a_point_of_the_standard_rate_alone_brings_five_percent_less() -> None:
    """The bill of 19.6.2026 raised the standard rate by 0.4 points and left the reduced rate
    (BBl 2026 1757); the BSV puts it at 1470 million in 2030 (Finanzperspektiven 2026, current
    prices). That is 5 percent less per point than all rates in proportion, as in the model."""
    reference = load_reference(paths.REFERENCE_DIR / "bsv_finanzperspektiven_2026.csv")
    row = reference[
        (reference["quantity"] == "measure_vat_revenue")
        & (reference["scenario"] == "base")
        & (reference["price_basis"] == "laufende Preise")
        & (reference["year"] == 2030)
    ].iloc[0]
    per_point = float(row["value"]) / 0.4
    assert per_point / results().yearly["vat_yield_per_point"].loc[2030] == pytest.approx(
        0.95, abs=0.005
    )


def test_the_measures_of_variant_3b_lift_the_fund_as_in_the_report_on_ahv_2030() -> None:
    """The same report: variant 3b lifts the fund in 2040 from 35 (p. 136) to 96 percent of the
    expenditure (p. 147; p. 104, table 4), by 61 points: 0.9 points of VAT from 2031 on and further
    contributions of about 600 million a year (p. 145, columns 1 to 7 and 10: 599 in 2031; p. 104:
    600 in 2040). In the model these 600 million are 0.104 contribution points (5767 million each).
    They lift its fund by 60.5 points, so the financing need follows the BSV.

    The level is another question (Entscheid D-3.2). The report stands on the financial perspectives
    of 2025; those of 2.7.2026 put the fund without measures at 23 percent. The model gives 29.8,
    between the two; until the final check of December 2026 it was 35.8 and matched the report."""
    base = inputs()
    from_2031 = base.years >= 2031
    values = dict(base.values)
    values["vat_ahv_standard_rate_points"] = (
        values["vat_ahv_standard_rate_points"] + 0.9 * from_2031
    )
    for name in ("contribution_rate_employee", "contribution_rate_employer"):
        values[name] = values[name] + 600.0 / 5767.0 / 200 * from_2031
    changed = run(replace(base, values=values)).yearly["fund_ratio"].to_dict()[2040]
    level = results().yearly["fund_ratio"].to_dict()[2040]
    assert changed - level == pytest.approx(96.0 - 35.0, abs=1.5)
    newest = bsv_table("fund", "base", BSV_CURRENT_PRICES).to_dict()[2040]
    newest /= bsv_table("expenditure", "base", BSV_CURRENT_PRICES).to_dict()[2040]
    assert 100 * newest == pytest.approx(23.3, abs=0.05)
    assert level == pytest.approx(29.75, abs=0.05)


# --------------------------------------------------------------------------------------
# Return and interest on a debt are two assumptions (Entscheide D-2.4 and D-2.5)
# --------------------------------------------------------------------------------------

RETURNS = (-0.02, 0.0, 0.01, 0.02, 0.022, 0.03, 0.06)
"""Real returns from one end of the slider to the other, in rising order."""


def _with(parameters: ResolvedParameters, **changes: float) -> ResolvedParameters:
    """The parameters with one value in every year."""
    constant = {name: np.full(len(parameters.years), value) for name, value in changes.items()}
    return replace(parameters, values={**parameters.values, **constant})


@pytest.mark.parametrize("scenario", ["base", "low", "high"])
def test_a_higher_return_never_lowers_the_fund_in_any_year(scenario: str) -> None:
    """The question of the feedback: 2.2 instead of 2 percent must not hurt in 2070 or 2100."""
    parameters = load_inputs(scenario)
    funds = [run(_with(parameters, fund_real_return=rate)).yearly["fund"] for rate in RETURNS]
    for lower, higher in itertools.pairwise(funds):
        assert (higher >= lower).all()
        assert higher.loc[2030] > lower.loc[2030]


def test_the_return_acts_only_on_wealth_and_the_debt_interest_only_on_debt() -> None:
    """While the fund has money invested, the debt interest changes nothing; in a year without, the
    investment result is the debt interest on what is missing, whatever the return, plus what the
    IV pays on its debt to the AHV, minus the costs of the fund (Entscheid D-2.6).

    The money tied up in the running business is not invested (Entscheid D-2.6). It used to count
    here as wealth; since the final check of December 2026 the debt interest starts when the
    invested money is used up, in 2043 instead of 2044."""
    parameters = load_inputs("base")
    yearly = run(parameters).yearly
    capital = (
        yearly["fund_invested"].shift(1).to_numpy() + yearly["pay_as_you_go_result"].to_numpy() / 2
    )
    debt_years = yearly.index[capital < 0]
    assert debt_years[0] == 2043
    dearer = run(_with(parameters, fund_debt_real_interest=0.03)).yearly
    pd.testing.assert_series_equal(
        dearer["fund"].loc[: debt_years[0] - 1], yearly["fund"].loc[: debt_years[0] - 1]
    )
    richer = run(_with(parameters, fund_real_return=0.03)).yearly
    base = richer["fund_invested"].shift(1) + richer["pay_as_you_go_result"] / 2
    in_debt = base.index[base < 0]
    nominal = nominal_return(parameters["fund_debt_real_interest"], parameters["inflation"])
    rate = pd.Series(nominal, index=parameters.years)
    own = richer["fund_excl_iv_debt"].shift(1)
    from_the_iv = parameters["iv_debt_interest"] * (richer["fund"].shift(1) - own)
    costs = parameters["fund_cost_rate"] * own.clip(lower=0)
    pd.testing.assert_series_equal(
        richer["investment_result"].loc[in_debt],
        (rate * base + from_the_iv - costs).loc[in_debt],
        check_names=False,
    )


@pytest.mark.parametrize("seed", range(5))
def test_the_fund_rises_with_the_return_for_any_course_of_the_results(seed: int) -> None:
    """The same with random yearly results that carry the fund below zero and back."""
    rng = np.random.default_rng(seed)
    results = rng.normal(0.0, 4000.0, 60)
    debt = np.full(60, 10_000.0)
    interest = np.full(60, 0.03)
    funds = [
        carry_fund_forward(20_000.0, debt, results, np.full(60, rate), interest).fund
        for rate in RETURNS
    ]
    for lower, higher in itertools.pairwise(funds):
        assert (higher >= lower).all()


# --------------------------------------------------------------------------------------
# Alternatives after 2040 and the form of the investment result
# --------------------------------------------------------------------------------------

ALTERNATIVES_IN_2130 = {
    "alternative_mwst_real_fest.yaml": 123.36,
    "alternative_mwst_trend_2015_2025.yaml": -105.30,
    "alternative_ohne_mwst_ab_2036.yaml": -1437.57,
    "alternative_rendite_minus_1.yaml": -0.19,
    "alternative_rendite_plus_1.yaml": 0.19,
    "alternative_schuldzins_minus_1.yaml": 138.49,
    "alternative_schuldzins_plus_1.yaml": -297.58,
    "alternative_uebrige_fest.yaml": -35.34,
}
"""Fund in 2130 against the base case, in points of a year's expenditure."""


def test_alternatives_change_the_fund_after_2040_only() -> None:
    """Entscheide D-1.4, D-1.5, D-1.6, D-2.4 and D-2.5: the alternatives after 2040 leave 2040 as in
    the base case; the lapse of the VAT after 2035 lowers the fund in 2040 by 39.2 points of a
    year's expenditure. In 2130 they move it by the points of :data:`ALTERNATIVES_IN_2130`; the
    return after 2040 hardly moves it, because from 2043 on nothing is invested any more and the
    interest on a debt is an assumption of its own. That interest weighs all the more."""
    frame = alternatives_after_comparison()
    assert sorted(frame["file"].unique()) == sorted(ALTERNATIVES_IN_2130)
    assert sorted(frame["year"].unique()) == [2040, 2070, 2100, 2130]
    difference = frame.set_index(["file", "year"])["difference"].to_dict()
    for file, in_2130 in ALTERNATIVES_IN_2130.items():
        lapse = file == "alternative_ohne_mwst_ab_2036.yaml"
        in_2040 = float(difference[(file, 2040)])
        assert in_2040 == (pytest.approx(-39.19, abs=0.01) if lapse else 0.0), file
        assert float(difference[(file, 2130)]) == pytest.approx(in_2130, abs=0.01), file


@pytest.mark.parametrize(
    ("scenario", "rest_model", "rest_alternative", "not_invested", "debt_interest"),
    [
        ("base", 11.79, 7.74, 9006.1, 0.0266),
        ("low", 9.18, 5.68, 6461.5, 0.0200),
        ("high", 20.79, 16.58, 11554.8, 0.0331),
    ],
)
def test_investment_form_with_two_fitted_parameters(
    scenario: str,
    rest_model: float,
    rest_alternative: float,
    not_invested: float,
    debt_interest: float,
) -> None:
    """The formula of the model misses the investment result of the BSV 2026–2035 by 9 to 21
    million francs a year; a part of the capital not invested and an interest on the debt of the
    IV, both fitted to the BSV, leave 6 to 17 million (shown, not used). Until the final check of
    December 2026 the formula knew neither the money tied up nor this interest and missed it by up
    to 40 million; both now come from the accounts, not from a fit (Entscheid D-2.6)."""
    fit = investment_formula_alternative(load_inputs(scenario))
    assert fit["largest_rest_model"] == pytest.approx(rest_model, abs=0.01)
    assert fit["largest_rest_alternative"] == pytest.approx(rest_alternative, abs=0.01)
    assert fit["not_invested"] == pytest.approx(not_invested, abs=0.1)
    assert fit["debt_interest"] == pytest.approx(debt_interest, abs=1e-4)


class Read(dict[str, np.ndarray]):
    """Values of the parameters that remember which of them were read."""

    def __init__(self, values: dict[str, np.ndarray]) -> None:
        super().__init__(values)
        self.names: set[str] = set()

    def __getitem__(self, name: str) -> np.ndarray:
        self.names.add(name)
        return super().__getitem__(name)


def test_the_table_of_assumptions_holds_every_parameter_module_d_reads() -> None:
    """Interest of the IV, money tied up and costs of the fund came with decision D-2.6 and were
    missing in the table of the chapter «Finanzierung und Fonds»."""
    parameters = load_inputs("base")
    values = Read(parameters.values)
    run_finance(replace(parameters, values=values), run(parameters).yearly)
    of_other_modules = {"inflation", "contribution_calibration"}
    assert {"iv_debt_interest", "fund_cost_rate"} <= values.names  # the scan sees what is read
    assert values.names - of_other_modules <= set(FINANCE_PARAMETERS)
