"""Incomes below the allowance after the reference age (Entscheid B-4.5, @eq-freibetrag-mittel)."""

from __future__ import annotations

from dataclasses import replace

import numpy as np
import pytest

from ahv_model.labour.income import exempt_income_per_person
from ahv_model.model import load_inputs, run

ALLOWANCE, MEAN, BELOW = 16_800.0, 30_000.0, 0.62


def exempt(allowance: list[float], index: list[float], below: float = BELOW) -> np.ndarray:
    both = np.column_stack([index, index])
    return exempt_income_per_person(np.array(allowance), both, MEAN, below, ALLOWANCE)[:, 0]


def test_the_mean_of_income_or_allowance_by_simulation() -> None:
    """Two million incomes with 62 percent below 16,800 francs and the mean 30,000: on average
    10,329 francs are free. With wages 1.5 times as high it is more, but less than 1.5 times."""
    draws = np.random.default_rng(1).normal(size=2_000_000)
    incomes = np.exp(np.log(10_871) + 1.4248 * draws)
    assert (incomes < ALLOWANCE).mean() == pytest.approx(BELOW, abs=0.002)
    assert incomes.mean() == pytest.approx(MEAN, rel=0.01)
    by_formula = exempt([ALLOWANCE, ALLOWANCE], [1.0, 1.5])
    by_count = [np.minimum(incomes * g, ALLOWANCE).mean() for g in (1.0, 1.5)]
    np.testing.assert_allclose(by_formula, by_count, rtol=0.002)
    assert by_formula[0] == pytest.approx(10_329, abs=1)


def test_a_small_rise_reaches_only_those_above_the_allowance() -> None:
    """One franc more allowance frees one franc for the 38 percent who earn more."""
    more = exempt([ALLOWANCE, ALLOWANCE + 1], [1.0, 1.0])
    assert more[1] - more[0] == pytest.approx(0.38, abs=1e-4)


def test_without_incomes_below_or_without_an_allowance() -> None:
    """Everybody earns enough: the whole allowance is free. No allowance: nothing is free."""
    np.testing.assert_allclose(exempt([ALLOWANCE, 20_000.0], [1.0, 1.2], 0.0), [ALLOWANCE, 20_000])
    np.testing.assert_allclose(exempt([ALLOWANCE, 0.0], [1.0, 1.2])[1], 0.0)


def test_the_lever_matches_the_federal_figures() -> None:
    """Allowance of 1.5 minimum pensions from 2030: the Federal Council expects 54, 55, 58, 60 and
    70 million francs less in contributions (2031 to 2034 and 2040, prices of 2024)."""
    base = load_inputs("base")
    before = run(base).yearly
    raised = 0.02268 * before["minimum_pension"].to_numpy() / 1260
    path = np.where(base.years >= 2030, raised, base["pensioner_allowance"])
    after = run(replace(base, values={**base.values, "pensioner_allowance": path})).yearly
    lost = (before["contributions"] - after["contributions"]) / (before["price_index"] * 1.002)
    federal = {2031: 54, 2032: 55, 2033: 58, 2034: 60, 2040: 70}
    for year, value in federal.items():
        assert lost[year] == pytest.approx(value, rel=0.08), year
