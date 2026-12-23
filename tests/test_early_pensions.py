"""Pensions drawn before the claiming age under another reference age (Entscheid C-1.7, point 6).

Until 23 December 2026 the model paid the mean pension of the whole cohort to those who drew early at
65 with the reference age 66: 1.57 minimum pensions, against 1.16 at 64. The second review with another
AI model found it. The expected values are computed here by hand from the statistics and the rate.
"""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pytest

from ahv_model.benefits import BenefitsResults
from ahv_model.benefits.early_pensions import CohortAges, early_pension_level
from ahv_model.benefits.pension_level import cut_for_years_drawn
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters

MEN, WOMEN = 0, 1
RATE = 0.068  # Art. 56bis AHVV, per year


@cache
def inputs() -> ResolvedParameters:
    return load_inputs("base")


@cache
def benefits(age: float = 65.0, start: int = 2030, **settings: float) -> BenefitsResults:
    """Module C with this reference age for both sexes from a year on."""
    base = inputs()
    values = dict(base.values)
    if age != 65.0:
        for name in ("reference_age_men", "reference_age_women"):
            values[name] = np.where(base.years >= start, age, values[name])
    for name, value in settings.items():
        values[name] = np.full(len(base.years), value)
    return run(replace(base, values=values)).benefits


def level(results: BenefitsResults, year: int, sex: int, age: int) -> float:
    return float(results.pension_level[year - 2025, sex, age])


@cache
def before_the_cut() -> float:
    """Pension of an early drawer before the cut against a new pension: the men below 65 have 0.744 of
    the pension of those aged 65 after a cut of two years."""
    start = inputs().at_start
    counts = inputs().tables["old_age_pensions_switzerland"].at_year(2025)[MEN, 0]
    sums = inputs().tables["old_age_pension_sums_switzerland"].at_year(2025)[MEN, 0]
    early = start("old_age_pension_sum_early_men") / start("old_age_pensions_early_men")
    return early / (sums / counts) / (1 - 2 * RATE)


def test_at_65_with_the_reference_age_66_the_pension_is_cut_for_three_years() -> None:
    """Women born in 1975 have the ordinary rates. In 2040 they draw early at 65, three years before
    66 when they began at 63: 0.86 · (1 - 3 · 0.068) = 0.685 of the new pension."""
    assert before_the_cut() == pytest.approx(0.86, abs=0.001)
    new = level(benefits(), 2040, WOMEN, 65)
    expected = before_the_cut() * (1 - 3 * RATE)
    assert expected == pytest.approx(0.6853, abs=1e-4)
    assert level(benefits(66), 2040, WOMEN, 65) / new == pytest.approx(expected)


@pytest.mark.parametrize(("age", "years"), [(66, 3), (67, 4), (68, 5)])
def test_nothing_jumps_at_65(age: int, years: int) -> None:
    """The same persons draw at 63, 64, 65 and up to the reference age, so their pension stays the same:
    before, it rose by a third at 65. From the reference age on the cohort is complete."""
    results = benefits(age)
    new = level(benefits(), 2050, WOMEN, 65)
    for drawn_at in (63, 64, 65):
        found = level(results, 2050, WOMEN, drawn_at) / new
        assert found == pytest.approx(before_the_cut() * (1 - years * RATE)), drawn_at
    for sex in (MEN, WOMEN):  # the ageing factors move a pension by less than two percent a year
        pensions = [level(results, 2050, sex, a) for a in range(63, age)]
        assert np.abs(np.diff(pensions) / pensions[:-1]).max() < 0.02
        assert level(results, 2050, sex, age) > 1.4 * pensions[-1]


def test_from_the_claiming_age_on_the_cohort_carries_the_cut_on_average() -> None:
    """At 66 everybody draws. The mean is the pension of 65 with its ageing factor, less the cut of one
    more year for the early drawers: 0.068 · 0.86 · their share."""
    law, reform = benefits(), benefits(66)
    share = law.take_up_profile[WOMEN, 1] / law.take_up_profile[WOMEN, 1 - law.first_offset]
    expected = 1 - RATE * before_the_cut() * share
    for age in (66, 70):
        found = level(reform, 2050, WOMEN, age) / level(law, 2050, WOMEN, age)
        assert found == pytest.approx(expected), age


@pytest.mark.parametrize("rise", [-1.0, 0.25, 1.0, 2.0])
@pytest.mark.parametrize("earliest_age_follows", [0.0, 0.5, 1.0])
def test_the_cuts_of_the_early_drawers_add_up_to_the_cut_of_the_cohort(
    rise: float, earliest_age_follows: float
) -> None:
    """The mean cut of a cohort is the share of its early drawers times what each of them loses: the two
    formulas are one cut, spread over the cohort and with the persons who have it."""
    base = inputs()
    shape = (len(base.years), 2, 111)
    values = {
        **base.values,
        "early_withdrawal_minimum_age_shift": np.full(len(base.years), earliest_age_follows),
    }
    parameters = replace(base, values=values)
    ages = CohortAges(np.full(shape, 65 + rise), np.full(shape, 65.0), np.full(shape, 65 + rise))
    extension = np.full(shape, (1 - earliest_age_follows) * rise)
    level_men = before_the_cut() * (1 - 2 * RATE)
    early = early_pension_level(parameters, ages, extension, None, level_men)
    share = np.array([0.07, 0.06])
    mean_cut = cut_for_years_drawn(
        parameters, np.zeros(shape[:2]), extension[:, :, 65], share, level_men, 65
    )
    assert share * (level_men - early[:, :, 65]) == pytest.approx(mean_cut)
    assert (mean_cut == 0).all() == (earliest_age_follows == 1)


def test_quarters_of_a_year_lie_between_the_whole_ages() -> None:
    """With the reference age 65.5 half of those aged 65 have reached it at the end of the year. The mean
    is the mixture by the number of pensions: 0.906 of the one half draw, 0.056 of the other."""
    at_65 = [level(benefits(age), 2050, WOMEN, 65) for age in (65, 65.25, 65.5, 65.75, 66)]
    assert (np.diff(at_65) < 0).all()
    law = benefits()
    first, early = law.take_up_profile[WOMEN, -law.first_offset], law.take_up_profile[WOMEN, 1]
    assert (first, early) == (pytest.approx(0.906, abs=5e-4), pytest.approx(0.056))
    claimed = first / (first + early)
    share = early / law.take_up_profile[WOMEN, 1 - law.first_offset]
    whole = 1 - 0.5 * RATE * before_the_cut() * share
    drawn_early = before_the_cut() * (1 - 2.5 * RATE)
    expected = claimed * whole + (1 - claimed) * drawn_early
    assert at_65[2] / at_65[0] == pytest.approx(expected)


def test_a_reference_age_of_64_is_the_mirror() -> None:
    """At 63 there is one year left to 64: 6.8 instead of 13.6 percent. From 64 on nobody is cut."""
    new = level(benefits(), 2040, WOMEN, 65)
    results = benefits(64)
    assert level(results, 2040, WOMEN, 63) / new == pytest.approx(before_the_cut() * (1 - RATE))
    assert level(results, 2040, WOMEN, 64) == level(results, 2040, WOMEN, 65) > new


def test_women_of_the_transition_cohorts_keep_their_rates() -> None:
    """Born in 1967, 64 years old in 2031: 0.814 of a new pension with their own cuts. One year more until
    66 costs the ordinary rate, one year less until 64 changes nothing."""
    own = inputs().at_start("early_pension_level_transition")
    new = level(benefits(), 2031, WOMEN, 64) / own
    later = level(benefits(66), 2031, WOMEN, 64) / new
    assert later == pytest.approx(own - before_the_cut() * RATE)
    assert level(benefits(64), 2031, WOMEN, 63) / new == pytest.approx(own)


def test_a_rate_holds_from_the_year_in_which_the_early_drawing_began() -> None:
    """Reference age 66 and four percent from 2036 on: who is 65 in 2037 began at 63 in 2035 and keeps 6.8
    percent for all three years, who is 65 in 2038 began in 2036."""
    base = inputs()
    values = dict(base.values)
    for name in ("reference_age_men", "reference_age_women"):
        values[name] = np.where(base.years >= 2030, 66.0, values[name])
    values["early_withdrawal_reduction_rate"] = np.where(base.years >= 2036, 0.04, RATE)
    results = run(replace(base, values=values)).benefits
    for year, rate in ((2037, RATE), (2038, 0.04)):
        found = level(results, year, WOMEN, 65) / level(benefits(), year, WOMEN, 65)
        assert found == pytest.approx(before_the_cut() * (1 - 3 * rate)), year


def test_with_the_minimum_age_moving_along_two_years_stay_two_years() -> None:
    """Early drawing from 64 on at the reference age 66: the same cut as today, now also at 65."""
    results = benefits(66, early_withdrawal_minimum_age_shift=1.0)
    new = level(benefits(), 2040, WOMEN, 65)
    for age in (64, 65):
        found = level(results, 2040, WOMEN, age) / new
        assert found == pytest.approx(before_the_cut() * (1 - 2 * RATE)), age


def test_without_another_reference_age_nothing_changes() -> None:
    """The rule touches no cohort with the reference age of current law, to the last bit."""
    without = benefits(early_cut_by_years_drawn=0.0)
    assert np.array_equal(benefits().pension_level, without.pension_level)
    assert np.array_equal(benefits().pensioners, without.pensioners)
