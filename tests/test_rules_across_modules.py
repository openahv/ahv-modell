"""Rules that touch several modules.

Each test holds one rule: the shift of the life expectancy after 2055 and its guard (catalog
decisions A-3.4, A-3.5, A-3.8), the drivers of the survivors' pensions (C-2.1, C-2.2, C-2.5,
B-2.3), the cohorts of the pension supplement (C-5.4), the rate on a negative fund (D-2.5), the
calibration factors in scenario files (Q-2.10, V-1.4), the links of the PDF of a chapter, the
pensions of a year with the mean of two Decembers (C-5.1) and the back calculation with a
calibration factor at 1 (B-4.3).
"""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.benefits.survivors import deaths_between
from ahv_model.model import load_inputs, run
from ahv_model.parameters import (
    Override,
    ParameterSet,
    ResolvedParameters,
    Scenario,
    SourceRef,
    load_parameter_set,
    scenario_problems,
)
from ahv_model.sources import SourceRegistry, load_sources

DECISION = SourceRef(id="entscheid_a_3_4", at="Entscheid A-3.4")


@cache
def base() -> ResolvedParameters:
    return load_inputs("base")


@cache
def base_yearly() -> pd.DataFrame:
    return run(base()).yearly


@cache
def registry() -> SourceRegistry:
    return load_sources(paths.SOURCES_FILE)


@cache
def parameter_set() -> ParameterSet:
    return load_parameter_set(paths.BASE_PARAMETERS_FILE, registry())


def with_values(parameters: ResolvedParameters, **values: np.ndarray | float) -> ResolvedParameters:
    """The parameters with some values replaced; a number holds in every year."""
    n = len(parameters.years)
    new = {k: np.full(n, float(v)) if np.isscalar(v) else v for k, v in values.items()}
    return replace(parameters, values={**parameters.values, **new})


def scenario(name: str, override: Override) -> Scenario:
    return Scenario(
        schema_version=1,
        id="decision_0024_test",
        label="Test",
        description="Test",
        based_on="base",
        overrides={name: override},
    )


# ---------------------------------------------------------------------------------------------
# Life expectancy after 2055 (A-3.4, A-3.5, A-3.8)
# ---------------------------------------------------------------------------------------------


def test_a_shift_moves_the_life_expectancy_by_the_same_years_after_2075() -> None:
    """A shift of 2 years: 2075 meets the shifted path, 2130 stays about 2 years above the base
    case instead of running on as a trend; 2055 and earlier do not move."""
    yearly = base_yearly()
    shifted = run(with_values(base(), life_expectancy_shift_men=2.0)).yearly
    column = "life_expectancy_at_birth_men"
    assert shifted[column].loc[:2055].equals(yearly[column].loc[:2055])
    assert shifted[column].loc[2075] == pytest.approx(yearly[column].loc[2075] + 2, abs=0.01)
    assert shifted[column].loc[2130] - yearly[column].loc[2130] == pytest.approx(2, abs=0.3)
    women = "life_expectancy_at_birth_women"
    pd.testing.assert_series_equal(shifted[women], yearly[women])


def test_a_shift_grows_linearly_from_2055_to_2075() -> None:
    """Half the shift in 2065: (2065 − 2055) / (2075 − 2055) = 0.5."""
    yearly = base_yearly()
    shifted = run(with_values(base(), life_expectancy_shift_women=-2.0)).yearly
    column = "life_expectancy_at_birth_women"
    assert shifted[column].loc[2065] == pytest.approx(yearly[column].loc[2065] - 1, abs=0.01)


def test_the_guard_stops_a_path_that_jumps_in_2056() -> None:
    """84 years in every year after 2055 (85.55 in 2055): the fixed rates after 2075 would run
    the jump on as a trend; the run stops with a message instead of a silent result."""
    parameters = base()
    path = parameters["life_expectancy_at_birth_men"].copy()
    path[parameters.years > 2055] = 84.0
    with pytest.raises(ValueError, match="Lebenserwartung bei Geburt nach 2075"):
        run(with_values(parameters, life_expectancy_at_birth_men=path))


@pytest.mark.parametrize("name", ["base", "low", "high"])
def test_the_official_scenarios_stay_inside_the_guard(name: str) -> None:
    """Base, low and high run; the guard does not stop them."""
    assert len(run(load_inputs(name)).yearly) > 0


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("life_expectancy_shift_men", 9.0),
        ("life_expectancy_shift_women", -4.0),
        ("life_expectancy_at_birth_men_after_2055", 75.0),
    ],
)
def test_a_scenario_file_outside_the_range_is_refused(name: str, value: float) -> None:
    """The range comes from the 95 percent interval of the UN; a scenario file outside it fails
    the check with a message."""
    override = Override(value=value, sources=[DECISION], rationale="Test", set_by="KI (Claude)")
    problems = scenario_problems(scenario(name, override), parameter_set(), registry())
    assert any("ausserhalb des Reglerbereichs" in line for line in problems), problems


# ---------------------------------------------------------------------------------------------
# Drivers of the survivors' pensions (C-2.1, C-2.2, C-2.5, B-2.3)
# ---------------------------------------------------------------------------------------------


def test_a_higher_reference_age_of_men_moves_the_widowers_and_keeps_the_orphans() -> None:
    """Men 67 from 2030: the women's deaths count up to the men's reference age (widowers rise);
    the orphans keep their driver. (The widows abroad follow the number of men's pensions abroad,
    which a higher reference age of men lowers.)"""
    parameters = base()
    path = parameters["reference_age_men"].copy()
    path[parameters.years >= 2030] = 67.0
    yearly = base_yearly()
    other = run(with_values(parameters, reference_age_men=path)).yearly
    years = slice(2032, 2040)
    assert (other["widower_pensions"].loc[years] > yearly["widower_pensions"].loc[years]).all()
    assert other["orphan_pensions"].loc[years].to_numpy() == pytest.approx(
        yearly["orphan_pensions"].loc[years].to_numpy(), rel=1e-12
    )


def test_the_orphans_follow_the_deaths_below_a_fixed_age() -> None:
    """A higher age limit counts more deaths of older parents; the start value stays."""
    yearly = base_yearly()
    other = run(with_values(base(), orphan_driver_age_limit=70.0)).yearly
    assert other["orphan_pensions"].loc[2025] == pytest.approx(yearly["orphan_pensions"].loc[2025])
    assert other["orphan_pensions"].loc[2040] != pytest.approx(yearly["orphan_pensions"].loc[2040])


def test_the_first_age_of_the_deaths_may_change_by_year() -> None:
    """A first contribution age of 18 and then 20 counts the ages 18 to 64, then 20 to 64."""
    population = np.ones((2, 2, 70))
    counted = deaths_between(population, population, np.array([18, 20]), np.full(2, 65.0))
    assert counted[:, 0].tolist() == [47.0, 45.0]
    assert counted[:, 1].tolist() == [47.0, 45.0]


# ---------------------------------------------------------------------------------------------
# Cohorts of the pension supplement (C-5.4)
# ---------------------------------------------------------------------------------------------


def test_a_path_without_the_cohort_1961_lowers_the_supplements() -> None:
    """The value of 2026 holds for the cohort 1961 whatever the first year with a share: without
    its share the supplements are lower, the other cohorts keep theirs (Art. 34bis AHVG)."""
    parameters = base()
    share = parameters["transition_supplement_share"].copy()
    share[parameters.years == 2026] = 0.0
    yearly = base_yearly()
    other = run(with_values(parameters, transition_supplement_share=share)).yearly
    lower = other["transition_supplements"] < yearly["transition_supplements"]
    assert lower.loc[[2026, 2027, 2028, 2040]].all()


# ---------------------------------------------------------------------------------------------
# Rate on a negative fund (D-2.5)
# ---------------------------------------------------------------------------------------------


def test_a_lower_rate_on_the_debt_lifts_a_negative_fund_only() -> None:
    """1.4 instead of 2 percent on the debt (real rate of the EFV): nothing changes while money is
    invested; from the year after the last invested franc on, the fund falls less."""
    yearly = base_yearly()
    other = run(with_values(base(), fund_debt_real_interest=0.014)).yearly
    # the loan to the IV and the money tied up in operations earn no return: what is invested turns
    # negative before the fund does (decision D-2.5)
    nothing_left = int(yearly.index[yearly["fund_invested"] < 0].min())
    assert nothing_left < int(yearly.index[yearly["fund_excl_iv_debt"] < 0].min())
    before = slice(2026, nothing_left)
    pd.testing.assert_series_equal(other["fund"].loc[before], yearly["fund"].loc[before])
    for year in (nothing_left + 1, 2100):
        assert other["fund"].loc[year] > yearly["fund"].loc[year]


# ---------------------------------------------------------------------------------------------
# Calibration factors in scenario files (Q-2.10, V-1.4)
# ---------------------------------------------------------------------------------------------


def test_a_time_path_of_a_calibration_factor_is_refused() -> None:
    """One value for every year (decision V-1.4, point 2); a time path needs a decision."""
    override = Override(
        path={2026: 0.99, 2040: 1.0},
        sources=[DECISION],
        rationale="Test",
        set_by="KI (Claude)",
    )
    problems = scenario_problems(
        scenario("pension_calibration", override), parameter_set(), registry()
    )
    assert any("Kalibrierungsfaktor mit Zeitpfad" in line for line in problems), problems


# ---------------------------------------------------------------------------------------------
# PDF of the chapter: links to other chapters
# ---------------------------------------------------------------------------------------------


def test_the_pdf_keeps_links_inside_the_chapter_and_turns_the_others_into_text() -> None:
    """Other chapters and decisions are not in the PDF; their links become text."""
    from ahv_model.cli import PDF_HEADER, pdf_links

    document = PDF_HEADER + (
        "[Validierung](validierung.qmd#sec-x), [oben](#sec-y), "
        "[Entscheid D-3.1 (Kennzahlen)](../entscheidungen/D-3-kennzahlen.md#d-3-1), "
        "[Quelle](https://example.org/a.md)"
    )
    body = pdf_links(document)
    assert (
        "Validierung, [oben](#sec-y), Entscheid D-3.1 (Kennzahlen), [Quelle](https://example.org/a.md)"
        in body
    )
    assert "docs/entscheidungen/" in body


def test_a_number_at_the_start_of_a_line_does_not_start_a_list() -> None:
    """«2006.» or «(1999)» from a shortcode at the start of a line stays text in the PDF."""
    from ahv_model.cli import VARIABLE, not_a_list_marker

    values = {"a": "2006", "b": "1999", "c": "4,38"}
    chapter = (
        "lag 1992 bis\n  {{< var a >}}. Der Anteil\n  ({{< var b >}}) fällt\n"
        "  {{< var c >}}. Mitten im Satz {{< var a >}}. bleibt"
    )
    filled = VARIABLE.sub(lambda m: not_a_list_marker(m, values[m.group(1)]), chapter)
    assert filled == (
        "lag 1992 bis\n  2006\\. Der Anteil\n  (1999\\) fällt\n  4,38. Mitten im Satz 2006. bleibt"
    )


# ---------------------------------------------------------------------------------------------
# The pensions of a year with the mean of two Decembers (alternative of C-5.1)
# ---------------------------------------------------------------------------------------------


def test_the_mean_of_two_decembers_keeps_the_base_year_and_its_factor() -> None:
    """The alternative run keeps 2025 as booked; f · ½(1 + B24/B25) is the calibration factor."""
    from ahv_model.back_calculation import december_pension_sums, minimum_pension_history
    from ahv_model.docs_finance import december_mean_alternative, december_mean_factor

    parameters, yearly = base(), base_yearly()
    alternative = december_mean_alternative(parameters, yearly)
    assert alternative.loc[2025, "expenditure"] == pytest.approx(yearly.loc[2025, "expenditure"])
    kappa = parameters.at_start("pension_calibration")
    sums = december_pension_sums()["ordinary_pensions"]
    minimum = minimum_pension_history(range(2024, 2026))
    ratio = (sums[2024] / minimum[2024]) / (sums[2025] / minimum[2025])
    assert december_mean_factor(kappa) * (1 + ratio) / 2 == pytest.approx(kappa, rel=1e-12)
    with pytest.raises(ValueError, match="Der Pfad beginnt"):
        minimum_pension_history(range(2005, 2012))


# ---------------------------------------------------------------------------------------------
# The back calculation with a calibration factor at 1 (B-4.3)
# ---------------------------------------------------------------------------------------------


def test_the_back_calculation_with_the_factor_of_the_contributions_at_1() -> None:
    """Every contribution of every run rises by 1/κ_C; the expenditure stays."""
    from ahv_model.back_calculation import rolling_back_calculation

    kappa = base().at_start("contribution_calibration")
    with_factor = rolling_back_calculation()
    without = rolling_back_calculation({"contribution_calibration": 1.0})
    for quantity, ratio in (("contributions", 1 / kappa), ("expenditure", 1.0)):
        a = with_factor[with_factor["quantity"] == quantity]["model"].to_numpy()
        b = without[without["quantity"] == quantity]["model"].to_numpy()
        np.testing.assert_allclose(b / a, ratio, rtol=1e-9)
