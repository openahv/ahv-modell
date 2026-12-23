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


def with_rate(rate: float, start: int) -> ResolvedParameters:
    base = inputs()
    path = np.where(base.years >= start, rate, base["early_withdrawal_reduction_rate"])
    return replace(base, values={**base.values, "early_withdrawal_reduction_rate": path})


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


def test_lower_rates_cost_what_the_federal_government_expects() -> None:
    """Reform AHV 2030 with lower rates from 2031 on, 4.3 percent on average: 8, 19, 29, 40, 50, 60,
    70, 80 and 90 million francs in 2032 to 2040 (explanatory report of 20 May 2026, p. 139). The
    model knows only the early drawing in Switzerland and stays up to a third below."""
    before = run(inputs()).yearly["expenditure_2025_prices"]
    after = run(with_rate(0.043, 2031)).yearly["expenditure_2025_prices"]
    more = (after - before).loc[2031:2040]
    assert more.is_monotonic_increasing
    assert 55 < more[2040] < 90
