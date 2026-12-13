"""Pairs of Decembers for the ageing factors, checked against the minimum pension.

Decision C-3.8: the pairs may not straddle a pension adjustment. For an odd
base year they are the four years before it; for an even base year they move back by a year. If
too few pairs qualify, the model stops with a clear message instead of computing on silently.
"""

from __future__ import annotations

from dataclasses import replace

import numpy as np
import pytest

from ahv_model import paths
from ahv_model.benefits.pension_level import ageing_pairs
from ahv_model.docs_longterm import variant_scenario
from ahv_model.model import load_inputs, run
from ahv_model.parameters import load_parameter_set, resolve
from ahv_model.sources import load_sources
from ahv_model.tables import load_tables

YEARS = np.arange(2011, 2027)
"""Decembers of the statistics in the examples."""
MINIMUM = {
    2011: 1160.0, 2012: 1160.0, 2013: 1170.0, 2014: 1170.0, 2015: 1175.0, 2016: 1175.0,
    2017: 1175.0, 2018: 1175.0, 2019: 1185.0, 2020: 1185.0, 2021: 1195.0, 2022: 1195.0,
    2023: 1225.0, 2024: 1225.0, 2025: 1260.0, 2026: 1260.0,
}  # fmt: skip
"""Minimum pensions 2011 to 2026 (AHV statistics and ordinances, as in ``parameters/base.yaml``)."""


@pytest.mark.parametrize(
    ("base_year", "firsts"),
    [
        (2015, [2011, 2013]),
        (2017, [2013, 2015]),
        (2019, [2015, 2017]),
        (2025, [2021, 2023]),
        # 2026: (2022, 2023) and (2024, 2025) straddle the adjustments of 2023 and 2025.
        (2026, [2021, 2023]),
        # 2018: (2016, 2017) qualifies, as no adjustment came in 2017; then (2013, 2014).
        (2018, [2013, 2016]),
    ],
)
def test_pairs_lie_between_two_adjustments(base_year: int, firsts: list[int]) -> None:
    history = {year: value for year, value in MINIMUM.items() if year < base_year}
    assert ageing_pairs(YEARS, history, base_year, 2) == firsts


def test_too_few_pairs_stop_the_model_with_a_message() -> None:
    """Without the minimum pension before the base year no pair can be checked."""
    with pytest.raises(ValueError, match="Altersfaktoren für das Basisjahr 2026"):
        ageing_pairs(YEARS, {}, 2026, 2)
    yearly = {year: 1000.0 + 10 * year for year in range(2011, 2026)}
    with pytest.raises(ValueError, match="gefunden 0"):
        ageing_pairs(YEARS, yearly, 2026, 2)


def test_the_base_case_would_choose_the_right_pairs_for_the_base_year_2026() -> None:
    """With the statistics and the minimum pension of the base case, an update to 2026 takes
    2021/22 and 2023/24, not 2022/23 and 2024/25."""
    parameters = load_inputs("base")
    statistics = parameters.tables["old_age_pensions_switzerland"].years
    history = {
        **parameters.history["minimum_pension"],
        2025: parameters.at_start("minimum_pension"),
    }
    assert ageing_pairs(statistics, parameters.history["minimum_pension"], 2025, 2) == [2021, 2023]
    assert ageing_pairs(statistics, history, 2026, 2) == [2021, 2023]


BACK_CALCULATION = ("rueckrechnung_2015", "rueckrechnung_2017", "rueckrechnung_2019",
                    "rueckrechnung_2021", "rueckrechnung_2023")  # fmt: skip
"""The files of the back-calculation, one per odd base year."""


@pytest.mark.parametrize("name", ["base", *BACK_CALCULATION])
def test_every_odd_base_year_takes_the_four_years_before_it(name: str) -> None:
    """With the history resolved from the files, every base year so far keeps its pairs."""
    target = "base" if name == "base" else paths.SCENARIOS_DIR / f"{name}.yaml"
    parameters = load_inputs(target)
    base_year = int(parameters.years[0])
    statistics = parameters.tables["old_age_pensions_switzerland"].years
    history = parameters.history["minimum_pension"]
    assert ageing_pairs(statistics, history, base_year, 2) == [base_year - 4, base_year - 2]


def test_one_pair_is_not_enough() -> None:
    """Base year 2014: only 2011/12 has the same minimum pension (2012/13 straddles 2013)."""
    history = {year: value for year, value in MINIMUM.items() if year < 2014}
    with pytest.raises(ValueError, match="gefunden 1"):
        ageing_pairs(YEARS, history, 2014, 2)


def test_the_run_stops_without_the_history() -> None:
    """The model stops with the message, it does not compute on with other pairs."""
    parameters = load_inputs("base")
    without = replace(parameters, history={"minimum_pension": {}})
    with pytest.raises(ValueError, match="Altersfaktoren für das Basisjahr 2025"):
        run(without)


def test_a_slider_on_the_minimum_pension_keeps_the_observed_history() -> None:
    """A slider sets one value for every year; the past stays observed (decision C-3.8)."""
    base = load_inputs("base")
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    tables = load_tables(parameter_set, sources, paths.REPO_ROOT)
    scenario = variant_scenario(parameter_set["minimum_pension"], 1300.0)
    moved = resolve(parameter_set, scenario, tables)
    assert moved.history == base.history
    run(moved)


def test_the_history_ends_with_the_last_support_year() -> None:
    """After the last support year the path holds its value; that is no observed December."""
    parameters = load_inputs("base")
    spec = load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE))[
        "minimum_pension"
    ].spec_for("base")
    assert isinstance(spec, dict)
    history = parameters.history["minimum_pension"]
    assert min(history) == min(spec)
    assert max(history) == min(int(parameters.years[0]) - 1, max(spec))
