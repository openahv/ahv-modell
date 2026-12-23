"""Tests of the lever «contribution years for a full pension» (decision C-3.9)."""

from __future__ import annotations

from dataclasses import replace
from typing import Any

import numpy as np
import pytest

from ahv_model import web_export
from ahv_model.benefits.contribution_years import new_pension_factor, years_credited_earlier
from ahv_model.benefits.emigrants import (
    claim_of_an_emigrant,
    share_paid_at,
    years_more_to_contribute,
)
from ahv_model.labour.income import earlier_count_contributions
from ahv_model.model import load_inputs
from ahv_model.reference_age import reference_age_of_cohorts
from ahv_model.reference_age_effect import run_settings
from tests.helpers import load_script

SCRIPT = load_script("beitragsjahre")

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


def new_pension_ratio(values: dict[str, Any], year: int = 2070) -> list[float]:
    """New pension of men and women with the lever, divided by the one of the base case."""
    after, before = run_settings(values).yearly, run_settings({}).yearly
    names = ("new_pension_level_men", "new_pension_level_women")
    return [float(after[name][year] / before[name][year]) for name in names]


def parameter(name: str) -> float:
    return float(web_export.inputs().parameter_set[name].value or 0.0)


def test_a_lower_reference_age_with_45_years_leaves_two_years_missing() -> None:
    """At 64 a cohort can have 43 years, complete without a reform (Art. 29ter para. 1 AHVG).

    With 45 years for a full pension it lacks two, so who has no early years keeps 43/45 (C-3.9).
    """
    lower = {"reform": {"value": 64.0, "start": 2030}}
    age = {"reference_age_men": lower, "reference_age_women": lower}
    alone = run_settings(age).yearly
    both = run_settings({**age, **B_2030}).yearly
    expected = 1 - (1 - parameter("youth_years_fill_share")) * 2 / 45
    for name in ("new_pension_level_men", "new_pension_level_women"):
        assert both[name][2070] / alone[name][2070] == pytest.approx(expected, rel=1e-9), name


# ---- A: the years count a year earlier ----------------------------------------------------------


def test_the_credit_of_an_earlier_start_arrives_after_the_working_life() -> None:
    """A cohort with the reference age 65 was 20 forty-five years before the reform counts it."""
    years = np.arange(2025, 2131)
    earlier = np.where(years >= 2030, 1.0, 0.0)
    reference = np.full((len(years), 2), 65.0)
    credited = years_credited_earlier(earlier, reference, np.full(len(years), 21.0))
    assert credited[years == 2074].max() == 0.0
    assert credited[years == 2075].min() == 1.0


def test_the_earlier_year_belongs_to_a_cohort_whatever_its_reference_age() -> None:
    """Who turns 65 in 2075 was 20 in 2030 and has paid the earlier year. With the reference age 66 and 46
    years for the full pension nothing is missing then, one cohort before a year is. Until 23 December
    2026 the model looked 46 years back and gave the year to the next cohort only."""
    base = load_inputs("base")
    values = dict(base.values)
    values["full_pension_contribution_years"] = np.where(base.years >= 2030, 46.0, 44.0)
    values["contribution_years_earlier"] = np.where(base.years >= 2030, 1.0, 0.0)
    reference = np.full((len(base.years), 2, 66), 66.0)
    factor = new_pension_factor(replace(base, values=values), reference, 65)
    missing = (1 - base.at_start("youth_years_fill_share")) / 46
    assert factor[base.years == 2074] == pytest.approx(1 - missing)
    assert factor[base.years == 2075] == pytest.approx(1.0)


def test_only_the_non_employed_pay_and_only_the_minimum_contribution() -> None:
    """Employed persons pay from the age of 18 on already (Art. 3 AHVG): by hand, 1000 men and 1000 women of
    20 years, 70 percent of them in the labour force, 600 pay 435 francs: 0.261 million francs."""
    years, ages = 4, 25
    population = np.full((years, 2, ages), 1000.0)
    participation = np.full((years, 2, ages - 15), 70.0)
    counted = np.full(years, 21.0)
    index = np.array([1.0, 1.0, 1.0, 2.0])
    none = earlier_count_contributions(
        population, participation, 15, counted, np.zeros(years), 435.0, index
    )
    assert not none.any()
    some = earlier_count_contributions(
        population, participation, 15, counted, np.array([0.0, 0.0, 1.0, 0.5]), 435.0, index
    )
    assert some == pytest.approx([0.0, 0.0, 0.261, 0.261])


def test_variant_a_brings_almost_nothing_and_leaves_the_expenditure(
    base: dict[str, Any], variant_a: dict[str, Any]
) -> None:
    before, after = base["yearly"], variant_a["yearly"]
    assert after["contributions"][:5] == before["contributions"][:5]
    gain = after["contributions"][INDEX_2040] - before["contributions"][INDEX_2040]
    assert 10 < gain < 25  # million francs a year, at current prices
    assert gain / before["contributions"][INDEX_2040] < 0.0005
    assert after["expenditure"][INDEX_2070] == before["expenditure"][INDEX_2070]


# ---- B: 45 years for the full pension -----------------------------------------------------------


def test_the_share_with_early_years_is_the_one_of_the_script() -> None:
    """Full pensions (BSV) times labour force participation at 18 to 20 years (BFS)."""
    parts = SCRIPT.youth_fill_share()
    assert parts["full_switzerland"] == pytest.approx(0.806, abs=0.001)
    assert parts["youth_share"] == pytest.approx(0.752, abs=0.001)
    assert round(parts["share"], 2) == parameter("youth_years_fill_share")


def test_the_participation_of_the_young_is_stable_over_thirty_years() -> None:
    """The reason to use it for cohorts that were young before 1991."""
    highest = [max(rates.values()) for rates in SCRIPT.youth_rates().values()]
    assert len(highest) == 9
    assert min(highest) > 70 and max(highest) < 82


def test_variant_b_cuts_the_new_pension_by_a_forty_fifth_for_those_without_early_years(
    base: dict[str, Any], variant_b: dict[str, Any]
) -> None:
    before, after = base["yearly"], variant_b["yearly"]
    assert after["expenditure"][:5] == before["expenditure"][:5]
    assert after["contributions"] == before["contributions"]
    expected = 1 - (1 - parameter("youth_years_fill_share")) / 45
    assert new_pension_ratio(B_2030) == pytest.approx([expected, expected])
    cut_2040 = 1 - after["expenditure"][INDEX_2040] / before["expenditure"][INDEX_2040]
    cut_2070 = 1 - after["expenditure"][INDEX_2070] / before["expenditure"][INDEX_2070]
    assert 0.0 < cut_2040 < cut_2070 < 1 - expected
    assert variant_b["landmarks"]["fund_used_up_first"] > base["landmarks"]["fund_used_up_first"]


def test_without_early_years_variant_b_saves_the_whole_forty_fifth(
    base: dict[str, Any], variant_b: dict[str, Any]
) -> None:
    """The upper limit of the card: nobody fills the missing year."""
    upper = run({**B_2030, "youth_years_fill_share": 0.0})["yearly"]
    assert new_pension_ratio({**B_2030, "youth_years_fill_share": 0.0}) == pytest.approx(
        [44 / 45, 44 / 45]
    )
    assert upper["fund_ratio"][INDEX_2070] > variant_b["yearly"]["fund_ratio"][INDEX_2070] + 20
    all_filled = run({**B_2030, "youth_years_fill_share": 1.0})["yearly"]
    assert all_filled["fund_ratio"] == pytest.approx(base["yearly"]["fund_ratio"], rel=1e-12)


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
        "youth_years_fill_share": ratio,
    }
    assert run(values)["yearly"]["fund_ratio"]


def test_the_base_case_has_no_change_of_the_levers(base: dict[str, Any]) -> None:
    same = run({"full_pension_contribution_years": 44.0, "contribution_years_earlier": 0.0})
    assert same["yearly"] == base["yearly"]
    assert same["landmarks"] == base["landmarks"]


def test_a_migrant_misses_the_years_up_to_the_reference_age_of_the_cohort() -> None:
    """Who leaves at 35 misses 30 of the 41.8 years behind a mean pension, with the reference age 66
    31 of 42.8 and with 64 29 of 40.8 (Entscheid C-6.6). A full career is 44 years today and 45 with
    66. Until 23 December 2026 the model counted up to 65 in every run."""
    parameters = load_inputs("base")
    for more, missing in ((0, 30 / 41.8), (1, 31 / 42.8), (-1, 29 / 40.8)):
        kept = share_paid_at(parameters, 111, 65, more)
        assert 1 - kept[35] == pytest.approx(missing), more
        assert kept[64 + more] < 1 == kept[65 + more], more
    share = parameters.at_start("emigrant_claim_share")
    assert claim_of_an_emigrant(parameters, 111)[35] == pytest.approx(share * 14 / 44)
    assert claim_of_an_emigrant(parameters, 111, 1.0)[35] == pytest.approx(share * 14 / 45)


@pytest.mark.parametrize("age", [64, 66])
def test_a_cohort_has_its_longer_career_in_every_year(age: int) -> None:
    """Another reference age from 2030 on: Born in 1964 one is 65 in 2029 and keeps 65, born in 1965
    not. Who moves in 2026, before the law is in force, already counts the years of the new law."""
    years = load_inputs("base").years
    law = reference_age_of_cohorts(np.where(years >= 2030, float(age), 65.0), 111, 65.0)
    more = years_more_to_contribute(law[:, None, :], np.full_like(law, 65.0)[:, None, :], 65)[:, 0]
    for year in (2026, 2029, 2040):
        assert more[year - 2025, year - 1964] == 0, year
        assert more[year - 2025, year - 1965] == age - 65, year
        assert more[year - 2025, 35] == age - 65, year
