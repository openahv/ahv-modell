"""Back-calculation 2015–2025, rolling back-calculation and reconciliation of the fund: numbers.

Every pinned number was computed by the code; the comment says what it is and, where it follows
from cells of the operating account, how. Shares are fractions (0.01 is one percent), amounts
million francs at current prices. The tolerance of a pinned number is 1e-6.
"""

from __future__ import annotations

from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model.back_calculation import (
    ACCOUNTS_FILE,
    HORIZONS,
    NEW_ACCOUNTING,
    NEW_ACCOUNTING_2024,
    OLD_ACCOUNTING,
    ROLLING_QUANTITIES,
    accounting_break,
    accounting_of,
    accounts,
    back_calculation_inputs,
    casino_levy_left_out,
    compare_back_calculation,
    error_by_horizon,
    observed_structural_factor,
    residuals_without_calibration,
    rolling_back_calculation,
)
from ahv_model.finance_comparison import (
    CAUSES,
    FUND_GAP_PARTS,
    cumulated_fund_gap,
    explain_fund_gap_by_cause,
    explain_fund_gap_with_bsv,
)
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters
from ahv_model.validation import BSV_CURRENT_PRICES, START_FOR_BSV, bsv_table, tolerance_of

PIN = 1e-6
"""Tolerance of the pinned numbers."""

# --------------------------------------------------------------------------------------------
# The operating accounts: which accounting each year takes
# --------------------------------------------------------------------------------------------


@cache
def _cells() -> pd.DataFrame:
    """The reference file read again, with plain pandas, at current prices."""
    table = pd.read_csv(ACCOUNTS_FILE)
    return table[table["price_basis"] == "laufende Preise"]


def cell(quantity: str, accounting: str, year: int) -> float:
    """One cell of the reference file: an item, an accounting and a year."""
    cells = _cells()
    rows = cells[
        (cells["quantity"] == quantity)
        & (cells["accounting"] == accounting)
        & (cells["year"] == year)
    ]
    assert len(rows) == 1, (quantity, accounting, year)
    return float(rows["value"].iloc[0])


ACCOUNTING_BY_YEAR = {
    **dict.fromkeys(range(2015, 2024), "bis 2024"),
    2024: "ab 2025 (angepasst)",
    2025: "ab 2025",
}
"""The accounting of each year as the reference file names it: written out, not taken from code."""


def test_accounting_names_are_those_of_the_reference_file() -> None:
    assert OLD_ACCOUNTING == "bis 2024"
    assert NEW_ACCOUNTING_2024 == "ab 2025 (angepasst)"
    assert NEW_ACCOUNTING == "ab 2025"
    assert set(_cells()["accounting"]) == set(ACCOUNTING_BY_YEAR.values())


@pytest.mark.parametrize(("year", "accounting"), sorted(ACCOUNTING_BY_YEAR.items()))
def test_every_year_takes_its_accounting(year: int, accounting: str) -> None:
    assert accounting_of(year) == accounting


def test_accounts_hold_every_year_from_its_accounting() -> None:
    table = accounts()
    assert list(table.index) == list(range(2015, 2026))
    for year, accounting in ACCOUNTING_BY_YEAR.items():
        for item in ("contributions", "federal_contribution", "vat", "expenditure"):
            assert table.loc[year, item] == pytest.approx(cell(item, accounting, year), abs=1e-9)


def test_2024_is_the_adjusted_new_accounting_not_the_old_one() -> None:
    # contributions 2024: old accounting 38 669,479 (cell CB4), adjusted new one 38 797,306
    assert accounts().loc[2024, "contributions"] == pytest.approx(38797.30645233, abs=1e-6)
    assert cell("contributions", "bis 2024", 2024) == pytest.approx(38669.47927133, abs=1e-6)


def test_ordinary_pensions_are_net_of_the_repayment_claims_in_the_old_accounting() -> None:
    table = accounts()
    # 2016, old accounting, by hand: pensions 42 014,15213658 (cell BT26) plus the claims, which
    # the old accounting books as an item of their own, -496,75677355 (cell BT31)
    assert cell("ordinary_pensions", "bis 2024", 2016) == pytest.approx(42014.15213658, abs=1e-6)
    assert cell("repayment_claims", "bis 2024", 2016) == pytest.approx(-496.75677355, abs=1e-6)
    assert table.loc[2016, "ordinary_pensions"] == pytest.approx(
        42014.15213658 - 496.75677355, abs=1e-6
    )
    assert table.loc[2016, "ordinary_pensions"] == pytest.approx(41517.39536303, abs=1e-6)
    for year in range(2015, 2024):
        net = cell("ordinary_pensions", "bis 2024", year) + cell(
            "repayment_claims", "bis 2024", year
        )
        assert table.loc[year, "ordinary_pensions"] == pytest.approx(net, abs=1e-9)


def test_the_new_accounting_has_the_claims_inside_the_pensions() -> None:
    table = accounts()
    # 2024 (adjusted) and 2025: the cell of the pensions as it stands, the claims (3,0 and 3,4
    # million francs) are not added again
    assert table.loc[2024, "ordinary_pensions"] == pytest.approx(49766.80300177, abs=1e-6)
    assert table.loc[2025, "ordinary_pensions"] == pytest.approx(52092.06309129, abs=1e-6)
    assert cell("repayment_claims", "ab 2025", 2025) == pytest.approx(3.39840529, abs=1e-6)


def test_the_old_accounting_of_2024_is_net_when_asked_for() -> None:
    old = accounts({2024: OLD_ACCOUNTING})
    # 2024, old accounting: 50 349,308285 (cell CB26) - 597,3194177 (cell CB31)
    assert old.loc[2024, "ordinary_pensions"] == pytest.approx(49751.9888673, abs=1e-6)


def test_the_investment_result_is_the_capital_income_plus_the_change_in_capital_value() -> None:
    # 2016 by hand: 621,490039 + 583,474842
    assert accounts().loc[2016, "investment_result"] == pytest.approx(1204.964881, abs=1e-6)


# --------------------------------------------------------------------------------------------
# The break 2024
# --------------------------------------------------------------------------------------------


def test_break_2024_by_item() -> None:
    broken = accounting_break()
    # new (adjusted) over old accounting minus one, 2024; the cells are in the reference file:
    # contributions 38 797,30645233 / 38 669,47927133
    assert broken["contributions"] == pytest.approx(0.003305635, abs=PIN)
    # ordinary pensions net: 49 766,80300177 / (50 349,308285 - 597,3194177)
    assert broken["ordinary_pensions"] == pytest.approx(0.000297760, abs=PIN)
    # Bund and VAT: the same cells in both accountings (10 290,08745187 and 4 396,9957819)
    assert broken["federal_contribution"] == pytest.approx(0.0, abs=PIN)
    assert broken["vat"] == pytest.approx(0.0, abs=PIN)
    # expenditure: 50 917,55039648 / 50 941,02698945
    assert broken["expenditure"] == pytest.approx(-0.000460858, abs=PIN)
    # revenue without capital income: 53 846,51052393 / 53 718,68334293
    assert broken["revenue_excl_capital_income"] == pytest.approx(0.002379567, abs=PIN)


def test_break_2024_follows_from_the_cells() -> None:
    assert accounting_break()["contributions"] == pytest.approx(
        38797.30645233 / 38669.47927133 - 1, abs=1e-9
    )
    assert accounting_break()["ordinary_pensions"] == pytest.approx(
        49766.80300177 / (50349.308285 - 597.3194177) - 1, abs=1e-9
    )
    assert list(accounting_break().index) == [
        "contributions",
        "ordinary_pensions",
        "federal_contribution",
        "vat",
        "expenditure",
        "revenue_excl_capital_income",
    ]


# --------------------------------------------------------------------------------------------
# The back-calculation from 2015 against the accounts
# --------------------------------------------------------------------------------------------


@cache
def _comparison() -> pd.DataFrame:
    return compare_back_calculation(back_calculation_inputs())


def _row(quantity: str, year: int) -> pd.Series:
    comparison = _comparison()
    rows = comparison[(comparison["quantity"] == quantity) & (comparison["year"] == year)]
    assert len(rows) == 1
    return rows.iloc[0]


def test_comparison_has_every_item_in_every_year_2016_to_2025() -> None:
    comparison = _comparison()
    assert len(comparison) == 6 * 10
    assert sorted(comparison["year"].unique()) == list(range(2016, 2026))
    assert set(comparison["quantity"]) == {
        "contributions",
        "ordinary_pensions",
        "federal_contribution",
        "vat_revenue",
        "expenditure",
        "revenue_excl_capital_income",
    }


@pytest.mark.parametrize(
    ("quantity", "year", "deviation"),
    [
        # model over accounts minus one
        ("expenditure", 2016, -0.003744507),
        ("expenditure", 2021, -0.003890688),
        ("expenditure", 2024, -0.001107280),
        ("expenditure", 2025, -0.002661009),
        ("revenue_excl_capital_income", 2016, 0.003122252),
        ("revenue_excl_capital_income", 2021, -0.012022022),
        ("revenue_excl_capital_income", 2024, -0.013316152),
        ("revenue_excl_capital_income", 2025, 0.002576644),
    ],
)
def test_deviation_of_the_back_calculation(quantity: str, year: int, deviation: float) -> None:
    row = _row(quantity, year)
    assert row["deviation"] == pytest.approx(deviation, abs=PIN)
    assert row["deviation"] == pytest.approx(row["model"] / row["actual"] - 1, abs=1e-12)


@pytest.mark.parametrize(
    ("quantity", "year", "booked"),
    [
        # the accounts the model is compared with, cells of the reference file
        ("expenditure", 2016, 42530.20154556),
        ("expenditure", 2024, 50917.55039648),  # adjusted new accounting
        ("expenditure", 2025, 53334.92478385),
        ("revenue_excl_capital_income", 2021, 47907.01786564),
        ("revenue_excl_capital_income", 2024, 53846.51052393),  # adjusted new accounting
    ],
)
def test_the_accounts_of_the_comparison(quantity: str, year: int, booked: float) -> None:
    assert _row(quantity, year)["actual"] == pytest.approx(booked, abs=1e-6)


def test_the_two_items_with_a_tolerance_have_a_verdict() -> None:
    comparison = _comparison()
    for quantity in ("expenditure", "revenue_excl_capital_income"):
        tolerance = tolerance_of(f"back_calculation_{quantity}")
        lines = comparison[comparison["quantity"] == quantity]
        assert (lines["limit"] == tolerance.limit).all()
        assert tolerance.limit == pytest.approx(0.01)
        assert not lines["within"].isna().any()
        assert list(lines["within"]) == list(lines["deviation"].abs() <= tolerance.limit)


def test_expenditure_is_within_the_tolerance_in_every_year() -> None:
    lines = _comparison()
    lines = lines[lines["quantity"] == "expenditure"]
    assert lines["within"].all()
    assert len(lines) == 10


def test_revenue_misses_the_tolerance_in_2021_to_2024() -> None:
    lines = _comparison()
    lines = lines[lines["quantity"] == "revenue_excl_capital_income"]
    missed = lines.loc[~lines["within"].astype(bool), "year"]
    assert list(missed) == [2021, 2022, 2023, 2024]


@pytest.mark.parametrize(
    "quantity", ["contributions", "ordinary_pensions", "federal_contribution", "vat_revenue"]
)
def test_items_without_a_tolerance_have_no_verdict(quantity: str) -> None:
    lines = _comparison()
    lines = lines[lines["quantity"] == quantity]
    assert lines["within"].isna().all()
    assert lines["limit"].isna().all()
    assert lines["deviation"].notna().all()


# --------------------------------------------------------------------------------------------
# The rolling back-calculation
# --------------------------------------------------------------------------------------------

BASE_YEARS = [2015, 2017, 2019, 2021, 2023]
LAST_YEAR = 2025


@cache
def _rolling() -> pd.DataFrame:
    return rolling_back_calculation()


def test_target_year_is_base_year_plus_horizon() -> None:
    rolling = _rolling()
    assert (rolling["year"] == rolling["start_year"] + rolling["horizon"]).all()
    assert (rolling["horizon"] >= 1).all()


def test_base_years_are_the_odd_years_2015_to_2023() -> None:
    assert sorted(_rolling()["start_year"].unique()) == BASE_YEARS


def test_every_run_ends_in_2025_and_no_target_year_lies_after_it() -> None:
    rolling = _rolling()
    assert rolling["year"].max() == LAST_YEAR
    for start in BASE_YEARS:
        years = sorted(rolling[rolling["start_year"] == start]["year"].unique())
        assert years == list(range(start + 1, LAST_YEAR + 1))


def test_rolling_has_thirty_target_years_per_item() -> None:
    rolling = _rolling()
    assert len(rolling) == 6 * 30
    for quantity, lines in rolling.groupby("quantity"):
        # 10 + 8 + 6 + 4 + 2 target years of the five runs
        assert lines.groupby("start_year").size().to_dict() == {
            2015: 10,
            2017: 8,
            2019: 6,
            2021: 4,
            2023: 2,
        }, quantity


def test_the_run_from_2015_is_the_back_calculation() -> None:
    rolling = _rolling()
    first = rolling[rolling["start_year"] == 2015].drop(columns=["start_year", "horizon"])
    pd.testing.assert_frame_equal(
        first.reset_index(drop=True), _comparison().reset_index(drop=True), check_dtype=False
    )


def test_horizons_of_the_error_statistics() -> None:
    assert HORIZONS == (1, 3, 5, 10)
    errors = error_by_horizon(_rolling())
    assert set(errors["quantity"]) == set(ROLLING_QUANTITIES)
    for quantity in ROLLING_QUANTITIES:
        lines = errors[errors["quantity"] == quantity]
        assert list(lines["horizon"]) == [1, 3, 5, 10]
        # horizon 1 is reached by 5 runs, 3 by 4, 5 by 3 and 10 only by the run from 2015
        assert list(lines["runs"]) == [5, 4, 3, 1]


@pytest.mark.parametrize(
    ("quantity", "horizon", "mean", "largest", "largest_start"),
    [
        ("expenditure", 1, -0.000777560, -0.003744507, 2015),
        ("expenditure", 3, -0.000375120, -0.005992644, 2015),
        ("expenditure", 5, 0.000104457, -0.005806446, 2015),
        ("expenditure", 10, -0.002661009, -0.002661009, 2015),
        ("revenue_excl_capital_income", 1, -0.002785290, -0.010155272, 2021),
        ("revenue_excl_capital_income", 3, -0.006678939, -0.024080650, 2019),
        ("revenue_excl_capital_income", 5, -0.014270398, -0.028550571, 2017),
        ("revenue_excl_capital_income", 10, 0.002576644, 0.002576644, 2015),
        ("contributions", 1, -0.003290997, -0.013016388, 2021),
        ("contributions", 3, -0.009626351, -0.035375049, 2019),
        ("contributions", 5, -0.021258130, -0.042600893, 2017),
        ("contributions", 10, -0.001512931, -0.001512931, 2015),
    ],
)
def test_error_by_horizon(
    quantity: str, horizon: int, mean: float, largest: float, largest_start: int
) -> None:
    errors = error_by_horizon(_rolling())
    line = errors[(errors["quantity"] == quantity) & (errors["horizon"] == horizon)].iloc[0]
    # mean: signed mean of the errors of the runs that reach the horizon; largest: the error with
    # the largest absolute value, and the base year of its run
    assert line["mean"] == pytest.approx(mean, abs=PIN)
    assert line["largest"] == pytest.approx(largest, abs=PIN)
    assert line["largest_start"] == largest_start


def test_error_by_horizon_of_made_up_runs() -> None:
    rolling = pd.DataFrame(
        {
            "quantity": "expenditure",
            "start_year": [2015, 2017, 2019, 2015],
            "horizon": [1, 1, 1, 3],
            "deviation": [0.01, -0.03, 0.02, 0.05],
        }
    )
    errors = error_by_horizon(rolling)
    one = errors[errors["horizon"] == 1].iloc[0]
    assert one["runs"] == 3
    assert one["mean"] == pytest.approx(0.0, abs=1e-12)
    assert one["mean_absolute"] == pytest.approx(0.02, abs=1e-12)
    assert one["largest"] == pytest.approx(-0.03, abs=1e-12)
    assert one["largest_start"] == 2017
    three = errors[errors["horizon"] == 3].iloc[0]
    assert three["runs"] == 1
    assert three["largest_start"] == 2015
    assert list(errors["horizon"]) == [1, 3]  # horizons 5 and 10 have no run


def test_contribution_error_by_target_year_over_the_base_years() -> None:
    rolling = _rolling()
    contributions = rolling[rolling["quantity"] == "contributions"]
    by_year = contributions.groupby("year")["deviation"].mean()
    expected = {  # mean over the runs that reach the year, model over accounts minus one
        2016: 0.004406940,
        2017: 0.010853724,
        2018: 0.001773999,
        2019: -0.003183446,
        2020: -0.001431220,
        2021: -0.025063437,
        2022: -0.030354538,
        2023: -0.020063207,
        2024: -0.016933608,
        2025: 0.001988952,
    }
    for year, value in expected.items():
        assert by_year[year] == pytest.approx(value, abs=PIN)


# --------------------------------------------------------------------------------------------
# The reconciliation of the fund with the BSV
# --------------------------------------------------------------------------------------------


@cache
def _inputs() -> ResolvedParameters:
    return load_inputs("base")


@cache
def _parts() -> pd.DataFrame:
    return explain_fund_gap_with_bsv(_inputs())


@cache
def _gap_2025() -> float:
    """The gap of the fund at the end of 2025: model start value minus the table of the BSV."""
    fund = run(_inputs(), START_FOR_BSV).yearly.loc[2025, "fund"]
    return float(fund - bsv_table("fund", _inputs().official_scenario, BSV_CURRENT_PRICES)[2025])


def test_gap_of_the_fund_at_the_end_of_2025() -> None:
    # model: start value 60 359,46741193 (operating account 2025); BSV: 60 359 (rounded table)
    assert _gap_2025() == pytest.approx(0.46741193, abs=PIN)


def test_the_years_of_the_reconciliation_are_2026_to_2040() -> None:
    parts = _parts()
    assert list(parts.index) == list(range(2026, 2041))
    assert list(parts.columns) == [*FUND_GAP_PARTS, "fund_gap", "bsv_expenditure"]


def test_parts_of_a_year_add_up_to_the_change_of_the_gap() -> None:
    parts = _parts()
    gap = parts["fund_gap"]
    previous = pd.Series([0.0, *gap.iloc[:-1]], index=gap.index)  # 2026 starts from no gap
    change = gap - previous
    assert parts[list(FUND_GAP_PARTS)].sum(axis=1).to_numpy() == pytest.approx(
        change.to_numpy(), abs=1e-8
    )
    # without the rest line of the rounding the parts miss the change in 2026 by 2 million less
    # the gap of 2025 (the BSV rounds its fund of 2025 to 60 359)
    without_rounding = parts[[p for p in FUND_GAP_PARTS if p != "bsv_rounding"]].sum(axis=1)
    assert (change - without_rounding).loc[2026] == pytest.approx(-2.0 + _gap_2025(), abs=PIN)


def test_sums_since_2026_add_up_to_the_gap() -> None:
    parts = _parts()
    summed = parts[list(FUND_GAP_PARTS)].cumsum().sum(axis=1)
    assert summed.to_numpy() == pytest.approx(parts["fund_gap"].to_numpy(), abs=1e-8)


def test_rest_line_of_the_rounding_of_the_bsv_by_year() -> None:
    # million francs: the BSV rounds to 1 million francs, from 2036 on to 100 million francs
    # 2026 also holds the gap of 2025 (0,46741193 million francs)
    expected = [-2 + 0.46741193, 0, -2, 1, 0, 1, 1, 0, 0, 0, 34, 100, 100, 0, 0]
    assert _parts()["bsv_rounding"].to_numpy() == pytest.approx(expected, abs=PIN)


def test_parts_of_2040() -> None:
    row = _parts().loc[2040].to_dict()
    # million francs, model minus BSV (expenditure with the sign it has in the fund)
    assert row["contributions"] == pytest.approx(734.075446742, abs=PIN)
    assert row["federal_contribution"] == pytest.approx(112.661832093, abs=PIN)
    assert row["vat_revenue"] == pytest.approx(-39.474633247, abs=PIN)
    assert row["other_revenue"] == pytest.approx(-43.617821340, abs=PIN)
    assert row["expenditure"] == pytest.approx(-501.296198480, abs=PIN)
    assert row["interest_on_gap"] == pytest.approx(354.657656474, abs=PIN)
    assert row["investment_rest"] == pytest.approx(37.207031197, abs=PIN)
    assert row["bsv_rounding"] == pytest.approx(0.0, abs=PIN)
    assert row["fund_gap"] == pytest.approx(12216.670009620, abs=PIN)
    assert row["bsv_expenditure"] == pytest.approx(85700.0, abs=PIN)


def test_cumulated_gap_in_percent_of_the_expenditure_of_2040() -> None:
    row = cumulated_fund_gap(_parts()).loc[2040].to_dict()
    # the lines summed since 2026, in percent of the expenditure of the BSV in 2040 (85 700)
    assert row["contributions"] == pytest.approx(8.265094925, abs=PIN)
    assert row["federal_contribution"] == pytest.approx(-0.930349938, abs=PIN)
    assert row["vat_revenue"] == pytest.approx(0.016993851, abs=PIN)
    assert row["other_revenue"] == pytest.approx(-0.426216243, abs=PIN)
    assert row["expenditure"] == pytest.approx(4.306005853, abs=PIN)
    assert row["interest_on_gap"] == pytest.approx(2.774266488, abs=PIN)
    assert row["investment_rest"] == pytest.approx(-0.023061449, abs=PIN)
    # the rest line of the rounding of the BSV, summed over 2026–2040
    assert row["bsv_rounding"] == pytest.approx(0.271878646 + 0.000545395, abs=PIN)
    # the gap of the fund in 2040: +14,26 percent of a year's expenditure
    assert row["fund_gap"] == pytest.approx(14.255157537, abs=PIN)


def test_cumulated_gap_of_2026() -> None:
    row = cumulated_fund_gap(_parts()).loc[2026].to_dict()
    # (-2 + 0,46741193) of 58 478 million
    assert row["bsv_rounding"] == pytest.approx(-0.003420090 + 0.000799295, abs=PIN)
    assert row["fund_gap"] == pytest.approx(0.249339119, abs=PIN)  # 145,81 of 58 478 million


def test_cumulated_lines_add_up_to_the_gap() -> None:
    parts = _parts()
    cumulated = cumulated_fund_gap(parts)
    lines = cumulated[list(FUND_GAP_PARTS)].sum(axis=1)
    assert lines.to_numpy() == pytest.approx(cumulated["fund_gap"].to_numpy(), abs=1e-9)
    # the gap of 2025 in the rounding line: 0,0008 percent of the expenditure in 2026
    share_of_2025 = _gap_2025() / parts["bsv_expenditure"] * 100
    assert share_of_2025.loc[2026] == pytest.approx(0.000799295, abs=PIN)


@cache
def _causes() -> pd.DataFrame:
    return explain_fund_gap_by_cause(_inputs())


def test_causes_have_one_column_each_and_the_gap() -> None:
    causes = _causes()
    assert list(causes.columns) == [*CAUSES, "fund_gap"]
    assert list(causes.index) == list(range(2026, 2041))


def test_causes_add_up_to_the_gap_of_the_fund() -> None:
    parts = _parts()
    causes = _causes()
    assert list(causes.index) == list(parts.index)
    summed = causes[list(CAUSES)].sum(axis=1)
    assert summed.to_numpy() == pytest.approx(causes["fund_gap"].to_numpy(), abs=1e-9)


def test_causes_agree_with_the_lines_of_the_cumulated_gap() -> None:
    parts = _parts()
    cumulated = cumulated_fund_gap(parts)
    causes = _causes()
    assert causes["fund_gap"].to_numpy() == pytest.approx(
        cumulated["fund_gap"].to_numpy(), abs=1e-12
    )
    assert causes["federal_contribution"].to_numpy() == pytest.approx(
        cumulated["federal_contribution"].to_numpy(), abs=1e-9
    )
    other = cumulated["vat_revenue"] + cumulated["other_revenue"]
    assert causes["vat_and_other"].to_numpy() == pytest.approx(other.to_numpy(), abs=1e-9)
    contributions = causes[
        ["contributions_volume", "contributions_bsv", "contributions_other"]
    ].sum(axis=1)
    assert contributions.to_numpy() == pytest.approx(
        cumulated["contributions"].to_numpy(), abs=1e-9
    )
    expenditure = causes[["thirteenth_pension", "expenditure_other"]].sum(axis=1)
    assert expenditure.to_numpy() == pytest.approx(cumulated["expenditure"].to_numpy(), abs=1e-9)
    rest = cumulated[["interest_on_gap", "investment_rest", "bsv_rounding"]].sum(axis=1)
    assert causes["interest_and_rest"].to_numpy() == pytest.approx(rest.to_numpy(), abs=1e-9)


def test_causes_of_2040() -> None:
    row = _causes().loc[2040].to_dict()
    # percent of the expenditure of the BSV in 2040, summed since 2026
    assert row["contributions_volume"] == pytest.approx(4.719771670, abs=PIN)
    assert row["contributions_bsv"] == pytest.approx(4.986052401, abs=PIN)
    assert row["contributions_other"] == pytest.approx(-1.440729146, abs=PIN)
    assert row["thirteenth_pension"] == pytest.approx(0.789007248, abs=PIN)
    assert row["expenditure_other"] == pytest.approx(3.516998605, abs=PIN)
    assert row["federal_contribution"] == pytest.approx(-0.930349938, abs=PIN)
    assert row["vat_and_other"] == pytest.approx(-0.409222392, abs=PIN)
    assert row["interest_and_rest"] == pytest.approx(3.023629090, abs=PIN)
    assert row["fund_gap"] == pytest.approx(14.255157537, abs=PIN)


def test_causes_with_the_observed_start() -> None:
    """With the observed population as start the causes add up to the gap too; the gap in 2040
    is 12.77 percent of the expenditure of the BSV, 1.48 points less than with the start of the
    BFS scenario (the column «Startbestand» of the table)."""
    observed = explain_fund_gap_by_cause(_inputs(), "observed")
    summed = observed[list(CAUSES)].sum(axis=1)
    assert summed.to_numpy() == pytest.approx(observed["fund_gap"].to_numpy(), abs=1e-9)
    gap = float(observed["fund_gap"].to_dict()[2040])
    assert gap == pytest.approx(12.773, abs=5e-4)
    assert gap - float(_causes()["fund_gap"].to_dict()[2040]) == pytest.approx(-1.482, abs=5e-4)


RESIDUALS = {
    2016: {
        "contributions": 0.9503,
        "ordinary_pensions": 0.1563,
        "expenditure": 0.1524,
        "federal_contribution": 0.1524,
        "vat_revenue": 1.2360,
        "investment_result": -1.6447,
    },
    2025: {
        "contributions": 0.3553,
        "ordinary_pensions": 0.1473,
        "expenditure": 0.2610,
        "federal_contribution": 0.2610,
        "vat_revenue": 6.5504,
        "investment_result": -3.0355,
    },
    2026: {
        "contributions": 0.7696,
        "expenditure": 0.3585,
        "federal_contribution": 0.3632,
        "vat_revenue": -0.0440,
        "investment_result": -0.0502,
    },
    2040: {
        "contributions": 1.7927,
        "expenditure": 1.1145,
        "federal_contribution": 1.1812,
        "vat_revenue": -0.5639,
        "investment_result": 0.4212,
    },
}
"""Deviations without the calibration factors, in percent: the back-calculation from 2015
against the accounts (2016, 2025), the projection against the BSV (2026, 2040)."""


def test_residuals_without_calibration() -> None:
    table = residuals_without_calibration(back_calculation_inputs(), _inputs()) * 100
    assert list(table.index) == list(range(2016, 2041))
    for year, row in RESIDUALS.items():
        values = table.loc[year].to_dict()
        for column, expected in row.items():
            assert float(values[column]) == pytest.approx(expected, abs=5e-4), (year, column)
    # the BSV publishes no ordinary pensions: no reference from 2026 on
    assert table.loc[2026:, "ordinary_pensions"].isna().all()


def test_causes_of_2026() -> None:
    row = _causes().loc[2026].to_dict()
    assert row["contributions_volume"] == pytest.approx(0.155676415, abs=PIN)
    assert row["contributions_bsv"] == pytest.approx(0.054224579, abs=PIN)
    assert row["contributions_other"] == pytest.approx(-0.030719531, abs=PIN)
    assert row["thirteenth_pension"] == pytest.approx(0.017430311, abs=PIN)
    assert row["expenditure_other"] == pytest.approx(0.152993326, abs=PIN)
    assert row["federal_contribution"] == pytest.approx(-0.033474790, abs=PIN)
    assert row["vat_and_other"] == pytest.approx(-0.014959890, abs=PIN)
    assert row["interest_and_rest"] == pytest.approx(-0.051831300, abs=PIN)
    assert row["fund_gap"] == pytest.approx(0.249339119, abs=PIN)


def test_the_gap_of_2040_is_the_one_the_tolerance_is_measured_on() -> None:
    assert tolerance_of("fund").last_year == 2040
    assert np.isfinite(_causes()["fund_gap"].to_dict()[2040])


def test_observed_structural_factor_is_close_to_the_model_on_average() -> None:
    """Diagnosis (Entscheid V-2.4): the AHV income of the statistics, deflated by wage index
    and labour volume. 2016–2025 on average 0.418 % per year observed, 0.397 % in the model; single
    years scatter (2021 +2.88 %, the step of the AHV income; 2025 −0.96 %)."""
    table = observed_structural_factor(_inputs_back_calculation())
    assert list(table.index) == list(range(2016, 2026))
    observed = [-0.195, -0.247, 0.665, 0.894, 0.234, 2.881, 1.500, -0.682, 0.092, -0.965]
    model = [0.423, 0.392, 0.395, 0.400, 0.401, 0.393, 0.407, 0.375, 0.384, 0.398]
    assert (table["observed"] * 100).to_numpy() == pytest.approx(observed, abs=5e-4)
    assert (table["model"] * 100).to_numpy() == pytest.approx(model, abs=5e-4)
    assert float(table["observed"].mean()) == pytest.approx(0.00418, abs=5e-6)
    assert float(table["model"].mean()) == pytest.approx(0.00397, abs=5e-6)


@cache
def _inputs_back_calculation() -> ResolvedParameters:
    return back_calculation_inputs()


def test_one_off_casino_levy_2023_is_left_out_of_the_start_only() -> None:
    """109.55 Mio. francs in June 2023 (compenswiss annual report 2023, p. 47, note 14): the
    accounts keep it, the start value of the back-calculation from 2023 leaves it out."""
    assert casino_levy_left_out() == pytest.approx({2023: 109.55}, abs=1e-6)
