"""Drift of the back-calculation: contributions, calibration factor of the pensions, pension types.

Hand-made examples check the formulas; the numbers of the runs are pinned with a tolerance of
1e-6. The runs are those of the back-calculation from 2015 (contributions) and the five runs of
the rolling back-calculation without calibration factors (pensions).
"""

from __future__ import annotations

from functools import cache

import numpy as np
import openpyxl
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.back_calculation import (
    CALIBRATION_BAND,
    PENSION_ITEMS,
    back_calculation_inputs,
    calibration_ratios,
    check_calibration,
    contribution_drift,
    contribution_errors,
    december_pension_sums,
    drift_by_pension_item,
    fixed_effects_slope,
    pension_sums_of_the_year,
    rolling_pensions,
)

PIN = 1e-6
"""Tolerance of the pinned numbers."""

# --------------------------------------------------------------------------------------------
# Slope with a level of its own for every run
# --------------------------------------------------------------------------------------------


def _two_runs() -> pd.DataFrame:
    """Run 2015 with the horizons 1, 2, 3 and run 2017 with 1, 2; the level of each is its own."""
    return pd.DataFrame(
        {
            "start_year": [2015, 2015, 2015, 2017, 2017],
            "horizon": [1, 2, 3, 1, 2],
            "y": [11.0, 12.0, 13.0, -5.0, -3.0],
        }
    )


def test_fixed_effects_slope_by_hand() -> None:
    # deviations from the run means: run 2015 h = -1, 0, 1 and y = -1, 0, 1; run 2017 h = -0.5,
    # 0.5 and y = -1, 1. Slope = (2 + 1) / (2 + 0.5) = 1.2. Residuals 0.2, 0, -0.2 and -0.4, 0.4:
    # sum of squares 0.4; degrees of freedom 5 - 2 - 1 = 2; SE = sqrt(0.4 / 2 / 2.5)
    result = fixed_effects_slope(_two_runs(), "y")
    assert result.slope == pytest.approx(1.2, abs=1e-12)
    assert result.standard_error == pytest.approx(np.sqrt(0.08), abs=1e-12)


def test_fixed_effects_slope_does_not_depend_on_the_level_of_a_run() -> None:
    points = _two_runs()
    shifted = points.assign(y=points["y"] + np.where(points["start_year"] == 2017, 100.0, 0.0))
    assert fixed_effects_slope(shifted, "y") == pytest.approx(fixed_effects_slope(points, "y"))


def test_fixed_effects_slope_of_a_line_has_no_error() -> None:
    points = pd.DataFrame(
        {
            "start_year": [2015, 2015, 2015, 2015, 2019, 2019, 2019],
            "horizon": [1, 2, 3, 4, 1, 2, 3],
            "y": [0.5, 0.25, 0.0, -0.25, 7.0, 6.75, 6.5],
        }
    )
    result = fixed_effects_slope(points, "y")
    assert result.slope == pytest.approx(-0.25, abs=1e-12)
    assert result.standard_error == pytest.approx(0.0, abs=1e-12)


# --------------------------------------------------------------------------------------------
# Drift of the contributions in the back-calculation from 2015
# --------------------------------------------------------------------------------------------


@cache
def _errors() -> pd.Series:
    return contribution_errors(back_calculation_inputs())


def test_errors_of_the_contributions_in_every_year_2015_to_2025() -> None:
    expected = {  # model over accounts minus one
        2015: -0.001708061,
        2016: 0.006476967,
        2017: 0.014078577,
        2018: 0.011719179,
        2019: 0.006648918,
        2020: 0.009670617,
        2021: -0.013938009,
        2022: -0.027671945,
        2023: -0.023883030,
        2024: -0.020488665,
        2025: 0.000055942,
    }
    errors = _errors()
    assert list(errors.index) == list(range(2015, 2026))
    for year, value in expected.items():
        assert errors[year] == pytest.approx(value, abs=PIN)


def test_drift_of_the_contributions() -> None:
    drift = contribution_drift(back_calculation_inputs())
    # mean of the ten yearly changes of the error, in percentage points per year (model minus
    # accounts): +0,018; standard error 0,39
    assert drift.years == 10
    assert drift.mean == pytest.approx(0.017640032, abs=PIN)
    assert drift.standard_error == pytest.approx(0.388561405, abs=PIN)


def test_the_mean_of_the_yearly_changes_is_the_change_over_the_window() -> None:
    errors = _errors()
    drift = contribution_drift(back_calculation_inputs())
    # the changes add up to the error of 2025 minus the error of 2015: (0,0056 - -0,1708) / 10
    assert drift.mean == pytest.approx((errors[2025] - errors[2015]) * 100 / 10, abs=1e-12)


def test_the_standard_error_is_the_sample_deviation_over_the_root_of_the_years() -> None:
    changes = _errors().diff().dropna() * 100
    drift = contribution_drift(back_calculation_inputs())
    assert drift.standard_error == pytest.approx(
        changes.std(ddof=1) / np.sqrt(len(changes)), abs=1e-12
    )


def test_the_drift_is_no_larger_than_its_standard_error() -> None:
    drift = contribution_drift(back_calculation_inputs())
    assert abs(drift.mean) < drift.standard_error


# --------------------------------------------------------------------------------------------
# The calibration factor of the pensions against the rolling runs
# --------------------------------------------------------------------------------------------

FACTOR = 1.003481
"""The calibration factor of the pensions (``pension_calibration`` of ``parameters/base.yaml``)."""


@cache
def _rolling_pensions() -> pd.DataFrame:
    return rolling_pensions()


@cache
def _ratios() -> pd.DataFrame:
    return calibration_ratios(_rolling_pensions())


def test_the_factor_is_the_parameter_of_the_back_calculation() -> None:
    assert back_calculation_inputs().at_start("pension_calibration") == pytest.approx(FACTOR)


def test_rolling_pensions_has_one_row_per_run_and_target_year() -> None:
    rolling = _rolling_pensions()
    assert rolling.groupby("start_year").size().to_dict() == {
        2015: 10,
        2017: 8,
        2019: 6,
        2021: 4,
        2023: 2,
    }
    assert (rolling["year"] == rolling["start_year"] + rolling["horizon"]).all()
    assert rolling["year"].max() == 2025
    assert len(rolling) == 30


def test_the_pensions_of_the_accounts_are_net_of_the_claims() -> None:
    rolling = _rolling_pensions()
    line = rolling[(rolling["start_year"] == 2015) & (rolling["year"] == 2016)].iloc[0]
    # 2016: 42 014,15213658 - 496,75677355 (old accounting)
    assert line["accounts"] == pytest.approx(41517.39536303, abs=PIN)


def test_the_ratios_are_the_accounts_over_the_model_without_factor() -> None:
    rolling = _rolling_pensions()
    ratios = _ratios()
    assert len(ratios) == 30
    assert list(ratios.columns) == ["start_year", "year", "horizon", "ratio"]
    assert ratios["ratio"].to_numpy() == pytest.approx(
        (rolling["accounts"] / rolling["ordinary_pensions"]).to_numpy(), abs=1e-12
    )


RATIOS = {  # run (base year) -> ratio in the target years after it
    2015: [
        1.005745558,
        1.006575650,
        1.007774660,
        1.009484527,
        1.008730717,
        1.006341653,
        1.006602082,
        1.006320752,
        1.005619288,
        1.003702326,
    ],
    2017: [
        1.004522109,
        1.006108099,
        1.005270419,
        1.002864299,
        1.003189249,
        1.002952892,
        1.002305954,
        1.000372144,
    ],
    2019: [1.003250650, 1.000647583, 1.000972637, 1.000760424, 1.000160287, 0.998224675],
    2021: [1.003078358, 1.002305174, 1.001439781, 0.999272066],
    2023: [1.004671585, 1.002049556],
}
"""The 30 ratios of accounts to model without factor: ordinary pensions, net of the claims."""


@pytest.mark.parametrize("start", sorted(RATIOS))
def test_the_thirty_ratios(start: int) -> None:
    ratios = _ratios()
    run_ratios = ratios[ratios["start_year"] == start]
    assert list(run_ratios["year"]) == list(range(start + 1, 2026))
    assert list(run_ratios["horizon"]) == list(range(1, 2026 - start))
    assert run_ratios["ratio"].to_numpy() == pytest.approx(RATIOS[start], abs=PIN)


def test_twenty_seven_of_thirty_ratios_lie_within_half_a_point_of_the_factor() -> None:
    assert CALIBRATION_BAND == 0.5
    check = check_calibration(_ratios(), FACTOR)
    assert (check.within, check.total) == (27, 30)


def test_the_three_ratios_outside_the_band() -> None:
    """2019 and 2020 from 2015 lie above the band, 2025 from 2019 just below it."""
    ratios = _ratios()
    outside = ratios[(ratios["ratio"] - FACTOR).abs() * 100 > CALIBRATION_BAND]
    assert [
        (int(s), int(y)) for s, y in zip(outside["start_year"], outside["year"], strict=True)
    ] == [(2015, 2019), (2015, 2020), (2019, 2025)]
    # their distance from the factor in percentage points
    assert ((outside["ratio"] - FACTOR) * 100).to_numpy() == pytest.approx(
        [0.600353, 0.524972, -0.525633], abs=PIN
    )


def test_slope_of_the_ratio_on_the_horizon() -> None:
    check = check_calibration(_ratios(), FACTOR)
    # percentage points per year of horizon, a level of its own for every run: -0,047 ± 0,010
    assert check.slope == pytest.approx(-0.047385745, abs=PIN)
    assert check.standard_error == pytest.approx(0.010467087, abs=PIN)


def test_check_of_made_up_ratios() -> None:
    # run 2015 on a line from 0,990 (the factor) by 0,2 points per year: all within half a point;
    # run 2017 at 0,9955 and 0,9975: 0,55 and 0,75 points from the factor, both outside
    points = pd.DataFrame(
        {
            "start_year": [2015, 2015, 2015, 2017, 2017],
            "year": [2016, 2017, 2018, 2018, 2019],
            "horizon": [1, 2, 3, 1, 2],
            "ratio": [0.990, 0.992, 0.994, 0.9955, 0.9975],
        }
    )
    check = check_calibration(points, 0.990)
    assert (check.within, check.total) == (3, 5)
    assert check.slope == pytest.approx(0.2, abs=1e-9)
    assert check.standard_error == pytest.approx(0.0, abs=1e-9)


# --------------------------------------------------------------------------------------------
# The drift by type of pension
# --------------------------------------------------------------------------------------------


@cache
def _statistics() -> pd.DataFrame:
    return december_pension_sums()


def test_december_sums_cover_the_years_of_the_cube() -> None:
    statistics = _statistics()
    assert list(statistics.index) == list(range(2001, 2026))
    assert list(statistics.columns) == list(PENSION_ITEMS)


FOUR_TYPES = ("old_age_pensions_switzerland", "old_age_pensions_abroad", "survivor_pensions")
FOUR_TYPES += ("child_pensions",)


def test_the_four_types_add_up_to_the_total_in_every_year() -> None:
    statistics = _statistics()
    types = statistics[list(FOUR_TYPES)].sum(axis=1)
    assert types.to_numpy() == pytest.approx(statistics["ordinary_pensions"].to_numpy(), abs=1e-6)


def test_widows_widowers_and_orphans_are_the_survivors() -> None:
    statistics = _statistics()
    parts = statistics[["widow_pensions", "widower_pensions", "orphan_pensions"]].sum(axis=1)
    assert parts.to_numpy() == pytest.approx(statistics["survivor_pensions"].to_numpy(), abs=1e-6)
    assert (statistics["spouse_supplements"] < statistics["child_pensions"]).all()


@pytest.mark.parametrize(
    ("year", "item", "annual_rate"),
    [
        # sum of the pensions of December at an annual rate, million francs (December x 12)
        (2015, "old_age_pensions_switzerland", 33836.41674),
        (2015, "old_age_pensions_abroad", 5046.415956),
        (2015, "survivor_pensions", 1843.637412),
        (2015, "child_pensions", 234.847944),
        (2015, "widow_pensions", 1557.16896),
        (2015, "widower_pensions", 29.254572),
        (2015, "orphan_pensions", 257.21388),
        (2015, "spouse_supplements", 51.178692),
        (2015, "ordinary_pensions", 40961.318052),
        (2025, "old_age_pensions_switzerland", 42962.585736),
        (2025, "old_age_pensions_abroad", 6883.85214),
        (2025, "survivor_pensions", 2224.3254),
        (2025, "child_pensions", 298.521936),
        (2025, "ordinary_pensions", 52369.285212),
    ],
)
def test_december_sums_at_an_annual_rate(year: int, item: str, annual_rate: float) -> None:
    assert _statistics().loc[year, item] == pytest.approx(annual_rate, abs=PIN)


@pytest.mark.parametrize(
    ("sheet", "column", "year"),
    [("Dezember 2009-2019", "H", 2015), ("Dezember 2020-2025", "G", 2025)],
)
def test_the_total_agrees_with_the_table_of_the_pension_sums(
    sheet: str, column: str, year: int
) -> None:
    path = paths.RAW_DATA_DIR / "bfs_ahv_rentensummen" / "je-d-13.04.01.02.xlsx"
    table = openpyxl.load_workbook(path, data_only=True)[sheet]
    assert table[f"{column}5"].value == year
    monthly_total = float(table[f"{column}8"].value)  # «Renten, Total», million francs a month
    annual_rate = _statistics()["ordinary_pensions"].to_dict()[year]
    assert annual_rate / 12 == pytest.approx(monthly_total, abs=0.01)


DRIFT_BY_ITEM = {  # slope and standard error, percentage points per year of horizon
    "old_age_pensions_switzerland": (0.085499863, 0.013682969),  # +0,09 ± 0,01
    "old_age_pensions_abroad": (0.120208410, 0.025623146),  # +0,12 ± 0,03
    "survivor_pensions": (-0.770727663, 0.181874871),  # -0,77 ± 0,18
    "widow_pensions": (-1.086580451, 0.177706946),  # -1,09 ± 0,18
    "widower_pensions": (0.229869185, 0.182452936),  # +0,23 ± 0,18
    "orphan_pensions": (1.650366284, 0.248519433),  # +1,65 ± 0,25
    "child_pensions": (-0.286709930, 0.068220068),  # -0,29 ± 0,07
    "spouse_supplements": (2.830091164, 0.271048242),  # +2,83 ± 0,27
    "ordinary_pensions": (0.051778669, 0.008422883),  # +0,05 ± 0,01
}


@cache
def _of_the_year() -> pd.DataFrame:
    """The statistics as the model counts a year: the mean of two Decembers (decision C-5.8)."""
    return pension_sums_of_the_year(_statistics(), range(2016, 2026))


def test_drift_by_pension_item() -> None:
    drift = drift_by_pension_item(_rolling_pensions(), _of_the_year())
    assert list(drift.index) == list(DRIFT_BY_ITEM)
    for item, (slope, error) in DRIFT_BY_ITEM.items():
        assert drift.loc[item, "slope"] == pytest.approx(slope, abs=PIN)
        assert drift.loc[item, "standard_error"] == pytest.approx(error, abs=PIN)


def test_the_drivers_of_child_and_survivor_pensions_drift_and_the_sum_hardly() -> None:
    """Shown openly, the drivers stay (Entscheid C-2.9): children's pensions fall behind the
    statistics, orphans' and spouses' pensions run ahead, each more than three standard errors
    from zero. The ordinary pensions together run ahead by 0.05 points per year."""
    drift = drift_by_pension_item(_rolling_pensions(), _of_the_year())
    slope = drift["slope"].to_dict()
    error = drift["standard_error"].to_dict()
    assert slope["child_pensions"] < -3 * error["child_pensions"]
    for item in ("orphan_pensions", "spouse_supplements"):
        assert slope[item] > 3 * error[item]
    assert slope["ordinary_pensions"] == pytest.approx(0.0518, abs=1e-4)


def test_the_sum_of_a_year_from_two_decembers() -> None:
    """2025 against 2024: the minimum pension rose from 1225 to 1260 francs. December 2024 of 1225
    million a year counts as 1260, with 1300 in December 2025 the year has 1280."""
    statistics = pd.DataFrame({"ordinary_pensions": [1225.0, 1300.0]}, index=[2024, 2025])
    result = pension_sums_of_the_year(statistics, range(2025, 2026))
    assert result.loc[2025, "ordinary_pensions"] == pytest.approx(1280.0)


def test_drift_of_made_up_pensions() -> None:
    # the model is the statistics times (1 + 1 percent per year of horizon): the ratio in percent
    # is 100 + horizon, the slope is 1 point per year with no error
    statistics = pd.DataFrame(
        {item: [100.0, 110.0, 120.0] for item in PENSION_ITEMS}, index=pd.Index([2016, 2017, 2018])
    )
    horizon = [1, 2, 1, 2, 3]
    year = [2017, 2018, 2016, 2017, 2018]
    start = [2016, 2016, 2015, 2015, 2015]
    reference = statistics.loc[year, "ordinary_pensions"].to_numpy()
    rolling = pd.DataFrame({"start_year": start, "year": year, "horizon": horizon})
    for item in PENSION_ITEMS:
        rolling[item] = reference * (1 + 0.01 * np.array(horizon))
    drift = drift_by_pension_item(rolling, statistics)
    assert drift["slope"].to_numpy() == pytest.approx(np.ones(len(PENSION_ITEMS)), abs=1e-9)
    assert drift["standard_error"].to_numpy() == pytest.approx(0.0, abs=1e-9)
