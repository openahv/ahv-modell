"""Tests of the lever «Kapital pro Geburt» (Entscheide D-5.1 to D-5.4)."""

from __future__ import annotations

import dataclasses

import numpy as np
import pandas as pd
import pytest

from ahv_model.finance.fund import EXPENDITURE_ITEMS, LEVER_EXPENDITURE_ITEMS
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters
from ahv_model.reforms import YEARLY_COLUMNS
from ahv_model.reforms.capital import (
    annuity_factor,
    capital_fund,
    payments_per_birth,
    survival_of_cohort,
)

_cache: dict[str, ResolvedParameters] = {}


def base() -> ResolvedParameters:
    if "base" not in _cache:
        _cache["base"] = load_inputs("base")
    return _cache["base"]


def with_values(**changes: float) -> ResolvedParameters:
    """The base parameters with some values set in every year, as a slider does."""
    parameters = base()
    values = dict(parameters.values)
    for name, value in changes.items():
        values[name] = np.full(len(parameters.years), float(value))
    return dataclasses.replace(parameters, values=values)


def test_lever_is_off_in_the_base_case() -> None:
    yearly = run(base()).yearly
    for name in YEARLY_COLUMNS:
        assert (yearly[name] == 0.0).all(), name


def test_capital_balance_closes_every_year() -> None:
    """Payments + return - payouts = change of the stock, for both ways of financing."""
    for from_ahv in (0.0, 1.0):
        yearly = run(
            with_values(birth_capital_amount=30000.0, birth_capital_financed_by_ahv=from_ahv)
        ).yearly
        change = yearly["birth_capital_fund"].diff().to_numpy()[1:]
        flows = (
            yearly["birth_capital_payments"]
            + yearly["birth_capital_yield"]
            - yearly["birth_capital_payouts"]
        ).to_numpy()[1:]
        scale = np.maximum(1.0, np.abs(yearly["birth_capital_fund"].to_numpy()[1:]))
        assert np.all(np.abs(change - flows) / scale < 1e-9)


def test_payouts_begin_at_the_reference_age_of_the_first_cohort() -> None:
    yearly = run(with_values(birth_capital_amount=30000.0)).yearly
    paid = yearly["birth_capital_payouts"]
    assert paid.loc[:2094].sum() == 0.0
    assert paid.loc[2095] > 0.0
    assert yearly["birth_capital_payments"].loc[:2029].sum() == 0.0
    assert yearly["birth_capital_payments"].loc[2030] > 0.0


def test_payouts_replace_ahv_pensions_one_to_one_below_the_cap() -> None:
    yearly = run(with_values(birth_capital_amount=30000.0)).yearly
    assert yearly["birth_capital_relief"].loc[2095] == pytest.approx(
        yearly["birth_capital_payouts"].loc[2095]
    )
    assert (yearly["birth_capital_relief"] <= yearly["birth_capital_payouts"] + 1e-9).all()


def test_ahv_financing_is_an_expenditure_the_federal_way_is_not() -> None:
    reference = run(base()).yearly
    federal = run(with_values(birth_capital_amount=30000.0)).yearly
    from_ahv = run(
        with_values(birth_capital_amount=30000.0, birth_capital_financed_by_ahv=1.0)
    ).yearly
    assert (federal["birth_capital_payments_ahv"] == 0.0).all()
    assert federal["birth_capital_payments_federal"].loc[2030] > 0.0
    assert from_ahv["birth_capital_payments_ahv"].loc[2030] == pytest.approx(
        from_ahv["birth_capital_payments"].loc[2030]
    )
    assert from_ahv["fund"].loc[2100] < federal["fund"].loc[2100]
    assert federal["fund"].loc[2100] > reference["fund"].loc[2100]
    for table in (federal, from_ahv):
        items = table[[*EXPENDITURE_ITEMS, *LEVER_EXPENDITURE_ITEMS]].sum(axis=1)
        assert np.allclose(items, table["expenditure"], rtol=1e-9)


def test_federal_contribution_does_not_follow_the_payments_of_the_ahv_fund() -> None:
    """Art. 103 AHVG: the federal contribution is a share of the expenditure on benefits."""
    from_ahv = run(
        with_values(birth_capital_amount=30000.0, birth_capital_financed_by_ahv=1.0)
    ).yearly
    federal = run(with_values(birth_capital_amount=30000.0)).yearly
    assert from_ahv["federal_contribution"].loc[2050] == pytest.approx(
        federal["federal_contribution"].loc[2050]
    )


def test_annuity_factor_by_hand() -> None:
    """Three survivors' years at 2 % with half-year flows, prices constant.

    factor = 1.01 * (1/1.02 + 1/1.02^2 + 1/1.02^3) = 2.91272...
    """
    rate = np.full(6, 0.02)
    growth = np.cumprod(1 + rate)
    weight = (1 + rate / 2) / growth
    survivors = np.array([1.0, 1.0, 1.0, 1.0, 0.0, 0.0])  # start 1: years 1, 2, 3 paid
    price = np.ones(6)
    expected = 1.01 * (1 / 1.02 + 1 / 1.02**2 + 1 / 1.02**3)
    assert annuity_factor(survivors, price, weight, growth, 1) == pytest.approx(expected)


def test_annuity_factor_without_return_is_the_expected_number_of_pension_years() -> None:
    rate = np.zeros(6)
    growth = np.ones(6)
    weight = np.ones(6)
    survivors = np.array([1.0, 1.0, 0.5, 0.25, 0.0, 0.0])
    factor = annuity_factor(survivors, np.ones(6), weight, growth, 1)
    assert factor == pytest.approx(1.0 + 0.5 + 0.25)
    assert rate.sum() == 0.0


def test_capital_of_one_cohort_is_used_up_exactly() -> None:
    """One deposit, a short life after the reference age: the capital is zero after the last pension."""
    years = np.arange(2025, 2065)
    n = len(years)
    n_ages = 8
    q = np.zeros((n, 2, n_ages))
    q[:, :, 5:] = 1.0  # nobody lives beyond age 4
    reference_age = np.full((n, 2, n_ages), 2.0)
    births = np.full((n, 2), 1000.0)
    per_birth = np.zeros(n)
    per_birth[3] = 5000.0  # one cohort, born 2028
    rate = np.full(n, 0.03)
    result = capital_fund(
        years=years,
        births=births,
        death_probability=q,
        reference_age=reference_age,
        nominal_return=rate,
        price_index=np.ones(n),
        per_birth=per_birth,
        mean_pension=np.full((n, 2), 1e9),
    )
    assert result.payments.sum() == pytest.approx(2 * 1000.0 * 5000.0 / 1e6)
    assert result.fund[-1] == pytest.approx(0.0, abs=1e-9)
    assert result.fund.max() > 9.0
    discount = 1.0 / np.cumprod(1 + rate)
    weight = (1 + rate / 2) * discount
    assert np.sum(result.payouts * weight) == pytest.approx(
        result.payments.sum() * weight[3], rel=1e-9
    )
    # pensions in the ages 2, 3 and 4 (years 2030 to 2032)
    assert np.flatnonzero(result.payouts).tolist() == [5, 6, 7]


def test_survival_of_a_cohort_follows_the_death_probabilities() -> None:
    q = np.zeros((10, 2, 4))
    q[:, 0, :] = [0.1, 0.2, 0.5, 1.0]
    survival = survival_of_cohort(q, 2, 0, 4)
    assert survival[:4] == pytest.approx([0.9, 0.72, 0.36, 0.0])


def test_payments_per_birth_follow_prices_or_stay_fixed() -> None:
    years = np.arange(2025, 2035)
    prices = 1.02 ** np.arange(10)
    indexed = payments_per_birth(years, 30000.0, 2030, prices, True)
    fixed = payments_per_birth(years, 30000.0, 2030, prices, False)
    assert indexed[:5].tolist() == [0.0] * 5
    assert indexed[5] == pytest.approx(30000.0)
    assert indexed[9] == pytest.approx(30000.0 * 1.02**4)
    assert fixed[5:].tolist() == [30000.0] * 5


def test_higher_return_gives_more_relief() -> None:
    low = run(with_values(birth_capital_amount=30000.0)).yearly
    high = run(
        with_values(birth_capital_amount=30000.0, birth_capital_return_difference=0.01)
    ).yearly
    assert high["birth_capital_relief"].loc[2100] > low["birth_capital_relief"].loc[2100]
    assert isinstance(low, pd.DataFrame)
