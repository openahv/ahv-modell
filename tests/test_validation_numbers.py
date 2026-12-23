"""Numbers of the validation that the method report quotes.

The diagnoses of the back-calculation (growth of the AHV income, yield of a VAT point, ratios of
the contributions and of the pensions, VAT 2024), the comparison for other values of the
calibration factor of the contributions, the tables built from them, and the numbers on the
pension supplement and on the slider ranges. Every pinned number follows from cells of the accounts
or the statistics (the comment says how) or from the table of the report it replaced.
"""

from functools import cache

import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.back_calculation import (
    FIRST_YEAR_NEW_ACCOUNTING,
    accounts,
    ahv_income_growth,
    back_calculation_inputs,
    contribution_ratios,
    december_ratios,
    vat_deviation_2024,
    vat_first_year_share_matching_2024,
    vat_yield_by_year,
)
from ahv_model.docs_build import SLIDER_PARAMETERS, slider_variables, supplement_variables
from ahv_model.docs_finance import (
    ahv_income_growth_table,
    calibration_alternatives_table,
    december_ratio_table,
    vat_yield_table,
)
from ahv_model.finance_comparison import (
    compare_finances_with_bsv,
    contribution_factor_alternatives,
)
from ahv_model.model import load_inputs
from ahv_model.parameters import ResolvedParameters, load_parameter_set
from ahv_model.sources import load_sources
from ahv_model.validation import BSV_CURRENT_PRICES


@cache
def past() -> ResolvedParameters:
    return back_calculation_inputs()


@cache
def base() -> ResolvedParameters:
    return load_inputs("base")


# --------------------------------------------------------------------------------------
# Growth of the AHV income
# --------------------------------------------------------------------------------------


def test_the_growth_of_the_income_is_that_of_the_statistics_and_of_the_model() -> None:
    """Observed: income 2014–2025 of the statistics (row 11), e.g. 2025 / 2024 − 1 = 1.89 %."""
    growth = ahv_income_growth(past())
    assert list(growth.index) == list(range(2016, 2026))
    observed = [1.5, 0.9, 1.8, 2.5, 1.4, 3.0, 3.2, 3.2, 3.3, 1.9]
    model = [2.3, 1.7, 1.6, 2.0, 1.7, 0.5, 1.8, 3.6, 4.0, 3.5]
    assert (growth["observed"] * 100).to_numpy() == pytest.approx(observed, abs=0.05)
    assert (growth["model"] * 100).to_numpy() == pytest.approx(model, abs=0.05)
    assert growth.loc[2025, "observed"] == pytest.approx(
        454171.022079824 / 445758.003 - 1, abs=1e-6
    )


# --------------------------------------------------------------------------------------
# Yield of one VAT point
# --------------------------------------------------------------------------------------


def test_the_yield_of_a_vat_point_is_the_vat_of_the_account_over_the_points() -> None:
    """2015: 0.83 points (demography point at 83 %), 2024: 1.3 points (a rise from 1.0 to 1.4
    reaches the receipts with three quarters in its first year), 2025: 1.4."""
    table = vat_yield_by_year(past())
    assert list(table.index) == list(range(2015, 2026))
    assert table["points"].loc[[2015, 2019, 2020, 2023, 2024, 2025]].round(4).tolist() == [
        0.83, 0.83, 1.0, 1.0, 1.3, 1.4,
    ]  # fmt: skip
    assert table["points_full"].loc[[2023, 2024]].tolist() == [1.0, 1.4]
    vat = accounts()["vat"]
    assert table["accounts"].loc[2015] == pytest.approx(vat[2015] / 0.83, rel=1e-12)
    assert table["accounts"].loc[2024] == pytest.approx(vat[2024] / 1.3, rel=1e-12)
    assert table["accounts"].round().tolist() == [
        2778, 2780, 2855, 2901, 2913, 2857, 3040, 3186, 3184, 3382, 3382,
    ]  # fmt: skip
    assert (table["share"] * 100).round(3).tolist() == [
        0.765, 0.754, 0.767, 0.766, 0.750, 0.726, 0.750, 0.762, 0.738, 0.759, 0.745,
    ]  # fmt: skip
    # the model grows the yield like the nominal GDP: +29.7 % from 2015 to 2025
    assert table["model"].loc[2025] / table["model"].loc[2015] - 1 == pytest.approx(
        0.2972, abs=1e-4
    )
    # with the points of the law the yield 2024 would be 4397 / 1.4 = 3140.7 million francs
    assert vat[2024] / 1.4 == pytest.approx(3140.7, abs=0.05)


def test_vat_deviation_2024_of_the_two_back_calculations() -> None:
    """From 2015: +4.06 % (full effect in the first year: +12.06 %); from 2023: −3.19 % (+4.26 %).

    The deviation is linear in the share, so the share at which it vanishes follows from the two
    ends: 0.75 − 0.25 · 4.06 / (12.06 − 4.06) … by hand from the numbers above: 0.62 and 0.86.
    """
    from_2023 = load_inputs(paths.SCENARIOS_DIR / "rueckrechnung_2023.yaml")
    assert vat_deviation_2024(past()) == pytest.approx(0.0406, abs=1e-4)
    assert vat_deviation_2024(past(), 1.0) == pytest.approx(0.1206, abs=1e-4)
    assert vat_deviation_2024(from_2023) == pytest.approx(-0.0319, abs=1e-4)
    assert vat_deviation_2024(from_2023, 1.0) == pytest.approx(0.0426, abs=1e-4)
    assert vat_first_year_share_matching_2024(past()) == pytest.approx(0.6233, abs=1e-3)
    assert vat_first_year_share_matching_2024(from_2023) == pytest.approx(0.8570, abs=1e-3)
    zero = vat_deviation_2024(from_2023, vat_first_year_share_matching_2024(from_2023))
    assert zero == pytest.approx(0.0, abs=1e-9)


# --------------------------------------------------------------------------------------
# Ratio of the contributions to the rate, ratio of the pensions to the stock of December
# --------------------------------------------------------------------------------------


def test_the_ratio_of_the_contributions_to_the_rate_has_the_two_parts_of_the_factor() -> None:
    """Contributions / (rate · income), by hand for 2025: 39 313,41 / (0,087 · 454 171,02) = 0,99495."""
    ratios = contribution_ratios(past())
    old = ratios["old"].dropna()
    assert list(old.index) == list(range(2015, FIRST_YEAR_NEW_ACCOUNTING + 1))
    assert (old.min(), old.max()) == pytest.approx((0.99659, 0.99716), abs=1e-5)
    assert old.mean() == pytest.approx(0.99688, abs=1e-5)
    assert old.std(ddof=1) == pytest.approx(0.00023, abs=1e-5)
    assert ratios["new"].dropna().index.tolist() == [2024, 2025]
    assert ratios.loc[2025, "new"] == pytest.approx(39313.41354794 / (0.087 * 454171.022079824))
    assert ratios.loc[2024, "new"] == pytest.approx(1.00042, abs=1e-5)
    factor = base().at_start("contribution_calibration")
    assert factor == pytest.approx(ratios.loc[2025, "new"], abs=1e-6)  # the factor is r(2025)


def test_the_pensions_booked_against_the_stock_of_december() -> None:
    """2025: booked 52 092,1 million francs against 52 369,3 (December 4 364,1 times twelve)."""
    ratios = december_ratios()
    assert list(ratios.index) == list(range(2016, 2026))
    assert ratios.loc[2025, "december_new"] == pytest.approx(52092.1 / 52369.3, abs=1e-5)
    assert ratios.loc[2025, "december_new"] == pytest.approx(0.9947, abs=1e-4)
    assert ratios.loc[2024, "december_new"] == pytest.approx(0.9951, abs=1e-4)
    # net of the repayment claims in both accountings, as the calibration factor is measured
    old = ratios["december_old"].dropna()
    assert (old.min(), old.max()) == pytest.approx((0.9947, 0.9965), abs=1e-4)
    assert list(old.index) == list(range(2016, 2025))
    # the December before lifted to the minimum pension of the year (1225 → 1260 in 2025)
    mean = ratios["mean_old"].dropna()
    assert (mean.min(), mean.max()) == pytest.approx((1.0032, 1.0051), abs=1e-4)
    assert ratios.loc[2024, "mean_new"] == pytest.approx(1.0054, abs=1e-4)
    assert ratios.loc[2025, "mean_new"] == pytest.approx(1.0036, abs=1e-4)
    # real growth of the stock (in minimum pensions): 2023 1.86 %, not the 4.4 % with the
    # adjustment of 1 January 2023 in it
    assert ratios.loc[2023, "stock_growth"] == pytest.approx(0.0186, abs=1e-4)


# --------------------------------------------------------------------------------------
# Other values of the calibration factor of the contributions
# --------------------------------------------------------------------------------------


@cache
def alternatives() -> pd.DataFrame:
    factor = base().at_start("contribution_calibration")
    return contribution_factor_alternatives(base(), {"base": factor, "none": 1.0})


def test_a_larger_factor_misses_the_contributions_of_the_bsv_in_more_years() -> None:
    """With the factor of the base case only 2040 lies outside ±1 percent, without a factor twelve
    years do (Entscheid B-4.3)."""
    table = alternatives().set_index("label")
    assert table.loc["base", "outside"] == 1 and table.loc["base", "first_outside"] == 2040
    assert table.loc["none", "outside"] == 12 and table.loc["none", "first_outside"] == 2029
    assert table["years"].tolist() == [15, 15]
    assert table.loc["base", "deviation_min"] == pytest.approx(-0.0015, abs=5e-5)
    assert table.loc["base", "deviation_max"] == pytest.approx(0.0110, abs=5e-5)
    assert table.loc["none", "deviation_min"] == pytest.approx(0.0036, abs=5e-5)
    fund = compare_finances_with_bsv(base())
    fund = fund[(fund["quantity"] == "fund") & (fund["price_basis"] == BSV_CURRENT_PRICES)]
    assert table.loc["base", "fund"] == pytest.approx(fund.set_index("year").loc[2040, "deviation"])
    assert table["fund"].loc["none"] > table["fund"].loc["base"]  # more contributions, more fund


# --------------------------------------------------------------------------------------
# The tables, from small invented inputs
# --------------------------------------------------------------------------------------


def test_income_growth_table_shows_percent_with_one_decimal() -> None:
    growth = pd.DataFrame(
        {"observed": [0.0149, 0.0091], "model": [0.0213, 0.0155]}, index=pd.Index([2016, 2017])
    )
    lines = ahv_income_growth_table(growth).splitlines()
    assert lines[0] == "| Jahr | 2016 | 2017 |"
    assert lines[2] == "| Einkommen laut Rechnung, Wachstum in Prozent | 1,5 | 0,9 |"
    assert lines[3] == "| Einkommen im Modell, Wachstum in Prozent | 2,1 | 1,6 |"


def test_vat_yield_table_shows_the_yield_and_its_share_of_the_income() -> None:
    table = pd.DataFrame(
        {"accounts": [2778.34, 3382.30], "share": [0.007647, 0.007447]},
        index=pd.Index([2015, 2025]),
    )
    lines = vat_yield_table(table).splitlines()
    assert lines[2] == "| Ertrag eines Punktes (Mio. Franken) | 2’778 | 3’382 |"
    assert lines[3] == "| In Prozent des AHV-pflichtigen Einkommens | 0,765 | 0,745 |"


def test_calibration_table_names_the_row_and_the_first_year_outside() -> None:
    frame = pd.DataFrame(
        [
            {
                "label": "base", "factor": 0.994952, "deviation_min": 0.0026,
                "deviation_max": 0.0135, "years": 15, "outside": 7, "first_outside": 2034,
                "fund": 0.1786,
            },
            {
                "label": "none", "factor": 1.0, "deviation_min": 0.0077,
                "deviation_max": 0.0186, "years": 15, "outside": 0, "first_outside": 0,
                "fund": 0.2322,
            },
        ]
    )  # fmt: skip
    lines = calibration_alternatives_table(frame).splitlines()
    assert lines[2] == "| 0,994952 (Basis) | +0,26 % bis +1,35 % | 7 von 15 (ab 2034) | 17,9 |"
    assert lines[3] == "| 1 (kein Faktor) | +0,77 % bis +1,86 % | 0 von 15 | 23,2 |"


def test_december_table_reads_the_ratios_in_the_two_accountings() -> None:
    """Two old years 1.0 and 1.2 against growth 0.02 and 0.04: slope 10 per unit of growth."""
    frame = pd.DataFrame(
        {
            "stock_growth": [0.02, 0.04, 0.03],
            "december_old": [1.0, 1.2, float("nan")],
            "mean_old": [1.0, 1.0, float("nan")],
            "december_new": [float("nan"), float("nan"), 0.99],
            "mean_new": [float("nan"), float("nan"), 1.01],
        },
        index=pd.Index([2023, 2024, 2025]),
    )
    # 2024 is both: give it a new value too
    frame.loc[2024, ["december_new", "mean_new"]] = [0.98, 1.02]
    lines = december_ratio_table(frame).splitlines()
    assert lines[0].startswith(
        "| Verhältnis der gebuchten Renten zu … | 2023–2024, alte Rechnungslegung"
    )
    assert (
        lines[2]
        == "| Dezemberbestand mal zwölf | 1,0000 bis 1,2000 | 0,2000 | 10,00 | 0,9800 und 0,9900 |"
    )
    assert (
        lines[3]
        == "| Mittel zweier Dezember mal zwölf (Vorjahr auf die Minimalrente des Jahres gehoben) "
        "| 1,0000 bis 1,0000 | 0,0000 | 0,00 | 1,0200 und 1,0100 |"
    )


# --------------------------------------------------------------------------------------
# Numbers on the pension supplement and on the sliders
# --------------------------------------------------------------------------------------


def _values(text: str) -> dict[str, str]:
    return {
        line.split(":")[0].strip(): line.split('"')[1] for line in text.splitlines()[1:] if line
    }


def test_the_pension_supplement_under_other_assumptions() -> None:
    """The supplement peaks in 2035 at 402 million francs. Hand checks: without the cut for an
    incomplete contribution period (mean ratio 0.95) it is 1 / 0.95 − 1 = 5.26 % higher, 21.2
    million francs; with a mean base supplement of 105 instead of 116 francs it is
    1 − 105 / 116 = 9.5 % lower, 38.1 million francs, 0.05 % of the expenditure. The other two
    numbers (without the cohort 1969, without early withdrawals) are the results of the runs."""
    text = supplement_variables(base())
    assert text.startswith("supplement:\n")
    values = _values(text)
    assert values["peak_year"] == "2035"
    assert values["cohort_1969_lost"] == "18"
    assert values["cohort_1969_share"] == "0,02"
    assert values["no_early_higher"] == "17"
    assert values["no_cut_higher"] == "5"
    assert values["no_cut_peak"] == "21"
    assert values["mean_105_peak"] == "38"
    assert values["mean_105_share"] == "0,05"


def test_the_slider_ranges_the_report_names() -> None:
    """The minimum pension starts at 1100 francs; the shifts of the life expectancy after 2055
    have the 95 percent interval of the UN around the base path in 2075 (Entscheid A-3.5),
    with the decimals of their step."""
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE))
    assert SLIDER_PARAMETERS == (
        "minimum_pension",
        "commuter_pension_lag",
        "life_expectancy_shift_men",
        "life_expectancy_shift_women",
    )
    values = _values(slider_variables(parameter_set))
    assert values == {
        "minimum_pension_min": "1’100",
        "minimum_pension_max": "2’000",
        "commuter_pension_lag_min": "15",
        "commuter_pension_lag_max": "40",
        "life_expectancy_shift_men_min": "−5,35",
        "life_expectancy_shift_men_max": "8,90",
        "life_expectancy_shift_women_min": "−3,90",
        "life_expectancy_shift_women_max": "8,05",
        "life_expectancy_tolerance": "2",
    }
