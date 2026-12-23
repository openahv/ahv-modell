"""Yearly amounts from the mean of two year ends (Entscheid C-5.8, @eq-jahresmittel)."""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model.benefits.yearly_amounts import pensions_before_start
from ahv_model.labour import labour_before_start
from ahv_model.model import load_inputs, run
from ahv_model.numerics import mean_of_year_ends
from ahv_model.parameters import ResolvedParameters
from ahv_model.reference_age import current_law_reference_ages

BEFORE = {"amounts_from_two_year_ends": 0.0, "pension_calibration": 0.994611}
"""The rule before the decision: December times twelve, with its own factor."""


@cache
def inputs() -> ResolvedParameters:
    return load_inputs("base")


@cache
def yearly(step_to_66: bool = False, old_rule: bool = False) -> pd.DataFrame:
    parameters = inputs()
    values = dict(parameters.values)
    if old_rule:
        values |= {name: np.full(len(parameters.years), value) for name, value in BEFORE.items()}
    if step_to_66:
        for name in ("reference_age_men", "reference_age_women"):
            values[name] = np.where(parameters.years >= 2030, 66.0, values[name])
    return run(replace(parameters, values=values)).yearly


def test_the_mean_takes_the_year_before_the_first_one() -> None:
    """100, 120 and 90 at the year ends, 80 before: the years count 90, 110 and 105."""
    stock = np.array([100.0, 120.0, 90.0])
    assert mean_of_year_ends(stock, np.array(80.0)).tolist() == [90.0, 110.0, 105.0]
    assert mean_of_year_ends(stock).tolist() == [50.0, 110.0, 105.0]


def test_the_factor_is_the_accounts_over_the_pensions_of_the_statistics() -> None:
    """52 087,05 Mio. booked, 12 times 1260 francs times the mean of the two stocks."""
    parameters = inputs()
    before = pensions_before_start(parameters)
    sums = parameters.tables["pension_sums_by_type"].at_year(2025).sum() * 1000 / 1260
    stock = (before.old_age.sum() + before.others.sum() + sums) / 2
    factor = (52_092.06 - 5.01) * 1e6 / (12 * 1260 * stock)
    assert parameters.at_start("pension_calibration") == pytest.approx(factor, abs=1e-6)
    assert sums / (before.old_age.sum() + before.others.sum()) - 1 == pytest.approx(0.018, abs=5e-4)


def test_the_base_year_stays_on_the_accounts_and_the_widowers_come_closer() -> None:
    """The totals of 2025 are booked. The register pays the widowers 63 Mio. francs in 2025; their
    number grew by a third, December times twelve gives 68."""
    new, old = yearly(), yearly(old_rule=True)
    for column in ("expenditure", "contributions", "helplessness_allowances", "fund"):
        assert new[column][2025] == pytest.approx(old[column][2025], abs=0.02), column
    assert new["widower_pensions"][2025] == pytest.approx(62.7, abs=0.1)
    assert old["widower_pensions"][2025] == pytest.approx(68.3, abs=0.1)


def test_a_higher_reference_age_saves_half_as_much_in_its_first_year() -> None:
    """A step to 66 on 1 January 2030: at the end of the year a whole cohort is missing, during the
    year half of it on average. From the third year on both rules save the same."""

    def saved(old_rule: bool) -> pd.Series:
        with_step = yearly(step_to_66=True, old_rule=old_rule)["expenditure"]
        return yearly(old_rule=old_rule)["expenditure"] - with_step

    part = saved(False) / saved(True)
    assert part[2030] == pytest.approx(0.51, abs=0.02)
    assert part[2033] == pytest.approx(1.0, abs=0.015)


def test_the_labour_volume_before_the_start_follows_the_same_formulas() -> None:
    """2025 the volume grew by 0.6 percent (men) and 1.7 percent (women); measured with the rates
    of the scenario of the BFS and the commuters of the fourth quarters it was 0.67 and 1.73."""
    parameters = inputs()
    result = run(parameters)
    population = result.demography.population.population[0]
    commuters, short_term = (
        np.array([parameters.at_start(f"{name}_{sex}") for sex in ("men", "women")])
        for name in ("cross_border_commuters", "short_term_residents")
    )
    law = current_law_reference_ages(parameters, population.shape[1])[0]
    volume, _ = labour_before_start(parameters, population, law, commuters, short_term)
    now = result.yearly.loc[2025, ["labour_volume_men", "labour_volume_women"]].to_numpy(float)
    assert now / volume - 1 == pytest.approx([0.0067, 0.0173], abs=0.0007)
