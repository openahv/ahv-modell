"""Levers that reach new pensions only: a pension keeps the rules of the year in which it begins (C-3.11).

Until 23 December 2026 a cohort counted as new in the year in which it turned 65, whatever its reference
age: with 66 a whole cohort missed the lever, with 64 a current pension changed.
"""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pytest

from ahv_model.benefits import BenefitsResults
from ahv_model.benefits.new_pensions import beginning, rule_of_the_beginning
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters

MEN, WOMEN = 0, 1
FIRST = 2025
LEVERS: dict[str, dict[str, float]] = {
    "none": {},
    "credits": {"credit_effect_factor": 0.5},
    "cap": {"couple_pension_cap_factor": 2.0},
    "years": {"full_pension_contribution_years": 45.0},
}


@cache
def inputs() -> ResolvedParameters:
    return load_inputs("base")


@cache
def benefits(age: float, lever: str, start: int = 2030) -> BenefitsResults:
    """Module C with this reference age for both sexes from 2028 on and a lever from its start year on."""
    base = inputs()
    values = {
        **base.values,
        "couple_cap_new_pensions_only": np.ones(len(base.years)),
    }
    for name in ("reference_age_men", "reference_age_women"):
        values[name] = np.where(base.years >= 2028, age, values[name])
    for name, value in LEVERS[lever].items():
        values[name] = np.where(base.years >= start, value, values[name])
    return run(replace(base, values=values)).benefits


@pytest.mark.parametrize("lever", ["credits", "cap", "years"])
@pytest.mark.parametrize("age", [64, 65, 66])
def test_a_lever_changes_every_new_pension_and_no_current_one(age: int, lever: str) -> None:
    """Reference age 64 or 66 from 2028 on, the lever from 2030 on. The cohort of 1964 begins at 66 in 2030
    and is new, the one of 1965 begins at 64 in 2029 and is not. With 66 everybody can have 45
    contribution years, so 45 for the full pension cut nothing."""
    without, reform = benefits(age, "none"), benefits(age, lever)
    changed = np.abs(reform.pension_level - without.pension_level) > 1e-9
    for year in range(2030, 2045):
        for a in range(max(age, 64), 80):
            cohort = year - a
            if (
                cohort < 1958 or 1961 <= cohort <= 1963
            ):  # women of 1961 to 1963 begin between 64 and 65
                continue
            begins = cohort + (age if cohort + 65 >= 2028 else 65)
            expected = begins >= 2030 and (age, lever) != (66, "years")
            assert changed[year - FIRST, :, a].tolist() == [expected] * 2, (cohort, year)
    assert not changed[: 2030 - FIRST].any()  # nothing before the start


def test_women_with_a_reference_age_between_64_and_65_begin_in_two_years() -> None:
    """Half the credits from 2027 on. Born in 1961, women reach 64 1/4 in 2025 and 2026: no change. Born in
    1962, half of them reach 64 1/2 in 2026 and half in 2027: half of the change. Born in 1963, they
    reach 64 3/4 in 2027 and 2028: the whole change, like those born in 1964 with 65 years."""
    without, reform = benefits(65, "none"), benefits(65, "credits", start=2027)
    change = {
        cohort: float(
            reform.pension_level[cohort + 65 - FIRST, WOMEN, 65]
            - without.pension_level[cohort + 65 - FIRST, WOMEN, 65]
        )
        for cohort in (1961, 1962, 1963, 1964)
    }
    assert change[1964] < -0.01
    assert change[1961] == 0
    assert change[1962] == pytest.approx(change[1964] / 2)
    assert change[1963] == pytest.approx(change[1964])


def test_the_year_of_the_beginning_by_hand() -> None:
    """Four years, one age pattern each. Claiming age 65: who is 66 began a year before. 65 1/4: three
    quarters of a cohort begin in the year they turn 65, a quarter in the next, 0.25 on average. After
    a fall from 65 to 63 in the third year all who are old enough begin then, also those aged 64."""
    ages = 68

    def of(*claiming: float) -> np.ndarray:
        return beginning(np.array(claiming)[:, None, None] * np.ones((1, 1, ages)))[:, 0]

    assert of(65, 65, 65, 65)[3, 65:].tolist() == [3, 2, 1]
    quarter = of(65.25, 65.25, 65.25, 65.25)
    assert quarter[2, 65] == 2  # those who have begun did so this year
    assert quarter[3, 66:].tolist() == [2.25, 1.25]
    fall = of(65, 65, 63, 63)
    assert fall[2, 63:66].tolist() == [2, 2, 2]
    assert fall[3, 63:67].tolist() == [3, 2, 2, 2]


def test_a_rule_counts_by_the_years_in_which_a_cohort_begins() -> None:
    """A rule that starts in the third year reaches a cohort that began in the second and the third year
    with a quarter and three quarters by its three quarters. Who draws before the claiming age has the
    rule of the year in which the cohort turned 65."""
    rule = np.array([0.0, 0.0, 1.0, 1.0])
    begun = np.zeros((4, 68))
    begun[3, 66] = 1.75
    claimed = np.ones((4, 68))
    assert rule_of_the_beginning(rule, begun, claimed, 65)[3, 66] == pytest.approx(0.75)
    assert rule_of_the_beginning(rule, begun, np.zeros((4, 68)), 65)[3, 65:].tolist() == [1, 1, 0]
