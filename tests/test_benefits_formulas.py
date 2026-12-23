"""Formulas of the benefits module (module C) against hand calculations.

Every expected number was calculated by hand from the formulas in the module docstrings (the
calculation stands in the comment next to each number), not copied from the output of the
functions. The inputs are tiny and round: a few years, a few ages, two sexes (men first,
sex 0 = men, 1 = women).

Shapes: ``[year]``, ``[year, sex]``, ``[sex, age]``, ``[year, age]`` or ``[year, sex, age]``,
ages counted from 0 unless a test says otherwise.
"""

import numpy as np
import pytest

from ahv_model.benefits.pension_adjustment import (
    index_reference,
    minimum_pension,
    pension_index,
    reformed_minimum_pension,
    round_to_step,
)
from ahv_model.benefits.pension_level import ageing_factors, pension_by_cohort, trend_then_constant
from ahv_model.benefits.start_values import (
    fixed_to_statistics,
    observed_take_up,
    rates_past_reference_age,
)
from ahv_model.benefits.thirteenth import paid_to_deceased, pensions_of_deceased, thirteenth_pension
from ahv_model.benefits.transition_supplement import supplement_amount, supplement_recipients
from ahv_model.reference_age import reference_age_by_cohort, reference_age_of_cohorts

ATOL = 1e-12

# ---------------------------------------------------------------------------------------------
# pension_level.py: pension index
# ---------------------------------------------------------------------------------------------


def test_pension_index_is_the_weighted_mean_of_lagged_wage_and_price_components() -> None:
    """M(t) = 100·(w·I_L(t−1)/Ĩ_L + (1−w)·I_p(t−1)/Ĩ_p), one year lag, t* = 2.

    The references are the index levels at 100 points in the model's units: here Ĩ_L = 1 and
    Ĩ_p = 1. Before t* the ordinances hold (no
    number); in t* the index is the ordinance's own, w·C_L + (1−w)·C_p. Where the weight changes
    after t* the index goes on from the level of the year before with the new weight (it does not
    jump): in the last year the weight 0.75 acts on the growth of the formula, scaled to 150.
    """
    wage_index = np.array([1.0, 2.0, 4.0, 5.0])
    price_index = np.array([1.0, 1.0, 2.0, 3.0])
    weight = np.array([0.5, 0.25, 0.5, 0.75])
    # lagged wages [–, 1, 2, 4]; lagged prices [–, 1, 1, 2]
    expected = np.array(
        [
            np.nan,  # before t*
            np.nan,  # before t*
            150.0,  # 0.5 · 200 + 0.5 · 100 = 100 + 50 (= w·C_L + (1−w)·C_p)
            300.0,  # 100 · (0.75 · 4/1 + 0.25 · 2/1) · 150 / (0.75 · 200 + 0.25 · 100) = 350 · 150/175
        ]
    )
    result = pension_index(wage_index, price_index, 200.0, 100.0, weight, 1, 2, 1.0, 1.0)
    assert result.shape == (4,)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_pension_index_measures_from_the_fixed_levels_of_the_law() -> None:
    """The ordinance estimated a wage component of 250 points where the index of t* − 1 gives 200:
    the next adjustment does not start from the 250, it takes the level of the law.

    Wages 2, 3, 4, prices 1, 2, 3, lag 1, t* = 1, w = 0.5, Ĩ_L = 1, Ĩ_p = 1.
    M(1) = 0.5 · 250 + 0.5 · 100 = 175 (ordinance); M(2) = 100 · (0.5 · 3/1 + 0.5 · 2/1) = 250.
    """
    wages, prices, weight = np.array([2.0, 3.0, 4.0]), np.array([1.0, 2.0, 3.0]), np.full(3, 0.5)
    result = pension_index(wages, prices, 250.0, 100.0, weight, 1, 1, 1.0, 1.0)
    np.testing.assert_allclose(result[1:], [175.0, 250.0], rtol=0, atol=ATOL)
    assert np.isnan(result[0])


def test_pension_index_with_a_lag_of_two_years() -> None:
    """Lag 2, t* = 2: M(3) = 100 · (0.5 · I_L(1)/Ĩ_L + 0.5 · I_p(1)/Ĩ_p) = 100 · (0.5 · 2/1
    + 0.5 · 1/1) = 150, with Ĩ_L = 1 and Ĩ_p = 1."""
    wage_index = np.array([1.0, 2.0, 4.0, 8.0])
    price_index = np.array([1.0, 1.0, 2.0, 4.0])
    result = pension_index(wage_index, price_index, 200.0, 100.0, np.full(4, 0.5), 2, 2, 1.0, 1.0)
    np.testing.assert_allclose(result[2:], [150.0, 150.0], rtol=0, atol=ATOL)


def test_before_the_base_year_the_components_of_the_ordinance_stand_in() -> None:
    """t* = 0 and a lag of two years: the adjustment of year 1 needs the index of year −1. The
    model knows only the components of the ordinance (100 points for wages and prices): M(1) =
    0.5 · 100 + 0.5 · 100 = 100, no growth; M(2) = 100 · I(0)/Ĩ = 100/1.2 with Ĩ = 1.2."""
    index = np.array([1.0, 1.1, 1.2, 1.3])
    weight = np.full(4, 0.5)
    result = pension_index(index, index, 100.0, 100.0, weight, 2, 0, 1.2, 1.2)
    np.testing.assert_allclose(result, [100.0, 100.0, 100.0 / 1.2, 110.0 / 1.2], rtol=0, atol=ATOL)


def test_index_reference_expresses_the_level_of_the_law_in_the_model() -> None:
    """100 points at a wage index of 1004 and a price index of 104.1 (Art. 51ter para. 1bis AHVV);
    2025 they stood at 2602 and 211.6 and the model's indices at 1. Ĩ_L = 1004/2602 =
    0.3858570331, Ĩ_p = 104.1/211.6 = 0.4919659735."""
    assert index_reference(1.0, 1004.0, 2602.0) == pytest.approx(0.3858570331, abs=1e-10)
    assert index_reference(1.0, 104.1, 211.6) == pytest.approx(0.4919659735, abs=1e-10)
    assert index_reference(2.0, 1004.0, 2602.0) == pytest.approx(0.7717140661, abs=1e-10)


def test_the_way_of_the_ordinance_2027_by_hand() -> None:
    """The Federal Council reckoned for 2026 with 2628 (wages, 2602 · 1.01) and 212.9 points
    (prices): 100 · (0.5 · 2628/1004 + 0.5 · 212.9/104.1) = 130.8765 + 102.2574 = 233.1339 points,
    5.50 · 233.1339 = 1282.24 francs, rounded 1280."""
    index = 100 * (0.5 * 2628 / 1004 + 0.5 * 212.9 / 104.1)
    assert index == pytest.approx(233.1339, abs=1e-4)
    assert 550 * index / 100 == pytest.approx(1282.24, abs=0.005)
    assert round_to_step(550 * index / 100, 5.0) == 1280.0


def test_pension_index_in_the_year_of_the_ordinance_is_the_mean_of_its_components() -> None:
    """Ordinance 2027: 232.7 points = mean of 204.4 (prices) and 261.0 (wages)."""
    flat = np.ones(5)
    result = pension_index(flat, flat, 261.0, 204.4, np.full(5, 0.5), 1, 2, 1 / 2.610, 1 / 2.044)
    # 0.5 · 261.0 + 0.5 · 204.4 = 130.5 + 102.2 = 232.7 from t* on (indices flat)
    np.testing.assert_allclose(result[2:], 232.7, rtol=0, atol=1e-9)


# ---------------------------------------------------------------------------------------------
# pension_level.py: rounding and minimum pension
# ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("amount", "step", "expected"),
    [
        (1304.7, 5.0, 1305.0),  # 1304.7 / 5 = 260.94 → 261 · 5
        (1302.4, 5.0, 1300.0),  # 1302.4 / 5 = 260.48 → 260 · 5
        (1302.5, 5.0, 1305.0),  # 1302.5 / 5 = 260.5, exactly a half → rounded up to 261 · 5
        (1300.0, 5.0, 1300.0),  # already a multiple
        (1305.0, 10.0, 1310.0),  # 130.5, exactly a half → 131 · 10
        (1304.9, 10.0, 1300.0),  # 130.49 → 130 · 10
        (2.5, 1.0, 3.0),  # a half francs rounds up to the whole franc
        (3.4, 1.0, 3.0),
    ],
)
def test_round_to_step_goes_to_the_nearest_multiple_and_rounds_a_half_up(
    amount: float, step: float, expected: float
) -> None:
    """round(x) = step · floor(x / step + 1/2)."""
    assert round_to_step(amount, step) == pytest.approx(expected, abs=ATOL)


def _bsv_assumptions() -> dict[str, np.ndarray]:
    """Years 2025–2040 with the price and wage assumptions of the BSV; indices of 2025 = 1.

    Inflation 0.6 % (2026), 0.6 % (2027), 0.7 % (2028), 0.9 % (2029), 1.0 % from 2030; real wage
    growth 0.4 %, 0.5 %, 0.6 %, 0.6 %, 0.6 % from 2030; nominal wage growth (1 + inflation) ·
    (1 + real growth) − 1. Legal minimum pension 1260 in 2025 and 2026, 1280 from 2027.
    """
    inflation = np.array([0.0, 0.006, 0.006, 0.007, 0.009] + [0.01] * 11)
    real_growth = np.array([0.0, 0.004, 0.005, 0.006, 0.006] + [0.006] * 11)
    legal = np.full(16, 1280.0)
    legal[:2] = 1260.0
    return {
        "inflation": inflation,
        "price_index": np.cumprod(1 + inflation),
        "wage_index": np.cumprod((1 + inflation) * (1 + real_growth)),
        "legal": legal,
    }


WAGE_REFERENCE = 1004.0 / 2602.0
"""Ĩ_L: Nominallohnindex 1004 at 100 points (Art. 51ter AHVV) over 2602 (BFS, 2025)."""
PRICE_REFERENCE = 104.1 / 211.6
"""Ĩ_p: Landesindex 104.1 at 100 points (Art. 51ter AHVV) over 211.6 (BFS, mean of 2025)."""


def _bsv_index(assumptions: dict[str, np.ndarray]) -> np.ndarray:
    """Pension index from the levels of the law; in 2027 the ordinance (261.0 and 204.4)."""
    return pension_index(
        assumptions["wage_index"],
        assumptions["price_index"],
        261.0,
        204.4,
        np.full(16, 0.5),
        1,
        2,
        WAGE_REFERENCE,
        PRICE_REFERENCE,
    )


def test_pension_index_with_the_assumptions_of_the_bsv_for_2027_to_2029() -> None:
    """Price and wage indices of 2027 and 2028 (2025 = 1) against the levels of the law.

    Prices 2027 1.006 · 1.006 = 1.012036, 2028 · 1.007 = 1.01912025; wages 2027 (1.006 · 1.004) ·
    (1.006 · 1.005) = 1.02116456, 2028 · (1.007 · 1.006) = 1.03448259. In points of the official
    indices: wages 2657.0702 and 2691.7237, prices 214.146818 and 215.645845.
    """
    result = _bsv_index(_bsv_assumptions())
    # M(2027) = 0.5 · 261.0 + 0.5 · 204.4 = 130.5 + 102.2
    # M(2028) = 50 · 2657.0702 / 1004 + 50 · 214.146818 / 104.1 = 132.324212 + 102.856301
    # M(2029) = 50 · 2691.7237 / 1004 + 50 · 215.645845 / 104.1 = 134.049985 + 103.576294
    expected = np.array([232.7, 235.180513, 237.626279])
    np.testing.assert_allclose(result[2:5], expected, rtol=0, atol=1e-6)


def test_minimum_pension_follows_the_bsv_assumptions_to_1490_francs_in_2040() -> None:
    """Adjusted every second year from 2029 (increase in 2027); the BSV names 1305 and 1490.

    Target in year t: 550 · M(t) / 100, rounded to 5 francs; no adjustment in the years
    in between (inflation stays below 4 %).

    ======  =========  ========  ===========================================
    Year    M(t)       Target    Minimum pension
    ======  =========  ========  ===========================================
    2028    235.1805   1293.49   not due (one year after 2027): 1280
    2029    237.6263   1306.94   1305
    2030    240.5765   1323.17   not due: 1305
    2031    243.8068   1340.94   1340
    2032    247.0827   1358.95   not due: 1340
    2033    250.4048   1377.23   1375
    2034    253.7738   1395.76   not due: 1375
    2035    257.1903   1414.55   1415
    2036    260.6552   1433.60   not due: 1415
    2037    264.1690   1452.93   1455
    2038    267.7326   1472.53   not due: 1455
    2039    271.3466   1492.41   1490
    2040    275.0117   1512.56   not due: 1490
    ======  =========  ========  ===========================================

    2029 and 2040 meet the BSV (1305 and 1490). In 2039 the target lies only 0.09 francs below the
    rounding limit 1492.5, and the assumptions of the BSV are published to 0.1 percent only, so the
    match alone does not prove the anchor; the law does (decision C-4.3).
    """
    assumptions = _bsv_assumptions()
    until_2028 = [1260, 1260, 1280, 1280]
    from_2029 = [1305, 1305, 1340, 1340, 1375, 1375, 1415, 1415, 1455, 1455, 1490, 1490]
    expected = np.array([*until_2028, *from_2029], dtype=float)
    result = minimum_pension(
        assumptions["legal"],
        _bsv_index(assumptions),
        assumptions["inflation"],
        np.full(16, 2.0),
        np.full(16, 0.04),
        np.full(16, 5.0),
        2,
        550.0,
    )
    assert result.shape == (16,)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)
    assert result[4] == 1305.0  # 2029, as named by the BSV


def test_minimum_pension_adjusted_every_year_follows_the_rounded_target() -> None:
    """With an interval of one year every year is due: the rounded target of the table above."""
    assumptions = _bsv_assumptions()
    # targets 1293.49, 1306.94, 1323.17, 1340.94, 1358.95, 1377.23, 1395.76, 1414.55, 1433.60,
    # 1452.93, 1472.53, 1492.41, 1512.56 rounded to 5 francs; each is above the one before
    legal = [1260, 1260, 1280]
    from_2028 = [1295, 1305, 1325, 1340, 1360, 1375, 1395, 1415, 1435, 1455, 1475, 1490, 1515]
    expected = np.array([*legal, *from_2028], dtype=float)
    result = minimum_pension(
        assumptions["legal"],
        _bsv_index(assumptions),
        assumptions["inflation"],
        np.full(16, 1.0),
        np.full(16, 0.04),
        np.full(16, 5.0),
        2,
        550.0,
    )
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def _small_pension(
    index: list[float],
    inflation: list[float],
    legal: list[float],
    last_legal: int,
    interval: float = 2.0,
    step: float = 10.0,
) -> np.ndarray:
    """Minimum pension for a short run: threshold 4 %; ``legal`` stays at its last amount, as the
    paths of the parameter file do. 1000 francs belong to 100 points of the index."""
    n_years = len(index)
    legal_pension = np.full(n_years, legal[-1])
    legal_pension[: len(legal)] = legal
    return minimum_pension(
        legal_pension,
        np.array(index),
        np.array(inflation),
        np.full(n_years, interval),
        np.full(n_years, 0.04),
        np.full(n_years, step),
        last_legal,
        1000.0,
    )


def test_a_reform_of_the_minimum_pension_moves_it_by_its_share_from_the_start_year_on() -> None:
    """Decision C-4.5, point 3: 1200 instead of the legal 1000 is 20 % more, whatever the start.

    Legal 900, 1000 (t* = year 1), index +5 % a year from there, no early adjustment. Without the
    reform: 1000 in years 1 and 2, 1000 · 110.25/100 = 1102.5 → 1100 in years 3 and 4 (steps of 10
    francs, a half rounded up only from 1105), 1000 · 121.55/100 = 1215.5 → 1220 in year 5.
    With it from year 3 on: 1100 · 1.2 = 1320 in years 3 and 4 and 1220 · 1.2 = 1464 → 1460 in
    year 5. From year 0 on also 900 · 1.2 = 1080 and 1000 · 1.2 = 1200: the amount counts at the
    level of t*, and the later adjustments do not make up for it. A lower amount lowers the
    pension: 900 · 0.8 = 720, 1000 · 0.8 = 800, 1100 · 0.8 = 880 and 1220 · 0.8 = 976 → 980.
    The amount of the last ordinance, 1000, changes nothing, also not in the year with 900 francs.
    """
    index = [100.0, 100.0, 105.0, 110.25, 115.7625, 121.550625]
    law = np.array([900.0, 1000.0, 1000.0, 1000.0, 1000.0, 1000.0])
    plain = _small_pension(index, [0.01] * 6, law.tolist(), last_legal=1)
    assert plain.tolist() == [900.0, 1000.0, 1000.0, 1100.0, 1100.0, 1220.0]

    def reform(amount: float, start: int) -> list[float]:
        amounts = np.where(np.arange(6) >= start, amount, law)
        return reformed_minimum_pension(plain, amounts, law, np.full(6, 10.0), 1).tolist()

    raised = [1080.0, 1200.0, 1200.0, 1320.0, 1320.0, 1460.0]
    lowered = [720.0, 800.0, 800.0, 880.0, 880.0, 980.0]
    for start in range(6):
        for amount, expected in ((1200.0, raised), (800.0, lowered), (1000.0, plain.tolist())):
            assert reform(amount, start) == [*plain[:start], *expected[start:]], (amount, start)


def test_minimum_pension_is_adjusted_early_when_inflation_exceeds_the_threshold() -> None:
    """Inflation of 5 % in year 1 (the year of the last increase) triggers year 2.

    Legal 900, 1000 (increase in year 1 = t*), index 100 in year 1.
    Year 2: 5 % > 4 % → target 1000 · 105/100 = 1050 → 1050; last increase now year 2.
    Year 3: one year after the increase, inflation 1 % → stays 1050 (target 1100 unused).
    Year 4: two years after → target 1000 · 120/100 = 1200.
    Year 5: one year after → stays 1200.
    """
    result = _small_pension(
        index=[100.0, 100.0, 105.0, 110.0, 120.0, 130.0],
        inflation=[0.0, 0.05, 0.01, 0.01, 0.01, 0.01],
        legal=[900.0, 1000.0],
        last_legal=1,
    )
    np.testing.assert_allclose(result, [900, 1000, 1050, 1050, 1200, 1200], rtol=0, atol=ATOL)


def test_minimum_pension_inflation_of_exactly_the_threshold_does_not_trigger_early_adjustment() -> (
    None
):
    """«More than 4 percent»: 4.0 % in year 1 changes nothing; the regular cycle applies.

    Same index as above. Year 2: not due (one year), 4 % is not above 4 % → 1000.
    Year 3: due (two years after year 1) → target 1000 · 110/100 = 1100.
    Year 4: one year after → 1100. Year 5: due → 1000 · 130/100 = 1300.
    """
    result = _small_pension(
        index=[100.0, 100.0, 105.0, 110.0, 120.0, 130.0],
        inflation=[0.0, 0.04, 0.01, 0.01, 0.01, 0.01],
        legal=[900.0, 1000.0],
        last_legal=1,
    )
    np.testing.assert_allclose(result, [900, 1000, 1000, 1100, 1100, 1300], rtol=0, atol=ATOL)


def test_minimum_pension_never_falls_when_the_index_falls_or_stands_still() -> None:
    """Index 90 and 80 give targets 900 and 800 below the pension: no change, not even in 2 years.

    Year 5: index 100 gives the target 1000, which is not above 1000: no increase either.
    Year 6: index 130 → 1000 · 130/100 = 1300; the adjustment was due all the time.
    """
    result = _small_pension(
        index=[100.0, 100.0, 100.0, 90.0, 80.0, 100.0, 130.0],
        inflation=[0.0] * 7,
        legal=[900.0, 1000.0],
        last_legal=1,
    )
    np.testing.assert_allclose(result, [900, 1000, 1000, 1000, 1000, 1000, 1300], rtol=0, atol=ATOL)


def test_minimum_pension_ignores_an_increase_that_rounds_back_to_the_old_amount() -> None:
    """Index 100.2 gives the target 1002, rounded to 10 francs 1000: no increase, still due.

    Year 4: index 100.7 → target 1007 → 1010, an increase of 10 francs.
    """
    result = _small_pension(
        index=[100.0, 100.0, 100.0, 100.2, 100.7],
        inflation=[0.0] * 5,
        legal=[900.0, 1000.0],
        last_legal=1,
    )
    np.testing.assert_allclose(result, [900, 1000, 1000, 1000, 1010], rtol=0, atol=ATOL)


def test_minimum_pension_takes_the_last_increase_of_the_ordinances_as_start_of_the_cycle() -> None:
    """Legal 900 → 1000 in year 1, 1000 in year 2 = t*: the last increase is year 1.

    Year 3 is two years after it: due, target 1000 · 110/100 = 1100. Year 4 one year after → 1100.
    """
    result = _small_pension(
        index=[100.0, 100.0, 100.0, 110.0, 120.0],
        inflation=[0.0] * 5,
        legal=[900.0, 1000.0, 1000.0],
        last_legal=2,
    )
    np.testing.assert_allclose(result, [900, 1000, 1000, 1100, 1100], rtol=0, atol=ATOL)


def test_minimum_pension_keeps_the_amounts_of_the_ordinances_up_to_the_last_legal_year() -> None:
    """The index before t* has no effect: 900, 1000, 1000 stay although the index is 300."""
    result = _small_pension(
        index=[300.0, 300.0, 100.0, 100.0],
        inflation=[0.0, 0.5, 0.5, 0.0],
        legal=[900.0, 1000.0, 1000.0],
        last_legal=2,
    )
    # year 3: 3 − 1 = 2 years after the last increase; target 1000 · 100/100 = 1000, no increase
    np.testing.assert_allclose(result, [900, 1000, 1000, 1000], rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# pension_level.py: ageing factors, trend, mean pension by cohort
# ---------------------------------------------------------------------------------------------


def test_ageing_factors_average_the_ratios_of_two_pairs_of_years() -> None:
    """γ(a) = mean over pairs of after(a+1) / before(a); the open class has factor 1."""
    # [pair, sex, age]: men pair 0 / pair 1, then women pair 0 / pair 1
    before = np.array(
        [
            [[100.0, 200.0, 400.0], [50.0, 100.0, 200.0]],
            [[200.0, 100.0, 100.0], [40.0, 50.0, 60.0]],
        ]
    )
    after = np.array(
        [
            [[90.0, 105.0, 210.0], [10.0, 60.0, 100.0]],
            [[99.0, 220.0, 90.0], [20.0, 48.0, 55.0]],
        ]
    )
    expected = np.array(
        [
            # men age 0: (105/100 + 220/200)/2 = (1.05 + 1.10)/2; age 1: (210/200 + 90/100)/2
            [1.075, 0.975, 1.0],
            # women age 0: (60/50 + 48/40)/2 = (1.2 + 1.2)/2; age 1: (100/100 + 55/50)/2
            [1.2, 1.05, 1.0],
        ]
    )
    result = ageing_factors(before, after)
    assert result.shape == (2, 3)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_ageing_factors_use_the_older_age_after_and_the_younger_age_before() -> None:
    """One pair, one sex: before [10, 20], after [0, 22] → γ(0) = 22/10 = 2.2, not 0/10."""
    result = ageing_factors(np.array([[[10.0, 20.0]]]), np.array([[[0.0, 22.0]]]))
    np.testing.assert_allclose(result, [[2.2, 1.0]], rtol=0, atol=ATOL)


def test_trend_then_constant_follows_the_trend_up_to_the_last_year_and_stays_constant() -> None:
    """x(t) = x(t0) + τ · (min(t, T) − t0) for 2025 to 2030 with T = 2028."""
    years = np.arange(2025, 2031)
    trend = np.tile([0.02, -0.01], (6, 1))
    # elapsed years min(t, 2028) − 2025 = 0, 1, 2, 3, 3, 3
    expected = np.array(
        [
            [1.0, 0.8],  # 1.0 + 0, 0.8 − 0
            [1.02, 0.79],  # 1.0 + 0.02 · 1, 0.8 − 0.01 · 1
            [1.04, 0.78],  # 1.0 + 0.02 · 2, 0.8 − 0.01 · 2
            [1.06, 0.77],  # 1.0 + 0.02 · 3, 0.8 − 0.01 · 3
            [1.06, 0.77],  # constant after 2028
            [1.06, 0.77],
        ]
    )
    result = trend_then_constant(np.array([1.0, 0.8]), trend, years, np.full(6, 2028))
    assert result.shape == (6, 2)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_trend_then_constant_with_the_last_trend_year_in_the_base_year_stays_at_the_start() -> None:
    """T = t0: min(t, T) − t0 = 0 in every year, so x(t) = x(t0) however large τ is."""
    years = np.arange(2025, 2028)
    result = trend_then_constant(
        np.array([2.0, 3.0]), np.full((3, 2), 0.5), years, np.full(3, 2025)
    )
    np.testing.assert_allclose(result, np.tile([2.0, 3.0], (3, 1)), rtol=0, atol=ATOL)


def _cohort_inputs() -> dict[str, np.ndarray]:
    """Entry age 3, statistics for ages 3 and 4 (4 = open class), model ages 0 to 5, 3 years.

    The level of the pensions drawn early depends on the age and the year, because a setting can
    change the cut per year (Entscheid C-1.7): here at age 2 in the last year.
    """
    early_level = np.empty((3, 2, 3))
    early_level[:, 0] = 0.5
    early_level[:, 1] = 0.25
    early_level[2, :, 2] = [0.6, 0.3]
    return {
        # [sex, age 3..4]: men 1.0 and 2.0, women 0.5 and 1.5 minimum pensions
        "start_level": np.array([[1.0, 2.0], [0.5, 1.5]]),
        # [sex, age 3..4]: ageing 3 → 4 with the open class factor 1
        "ageing": np.array([[1.1, 1.0], [1.2, 1.0]]),
        # [year, sex]: level of the new pensions
        "new_level": np.array([[1.0, 0.8], [1.1, 0.9], [1.2, 1.0]]),
        # [year, sex, age 0..2]: pensions drawn early in parts of the new pension
        "early_level": early_level,
    }


def test_pension_by_cohort_follows_cohorts_with_the_ageing_factor_and_new_pensions_at_entry() -> (
    None
):
    """Entry age 3, 6 ages, 3 years; pension in minimum pensions r(a, t).

    Year 0: ages 3 and 4 from the start values, age 5 above the open class takes the level of
    the open class, ages 0 to 2 are ε · r^N(0).
    From year 1: age 3 is the new pension r^N(t), age a+1 is r(a, t−1) · γ(a) (open class: 1),
    ages 0 to 2 are ε(a, t) · r^N(t).
    """
    inputs = _cohort_inputs()
    expected = np.array(
        [
            # year 0
            [
                [0.5, 0.5, 0.5, 1.0, 2.0, 2.0],  # men: ε·r^N = 0.5 · 1.0; start 1.0, 2.0; 2.0
                [0.2, 0.2, 0.2, 0.5, 1.5, 1.5],  # women: 0.25 · 0.8; start 0.5, 1.5; 1.5
            ],
            # year 1
            [
                # men: 0.5 · 1.1 = 0.55; new 1.1; 1.0 · 1.1; 2.0 · 1.0
                [0.55, 0.55, 0.55, 1.1, 1.1, 2.0],
                # women: 0.25 · 0.9 = 0.225; new 0.9; 0.5 · 1.2; 1.5 · 1.0
                [0.225, 0.225, 0.225, 0.9, 0.6, 1.5],
            ],
            # year 2
            [
                # men: 0.5 · 1.2 = 0.6, at age 2 0.6 · 1.2 = 0.72; new 1.2; 1.1 · 1.1 = 1.21;
                # 1.1 · 1.0 (age 4 of year 1)
                [0.6, 0.6, 0.72, 1.2, 1.21, 1.1],
                # women: 0.25 · 1.0 = 0.25, at age 2 0.3; new 1.0; 0.9 · 1.2 = 1.08; 0.6 · 1.0
                [0.25, 0.25, 0.3, 1.0, 1.08, 0.6],
            ],
        ]
    )
    result = pension_by_cohort(
        inputs["start_level"],
        inputs["new_level"],
        inputs["ageing"],
        inputs["early_level"],
        entry_age=3,
        n_ages=6,
        maximum_factor=np.full(3, 2.0),
    )
    assert result.shape == (3, 2, 6)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_pension_by_cohort_without_ages_above_the_open_class() -> None:
    """With model ages 0 to 4 the open class is the last age; the rest is as above."""
    inputs = _cohort_inputs()
    result = pension_by_cohort(
        inputs["start_level"],
        inputs["new_level"],
        inputs["ageing"],
        inputs["early_level"],
        entry_age=3,
        n_ages=5,
        maximum_factor=np.full(3, 2.0),
    )
    assert result.shape == (3, 2, 5)
    np.testing.assert_allclose(result[0, 0], [0.5, 0.5, 0.5, 1.0, 2.0], rtol=0, atol=ATOL)
    np.testing.assert_allclose(result[2, 0], [0.6, 0.6, 0.72, 1.2, 1.21], rtol=0, atol=ATOL)
    np.testing.assert_allclose(result[2, 1], [0.25, 0.25, 0.3, 1.0, 1.08], rtol=0, atol=ATOL)


def test_pension_by_cohort_stops_at_the_maximum_pension_after_the_base_year() -> None:
    """Maximum 1.2 from year 1: men year 1 age 5 min(1.2, 2.0) = 1.2, year 2 age 4
    min(1.2, 1.1 · 1.1) = 1.2; women year 1 age 5 min(1.2, 1.5) = 1.2. The base year stays."""
    inputs = _cohort_inputs()
    result = pension_by_cohort(
        inputs["start_level"],
        inputs["new_level"],
        inputs["ageing"],
        inputs["early_level"],
        entry_age=3,
        n_ages=6,
        maximum_factor=np.array([2.0, 1.2, 1.2]),
    )
    np.testing.assert_allclose(result[0, 0, 3:], [1.0, 2.0, 2.0], rtol=0, atol=ATOL)
    np.testing.assert_allclose(result[1, 0, 3:], [1.1, 1.1, 1.2], rtol=0, atol=ATOL)
    np.testing.assert_allclose(result[1, 1, 3:], [0.9, 0.6, 1.2], rtol=0, atol=ATOL)
    np.testing.assert_allclose(result[2, 0, 3:], [1.2, 1.2, 1.1], rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# transition.py: reference age by cohort and pension supplement
# ---------------------------------------------------------------------------------------------


def test_reference_age_by_cohort_for_women_of_the_transition_in_2025_to_2029() -> None:
    """Born 1960 or earlier: 64; 1961: 64.25; 1962: 64.5; 1963: 64.75; 1964 or later: 65.

    Cohort c = year − age. Rows are the years 2025 to 2029, columns the ages 60 to 66.
    """
    years = np.arange(2025, 2030)
    result = reference_age_by_cohort(
        years,
        np.full((5, 70), 65.0),
        last_old_cohort=1960,
        old_age=64.0,
        step_ages=np.array([64.25, 64.5, 64.75]),
    )
    expected = np.array(
        [
            # 2025: cohorts 1965, 1964, 1963, 1962, 1961, 1960, 1959
            [65.0, 65.0, 64.75, 64.5, 64.25, 64.0, 64.0],
            # 2026: cohorts 1966, 1965, 1964, 1963, 1962, 1961, 1960
            [65.0, 65.0, 65.0, 64.75, 64.5, 64.25, 64.0],
            # 2027: cohorts 1967, 1966, 1965, 1964, 1963, 1962, 1961
            [65.0, 65.0, 65.0, 65.0, 64.75, 64.5, 64.25],
            # 2028: cohorts 1968, 1967, 1966, 1965, 1964, 1963, 1962
            [65.0, 65.0, 65.0, 65.0, 65.0, 64.75, 64.5],
            # 2029: cohorts 1969, 1968, 1967, 1966, 1965, 1964, 1963
            [65.0, 65.0, 65.0, 65.0, 65.0, 65.0, 64.75],
        ]
    )
    assert result.shape == (5, 70)
    np.testing.assert_allclose(result[:, 60:67], expected, rtol=0, atol=ATOL)
    # ages 67 and older in 2025 to 2027 are the cohorts 1960 and earlier: the old reference age
    np.testing.assert_allclose(result[:3, 67:], 64.0, rtol=0, atol=ATOL)
    # ages below 60 in 2025 are the cohorts 1966 and later: the general reference age
    np.testing.assert_allclose(result[0, :60], 65.0, rtol=0, atol=ATOL)


def test_reference_age_by_cohort_keeps_the_fractions_when_the_general_age_is_an_integer_array() -> (
    None
):
    """The general reference age 65 given as integers does not change the steps of the cohorts.

    Cohort 1961 (age 64 in 2025) has 64.25, cohort 1962 (age 63) 64.5, cohort 1963 (age 62) 64.75.
    """
    result = reference_age_by_cohort(
        np.arange(2025, 2028),
        np.full((3, 70), 65),
        last_old_cohort=1960,
        old_age=64.0,
        step_ages=np.array([64.25, 64.5, 64.75]),
    )
    np.testing.assert_allclose(result[0, 62:65], [64.75, 64.5, 64.25], rtol=0, atol=ATOL)


@pytest.mark.parametrize("value", [66.0, 67.0])
def test_reference_age_of_cohorts_keeps_current_law_in_the_base_year(value: float) -> None:
    """The base year is observed: every age has 65, although the parameter names 66 or 67."""
    result = reference_age_of_cohorts(np.full(4, value), 70, 65.0)
    assert result.shape == (4, 70)
    np.testing.assert_allclose(result[0], 65.0, rtol=0, atol=ATOL)


@pytest.mark.parametrize("value", [66.0, 67.0])
def test_reference_age_of_cohorts_keeps_65_for_those_who_reached_it_by_the_base_year(
    value: float,
) -> None:
    """Reference age 66 or 67 in every year, current law 65; years 2025 to 2028 as rows 0 to 3.

    A person aged a in year t turns 65 in year t − a + 65. From 2026 on the value of that year
    applies, but only if it lies after 2025, the base year.
    2026, ages 64 to 67: turn 65 in 2027, 2026, 2025, 2024 → value, value, 65, 65.
    2028, ages 66 to 69: turn 65 in 2027, 2026, 2025, 2024 → value, value, 65, 65.
    """
    result = reference_age_of_cohorts(np.full(4, value), 70, 65.0)
    np.testing.assert_allclose(result[1, 64:68], [value, value, 65, 65], rtol=0, atol=ATOL)
    np.testing.assert_allclose(result[3, 66:70], [value, value, 65, 65], rtol=0, atol=ATOL)


def test_reference_age_of_cohorts_moves_the_cohorts_that_follow_not_those_past_the_age() -> None:
    """Reference age 65 in 2025 and 2026, 66 from 2027 on (invented); current law 65.

    The cohort aged a in year t turns 65 in year t − a + 65 and has the reference age of that
    year. Cohort 1962 turns 65 in 2027: 66 in every year after 2025. Cohort 1961 turns 65 in
    2026: 65, also in 2027 and later. Who turned 65 in 2025 or before keeps 65.
    """
    result = reference_age_of_cohorts(np.array([65.0, 65.0, 66.0, 66.0]), 70, 65.0)
    assert result.shape == (4, 70)
    # 2025: the base year, everybody has 65
    np.testing.assert_allclose(result[0, 62:67], 65.0, rtol=0, atol=ATOL)
    # 2026, ages 62 to 67: cohorts 1964, 1963, 1962 turn 65 in 2029, 2028, 2027 (66);
    # cohort 1961 in 2026 (65), cohorts 1960 and 1959 in 2025 or before (65)
    np.testing.assert_allclose(result[1, 62:68], [66, 66, 66, 65, 65, 65], rtol=0, atol=ATOL)
    # 2027, ages 64 to 68: cohorts 1963, 1962 (66); 1961, 1960, 1959 (65)
    np.testing.assert_allclose(result[2, 64:69], [66, 66, 65, 65, 65], rtol=0, atol=ATOL)
    # 2028, ages 65 to 69: cohorts 1963, 1962 (66); 1961, 1960, 1959 (65)
    np.testing.assert_allclose(result[3, 65:70], [66, 66, 65, 65, 65], rtol=0, atol=ATOL)
    # a cohort that turns 65 after the last year takes the last value
    assert result[1, 20] == 66


def test_reference_age_of_cohorts_uses_the_whole_years_of_the_current_law_age() -> None:
    """Current law 64.5: a person aged a in year t reaches it in year t − a + 64 (64.5 → 64).

    Parameter 64.5, 64.75, 65, 66 for 2025 to 2028. 2026, ages 62 to 65: reach it in 2028, 2027,
    2026 and 2025 → 66, 65, 64.75 and, as the base year is observed, 64.5.
    """
    result = reference_age_of_cohorts(np.array([64.5, 64.75, 65.0, 66.0]), 70, 64.5)
    np.testing.assert_allclose(result[0], 64.5, rtol=0, atol=ATOL)
    np.testing.assert_allclose(result[1, 62:66], [66.0, 65.0, 64.75, 64.5], rtol=0, atol=ATOL)


def test_reference_age_by_cohort_keeps_the_general_age_of_later_cohorts() -> None:
    """Cohorts after 1963 keep the general reference age given for them; 1960 stays at 64.

    General age: 65 in 2025 and 2026, 66 in 2027; current law 65, so 2025 has 65 for everybody.
    """
    years = np.arange(2025, 2028)
    general = reference_age_of_cohorts(np.array([65.0, 65.0, 66.0]), 80, 65.0)
    result = reference_age_by_cohort(
        years,
        general,
        last_old_cohort=1960,
        old_age=64.0,
        step_ages=np.array([64.25, 64.5, 64.75]),
    )
    assert result[0, 55] == 65.0  # cohort 1970 in 2025: the base year has current law
    assert result[1, 56] == 66.0  # cohort 1970 in 2026: turns 65 after the last year
    assert result[2, 57] == 66.0  # cohort 1970 in 2027
    assert result[0, 65] == 64.0  # cohort 1960 in 2025
    assert result[1, 64] == 64.5  # cohort 1962 in 2026: the step of the law, not 66


def test_supplement_recipients_weight_the_cohorts_by_the_year_they_reach_the_age() -> None:
    """U(t) = Σ_a π(cohort of age a) · max(R(a, t) − e(t) · P(a, t), 0) with cohort_age 1.

    The cohort aged a in year t reaches age 1 in year t − a + 1: index of the share.
    Early share e = 0.25 in every year, population per age [100, 80, 60] so that
    e · P = [25, 20, 15]. Shares π of the cohorts that reach age 1 in year 0, 1, 2: [0.1, 0.2, 0.4].
    """
    pensioners = np.array(
        [
            [30.0, 40.0, 50.0],
            [10.0, 50.0, 60.0],
            [70.0, 80.0, 90.0],
        ]
    )
    population = np.tile([100.0, 80.0, 60.0], (3, 1))
    share = np.array([0.1, 0.2, 0.4])
    # entitled = max(R − eP, 0): year 0 [5, 20, 35], year 1 [0 (10 − 25 < 0), 30, 45],
    # year 2 [45, 60, 75]
    # year 0: ages 0, 1, 2 reach age 1 in years 1, 0, −1 → shares 0.2, 0.1, none
    #         U = 0.2 · 5 + 0.1 · 20 + 0 = 1 + 2 = 3
    # year 1: ages 0, 1, 2 → years 2, 1, 0 → shares 0.4, 0.2, 0.1
    #         U = 0.4 · 0 + 0.2 · 30 + 0.1 · 45 = 0 + 6 + 4.5 = 10.5
    # year 2: ages 0, 1, 2 → years 3 (after the horizon), 2, 1 → none, 0.4, 0.2
    #         U = 0 + 0.4 · 60 + 0.2 · 75 = 24 + 15 = 39
    expected = np.array([3.0, 10.5, 39.0])
    result = supplement_recipients(pensioners, population, np.full(3, 0.25), share, 1)
    assert result.shape == (3,)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_supplement_recipients_take_the_early_share_of_each_year() -> None:
    """Same persons and shares as above, early share e = [0.25, 0.5, 0] by year.

    e · P = [25, 20, 15] in year 0, [50, 40, 30] in year 1, [0, 0, 0] in year 2.
    entitled = max(R − eP, 0): year 0 [5, 20, 35]; year 1 [0 (10 − 50 < 0), 10, 30];
    year 2 [70, 80, 90].
    Year 0: 0.2 · 5 + 0.1 · 20 = 1 + 2 = 3 (age 2 reaches age 1 before the first year).
    Year 1: 0.4 · 0 + 0.2 · 10 + 0.1 · 30 = 0 + 2 + 3 = 5.
    Year 2: 0.4 · 80 + 0.2 · 90 = 32 + 18 = 50 (age 0 reaches age 1 after the last year).
    """
    pensioners = np.array([[30.0, 40.0, 50.0], [10.0, 50.0, 60.0], [70.0, 80.0, 90.0]])
    population = np.tile([100.0, 80.0, 60.0], (3, 1))
    result = supplement_recipients(
        pensioners, population, np.array([0.25, 0.5, 0.0]), np.array([0.1, 0.2, 0.4]), 1
    )
    np.testing.assert_allclose(result, [3.0, 5.0, 50.0], rtol=0, atol=ATOL)


def test_supplement_recipients_with_a_higher_cohort_age_shift_the_shares_by_that_age() -> None:
    """Cohort age 2 instead of 1: age a in year t reaches 2 in year t − a + 2.

    Early share 0, one entitled woman (1 person) at each age 0 to 2 in every year, shares
    [0.1, 0.2, 0.4]: year 0 has ages 0, 1, 2 in years 2, 1, 0 → 0.4 + 0.2 + 0.1 = 0.7; year 1
    in years 3 (none), 2, 1 → 0.4 + 0.2 = 0.6; year 2 in years 4 (none), 3 (none), 2 → 0.4.
    """
    pensioners = np.ones((3, 3))
    population = np.full((3, 3), 5.0)
    result = supplement_recipients(
        pensioners, population, np.zeros(3), np.array([0.1, 0.2, 0.4]), 2
    )
    np.testing.assert_allclose(result, [0.7, 0.6, 0.4], rtol=0, atol=ATOL)


def test_supplement_recipients_are_never_negative_when_early_drawers_exceed_pensioners() -> None:
    """R = 10, e · P = 0.5 · 100 = 50: the difference −40 counts as 0, not as a deduction."""
    pensioners = np.array([[10.0, 10.0], [10.0, 10.0]])
    population = np.full((2, 2), 100.0)
    result = supplement_recipients(pensioners, population, np.full(2, 0.5), np.array([1.0, 1.0]), 0)
    np.testing.assert_allclose(result, [0.0, 0.0], rtol=0, atol=ATOL)


def test_supplement_amount_is_twelve_monthly_supplements_with_the_share_abroad() -> None:
    """A^Z = 12 · g · k · (1 + α) · mean of U at the end of the year before and of the year.

    With the full contribution period (k = 1) the ratio has no effect.
    """
    base_supplement = np.array([100.0, 200.0])  # francs per month
    recipients_end_of_year = np.array([2.0, 4.0, 8.0])
    mean_recipients = (recipients_end_of_year[:-1] + recipients_end_of_year[1:]) / 2  # [3, 6]
    result = supplement_amount(base_supplement, np.ones(2), 0.25, mean_recipients)
    # year 1: 12 · 100 · 1.25 · 3 = 4500; year 2: 12 · 200 · 1.25 · 6 = 18000
    np.testing.assert_allclose(result, [4500.0, 18000.0], rtol=0, atol=ATOL)


def test_supplement_amount_is_reduced_by_the_ratio_of_the_contribution_period() -> None:
    """g = [100, 200], k = [0.8, 0.5], α = 0.25, mean of U = [3, 6].

    Year 1: 12 · 100 · 0.8 · 1.25 · 3 = 1200 · 0.8 · 1.25 · 3 = 960 · 1.25 · 3 = 1200 · 3 = 3600.
    Year 2: 12 · 200 · 0.5 · 1.25 · 6 = 2400 · 0.5 · 1.25 · 6 = 1200 · 1.25 · 6 = 1500 · 6 = 9000.
    """
    result = supplement_amount(
        np.array([100.0, 200.0]), np.array([0.8, 0.5]), 0.25, np.array([3.0, 6.0])
    )
    np.testing.assert_allclose(result, [3600.0, 9000.0], rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# thirteenth.py: 13th old-age pension
# ---------------------------------------------------------------------------------------------


def test_pensions_of_deceased_apply_the_death_probability_of_the_age_reached() -> None:
    """Z†(t) = Σ_a q(a, t) · Z(a − 1, t − 1); the open class (last age) also keeps its members.

    Three ages, three years. The base year gives 0; the stock of the last year is not used.
    """
    stock = np.array(
        [
            [[10.0, 20.0, 30.0], [1.0, 2.0, 3.0]],  # year 0
            [[11.0, 21.0, 31.0], [4.0, 5.0, 6.0]],  # year 1
            [[99.0, 99.0, 99.0], [99.0, 99.0, 99.0]],  # year 2, not used
        ]
    )
    death_probability = np.array(
        [
            [[0.9, 0.9, 0.9], [0.9, 0.9, 0.9]],  # year 0, not used
            [[0.01, 0.02, 0.1], [0.03, 0.04, 0.5]],
            [[0.1, 0.2, 0.3], [0.5, 0.6, 0.7]],
        ]
    )
    expected = np.array(
        [
            [0.0, 0.0],  # base year
            # year 1 men: age 1 from age 0 (0.02 · 10), age 2 from age 1 (0.1 · 20) and the
            # open class itself (0.1 · 30) = 0.2 + 2.0 + 3.0
            # year 1 women: 0.04 · 1 + 0.5 · 2 + 0.5 · 3 = 0.04 + 1.0 + 1.5
            [5.2, 2.54],
            # year 2 men: 0.2 · 11 + 0.3 · 21 + 0.3 · 31 = 2.2 + 6.3 + 9.3
            # year 2 women: 0.6 · 4 + 0.7 · 5 + 0.7 · 6 = 2.4 + 3.5 + 4.2
            [17.8, 10.1],
        ]
    )
    result = pensions_of_deceased(stock, death_probability)
    assert result.shape == (3, 2)
    np.testing.assert_allclose(result, expected, rtol=0, atol=1e-12)


def test_pensions_of_deceased_of_the_youngest_age_have_no_predecessor() -> None:
    """Age 0 of year t has no age −1 in year t − 1: only ages 1 and 2 count.

    Two ages, two years, one sex: the death probability of age 0 (0.5) has no effect.
    Year 1: q(1) · Z(0, 0) + open class q(1) · Z(1, 0) = 0.2 · 10 + 0.2 · 30 = 2 + 6.
    """
    stock = np.array([[[10.0, 30.0]], [[50.0, 50.0]]])
    death_probability = np.array([[[0.5, 0.5]], [[0.5, 0.2]]])
    result = pensions_of_deceased(stock, death_probability)
    np.testing.assert_allclose(result, [[0.0], [8.0]], rtol=0, atol=ATOL)


def test_paid_to_deceased_is_five_and_a_half_monthly_pensions_per_death() -> None:
    """A† = (12 − 1)/2 · m · Z†: only deaths from January to November lose the 13th pension.

    Deaths spread evenly: 11 of 12 fall in January to November, with (1 + … + 11)/11 = 6
    months paid on average; 11/12 · 6 = 5.5 months per death of the year.
    """
    minimum = np.array([1260.0, 1260.0, 1280.0])
    deceased_stock = np.array([0.0, 2.0, 4.0])
    # year 0 no deceased; year 1: 5.5 · 1260 · 2 = 13860; year 2: 5.5 · 1280 · 4 = 28160
    result = paid_to_deceased(minimum, deceased_stock)
    np.testing.assert_allclose(result, [0.0, 13860.0, 28160.0], rtol=0, atol=ATOL)


def test_thirteenth_pension_is_one_twelfth_of_the_pensions_of_the_living() -> None:
    """A13 = κ/12 · (A − A†): nothing before 2026 (κ = 0), one twelfth afterwards."""
    twelfths = np.array([0.0, 1.0, 1.0])
    paid = np.array([24000.0, 36000.0, 48000.0])
    deceased = np.array([1000.0, 6000.0, 12000.0])
    # year 0: 0 · 23000 / 12 = 0; year 1: (36000 − 6000) / 12 = 2500; year 2: 36000 / 12 = 3000
    result = thirteenth_pension(twelfths, paid, deceased)
    np.testing.assert_allclose(result, [0.0, 2500.0, 3000.0], rtol=0, atol=ATOL)


def test_thirteenth_pension_with_a_fraction_of_the_twelfths_scales_linearly() -> None:
    """κ = 0.5 pays half a twelfth: 0.5 / 12 · (12000 − 0) = 500."""
    result = thirteenth_pension(np.array([0.5]), np.array([12000.0]), np.array([0.0]))
    np.testing.assert_allclose(result, [500.0], rtol=0, atol=ATOL)


# ---------------------------------------------------------------------------------------------
# start_values.py: take-up rates of the base year
# ---------------------------------------------------------------------------------------------


def test_observed_take_up_divides_by_the_population_and_the_open_class_by_all_older() -> None:
    """β(a) = R(a) / P(a) from the first observed age 2; the open class (4 and older) / Σ P.

    Population ages 0 to 6: men [100, 90, 80, 70, 60, 50, 40], women [100, 100, 50, 40, 30, 20, 10].
    Observed ages 2, 3 and 4+.
    """
    population = np.array(
        [
            [100.0, 90.0, 80.0, 70.0, 60.0, 50.0, 40.0],
            [100.0, 100.0, 50.0, 40.0, 30.0, 20.0, 10.0],
        ]
    )
    pensions = np.array([[40.0, 35.0, 30.0], [25.0, 10.0, 12.0]])
    # men: 40/80 = 0.5; 35/70 = 0.5; open class 30 / (60 + 50 + 40 = 150) = 0.2
    # women: 25/50 = 0.5; 10/40 = 0.25; open class 12 / (30 + 20 + 10 = 60) = 0.2
    expected = np.array([[0.5, 0.5, 0.2], [0.5, 0.25, 0.2]])
    result = observed_take_up(pensions, population, 2)
    assert result.shape == (2, 3)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_observed_take_up_does_not_change_the_population_it_is_given() -> None:
    """The open class sums over a copy: the population array stays as it was."""
    population = np.array([[10.0, 10.0, 10.0, 10.0]])
    observed_take_up(np.array([[5.0, 5.0]]), population, 1)
    np.testing.assert_allclose(population, [[10.0, 10.0, 10.0, 10.0]], rtol=0, atol=ATOL)


def test_rates_past_reference_age_start_one_year_after_the_reference_age() -> None:
    """q(d) = β(d + a^R) for d = 1, …, 6; observed ages 65 to 68+ (68+ is the open class).

    Men: reference age 65 = first observed age → d = 1 is age 66, d = 2 age 67, d = 3 the
    open class 68+, and so is every later offset. Women: reference age 64, one year below the
    first observed age → d = 1 is age 65, then 66, 67 and the open class from d = 4.
    """
    observed = np.array([[0.9, 0.8, 0.7, 0.6], [0.5, 0.4, 0.3, 0.2]])
    result = rates_past_reference_age(observed, np.array([65, 64]), 65, 6)
    expected = np.array(
        [
            [0.8, 0.7, 0.6, 0.6, 0.6, 0.6],  # men: ages 66, 67, 68+, 68+, 68+, 68+
            [0.5, 0.4, 0.3, 0.2, 0.2, 0.2],  # women: ages 65, 66, 67, 68+, 68+, 68+
        ]
    )
    assert result.shape == (2, 6)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)


def test_rates_past_reference_age_with_a_single_offset_reads_one_column_each() -> None:
    """n_offsets = 1: men read age 66 (column 1), women age 65 (column 0)."""
    observed = np.array([[0.9, 0.8, 0.7], [0.5, 0.4, 0.3]])
    result = rates_past_reference_age(observed, np.array([65, 64]), 65, 1)
    np.testing.assert_allclose(result, [[0.8], [0.5]], rtol=0, atol=ATOL)


def test_fixed_to_statistics_takes_the_observed_ages_and_spreads_the_two_groups() -> None:
    """Ages 0 to 5, observed from age 2: ages 2 and 3 single, age 4 and older the open class.

    R(a) = R̂(a) · R_obs(G) / Σ R̂(G) for the ages G below age 2 and for the open class; the
    computed pensioners R̂ only give the shape within each group. Two sexes, men first.
    """
    computed = np.array(
        [
            [10.0, 30.0, 40.0, 50.0, 60.0, 20.0],  # men
            [10.0, 10.0, 10.0, 20.0, 30.0, 30.0],  # women
        ]
    )
    pensions = np.array([[45.0, 55.0, 100.0], [12.0, 18.0, 90.0]])  # ages 2, 3 and the open class
    early = np.array([20.0, 5.0])  # pensions below age 2
    # men:   ages 0, 1: 10 + 30 = 40 computed, statistic 20, factor 0.5 → 5 and 15
    #        ages 2, 3: the statistic, 45 and 55
    #        open class: 60 + 20 = 80 computed, statistic 100, factor 1.25 → 75 and 25
    # women: ages 0, 1: 10 + 10 = 20 computed, statistic 5, factor 0.25 → 2.5 and 2.5
    #        ages 2, 3: the statistic, 12 and 18
    #        open class: 30 + 30 = 60 computed, statistic 90, factor 1.5 → 45 and 45
    expected = np.array(
        [
            [5.0, 15.0, 45.0, 55.0, 75.0, 25.0],
            [2.5, 2.5, 12.0, 18.0, 45.0, 45.0],
        ]
    )
    result = fixed_to_statistics(computed, pensions, early, 2)
    assert result.shape == (2, 6)
    np.testing.assert_allclose(result, expected, rtol=0, atol=ATOL)
    # the pensions of each sex add up to the statistics: 20 + 45 + 55 + 100 and 5 + 12 + 18 + 90
    np.testing.assert_allclose(result.sum(axis=1), [220.0, 125.0], rtol=0, atol=ATOL)


def test_fixed_to_statistics_does_not_change_the_computed_array() -> None:
    """The function works on a copy: the computed pensioners stay as they were."""
    computed = np.array([[1.0, 1.0, 1.0, 1.0]])
    fixed_to_statistics(computed, np.array([[3.0, 4.0]]), np.array([6.0]), 1)
    np.testing.assert_allclose(computed, [[1.0, 1.0, 1.0, 1.0]], rtol=0, atol=ATOL)


def test_fixed_to_statistics_refuses_a_statistic_without_computed_pensioners() -> None:
    """Statistic 5 below the first observed age, but no computed pensioner there: no way to spread."""
    computed = np.array([[0.0, 0.0, 10.0, 10.0]])
    with pytest.raises(ValueError, match="keine Renten"):
        fixed_to_statistics(computed, np.array([[3.0, 4.0]]), np.array([5.0]), 2)
