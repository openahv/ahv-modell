"""The cut of early drawing by the years drawn (Entscheid C-1.7, @eq-kuerzung)."""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model.benefits.pension_level import cut_for_years_drawn
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters


@cache
def inputs() -> ResolvedParameters:
    return load_inputs("base")


def from_year(start: int, **settings: float) -> ResolvedParameters:
    base = inputs()
    changed = {name: np.where(base.years >= start, v, base[name]) for name, v in settings.items()}
    return replace(base, values={**base.values, **changed})


def with_rate(rate: float, start: int) -> ResolvedParameters:
    return from_year(start, early_withdrawal_reduction_rate=rate)


def cut(parameters: ResolvedParameters, wedge: float, extension: float) -> pd.DataFrame:
    shape = (len(parameters.years), 2)
    values = cut_for_years_drawn(
        parameters,
        np.full(shape, wedge),
        np.full(shape, extension),
        np.array([0.07, 0.06]),
        0.7776,
        65,
    )
    return pd.DataFrame(values, index=parameters.years, columns=["men", "women"])


def test_the_years_of_early_drawing_by_hand() -> None:
    """Early drawers have 0.7776 / (1 - 2 · 0.068) = 0.9 of a new pension before the cut. With the
    reference age 66, claiming fully later and the minimum age 63 they draw one year more:
    0.068 · 0.9 · 0.07 = 0.43 percent of the men's pensions. If a third of a year of the rise does not
    reach claiming, all others are cut for 0.34 years too."""
    all_later = cut(inputs(), wedge=0.0, extension=1.0)
    assert all_later["men"].to_numpy() == pytest.approx(0.068 * 0.9 * 0.07)
    assert all_later["women"].to_numpy() == pytest.approx(0.068 * 0.9 * 0.06)
    partly = cut(inputs(), wedge=0.34, extension=0.66)
    assert partly["men"].to_numpy() == pytest.approx(0.068 * (0.34 + 0.9 * 0.07 * 0.66))


def test_another_rate_reaches_the_early_drawing_there_is() -> None:
    """Four percent from 2030 on: the men who reach 65 in 2030 drew before and keep 6.8 percent, from
    2031 on they get back 0.028 · 2 years · 0.9 · 0.07. Women up to the cohort 1969 (65 in 2034) have
    rates of their own."""
    back = cut(with_rate(0.04, 2030), wedge=0.0, extension=0.0)
    assert back["men"].loc[:2030].to_numpy() == pytest.approx(0)
    assert back["men"].loc[2031:].to_numpy() == pytest.approx(-0.028 * 2 * 0.9 * 0.07)
    assert back["women"].loc[:2034].to_numpy() == pytest.approx(0)
    assert back["women"].loc[2035:].to_numpy() == pytest.approx(-0.028 * 2 * 0.9 * 0.06)


def test_a_closed_window_leaves_nothing_to_cut() -> None:
    """At the reference age 63 nobody draws early: the cut of the base year comes back at its old
    rate, 0.068 · 2 years · 0.9 · 0.07, whatever the new rate is."""
    for rate in (0.0, 0.04, 0.1):
        closed = cut(with_rate(rate, 2030), wedge=0.0, extension=-2.0)
        assert closed["men"].to_numpy() == pytest.approx(-0.068 * 2 * 0.9 * 0.07), rate


def test_the_rate_changes_nothing_once_nobody_draws_early() -> None:
    """Reference age 63 for both from 2030 on together with another rate from 2030 on: the same
    expenditure with 0, 4, 6.8 and 10 percent. With 64 a lower rate costs in no year less."""

    def expenditure(age: float, rate: float) -> np.ndarray:
        ages = dict.fromkeys(("reference_age_men", "reference_age_women"), age)
        settings = from_year(2030, early_withdrawal_reduction_rate=rate, **ages)
        return run(settings).yearly["expenditure"].to_numpy()

    law = expenditure(63.0, 0.068)
    for rate in (0.0, 0.04, 0.1):
        assert expenditure(63.0, rate) == pytest.approx(law, rel=1e-12), rate
    assert (expenditure(64.0, 0.04) >= expenditure(64.0, 0.068) - 1e-6).all()


def test_the_pension_drawn_early_follows_the_rate_of_its_start() -> None:
    """Four percent from 2030 on: who draws at 63 in 2030 has 0.92 / 0.864 of the old pension, who is
    64 then began before and gets it from 2031 on. The women born from 1961 to 1969 keep theirs."""
    before = run(inputs()).benefits.pension_level
    after = run(with_rate(0.04, 2030)).benefits.pension_level
    year = {t: t - 2025 for t in (2029, 2030, 2031, 2033)}
    men, women, more = 0, 1, 0.92 / 0.864
    assert after[year[2029], men, 63] == before[year[2029], men, 63]
    assert after[year[2030], men, 63] / before[year[2030], men, 63] == pytest.approx(more)
    assert after[year[2030], men, 64] == before[year[2030], men, 64]
    # The new pension of 2031 itself holds less of the cut (@eq-kuerzung), so the quotient is higher.
    new = after[year[2031], men, 65] / before[year[2031], men, 65]
    assert after[year[2031], men, 64] / before[year[2031], men, 64] == pytest.approx(more * new)
    assert after[year[2031], women, 63] == before[year[2031], women, 63]
    assert after[year[2033], women, 63] / before[year[2033], women, 63] == pytest.approx(more)


def test_the_cost_of_the_reform_2030_lies_between_two_of_its_rates() -> None:
    """The BSV names what the new rates of the reform AHV 2030 cost: 3, 8, 19, 29, 40, 50, 60, 70, 80 and
    90 million francs in 2031 to 2040, 449 together (explanatory report of 20 May 2026, p. 139), but no
    mean rate. Counted like the BSV, December for the whole year, the lowest rate of the draft, 2.4
    percent, costs more and the mean of all pensions, 5.1 percent, less (Entscheid C-1.7). The 4.3
    percent that give 449 are derived from the series, so this sum checks no rule."""
    december = {"amounts_from_two_year_ends": np.zeros, "pension_calibration": np.ones}

    def expenditure(parameters: ResolvedParameters) -> pd.Series:
        years = len(parameters.years)
        counted = {name: value(years) for name, value in december.items()}
        changed = replace(parameters, values={**parameters.values, **counted})
        return run(changed).yearly["expenditure_2025_prices"]

    base = expenditure(inputs())
    cost = {rate: expenditure(with_rate(rate, 2031)) - base for rate in (0.024, 0.043, 0.051)}
    lowest, derived, mean = (more.loc[2031:2040] for more in cost.values())
    assert lowest.sum() == pytest.approx(791, abs=1)
    assert mean.sum() == pytest.approx(305, abs=1)
    assert derived.sum() == pytest.approx(449, abs=1)
    assert derived.is_monotonic_increasing
    assert derived[2040] == pytest.approx(90, abs=15)
