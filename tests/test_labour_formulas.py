"""Formulas of the labour module (module B) against hand calculations.

Every expected number was calculated by hand from the formulas in the module docstrings (the
calculation stands in the comment next to each number), not copied from the output of the
functions. The inputs are tiny and round: one to three years, two sexes (men first, sex 0 = men,
1 = women), three to five ages.

Shapes: ``[year]``, ``[year, sex]`` or ``[year, sex, age]``.
"""

import numpy as np

from ahv_model.labour.income import (
    ahv_income,
    contributions,
    gross_income_start,
    index_from_growth,
    labour_volume,
    nominal_wage_growth,
)
from ahv_model.labour.participation import (
    contributing_only,
    labour_force,
    reference_age_shift,
    share_of_year_above,
    shift_for_reference_age,
    working_pensioners,
)

ATOL = 1e-12

# ---------------------------------------------------------------------------------------------
# income.py: nominal wage growth and indices
# ---------------------------------------------------------------------------------------------


def test_nominal_wage_growth_multiplies_inflation_and_real_growth() -> None:
    """g_L = (1 + π)(1 + g_r) − 1 for one year per case."""
    inflation = np.array([0.01, -0.01, 0.0])
    real = np.array([0.006, 0.02, 0.0])
    expected = np.array(
        [
            0.01606,  # (1 + 0.01) · (1 + 0.006) − 1 = 1.01606 − 1
            0.0098,  # (1 − 0.01) · (1 + 0.02) − 1 = 0.99 · 1.02 − 1 = 1.0098 − 1
            0.0,  # 1 · 1 − 1
        ]
    )
    result = nominal_wage_growth(inflation, real)
    assert result.shape == (3,)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_index_from_growth_starts_at_one_and_ignores_growth_of_base_year() -> None:
    """I(0) = 1, I(1) = 1 · 1.1, I(2) = 1.1 · 1.2; the 0.5 of the base year is not used."""
    growth = np.array([0.5, 0.1, 0.2])
    expected = np.array(
        [
            1.0,  # base year
            1.1,  # 1 · (1 + 0.1)
            1.32,  # 1.1 · (1 + 0.2)
        ]
    )
    result = index_from_growth(growth)
    assert result.shape == (3,)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_index_from_growth_by_sex_runs_down_the_years_of_each_column() -> None:
    """Men: 1, 1.1, 1.32 as above. Women: 1, 1 · (1 + 0) = 1, 1 · (1 − 0.5) = 0.5."""
    growth = np.array([[0.5, 0.3], [0.1, 0.0], [0.2, -0.5]])  # [year, sex]
    expected = np.array(
        [
            [1.0, 1.0],  # base year, both sexes
            [1.1, 1.0],  # men 1 · 1.1; women 1 · 1.0
            [1.32, 0.5],  # men 1.1 · 1.2; women 1 · 0.5
        ]
    )
    result = index_from_growth(growth)
    assert result.shape == (3, 2)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_index_from_growth_does_not_change_its_input() -> None:
    """The first growth rate (base year) is replaced inside the function, not in the caller's array."""
    growth = np.array([[0.5, 0.3], [0.1, 0.0], [0.2, -0.5]])
    before = growth.copy()
    index_from_growth(growth)
    np.testing.assert_array_equal(growth, before)


# ---------------------------------------------------------------------------------------------
# income.py: labour volume, AHV income, contributions
# ---------------------------------------------------------------------------------------------


def test_labour_volume_is_fte_per_person_times_residents_plus_non_residents() -> None:
    """V = (P̂^VZÄ / P̂^erw) · (P̂^erw + P^GG + P^KA), two years and two sexes.

    Year 0, men:   (80 / 100) · (100 + 10) = 0.8 · 110 = 88.
    Year 0, women: (120 / 200) · (200 + 20) = 0.6 · 220 = 132.
    Year 1, men:   (25 / 50) · (50 + 0) = 0.5 · 50 = 25 (no non-residents: V = P̂^VZÄ).
    Year 1, women: (100 / 100) · (100 + 50) = 1 · 150 = 150.
    """
    persons = np.array([[100.0, 200.0], [50.0, 100.0]])
    fte = np.array([[80.0, 120.0], [25.0, 100.0]])
    non_residents = np.array([[10.0, 20.0], [0.0, 50.0]])
    expected = np.array([[88.0, 132.0], [25.0, 150.0]])
    result = labour_volume(persons, fte, non_residents)
    assert result.shape == (2, 2)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_ahv_income_follows_volume_wages_and_structure() -> None:
    """L_s(t) = L(t0) · θ_s · V_s(t) / V_s(t0) · I_L(t) · I_S,s(t), here without allowance.

    Year 0 (all indices 1): men 1000 · 0.6 = 600; women 1000 · 0.4 = 400.
    Year 1, men:   600 · (110 / 100) · 1.02 · 1.003 = 660 · 1.02 · 1.003 = 673.2 · 1.003 = 675.2196.
    Year 1, women: 400 · (50 / 50) · 1.02 · 1.006 = 408 · 1.006 = 410.448.
    """
    result = ahv_income(
        gross_start=np.array([600.0, 400.0]),
        volume=np.array([[100.0, 50.0], [110.0, 50.0]]),
        wage_index=np.array([1.0, 1.02]),
        structural_index=np.array([[1.0, 1.0], [1.003, 1.006]]),
        allowance=np.zeros(2),
        pensioners=np.zeros((2, 2)),
    )
    expected = np.array([[600.0, 400.0], [675.2196, 410.448]])
    assert result.shape == (2, 2)
    np.testing.assert_allclose(result, expected, rtol=0, atol=1e-9)


def test_ahv_income_uses_the_volume_of_the_first_year_as_base_per_sex() -> None:
    """The volume enters as V_s(t) / V_s(t0), so its unit does not matter.

    Volume [[200, 80], [100, 120]], all indices 1, income 1000, shares [0.5, 0.5]:
    Year 0: men 1000 · 0.5 · (200 / 200) = 500; women 1000 · 0.5 · (80 / 80) = 500.
    Year 1: men 500 · (100 / 200) = 250; women 500 · (120 / 80) = 500 · 1.5 = 750.
    """
    result = ahv_income(
        gross_start=np.array([500.0, 500.0]),
        volume=np.array([[200.0, 80.0], [100.0, 120.0]]),
        wage_index=np.array([1.0, 1.0]),
        structural_index=np.ones((2, 2)),
        allowance=np.zeros(2),
        pensioners=np.zeros((2, 2)),
    )
    expected = np.array([[500.0, 500.0], [250.0, 750.0]])
    np.testing.assert_allclose(result, expected, rtol=0, atol=1e-9)


def test_contributions_are_calibration_times_rate_times_income_of_both_sexes() -> None:
    """C = κ_C · τ · Σ_s L_s, shape [year].

    Year 0: 0.99 · 0.087 · (600 + 400) = 0.08613 · 1000 = 86.13.
    Year 1: 0.99 · 0.087 · (700 + 450) = 0.08613 · 1150 = 86.13 + 12.9195 = 99.0495.
    """
    result = contributions(
        calibration=np.array([0.99, 0.99]),
        contribution_rate=np.array([0.087, 0.087]),
        income=np.array([[600.0, 400.0], [700.0, 450.0]]),
    )
    expected = np.array([86.13, 99.0495])
    assert result.shape == (2,)
    np.testing.assert_allclose(result, expected, rtol=0, atol=1e-9)


def test_contributions_use_the_calibration_and_rate_of_each_year() -> None:
    """Year 0: 1 · 0.1 · (600 + 400) = 100. Year 1: 0.5 · 0.2 · (700 + 450) = 0.1 · 1150 = 115."""
    result = contributions(
        calibration=np.array([1.0, 0.5]),
        contribution_rate=np.array([0.1, 0.2]),
        income=np.array([[600.0, 400.0], [700.0, 450.0]]),
    )
    expected = np.array([100.0, 115.0])
    np.testing.assert_allclose(result, expected, rtol=0, atol=1e-9)


# ---------------------------------------------------------------------------------------------
# participation.py: reference age shift
# ---------------------------------------------------------------------------------------------


def test_reference_age_shift_is_reference_age_minus_that_of_current_law_cell_by_cell() -> None:
    """Δa^R(t, s, a) = a^R(t, s, a) − ā^R(t, s, a) for each year, sex and age.

    Two years, two sexes, two ages. Scenario [[[65, 65], [64.5, 65]], [[66, 65], [64.5, 66]]],
    current law [[[65, 65], [64.5, 65]], [[65, 65], [64.5, 65]]]:
    year 0: all 0 (the base year has the reference age of current law);
    year 1: men [66 − 65, 0], women [0, 66 − 65] = [1, 0] and [0, 1].
    """
    scenario = np.array([[[65.0, 65.0], [64.5, 65.0]], [[66.0, 65.0], [64.5, 66.0]]])
    current_law = np.array([[[65.0, 65.0], [64.5, 65.0]], [[65.0, 65.0], [64.5, 65.0]]])
    expected = np.array([[[0.0, 0.0], [0.0, 0.0]], [[1.0, 0.0], [0.0, 1.0]]])
    result = reference_age_shift(scenario, current_law)
    assert result.shape == (2, 2, 2)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# participation.py: moving the participation rates
# ---------------------------------------------------------------------------------------------

RATES_60_TO_64 = np.array([[[80.0, 70.0, 50.0, 30.0, 10.0]]])  # [year=1, sex=1, ages 60..64]


def _shift_one_year_one_sex(shift: float, shift_first_age: int) -> np.ndarray:
    """Shift the rates of ages 60..64 for one year and one sex and return the ages 60..64."""
    result = shift_for_reference_age(
        RATES_60_TO_64,
        first_age=60,
        shift=np.full((1, 1, 65), shift),
        shift_first_age=np.array([shift_first_age]),
    )
    assert result.shape == (1, 1, 5)
    return result[0, 0]


def test_shift_zero_leaves_the_rates_unchanged_whatever_the_first_shifting_age() -> None:
    """Δa^R = 0: ε̃(a) = ε(a − 0) = ε(a), the identity, also if a₀ lies at, in or beyond the table."""
    expected = np.array([80.0, 70.0, 50.0, 30.0, 10.0])
    for shift_first_age in (60, 62, 64, 70):
        result = _shift_one_year_one_sex(0.0, shift_first_age)
        np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_shift_of_one_year_moves_the_rates_from_the_first_shifting_age_on() -> None:
    """Δa^R = 1, a₀ = 62: ages 60 and 61 stay; ε̃(62) = ε(61), ε̃(63) = ε(62), ε̃(64) = ε(63)."""
    expected = np.array(
        [
            80.0,  # age 60 < a₀: unchanged
            70.0,  # age 61 < a₀: unchanged
            70.0,  # age 62: ε(61)
            50.0,  # age 63: ε(62)
            30.0,  # age 64: ε(63)
        ]
    )
    result = _shift_one_year_one_sex(1.0, 62)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_shift_of_half_a_year_interpolates_linearly_between_two_ages() -> None:
    """Δa^R = 0.5, a₀ = 60: ε̃(a) = ε(a − 0.5), halfway between two table values."""
    expected = np.array(
        [
            80.0,  # age 59.5 lies below the table: numpy.interp holds the first value
            75.0,  # age 60.5: (80 + 70) / 2
            60.0,  # age 61.5: (70 + 50) / 2
            40.0,  # age 62.5: (50 + 30) / 2
            20.0,  # age 63.5: (30 + 10) / 2
        ]
    )
    result = _shift_one_year_one_sex(0.5, 60)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_negative_shift_moves_the_rates_to_younger_ages_and_holds_the_last_value() -> None:
    """Δa^R = −1, a₀ = 60: ε̃(a) = ε(a + 1); the ages beyond the table take the last rate."""
    expected = np.array(
        [
            70.0,  # age 60: ε(61)
            50.0,  # age 61: ε(62)
            30.0,  # age 62: ε(63)
            10.0,  # age 63: ε(64)
            10.0,  # age 64: ε(65) lies beyond the table: numpy.interp holds the last value 10
        ]
    )
    result = _shift_one_year_one_sex(-1.0, 60)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_shift_does_not_change_its_input() -> None:
    """The function works on a copy of the rates."""
    rates = RATES_60_TO_64.copy()
    shift_for_reference_age(
        rates, first_age=60, shift=np.full((1, 1, 65), 1.0), shift_first_age=np.array([60])
    )
    np.testing.assert_array_equal(rates, RATES_60_TO_64)


def test_shift_takes_the_shift_by_year_and_sex_and_the_first_age_by_year() -> None:
    """Two years, two sexes, ages 60..64; every (year, sex) has its own rates and shift.

    Rates: year 0 men [80, 70, 50, 30, 10], year 0 women [60, 50, 40, 20, 0],
           year 1 men [90, 80, 60, 40, 20], year 1 women [100, 90, 70, 50, 30].
    Shifts Δa^R = [[1, 0], [2, −1]]; first shifting age a₀ = [61, 62] (one per year).

    Year 0, men (Δa^R = 1, a₀ = 61): age 60 stays 80; ages 61..64 take ε(60..63) = 80, 70, 50, 30.
    Year 0, women (Δa^R = 0): unchanged.
    Year 1, men (Δa^R = 2, a₀ = 62): ages 60, 61 stay 90, 80; ages 62..64 take ε(60..62) = 90, 80, 60.
    Year 1, women (Δa^R = −1, a₀ = 62): ages 60, 61 stay 100, 90; ages 62..64 take ε(63), ε(64),
    ε(65) = 50, 30, 30 (the last value is held beyond the table).
    """
    rates = np.array(
        [
            [[80.0, 70.0, 50.0, 30.0, 10.0], [60.0, 50.0, 40.0, 20.0, 0.0]],
            [[90.0, 80.0, 60.0, 40.0, 20.0], [100.0, 90.0, 70.0, 50.0, 30.0]],
        ]
    )
    result = shift_for_reference_age(
        rates,
        first_age=60,
        shift=np.array([[1.0, 0.0], [2.0, -1.0]])[:, :, None] * np.ones((1, 1, 65)),
        shift_first_age=np.array([61, 62]),
    )
    expected = np.array(
        [
            [[80.0, 80.0, 70.0, 50.0, 30.0], [60.0, 50.0, 40.0, 20.0, 0.0]],
            [[90.0, 80.0, 90.0, 80.0, 60.0], [100.0, 90.0, 50.0, 30.0, 30.0]],
        ]
    )
    assert result.shape == (2, 2, 5)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# participation.py: labour force
# ---------------------------------------------------------------------------------------------


def test_labour_force_sums_population_times_rate_over_the_ages_of_the_table_only() -> None:
    """P^erw = Σ_a P(a) · ε(a) / 100 over ages 2..3; ages 0, 1 and 4 have no labour force.

    Population by age 0..4: men [10, 20, 100, 200, 400], women [10, 20, 50, 100, 300].
    Rates in percent for ages 2, 3: men [80, 50], women [60, 40].

    Men:   100 · 80 / 100 + 200 · 50 / 100 = 80 + 100 = 180.
    Women: 50 · 60 / 100 + 100 · 40 / 100 = 30 + 40 = 70.
    """
    population = np.array([[[10.0, 20.0, 100.0, 200.0, 400.0], [10.0, 20.0, 50.0, 100.0, 300.0]]])
    rates = np.array([[[80.0, 50.0], [60.0, 40.0]]])
    result = labour_force(population, rates, first_age=2)
    expected = np.array([[180.0, 70.0]])
    assert result.shape == (1, 2)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_labour_force_keeps_years_and_sexes_apart() -> None:
    """Two years, two sexes, table from age 0 to 2 (percent).

    Year 0, men:   100 · 0 / 100 + 200 · 50 / 100 + 300 · 10 / 100 = 0 + 100 + 30 = 130.
    Year 0, women: 50 · 0 / 100 + 100 · 50 / 100 + 150 · 20 / 100 = 0 + 50 + 30 = 80.
    Year 1, men:   200 · 10 / 100 + 0 · 0 / 100 + 100 · 100 / 100 = 20 + 0 + 100 = 120.
    Year 1, women: 0 · 0 / 100 + 40 · 25 / 100 + 80 · 50 / 100 = 0 + 10 + 40 = 50.
    """
    population = np.array(
        [
            [[100.0, 200.0, 300.0], [50.0, 100.0, 150.0]],
            [[200.0, 0.0, 100.0], [0.0, 40.0, 80.0]],
        ]
    )
    rates = np.array(
        [
            [[0.0, 50.0, 10.0], [0.0, 50.0, 20.0]],
            [[10.0, 0.0, 100.0], [0.0, 25.0, 50.0]],
        ]
    )
    result = labour_force(population, rates, first_age=0)
    expected = np.array([[130.0, 80.0], [120.0, 50.0]])
    assert result.shape == (2, 2)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# Working pensioners and their allowance (Art. 6quater AHVV; Entscheid B-4.2)
# ---------------------------------------------------------------------------------------------


def test_share_of_the_year_above_the_reference_age() -> None:
    """ρ(d) = min(1, max(0, d + 1/2)) with d = age at 31 December minus reference age.

    d = −2 and −0.5: 0. d = −0.25: 0.25. d = 0: the reference age is reached during the year,
    on average in the middle: 0.5. d = 0.25: 0.75. d = 0.5 and 2: 1.
    """
    gaps = np.array([-2.0, -0.5, -0.25, 0.0, 0.25, 0.5, 2.0])
    expected = np.array([0.0, 0.0, 0.25, 0.5, 0.75, 1.0, 1.0])
    np.testing.assert_allclose(share_of_year_above(gaps), expected, rtol=0, atol=ATOL)


def test_working_pensioners_with_reference_age_65() -> None:
    """Ages 64, 65, 66 with 1000, 800, 500 persons and rates 50, 40, 20 percent, reference age 65.

    d = −1, 0, 1 → ρ = 0, 0.5, 1.
    P^R = 1000 · 0.5 · 0 + 800 · 0.4 · 0.5 + 500 · 0.2 · 1 = 0 + 160 + 100 = 260.
    """
    population = np.zeros((1, 1, 67))
    population[0, 0, 64:67] = [1000.0, 800.0, 500.0]
    rates = np.array([[[50.0, 40.0, 20.0]]])
    result = working_pensioners(population, rates, 64, np.full((1, 1, 67), 65.0))
    np.testing.assert_allclose(result, [[260.0]], rtol=0, atol=1e-9)


def test_working_pensioners_with_a_reference_age_of_64_and_a_quarter() -> None:
    """Same persons, reference age 64.25 (women born 1961, AHV 21).

    d = −0.25, 0.75, 1.75 → ρ = 0.25, 1, 1.
    P^R = 500 · 0.25 + 320 · 1 + 100 · 1 = 125 + 320 + 100 = 545.
    """
    population = np.zeros((1, 1, 67))
    population[0, 0, 64:67] = [1000.0, 800.0, 500.0]
    rates = np.array([[[50.0, 40.0, 20.0]]])
    result = working_pensioners(population, rates, 64, np.full((1, 1, 67), 64.25))
    np.testing.assert_allclose(result, [[545.0]], rtol=0, atol=1e-9)


# ---------------------------------------------------------------------------------------------
# Contributing labour force (Art. 3 para. 2 let. a AHVG; Entscheid B-2.3)
# ---------------------------------------------------------------------------------------------


def test_contributing_only_sets_the_rates_below_the_first_contributing_age_to_zero() -> None:
    """Table from age 15; a^B = 18 in year 0 and 17 in year 1.

    Rates 10, 20, 30, 40 for ages 15 to 18. Year 0: ages 15, 16, 17 → 0, age 18 keeps 40.
    Year 1: ages 15, 16 → 0, ages 17 and 18 keep 30 and 40. The other sex the same.
    """
    rates = np.tile(np.array([10.0, 20.0, 30.0, 40.0]), (2, 2, 1))
    result = contributing_only(rates, 15, np.array([18.0, 17.0]))
    expected = np.array(
        [
            [[0.0, 0.0, 0.0, 40.0], [0.0, 0.0, 0.0, 40.0]],
            [[0.0, 0.0, 30.0, 40.0], [0.0, 0.0, 30.0, 40.0]],
        ]
    )
    np.testing.assert_array_equal(result, expected)
    np.testing.assert_array_equal(rates[0, 0], [10.0, 20.0, 30.0, 40.0])


def test_contributing_labour_force_counts_the_ages_from_a_b_only() -> None:
    """Population 100 at each age 15 to 18, rates 10, 20, 30, 40 percent, a^B = 18.

    All ages: 10 + 20 + 30 + 40 = 100. Contributing: 100 · 40 / 100 = 40.
    """
    population = np.zeros((1, 1, 19))
    population[0, 0, 15:19] = 100.0
    rates = np.array([[[10.0, 20.0, 30.0, 40.0]]])
    every = labour_force(population, rates, 15)
    contributing = labour_force(population, contributing_only(rates, 15, np.array([18.0])), 15)
    np.testing.assert_allclose(every, [[100.0]], rtol=0, atol=ATOL)
    np.testing.assert_allclose(contributing, [[40.0]], rtol=0, atol=ATOL)


def test_ahv_income_deducts_the_allowance_of_working_pensioners() -> None:
    """L_s(t) = (θ_s L(t0) + F P^R_s(t0)) · V_s(t)/V_s(t0) · I_L(t) · I_S,s(t) − F P^R_s(t).

    L(t0) = 1000, θ = (0.6, 0.4), F = 0.01, P^R = (10, 5) in year 0 and (12, 5) in year 1.
    Before the allowance in year 0: men 600 + 0.1 = 600.1; women 400 + 0.05 = 400.05.
    Year 0: 600.1 − 0.1 = 600 and 400.05 − 0.05 = 400 (the measured income, unchanged).
    Year 1, men:   600.1 · 1.1 · 1.02 − 0.12 = 673.3122 − 0.12 = 673.1922.
    Year 1, women: 400.05 · 1 · 1.02 − 0.05 = 408.051 − 0.05 = 408.001.
    """
    allowance = np.array([0.01, 0.01])
    pensioners = np.array([[10.0, 5.0], [12.0, 5.0]])
    gross_start = gross_income_start(1000.0, np.array([0.6, 0.4]), allowance, pensioners)
    np.testing.assert_allclose(gross_start, [600.1, 400.05], rtol=0, atol=1e-12)
    result = ahv_income(
        gross_start=gross_start,
        volume=np.array([[100.0, 50.0], [110.0, 50.0]]),
        wage_index=np.array([1.0, 1.02]),
        structural_index=np.ones((2, 2)),
        allowance=allowance,
        pensioners=pensioners,
    )
    expected = np.array([[600.0, 400.0], [673.1922, 408.001]])
    np.testing.assert_allclose(result, expected, rtol=0, atol=1e-9)


# ---------------------------------------------------------------------------------------------
# Cross-border commuters count once (in the measured income of 2025, then through its growth)
# ---------------------------------------------------------------------------------------------


def test_cross_border_commuters_are_not_added_to_the_measured_income() -> None:
    """The income of 2025 already holds their wages; they enter only through V(t) / V(t0).

    Residents 100 FTE (1 FTE per person), commuters 10 → V(t0) = 1 · (100 + 10) = 110.
    Year 1: residents 100, commuters 20 → V = 120. L(t0) = 1100 → L(1) = 1100 · 120 / 110 = 1200.
    Counted twice it would be 1100 plus their own income on top; it is not.
    """
    volume = labour_volume(
        labour_force=np.array([[100.0], [100.0]]),
        labour_force_fte=np.array([[100.0], [100.0]]),
        non_residents=np.array([[10.0], [20.0]]),
    )
    np.testing.assert_allclose(volume, [[110.0], [120.0]], rtol=0, atol=ATOL)
    income = ahv_income(
        gross_start=np.array([1100.0]),
        volume=volume,
        wage_index=np.ones(2),
        structural_index=np.ones((2, 1)),
        allowance=np.zeros(2),
        pensioners=np.zeros((2, 1)),
    )
    np.testing.assert_allclose(income, [[1100.0], [1200.0]], rtol=0, atol=1e-9)


def test_commuters_growing_like_residents_change_nothing() -> None:
    """Residents 100 → 110, commuters 10 → 11: V = 110 → 121, index 1.1, as without commuters.

    With commuters: 1100 · 121 / 110 = 1210. Without (residents only): 1100 · 110 / 100 = 1210.
    """
    with_commuters = labour_volume(
        np.array([[100.0], [110.0]]), np.array([[100.0], [110.0]]), np.array([[10.0], [11.0]])
    )
    without = labour_volume(
        np.array([[100.0], [110.0]]), np.array([[100.0], [110.0]]), np.zeros((2, 1))
    )
    np.testing.assert_allclose(with_commuters[1] / with_commuters[0], [1.1], rtol=0, atol=ATOL)
    np.testing.assert_allclose(without[1] / without[0], [1.1], rtol=0, atol=ATOL)
