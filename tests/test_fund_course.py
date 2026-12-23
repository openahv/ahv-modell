"""The fund course of the reference scenario after 2095 and the effect of the debt interest.

The method report (chapter «Unklarheiten und Streitpunkte»), the decision D-2.5 and the texts of the
website name these numbers; this test keeps them from drifting away from the model.
"""

from collections.abc import Mapping
from typing import Any

import pandas as pd
import pytest

from ahv_model import web_export
from ahv_model.model import run
from ahv_model.parameters import resolve

DEBT_INTEREST = "fund_debt_real_interest"
WEIGHT = "pension_index_wage_weight"


def fund_ratio(values: Mapping[str, Any]) -> pd.Series:
    data = web_export.inputs()
    scenario = web_export.slider_scenario(data.parameter_set, "base", values)
    resolved = resolve(data.parameter_set, scenario or "base", data.tables)
    return run(resolved).yearly["fund_ratio"]


def test_the_reference_fund_falls_to_minus_215_percent_and_recovers_in_part_by_2130() -> None:
    """Before the final check of December 2026 the fund fell to −152.5 percent (2096) and was back
    above zero in 2130; now it is still below zero at the end."""
    ratio = fund_ratio({})
    assert ratio.idxmin() == 2102
    assert ratio.min() == pytest.approx(-214.6, abs=0.5)
    assert ratio.loc[2130] == pytest.approx(-98.7, abs=1.0)


def test_a_higher_debt_interest_deepens_the_fall_and_delays_or_stops_the_recovery() -> None:
    one = fund_ratio({DEBT_INTEREST: 0.03})
    two = fund_ratio({DEBT_INTEREST: 0.04})
    assert one.idxmin() == 2126
    assert one.min() == pytest.approx(-399, abs=1.0)
    assert one.loc[2130] == pytest.approx(-396, abs=1.0)
    assert two.idxmin() == 2130  # no recovery up to the horizon
    assert two.loc[2130] == pytest.approx(-1020, abs=1.0)


def test_a_wage_weight_of_a_quarter_from_2030_lifts_the_fund_in_2070() -> None:
    values = {WEIGHT: {"reform": {"value": 0.25, "start": 2030}}}
    assert fund_ratio({}).loc[2070] == pytest.approx(-111.8, abs=0.5)
    assert fund_ratio(values).loc[2070] == pytest.approx(8.4, abs=0.5)


def test_the_solidarity_fund_names_the_year_it_stops_paying_the_el() -> None:
    """Only with a payout until the fund is empty (2113, as in docs/hebel-empfindlichkeit.md)."""
    assert web_export.calculate("base", {})["landmarks"]["solidarity_fund_empty_first"] is None
    lasting = web_export.calculate("base", {"solidarity_fund_amount": 5000})
    assert lasting["landmarks"]["solidarity_fund_empty_first"] is None
    values = {"solidarity_fund_amount": 5000, "solidarity_fund_lasting_payout": 0}
    result = web_export.calculate("base", values)
    assert result["landmarks"]["solidarity_fund_empty_first"] == 2113


def test_the_expenditure_grows_faster_in_a_year_with_a_pension_adjustment() -> None:
    """The figure names the reason of every step of the fund (texts ``grafik.stufe_…``): from 2027
    on the expenditure grows faster in a year in which the minimum pension rises than in the years
    without an adjustment next to it. 2026 grows most, by the 13th pension."""
    data = web_export.inputs()
    yearly = run(resolve(data.parameter_set, "base", data.tables)).yearly
    growth = yearly["expenditure"].pct_change()
    adjusted = yearly["minimum_pension"].diff() > 0
    assert growth.loc[2026] == growth.loc[2026:].max()
    assert list(adjusted.index[adjusted])[:3] == [2027, 2029, 2031]
    for year in range(2027, 2130):
        if adjusted.loc[year] and not adjusted.loc[year + 1]:
            assert growth.loc[year] > growth.loc[year + 1], year
        if not adjusted.loc[year] and adjusted.loc[year + 1]:
            assert growth.loc[year] < growth.loc[year + 1], year
