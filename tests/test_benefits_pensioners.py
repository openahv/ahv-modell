"""Old-age pensioners of module C (benefits/pensioners.py) against hand calculations.

Every expected number was calculated by hand from the formulas in the module docstring (the
calculation stands in the comment next to each number), not copied from the output of the
functions. Two sexes (men first, sex 0 = men, 1 = women), few ages.

Profiles with E = 2 years of early drawing: points at d = −3, −2, −1, 0, 1, 2.
Men:   0, v = 0.2, 0.2, b = 0.6, 0.8, 0.9.
Women: 0, v = 0.1, 0.1, b = 0.5, 0.7, 1.0.
"""

import numpy as np
import pytest

from ahv_model.benefits.pensioners import (
    early_rate,
    first_rate_from_early_pensions,
    interpolation_weights,
    pensioners,
    persons_by_weight,
    take_up_profile,
    take_up_rate,
)

ATOL = 1e-12
EARLY_YEARS = 2
FIRST_OFFSET = -3  # −(E + 1)
PROFILE = np.array(
    [
        [0.0, 0.2, 0.2, 0.6, 0.8, 0.9],
        [0.0, 0.1, 0.1, 0.5, 0.7, 1.0],
    ]
)


def _rate_both_sexes(offsets: list[float]) -> np.ndarray:
    """Take-up rate for one year with the same offsets d for both sexes, ``[sex, d]``."""
    offset = np.array([[offsets, offsets]])
    result = take_up_rate(PROFILE, FIRST_OFFSET, offset)
    assert result.shape == (1, 2, len(offsets))
    return result[0]


# ---------------------------------------------------------------------------------------------
# take_up_rate: linear interpolation in the profile
# ---------------------------------------------------------------------------------------------


def test_whole_offsets_meet_the_points_of_the_profile() -> None:
    """d = −3, −2, −1, 0, 1, 2 give the six points of each sex."""
    result = _rate_both_sexes([-3.0, -2.0, -1.0, 0.0, 1.0, 2.0])
    np.testing.assert_allclose(result, PROFILE, rtol=0, atol=ATOL)


def test_offsets_between_points_are_interpolated_linearly() -> None:
    """Between −1 (v) and 0 (b): β = (1 + d) b + (−d) v; between −3 (0) and −2 (v): (3 + d) v."""
    result = _rate_both_sexes([-0.25, -0.5, -2.75])
    expected = np.array(
        [
            [
                0.5,  # men d = −0.25: 0.75 · 0.6 + 0.25 · 0.2 = 0.45 + 0.05
                0.4,  # men d = −0.5: 0.5 · 0.6 + 0.5 · 0.2 = 0.3 + 0.1
                0.05,  # men d = −2.75: (3 − 2.75) · 0.2 = 0.25 · 0.2
            ],
            [
                0.4,  # women d = −0.25: 0.75 · 0.5 + 0.25 · 0.1 = 0.375 + 0.025
                0.3,  # women d = −0.5: 0.5 · 0.5 + 0.5 · 0.1 = 0.25 + 0.05
                0.025,  # women d = −2.75: 0.25 · 0.1
            ],
        ]
    )
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_offsets_beyond_the_profile_hold_the_first_and_last_value() -> None:
    """d = 10 lies above the last point (d = 2): its value; d = −10 below the first: 0."""
    result = _rate_both_sexes([10.0, -10.0])
    expected = np.array(
        [
            [0.9, 0.0],  # men: last point 0.9; first point 0
            [1.0, 0.0],  # women: last point 1.0; first point 0
        ]
    )
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_women_at_age_64_and_65_in_the_transition_of_ahv_21() -> None:
    """Five years with the women's reference age 64, 64.25, 64.5, 64.75, 65; men 65 throughout.

    d = a − a^R, ages 0 to 110 by index.
    Women 64: d = 0, −0.25, −0.5, −0.75, −1.
      d = 0: b = 0.5.
      d = −0.25: 0.75 · 0.5 + 0.25 · 0.1 = 0.375 + 0.025 = 0.4.
      d = −0.5: 0.5 · 0.5 + 0.5 · 0.1 = 0.25 + 0.05 = 0.3.
      d = −0.75: 0.25 · 0.5 + 0.75 · 0.1 = 0.125 + 0.075 = 0.2.
      d = −1: v = 0.1.
    Women 65: d = 1, 0.75, 0.5, 0.25, 0, between b = 0.5 (d = 0) and 0.7 (d = 1):
      d = 1: 0.7.
      d = 0.75: 0.25 · 0.5 + 0.75 · 0.7 = 0.125 + 0.525 = 0.65.
      d = 0.5: 0.5 · 0.5 + 0.5 · 0.7 = 0.25 + 0.35 = 0.6.
      d = 0.25: 0.75 · 0.5 + 0.25 · 0.7 = 0.375 + 0.175 = 0.55.
      d = 0: 0.5.
    Men 64: d = −1 every year: v = 0.2.
    """
    reference_age = np.array(
        [[65.0, 64.0], [65.0, 64.25], [65.0, 64.5], [65.0, 64.75], [65.0, 65.0]]
    )
    ages = np.arange(111)
    offset = ages[None, None, :] - reference_age[:, :, None]
    result = take_up_rate(PROFILE, FIRST_OFFSET, offset)
    assert result.shape == (5, 2, 111)
    np.testing.assert_allclose(result[:, 1, 64], [0.5, 0.4, 0.3, 0.2, 0.1], rtol=0, atol=ATOL)
    np.testing.assert_allclose(result[:, 1, 65], [0.7, 0.65, 0.6, 0.55, 0.5], rtol=0, atol=ATOL)
    np.testing.assert_allclose(result[:, 0, 64], [0.2] * 5, rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# interpolation_weights: the cases of the table in the module docstring
# ---------------------------------------------------------------------------------------------


def test_interpolation_weights_follow_the_cases() -> None:
    """E = 2. (w^b, w^v) for each case of the table.

    d = −4:    d ≤ −3:          (0, 0).
    d = −2.75: −3 < d < −2:     (0, 3 − 2.75) = (0, 0.25).
    d = −2, −1.5, −1: −2 ≤ d ≤ −1: (0, 1).
    d = −0.25: −1 < d < 0:      (1 − 0.25, 0.25) = (0.75, 0.25).
    d = 0:                      (1, 0).
    """
    offset = np.array([-4.0, -2.75, -2.0, -1.5, -1.0, -0.25, 0.0])
    first_rate_weight, early_weight = interpolation_weights(offset, EARLY_YEARS)
    np.testing.assert_allclose(
        first_rate_weight, [0.0, 0.0, 0.0, 0.0, 0.0, 0.75, 1.0], rtol=0, atol=ATOL
    )
    np.testing.assert_allclose(
        early_weight, [0.0, 0.25, 1.0, 1.0, 1.0, 0.25, 0.0], rtol=0, atol=ATOL
    )


def test_interpolation_weights_give_the_interpolated_rate() -> None:
    """w^b b + w^v v equals take_up_rate for d ≤ 0 (men's profile, b = 0.6, v = 0.2)."""
    offsets = [-4.0, -3.0, -2.75, -2.0, -1.5, -1.0, -0.5, -0.25, 0.0]
    first_rate_weight, early_weight = interpolation_weights(np.array(offsets), EARLY_YEARS)
    by_weights = first_rate_weight * 0.6 + early_weight * 0.2
    np.testing.assert_allclose(by_weights, _rate_both_sexes(offsets)[0], rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# early_rate: the rate of early drawing that meets the observed pensions below 65
# ---------------------------------------------------------------------------------------------

FIRST_OBSERVED_AGE = 65
FIRST_RATE = np.array([0.6, 0.5])


def _base_year() -> tuple[np.ndarray, np.ndarray]:
    """Population and d of the base year, ``[sex, age]`` for ages 0 to 65.

    Men, reference age 65: ages 61, 62, 63, 64, 65 with d = −4, −3, −2, −1, 0.
    Women, reference age by cohort (AHV 21): age 61 (born 1964) 65, d = −4; age 62 (1963)
    64.75, d = −2.75; age 63 (1962) 64.5, d = −1.5; age 64 (1961) 64.25, d = −0.25; age 65 (1960)
    64, d = 1.
    Population: men 61..65: 1000, 1000, 800, 1200, 900; women 61..65: 900, 800, 1000, 1200, 700.
    """
    population = np.zeros((2, 66))
    population[0, 61:66] = [1000.0, 1000.0, 800.0, 1200.0, 900.0]
    population[1, 61:66] = [900.0, 800.0, 1000.0, 1200.0, 700.0]
    reference_age = np.zeros((2, 66))
    reference_age[0] = 65.0
    reference_age[1] = 65.0
    reference_age[1, 62:66] = [64.75, 64.5, 64.25, 64.0]
    offset = np.arange(66)[None, :] - reference_age
    return population, offset


def test_early_rate_of_men_is_pensions_over_the_persons_of_the_two_early_years() -> None:
    """Reference age 65: ages 63, 64 have d = −2, −1 (weight of v 1, of b 0); 61, 62 weight 0.

    v = 400 / (800 + 1200) = 400 / 2000 = 0.2, whatever b.
    """
    population, offset = _base_year()
    result = early_rate(
        np.array([400.0, 600.0]), population, offset, FIRST_RATE, EARLY_YEARS, FIRST_OBSERVED_AGE
    )
    assert result.shape == (2,)
    np.testing.assert_allclose(result[0], 0.2, rtol=0, atol=ATOL)
    other_first_rate = early_rate(
        np.array([400.0, 600.0]),
        population,
        offset,
        np.array([0.9, 0.5]),
        EARLY_YEARS,
        FIRST_OBSERVED_AGE,
    )
    np.testing.assert_allclose(other_first_rate[0], 0.2, rtol=0, atol=ATOL)


def test_early_rate_of_women_in_the_transition_of_ahv_21() -> None:
    """E = 2, b = 0.5, observed pensions below 65: 600.

    Weights (w^b, w^v): age 61 (d = −4): (0, 0); age 62 (d = −2.75): (0, 0.25);
    age 63 (d = −1.5): (0, 1); age 64 (d = −0.25): (0.75, 0.25). Age 65 is not below 65.
    Σ P w^b = 1200 · 0.75 = 900.
    Σ P w^v = 800 · 0.25 + 1000 · 1 + 1200 · 0.25 = 200 + 1000 + 300 = 1500.
    v = (600 − 0.5 · 900) / 1500 = (600 − 450) / 1500 = 150 / 1500 = 0.1.
    """
    population, offset = _base_year()
    result = early_rate(
        np.array([400.0, 600.0]), population, offset, FIRST_RATE, EARLY_YEARS, FIRST_OBSERVED_AGE
    )
    np.testing.assert_allclose(result[1], 0.1, rtol=0, atol=ATOL)


def test_persons_by_weight_sums_the_persons_below_the_first_observed_age_with_both_weights() -> (
    None
):
    """E = 2, ages below 65: the persons weighted with w^b and with w^v, per sex.

    Men (reference age 65): ages 61 to 64 have d = −4, −3, −2, −1, so (w^b, w^v) = (0, 0),
    (0, 0), (0, 1), (0, 1). Age 65 (d = 0, 900 persons) is not below 65.
    Σ P w^b = 0; Σ P w^v = 800 + 1200 = 2000.
    Women: age 62 (d = −2.75) (0, 0.25), age 63 (d = −1.5) (0, 1), age 64 (d = −0.25)
    (0.75, 0.25). Age 65 (d = 1) is not below 65.
    Σ P w^b = 1200 · 0.75 = 900; Σ P w^v = 800 · 0.25 + 1000 · 1 + 1200 · 0.25 = 1500.
    With the first observed age 64 only the ages up to 63 count:
    men Σ P w^v = 800; women Σ P w^b = 0, Σ P w^v = 800 · 0.25 + 1000 · 1 = 1200.
    """
    population, offset = _base_year()
    first_rate_persons, early_persons = persons_by_weight(
        population, offset, EARLY_YEARS, FIRST_OBSERVED_AGE
    )
    assert first_rate_persons.shape == (2,)
    assert early_persons.shape == (2,)
    np.testing.assert_allclose(first_rate_persons, [0.0, 900.0], rtol=0, atol=ATOL)
    np.testing.assert_allclose(early_persons, [2000.0, 1500.0], rtol=0, atol=ATOL)
    first_rate_persons, early_persons = persons_by_weight(population, offset, EARLY_YEARS, 64)
    np.testing.assert_allclose(first_rate_persons, [0.0, 0.0], rtol=0, atol=ATOL)
    np.testing.assert_allclose(early_persons, [800.0, 1200.0], rtol=0, atol=ATOL)


def test_early_rate_cannot_be_determined_when_no_cohort_is_in_the_years_of_early_drawing() -> None:
    """Men with the reference age 70: ages below 65 have d ≤ −6, so every w^v is 0.

    Σ P w^v = 0 for the men: the equation of v has no solution, whatever the women show.
    """
    population, offset = _base_year()
    offset[0] = np.arange(66) - 70.0
    with pytest.raises(ValueError, match="Bezugsquote im Vorbezug nicht bestimmbar"):
        early_rate(
            np.array([400.0, 600.0]),
            population,
            offset,
            FIRST_RATE,
            EARLY_YEARS,
            FIRST_OBSERVED_AGE,
        )


def test_profile_with_the_early_rate_meets_the_observed_pensions_below_65() -> None:
    """Round trip: Σ_{a < 65} P · take_up_rate with the finished profile = observed pensions.

    Women: rates 0, 0.25 · 0.1, 0.1, 0.75 · 0.5 + 0.25 · 0.1 = 0, 0.025, 0.1, 0.4 at 61..64;
    900 · 0 + 800 · 0.025 + 1000 · 0.1 + 1200 · 0.4 = 0 + 20 + 100 + 480 = 600.
    Men: 0, 0, 0.2, 0.2 at 61..64; 800 · 0.2 + 1200 · 0.2 = 160 + 240 = 400.
    """
    population, offset = _base_year()
    observed = np.array([400.0, 600.0])
    early = early_rate(observed, population, offset, FIRST_RATE, EARLY_YEARS, FIRST_OBSERVED_AGE)
    later_rates = np.array([[0.8, 0.9], [0.7, 1.0]])
    profile = take_up_profile(early, FIRST_RATE, later_rates, EARLY_YEARS)
    rate = take_up_rate(profile, -(EARLY_YEARS + 1), offset[None])[0]
    np.testing.assert_allclose(rate[1, 61:65], [0.0, 0.025, 0.1, 0.4], rtol=0, atol=ATOL)
    below = (population[:, :FIRST_OBSERVED_AGE] * rate[:, :FIRST_OBSERVED_AGE]).sum(axis=1)
    np.testing.assert_allclose(below, observed, rtol=0, atol=1e-9)


# ---------------------------------------------------------------------------------------------
# take_up_profile and pensioners
# ---------------------------------------------------------------------------------------------


def test_take_up_profile_puts_zero_early_rate_first_rate_and_later_rates_in_order() -> None:
    """E = 2: 0, v, v, b, later (6 points); E = 1: 0, v, b, later (5 points)."""
    early = np.array([0.2, 0.1])
    later_rates = np.array([[0.8, 0.9], [0.7, 1.0]])
    result = take_up_profile(early, FIRST_RATE, later_rates, 2)
    assert result.shape == (2, 6)
    np.testing.assert_allclose(result, PROFILE, rtol=0, atol=ATOL)
    one_year = take_up_profile(early, FIRST_RATE, later_rates, 1)
    expected = np.array([[0.0, 0.2, 0.6, 0.8, 0.9], [0.0, 0.1, 0.5, 0.7, 1.0]])
    assert one_year.shape == (2, 5)
    np.testing.assert_allclose(one_year, expected, rtol=0, atol=ATOL)


def test_pensioners_are_population_times_rate() -> None:
    """R = P · β by year, sex and age.

    Year 0: men 1000 · 0.2 = 200, 800 · 0.6 = 480; women 900 · 0.1 = 90, 700 · 0.5 = 350.
    Year 1: men 500 · 1 = 500, 0 · 0.6 = 0; women 400 · 0.25 = 100, 300 · 0 = 0.
    """
    population = np.array([[[1000.0, 800.0], [900.0, 700.0]], [[500.0, 0.0], [400.0, 300.0]]])
    rate = np.array([[[0.2, 0.6], [0.1, 0.5]], [[1.0, 0.6], [0.25, 0.0]]])
    result = pensioners(population, rate)
    expected = np.array([[[200.0, 480.0], [90.0, 350.0]], [[500.0, 0.0], [100.0, 0.0]]])
    assert result.shape == (2, 2, 2)
    np.testing.assert_allclose(result, expected, rtol=0, atol=1e-9)


def test_first_rate_from_early_pensions_solves_the_same_equation_for_the_first_rate() -> None:
    """Women with the reference ages 64.25, 64.5 and 64.75 at the ages 64, 63 and 62, E = 2.

    Weights of v: age 62 (d = -2.75) 0.25, age 63 (d = -1.5) 1, age 64 (d = -0.25) 0.25.
    Weight of b: age 64 only, 0.75. With v = 0.1 and 600 pensions below 65:
    b = (600 - 0.1 * (800 * 0.25 + 1000 + 1200 * 0.25)) / (1200 * 0.75) = 450 / 900 = 0.5.
    """
    population = np.zeros((1, 66))
    population[0, 62:65] = [800, 1000, 1200]
    offset = np.arange(66)[None, :] - 65.0
    offset[0, 62:65] = [-2.75, -1.5, -0.25]
    first_rate = first_rate_from_early_pensions(
        np.array([600.0]), population, offset, np.array([0.1]), 2, 65
    )
    np.testing.assert_allclose(first_rate, [0.5], atol=ATOL)
    profile = take_up_profile(np.array([0.1]), first_rate, np.array([[0.9]]), 2)
    below = (population[0] * take_up_rate(profile, -3, offset[None])[0, 0])[:65].sum()
    np.testing.assert_allclose(below, 600, atol=1e-9)


def test_first_rate_cannot_be_determined_when_no_cohort_reaches_its_reference_age_below_65() -> (
    None
):
    """Men with the reference age 65: ages below 65 have d ≤ −1, so every w^b is 0.

    Σ P w^b = 0 for the men: the equation of b has no solution, although the women have 900.
    """
    population, offset = _base_year()
    with pytest.raises(ValueError, match="Bezugsquote im Jahr des Referenzalters nicht bestimmbar"):
        first_rate_from_early_pensions(
            np.array([400.0, 600.0]),
            population,
            offset,
            np.array([0.2, 0.1]),
            EARLY_YEARS,
            FIRST_OBSERVED_AGE,
        )


def test_interpolation_weights_without_years_of_early_drawing() -> None:
    """E = 0: half a year before the reference age the rate is half of b; v has no weight."""
    first_rate_weight, early_weight = interpolation_weights(np.array([-1.5, -0.5, 0.0]), 0)
    np.testing.assert_allclose(first_rate_weight, [0, 0.5, 1], atol=ATOL)
    np.testing.assert_allclose(early_weight, [0, 0, 0], atol=ATOL)
