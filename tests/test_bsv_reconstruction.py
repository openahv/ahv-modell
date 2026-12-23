"""BSV reconstruction (Entscheid D-4.5).

Every published assumption of the BSV that the model uses as input moves by −0.05, 0 or +0.05
percentage points, inside its rounding. The full grid has 729 combinations; 35 of them keep every
threshold of 2026–2040. A finer grid of 0.01 points then gives the smallest shift that does: −0.02
points for inflation, real wages and both structural factors. The scenario file holds it.
"""

from collections.abc import Callable
from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model import bsv_reconstruction, paths
from ahv_model.bsv_reconstruction import (
    CONTINUATIONS,
    CONTRIBUTIONS,
    FINE_STEP,
    LARGEST_SHIFT,
    SHIFTED,
    Attempt,
    attempt,
    best_attempt,
    finer_search,
    grid,
    search,
    shifted,
)
from ahv_model.model import load_inputs
from ahv_model.parameters import ResolvedParameters, load_parameter_set, load_scenario
from ahv_model.sources import load_sources
from ahv_model.validation import compare_contributions_with_bsv, implied_structural_factor_of_bsv

SCENARIO_FILE = paths.SCENARIOS_DIR / "bsv_nachbau.yaml"
FOUND: dict[str, float] = dict(
    zip(SHIFTED, (-0.0002, -0.0002, -0.0002, -0.0002, 0.0, 0.0), strict=True)
)
"""The reconstruction: inflation, real wages and both structural factors 0.02 points lower."""


@cache
def inputs(scenario: str) -> ResolvedParameters:
    return load_inputs(SCENARIO_FILE if scenario == "bsv_nachbau" else scenario)


def test_reconstruction_compares_with_the_reference_scenario_of_the_bsv() -> None:
    nachbau = inputs("bsv_nachbau")
    assert nachbau.scenario == "bsv_nachbau"
    assert nachbau.official_scenario == "base"


@pytest.mark.parametrize("name", SHIFTED)
def test_each_assumption_moves_by_its_shift_from_2026_on(name: str) -> None:
    """−0.02 percentage points or nothing from 2026 on, also in the continuation after 2040."""
    base, nachbau = inputs("base"), inputs("bsv_nachbau")
    later = base.years >= 2026
    for target in (name, CONTINUATIONS[name]):
        difference = nachbau[target] - base[target]
        valued = later & np.isfinite(base[target])
        assert np.allclose(difference[valued], FOUND[name], atol=1e-12), target


@pytest.mark.parametrize("name", ["inflation", "real_wage_growth"])
def test_measured_values_up_to_2025_stay(name: str) -> None:
    """Inflation and real wages are measured up to 2025 and are not shifted."""
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    scenario = load_scenario(SCENARIO_FILE, parameter_set, sources)
    in_file = scenario.overrides[name].spec
    in_base = parameter_set[name].base_spec
    assert isinstance(in_file, dict) and isinstance(in_base, dict)
    measured = {year: value for year, value in in_base.items() if year <= 2025}
    assert {year: in_file[year] for year in measured} == measured


def test_vat_growth_up_to_2025_is_in_the_back_calculation_only() -> None:
    """The growth of the VAT 2016–2025 (nominal GDP) is an assumption of the back-calculation
    (Entscheid D-1.2): every back-calculation file carries the same values for its years,
    the base case has no support year before 2026, and the reconstruction leaves the VAT alone."""
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    base_years = parameter_set["vat_real_growth"].base_spec
    assert isinstance(base_years, dict) and min(base_years) == 2026
    assert "vat_real_growth" not in load_scenario(SCENARIO_FILE, parameter_set, sources).overrides
    files = sorted(paths.SCENARIOS_DIR.glob("rueckrechnung_*.yaml"))
    paths_by_file = {}
    for file in files:
        spec = load_scenario(file, parameter_set, sources).overrides["vat_real_growth"].spec
        assert isinstance(spec, dict)
        paths_by_file[file.name] = spec
    first = paths_by_file["rueckrechnung_2015.yaml"]
    assert sorted(first) == list(range(2016, 2026))
    for name, spec in paths_by_file.items():
        assert spec == first, name


@cache
def full_grid() -> list[Attempt]:
    """The 729 runs of the grid, once per test session."""
    return grid(inputs("base"))


def test_the_grid_has_every_combination_of_three_steps() -> None:
    combinations = {tuple(a.shifts[name] for name in SHIFTED) for a in full_grid()}
    assert len(combinations) == len(full_grid()) == 3 ** len(SHIFTED)
    assert {shift for combination in combinations for shift in combination} == {
        -LARGEST_SHIFT,
        0.0,
        LARGEST_SHIFT,
    }


def test_35_of_729_combinations_keep_every_threshold() -> None:
    """Without a shift the fund (1.64 times its threshold) and the contributions (1.10) miss theirs.
    The best attempt lowers real wages, the structural factor of the men, the VAT and the return
    by 0.05 points; the largest use of a threshold is then 0.66."""
    assert sum(a.holds for a in full_grid()) == 35
    unshifted = next(a for a in full_grid() if a.sum_of_shifts == 0)
    assert unshifted.usage[("fund", "konstante Preise 2025")] == pytest.approx(1.6386, abs=1e-4)
    assert unshifted.usage[CONTRIBUTIONS] == pytest.approx(1.0957, abs=1e-4)
    assert set(unshifted.usage[unshifted.usage > 1].index.get_level_values("quantity")) == {
        "fund",
        "contributions",
    }
    best = best_attempt(full_grid())
    lowered = {"real_wage_growth", "structural_factor_men", "vat_real_growth", "fund_real_return"}
    assert best.shifts == {name: -LARGEST_SHIFT * (name in lowered) for name in SHIFTED}
    assert best.largest_use == pytest.approx(0.6649, abs=1e-4)


def test_the_reconstruction_is_the_smallest_shift_that_keeps_every_threshold() -> None:
    """No combination holds with a largest shift of 0.01 points. With 0.02 points the smallest sum
    that holds is 0.08: inflation, real wages and both structural factors. The fund uses 98.9
    percent of its threshold, every other quantity less than 70."""
    chosen = finer_search(inputs("base"), full_grid())
    assert chosen.shifts == pytest.approx(FOUND, abs=1e-12)
    assert chosen.holds
    assert chosen.usage[("fund", "konstante Preise 2025")] == pytest.approx(0.9892, abs=1e-4)
    assert chosen.usage.drop("fund").max() < 0.7


def test_contributions_are_one_of_the_thresholds() -> None:
    """The threshold of the contributions (prices of 2025) counts like the others."""
    measured = attempt(inputs("base"), FOUND).usage[CONTRIBUTIONS]
    comparison = compare_contributions_with_bsv(shifted(inputs("base"), FOUND))
    expected = float((comparison["deviation"].abs() / comparison["limit"]).max())
    assert measured == pytest.approx(expected, rel=1e-12)


def _fake(shifts: list[float], use: float) -> Attempt:
    names = ["quantity", "price_basis", "year"]
    index = pd.MultiIndex.from_tuples([("fund", "laufende Preise", 2040)], names=names)
    return Attempt(
        shifts=dict(zip(SHIFTED, shifts, strict=True)), by_year=pd.Series([use], index=index)
    )


def test_the_best_attempt_has_the_smallest_largest_use_then_the_smallest_sum() -> None:
    s = LARGEST_SHIFT
    low_use = _fake([s, s, s, s, s, s], 1.1)
    same_use_fewer_shifts = _fake([s, 0, 0, 0, 0, 0], 1.1)
    high_use = _fake([0, 0, 0, 0, 0, 0], 1.3)
    assert best_attempt([high_use, low_use]) is low_use
    assert best_attempt([low_use, same_use_fewer_shifts, high_use]) is same_use_fewer_shifts


def _hand_example(start: float) -> Callable[[object, dict[str, float]], Attempt]:
    """A model with one threshold. In hundredths of a point its use is the start plus 0.04, 0.045,
    0.05 and 0.06 times the first four shifts. The rounding of the minimum pension adds 0.03 as soon
    as real wages fall by two hundredths."""

    def run_by_hand(parameters: object, shifts: dict[str, float]) -> Attempt:
        steps = [round(shift / FINE_STEP) for shift in shifts.values()]
        use = start + sum(np.multiply(steps[:4], [0.04, 0.045, 0.05, 0.06]))
        return _fake(list(shifts.values()), use + 0.03 * (steps[1] <= -2))

    return run_by_hand


def test_the_finer_search_follows_the_rule_in_a_hand_example(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Start 1.29. One hundredth each: 1.29 − 0.195 = 1.095, too much. With two hundredths the sum
    must be 6: (0, −2, −2, −2) gives 1.29 − 0.31 + 0.03 = 1.01 and fails only because of the
    rounding, (−2, 0, −2, −2) gives 0.99, (−1, −1, −2, −2) gives 0.985 and wins."""
    monkeypatch.setattr(bsv_reconstruction, "attempt", _hand_example(1.29))
    found = search(inputs("base"))
    assert len(found.attempts) == 729
    assert found.chosen is not None
    steps = [round(shift / FINE_STEP) for shift in found.chosen.shifts.values()]
    assert steps == [-1, -1, -2, -2, 0, 0]
    assert found.chosen.largest_use == pytest.approx(0.985)


def test_without_a_combination_that_holds_there_is_no_reconstruction(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Start 2.5: even five hundredths each leave 2.5 − 0.975 + 0.03 = 1.555."""
    monkeypatch.setattr(bsv_reconstruction, "attempt", _hand_example(2.5))
    found = search(inputs("base"))
    assert found.chosen is None
    assert best_attempt(found.attempts).largest_use == pytest.approx(1.555)


def test_the_file_is_the_reconstruction() -> None:
    file = attempt(inputs("bsv_nachbau"), {})
    np.testing.assert_allclose(file.by_year, attempt(inputs("base"), FOUND).by_year, atol=1e-12)
    assert file.holds


def test_structural_factor_implied_by_the_tables_of_the_bsv_is_lower() -> None:
    """2026–2037 between 0.30 and 0.39 percent a year; the model weights the published to 0.41.

    Hand check for 2026: contributions of the BSV grow by the ratio of the two years; divided by
    1.008 (labour force) and 1.004 (real wages) the rest is 0.33 percent.
    """
    implied = implied_structural_factor_of_bsv(inputs("base")).set_index("year")
    assert implied.loc[2026, "implied"] == pytest.approx(0.0033, abs=0.00005)
    assert implied.loc[2026:2037, "implied"].min() == pytest.approx(0.0030, abs=0.00006)
    assert implied.loc[2026:2037, "implied"].max() == pytest.approx(0.0039, abs=0.00006)
    assert implied.loc[2038, "implied"] == pytest.approx(0.0016, abs=0.00006)
    assert np.allclose(implied["weighted"], 0.00408)
    assert (implied["implied"] < implied["weighted"]).all()
