"""BSV reconstruction (Entscheid D-4.5).

Every published assumption of the BSV that the model uses as input moves by −0.05, 0 or +0.05
percentage points, inside its rounding. The full grid has 729 combinations; none keeps every
threshold of 2026–2040, so the search finds no reconstruction. The scenario file holds the best
attempt: the combination whose largest use of a threshold is smallest.
"""

from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model import bsv_reconstruction, paths
from ahv_model.bsv_reconstruction import (
    CONTINUATIONS,
    CONTRIBUTIONS,
    LARGEST_SHIFT,
    SHIFTED,
    Attempt,
    attempt,
    best_attempt,
    grid,
    search,
    shifted,
)
from ahv_model.model import load_inputs
from ahv_model.parameters import ResolvedParameters, load_parameter_set, load_scenario
from ahv_model.sources import load_sources
from ahv_model.validation import compare_contributions_with_bsv, implied_structural_factor_of_bsv

SCENARIO_FILE = paths.SCENARIOS_DIR / "bsv_nachbau.yaml"


@cache
def inputs(scenario: str) -> ResolvedParameters:
    return load_inputs(SCENARIO_FILE if scenario == "bsv_nachbau" else scenario)


def test_reconstruction_compares_with_the_reference_scenario_of_the_bsv() -> None:
    nachbau = inputs("bsv_nachbau")
    assert nachbau.scenario == "bsv_nachbau"
    assert nachbau.official_scenario == "base"


@pytest.mark.parametrize("name", SHIFTED)
def test_each_assumption_moves_down_by_the_largest_shift_from_2026_on(name: str) -> None:
    """−0.05 percentage points from 2026 on, also in the continuation after 2040."""
    base, nachbau = inputs("base"), inputs("bsv_nachbau")
    later = base.years >= 2026
    for target in (name, CONTINUATIONS[name]):
        difference = nachbau[target] - base[target]
        valued = later & np.isfinite(base[target])
        assert np.allclose(difference[valued], -LARGEST_SHIFT, atol=1e-12), target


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
    and neither the base case nor the reconstruction has a support year before 2026."""
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    base_years = parameter_set["vat_real_growth"].base_spec
    assert isinstance(base_years, dict) and min(base_years) == 2026
    nachbau = load_scenario(SCENARIO_FILE, parameter_set, sources).overrides["vat_real_growth"].spec
    assert isinstance(nachbau, dict) and min(nachbau) == 2026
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


def test_no_combination_keeps_every_threshold() -> None:
    """The best attempt moves all six assumptions down by 0.05 points. Binding is the expenditure
    at current prices: 1.32 times its threshold; the fund follows with 1.25 times at current
    prices and 1.29 at prices of 2025."""
    assert not any(a.holds for a in full_grid())
    best = best_attempt(full_grid())
    assert best.shifts == dict.fromkeys(SHIFTED, -LARGEST_SHIFT)
    assert best.usage[("fund", "laufende Preise")] == pytest.approx(1.2547, abs=1e-4)
    assert best.usage[("fund", "konstante Preise 2025")] == pytest.approx(1.2877, abs=1e-4)
    assert float(best.usage.max()) == pytest.approx(1.3196, abs=1e-4)


def test_search_returns_every_attempt_when_none_holds(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(bsv_reconstruction, "grid", lambda parameters: full_grid())
    assert search(inputs("base")) == full_grid()


def test_contributions_are_one_of_the_thresholds() -> None:
    """The threshold of the contributions (prices of 2025) counts like the others."""
    shifts: dict[str, float] = {name: -LARGEST_SHIFT for name in SHIFTED}
    measured = attempt(inputs("base"), shifts).usage[CONTRIBUTIONS]
    comparison = compare_contributions_with_bsv(shifted(inputs("base"), shifts))
    expected = float((comparison["deviation"].abs() / comparison["limit"]).max())
    assert measured == pytest.approx(expected, rel=1e-12)


def _fake(shifts: list[float], use: float) -> Attempt:
    usage = pd.Series({("fund", "laufende Preise"): use})
    return Attempt(shifts=dict(zip(SHIFTED, shifts, strict=True)), usage=usage)


def test_the_best_attempt_has_the_smallest_largest_use_then_the_smallest_sum() -> None:
    s = LARGEST_SHIFT
    low_use = _fake([s, s, s, s, s, s], 1.1)
    same_use_fewer_shifts = _fake([s, 0, 0, 0, 0, 0], 1.1)
    high_use = _fake([0, 0, 0, 0, 0, 0], 1.3)
    assert best_attempt([high_use, low_use]) is low_use
    assert best_attempt([low_use, same_use_fewer_shifts, high_use]) is same_use_fewer_shifts


def test_a_holding_combination_asks_for_the_finer_grid(monkeypatch: pytest.MonkeyPatch) -> None:
    """If a combination holds, the search stops instead of reporting the coarse grid."""
    holding = _fake([0, 0, 0, 0, 0, 0], 0.5)
    failing = _fake([LARGEST_SHIFT, 0, 0, 0, 0, 0], 1.2)
    monkeypatch.setattr(bsv_reconstruction, "grid", lambda parameters: [failing, holding])
    with pytest.raises(NotImplementedError, match="0,01"):
        search(inputs("base"))


def test_the_file_is_the_best_attempt_of_the_grid() -> None:
    file = attempt(inputs("bsv_nachbau"), {})
    best = best_attempt(full_grid())
    np.testing.assert_allclose(file.usage.to_numpy(), best.usage.to_numpy(), rtol=1e-9)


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
