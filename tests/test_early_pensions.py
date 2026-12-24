"""Pensions drawn before the claiming age under another reference age (Entscheid C-1.7, point 6).

Until 23 December 2026 the model paid the mean pension of the whole cohort to those who drew early at
65 with the reference age 66: 1.57 minimum pensions, against 1.16 at 64. The second review with another
AI model found it. The expected values are computed here by hand from the statistics and the rate.
"""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model.benefits import BenefitsResults
from ahv_model.benefits.early_pensions import CohortAges, early_pension_level
from ahv_model.benefits.pension_level import cut_for_years_drawn
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters

MEN, WOMEN = 0, 1
RATE = 0.068  # Art. 56bis AHVV, per year
FOLLOW_PARTLY = {"reference_age_pass_through": 0.66, "early_withdrawal_minimum_age_shift": 0.5}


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


def level_against_new_pension(results: BenefitsResults) -> np.ndarray:
    """Mean pensions against the new pension of the year, ``[year, sex, age]``."""
    new = results.yearly[["new_pension_level_men", "new_pension_level_women"]].to_numpy()
    return results.pension_level / new[:, :, None]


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


@pytest.mark.parametrize("new_law", [True, False], ids=["begins later", "began before"])
@pytest.mark.parametrize("rise", [-1.0, 0.25, 1.0, 2.0])
@pytest.mark.parametrize("earliest_age_follows", [0.0, 0.5, 1.0])
def test_the_cuts_of_the_early_drawers_add_up_to_the_cut_of_the_cohort(
    rise: float, earliest_age_follows: float, new_law: bool
) -> None:
    """The mean cut of a cohort is the share of its early drawers times what each of them loses: the two
    formulas are one cut, spread over the cohort and with the persons who have it. A cohort that could draw
    early before the reform loses nothing."""
    base = inputs()
    shape = (len(base.years), 2, 111)
    values = {
        **base.values,
        "early_withdrawal_minimum_age_shift": np.full(len(base.years), earliest_age_follows),
    }
    parameters = replace(base, values=values)
    begins_later = np.full(shape, new_law)
    ages = CohortAges(
        np.full(shape, 65 + rise), np.full(shape, 65.0), np.full(shape, 65 + rise), begins_later
    )
    extension = np.full(shape, (1 - earliest_age_follows) * rise)
    level_men = before_the_cut() * (1 - 2 * RATE)
    early = early_pension_level(parameters, ages, extension, None, level_men)
    share = np.array([0.07, 0.06])
    mean_cut = cut_for_years_drawn(
        parameters,
        np.zeros(shape[:2]),
        extension[:, :, 65],
        share,
        level_men,
        65,
        begins_later[:, :, 65],
    )
    assert share * (level_men - early[:, :, 65]) == pytest.approx(mean_cut)
    assert (mean_cut == 0).all() == (earliest_age_follows == 1 or not new_law)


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
    """Born in 1967, 64 years old in 2031: 0.814 of a new pension with their own cuts for three years from
    62 on, 0.861 before the cut. One year more until 66 costs the ordinary rate, if the reform started when
    they were 62, in 2029. One year less until 64 gives back a third of their own cut, not 6.8 percent,
    which is more than they ever lost."""
    own = inputs().at_start("early_pension_level_transition")
    new = level(benefits(), 2031, WOMEN, 64) / own
    later = level(benefits(66, start=2029), 2031, WOMEN, 64) / new
    assert later == pytest.approx(own - before_the_cut() * RATE)
    assert level(benefits(66, start=2030), 2031, WOMEN, 64) / new == pytest.approx(own)
    earlier = level(benefits(64), 2031, WOMEN, 63) / new
    assert earlier == pytest.approx(own + (before_the_cut() - own) / 3)


def test_the_year_more_of_the_transition_cohorts_costs_the_rate_of_its_day() -> None:
    """Women born in 1968 are 62 in 2030. With the reference age 66 and four percent from 2030 on their
    fourth year costs 4 and not 6.8 percent, for them at 64 and for the cohort from 66 on."""
    base = inputs()
    values = dict(base.values)
    for name in ("reference_age_men", "reference_age_women"):
        values[name] = np.where(base.years >= 2030, 66.0, values[name])
    values["early_withdrawal_reduction_rate"] = np.where(base.years >= 2030, 0.04, RATE)
    law, reform = benefits(), run(replace(base, values=values)).benefits
    own = base.at_start("early_pension_level_transition")
    at_64 = level(reform, 2032, WOMEN, 64) / level(law, 2032, WOMEN, 64) * own
    assert at_64 == pytest.approx(own - before_the_cut() * 0.04)
    cut = 1 - level(reform, 2034, WOMEN, 66) / level(law, 2034, WOMEN, 66)
    drawn_after = law.take_up_profile[WOMEN, 1 - law.first_offset]
    assert cut == pytest.approx(0.1 / drawn_after * before_the_cut() * 0.04)


@pytest.mark.parametrize("cohort", [1965, 1967, 1969, 1970, 1975, 1990])
def test_a_cohort_carries_the_cut_of_all_its_early_drawers(cohort: int) -> None:
    """Women, reference age 66 from 2027 on, when those born in 1965 are 62: what an early drawer loses at 65
    times her share is what the cohort loses from 66 on. Of the cohorts 1961 to 1969 ten percent draw early,
    of the others 5.6 (decision C-1.6). Until 23 December 2026 the cohort carried the cut of 5.6 percent."""
    law, reform = benefits(), benefits(66, start=2027)
    at_65, at_66 = cohort + 65, cohort + 66
    new = float(law.yearly["new_pension_level_women"].loc[at_65 - 1])
    lost = (level(law, at_65 - 1, WOMEN, 64) - level(reform, at_65 - 1, WOMEN, 64)) / new
    assert lost == pytest.approx(before_the_cut() * RATE, rel=0.01)
    share = 0.1 if cohort <= 1969 else inputs().at_start("early_withdrawal_rate_women")
    drawn_after = law.take_up_profile[WOMEN, 1 - law.first_offset]
    cut = 1 - level(reform, at_66, WOMEN, 66) / level(law, at_66, WOMEN, 66)
    assert cut == pytest.approx(share / drawn_after * before_the_cut() * RATE)


def test_with_the_reference_age_64_a_cohort_gets_back_what_its_early_drawers_get_back() -> None:
    """Women aged 65 in 2032. Born in 1967, ten percent of them get back a third of 0.861 - 0.814. Born in
    1975 (65 in 2040), 5.6 percent get back the ordinary rate for one year."""
    law, reform = benefits(), benefits(64)
    drawn_after = law.take_up_profile[WOMEN, 1 - law.first_offset]
    own = before_the_cut() - inputs().at_start("early_pension_level_transition")
    ordinary = inputs().at_start("early_withdrawal_rate_women") * before_the_cut() * RATE
    for year, expected in ((2032, 0.1 * own / 3), (2040, ordinary)):
        more = level(reform, year, WOMEN, 65) / level(law, year, WOMEN, 65) - 1
        assert more == pytest.approx(expected / drawn_after), year


@pytest.mark.parametrize(
    "settings", [{}, {"early_withdrawal_minimum_age_shift": 1.0}, FOLLOW_PARTLY]
)
@pytest.mark.parametrize("age", [62, 64, 65.5, 66, 67, 70])
def test_no_pension_changes_before_the_reform_starts(
    age: float, settings: dict[str, float]
) -> None:
    """Another reference age from 2030 on: up to 2029 every pension and every amount is the same, to the last
    bit. Until 23 December 2026 the higher cut counted from 2027 on, and with an earliest age that rises too
    up to 10 300 pensions were missing before the start. Only the share of the commuters in employment
    moves, because the participation rates rise before the start (decision B-2.2)."""
    law, reform = benefits(), benefits(age, **settings)
    before = slice(0, 2030 - 2025)
    assert np.array_equal(reform.pensioners[before], law.pensioners[before])
    assert np.array_equal(reform.pension_level[before], law.pension_level[before])
    amounts = law.yearly.columns.drop("commuter_share")
    pd.testing.assert_frame_equal(
        reform.yearly.loc[:2029, amounts], law.yearly.loc[:2029, amounts], check_exact=True
    )
    assert not np.array_equal(reform.pensioners[2030 - 2025], law.pensioners[2030 - 2025])


def test_who_drew_early_before_the_reform_keeps_the_old_cut() -> None:
    """Women, reference age 66 from 2035 on. Born in 1971, they are 63 in 2034 and keep the cut for two years,
    at 65 too, and their cohort loses nothing at 66. Born in 1972, they are 63 in 2035 and lose three."""
    law, reform = benefits(), benefits(66, start=2035)
    drawn_after = law.take_up_profile[WOMEN, 1 - law.first_offset]
    share = inputs().at_start("early_withdrawal_rate_women") / drawn_after
    for cohort, years in ((1971, 2), (1972, 3)):
        at_65 = level(reform, cohort + 65, WOMEN, 65) / level(law, cohort + 65, WOMEN, 65)
        assert at_65 == pytest.approx(before_the_cut() * (1 - years * RATE)), cohort
        at_66 = level(reform, cohort + 66, WOMEN, 66) / level(law, cohort + 66, WOMEN, 66)
        assert at_66 == pytest.approx(1 - share * before_the_cut() * RATE * (years - 2)), cohort


@pytest.mark.parametrize(("age", "years_back"), [(64, (0, 1, 1)), (63, (0, 1, 2)), (62, (0, 1, 2))])
def test_a_cut_comes_back_only_for_years_that_nobody_has_drawn(
    age: int, years_back: tuple[int, int, int]
) -> None:
    """A lower reference age from 2036 on. Women born in 1971 are 65 then and have drawn early for two
    years: nothing comes back. Born in 1972, they are 64 and have drawn for one, born in 1973 for none.
    Until 23 December 2026 all three got back the cut of every year above the new reference age."""
    law, reform = benefits(), benefits(age, start=2036)
    drawn_after = law.take_up_profile[WOMEN, 1 - law.first_offset]
    share = inputs().at_start("early_withdrawal_rate_women") / drawn_after
    for cohort, years in zip((1971, 1972, 1973), years_back, strict=True):
        year = cohort + 65
        more = level(reform, year, WOMEN, 65) / level(law, year, WOMEN, 65) - 1
        assert more == pytest.approx(share * before_the_cut() * RATE * years), cohort


def test_with_a_lower_reference_age_the_slider_of_the_earliest_age_does_nothing() -> None:
    """The slider is a share of a rise. Until 23 December 2026 it let women draw from 61 on with 64."""
    lower, moved = benefits(64), benefits(64, early_withdrawal_minimum_age_shift=1.0)
    assert np.array_equal(lower.pensioners, moved.pensioners)
    assert np.array_equal(lower.pension_level, moved.pension_level)
    assert not lower.pensioners[2040 - 2025, :, :63].any()


def test_nobody_loses_a_running_pension_when_the_earliest_age_rises() -> None:
    """Reference age 67 and earliest age 65 from 2030 on. Men born in 1966 drew at 63 in 2029 and go on at 64
    in 2030, those born in 1967 cannot begin at 63 any more."""
    law, reform = benefits(), benefits(67, early_withdrawal_minimum_age_shift=1.0)
    in_2030 = 2030 - 2025
    assert reform.pensioners[in_2030, MEN, 64] == pytest.approx(law.pensioners[in_2030, MEN, 64])
    assert law.pensioners[in_2030, MEN, 63] > 1000
    assert reform.pensioners[in_2030, MEN, 63] == 0


@pytest.mark.parametrize("earliest_age_follows", [0.0, 1.0])
@pytest.mark.parametrize("age", [64, 66, 67])
def test_nobody_before_the_reference_age_gets_more_than_an_early_drawer_today(
    age: int, earliest_age_follows: float
) -> None:
    """Before the reference age only early drawers have a pension. Today it is cut for two years, with the
    reference age 64 for one, because the minimum age stays at 63. From 2036 on, when no cohort from before the
    reform draws early, nobody gets more at any age, against the new pension of the year. Two percent of
    room are for the supplement of the widowed, which grows with the age."""
    law = benefits()
    reform = benefits(age, early_withdrawal_minimum_age_shift=earliest_age_follows)
    years = 1 if age == 64 else 2
    today = level_against_new_pension(law)[2036 - 2025 :, :, 63:65].max()
    limit = today * (1 - years * RATE) / (1 - 2 * RATE) * 1.02
    found = np.where(reform.pensioners > 1, level_against_new_pension(reform), 0)
    assert found[2036 - 2025 :, :, :age].max() < limit
    assert found[2036 - 2025 :, :, age].min() > 1.1 * limit  # at the reference age everybody draws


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
