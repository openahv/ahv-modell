"""The cut of the husbands' pensions follows the age at which the wives draw (Entscheid C-3.12)."""

from __future__ import annotations

from dataclasses import replace

import numpy as np
import pytest

from ahv_model.benefits.later_couple_cut import (
    age_women_draw_from,
    later_cut_factor,
    log_share_kept,
)
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters


def _with(**values: float) -> ResolvedParameters:
    parameters = load_inputs("base")
    paths = {
        name: np.where(parameters.years > parameters.years[0], value, parameters.values[name])
        for name, value in values.items()
    }
    return replace(parameters, values={**parameters.values, **paths})


def test_the_age_from_which_women_draw_follows_the_cohort_that_begins() -> None:
    """Ages 62 to 67 at the end of the year. Claiming at 64.25 (cohort aged 64): three quarters of
    it draw, so women draw from 64.25. A jump from 65 to 66.5 between two cohorts: the cohort aged
    65 has not begun, the one aged 66 (claiming at 65) has: women draw from 66."""
    young = np.full(62, 65.0)
    step = np.r_[young, 65.0, 64.5, 64.25, 64.0, 64.0, 64.0]
    jump = np.r_[young, 66.5, 66.5, 66.5, 66.5, 65.0, 65.0]
    np.testing.assert_allclose(age_women_draw_from(np.array([step, jump])), [64.25, 66.0])


def test_the_share_kept_by_hand() -> None:
    """Entry at 65, last age 67, no rise at 65, factors 0.98 (65), 0.99 (66), 1.002 (67).

    The rise without cuts is 0, 0.001 and 0.002 at 65, 66 and 67, so the cuts are 2 percent (65),
    1.1 percent (66) and none from 67 on. Below 65 1 percent at 64 and 63, half of it at 62."""
    kept = log_share_kept(np.array([0.98, 0.99, 1.002]), 65, 70, 0.01, 0.5, 0.0, 67)
    cuts = 1 - np.exp(np.diff(kept))
    np.testing.assert_allclose(cuts[62:69], [0.005, 0.01, 0.01, 0.02, 0.011, 0, 0], atol=1e-12)


def test_the_cut_comes_a_year_later_and_does_not_fall_away() -> None:
    """Cuts of 10 percent at 65 and none after. Women draw a year later from the second year on.

    A man aged 65 in the base year is 66 then and has not been cut yet: 1/0.9. A man who enters at
    65 stands where 64 stood (no cut there either): 1. From 67 on the cut has come: 1."""
    log_kept = np.zeros(70)
    log_kept[66:] = np.log(0.9)
    factor = later_cut_factor(log_kept, np.array([0.0, 1.0, 1.0]), 65)
    np.testing.assert_allclose(factor[0], 1.0, rtol=0, atol=0)
    assert factor[1, 66] == pytest.approx(1 / 0.9)
    assert factor[2, 66] == pytest.approx(1 / 0.9)
    assert factor[1, 65] == pytest.approx(1.0)
    np.testing.assert_allclose(factor[1:, 67:], 1.0)


def test_only_the_men_change_and_the_base_year_stays() -> None:
    """Without the rule the model of before; with it men between 65 and 80 receive more from 2026."""
    new, old = run(_with()), run(_with(couple_cut_follows_wife=0.0))
    np.testing.assert_array_equal(new.benefits.pension_level[0], old.benefits.pension_level[0])
    np.testing.assert_array_equal(
        new.benefits.pension_level[:, 1], old.benefits.pension_level[:, 1]
    )
    ratio = new.benefits.pension_level[5, 0, 65:] / old.benefits.pension_level[5, 0, 65:]
    assert (ratio[1:14] > 1).all()
    np.testing.assert_allclose(ratio[20:], 1.0, atol=1e-12)
    more = new.yearly["expenditure"] - old.yearly["expenditure"]
    assert (more.loc[2026:] > 0).all()


def test_a_higher_reference_age_shifts_the_cut_too() -> None:
    """Reference age 66 for women and men from 2030: the shift follows the claiming age."""
    parameters = load_inputs("base")
    age = np.where(parameters.years >= 2030, 66.0, 65.0)

    def saving(share: float) -> float:
        rule = np.full(len(parameters.years), share)
        ages = {"reference_age_men": age, "reference_age_women": age}
        law = {**parameters.values, "couple_cut_follows_wife": rule}
        before = run(replace(parameters, values=law)).yearly["expenditure"]
        after = run(replace(parameters, values={**law, **ages})).yearly["expenditure"]
        return float((before - after).loc[2040])

    assert saving(1.0) < saving(0.0)
