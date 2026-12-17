"""Tests of the lever «contribution years for a full pension» (decision C-3.9)."""

from __future__ import annotations

from typing import Any

import numpy as np
import pytest

from ahv_model import web_export
from ahv_model.benefits.contribution_years import years_credited_earlier
from ahv_model.labour.income import earlier_start_income

B_2030 = {"full_pension_contribution_years": {"reform": {"value": 45.0, "start": 2030}}}
A_2030 = {"contribution_years_earlier": {"reform": {"value": 1.0, "start": 2030}}}
AGE_66 = {
    "reference_age_men": {"reform": {"value": 66.0, "start": 2030}},
    "reference_age_women": {"reform": {"value": 66.0, "start": 2030}},
}
INDEX_2040, INDEX_2070 = 2040 - 2025, 2070 - 2025


def run(values: dict[str, Any]) -> dict[str, Any]:
    return web_export.calculate("base", values)


@pytest.fixture(scope="module")
def base() -> dict[str, Any]:
    return run({})


@pytest.fixture(scope="module")
def variant_a() -> dict[str, Any]:
    return run(A_2030)


@pytest.fixture(scope="module")
def variant_b() -> dict[str, Any]:
    return run(B_2030)


def test_the_credit_of_an_earlier_start_arrives_after_the_working_life() -> None:
    """A cohort with the reference age 65 was 17 forty-eight years before the reform counts it."""
    years = np.arange(2025, 2131)
    earlier = np.where(years >= 2030, 1.0, 0.0)
    reference = np.full((len(years), 2), 65.0)
    credited = years_credited_earlier(earlier, reference, np.full(len(years), 18.0))
    assert credited[years == 2077].max() == 0.0
    assert credited[years == 2078].min() == 1.0


def test_the_income_of_the_youngest_is_zero_without_a_reform_and_positive_with_one() -> None:
    years, ages = 4, 25
    income, volume = np.full((years, 2), 100.0), np.full((years, 2), 10.0)
    population = np.full((years, 2, ages), 1000.0)
    fte_rate = np.full((years, 2, ages - 15), 40.0)
    first = np.full(years, 18.0)
    none = earlier_start_income(
        income, volume, population, fte_rate, 15, first, np.zeros(years), 0.15
    )
    assert not none.any()
    one = earlier_start_income(
        income, volume, population, fte_rate, 15, first, np.array([0.0, 0.0, 1.0, 0.5]), 0.15
    )
    # earlier * ratio * income per FTE * persons * rate = 1 * 0.15 * 10 * 1000 * 0.4 = 600
    assert one[2] == pytest.approx([600.0, 600.0])
    assert one[3] == pytest.approx([300.0, 300.0])
    assert not one[:2].any()


def test_variant_a_brings_more_contributions_and_leaves_the_expenditure(
    base: dict[str, Any], variant_a: dict[str, Any]
) -> None:
    before, after = base["yearly"], variant_a["yearly"]
    assert after["contributions"][:5] == before["contributions"][:5]
    gain = after["contributions"][INDEX_2040] / before["contributions"][INDEX_2040] - 1
    assert 0.0005 < gain < 0.005
    assert after["expenditure"][INDEX_2070] == before["expenditure"][INDEX_2070]


def test_variant_b_lowers_the_new_pensions_by_at_most_one_forty_fifth(
    base: dict[str, Any], variant_b: dict[str, Any]
) -> None:
    before, after = base["yearly"], variant_b["yearly"]
    assert after["expenditure"][:5] == before["expenditure"][:5]
    assert after["contributions"] == before["contributions"]
    cut_2040 = 1 - after["expenditure"][INDEX_2040] / before["expenditure"][INDEX_2040]
    cut_2070 = 1 - after["expenditure"][INDEX_2070] / before["expenditure"][INDEX_2070]
    assert 0.0 < cut_2040 < cut_2070 < 1 / 45
    assert cut_2070 > 0.015
    assert variant_b["landmarks"]["fund_negative_first"] > base["landmarks"]["fund_negative_first"]


def test_variant_b_changes_nothing_at_the_reference_age_66() -> None:
    """With 66 a person without gaps has 45 years: the same numbers as the reference age alone."""
    alone = run(AGE_66)
    together = run({**AGE_66, **B_2030})
    assert together["yearly"] == alone["yearly"]


def test_both_variants_together_take_the_levers_of_each(
    base: dict[str, Any], variant_a: dict[str, Any], variant_b: dict[str, Any]
) -> None:
    both = run({**A_2030, **B_2030})["yearly"]
    assert both["contributions"] == variant_a["yearly"]["contributions"]
    assert both["fund_ratio"][INDEX_2070] > variant_b["yearly"]["fund_ratio"][INDEX_2070]
    assert both["fund_ratio"][INDEX_2070] > base["yearly"]["fund_ratio"][INDEX_2070]


@pytest.mark.parametrize("ratio", [0.0, 1.0])
def test_the_whole_range_of_the_levers_gives_a_result(ratio: float) -> None:
    """Both ends of every slider with a slow transition: no stop of the model."""
    values = {
        "full_pension_contribution_years": {
            "reform": {"value": 46.0, "start": 2030, "per_year": 0.25}
        },
        "contribution_years_earlier": {"reform": {"value": 1.0, "start": 2030, "per_year": 0.25}},
        "young_income_ratio": ratio,
    }
    assert run(values)["yearly"]["fund_ratio"]


def test_the_base_case_has_no_change_of_the_levers(base: dict[str, Any]) -> None:
    same = run({"full_pension_contribution_years": 44.0, "contribution_years_earlier": 0.0})
    assert same["yearly"] == base["yearly"]
    assert same["landmarks"] == base["landmarks"]
