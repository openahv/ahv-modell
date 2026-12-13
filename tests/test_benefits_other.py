"""Formulas for pensions abroad, survivors' benefits and other expenses against hand calculations.

Every expected number was calculated by hand from the formulas in the module docstring (the
calculation stands in the comment or docstring next to each number), not copied from the output
of the functions. Sex 0 = men, 1 = women.

Shapes: ``[year]``, ``[year, sex]``, ``[year, group]`` or ``[year, sex, age]``.
"""

import numpy as np

from ahv_model.benefits.drivers import population_between, scaled_with
from ahv_model.benefits.pension_level import couple_cap, maximum_pension
from ahv_model.benefits.yearly_amounts import mean_of_year_ends, yearly_amount

ATOL = 1e-9

# ---------------------------------------------------------------------------------------------
# Scaling with a driver
# ---------------------------------------------------------------------------------------------


def test_scaled_with_follows_the_driver_from_the_start_value() -> None:
    """X(t) = 1000 · D(t) / D(t0) with D = [200, 220, 250]: 1000, 1100, 1250."""
    result = scaled_with(1000.0, np.array([200.0, 220.0, 250.0]))
    expected = np.array(
        [
            1000.0,  # 1000 · 200 / 200: the start value
            1100.0,  # 1000 · 220 / 200 = 1000 · 1.1
            1250.0,  # 1000 · 250 / 200 = 1000 · 1.25
        ]
    )
    assert result.shape == (3,)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# Reference population
# ---------------------------------------------------------------------------------------------


def _population_62_to_66(men: list[float], women: list[float], years: int = 1) -> np.ndarray:
    """Population ``[year, sex, age]`` for ages 0 to 66, zero below 62, the same in each year."""
    population = np.zeros((years, 2, 67))
    population[:, 0, 62:67] = men
    population[:, 1, 62:67] = women
    return population


def test_population_between_counts_the_ages_below_a_whole_bound() -> None:
    """Ages 0 to 4 with [10, 20, 30, 40, 50] persons, from age 0 to below 3: 10 + 20 + 30 = 60.

    The age 3 itself is not counted (w(3 − 3) = 0).
    """
    population = np.array([[[10.0, 20.0, 30.0, 40.0, 50.0]]])  # [year=1, sex=1, age]
    result = population_between(population, 0, np.array([3.0]))
    assert result.shape == (1, 1)
    np.testing.assert_allclose(result, [[60.0]], rtol=0, atol=ATOL)


def test_population_between_counts_a_quarter_of_age_64_for_bound_64_25() -> None:
    """Ages 62 to 66 with [100, 200, 400, 800, 1600] persons, bound 64.25.

    Weights w(64.25 − a): age 62 → 1, 63 → 1, 64 → 0.25, 65 and 66 → 0.
    Sum: 100 + 200 + 400 · 0.25 = 100 + 200 + 100 = 400.
    """
    population = _population_62_to_66([100.0, 200.0, 400.0, 800.0, 1600.0], [0.0] * 5)
    result = population_between(population, 0, np.array([64.25]))
    np.testing.assert_allclose(result, [[400.0, 0.0]], rtol=0, atol=ATOL)


def test_population_between_counts_three_quarters_of_age_64_for_bound_64_75() -> None:
    """Same persons, bound 64.75: 100 + 200 + 400 · 0.75 = 100 + 200 + 300 = 600."""
    population = _population_62_to_66([100.0, 200.0, 400.0, 800.0, 1600.0], [0.0] * 5)
    result = population_between(population, 0, np.array([64.75]))
    np.testing.assert_allclose(result, [[600.0, 0.0]], rtol=0, atol=ATOL)


def test_population_between_takes_a_bound_by_cohort() -> None:
    """A bound per year, sex and age, ages 62 to 66 (population 0 below 62), two years.

    Year 0, men: bound 65 at every age; [100, 200, 400, 800, 1600] persons at 62 to 66, weights
    w(65 − a) = 1, 1, 1, 0, 0 → 100 + 200 + 400 = 700.
    Year 0, women: bounds 62.5, 64, 64.5, 65, 70 at the ages 62 to 66, [10, 20, 40, 80, 160]
    persons, weights 0.5, 1, 0.5, 0, 1 → 5 + 20 + 20 + 0 + 160 = 205.
    Year 1, both sexes: bound 63 at every age, weights 1 at age 62 and 0 above → men 100,
    women 10.
    """
    population = _population_62_to_66(
        [100.0, 200.0, 400.0, 800.0, 1600.0], [10.0, 20.0, 40.0, 80.0, 160.0], years=2
    )
    upper_age = np.full((2, 2, 67), 65.0)
    upper_age[0, 1, 62:67] = [62.5, 64.0, 64.5, 65.0, 70.0]
    upper_age[1] = 63.0
    result = population_between(population, 0, upper_age)
    assert result.shape == (2, 2)
    np.testing.assert_allclose(result, [[700.0, 205.0], [100.0, 10.0]], rtol=0, atol=ATOL)


def test_population_between_takes_a_bound_by_year_for_both_sexes() -> None:
    """Bound 64 in year 0 and 65 in year 1, the same for both sexes.

    Year 0: men 100 + 200 = 300; women 10 + 20 = 30.
    Year 1: men 100 + 200 + 400 = 700; women 10 + 20 + 40 = 70.
    """
    population = _population_62_to_66(
        [100.0, 200.0, 400.0, 800.0, 1600.0], [10.0, 20.0, 40.0, 80.0, 160.0], years=2
    )
    result = population_between(population, 0, np.array([64.0, 65.0]))  # [year]
    expected = np.array([[300.0, 30.0], [700.0, 70.0]])
    assert result.shape == (2, 2)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_population_between_leaves_out_the_ages_below_the_first_age() -> None:
    """Ages 0 to 5 with [1, 2, 4, 8, 16, 32] persons, from age 2 to below 4.5.

    Ages 0 and 1 are left out; ages 2, 3 in full, age 4 by half: 4 + 8 + 16 · 0.5 = 20.
    """
    population = np.array([[[1.0, 2.0, 4.0, 8.0, 16.0, 32.0]]])
    result = population_between(population, 2, np.array([4.5]))
    np.testing.assert_allclose(result, [[20.0]], rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# Mean of two year ends and amount of the year
# ---------------------------------------------------------------------------------------------


def test_mean_of_year_ends_is_half_of_the_first_stock_in_the_first_year() -> None:
    """The stock before the base year is zero: (0 + 100) / 2 = 50 for the stock [100, 120, 90]."""
    result = mean_of_year_ends(np.array([100.0, 120.0, 90.0]))
    assert result[0] == 50.0


def test_mean_of_year_ends_averages_the_end_of_the_previous_year_and_the_end_of_the_year() -> None:
    """Stocks [100, 120, 90] at the end of each year, zero at the end of the year before."""
    result = mean_of_year_ends(np.array([100.0, 120.0, 90.0]))
    expected = np.array(
        [
            50.0,  # (0 + 100) / 2
            110.0,  # (100 + 120) / 2
            105.0,  # (120 + 90) / 2
        ]
    )
    assert result.shape == (3,)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_mean_of_year_ends_does_not_change_its_input() -> None:
    """The stock of the caller stays as it was."""
    stock = np.array([100.0, 120.0, 90.0])
    before = stock.copy()
    mean_of_year_ends(stock)
    np.testing.assert_array_equal(stock, before)


def test_yearly_amount_is_twelve_monthly_minimum_pensions_times_the_december_stock() -> None:
    """A = 12 · R_min · B with R_min = [1260, 1280] francs and B = [1000, 2000], one group.

    Year 0: 12 · 1260 · 1000 = 15'120 · 1000 = 15'120'000.
    Year 1: 12 · 1280 · 2000 = 15'360 · 2000 = 30'720'000.
    """
    december_stock = np.array([[1000.0], [2000.0]])  # [year, group]
    result = yearly_amount(np.array([1260.0, 1280.0]), december_stock)
    expected = np.array([[15_120_000.0], [30_720_000.0]])
    assert result.shape == (2, 1)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_yearly_amount_by_group_uses_the_minimum_pension_of_each_year() -> None:
    """B = [[1000, 2000], [500, 100]] in minimum pensions, R_min = [1260, 1280].

    Year 0: 12 · 1260 = 15'120; · 1000 = 15'120'000 and · 2000 = 30'240'000.
    Year 1: 12 · 1280 = 15'360; · 500 = 7'680'000 and · 100 = 1'536'000.
    """
    december_stock = np.array([[1000.0, 2000.0], [500.0, 100.0]])  # [year, group]
    result = yearly_amount(np.array([1260.0, 1280.0]), december_stock)
    expected = np.array([[15_120_000.0, 30_240_000.0], [7_680_000.0, 1_536_000.0]])
    assert result.shape == (2, 2)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# Maximum pension and cap for married couples
# ---------------------------------------------------------------------------------------------


def test_maximum_pension_is_the_factor_times_the_minimum_pension() -> None:
    """R_max = 2 · R_min: 2 · 1260 = 2520 and 2 · 1280 = 2560."""
    result = maximum_pension(np.array([1260.0, 1280.0]), np.array([2.0, 2.0]))
    np.testing.assert_allclose(result, [2520.0, 2560.0], rtol=0, atol=ATOL)


def test_couple_cap_is_the_cap_factor_times_the_maximum_pension() -> None:
    """R_cap = 1.5 · R_max: 1.5 · 2520 = 3780 and 1.5 · 2560 = 3840."""
    result = couple_cap(np.array([2520.0, 2560.0]), np.array([1.5, 1.5]))
    np.testing.assert_allclose(result, [3780.0, 3840.0], rtol=0, atol=ATOL)


def test_couple_cap_from_the_minimum_pension() -> None:
    """R_min = 1260 → R_max = 2 · 1260 = 2520 → R_cap = 1.5 · 2520 = 3780."""
    result = couple_cap(maximum_pension(np.array([1260.0]), np.array([2.0])), np.array([1.5]))
    np.testing.assert_allclose(result, [3780.0], rtol=0, atol=ATOL)
