"""Every slider the website offers: no stop, no empty number, the right direction, no dead slider.

Entscheid Q-2.10 (Regler und Reglerbereiche), Q-2.12 (Stützpunkte für Entwicklungen) and Q-2.13
(Reformen mit Startjahr und Übergang). Every slider stands in exactly one of the lists below:
:data:`UP` and :data:`DOWN` (a higher value raises or lowers the fund), :data:`MIXED` (with the
reason) or :data:`WITH_PARTNER` (acts only together with another slider, which the list names). A
new slider without an entry fails :func:`test_every_slider_has_an_expected_direction`, so whoever
adds one has to say what it should do.

The settings take the way of the website (:func:`ahv_model.web_export.resolved_settings`); the runs
leave out the financing need, which :func:`ahv_model.web_export.calculate` adds with several runs
more. One run takes about 40 ms, the whole file about two minutes.
"""

from __future__ import annotations

import json
from functools import cache
from itertools import combinations, product
from typing import Any

import numpy as np
import pytest

from ahv_model import paths, web_export
from ahv_model.model import run
from ahv_model.parameters import Parameter
from ahv_model.yaml_io import read_yaml

SHARES = (0.0, 0.25, 0.75, 1.0)
"""Positions in the range of a slider; the value of the base case comes on top."""

FUND = "fund_2025_prices"
EXPENDITURE = "expenditure_2025_prices"
YEAR = 2070
"""The direction is read off the fund at the end of this year: late enough for every slider that
starts in 2055, early enough that few effects have turned."""
OTHER_YEAR = {"mortality_decline_taper_age": 2130}
"""Acts on the mortality of the oldest after 2075 only."""

UP = [
    "contribution_rate_employee",
    "contribution_rate_employer",
    "federal_contribution_rate",
    "vat_ahv_standard_rate_points",
    "vat_demography_point_ahv_share",
    "vat_revenue_ahv_start",
    "casino_levy_start",
    "other_revenue_start",
    "vat_income_ratio_trend",
    "vat_levied_until",
    "pension_adjustment_interval_years",
    "pension_adjustment_inflation_threshold",
    "reference_age_men",
    "reference_age_women",
    "pension_index_lag_years",
    "early_withdrawals_cohort_women",
    "transition_supplement_early_share",
    "old_age_pensions_early_men",
    "spouse_supplement_decline",
    "widower_ruling_exit_rate",
    "widower_ruling_first_year",
    "pension_trend_last_year",
    "ordinary_pensions_start",
    "fund_start",
    "iv_debt_repayment",
    "fund_real_return",
    "fund_real_return_after_2040",
    "total_fertility_rate",
    "immigration",
    "sex_ratio_at_birth",
    "total_fertility_rate_after_2055",
    "immigration_after_2055",
    "mortality_plateau",
    "inflation",
    "real_wage_growth",
    "structural_factor_men",
    "structural_factor_women",
    "vat_real_growth",
    "inflation_after_2040",
    "real_wage_growth_after_2040",
    "structural_factor_men_after_2040",
    "structural_factor_women_after_2040",
    "ahv_income_start",
    "full_pension_contribution_years",
    "contribution_years_earlier",
    "contribution_calibration",
    "cross_border_commuters_men",
    "cross_border_commuters_women",
    "cross_border_commuters_men_after_2055",
    "cross_border_commuters_women_after_2055",
]
"""A higher value raises the fund: more revenue, smaller or later pensions, more people who pay."""

DOWN = [
    "other_revenue_income_link_year",
    "minimum_pension",
    "couple_pension_cap_factor",
    "pension_index_wage_weight",
    "thirteenth_pension_twelfths",
    "wage_index_level_start",
    "price_index_level_start",
    "early_withdrawals_cohort_men",
    "transition_supplement_share",
    "transition_supplement_mean",
    "transition_supplement_contribution_ratio",
    "child_pension_age_limit",
    "old_age_pensions_early_women",
    "old_age_pension_sum_early_men",
    "old_age_pension_sum_early_women",
    "old_age_pensions_abroad_men",
    "old_age_pensions_abroad_women",
    "old_age_pension_sum_abroad_men",
    "old_age_pension_sum_abroad_women",
    "widow_pension_sum_switzerland_start",
    "widow_pension_sum_abroad_start",
    "widower_pension_sum_switzerland_start",
    "widower_pension_sum_abroad_start",
    "orphan_pension_sum_start",
    "child_pension_sum_switzerland_start",
    "child_pension_sum_abroad_start",
    "spouse_supplement_sum_start",
    "widower_level_before_ruling_switzerland",
    "widower_level_before_ruling_abroad",
    "widower_ruling_inflow",
    "new_pension_trend_men",
    "new_pension_trend_women",
    "new_pension_structure_elasticity",
    "credit_effect_factor",
    "abroad_pension_ratio_trend_men",
    "abroad_pension_ratio_trend_women",
    "abroad_pension_count_ratio_trend_men",
    "abroad_pension_count_ratio_trend_women",
    "ageing_factor_pairs",
    "expenditure_start",
    "helplessness_allowance_start",
    "pension_calibration",
    "iv_debt_to_ahv",
    "fund_debt_real_interest",
    "life_expectancy_at_birth_men",
    "life_expectancy_at_birth_women",
    "emigration",
    "life_expectancy_at_birth_men_after_2055",
    "life_expectancy_at_birth_women_after_2055",
    "emigration_after_2055",
    "sex_ratio_at_birth_after_2055",
    "mortality_decline_constant_from",
    "mortality_decline_scale",
    "mortality_plateau_age",
    "mortality_decline_taper_age",
    "ahv_income_share_men",
    "pensioner_allowance",
    "short_term_residents_men",
    "short_term_residents_women",
    "contribution_first_age",
    "birth_capital_amount",
    "solidarity_fund_amount",
]
"""A higher value lowers the fund: larger or longer pensions, less revenue, payments of the AHV."""

MIXED = {
    "vat_income_link_year": "The VAT follows its own path to the year and the incomes after it; "
    "which grows faster changes with the year.",
    "minimum_pension_rounding": "A coarser step rounds some adjustments up and others down.",
    "orphan_driver_age_limit": "Moves the group the orphans' pensions follow, by a few million.",
    "commuter_pension_lag": "Moves the pensions of the commuters in time.",
}
"""Sliders whose effect turns inside the range, with the reason."""

BIRTHS, SOLIDARITY = {"birth_capital_amount": 30000.0}, {"solidarity_fund_amount": 5000.0}
AGE_67 = {"reference_age_men": 67.0}
WITH_PARTNER: dict[str, dict[str, float]] = {
    "vat_demography_points": {"vat_demography_point_ahv_share": 0.5},
    "vat_real_growth_after_2040": {"vat_income_link_year": 2131.0},
    "vat_first_year_share": {"vat_ahv_standard_rate_points": 2.0},
    "reference_age_pass_through": AGE_67,
    "early_withdrawal_minimum_age_shift": AGE_67,
    "early_withdrawal_reduction_rate": AGE_67,
    "participation_shift_first_age": AGE_67,
    "couple_cap_new_pensions_only": {"couple_pension_cap_factor": 2.0},
    "youth_years_fill_share": {"full_pension_contribution_years": 45.0},
    **{
        f"birth_capital_{name}": BIRTHS
        for name in [
            "start_year",
            "price_indexed",
            "financed_by_ahv",
            "in_federal_base",
            "nominal_return",
            "inflation",
            "cost_rate",
        ]
    },
    **{
        f"solidarity_fund_{name}": SOLIDARITY
        for name in [
            "start_year",
            "payout_start_year",
            "lasting_payout",
            "price_indexed",
            "financed_by_ahv",
            "in_federal_base",
            "nominal_return",
            "inflation",
            "cost_rate",
        ]
    },
    "solidarity_fund_payout_share": {**SOLIDARITY, "solidarity_fund_lasting_payout": 0.0},
    # the supplementary benefits are paid from taxes: no effect on the AHV, but on their own total
    "el_ahv_take_up_rate": {},
    "el_ahv_cost_per_case_start": {},
    "el_ahv_real_cost_growth": {},
    "el_ahv_subsistence_share": SOLIDARITY,
}
"""Sliders that leave the fund as it is when moved alone -> the settings with which they act."""

DATED = ("minimum_pension", "transition_supplement_share")
"""Laws whose path changes after 2026. The website shows the last value; as a reform from 2026 on
it holds earlier than the law."""


def parameter_set():
    return web_export.inputs().parameter_set


def offered() -> dict[str, Parameter]:
    """The sliders of the website."""
    return {
        key: p
        for key, p in parameter_set().parameters.items()
        if p.slider and p.slider.offered_on_site
    }


def ends(parameter_id: str) -> tuple[float, float]:
    slider = parameter_set()[parameter_id].slider
    assert slider is not None
    return slider.site_range


def at_share(parameter_id: str, share: float) -> float:
    """A value of the slider at a share of its range, on a step of the slider."""
    (low, high), slider = ends(parameter_id), parameter_set()[parameter_id].slider
    assert slider is not None
    step = float(slider.step)
    return float(np.clip(low + round(share * (high - low) / step) * step, low, high))


def shown(parameter_id: str) -> float:
    """The value the website shows without a setting: that of the base case in the year of the
    support point, at the end of a path, or in the base year for a start value."""
    parameter = parameter_set()[parameter_id]
    year = web_export.support_year(parameter, parameter_set())
    years = parameter_set().years.as_array()
    path = resolved_base()[parameter_id]
    if year is not None:
        return float(path[years == year][0])
    return float(path[-1] if np.isfinite(path[-1]) else path[0])


@cache
def resolved_base() -> dict[str, np.ndarray]:
    return dict(web_export.resolved_settings("base", {}).values)


COLUMNS = [q.column for q in web_export.QUANTITIES] + ["solidarity_fund_relief_federal"]
"""The quantities of the website, and the part of the relief that the card of the fund shows."""


@cache
def _run(based_on: str, settings: str) -> np.ndarray:
    results = run(web_export.resolved_settings(based_on, json.loads(settings)))
    assert results.demography.population.population.min() >= 0
    return results.yearly[COLUMNS].to_numpy(dtype=float)


def rows(values: dict[str, Any], based_on: str = "base") -> np.ndarray:
    """The quantities of a run, ``[year, quantity]``: the model does not stop, no stock of the
    population is negative, and exactly the numbers of the base case are missing."""
    result = _run(based_on, json.dumps(values, sort_keys=True))
    np.testing.assert_array_equal(np.isnan(result), np.isnan(_run("base", "{}")))
    assert not np.isinf(result).any()
    return result


def settings(values: dict[str, float]) -> dict[str, Any]:
    """Numbers of sliders as the website sends them."""
    return dict(web_export.site_settings(values))


def value(table: np.ndarray, column: str, year: int) -> float:
    return float(table[year - parameter_set().years.start, COLUMNS.index(column)])


def direction(parameter_id: str) -> int:
    return 1 if parameter_id in UP else -1


def test_every_slider_has_an_expected_direction() -> None:
    """The four lists name every slider the website offers, each once."""
    listed = [*UP, *DOWN, *MIXED, *WITH_PARTNER]
    assert len(listed) == len(set(listed))
    assert set(listed) == set(offered())


@pytest.mark.parametrize("name", offered())
def test_a_slider_over_its_range(name: str) -> None:
    """Lowest value, two values between, the value of the base case, highest value: every run is
    possible, and the fund moves in the expected direction from each value to the next."""
    points = sorted({at_share(name, share) for share in SHARES} | {shown(name)})
    tables = [rows(settings({name: point})) for point in points]
    if name in MIXED:
        assert not np.array_equal(tables[0], tables[-1], equal_nan=True)
        return
    year = OTHER_YEAR.get(name, YEAR)
    steps = np.diff([value(table, FUND, year) for table in tables])
    tolerance = 1e-9 * abs(value(rows({}), FUND, year))
    if name in WITH_PARTNER:
        assert np.abs(steps).max() <= tolerance
        return
    assert (steps * direction(name) >= -tolerance).all(), dict(zip(points[1:], steps, strict=True))
    assert np.abs(steps).max() > tolerance


@pytest.mark.parametrize("name", [name for name in offered() if name not in DATED])
def test_the_value_of_the_base_case_changes_nothing(name: str) -> None:
    np.testing.assert_array_equal(rows(settings({name: shown(name)})), rows({}))


@pytest.mark.parametrize("name", WITH_PARTNER)
def test_a_slider_without_effect_alone_acts_with_its_partner(name: str) -> None:
    """No slider of the website is dead: both ends of its range give different numbers."""
    low, high = (rows(settings({**WITH_PARTNER[name], name: end})) for end in ends(name))
    assert not np.array_equal(low, high, equal_nan=True)


# --------------------------------------------------------------------------------------
# Start year and transition of every reform
# --------------------------------------------------------------------------------------


def laws() -> list[str]:
    return [name for name, p in offered().items() if web_export.is_law(p, parameter_set())]


def reform(name: str, end: float, start: int, per_year: float | None = None) -> np.ndarray:
    return rows({name: {"reform": {"value": end, "start": start, "per_year": per_year}}})


REFERENCE_AGES = ("reference_age_men", "reference_age_women")

ACTS_LATER = {"transition_supplement_share"}
"""Laws whose path of today ends on its own, so a later start is a smaller or an opposite change."""


@pytest.mark.parametrize("name", laws())
def test_a_reform_acts_from_its_start_year_on(name: str) -> None:
    """To each end of the range from 2045 on: nothing changes before, something changes afterwards,
    and the later the start, the smaller the effect on the fund of 2130. Only a higher reference
    age acts earlier, and only on the contributions: the cohorts it holds for work more from 55 on,
    up to ten years before (decision C-1.1). A lower one starts with its year (decision C-1.5)."""
    base, first = rows({}), parameter_set().years.start
    spent = COLUMNS.index(EXPENDITURE)
    for end in ends(name):
        late = reform(name, end, 2045)
        earlier = name in REFERENCE_AGES and end > shown(name)
        before = (2035 if earlier else 2045) - first
        np.testing.assert_allclose(late[:before], base[:before], rtol=1e-12)
        np.testing.assert_allclose(late[: 2045 - first, spent], base[: 2045 - first, spent])
        if end == shown(name):
            np.testing.assert_array_equal(late, base)
            continue
        if name in WITH_PARTNER or name in ACTS_LATER:
            continue
        effects = [
            abs(value(table, FUND, 2130) - value(base, FUND, 2130))
            for table in (reform(name, end, 2030), late, reform(name, end, 2130))
        ]
        if name in ("pension_adjustment_inflation_threshold",) and end > shown(name):
            assert max(effects) == 0  # inflation stays under the threshold of today already
            continue
        assert effects[0] > effects[1] > effects[2]


@pytest.mark.parametrize("name", [name for name in laws() if name not in (*WITH_PARTNER, *DATED)])
def test_a_transition_lies_between_the_law_and_the_reform_at_once(name: str) -> None:
    """In steps of the slider from 2030 on, the effect on the fund of 2130 is smaller than at once."""
    slider = parameter_set()[name].slider
    assert slider is not None
    base = value(rows({}), FUND, 2130)
    for end in ends(name):
        slow, at_once = (
            value(reform(name, end, 2030, per_year), FUND, 2130) - base
            for per_year in (float(slider.step), None)
        )
        assert slow * at_once >= 0
        assert abs(slow) <= abs(at_once)


def test_a_minimum_pension_from_2030_on_moves_the_pensions_by_its_share() -> None:
    """1500 francs instead of 1280 (level of 2027) from 2030 on: the pension of 2030 is 1305 ·
    1500/1280 = 1529.3 → 1530 francs, as if the reform had come with the ordinance of 2027."""
    column = "minimum_pension"
    base, late, early = rows({}), reform(column, 1500.0, 2030), reform(column, 1500.0, 2027)
    assert value(base, column, 2030) == 1305.0
    assert [value(late, column, year) for year in (2027, 2029, 2030)] == [1280.0, 1305.0, 1530.0]
    for year in (2030, 2040, 2070, 2130):
        assert value(late, column, year) == pytest.approx(value(early, column, year), abs=5.0)


# --------------------------------------------------------------------------------------
# Near and far support points, pairs of levers
# --------------------------------------------------------------------------------------


def developments() -> list[str]:
    return [
        name
        for name, p in offered().items()
        if p.continues is None and web_export.support_year(p, parameter_set()) is not None
    ]


@pytest.mark.parametrize("name", developments())
def test_near_and_far_support_points_at_the_ends(name: str) -> None:
    """A near point (2031 or the year before the horizon), the point at the horizon and the one in
    2130, each at both ends of its range: every run is possible."""
    horizon = parameter_set()[name].horizon
    later = parameter_set().continuation_of(name)
    assert horizon is not None
    last = ends(later.id) if later is not None and later.id in offered() else (None,)
    for near, (level, far, end) in product(
        (2031, horizon - 1), product(ends(name), ends(name), last)
    ):
        values: dict[str, Any] = {name: {"support": far, "near": {"year": near, "level": level}}}
        if end is not None:
            assert later is not None
            values[later.id] = {"support": end}
        rows(values)


def cards() -> list[str]:
    """The sliders with a card of their own on the website, in its order."""
    groups = read_yaml(paths.REPO_ROOT / "web" / "sliders.yaml")["groups"]
    return [name for group in groups for name in group["parameters"]]


TURNS = {
    ("total_fertility_rate", "birth_capital_amount", 1): "Each birth costs the AHV a payment.",
    ("total_fertility_rate", "solidarity_fund_amount", 1): "Each birth costs the AHV a payment.",
    ("emigration", "reference_age_men", 0): "Each person adds to a deficit when men draw at 60.",
    ("emigration", "real_wage_growth", 0): "Each person adds to a deficit when wages fall.",
    ("emigration", "inflation", 0): "Each person adds to a deficit when prices and wages fall.",
    ("pension_index_wage_weight", "real_wage_growth", 0): "Falling real wages hold pensions down.",
    (
        "emigration",
        "immigration",
        0,
    ): "Nobody follows those who leave, and the model pays them no more pensions abroad (A-1.9).",
}
"""(lever, other lever, its end: 0 lowest, 1 highest) -> why the lever turns its direction."""


@pytest.mark.parametrize(("one", "other"), list(combinations(cards(), 2)))
def test_two_levers_at_their_ends(one: str, other: str) -> None:
    """Every pair of cards at the four corners: the run is possible, and each lever moves the fund
    in its direction whatever end the other one stands on."""
    fund = np.full((2, 2), np.nan)
    for i, j in product((0, 1), (0, 1)):
        corner = settings({one: ends(one)[i], other: ends(other)[j]})
        fund[i, j] = value(rows(corner), FUND, YEAR)
    for lever, second, effect in (
        (one, other, fund[1] - fund[0]),
        (other, one, np.diff(fund)[:, 0]),
    ):
        for end in (0, 1):
            if np.isnan(effect[end]):
                continue
            sign = -direction(lever) if (lever, second, end) in TURNS else direction(lever)
            assert effect[end] * sign >= -1e-3, (lever, second, end)
