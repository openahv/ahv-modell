"""Survivors', children's and supplementary pensions, pensions abroad and commuters (decisions C-2, C-6)."""

from dataclasses import replace
from functools import cache

import numpy as np
import pytest

from ahv_model import paths
from ahv_model.benefits.abroad import (
    commuter_share,
    commuter_supplement,
    lag_ages,
    mean_age,
    share_with_history,
)
from ahv_model.benefits.pension_level import deviation_of_the_structure, following_the_structure
from ahv_model.benefits.survivors import (
    death_rate_from,
    deaths_between,
    running_off,
    stock_with_inflow,
)
from ahv_model.model import Results, load_inputs, run
from ahv_model.parameters import load_parameter_set
from ahv_model.reference import ReferenceValueError
from ahv_model.scenarios import SENSITIVITY_FILE, range_scenarios
from ahv_model.sources import load_sources
from tests.helpers import load_script

# One year, two sexes, four ages; reference age 2.5 for both: ages 0 and 1 below it fully, age 2
# by half, age 3 not.
Q = np.array([[[0.1, 0.2, 0.3, 0.4], [0.05, 0.1, 0.15, 0.2]]])
P = np.array([[[100.0, 200.0, 300.0, 400.0], [10.0, 20.0, 30.0, 40.0]]])
BOUND = np.full((1, 2, 4), 2.5)


def test_deaths_between_count_the_ages_below_the_bound_by_their_share() -> None:
    """Men from age 1: 0.2 · 200 + ½ · 0.3 · 300 = 40 + 45 = 85; women 0.1 · 20 + ½ · 0.15 · 30 =
    2 + 2.25 = 4.25."""
    assert deaths_between(Q, P, 1, BOUND)[0] == pytest.approx([85.0, 4.25])


def test_death_rate_from_the_bound_counts_the_rest_of_the_ages() -> None:
    """Men: (½ · 0.3 · 300 + 0.4 · 400) / (½ · 300 + 400) = (45 + 160) / 550; women
    (½ · 0.15 · 30 + 0.2 · 40) / (15 + 40) = (2.25 + 8) / 55."""
    assert death_rate_from(Q, P, BOUND)[0] == pytest.approx([205 / 550, 10.25 / 55])


def test_stock_with_inflow_keeps_the_start_before_the_first_year_then_adds_and_loses() -> None:
    """Start 10, inflow 2, exit 1/2, driver 1, 1, 2, 1 from 2027 on: 2026 stays 10;
    2027: 10 · ½ + 2 · 2/1 = 9; 2028: 9 · ½ + 2 = 6.5."""
    years = np.array([2025, 2026, 2027, 2028])
    stock = stock_with_inflow(
        10.0, 2.0, np.full(4, 0.5), np.array([1.0, 1.0, 2.0, 1.0]), 2027, years
    )
    assert stock == pytest.approx([10.0, 10.0, 9.0, 6.5])


def test_running_off_loses_the_same_share_every_year() -> None:
    """100 · 0.9^t: 100, 90, 81."""
    assert running_off(100.0, np.full(3, 0.1)) == pytest.approx([100.0, 90.0, 81.0])


def test_commuter_share_weights_the_commuters_with_the_fte_per_person() -> None:
    """φ = (0.9, 0.6); commuters (10, 20); volume (100, 50): (9 + 12) / 150 = 0.14."""
    share = commuter_share(
        np.array([[10.0, 20.0]]),
        np.array([[100.0, 100.0]]),
        np.array([[90.0, 60.0]]),
        np.array([[100.0, 50.0]]),
    )
    assert share == pytest.approx([0.14])


def test_share_before_the_base_year_is_the_observed_share_scaled_to_the_model() -> None:
    """Observed 0.04 (2023), 0.05 (2024), 0.06 (2025); model 0.09 in 2025, so the factor is 1.5:
    0.06 and 0.075 before; the model years as they are."""
    share = share_with_history(
        np.array([0.09, 0.1]),
        np.array([2025, 2026]),
        np.array([0.04, 0.05, 0.06]),
        np.array([2023, 2024, 2025]),
    )
    assert share == pytest.approx({2023: 0.06, 2024: 0.075, 2025: 0.09, 2026: 0.1})


def test_commuter_supplement_adds_the_rise_of_the_lagged_share_after_the_trend() -> None:
    """T = 2026, L = 2: 2027 gets s(2025) − s(2024) = 0.01, 2028 gets s(2026) − s(2024) = 0.03;
    times the pensions in Switzerland (100 and 200)."""
    share = {2024: 0.05, 2025: 0.06, 2026: 0.08, 2027: 0.1, 2028: 0.1}
    years = np.array([2025, 2026, 2027, 2028])
    pensions = np.array([[100.0, 200.0]] * 4)
    added = commuter_supplement(pensions, share, years, 2026, 2)
    assert added[:2] == pytest.approx(np.zeros((2, 2)))
    assert added[2] == pytest.approx([1.0, 2.0])
    assert added[3] == pytest.approx([3.0, 6.0])


def test_commuter_supplement_stops_before_the_observed_years() -> None:
    """T = 2025, L = 3: T − L = 2022 lies before the first share (2024); no value is held."""
    share = {2024: 0.05, 2025: 0.06, 2026: 0.08, 2027: 0.1, 2028: 0.1}
    years = np.array([2025, 2026, 2027, 2028])
    with pytest.raises(ValueError, match=r"T − L = 2022 liegt vor dem ersten Jahr .*\(2024\)"):
        commuter_supplement(np.ones((4, 2)), share, years, 2025, 3)
    added = commuter_supplement(np.ones((4, 2)), share, years, 2026, 2)  # T − L = 2024: allowed
    assert added[-1, 0] == pytest.approx(0.08 - 0.05)


def test_a_slider_pair_that_reaches_before_the_series_stops_the_run() -> None:
    """T = 2025 and L = 40 would need s(1985); the observed series starts 1991."""
    base = load_inputs("base")
    values = {
        **base.values,
        "pension_trend_last_year": np.full(len(base.years), 2025.0),
        "commuter_pension_lag": np.full(len(base.years), 40.0),
    }
    with pytest.raises(ValueError, match=r"T − L = 1985 liegt vor dem ersten Jahr .*\(1991\)"):
        run(replace(base, values=values))


def test_commuter_supplement_is_negative_when_the_share_falls() -> None:
    """T = 2024, L = 1: 2025 gets s(2024) − s(2023) = 0, 2026 gets s(2025) − s(2023) = −0.01."""
    share = {2023: 0.06, 2024: 0.06, 2025: 0.05, 2026: 0.04}
    added = commuter_supplement(np.ones((3, 2)), share, np.array([2024, 2025, 2026]), 2024, 1)
    assert added[:, 0] == pytest.approx([0.0, 0.0, -0.01])


# ---------------------------------------------------------------------------------------------
# In the model
# ---------------------------------------------------------------------------------------------


@cache
def results(scenario: str) -> Results:
    return run(load_inputs(scenario))


def test_the_parts_of_the_base_year_add_up_to_the_statistics() -> None:
    """Widows, widowers and orphans are the survivors' pensions; children's and supplementary
    pensions the rest, as in the cube of 2025."""
    yearly = results("base").yearly
    survivors = yearly[["widow_pensions", "widower_pensions", "orphan_pensions"]].sum(axis=1)
    assert survivors.to_numpy() == pytest.approx(yearly["survivor_pensions"].to_numpy())
    assert yearly["spouse_supplements"].to_numpy()[0] > 0
    assert (yearly["spouse_supplements"].diff().to_numpy()[1:] < 0).all()


def test_the_widowers_after_the_ruling_grow_towards_inflow_over_exit_rate() -> None:
    """E(t) = E(t − 1)(1 − x) + z · D/D₀ tends to z/x times the driver: the stock rises after 2025
    and slows down."""
    after = results("base").yearly["widower_pensions_after_ruling"].to_numpy()
    growth = np.diff(after)
    assert (growth[:20] > 0).all()
    assert growth[1] > growth[15]


def test_commuters_change_the_pensions_abroad_only_after_the_trend() -> None:
    """The lag of the commuters acts only after 2040: up to 2040 the pensions abroad are the same
    with 15 and 35 years, later not."""
    base = load_inputs("base")
    by_lag = {}
    for lag in (15.0, 35.0):
        values = {**base.values, "commuter_pension_lag": np.full(len(base.years), lag)}
        by_lag[lag] = run(replace(base, values=values)).yearly["old_age_pensions_abroad"]
    assert by_lag[15.0].loc[:2040].to_numpy() == pytest.approx(by_lag[35.0].loc[:2040].to_numpy())
    assert abs(float(by_lag[15.0][2070]) / float(by_lag[35.0][2070]) - 1) > 0.001


# ---------------------------------------------------------------------------------------------
# New pensions follow the structural factor after the trend (decision C-3.7)
# ---------------------------------------------------------------------------------------------


def test_new_pension_grows_with_eta_times_the_structural_factor_up_to_the_maximum() -> None:
    """T = 2026, η = 0.5, σ = 0.1: 1.8 → 1.8 · 1.05 = 1.89 → min(2, 1.9845) = 1.9845 → min(2,
    2.083725) = 2; the year T and before stay."""
    years = np.array([2025, 2026, 2027, 2028, 2029])
    level = np.full((5, 2), 1.8)
    grown = following_the_structure(
        level, np.full(5, 0.5), np.full((5, 2), 0.1), np.zeros((5, 2)), np.full(5, 2.0), years, 2026
    )
    assert grown[:, 0] == pytest.approx([1.8, 1.8, 1.89, 1.9845, 2.0])


def test_a_deviation_of_the_structural_factor_moves_the_new_pension_before_the_trend_ends() -> None:
    """T = 2027, η = 0.5, men 0.02 above the scenario in 2026 and 2027: 1.5 → 1.5 · 1.01 = 1.515 →
    1.5 · 1.01² = 1.53015; after T the level grows with the whole factor, here 0. Women stay."""
    years = np.array([2025, 2026, 2027, 2028])
    apart = np.array([[0.02, 0.0]] * 4)
    grown = following_the_structure(
        np.full((4, 2), 1.5), np.full(4, 0.5), np.zeros((4, 2)), apart, np.full(4, 2.0), years, 2027
    )
    assert grown[:, 0] == pytest.approx([1.5, 1.515, 1.53015, 1.53015])
    assert grown[:, 1] == pytest.approx([1.5] * 4)


def test_a_higher_structural_factor_until_2040_raises_the_pensions_too() -> None:
    """0.2 points more in 2026 to 2040 lift the new pension of 2040 by (1 + η · 0.002)^15 − 1, not
    only the contributions; the three official scenarios have no deviation."""
    for scenario in ("base", "low", "high"):
        assert not deviation_of_the_structure(load_inputs(scenario)).any(), scenario
    base = load_inputs("base")
    more = np.where((base.years > 2025) & (base.years <= 2040), 0.002, 0.0)
    higher = {
        name: base[name] + more for name in ("structural_factor_men", "structural_factor_women")
    }
    before, after = run(base).yearly, run(replace(base, values={**base.values, **higher})).yearly
    factor = (1 + base.at_start("new_pension_structure_elasticity") * 0.002) ** 15
    for sex in ("men", "women"):
        column = after[f"new_pension_level_{sex}"] / before[f"new_pension_level_{sex}"]
        assert column[2040] == pytest.approx(factor, rel=1e-9), sex
    assert after["contributions"][2040] > before["contributions"][2040]
    assert after["expenditure"][2040] > before["expenditure"][2040]


def test_elasticity_of_the_parameter_is_that_of_the_pension_formula() -> None:
    """The script derives η from table T8 and Art. 34 AHVG; the parameter holds it to 4 decimals."""
    script = load_script("elastizitaet_neurente")
    try:
        derived = script.elasticity()
    except ReferenceValueError as error:  # original files only local
        pytest.skip(str(error))
    parameters = load_inputs("base")
    assert parameters.at_start("new_pension_structure_elasticity") == pytest.approx(
        derived, abs=5e-5
    )


def test_the_upper_elasticity_is_the_highest_of_a_single_pension_everywhere() -> None:
    """The slider, the range of the sensitivity and the run «Obergrenze» end at the highest
    elasticity of a single pension (decision C-3.7), rounded to three decimals."""
    highest = round(load_script("elastizitaet_neurente").maximum_elasticity(), 3)
    assert highest == pytest.approx(0.513)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE))
    slider = parameter_set["new_pension_structure_elasticity"].slider
    assert slider is not None and slider.max == pytest.approx(highest)
    ranges = range_scenarios(SENSITIVITY_FILE, parameter_set, load_sources(paths.SOURCES_FILE))
    high = ranges["new_pension_elasticity"][2]
    assert high.overrides["new_pension_structure_elasticity"].value == pytest.approx(highest)
    upper = load_inputs(paths.SCENARIOS_DIR / "neurente_elastizitaet_obergrenze.yaml")
    assert upper.at_start("new_pension_structure_elasticity") == pytest.approx(highest)


def test_the_lag_is_rounded_to_whole_years() -> None:
    """A lag of 30.6 years acts like 31, one of 30.4 like 30: rounded, not cut."""
    base = load_inputs("base")

    def abroad(lag: float) -> np.ndarray:
        values = {**base.values, "commuter_pension_lag": np.full(len(base.years), lag)}
        return run(replace(base, values=values)).yearly["old_age_pensions_abroad"].to_numpy()

    assert abroad(30.6) == pytest.approx(abroad(31.0))
    assert abroad(30.4) == pytest.approx(abroad(30.0))


def test_the_range_of_the_lag_is_its_slider() -> None:
    """The sensitivity shows the lag from one end of its slider to the other."""
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    slider = parameter_set["commuter_pension_lag"].slider
    assert slider is not None
    _, low, high = range_scenarios(SENSITIVITY_FILE, parameter_set, sources)["commuter_pension_lag"]
    assert low.overrides["commuter_pension_lag"].value == slider.min
    assert high.overrides["commuter_pension_lag"].value == slider.max


def test_the_lag_of_the_commuters_is_that_of_its_rule() -> None:
    """Decision C-6.3: L is the mean age of the pensioners minus that of the labour force, in
    whole years; the parameter holds the result of the script."""
    script = load_script("abstand_grenzgaenger")
    assert load_inputs("base").at_start("commuter_pension_lag") == script.lag()


def test_mean_age_counts_persons_by_age() -> None:
    """Two men aged 20 and one woman aged 22: (2 · 20 + 22) / 3 = 20.67; L of ages 75 and 42."""
    counts = np.array([[2.0, 0.0, 0.0], [0.0, 0.0, 1.0]])
    assert mean_age(counts, 20) == pytest.approx(62 / 3)
    pensioners = np.zeros((2, 80))
    pensioners[:, 75] = 1.0
    population = np.zeros((2, 80))
    population[:, 42] = 100.0
    participation = np.full((2, 50), 50.0)
    assert lag_ages(pensioners, 65, population, participation, 15) == pytest.approx((75.0, 42.0))


def test_variable_part_of_a_pension_follows_article_34() -> None:
    """m = 1260: 1500 → 1500 − 0.74 · 1260 = 567.6; 2000 → 2000 − 1.04 · 1260 = 689.6; minimum and
    maximum do not move."""
    script = load_script("elastizitaet_neurente")
    assert script.variable_part(1500.0) == pytest.approx(567.6)
    assert script.variable_part(2000.0) == pytest.approx(689.6)
    assert script.variable_part(1260.0) == 0.0
    assert script.variable_part(2520.0) == 0.0
