"""Yearly amounts from the mean of two year ends (Entscheid C-5.8, @eq-jahresmittel)."""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.benefits.yearly_amounts import pensions_before_start
from ahv_model.docs_finance import december_alternative
from ahv_model.expenditure_growth import growth_causes
from ahv_model.hindcast import hindcast_inputs, load_plan
from ahv_model.labour import labour_before_start
from ahv_model.model import load_inputs, run
from ahv_model.numerics import mean_of_year_ends
from ahv_model.parameters import ResolvedParameters
from ahv_model.reference import ReferenceValueError
from ahv_model.year_before import population_before_start
from tests.helpers import load_script

BEFORE = {"amounts_from_two_year_ends": 0.0, "pension_calibration": 0.994592}
"""The rule before the decision: December times twelve, with its own factor."""


@cache
def inputs() -> ResolvedParameters:
    return load_inputs("base")


REFORMS: dict[str, dict[str, float]] = {
    "reference age 66": {"reference_age_men": 66.0, "reference_age_women": 66.0},
    "reference age 64": {"reference_age_men": 64.0, "reference_age_women": 64.0},
    "cap for all": {"couple_pension_cap_factor": 2.0},
    "cap for new pensions": {"couple_pension_cap_factor": 2.0, "couple_cap_new_pensions_only": 1.0},
    "children up to 18": {"child_pension_age_limit": 18.0},
}
"""Reforms that take effect in one step on 1 January 2030."""


@cache
def yearly(reform: str = "", old_rule: bool = False) -> pd.DataFrame:
    parameters = inputs()
    values = dict(parameters.values)
    if old_rule:
        values |= {name: np.full(len(parameters.years), value) for name, value in BEFORE.items()}
    for name, value in REFORMS.get(reform, {}).items():
        values[name] = np.where(parameters.years >= 2030, value, values[name])
    return run(replace(parameters, values=values)).yearly


def change(reform: str, old_rule: bool = False) -> pd.Series:
    """What the reform does to the expenditure, million francs."""
    return (
        yearly(reform, old_rule=old_rule)["expenditure"] - yearly(old_rule=old_rule)["expenditure"]
    )


def test_the_mean_takes_the_year_before_the_first_one() -> None:
    """100, 120 and 90 at the year ends, 80 before: the years count 90, 110 and 105."""
    stock = np.array([100.0, 120.0, 90.0])
    assert mean_of_year_ends(stock, np.array(80.0)).tolist() == [90.0, 110.0, 105.0]
    assert mean_of_year_ends(stock).tolist() == [50.0, 110.0, 105.0]


def test_the_factor_is_the_accounts_over_the_pensions_of_the_statistics() -> None:
    """52 092,06 Mio. booked less 6,01 Mio. of supplements that the model computes on its own, over
    12 times 1260 francs times the mean of the two stocks."""
    parameters = inputs()
    before = pensions_before_start(parameters)
    sums = parameters.tables["pension_sums_by_type"].at_year(2025).sum() * 1000 / 1260
    stock = (before.old_age.sum() + before.others.sum() + sums) / 2
    supplements = yearly()["transition_supplements"][2025]
    assert supplements == pytest.approx(6.01, abs=0.005)
    factor = (52_092.063 - supplements) * 1e6 / (12 * 1260 * stock)
    assert parameters.at_start("pension_calibration") == pytest.approx(factor, abs=1e-6)
    assert sums / (before.old_age.sum() + before.others.sum()) - 1 == pytest.approx(0.018, abs=5e-4)


def test_december_times_twelve_keeps_2025_as_booked_and_its_factor_follows_by_hand() -> None:
    """The report shows the count of the BSV next to the rule of the model. The statistics give
    50 012.6 Mio. francs a year in December 2024, with a minimum pension of 1225 francs, and 52 369.3
    in December 2025, with 1260. In minimum pensions the first stock is 0.98228 of the second, the
    mean of the two Decembers 0.99114 of the last one. Both rules meet the same accounts, so their
    factors stand in this ratio."""
    alternative = december_alternative(inputs())
    for column in ("ordinary_pensions", "expenditure", "contributions", "fund"):
        assert alternative[column][2025] == pytest.approx(yearly()[column][2025], abs=0.03), column
    assert alternative["fund_ratio"][2070] > yearly()["fund_ratio"][2070] + 10
    before_last = (50_012.557920 / 1225) / (52_369.285212 / 1260)
    assert before_last == pytest.approx(0.982284, abs=1e-6)
    of_the_mean = inputs().at_start("pension_calibration")
    assert BEFORE["pension_calibration"] == pytest.approx(
        of_the_mean * (1 + before_last) / 2, abs=1e-6
    )


def test_the_base_year_stays_on_the_accounts_and_the_widowers_come_closer() -> None:
    """The totals of 2025 are booked. The register pays the widowers 63 Mio. francs in 2025; their
    number grew by a third, December times twelve gives 68."""
    new, old = yearly(), yearly(old_rule=True)
    for column in ("expenditure", "contributions", "helplessness_allowances", "fund"):
        assert new[column][2025] == pytest.approx(old[column][2025], abs=0.03), column
    assert new["ordinary_pensions"][2025] == pytest.approx(52_092.063, abs=0.03)
    assert new["widower_pensions"][2025] == pytest.approx(62.7, abs=0.1)
    assert old["widower_pensions"][2025] == pytest.approx(68.3, abs=0.1)


@pytest.mark.parametrize("reform", ["reference age 66", "cap for new pensions"])
def test_what_grows_cohort_by_cohort_counts_half_in_the_first_year(reform: str) -> None:
    """A step to 66 on 1 January 2030: at the end of the year a whole cohort is missing, during the
    year half of it on average. The same holds for a rule that reaches only new pensions."""
    part = change(reform) / change(reform, old_rule=True)
    assert part[2030] == pytest.approx(0.51, abs=0.02)
    assert part[2036] == pytest.approx(1.0, abs=0.07)


@pytest.mark.parametrize("reform", ["cap for all", "children up to 18", "reference age 64"])
def test_what_reaches_current_pensions_counts_in_full_from_the_first_day(reform: str) -> None:
    """A higher cap for all couples and another age limit change the pensions in payment on
    1 January. At a lower reference age everybody who is 64 draws from that day on."""
    part = change(reform) / change(reform, old_rule=True)
    assert part.loc[2030:2035].to_numpy() == pytest.approx(1.0, abs=0.03)


def test_the_labour_volume_goes_back_with_the_measured_growth_of_the_full_time_jobs() -> None:
    """@eq-volumen-vorjahr by hand: 100.1945 / 1.001945 = 100 for the men, 200.2172 / 1.001086 = 200
    for the women."""
    before = labour_before_start(inputs(), np.array([100.1945, 200.2172]))
    np.testing.assert_allclose(before, [100.0, 200.0], rtol=1e-12)


@pytest.mark.parametrize("year", [2015, 2017, 2019, 2021, 2023, 2025])
def test_the_growth_of_every_start_year_comes_from_the_employment_statistics(year: int) -> None:
    """The parameters of the base case and of each back-calculation equal what
    ``scripts/erwerbsvolumen_vorjahr.py`` computes from the original file of the BFS."""
    script = load_script("erwerbsvolumen_vorjahr")
    file = "base" if year == 2025 else paths.SCENARIOS_DIR / f"rueckrechnung_{year}.yaml"
    parameters = load_inputs(file)
    assert int(parameters.years[0]) == year
    for sex, value in script.growth(script.ETS, year).items():
        assert parameters.at_start(f"labour_volume_growth_start_{sex}") == value, sex


def test_the_other_statistics_sees_one_percent_more_jobs_in_2025() -> None:
    """The alternative of the decision: 1.00 percent for the men and 1.11 percent for the women."""
    script = load_script("erwerbsvolumen_vorjahr")
    try:
        growth = script.growth(script.BESTA, 2025)
    except ReferenceValueError as error:
        pytest.skip(f"Originaldatei nicht auf diesem Rechner: {error}")
    assert growth == {"men": 0.009996, "women": 0.011113}


def test_the_working_pensioners_are_not_averaged_twice() -> None:
    """Their share of the year above the reference age counts the whole year (@eq-freibetrag)."""
    new, old = yearly()["pensioner_allowance_total"], yearly(old_rule=True)
    np.testing.assert_allclose(new, old["pensioner_allowance_total"], rtol=1e-12)


def test_the_mean_number_of_pensions_follows_the_same_rule_as_the_amount() -> None:
    """2025: 1 787 806 old-age pensions in Switzerland in December 2024, 1 818 158 a year later,
    on average 1 802 982. With the old rule the December counts."""
    columns = [f"old_age_pensioners_mean_switzerland_{sex}" for sex in ("men", "women")]
    new, old = (
        table[columns].loc[2025].to_numpy(dtype=float).sum()
        for table in (yearly(), yearly(old_rule=True))
    )
    assert new == pytest.approx((1_787_806 + 1_818_158) / 2)
    assert old == pytest.approx(1_818_158)


def test_a_reform_of_the_number_is_no_change_of_the_mean_pension() -> None:
    """A step to 66 on 1 January 2030 takes 1.4 billion francs of pensions away in 2030. The split
    puts them on the number of pensions; the mean pension moves by less than 0.1 billion."""
    causes, plain = growth_causes(yearly("reference age 66")), growth_causes(yearly())
    in_2030 = list(yearly().index).index(2030)
    assert causes["pensioners"][in_2030] - plain["pensioners"][in_2030] < -1300
    assert abs(causes["mean_pension"][in_2030] - plain["mean_pension"][in_2030]) < 100


def test_the_supplementary_benefits_follow_the_mean_number_of_the_year() -> None:
    """The base year stays on the accounts (3639.7 Mio. francs), and a step to 66 saves about half
    in its first year, like the pensions."""
    total = yearly()["el_ahv_total"]
    assert total[2025] == pytest.approx(3639.73, abs=0.01)
    saved = total - yearly("reference age 66")["el_ahv_total"]
    assert saved[2030] / saved[2031] == pytest.approx(0.5, abs=0.05)


FIRST_DAY = (
    "old_age_pensions_switzerland",
    "old_age_pensions_abroad",
    "contributions",
    "pensioner_allowance_total",
    "child_pensions",
    "widow_pensions",
)
"""What the people of a cohort bring or cost that reaches a lower reference age."""


@pytest.mark.parametrize("item", FIRST_DAY)
def test_a_lower_reference_age_reaches_every_item_on_the_first_day(item: str) -> None:
    """Reference age 64 from 2030: who gets the old-age pension on 1 January also gets the
    children's pension, loses the widow's pension and works less from that day on."""
    effect = yearly("reference age 64")[item] - yearly()[item]
    assert effect[2029] == 0
    assert effect[2030] / effect[2031] > 0.9


def test_the_year_before_belongs_to_the_population_of_the_start() -> None:
    """The comparison with the BSV starts from the scenario of the BFS (Entscheid D-4.2): at every
    age the end of 2024 stands to the statistics as the start to the observed end of 2025."""
    parameters = inputs()
    observed = parameters.tables["population_observed"].at_year(2025)
    counted = parameters.tables["population_before_start"].at_year(2024)
    start = 0.99 * observed
    np.testing.assert_allclose(population_before_start(parameters, start), 0.99 * counted)


def test_the_open_class_of_the_oldest_is_counted_once() -> None:
    """An earlier version counts the oldest by single age, the statistics «99 and more» as one."""
    plan = load_plan()
    parameters = hindcast_inputs(plan.runs[0], plan, "later")
    observed = parameters.tables["population_observed"].at_year(2015)
    counted = parameters.tables["population_before_start"].at_year(2014)
    assert observed.shape[1] > counted.shape[1]
    before = population_before_start(parameters, observed)
    np.testing.assert_allclose(before[:, 99:].sum(axis=1), counted[:, 99])
