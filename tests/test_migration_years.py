"""Contribution years of who migrates in addition (Entscheid C-6.6, @eq-beitragsjahre-wanderung)."""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model import demography, paths
from ahv_model.benefits.emigrants import share_paid_at
from ahv_model.demography import population_for_comparison
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters


@cache
def inputs(name: str = "base") -> ResolvedParameters:
    official = name in ("base", "low", "high")
    return load_inputs(name if official else paths.SCENARIOS_DIR / f"{name}.yaml")


@cache
def yearly(name: str = "base", rule: float = 1.0, **settings: float) -> pd.DataFrame:
    parameters = inputs(name)
    values = dict(parameters.values)
    values["migration_by_contribution_years"] = np.full(len(parameters.years), rule)
    for setting, value in settings.items():
        values[setting] = np.where(parameters.years > 2025, value, parameters[setting])
    return run(replace(parameters, values=values)).yearly


def test_who_leaves_takes_only_the_years_after_the_move_away() -> None:
    """1000 persons leave at the age of 35: 30 years each are missing, 30,000 of 41.8 behind a mean
    pension, so 718 mean pensions fall away. The model takes 1000 away in Switzerland and gives
    back 282. At 70 no year is missing, at 21 a full career of 44 years."""
    kept = share_paid_at(inputs(), 111, 65)
    assert 1000 * (1 - kept[35]) == pytest.approx(30_000 / 41.8)
    assert kept[70] == 1
    assert kept[21] == pytest.approx(1 - 44 / 41.8)
    assert kept[10] == kept[21]


@pytest.mark.parametrize("scenario", ["base", "low", "high"])
def test_the_scenarios_of_the_bfs_stay_as_they_are(scenario: str) -> None:
    with_rule, without = yearly(scenario), yearly(scenario, 0.0)
    assert (with_rule["old_age_pensions_migration"] == 0).all()
    assert with_rule.equals(without)


@pytest.mark.parametrize("scenario", ["base", "low", "high"])
def test_only_a_deviation_of_the_population_needs_a_second_population(
    monkeypatch: pytest.MonkeyPatch, scenario: str
) -> None:
    """The model projects the population once in the scenarios of the BFS, and also if only the
    structural factor or the minimum pension is another one: module A reads neither. The paths of the
    structural factor came among those of the scenario in December 2026, without a value in the base
    year: the comparison took every run for a deviation, projected two more populations and left
    rounding of 1e-13 in the pensions."""
    projected: list[int] = []

    def counted(inputs: demography.DemographyInputs) -> demography.Population:
        projected.append(1)
        return project(inputs)

    project = demography.project_population
    monkeypatch.setattr(demography, "project_population", counted)
    parameters = inputs(scenario)
    after_the_start = np.where(parameters.years > parameters.years[0], 1.1, 1.0)
    unread = ["structural_factor_men", "structural_factor_women", "minimum_pension"]
    counts = {}
    for name in ("", *unread, "emigration"):
        change = {name: parameters[name] * after_the_start} if name else {}
        projected.clear()
        run(replace(parameters, values={**parameters.values, **change}))
        counts[name] = len(projected)
    assert [counts[name] for name in ("", *unread)] == [1, 1, 1, 1]
    assert counts["emigration"] == 3  # the run, the scenario and the comparison


def test_the_comparison_has_the_births_of_the_run_and_the_rates_of_the_scenario() -> None:
    """With the birth rate 1.28 the run keeps 120,000 emigrations; at the rates of the scenario fewer
    leave, because there are fewer children. Births and deaths by age stay those of the run."""
    parameters = inputs("geburtenrate_alternativ_basis")
    demography = run(parameters).demography
    usual = population_for_comparison(parameters, demography)
    assert usual is not None
    leaving = usual.emigrants[2100 - 2025].sum()
    assert demography.population.emigrants[2100 - 2025].sum() == pytest.approx(120_000)
    assert 80_000 < leaving < 118_000
    assert population_for_comparison(inputs(), run(inputs()).demography) is None


def test_more_emigration_costs_more_and_fewer_births_too() -> None:
    """Old rule against new: with 180,000 emigrations, with 130,000 immigrations and with the birth
    rate 1.28 the fund of 2070 stands lower, with 200,000 immigrations higher."""
    cases: list[tuple[str, dict[str, float], int]] = [
        ("base", {"emigration": 180_000.0}, -1),
        ("base", {"immigration": 130_000.0}, -1),
        ("base", {"immigration": 200_000.0}, 1),
        ("geburtenrate_alternativ_basis", {}, -1),
    ]
    for name, settings, sign in cases:
        change = (
            yearly(name, **settings)["fund_ratio"] - yearly(name, 0.0, **settings)["fund_ratio"]
        )
        assert np.sign(change[2070]) == sign, (name, settings)
