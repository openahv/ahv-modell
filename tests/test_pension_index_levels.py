"""The pension index rests on the fixed index levels of the law.

Catalog decision C-4.3: the next adjustment measures wages and prices from the levels at 100
points of the pension index (Art. 51ter para. 1bis AHVV: 1004 points of the wage index, 104.1 of
the price index), not from the model's own index of the base year. The observed levels of the base
year express them in the model's index
(:func:`ahv_model.benefits.pension_adjustment.index_reference`). The levels of the ordinances
belong to the test against the past.
"""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path

import numpy as np
import pytest

from ahv_model import paths
from ahv_model.benefits.pension_adjustment import last_change, minimum_pension_path
from ahv_model.hindcast import START_LEVELS, load_plan, rule_against_ordinances
from ahv_model.labour.income import index_from_growth, nominal_wage_growth
from ahv_model.model import load_inputs

SCENARIOS: list[str | Path] = [
    "base",
    "low",
    "high",
    *sorted(
        path
        for path in paths.SCENARIOS_DIR.glob("*.yaml")
        if not path.name.startswith("vergangenheit_")
    ),
]
"""Every scenario of the model besides the inputs of the test against the past."""

LEVELS = (
    ("pension_index_wage_component", "pension_index_wage_level"),
    ("pension_index_price_component", "pension_index_price_level"),
)


@pytest.mark.parametrize("scenario", SCENARIOS, ids=lambda s: Path(s).stem)
def test_the_levels_belong_to_the_same_ordinance_as_the_components(scenario: str | Path) -> None:
    """The levels change in the same year as the components and the pension index: an update
    that adds an ordinance without its index levels fails here. A back-calculation ends with its
    last ordinance (2025); the model adjusts nothing there, and its components come from the base
    case."""
    parameters = load_inputs(scenario)
    last = last_change(parameters["pension_index"])
    if last == len(parameters.years) - 1:
        return
    for component, level in LEVELS:
        assert last_change(parameters[component]) == last, component
        assert last_change(parameters[level]) == last, level


def test_the_base_case_measures_from_the_fixed_levels_of_the_law() -> None:
    """M(2029) = 0.5 · 100 · I_L(2028) · 2602/1004 + 0.5 · 100 · I_p(2028) · 211.6/104.1, with the
    model's own indices of 2028 (2025 = 1)."""
    parameters = load_inputs("base")
    inflation = parameters["inflation"]
    prices = index_from_growth(inflation)
    wages = index_from_growth(nominal_wage_growth(inflation, parameters["real_wage_growth"]))
    index, _ = minimum_pension_path(parameters, wages, prices)
    at = int(np.flatnonzero(parameters.years == 2029)[0])
    expected = 50 * wages[at - 1] * 2602 / 1004 + 50 * prices[at - 1] * 211.6 / 104.1
    assert index[at] == pytest.approx(expected, rel=1e-12)


def test_rule_meets_the_ordinances() -> None:
    """With every input actual, the rule of the base case hits the ordinances to 10 francs in
    every start year; measured from the index of the start year, as in the run of the plan, it
    misses them by up to 35 francs (start 2019)."""
    plan = load_plan()
    gaps = {}
    for index_from in ("start_year", "last_ordinance"):
        frame = rule_against_ordinances(replace(plan, index_from=index_from))
        gap = (frame["rule"] - frame["ordinance"]).abs()
        gaps[index_from] = gap.groupby(frame["start_year"]).max()
    assert gaps["start_year"].loc[2019] == 35
    assert gaps["start_year"].loc[2015] == 15
    assert (gaps["last_ordinance"] <= 10).all(), gaps["last_ordinance"].to_dict()


def test_the_run_of_the_plan_takes_the_index_of_the_start_year() -> None:
    """Each level at 100 points has its observed level and its component of the ordinance."""
    parameters = load_inputs("base")
    for base_level, (observed, component) in START_LEVELS.items():
        assert {base_level, observed, component} <= set(parameters.values)


@pytest.mark.parametrize(
    "path",
    sorted(paths.SCENARIOS_DIR.glob("vergangenheit_*.yaml")),
    ids=lambda p: Path(p).stem,
)
def test_every_file_of_the_past_brings_the_levels_of_its_ordinance(path: Path) -> None:
    """Each file of the test against the past sets the two levels of its last ordinance and the
    two observed levels of its start year; otherwise the values of the base case (2620, 2602)
    would hold silently."""
    from ahv_model.parameters import load_parameter_set, load_scenario
    from ahv_model.sources import load_sources

    registry = load_sources(paths.SOURCES_FILE)
    scenario = load_scenario(
        path, load_parameter_set(paths.BASE_PARAMETERS_FILE, registry), registry
    )
    for name in (
        "pension_index_wage_level",
        "pension_index_price_level",
        "wage_index_level_start",
        "price_index_level_start",
    ):
        assert name in scenario.overrides, name
