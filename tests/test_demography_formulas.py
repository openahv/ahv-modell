"""Formulas of the demography module against hand calculations.

Every expected number was calculated by hand from the formulas in the module docstrings (the
calculation stands in the docstring or comment of each test), not copied from the output of the
functions. The inputs are tiny: two sexes (men first), three or four ages, one to three years.
"""

import math
from dataclasses import replace

import numpy as np
import pytest
from numpy.typing import ArrayLike

from ahv_model.age_groups import population_by_age_group
from ahv_model.demography.inputs import shares, split_oldest_class, sum_oldest_ages
from ahv_model.demography.mortality import (
    death_probabilities,
    decline_weight,
    factor_by_age,
    force_of_mortality,
    life_expectancy,
    life_expectancy_at,
    mortality_factor,
)
from ahv_model.demography.projection import (
    MEN,
    WOMEN,
    DemographyInputs,
    Population,
    births_by_sex,
    check_no_negative_stock,
    check_population,
    deaths_and_end_of_year,
    emigrants_by_age,
    one_year_older,
    project_population,
)
from ahv_model.numerics import solve_increasing
from ahv_model.parameters import ResolvedTable

# ---------------------------------------------------------------------------------------------
# mortality.py: force of mortality and death probabilities
# ---------------------------------------------------------------------------------------------

FORCE_FIRST = np.array([[0.1, 0.2, 0.4], [0.05, 0.1, 0.2]])  # [sex, age] of the first table
FORCE_LAST = np.array([[0.05, 0.1, 0.2], [0.1, 0.2, 0.4]])  # [sex, age] of the last table
# Men: last = first / 2 (ratio 1/2, mortality falls). Women: last = 2 · first (ratio 2, rises).


NO_PLATEAU = np.zeros(2)
"""A plateau of zero for two years: the rule never binds."""


def _q_from_force(force: ArrayLike) -> np.ndarray:
    """q = 1 − e^(−m)."""
    return 1 - np.exp(-np.asarray(force))


def _probabilities(factor: ArrayLike) -> np.ndarray:
    """Death probabilities of the test tables for a factor per year and sex, without plateau."""
    by_year_and_sex = np.asarray(factor, dtype=float)
    no_plateau = np.zeros(len(by_year_and_sex))
    return death_probabilities(FORCE_FIRST, FORCE_LAST, by_year_and_sex[..., None], no_plateau, 2)


def test_force_of_mortality_is_minus_log_of_survival() -> None:
    """m = −ln(1 − q): q = 0.5 gives ln 2, q = 1 − e⁻² gives 2, q = 0 gives 0."""
    q = np.array([0.5, 1 - math.exp(-2), 0.0])
    assert force_of_mortality(q) == pytest.approx([math.log(2), 2.0, 0.0])


def test_factor_zero_gives_the_first_table() -> None:
    """κ = 0: m = m_first · ratio⁰ = m_first, so q = 1 − e^(−m_first)."""
    q = _probabilities([[0.0, 0.0]])
    assert q[0] == pytest.approx(_q_from_force(FORCE_FIRST))


def test_factor_one_gives_the_last_table() -> None:
    """κ = 1: m = m_first · ratio¹ = m_last, so q = 1 − e^(−m_last)."""
    q = _probabilities([[1.0, 1.0]])
    assert q[0] == pytest.approx(_q_from_force(FORCE_LAST))


def test_factor_two_continues_the_ratio_beyond_the_last_table() -> None:
    """κ = 2: m = m_first · ratio².

    Men (ratio 1/2): m = (0.1, 0.2, 0.4) / 4 = (0.025, 0.05, 0.1).
    Women (ratio 2): m = (0.05, 0.1, 0.2) · 4 = (0.2, 0.4, 0.8).
    """
    q = _probabilities([[2.0, 2.0]])
    expected = _q_from_force([[0.025, 0.05, 0.1], [0.2, 0.4, 0.8]])
    assert q[0] == pytest.approx(expected)


def test_factor_one_half_gives_the_geometric_mean_of_the_two_forces() -> None:
    """κ = 1/2: m = m_first · ratio^(1/2) = sqrt(m_first · m_last).

    Both sexes: m_first · m_last = (0.005, 0.02, 0.08), so m = (0.0707, 0.1414, 0.2828).
    """
    q = _probabilities([[0.5, 0.5]])
    force = [math.sqrt(0.005), math.sqrt(0.02), math.sqrt(0.08)]
    assert q[0] == pytest.approx(_q_from_force([force, force]))


def test_negative_factor_raises_mortality_where_it_falls_over_time() -> None:
    """κ = −1: m = m_first · ratio⁻¹.

    Men (ratio 1/2): m = 2 · (0.1, 0.2, 0.4) = (0.2, 0.4, 0.8), above the first table.
    Women (ratio 2): m = (0.05, 0.1, 0.2) / 2 = (0.025, 0.05, 0.1), below the first table.
    """
    q = _probabilities([[-1.0, -1.0]])
    assert q[0] == pytest.approx(_q_from_force([[0.2, 0.4, 0.8], [0.025, 0.05, 0.1]]))
    assert (q[0, MEN] > _q_from_force(FORCE_FIRST[MEN])).all()


def test_death_probabilities_have_shape_year_sex_age_and_one_factor_per_year_and_sex() -> None:
    """Factor ``[year, sex]`` → ``[year, sex, age]``; every cell uses its own κ.

    κ = [[0, 1], [1, 0], [2, −1]]. Year 0: men first table, women last table. Year 1: men last,
    women first. Year 2: men κ = 2 → m = (0.025, 0.05, 0.1); women κ = −1 → m = (0.025, 0.05, 0.1).
    """
    factor = np.array([[0.0, 1.0], [1.0, 0.0], [2.0, -1.0]])
    q = _probabilities(factor)
    assert q.shape == (3, 2, 3)
    assert q[0, MEN] == pytest.approx(_q_from_force(FORCE_FIRST[MEN]))
    assert q[0, WOMEN] == pytest.approx(_q_from_force(FORCE_LAST[WOMEN]))
    assert q[1, MEN] == pytest.approx(_q_from_force(FORCE_LAST[MEN]))
    assert q[1, WOMEN] == pytest.approx(_q_from_force(FORCE_FIRST[WOMEN]))
    assert q[2, MEN] == pytest.approx(_q_from_force([0.025, 0.05, 0.1]))
    assert q[2, WOMEN] == pytest.approx(_q_from_force([0.025, 0.05, 0.1]))


def test_plateau_raises_low_probabilities_from_the_plateau_age_on() -> None:
    """κ = 2: men q = 1 − e^(−(0.025, 0.05, 0.1)) = (0.0247, 0.0488, 0.0952), women
    q = 1 − e^(−(0.2, 0.4, 0.8)) = (0.181, 0.330, 0.551). Plateau 0.06 from age 1: men age 1 rises
    to 0.06, age 2 (0.0952) and the youngest stay; women are above 0.06 everywhere."""
    factor = np.full((1, 2, 3), 2.0)
    q = death_probabilities(FORCE_FIRST, FORCE_LAST, factor, np.array([0.06]), 1)
    men = _q_from_force([0.025, 0.05, 0.1])
    assert q[0, MEN] == pytest.approx([men[0], 0.06, men[2]])
    assert q[0, WOMEN] == pytest.approx(_q_from_force([0.2, 0.4, 0.8]))


def test_open_class_dies_at_least_as_fast_as_the_age_below_after_the_plateau() -> None:
    """Plateau 0.2 from age 1, men κ = 2: age 1 0.0488 → 0.2, open class 0.0952 → 0.2 (equal)."""
    factor = np.full((1, 2, 3), 2.0)
    q = death_probabilities(FORCE_FIRST, FORCE_LAST, factor, np.array([0.2]), 1)
    assert q[0, MEN, 1:] == pytest.approx([0.2, 0.2])


def test_decline_weight_is_one_up_to_the_taper_age_then_falls_to_zero_at_the_open_class() -> None:
    """Five ages, open class ω = 4, taper age 2: w = min(1, max(0, (4 − a)/2)) = (1, 1, 1, 0.5, 0)."""
    assert decline_weight(5, 2.0) == pytest.approx([1.0, 1.0, 1.0, 0.5, 0.0])


YEARS_AFTER_HORIZON = np.array([2055, 2056, 2057, 2058, 2059])
FACTOR_PATH = np.array([[1.0, 2.0], [1.2, 2.0], [1.4, 2.0], [9.0, 9.0], [9.0, 9.0]])
"""ξ per year and sex: men rise by 0.2 a year to 2057, women stay; 2058 and 2059 are not used."""


def test_factor_by_age_continues_with_constant_steps_from_the_first_year_with_constant_rates() -> (
    None
):
    """H = 2055, F = 2058, weight (1, 0.5, 0). Step = (ξ(2057) − ξ(2055)) / (2057 − 2055):
    men (1.4 − 1)/2 = 0.2, women 0. 2058: men 1.4 + 1 · w · 0.2 = (1.6, 1.5, 1.4); 2059:
    1.4 + 2 · w · 0.2 = (1.8, 1.6, 1.4). Women stay at 2. Up to 2057 the same factor at every
    age."""
    by_age = factor_by_age(
        FACTOR_PATH, YEARS_AFTER_HORIZON, 2055, np.ones(5), 2058, np.array([1.0, 0.5, 0.0])
    )
    assert by_age.shape == (5, 2, 3)
    assert by_age[:3, MEN] == pytest.approx(np.repeat([[1.0], [1.2], [1.4]], 3, axis=1))
    assert by_age[3, MEN] == pytest.approx([1.6, 1.5, 1.4])
    assert by_age[4, MEN] == pytest.approx([1.8, 1.6, 1.4])
    assert by_age[3:, WOMEN] == pytest.approx(np.full((2, 3), 2.0))


@pytest.mark.parametrize(("scale", "men"), [(0.0, [1.0, 1.0, 1.0]), (2.0, [1.0, 1.4, 1.8])])
def test_factor_by_age_scales_the_decline_after_the_horizon(scale: float, men: list[float]) -> None:
    """ξ^k(t) = ξ(H) + k · (ξ(t) − ξ(H)), H = 2055, no constant rates (F after the last year):
    men ξ = (1, 1.2, 1.4); k = 0 keeps 1, k = 2 gives (1, 1.4, 1.8). The year H stays."""
    by_age = factor_by_age(
        FACTOR_PATH[:3], YEARS_AFTER_HORIZON[:3], 2055, np.full(3, scale), 2131, np.ones(2)
    )
    assert by_age[:, MEN, 0] == pytest.approx(men)
    assert by_age[:, MEN, 1] == pytest.approx(men)


def test_factor_by_age_leaves_years_up_to_the_horizon_alone() -> None:
    """A run that ends before the horizon (back-calculation): every age gets the factor."""
    years = np.array([2015, 2016])
    factor = np.array([[0.1, 0.2], [0.3, 0.4]])
    by_age = factor_by_age(factor, years, 2055, np.full(2, 2.0), 2076, np.array([1.0, 0.0]))
    assert by_age == pytest.approx(np.repeat(factor[..., None], 2, axis=2))


# ---------------------------------------------------------------------------------------------
# mortality.py: life expectancy
# ---------------------------------------------------------------------------------------------

Q_THREE_AGES = np.array([0.1, 0.2, 0.5])  # ages 0, 1 and the open class 2


def test_life_expectancy_at_birth_hand_calculation() -> None:
    """q = (0.1, 0.2, 0.5), open class at age 2, x = 0.

    S(0..3) = 1, 0.9, 0.72, 0.36.
    l(0) = 1 (by definition, not (1 + 0.9)/2), l(1) = (0.9 + 0.72)/2 = 0.81,
    l(2) = (0.72 + 0.36)/2 = 0.54.
    Years lived below the open class: (1 + 0.81)/2 + (0.81 + 0.54)/2 = 0.905 + 0.675 = 1.58.
    Open class: l(2) · (2 − 0.5)/(2 · 0.5) = 0.54 · 1.5 = 0.81.
    e(0) = (1.58 + 0.81)/l(0) = 2.39.
    """
    assert life_expectancy(Q_THREE_AGES, 0) == pytest.approx(2.39)


def test_life_expectancy_at_age_one_hand_calculation() -> None:
    """q = (0.1, 0.2, 0.5), x = 1: the count starts again with S(1) = 1.

    S(1..3) = 1, 0.8, 0.4 (q(0) plays no role).
    l(1) = (1 + 0.8)/2 = 0.9 (no special case for x ≥ 1), l(2) = (0.8 + 0.4)/2 = 0.6.
    Years lived below the open class: (0.9 + 0.6)/2 = 0.75.
    Open class: 0.6 · 1.5 = 0.9.
    e(1) = (0.75 + 0.9)/0.9 = 1.65/0.9 = 11/6.
    """
    assert life_expectancy(Q_THREE_AGES, 1) == pytest.approx(11 / 6)


def test_life_expectancy_in_the_open_class_alone() -> None:
    """x = ω = 2, q(ω) = 0.5: S(2) = 1, S(3) = 0.5, l(2) = 0.75, nothing below the open class.

    e(2) = l(2) · (2 − 0.5)/(2 · 0.5) / l(2) = 1.5 = (2 − q)/(2q), whatever l(2) is.
    """
    assert life_expectancy(Q_THREE_AGES, 2) == pytest.approx(1.5)


def test_life_expectancy_when_everybody_dies_in_the_year_the_last_age_is_reached() -> None:
    """q = (0, 0, 1): nobody dies before the open class, everybody in it dies within the year.

    S(0..3) = 1, 1, 1, 0.
    l(0) = 1, l(1) = (1 + 1)/2 = 1, l(2) = (1 + 0)/2 = 0.5: half of the group is dead before the
    birthday on which age 2 is reached, half after it.
    Years lived: (1 + 1)/2 + (1 + 0.5)/2 = 1 + 0.75 = 1.75.
    Open class: l(2) · (2 − 1)/(2 · 1) = 0.5 · 0.5 = 0.25.
    e(0) = 1.75 + 0.25 = 2.0. Likewise e(1) = (0.75 + 0.25)/l(1) = 1 and e(2) = 0.25/0.5 = 0.5.
    """
    q = np.array([0.0, 0.0, 1.0])
    assert life_expectancy(q, 0) == pytest.approx(2.0)
    assert life_expectancy(q, 1) == pytest.approx(1.0)
    assert life_expectancy(q, 2) == pytest.approx(0.5)


def test_life_expectancy_depends_only_on_the_ages_from_x_on() -> None:
    """Changing q below x leaves e(x) alone (x ≥ 1): e(1) = 11/6 and e(2) = 1.5 for both tables.

    Table B differs from A only in q(0) (0.9 instead of 0.1), so e(0) differs: for B
    S(0..3) = 1, 0.1, 0.08, 0.04; l = (1, 0.09, 0.06); years lived 0.545 + 0.075 = 0.62;
    open class 0.06 · 1.5 = 0.09; e(0) = 0.71 (A: 2.39).
    """
    table_a = np.array([0.1, 0.2, 0.5])
    table_b = np.array([0.9, 0.2, 0.5])
    assert life_expectancy(table_a, 1) == pytest.approx(11 / 6)
    assert life_expectancy(table_b, 1) == pytest.approx(11 / 6)
    assert life_expectancy(table_a, 0) == pytest.approx(2.39)
    assert life_expectancy(table_b, 0) == pytest.approx(0.71)
    changed_below_open_class = np.array([0.7, 0.9, 0.5])
    assert life_expectancy(changed_below_open_class, 2) == pytest.approx(1.5)


def test_life_expectancy_gives_one_value_per_leading_index() -> None:
    """Two tables stacked as ``[row, age]`` give ``[row]``: (2.39, 0.71) as in the test above."""
    tables = np.array([[0.1, 0.2, 0.5], [0.9, 0.2, 0.5]])
    assert life_expectancy(tables, 0) == pytest.approx([2.39, 0.71])


ROW_A = [0.1, 0.2, 0.5]  # e(0) = 2.39, e(1) = 11/6, e(2) = 1.5 (see above)
ROW_B = [0.1, 0.4, 0.5]
# Row B: x = 0: S(0..3) = 1, 0.9, 0.54, 0.27, l = (1, 0.72, 0.405), years lived
# 0.86 + 0.5625 = 1.4225, open class 0.405 · 1.5 = 0.6075, e(0) = 2.03.
# x = 1: S(1..3) = 1, 0.6, 0.3, l = (0.8, 0.45), years lived 0.625, open class 0.675,
# e(1) = 1.3/0.8 = 1.625. x = 2: e(2) = 1.5.


def test_life_expectancy_at_a_whole_age_equals_life_expectancy() -> None:
    """x = 1 in both years: e(1) = 11/6 for row A and 1.625 for row B."""
    table = np.array([ROW_A, ROW_B])
    result = life_expectancy_at(table, np.array([1.0, 1.0]))
    assert result == pytest.approx([11 / 6, 1.625])
    assert result == pytest.approx(life_expectancy(table, 1))


def test_life_expectancy_at_a_quarter_age_is_interpolated_linearly() -> None:
    """x = 0.25: e = 0.75 · e(0) + 0.25 · e(1).

    Row A: 0.75 · 2.39 + 0.25 · 11/6 = 1.7925 + 0.458333 = 2.250833.
    Row B: 0.75 · 2.03 + 0.25 · 1.625 = 1.5225 + 0.40625 = 1.92875.
    """
    table = np.array([ROW_A, ROW_B])
    result = life_expectancy_at(table, np.array([0.25, 0.25]))
    assert result == pytest.approx([0.75 * 2.39 + 0.25 * 11 / 6, 1.92875])


def test_life_expectancy_at_works_with_a_different_age_in_each_year() -> None:
    """Rows A, B, A with ages 0.25, 1.5, 1.0.

    Year 0 (A, 0.25): 0.75 · 2.39 + 0.25 · 11/6 = 2.250833.
    Year 1 (B, 1.5): 0.5 · e(1) + 0.5 · e(2) = 0.5 · 1.625 + 0.5 · 1.5 = 1.5625.
    Year 2 (A, 1.0): e(1) = 11/6 (weight 0 on e(2)).
    """
    table = np.array([ROW_A, ROW_B, ROW_A])
    result = life_expectancy_at(table, np.array([0.25, 1.5, 1.0]))
    assert result == pytest.approx([0.75 * 2.39 + 0.25 * 11 / 6, 1.5625, 11 / 6])


def test_mortality_factor_recovers_the_endpoints_of_the_two_tables() -> None:
    """A target equal to the life expectancy of a table gives κ = 0 (first) or κ = 1 (last).

    First table q = (0.1, 0.2, 0.5): e(0) = 2.39 (see above).
    Last table q = (0.05, 0.1, 0.25): S(0..3) = 1, 0.95, 0.855, 0.64125;
    l = (1, 0.9025, 0.748125); years lived 0.95125 + 0.8253125 = 1.7765625;
    open class 0.748125 · (2 − 0.25)/(2 · 0.25) = 0.748125 · 3.5 = 2.6184375; e(0) = 4.395.
    """
    first = force_of_mortality(np.array([[0.1, 0.2, 0.5]] * 2))  # [sex, age], same for both
    last = force_of_mortality(np.array([[0.05, 0.1, 0.25]] * 2))
    target = np.array([[2.39, 4.395], [4.395, 2.39]])  # [year, sex]
    factor = mortality_factor(first, last, target, NO_PLATEAU, 2)
    assert factor == pytest.approx(np.array([[0.0, 1.0], [1.0, 0.0]]), abs=1e-6)


def test_mortality_factor_round_trip() -> None:
    """Round trip, not a hand calculation: κ → e(0) → κ.

    Pick κ per year and sex, compute the life expectancy at birth from the death probabilities
    of these κ, and solve for κ again. Mortality falls from the first to the last table
    everywhere, so e(0) rises with κ and the solution is unique.
    """
    first = np.array([[0.02, 0.05, 0.2, 0.7], [0.015, 0.04, 0.15, 0.6]])
    last = np.array([[0.01, 0.03, 0.1, 0.5], [0.008, 0.02, 0.08, 0.4]])
    kappa = np.array([[0.3, 1.7], [1.7, 0.3]])  # [year, sex]
    target = life_expectancy(death_probabilities(first, last, kappa[..., None], NO_PLATEAU, 3), 0)
    assert target.shape == (2, 2)
    assert mortality_factor(first, last, target, NO_PLATEAU, 3) == pytest.approx(kappa, abs=1e-6)


def test_mortality_factor_round_trip_with_a_plateau_that_binds() -> None:
    """The solver counts the plateau: κ → e(0) with plateau 0.6 from age 3 → κ again. Women,
    κ = 1.7: force of the open class 0.6 · (0.4/0.6)^1.7 = 0.30, q = 0.26 < 0.6, so the plateau
    binds."""
    first = np.array([[0.02, 0.05, 0.2, 0.7], [0.015, 0.04, 0.15, 0.6]])
    last = np.array([[0.01, 0.03, 0.1, 0.5], [0.008, 0.02, 0.08, 0.4]])
    kappa = np.array([[0.3, 1.7], [1.7, 0.3]])
    plateau = np.full(2, 0.6)
    q = death_probabilities(first, last, kappa[..., None], plateau, 3)
    assert (q[..., 3] >= 0.6).all()
    assert q[0, WOMEN, 3] == pytest.approx(0.6)  # bound: without plateau below 0.6
    target = life_expectancy(q, 0)
    assert mortality_factor(first, last, target, plateau, 3) == pytest.approx(kappa, abs=1e-6)


# ---------------------------------------------------------------------------------------------
# numerics.py
# ---------------------------------------------------------------------------------------------


def test_solve_increasing_solves_a_cubic_for_several_targets() -> None:
    """x³ + x = target: 2 → x = 1 (1 + 1), 10 → x = 2 (8 + 2), 0 → x = 0, −2 → x = −1."""
    targets = np.array([2.0, 10.0, 0.0, -2.0])
    x = solve_increasing(lambda x: x**3 + x, targets)
    assert x == pytest.approx([1.0, 2.0, 0.0, -1.0], abs=1e-8)


def test_solve_increasing_raises_for_a_target_that_is_not_a_number() -> None:
    """A NaN target is never reached, even if the other elements are."""
    with pytest.raises(ArithmeticError):
        solve_increasing(lambda x: x**3 + x, np.array([2.0, np.nan]))


# ---------------------------------------------------------------------------------------------
# projection.py: single steps
# ---------------------------------------------------------------------------------------------


def test_one_year_older_shifts_every_age_and_merges_the_open_class() -> None:
    """Men (10, 20, 30, 40) and women (1, 2, 3, 4) at the end of the year.

    Men: age 0 empty, age 1 = 10, age 2 = 20, open class = 30 (age 2) + 40 (open) = 70.
    Women: (0, 1, 2, 3 + 4 = 7). The total stays 100 for men and 10 for women.
    """
    population = np.array([[10.0, 20.0, 30.0, 40.0], [1.0, 2.0, 3.0, 4.0]])
    at_start = one_year_older(population)
    assert at_start[MEN] == pytest.approx([0.0, 10.0, 20.0, 70.0])
    assert at_start[WOMEN] == pytest.approx([0.0, 1.0, 2.0, 7.0])
    assert at_start.sum(axis=1) == pytest.approx([100.0, 10.0])
    assert population[MEN] == pytest.approx([10.0, 20.0, 30.0, 40.0])  # input not changed


def test_emigrants_are_spread_in_proportion_to_rate_times_population() -> None:
    """Weights w = rate · population; age 0 uses the children aged 0 of the year before.

    Rates men (0.1, 0.2, 0.4), women (0.2, 0.1, 0.4). At the start of the year: men (–, 100, 50),
    women (–, 200, 25); children aged 0 at the end of the year before: men 30, women 20.
    Men: w = (0.1 · 30, 0.2 · 100, 0.4 · 50) = (3, 20, 20).
    Women: w = (0.2 · 20, 0.1 · 200, 0.4 · 25) = (4, 20, 10). Sum of w = 77.
    Total 154 = 2 · 77, so every weight is doubled: men (6, 40, 40), women (8, 40, 20).
    """
    rate = np.array([[0.1, 0.2, 0.4], [0.2, 0.1, 0.4]])
    at_start = np.array([[0.0, 100.0, 50.0], [0.0, 200.0, 25.0]])
    emigrants = emigrants_by_age(154.0, rate, at_start, np.array([30.0, 20.0]))
    assert emigrants[MEN] == pytest.approx([6.0, 40.0, 40.0])
    assert emigrants[WOMEN] == pytest.approx([8.0, 40.0, 20.0])
    assert emigrants.sum() == pytest.approx(154.0)


def test_emigrants_ignore_the_rate_level_and_keep_only_proportions() -> None:
    """Rates ten times larger give the same emigrants (the weights are divided by their sum)."""
    rate = np.array([[0.1, 0.2, 0.4], [0.2, 0.1, 0.4]])
    at_start = np.array([[0.0, 100.0, 50.0], [0.0, 200.0, 25.0]])
    children = np.array([30.0, 20.0])
    low = emigrants_by_age(154.0, rate, at_start, children)
    high = emigrants_by_age(154.0, 10 * rate, at_start, children)
    assert high == pytest.approx(low)


def test_deaths_and_end_of_year_hand_calculation() -> None:
    """D = q · (A + (I − E)/2) and P = A + I − E − D, shape [sex, age].

    Men age 0: D = 0.1 · (100 + (10 − 0)/2) = 0.1 · 105 = 10.5; P = 100 + 10 − 0 − 10.5 = 99.5.
    Men age 1: D = 0.5 · (200 + (0 − 20)/2) = 0.5 · 190 = 95; P = 200 + 0 − 20 − 95 = 85.
    Women age 0: D = 0.2 · (50 + (20 − 10)/2) = 0.2 · 55 = 11; P = 50 + 20 − 10 − 11 = 49.
    Women age 1: D = 0.25 · (80 + (4 − 0)/2) = 0.25 · 82 = 20.5; P = 80 + 4 − 0 − 20.5 = 63.5.
    """
    at_start = np.array([[100.0, 200.0], [50.0, 80.0]])
    immigrants = np.array([[10.0, 0.0], [20.0, 4.0]])
    emigrants = np.array([[0.0, 20.0], [10.0, 0.0]])
    q = np.array([[0.1, 0.5], [0.2, 0.25]])
    deaths, at_end = deaths_and_end_of_year(at_start, immigrants, emigrants, q)
    assert deaths == pytest.approx(np.array([[10.5, 95.0], [11.0, 20.5]]))
    assert at_end == pytest.approx(np.array([[99.5, 85.0], [49.0, 63.5]]))


def test_births_hand_calculation() -> None:
    """G = TFR · Σ f̃ · (start + end)/2; boys = G · ρ/(1 + ρ); girls = G/(1 + ρ), ρ = 1.05.

    TFR = 2, f̃ = (0.25, 0.75), women at start (150, 230), at end (170, 210).
    Mean women (160, 220); Σ f̃ · mean = 0.25 · 160 + 0.75 · 220 = 40 + 165 = 205; G = 410.
    Girls = 410/2.05 = 200; boys = 410 · 1.05/2.05 = 210.
    """
    births = births_by_sex(
        2.0,
        np.array([0.25, 0.75]),
        np.array([150.0, 230.0]),
        np.array([170.0, 210.0]),
        1.05,
    )
    assert births[0] == pytest.approx(210.0)  # boys first
    assert births[1] == pytest.approx(200.0)  # girls
    assert births.sum() == pytest.approx(410.0)


def test_births_split_evenly_when_the_sex_ratio_is_one() -> None:
    """ρ = 1: boys = G · 1/2 = girls. Same G = 410 as above, so 205 each."""
    births = births_by_sex(
        2.0,
        np.array([0.25, 0.75]),
        np.array([150.0, 230.0]),
        np.array([170.0, 210.0]),
        1.0,
    )
    assert births == pytest.approx([205.0, 205.0])


# ---------------------------------------------------------------------------------------------
# projection.py: the whole projection
# ---------------------------------------------------------------------------------------------

START_POPULATION = np.array([[10.0, 20.0, 30.0, 40.0], [10.0, 20.0, 30.0, 50.0]])  # [sex, age]


def _constant(value: ArrayLike, n_years: int) -> np.ndarray:
    """The same values in every year: ``[year, ...]``."""
    array = np.asarray(value, dtype=float)
    return np.broadcast_to(array, (n_years, *array.shape)).copy()


def _example_inputs(n_years: int = 2) -> DemographyInputs:
    """Inputs of the hand-calculated example, the same in every year.

    Ages 0, 1, 2 and the open class 3; fertile ages 1 and 2. Population at the end of 2025:
    men (10, 20, 30, 40), women (10, 20, 30, 50).
    """
    return DemographyInputs(
        years=np.arange(2025, 2025 + n_years),
        start_population=START_POPULATION.copy(),
        mortality_factor=np.zeros((n_years, 2)),  # only the death probabilities are used
        death_probability=_constant([[0.2, 0.25, 0.1, 0.4], [0.25, 0.1, 0.2, 0.5]], n_years),
        total_fertility_rate=_constant(2.0, n_years),
        fertility_profile=_constant([0.25, 0.75], n_years),
        first_fertile_age=1,
        sex_ratio_at_birth=_constant(1.5, n_years),
        immigration=_constant(100.0, n_years),
        immigration_profile=_constant(
            [[0.10, 0.15, 0.10, 0.05], [0.14, 0.14, 0.12, 0.20]], n_years
        ),
        emigration=_constant(52.0, n_years),
        emigration_rate=_constant([[0.1, 0.1, 0.2, 0.1], [0.2, 0.1, 0.1, 0.1]], n_years),
    )


def test_two_year_projection_hand_calculation() -> None:
    """Base year 2025 and one projection year 2026; all inputs as in ``_example_inputs``.

    Inputs: q men (0.2, 0.25, 0.1, 0.4), women (0.25, 0.1, 0.2, 0.5); TFR 2, f̃ = (0.25, 0.75)
    for the ages 1 and 2; ρ = 1.5 (boys = 3/5 G, girls = 2/5 G; not realistic, but exact);
    I = 100 with profile men (0.10, 0.15, 0.10, 0.05), women (0.14, 0.14, 0.12, 0.20);
    E = 52 with rates men (0.1, 0.1, 0.2, 0.1), women (0.2, 0.1, 0.1, 0.1).

    Step 1, start of 2026 (A, age 0 still empty): men (–, 10, 20, 30 + 40 = 70);
    women (–, 10, 20, 30 + 50 = 80).

    Step 2, immigrants (100 · profile): men (10, 15, 10, 5), women (14, 14, 12, 20).

    Step 3, emigrants. Weights rate · A, age 0 with the children aged 0 of 2025 (10 and 10):
    men (0.1 · 10, 0.1 · 10, 0.2 · 20, 0.1 · 70) = (1, 1, 4, 7), sum 13;
    women (0.2 · 10, 0.1 · 10, 0.1 · 20, 0.1 · 80) = (2, 1, 2, 8), sum 13. Total weight 26,
    E = 52 = 2 · 26: men (2, 2, 8, 14), women (4, 2, 4, 16).

    Step 6 needs the women at the end of the year before the newborns (ages 1 and 2):
    age 1: D = 0.1 · (10 + (14 − 2)/2) = 1.6, P = 10 + 14 − 2 − 1.6 = 20.4;
    age 2: D = 0.2 · (20 + (12 − 4)/2) = 4.8, P = 20 + 12 − 4 − 4.8 = 23.2.
    Mean women (10 + 20.4)/2 = 15.2 and (20 + 23.2)/2 = 21.6.
    G = 2 · (0.25 · 15.2 + 0.75 · 21.6) = 2 · (3.8 + 16.2) = 40; boys 24, girls 16.

    Start of the year with newborns: men (24, 10, 20, 70), women (16, 10, 20, 80).

    Steps 4 and 5, D = q · (A + (I − E)/2), P = A + I − E − D:
    men age 0: D = 0.2 · (24 + 8/2) = 5.6, P = 24 + 10 − 2 − 5.6 = 26.4;
    men age 1: D = 0.25 · (10 + 13/2) = 4.125, P = 10 + 15 − 2 − 4.125 = 18.875;
    men age 2: D = 0.1 · (20 + 2/2) = 2.1, P = 20 + 10 − 8 − 2.1 = 19.9;
    men open: D = 0.4 · (70 − 9/2) = 26.2, P = 70 + 5 − 14 − 26.2 = 34.8;
    women age 0: D = 0.25 · (16 + 10/2) = 5.25, P = 16 + 14 − 4 − 5.25 = 20.75;
    women age 1: D = 1.6, P = 20.4; women age 2: D = 4.8, P = 23.2 (from above);
    women open: D = 0.5 · (80 + 4/2) = 41, P = 80 + 20 − 16 − 41 = 43.

    Balance: men 100 + 24 − 38.025 + 40 − 26 = 99.975 = 26.4 + 18.875 + 19.9 + 34.8;
    women 110 + 16 − 52.65 + 60 − 26 = 107.35 = 20.75 + 20.4 + 23.2 + 43.
    """
    result = project_population(_example_inputs(2))
    assert result.years.tolist() == [2025, 2026]
    assert result.population[0] == pytest.approx(START_POPULATION)
    assert result.immigrants[1, MEN] == pytest.approx([10, 15, 10, 5])
    assert result.immigrants[1, WOMEN] == pytest.approx([14, 14, 12, 20])
    assert result.emigrants[1, MEN] == pytest.approx([2, 2, 8, 14])
    assert result.emigrants[1, WOMEN] == pytest.approx([4, 2, 4, 16])
    assert result.births[1] == pytest.approx([24, 16])
    assert result.deaths[1, MEN] == pytest.approx([5.6, 4.125, 2.1, 26.2])
    assert result.deaths[1, WOMEN] == pytest.approx([5.25, 1.6, 4.8, 41])
    assert result.population[1, MEN] == pytest.approx([26.4, 18.875, 19.9, 34.8])
    assert result.population[1, WOMEN] == pytest.approx([20.75, 20.4, 23.2, 43])
    assert result.population[1].sum(axis=1) == pytest.approx([99.975, 107.35])


def test_flows_of_the_base_year_are_nan() -> None:
    """Births, deaths, immigrants and emigrants of the base year are not computed."""
    result = project_population(_example_inputs(2))
    assert np.isnan(result.births[0]).all()
    assert np.isnan(result.deaths[0]).all()
    assert np.isnan(result.immigrants[0]).all()
    assert np.isnan(result.emigrants[0]).all()
    assert not np.isnan(result.population).any()


def test_projection_without_migration_deaths_and_births_only_ages_the_population() -> None:
    """q = 0, TFR = 0, I = E = 0, three years, men (10, 20, 30, 40), women (1, 2, 3, 4).

    2026: men (0, 10, 20, 30 + 40 = 70), women (0, 1, 2, 3 + 4 = 7).
    2027: men (0, 0, 10, 20 + 70 = 90), women (0, 0, 1, 2 + 7 = 9).
    The totals stay 100 and 10; no births, deaths or migration.
    """
    inputs = replace(
        _example_inputs(3),
        start_population=np.array([[10.0, 20.0, 30.0, 40.0], [1.0, 2.0, 3.0, 4.0]]),
        death_probability=np.zeros((3, 2, 4)),
        total_fertility_rate=np.zeros(3),
        immigration=np.zeros(3),
        emigration=np.zeros(3),
    )
    result = project_population(inputs)
    assert result.population[1, MEN] == pytest.approx([0, 10, 20, 70])
    assert result.population[1, WOMEN] == pytest.approx([0, 1, 2, 7])
    assert result.population[2, MEN] == pytest.approx([0, 0, 10, 90])
    assert result.population[2, WOMEN] == pytest.approx([0, 0, 1, 9])
    assert result.births[1:] == pytest.approx(0.0)
    assert result.deaths[1:] == pytest.approx(0.0)
    assert result.immigrants[1:] == pytest.approx(0.0)
    assert result.emigrants[1:] == pytest.approx(0.0)


def test_projection_with_certain_death_leaves_nobody_without_migration() -> None:
    """q = 1 at every age, I = E = 0, one projection year, TFR 2, f̃ = (0.25, 0.75), ρ = 1.5.

    D = A + (I − E)/2 = A, so P = A − D = 0 at every age, newborns included: they are counted in
    A(0) and die in the same year (q(0) = 1).
    A men (–, 10, 20, 70), women (–, 10, 20, 80), women at the end of the year 0 everywhere.
    Mean women at the ages 1 and 2: (10 + 0)/2 = 5 and (20 + 0)/2 = 10.
    G = 2 · (0.25 · 5 + 0.75 · 10) = 2 · 8.75 = 17.5; boys 10.5, girls 7.
    Deaths: men (10.5, 10, 20, 70), women (7, 10, 20, 80).
    """
    inputs = replace(
        _example_inputs(2),
        death_probability=np.ones((2, 2, 4)),
        immigration=np.zeros(2),
        emigration=np.zeros(2),
    )
    result = project_population(inputs)
    assert result.population[1] == pytest.approx(0.0)
    assert result.births[1] == pytest.approx([10.5, 7.0])
    assert result.deaths[1, MEN] == pytest.approx([10.5, 10, 20, 70])
    assert result.deaths[1, WOMEN] == pytest.approx([7, 10, 20, 80])


def test_projection_with_certain_death_keeps_half_of_the_net_migrants() -> None:
    """q = 1, E = 0, I = 16 spread evenly over the 8 cells (2 each), start population 1 per cell.

    D = A + (I − E)/2 = A + 1, so P = A + I − D = I/2 = 1 in every cell, whatever A is.
    A men (–, 1, 1, 1 + 1 = 2), women the same; women at the end 1 at the ages 1 and 2.
    Mean women (1 + 1)/2 = 1 at both fertile ages, so G = 2 · 1 = 2: boys 1.2, girls 0.8.
    Deaths = A + 1: men (1.2 + 1, 2, 2, 3) = (2.2, 2, 2, 3), women (0.8 + 1, 2, 2, 3).
    """
    inputs = replace(
        _example_inputs(2),
        start_population=np.ones((2, 4)),
        death_probability=np.ones((2, 2, 4)),
        immigration=_constant(16.0, 2),
        immigration_profile=_constant(np.full((2, 4), 1 / 8), 2),
        emigration=np.zeros(2),
        emigration_rate=np.ones((2, 2, 4)),
    )
    result = project_population(inputs)
    assert result.population[1] == pytest.approx(1.0)
    assert result.births[1] == pytest.approx([1.2, 0.8])
    assert result.deaths[1, MEN] == pytest.approx([2.2, 2, 2, 3])
    assert result.deaths[1, WOMEN] == pytest.approx([1.8, 2, 2, 3])


# ---------------------------------------------------------------------------------------------
# projection.py: the limit of the emigration (Entscheid A-1.9)
# ---------------------------------------------------------------------------------------------


def test_emigrants_never_exceed_the_limit_times_the_rates() -> None:
    """Rates 0.1 everywhere, 100 and 300 persons at age 1, no children: 0.1 · 400 = 40 persons
    leave at the official rates. 60 emigrations are 1.5 times that and pass a limit of 2; of 100
    only 2 · 40 = 80 leave, 20 and 60 by sex."""
    rate = np.full((2, 2), 0.1)
    at_start = np.array([[0.0, 100.0], [0.0, 300.0]])
    children = np.zeros(2)
    assert emigrants_by_age(60.0, rate, at_start, children, 2.0)[:, 1] == pytest.approx([15, 45])
    assert emigrants_by_age(100.0, rate, at_start, children, 2.0)[:, 1] == pytest.approx([20, 60])
    assert emigrants_by_age(100.0, rate, at_start, children)[:, 1] == pytest.approx([25, 75])


# ---------------------------------------------------------------------------------------------
# projection.py: a population that runs empty
# ---------------------------------------------------------------------------------------------


def test_projection_stops_in_the_first_year_with_a_negative_stock() -> None:
    """500 emigrations and no immigration against about 210 persons: every stock of 2026 turns
    negative. The run stops in 2026 and names both parameters of migration."""
    inputs = replace(
        _example_inputs(3), immigration=_constant(0.0, 3), emigration=_constant(500.0, 3)
    )
    with pytest.raises(ValueError, match=r"läuft leer\. Im Jahr 2026 ") as error:
        project_population(inputs)
    assert "(immigration: 0 pro Jahr)" in str(error.value)
    assert "(emigration: 500 pro Jahr)" in str(error.value)


def test_check_no_negative_stock_names_the_most_negative_sex_and_age() -> None:
    """Women aged 1 (−3) are below men in the open class (−2); thousands with ’."""
    at_end = np.array([[1.0, 2.0, 3.0, -2.0], [1.0, -3.0, 2.0, 4.0]])
    with pytest.raises(ValueError, match=r"Frauen im Alter 1 negativ \(−3 Personen\)") as error:
        check_no_negative_stock(2040, at_end, 120000.0, 250000.0)
    assert "Im Jahr 2040 " in str(error.value)
    assert "(immigration: 120’000 pro Jahr)" in str(error.value)
    assert "(emigration: 250’000 pro Jahr)" in str(error.value)


def test_check_no_negative_stock_names_the_open_class_and_parts_of_a_person() -> None:
    """Below one person the message shows a decimal, so it does not read «−0 Personen»."""
    at_end = np.array([[1.0, 2.0, 3.0, -0.3], [1.0, 1.0, 2.0, 4.0]])
    with pytest.raises(ValueError, match=r"Männer im Alter 3 und mehr negativ \(−0,3 Personen\)"):
        check_no_negative_stock(2040, at_end, 0.0, 1000.0)


@pytest.mark.parametrize(
    ("stock", "shown"),
    [(-0.04, "−0,04"), (-4e-6, "−0,000004"), (-1e-9, "−0,000000001")],
)
def test_check_no_negative_stock_shows_a_tiny_negative_stock_with_its_first_digit(
    stock: float, shown: str
) -> None:
    """A population that runs empty often starts with a rounding rest below 0,05 persons; the
    message shows its first digit, not «−0,0»."""
    at_end = np.array([[1.0, stock], [1.0, 1.0]])
    with pytest.raises(ValueError, match=rf"im Alter 1 und mehr negativ \({shown} Personen\)"):
        check_no_negative_stock(2040, at_end, 0.0, 1000.0)


def test_check_no_negative_stock_accepts_zero_and_leaves_nan_to_the_accounting_check() -> None:
    """A stock of 0 is possible; a missing number is not a sign of emigration and is found by
    :func:`check_population`."""
    check_no_negative_stock(2040, np.array([[0.0, 1.0], [np.nan, 2.0]]), 0.0, 0.0)


def test_check_no_negative_stock_names_a_negative_stock_next_to_a_missing_number() -> None:
    """A missing number (NaN) in the same year does not hide the negative stock in the message."""
    at_end = np.array([[np.nan, -1.0], [1.0, 2.0]])
    with pytest.raises(ValueError, match=r"Männer im Alter 1 und mehr negativ \(−1 Personen\)"):
        check_no_negative_stock(2040, at_end, 0.0, 1000.0)


# ---------------------------------------------------------------------------------------------
# projection.py: accounting checks
# ---------------------------------------------------------------------------------------------


def _three_year_result() -> Population:
    return project_population(_example_inputs(3))


def test_check_population_accepts_a_projection() -> None:
    """The balance P(t) = P(t − 1) + births − deaths + immigrations − emigrations holds."""
    check_population(_three_year_result())


def test_check_population_accepts_rounding_noise() -> None:
    """A change of 1e-10 on a stock of about 100 is a relative gap of 1e-12, below 1e-9."""
    result = _three_year_result()
    population = result.population.copy()
    population[2, MEN, 0] += 1e-10
    check_population(replace(result, population=population))


def test_check_population_names_the_year_of_a_broken_balance() -> None:
    """Adding one person to 2027 breaks only the balance of 2027."""
    result = _three_year_result()
    population = result.population.copy()
    population[2, MEN, 0] += 1.0
    with pytest.raises(AssertionError, match="Bevölkerungsbilanz verletzt im Jahr 2027"):
        check_population(replace(result, population=population))


def test_check_population_names_the_first_year_of_a_broken_balance() -> None:
    """Adding one person to 2026 breaks the balance of 2026 (and of 2027): the first one is named."""
    result = _three_year_result()
    population = result.population.copy()
    population[1, WOMEN, 2] += 1.0
    with pytest.raises(AssertionError, match="Bevölkerungsbilanz verletzt im Jahr 2026"):
        check_population(replace(result, population=population))


def test_check_population_finds_a_negative_population() -> None:
    """Men aged 0 are set to −1 in 2026 and the difference is added to men aged 1.

    The sum by sex stays the same, so the balance holds and only the sign is wrong.
    """
    result = _three_year_result()
    population = result.population.copy()
    shift = population[1, MEN, 0] + 1.0
    population[1, MEN, 1] += shift
    population[1, MEN, 0] -= shift
    assert population[1, MEN, 0] == pytest.approx(-1.0)
    with pytest.raises(AssertionError, match="Negativer oder fehlender Bestand im Jahr 2026"):
        check_population(replace(result, population=population))


def test_check_population_names_a_negative_stock_before_a_broken_balance() -> None:
    """Men aged 0 are set to −5 in 2026: the stock is negative and the balance broken. The
    message names the negative stock, the cause, not the balance."""
    result = _three_year_result()
    population = result.population.copy()
    population[1, MEN, 0] = -5.0
    with pytest.raises(AssertionError, match="Negativer oder fehlender Bestand im Jahr 2026"):
        check_population(replace(result, population=population))


def test_check_population_finds_a_nan_in_the_population() -> None:
    """A NaN in the population of 2026 makes the stock of 2026 not a number."""
    result = _three_year_result()
    population = result.population.copy()
    population[1, WOMEN, 3] = np.nan
    with pytest.raises(AssertionError, match="2026"):
        check_population(replace(result, population=population))


def test_check_population_finds_a_nan_in_a_flow() -> None:
    """A NaN among the deaths of 2027 makes the balance of 2027 not a number."""
    result = _three_year_result()
    deaths = result.deaths.copy()
    deaths[2, MEN, 0] = np.nan
    with pytest.raises(AssertionError, match="2027"):
        check_population(replace(result, deaths=deaths))


# ---------------------------------------------------------------------------------------------
# inputs.py
# ---------------------------------------------------------------------------------------------


def test_sum_oldest_ages_puts_all_ages_from_the_open_age_into_one_class() -> None:
    """Ages 0..5, open age 3: the last column is the sum of the ages 3, 4, 5.

    Men (1, 2, 3, 4, 5, 6) → (1, 2, 3, 4 + 5 + 6 = 15), total 21.
    Women (10, 20, 30, 40, 50, 60) → (10, 20, 30, 150), total 210.
    """
    by_age = np.array([[1.0, 2.0, 3.0, 4.0, 5.0, 6.0], [10.0, 20.0, 30.0, 40.0, 50.0, 60.0]])
    result = sum_oldest_ages(by_age, 3)
    assert result.shape == (2, 4)
    assert result[MEN] == pytest.approx([1, 2, 3, 15])
    assert result[WOMEN] == pytest.approx([10, 20, 30, 150])
    assert result.sum(axis=1) == pytest.approx(by_age.sum(axis=1))


def test_sum_oldest_ages_works_for_every_leading_axis() -> None:
    """Two years ``[year, sex, age]``: the second year is ten times the first, so is its sum."""
    one_year = np.array([[1.0, 2.0, 3.0, 4.0, 5.0, 6.0], [10.0, 20.0, 30.0, 40.0, 50.0, 60.0]])
    by_age = np.stack([one_year, 10 * one_year])
    result = sum_oldest_ages(by_age, 3)
    assert result.shape == (2, 2, 4)
    assert result[0, MEN, -1] == pytest.approx(15)
    assert result[1, MEN, -1] == pytest.approx(150)
    assert result[1, WOMEN, -1] == pytest.approx(1500)


def test_split_oldest_class_follows_the_key_separately_for_each_sex() -> None:
    """Observed ages 0, 1 and «2 and older»; the key covers the ages 2, 3, 4.

    Men: observed (10, 20, 60), key (3, 2, 1) = shares (1/2, 1/3, 1/6):
    (10, 20, 60/2, 60/3, 60/6) = (10, 20, 30, 20, 10), total 90 as before.
    Women: observed (15, 25, 90), key (1, 1, 2) = shares (1/4, 1/4, 1/2):
    (15, 25, 22.5, 22.5, 45), total 130 as before.
    """
    observed = np.array([[10.0, 20.0, 60.0], [15.0, 25.0, 90.0]])
    key = np.array([[3.0, 2.0, 1.0], [1.0, 1.0, 2.0]])
    result = split_oldest_class(observed, key)
    assert result.shape == (2, 5)
    assert result[MEN] == pytest.approx([10, 20, 30, 20, 10])
    assert result[WOMEN] == pytest.approx([15, 25, 22.5, 22.5, 45])
    assert result.sum(axis=1) == pytest.approx([90.0, 130.0])
    assert result[:, :2] == pytest.approx(observed[:, :2])  # the other ages are untouched


def test_shares_sum_to_one_over_sex_and_age_in_every_support_year() -> None:
    """Year 2025: men (1, 2, 3), women (2, 4, 8), total 20 → men (0.05, 0.1, 0.15), women (0.1,
    0.2, 0.4); the sum is 0.3 + 0.7 = 1.
    Year 2055: men (2, 2, 2), women (3, 3, 6), total 18 → men (1/9 each), women (1/6, 1/6, 1/3);
    the sum is 1/3 + 2/3 = 1. The shape (the proportions) of each year is kept.
    """
    table = ResolvedTable(
        years=np.array([2025, 2055]),
        values=np.array(
            [[[1.0, 2.0, 3.0], [2.0, 4.0, 8.0]], [[2.0, 2.0, 2.0], [3.0, 3.0, 6.0]]],
        ),
        first_age=0,
    )
    result = shares(table)
    assert result.values[0, MEN] == pytest.approx([0.05, 0.10, 0.15])
    assert result.values[0, WOMEN] == pytest.approx([0.10, 0.20, 0.40])
    assert result.values[1, MEN] == pytest.approx([1 / 9, 1 / 9, 1 / 9])
    assert result.values[1, WOMEN] == pytest.approx([1 / 6, 1 / 6, 1 / 3])
    assert result.values.sum(axis=(1, 2)) == pytest.approx([1.0, 1.0])
    assert result.years.tolist() == [2025, 2055]
    assert result.first_age == 0


# ---------------------------------------------------------------------------------------------
# age_groups.py
# ---------------------------------------------------------------------------------------------


def test_age_groups_of_a_population_with_one_person_per_sex_and_age() -> None:
    """Ages 0..70, one person per sex and age.

    0 to 19: 20 ages · 2 sexes = 40. 20 to 64: 45 ages · 2 = 90. 65 and older (65..70): 6 ages · 2
    = 12. Together 142 = 2 · 71. In a second year with two persons per cell: 80, 180, 24.
    """
    population = np.ones((2, 2, 71)) * np.array([1.0, 2.0])[:, None, None]
    groups = population_by_age_group(np.array([2025, 2026]), population)
    assert groups["population_0_19"].to_numpy() == pytest.approx([40, 80])
    assert groups["population_20_64"].to_numpy() == pytest.approx([90, 180])
    assert groups["population_65_plus"].to_numpy() == pytest.approx([12, 24])
    assert groups.sum(axis=1).to_numpy() == pytest.approx([142, 284])
    assert groups.index.tolist() == [2025, 2026]


def test_age_group_boundaries_are_19_20_64_65() -> None:
    """Persons at the ages 19, 20, 64, 65 with 1, 10, 100, 1000: groups 1, 10 + 100, 1000."""
    population = np.zeros((1, 2, 71))
    population[0, MEN, 19] = 1
    population[0, WOMEN, 20] = 10
    population[0, MEN, 64] = 100
    population[0, WOMEN, 65] = 1000
    groups = population_by_age_group(np.array([2025]), population)
    assert groups["population_0_19"].to_numpy() == pytest.approx([1])
    assert groups["population_20_64"].to_numpy() == pytest.approx([110])
    assert groups["population_65_plus"].to_numpy() == pytest.approx([1000])
