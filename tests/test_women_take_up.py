"""Widows in the pension statistics and easier early drawing of the women (Entscheid C-1.6)."""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pytest

from ahv_model import paths
from ahv_model.benefits.women_take_up import without_widows
from ahv_model.demography import WOMEN
from ahv_model.model import Results, load_inputs, run


@cache
def results(rule: float = 1.0) -> Results:
    parameters = load_inputs("base")
    switch = np.full(len(parameters.years), rule)
    return run(replace(parameters, values={**parameters.values, "women_take_up_rule": switch}))


def test_the_widows_move_from_the_ages_from_65_on_to_those_below() -> None:
    """969 317 pensions from 65 on hold 11 700 widows, so 957 617 are old-age pensions; below 65 it
    is 38 112 + 11 700 = 49 812. Number and sum of all old-age pensions of women stay."""
    before = load_inputs("base")
    after = without_widows(before)
    year = int(before.years[0])

    def above(name: str, of: object) -> float:
        return float(of.tables[name].at_year(year)[WOMEN].sum())  # pyright: ignore[reportAttributeAccessIssue]

    count, amount = "old_age_pensions_switzerland", "old_age_pension_sums_switzerland"
    assert above(count, before) == 969_317
    assert above(count, after) == pytest.approx(957_617)
    assert after.at_start("old_age_pensions_early_women") == pytest.approx(49_812)
    moved = above(amount, before) - above(amount, after)
    assert moved == pytest.approx(11_700 * 1.6683)
    early = "old_age_pension_sum_early_women"
    assert after.at_start(early) - before.at_start(early) == pytest.approx(moved)


def test_the_base_year_meets_the_statistics() -> None:
    """1 007 429 old-age pensions of women and their sum, 1 991 457 thousand francs a month."""
    benefits = results().benefits
    women = benefits.pensioners[0, WOMEN]
    assert women.sum() == pytest.approx(1_007_429)
    assert women[:65].sum() == pytest.approx(49_812)
    francs = (women * benefits.pension_level[0, WOMEN]).sum() * 1260
    assert francs == pytest.approx(1_991_457_060, rel=1e-6)


def test_quota_and_early_drawing_by_hand() -> None:
    """In the year of the reference age 0.9426 · 0.9115 / 0.9479 = 0.906. Women born 1966 (reference
    age 65) draw early at 62, 63 and 64 at 10 percent, those born 1970 only at 63 and 64 at 5.6.
    Between 8 percent in 2025 and 10 in 2028 the rate rises: born 1964, 8.67 percent at 62."""
    outcome = results()
    people = outcome.demography.population.population[:, WOMEN]
    rate = outcome.benefits.pensioners[:, WOMEN, :90] / people[:, :90]
    in_1964 = [rate[1964 + age - 2025, age] for age in (61, 62, 63, 64)]
    np.testing.assert_allclose(in_1964, [0.0, 0.26 / 3, 0.28 / 3, 0.1], atol=1e-12)
    in_1966 = [rate[1966 + age - 2025, age] for age in (61, 62, 63, 64)]
    np.testing.assert_allclose(in_1966, [0.0, 0.1, 0.1, 0.1], atol=1e-12)
    in_1970 = [rate[1970 + age - 2025, age] for age in (62, 63, 64)]
    np.testing.assert_allclose(in_1970, [0.0, 0.056, 0.056], atol=1e-12)
    profile = outcome.benefits.take_up_profile[WOMEN]
    assert profile[-outcome.benefits.first_offset] == pytest.approx(0.906, abs=0.001)


def test_nobody_draws_before_the_age_of_62() -> None:
    """Reference age 62 from 2030 on: the women born from 1961 to 1969 may draw early from 62 on, so
    nothing is left before it. At 63 one year is left and at 64 two."""
    base = load_inputs("base")
    for age, drawn in ((62.0, ()), (63.0, (62,)), (64.0, (62, 63))):
        path = np.where(base.years >= 2030, age, base["reference_age_women"])
        outcome = run(replace(base, values={**base.values, "reference_age_women": path}))
        people = outcome.demography.population.population[2030 - 2025, WOMEN]
        rate = outcome.benefits.pensioners[2030 - 2025, WOMEN, 60:65] / people[60:65]
        assert np.flatnonzero(rate[:2] > 0).size == 0, age
        for early in drawn:
            assert rate[early - 60] == pytest.approx(0.1), (age, early)
        assert rate[int(age) - 60] > 0.8, age


def test_the_easier_early_drawing_begins_with_the_law() -> None:
    """Back-calculation from 2015: until 2024 the women born from 1961 on draw early like the
    others (5.6 percent), from 2025 on more often."""
    outcome = run(load_inputs(paths.SCENARIOS_DIR / "rueckrechnung_2015.yaml"), "actual")
    people = outcome.demography.population.population[:, WOMEN]
    rate = outcome.benefits.pensioners[:, WOMEN, :90] / people[:, :90]
    assert rate[2023 - 2015, 62] == pytest.approx(0.056)
    assert rate[2024 - 2015, 63] == pytest.approx(0.056)
    assert rate[2025 - 2015, 63] == pytest.approx(0.08)


def test_more_is_paid_while_the_transition_lasts_and_less_afterwards() -> None:
    change = results().yearly["expenditure"] - results(0.0).yearly["expenditure"]
    assert (change.loc[2026:2031] > 0).all()
    assert (change.loc[2034:] < 0).all()
