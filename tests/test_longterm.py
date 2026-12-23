"""Projection to 2130: alternative parameter sets, mortality after 2075, sensitivity, drivers.

Entscheide L-1.5, L-2.1 to L-2.4, L-3.1 to L-3.3, A-3.6 and A-3.7.
"""

import re
from dataclasses import replace
from functools import cache
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.benefits import observed_commuter_share
from ahv_model.demography.inputs import demography_inputs
from ahv_model.demography.mortality import force_of_mortality
from ahv_model.docs_build import format_number
from ahv_model.docs_longterm import (
    ADDITIONAL_SETS,
    LAG_VARIANT_STEP,
    VARIANT_SOURCE,
    adjustment_phase,
    commuter_and_widower_variants,
    fertility_set_variables,
    lag_window_variables,
    lever_variables,
    longterm_variables,
    oldest_share,
    oldest_table,
    ranges_table,
    share_drivers_table,
)
from ahv_model.finance.drivers import SHARE_PARTS, drivers_of_share
from ahv_model.model import Results, load_inputs, run
from ahv_model.parameters import (
    Coverage,
    Override,
    ParameterSet,
    ResolvedParameters,
    Scenario,
    load_parameter_set,
    resolve,
)
from ahv_model.scenarios import (
    SENSITIVITY_FILE,
    range_scenarios,
    sensitivity,
    with_one_parameter_of,
)
from ahv_model.sources import load_sources
from ahv_model.tables import load_tables
from tests.helpers import write_yaml

SCENARIOS = ("low", "base", "high")
BIRTH_RATE_FILES = {
    "low": ("geburtenrate_alternativ_tief", 1.15),
    "base": ("geburtenrate_alternativ_basis", 1.28),
    "high": ("geburtenrate_alternativ_hoch", 1.40),
}


@cache
def parameter_set() -> ParameterSet:
    return load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE))


@cache
def inputs(scenario: str) -> ResolvedParameters:
    if scenario in SCENARIOS:
        return load_inputs(scenario)
    return load_inputs(paths.SCENARIOS_DIR / f"{scenario}.yaml")


@cache
def results(scenario: str) -> Results:
    return run(inputs(scenario))


def index(parameters: ResolvedParameters, year: int) -> int:
    return int(np.flatnonzero(parameters.years == year)[0])


# ---------------------------------------------------------------------------------------------
# Geburtenrate alternativ (Entscheid L-2.2)
# ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_alternative_birth_rate_is_constant_from_2026_and_changes_nothing_else(
    scenario: str,
) -> None:
    name, rate = BIRTH_RATE_FILES[scenario]
    alternative, official = inputs(name), inputs(scenario)
    later = alternative.years >= 2026
    assert alternative["total_fertility_rate"][later] == pytest.approx(rate)
    assert alternative["total_fertility_rate"][0] == pytest.approx(1.28)  # observed 2025
    changed = [
        parameter_id
        for parameter_id in official.values
        if not np.array_equal(
            alternative.values[parameter_id], official.values[parameter_id], equal_nan=True
        )
    ]
    assert set(changed) <= {"total_fertility_rate", "total_fertility_rate_after_2055"}
    assert alternative.official_until.get("total_fertility_rate", 0) < 2026  # an assumption


def test_recovery_rises_linearly_from_1_28_in_2026_to_1_55_in_2100_and_stays() -> None:
    """1.28 + 0.27 · (t − 2026) / 74: 2063 → 1.415, 2100 → 1.55, 2130 → 1.55."""
    parameters = inputs("geburtenrate_erholung")
    rate = parameters["total_fertility_rate"]
    for year in (2026, 2040, 2055, 2056, 2063, 2100):
        expected = 1.28 + 0.27 * (year - 2026) / 74
        assert rate[index(parameters, year)] == pytest.approx(expected, abs=1e-6)
    assert rate[index(parameters, 2130)] == pytest.approx(1.55)


def test_fewer_births_mean_fewer_people_aged_20_to_64_in_2070() -> None:
    alternative = results("geburtenrate_alternativ_basis").yearly["population_20_64"]
    official = results("base").yearly["population_20_64"]
    assert float(alternative[2050]) < float(official[2050])
    assert float(alternative[2070]) < float(official[2070])


# ---------------------------------------------------------------------------------------------
# Mortality after the official horizon (Entscheide A-3.6 and A-3.7)
# ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_life_expectancy_meets_its_path_up_to_2075(scenario: str) -> None:
    """The plateau is part of the solver: the path of the BFS still holds to 2075."""
    parameters, yearly = inputs(scenario), results(scenario).yearly
    for sex in ("men", "women"):
        path = parameters[f"life_expectancy_at_birth_{sex}"]
        model = yearly[f"life_expectancy_at_birth_{sex}"].to_numpy()
        steered = parameters.years <= 2075
        assert model[steered] == pytest.approx(path[steered], abs=1e-6)


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_after_2075_the_yearly_decline_of_mortality_is_constant_by_age(scenario: str) -> None:
    """ln μ falls by the same amount every year from 2076 on: at age 50 fully, at age 100 by
    half the rate (taper 90 → 110), at the open class 110+ not at all (it only keeps the
    rule q(110+) ≥ q(109) and the plateau)."""
    parameters = inputs(scenario)
    q = results(scenario).demography.inputs.death_probability
    log_force = np.log(force_of_mortality(q))
    later = parameters.years >= 2076
    steps = np.diff(log_force[later], axis=0)  # [year, sex, age]
    assert steps[:, :, 50] == pytest.approx(np.broadcast_to(steps[0, :, 50], steps[:, :, 50].shape))
    step_50 = log_force[index(parameters, 2076), :, 50] - log_force[index(parameters, 2075), :, 50]
    step_100 = (
        log_force[index(parameters, 2076), :, 100] - log_force[index(parameters, 2075), :, 100]
    )
    ratio_50_100 = step_100 / step_50
    rate_ratio = np.log(force_of_mortality(q[index(parameters, 2075), :, 100])) - np.log(
        force_of_mortality(q[index(parameters, 2055), :, 100])
    )
    rate_ratio /= np.log(force_of_mortality(q[index(parameters, 2075), :, 50])) - np.log(
        force_of_mortality(q[index(parameters, 2055), :, 50])
    )
    assert ratio_50_100 == pytest.approx(0.5 * rate_ratio, rel=1e-6)  # plateau only from 105


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_the_oldest_never_die_slower_than_the_plateau(scenario: str) -> None:
    q = results(scenario).demography.inputs.death_probability
    assert (q[:, :, 105:] >= 0.4 - 1e-12).all()


def with_values(parameters: ResolvedParameters, **changes: float) -> ResolvedParameters:
    """The same parameters with some single values changed in every year."""
    values = dict(parameters.values)
    for name, value in changes.items():
        values[name] = np.full(len(parameters.years), float(value))
    return replace(parameters, values=values)


def slider_range(name: str) -> tuple[float, float]:
    """The lowest and the highest value of the slider of a parameter."""
    slider = parameter_set()[name].slider
    assert slider is not None
    return float(slider.min), float(slider.max)


def test_the_mortality_sliders_at_their_ends_still_reach_the_life_expectancy_of_high() -> None:
    """The plateau limits the life expectancy that can be reached. At its highest value from the
    lowest plateau age, with the path of «high» steered to 2130, the path is still met."""
    ends = {
        "mortality_plateau": slider_range("mortality_plateau")[1],
        "mortality_plateau_age": slider_range("mortality_plateau_age")[0],
        "mortality_decline_constant_from": slider_range("mortality_decline_constant_from")[1],
    }
    changed = with_values(inputs("high"), **ends)
    yearly = run(changed).yearly
    for sex in ("men", "women"):
        model = yearly[f"life_expectancy_at_birth_{sex}"].to_numpy()
        assert model == pytest.approx(changed[f"life_expectancy_at_birth_{sex}"], abs=1e-6)


def test_the_window_of_constant_rates_starts_at_the_last_table_whatever_the_status_of_the_path() -> (
    None
):
    """A scenario file that turns the life expectancy into an assumption leaves it official in no
    year. The rates of decline after 2075 still come from 2055 to 2075, the years after the last
    mortality table, so the mortality is the same."""
    base = inputs("base")
    official = {
        name: year
        for name, year in base.official_until.items()
        if not name.startswith("life_expectancy_at_birth")
    }
    assumed = replace(base, official_until=official)
    expected = demography_inputs(base).death_probability
    assert demography_inputs(assumed).death_probability == pytest.approx(expected, rel=1e-12)


def test_an_unreachable_life_expectancy_stops_with_the_names_of_the_parameters() -> None:
    """Below the slider: a plateau of 0.6 from age 97 caps the life expectancy below the path of
    «high» in 2130."""
    changed = with_values(
        inputs("high"),
        mortality_plateau=0.6,
        mortality_plateau_age=97,
        mortality_decline_constant_from=2131,
    )
    with (
        np.errstate(all="ignore"),
        pytest.raises(ValueError, match="mortality_plateau_age"),
    ):
        demography_inputs(changed)


def test_a_life_expectancy_without_a_number_stops_with_its_own_message() -> None:
    """A missing target is not blamed on the floor of mortality."""
    base = inputs("base")
    path = base["life_expectancy_at_birth_men"].copy()
    path[list(base.years).index(2060)] = np.nan
    changed = replace(base, values={**base.values, "life_expectancy_at_birth_men": path})
    with pytest.raises(ValueError, match="ohne Zahl"):
        demography_inputs(changed)


def test_the_straight_line_reproduces_the_linear_rule() -> None:
    """With constant rates never, the life expectancy follows its line to 2130."""
    parameters = inputs("lebenserwartung_gerade")
    yearly = results("lebenserwartung_gerade").yearly
    assert yearly.at[2130, "life_expectancy_at_birth_men"] == pytest.approx(
        parameters["life_expectancy_at_birth_men"][-1], abs=1e-6
    )


def test_un_eurostat_run_adds_a_tenth_of_a_year_per_year_after_2075() -> None:
    yearly = results("lebenserwartung_uno_eurostat").yearly
    for sex in ("men", "women"):
        gain = yearly[f"life_expectancy_at_birth_{sex}"].diff().loc[2076:]
        assert gain.to_numpy() == pytest.approx(0.1, abs=1e-6)


def test_share_aged_100_and_over_lies_near_un_and_eurostat_in_the_reference_scenario() -> None:
    """Reference 2100: between the UN (0.27 percent) and Eurostat (0.72 percent)."""
    population = results("base").demography.population.population
    years = list(inputs("base").years)
    at_2100 = population[years.index(2100)]
    share = at_2100[:, 100:].sum() / at_2100.sum()
    assert 0.003 < share < 0.007


# ---------------------------------------------------------------------------------------------
# Sensitivity (Entscheid L-3.1)
# ---------------------------------------------------------------------------------------------


@cache
def sensitivity_table() -> pd.DataFrame:
    return sensitivity([2040, 2070, 2100])


def test_every_range_is_checked_like_a_scenario_file() -> None:
    sources = load_sources(paths.SOURCES_FILE)
    ranges = range_scenarios(SENSITIVITY_FILE, parameter_set(), sources)
    assert len(ranges) == 11
    for item, low, high in ranges.values():
        assert set(low.overrides) == set(item.low)
        assert set(high.overrides) == set(item.high)
        assert low.based_on == high.based_on == "base"


def test_ranges_after_the_horizon_have_no_effect_in_2040() -> None:
    table = sensitivity_table()
    after = table[(table.group == "Annahmen nach dem Horizont") & (table.year == 2040)]
    assert len(after) == 22
    assert after[["effect_low", "effect_high"]].to_numpy() == pytest.approx(0.0, abs=1e-9)


@pytest.mark.parametrize(
    ("label", "quantity", "higher_value_is_better"),
    [
        ("Reales Lohnwachstum nach 2040", "pay_as_you_go_share", True),
        ("Strukturfaktor nach 2040 (fest)", "pay_as_you_go_share", True),
        ("Rückgang der Sterblichkeit nach 2055", "pay_as_you_go_share", False),
    ],
)
def test_sensitivity_has_the_expected_direction_in_2100(
    label: str, quantity: str, higher_value_is_better: bool
) -> None:
    table = sensitivity_table()
    row = table[(table.label == label) & (table.year == 2100) & (table.quantity == quantity)]
    low, high = float(row.effect_low.iloc[0]), float(row.effect_high.iloc[0])
    assert (high > low) == higher_value_is_better


def test_the_cross_border_commuters_of_the_bfs_are_a_component_of_their_own() -> None:
    """Fewer commuters (BFS «tief») pay fewer contributions: the result of 2070 is lower."""
    table = sensitivity_table()
    row = table[
        (table.label == "Grenzgänger (BFS tief / hoch)")
        & (table.year == 2070)
        & (table.quantity == "pay_as_you_go_share")
    ].iloc[0]
    assert row.effect_low < 0 < row.effect_high


@pytest.mark.parametrize("year", [2070, 2100])
def test_a_higher_return_helps_and_a_higher_debt_interest_hurts_the_fund(year: int) -> None:
    """Two separate assumptions (Entscheide D-2.4 and D-2.5): the return acts on the wealth, the
    interest on the debt; nothing is invested in these years, so the interest acts more."""
    table = sensitivity_table()
    rows = table[(table.year == year) & (table.quantity == "fund_ratio")].set_index("label")
    low, high = rows["effect_low"].to_dict(), rows["effect_high"].to_dict()
    earned = "Reale Rendite des Fonds nach 2040"
    paid = "Schuldzins, sobald kein Geld mehr angelegt ist"
    assert low[earned] < 0 < high[earned]
    assert high[paid] < 0 < low[paid]
    assert low[paid] > high[earned]


def test_sensitivity_base_is_the_reference_scenario() -> None:
    table = sensitivity_table()
    yearly = results("base").yearly
    row = table[(table.year == 2070) & (table.quantity == "fund_ratio")].iloc[0]
    assert row.base == pytest.approx(yearly.at[2070, "fund_ratio"])


# ---------------------------------------------------------------------------------------------
# One assumption of another scenario
# ---------------------------------------------------------------------------------------------


def test_with_one_parameter_of_takes_only_that_parameter_and_its_continuation() -> None:
    """The emigration of «high» in the base case: emigration changes in every year (its
    continuation after 2055 included), everything else stays."""
    base, high = inputs("base"), inputs("high")
    mixed = with_one_parameter_of(parameter_set(), base, high, "emigration")
    assert mixed.values["emigration"] == pytest.approx(high.values["emigration"])
    changed = [
        p
        for p in base.values
        if not np.array_equal(mixed.values[p], base.values[p], equal_nan=True)
    ]
    assert changed == ["emigration"]


def test_with_one_parameter_of_a_continuation_changes_the_official_parameter_after_the_horizon() -> (
    None
):
    base, low = inputs("base"), inputs("low")
    mixed = with_one_parameter_of(parameter_set(), base, low, "immigration_after_2055")
    after = base.years > 2055
    assert mixed["immigration"][after] == pytest.approx(low["immigration"][after])
    assert mixed["immigration"][~after] == pytest.approx(base["immigration"][~after])


# ---------------------------------------------------------------------------------------------
# A slider on a time path leaves the base year alone (Entscheid Q-2.10)
# ---------------------------------------------------------------------------------------------


def test_a_single_value_on_a_time_path_changes_only_the_years_after_the_base_year(
    tmp_path: Path,
) -> None:
    """Two twelfths of 13th old-age pension as one value: 2025 keeps none (observed), every
    later year gets two."""
    decision = {"id": "entscheid_a_3_6", "at": "Entscheid A-3.6"}
    content = {
        "schema_version": 1,
        "id": "two_twelfths",
        "label": "Zwei Zwölftel",
        "description": "Test",
        "based_on": "base",
        "overrides": {
            "thirteenth_pension_twelfths": {
                "value": 2.0,
                "kind": "assumption",
                "set_by": "KI (Claude)",
                "sources": [decision],
                "rationale": "Test",
            }
        },
    }
    parameters = load_inputs(write_yaml(tmp_path / "two_twelfths.yaml", content))
    twelfths = parameters["thirteenth_pension_twelfths"]
    assert twelfths[0] == 0.0
    assert (twelfths[1:] == 2.0).all()


# ---------------------------------------------------------------------------------------------
# Generated parts of the method report
# ---------------------------------------------------------------------------------------------


def test_table_of_the_oldest_has_the_three_scenarios_of_the_bfs() -> None:
    table = oldest_table({scenario: results(scenario) for scenario in SCENARIOS})
    rows = [line for line in table.splitlines() if line.startswith("| BFS")]
    assert [row.split(" | ")[0] for row in rows] == ["| BFS tief", "| BFS Referenz", "| BFS hoch"]
    share = oldest_share(results("base"), 2100, 100)
    assert format_number(share, 2) in rows[1]


def test_every_additional_set_is_in_the_table_of_additional_sets() -> None:
    """A new file in ``parameters/scenarios/`` shows up in a table: the alternatives of module D
    and of the expenditure and the back-calculation have their own tables, the reconstruction of
    the BSV its chapter."""
    own_tables = ("alternative_", "ausgaben_", "rueckrechnung_", "bsv_nachbau", "vergangenheit_")
    files = {path.stem for path in paths.SCENARIOS_DIR.glob("*.yaml")}
    additional = {name for name in files if not name.startswith(own_tables)}
    assert additional <= set(ADDITIONAL_SETS) <= files


def test_ranges_table_lists_every_range_with_its_sources() -> None:
    table = ranges_table()
    rows = [line for line in table.splitlines()[2:] if line.startswith("|")]
    assert len(rows) == 11
    assert all("Entscheid L-3.1" in row for row in rows)


def test_variables_of_the_projection_to_2130_name_every_scenario() -> None:
    """The chapter «Unsicherheit» counts the additional sets and lists them one by one: a new file
    changes the numbers here and needs a point in the list."""
    text = longterm_variables(
        {scenario: results(scenario) for scenario in SCENARIOS}, inputs("base"), lever_table()
    )
    assert 'additional_files: "15"' in text
    assert 'additional_sets: "13"' in text  # the birth rate has one file per scenario
    for label in ("tief", "basis", "hoch"):
        assert f"oldest_share_{label}_2100" in text
        assert f"life_expectancy_women_{label}_end" in text


@cache
def lever_table() -> pd.DataFrame:
    return sensitivity([2130])


def test_the_largest_levers_on_the_fund_are_ranked_by_the_width_of_their_range() -> None:
    """The structural factor after 2040 moves the fund 2130 most, then the life expectancy and the
    immigration of the scenarios of the BFS (Entscheid L-3.2). Until version 1.0 the life
    expectancy came first and the real wage third."""
    levers = lever_variables(lever_table(), 2130)
    assert levers["lever_first"] == "Strukturfaktor nach 2040 (fest)"
    assert levers["lever_second"] == "Lebenserwartung (BFS tief / hoch)"
    assert levers["lever_third"] == "Einwanderungen (BFS tief / hoch)"
    # The chapters «Unklarheiten» and the decision say in words that the largest lever is an own
    # assumption and the next two are components of the BFS.
    assert levers["lever_assumption"] == levers["lever_first"]


# ---------------------------------------------------------------------------------------------
# Drivers of the pay-as-you-go result (Entscheid L-3.3)
# ---------------------------------------------------------------------------------------------


@pytest.mark.parametrize(("first", "last"), [(2040, 2070), (2040, 2130), (2026, 2040)])
def test_drivers_of_the_share_add_up_to_its_change(first: int, last: int) -> None:
    yearly = results("base").yearly
    parts = drivers_of_share(yearly, first, last)
    share = yearly["pay_as_you_go_share"]
    change = float(share[last]) - float(share[first])
    assert float(parts["total"]) == pytest.approx(change, abs=1e-9)
    assert float(parts[list(SHARE_PARTS)].sum()) == pytest.approx(change, abs=1e-9)
    assert float(parts["rate"]) == pytest.approx(0.0, abs=1e-9)  # the rate stays 8.7 percent
    assert float(parts["federal"]) == pytest.approx(0.0, abs=1e-9)  # a share of the expenditure


def test_the_parts_of_the_share_come_in_the_order_of_share_parts() -> None:
    """The tables of the report show the parts in this order, the sum last."""
    parts = drivers_of_share(results("base").yearly, 2040, 2070)
    assert list(parts.index) == [*SHARE_PARTS, "total"]


def test_drivers_of_an_unchanged_share_are_the_logarithms_times_the_share() -> None:
    """Equal shares in both years: the limit of the logarithmic mean is the share itself."""
    yearly = results("base").yearly.loc[[2040, 2070]].copy()
    share = yearly["contributions"].iloc[0] / yearly["expenditure"].iloc[0]
    yearly.loc[2070, "contributions"] = share * yearly["expenditure"].iloc[1]
    parts = drivers_of_share(yearly, 2040, 2070)
    assert float(parts[["workers", "structure", "indexation", "pension_level", "rate"]].sum()) == (
        pytest.approx(0.0, abs=1e-9)
    )
    assert np.isfinite(parts.to_numpy(dtype=float)).all()


def test_years_without_pension_adjustment_lie_above_the_mean_with_their_neighbours() -> None:
    """The pensions rise in odd years; the even years of the report lie in the better phase."""
    yearly = results("base").yearly
    for year in (2040, 2070, 2100):
        assert 0.2 < adjustment_phase(yearly, year) < 1.0
        assert adjustment_phase(yearly, year + 1) < 0


def test_the_high_scenario_is_better_for_the_ahv_and_the_low_one_worse_in_every_year() -> None:
    """With the economic assumptions of the BSV that belong to each scenario."""
    shares = {
        scenario: results(scenario).yearly["pay_as_you_go_share"].loc[2026:].to_numpy()
        for scenario in SCENARIOS
    }
    assert (shares["low"] < shares["base"]).all()
    assert (shares["base"] < shares["high"]).all()


def test_drivers_need_two_different_years() -> None:
    with pytest.raises(ValueError, match="muss vor"):
        drivers_of_share(results("base").yearly, 2040, 2040)


def test_demography_weighs_on_the_result_and_the_mixed_index_lifts_it_after_2040() -> None:
    parts = drivers_of_share(results("base").yearly, 2040, 2130)
    assert float(parts["workers"]) < 0 < float(parts["indexation"])


def test_drivers_table_names_every_part_and_the_periods() -> None:
    table = share_drivers_table(results("base").yearly)
    assert "2040–2130" in table
    assert table.count("\n|") >= len(SHARE_PARTS) + 3


# ---------------------------------------------------------------------------------------------
# The lag L of the commuters in the text (Entscheid C-6.3)
# ---------------------------------------------------------------------------------------------


def test_the_variants_of_the_lag_run_over_its_slider_without_its_value() -> None:
    lag = parameter_set()["commuter_pension_lag"]
    assert lag.slider is not None
    values = dict(commuter_and_widower_variants(parameter_set()))["commuter_pension_lag"]
    assert values[0] == lag.slider.min and values[-1] == lag.slider.max
    assert lag.base_spec not in values
    steps = np.diff(values)
    assert all(0 < step <= 2 * LAG_VARIANT_STEP for step in steps)


def test_the_text_names_the_lag_only_through_variables() -> None:
    """The value of L, its slider and the years that hang on it stand in the text only as
    variables or formulas, so that the text follows the parameter."""
    lag_number = re.compile(
        r"(?<![\w\\])\$?L\$?\s*=\s*\d|\b\d+ Jahre (verzögert|später)|delayed by \d+|Regler \d+ bis \d"
    )
    files = list((paths.DOCS_DIR / "methodenbericht").glob("*.qmd"))
    for path in files:
        found = lag_number.search(path.read_text(encoding="utf-8"))
        assert found is None, (path.name, found and found.group(0))


def test_every_value_of_the_lag_slider_reads_the_observed_series() -> None:
    """The text says that s(T − L) lies in the observed series for every value of the slider."""
    base = load_inputs("base")
    lag = parameter_set()["commuter_pension_lag"]
    assert lag.slider is not None
    _, years = observed_commuter_share(base)
    assert base.at_start("pension_trend_last_year") - lag.slider.max >= years[0]


def test_the_gap_of_the_double_count_is_small() -> None:
    """The text calls the gap small: over the working years of those who retire up to T, the
    observed share of the commuters changes by less than half a percentage point."""
    variables = lag_window_variables(load_inputs("base"))
    change = float(variables["lag_share_change"].replace(",", ".").replace("−", "-"))
    assert abs(change) < 0.5
    first, last = int(variables["lag_window_first"]), int(variables["lag_window_last"])
    assert last - first == 14
    # the lowest year of the series and the change of counting in 1995 lie in the window
    assert first <= int(variables["commuter_series_low_year"]) <= last
    assert first <= 1995 <= last
    # with a round lag of 25 years the window would hold the strong rise
    earlier = float(variables["lag_earlier_share_change"].replace(",", ".").replace("−", "-"))
    assert earlier > 2 > 0.5 > change


OBSERVED_COMMUTER_TABLES = ("cross_border_commuters_observed", "employed_persons_observed")


def series_from(parameters: ResolvedParameters, first_year: int) -> ResolvedParameters:
    """The same parameters with the observed commuter series cut to start in ``first_year``."""
    tables = dict(parameters.tables)
    for name in OBSERVED_COMMUTER_TABLES:
        table = tables[name]
        tables[name] = table.until(int(table.years[-1]), first_year)
    return replace(parameters, tables=tables)


@pytest.mark.parametrize("lag", [15, 25, 34, 35])
def test_the_series_from_1991_leaves_every_result_of_a_lag_up_to_35_as_it_was(lag: int) -> None:
    """With T = 2040 and L <= 35, s(T − L) lies in 2005 or later: the series from 1991 changes
    no result against the series from 2005, bit for bit (Entscheid C-6.4)."""
    parameters = with_values(inputs("base"), commuter_pension_lag=lag)
    pd.testing.assert_frame_equal(
        run(series_from(parameters, 2005)).yearly, run(parameters).yearly, check_exact=True
    )


@pytest.mark.parametrize("year", [2030, 2035])
def test_the_variants_of_the_trend_year_reach_before_2005(year: int) -> None:
    """With L = 34 they need s(1996) and s(2001): the series from 2005 does not hold them (the run
    stops), the series from 1991 does."""
    parameters = with_values(inputs("base"), pension_trend_last_year=year)
    with pytest.raises(ValueError, match="liegt vor dem ersten Jahr der Grenzgängerreihe"):
        run(series_from(parameters, 2005))
    assert run(parameters).yearly["fund_ratio"].notna().all()


def test_a_lower_birth_rate_lowers_the_adults_through_emigration_before_its_children_work() -> None:
    """Emigration is a fixed total spread by rate times population: with fewer children, more
    adults leave. The text names the year and the effects in 2040."""
    variables = fertility_set_variables(results("base"))
    assert variables["fertility_every_age_lower_from"] == "2027"
    assert variables["fertility_population_20_64_signed"].startswith("−")
    assert variables["fertility_contributions_signed"].startswith("−")


# ---------------------------------------------------------------------------------------------
# Limits of the model named in the chapter «Grenzen»
# ---------------------------------------------------------------------------------------------


def with_sliders(based_on: Coverage, **values: float) -> ResolvedParameters:
    """A scenario as the sliders set it: each value checked and resolved like a scenario file."""
    scenario = Scenario(
        schema_version=1,
        id="sliders",
        label="Regler",
        description="Regler",
        based_on=based_on,
        overrides={
            name: Override(
                value=value, sources=[VARIANT_SOURCE], rationale="Regler", set_by="KI (Claude)"
            )
            for name, value in values.items()
        },
    )
    return resolve(parameter_set(), scenario, age_tables())


@cache
def age_tables() -> dict[str, pd.DataFrame]:
    return load_tables(parameter_set(), load_sources(paths.SOURCES_FILE), paths.REPO_ROOT)


@pytest.mark.parametrize("scenario", ["base", "low", "high"])
def test_no_immigration_after_2055_runs_with_fewer_emigrations(scenario: Coverage) -> None:
    """Emigration is a fixed number up to the limit of its rates (decision A-1.9): without
    immigrants the population shrinks, fewer persons leave than the parameter says, and the run
    goes on to 2130 (chapter «Grenzen»)."""
    parameters = with_sliders(scenario, immigration_after_2055=0)
    yearly = run(parameters).yearly
    assert yearly["fund"].notna().all()
    assert yearly["population_total"].min() > 0
    assert yearly["emigration"].iloc[-1] < parameters["emigration"][-1] / 2


@pytest.mark.parametrize("scenario", ["base", "low", "high"])
def test_the_most_emigrants_after_2055_run_in_every_scenario(scenario: Coverage) -> None:
    top = slider_range("emigration_after_2055")[1]
    assert run(with_sliders(scenario, emigration_after_2055=top)).yearly["fund"].notna().all()


@pytest.mark.parametrize("name", ["life_expectancy_shift_men", "life_expectancy_shift_women"])
def test_the_largest_shift_of_life_expectancy_stops_high_at_the_guard(name: str) -> None:
    """Scenario «hoch» with the largest shift after 2055: after 2075 the mortality misses the path
    by more than the tolerance, and the guard stops the run (Entscheid A-3.8)."""
    top = slider_range(name)[1]
    with pytest.raises(ValueError, match="Lebenserwartung bei Geburt nach 2075"):
        run(with_sliders("high", **{name: top}))
    for scenario in ("base", "low"):
        assert run(with_sliders(scenario, **{name: top})).yearly["fund"].notna().all()


@pytest.mark.parametrize("scenario", ["base", "low", "high"])
def test_pensions_above_the_persons_of_an_age_stay_below_a_thousandth(scenario: str) -> None:
    """Observed take-up above 100 percent among the oldest goes on (Entscheid C-1.2): more
    old-age pensions than persons in some ages, but in every year fewer than one in a thousand
    pensions."""
    result = results(scenario)
    pensioners = result.benefits.pensioners
    excess = np.clip(pensioners - result.demography.population.population, 0, None)
    share = excess.sum(axis=(1, 2)) / pensioners.sum(axis=(1, 2))
    assert excess[0].sum() > 0
    assert share.max() < 1e-3
