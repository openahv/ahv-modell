"""The reference age as one array for modules A, B and C (decision C-1.1)."""

from __future__ import annotations

from dataclasses import replace
from functools import cache
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.demography import number_of_ages
from ahv_model.model import Results, load_inputs, run
from ahv_model.parameters import (
    Parameter,
    ParameterError,
    ResolvedParameters,
    load_parameter_set,
    load_scenario,
)
from ahv_model.reference_age import current_law_reference_ages, reference_ages
from ahv_model.sources import load_sources
from tests.helpers import write_yaml

SLIDERS = ("reference_age_men", "reference_age_women")
BEHAVIOUR = ("reference_age_pass_through", "reference_age_pass_through_labour")
"""The shares of a rise of the reference age that reach claiming and working: assumptions with a
slider, no law of the base year (decision C-1.4)."""
EDGES = (60.0, 70.0)

LAW_OF_THE_BASE_YEAR = (
    "reference_age_base_year",
    "reference_age_women_cohort_1960",
    "reference_age_women_cohort_1961",
    "reference_age_women_cohort_1962",
    "reference_age_women_cohort_1963",
    "ahv21_last_cohort_old_reference_age",
)
"""Parameters that describe the law under which the data of the base year arose (statistics of
2025, tables of the BFS, transitional provisions of AHV 21). They are not reform sliders: another
value describes other data and so moves the base year."""


def test_every_reference_age_parameter_is_a_slider_or_law_of_the_base_year() -> None:
    """The assurance of this file holds for the two sliders of the reference age; every other
    parameter on the reference age describes the law of the base year, except the share of a rise
    that reaches behaviour (decision C-1.4)."""
    names = {name for name in base_inputs().values if "reference_age" in name}
    assert names == set(SLIDERS) | set(BEHAVIOUR) | set(LAW_OF_THE_BASE_YEAR)


def test_only_the_two_reform_sliders_have_a_slider() -> None:
    """Decisions C-1.3 and Q-2.10: the law of the base year is fixed, without slider."""
    parameters = load_parameter_set(
        paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE)
    ).parameters
    for name in SLIDERS:
        assert parameters[name].slider is not None, name
    for name in LAW_OF_THE_BASE_YEAR:
        assert parameters[name].slider is None, name


@pytest.mark.parametrize("name", LAW_OF_THE_BASE_YEAR)
def test_a_time_path_on_the_law_of_the_base_year_is_rejected(name: str, tmp_path: Path) -> None:
    """A path is not silently ignored: the scenario file is rejected with a message."""
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    value = float(parameter_set.parameters[name].value or 0.0)
    override = {
        "kind": "official",
        "path": {2026: value, 2030: value + 1},
        "sources": [{"id": "ahvg_2026", "at": "Art. 21 Abs. 1, S. 15"}],
        "rationale": "Test",
    }
    content = {
        "schema_version": 1,
        "id": "path_on_fixed",
        "label": "Pfad auf festem Parameter",
        "description": "Test",
        "based_on": "base",
        "overrides": {name: override},
    }
    path = write_yaml(tmp_path / "path_on_fixed.yaml", content)
    with pytest.raises(ParameterError, match="fester Parameter"):
        load_scenario(path, parameter_set, sources)


@cache
def base_inputs() -> ResolvedParameters:
    return load_inputs("base")


@cache
def base_results() -> Results:
    return run(base_inputs())


def with_value(name: str, value: float) -> ResolvedParameters:
    """The base case with one reference age set to a value in every year."""
    base = base_inputs()
    return replace(base, values={**base.values, name: np.full(len(base.years), value)})


@pytest.mark.parametrize("value", EDGES)
@pytest.mark.parametrize("name", SLIDERS)
def test_no_slider_of_the_reference_age_moves_the_base_year_of_a_module(
    name: str, value: float
) -> None:
    """Every column of modules A, B and C keeps its value of the base year 2025."""
    changed = run(with_value(name, value))
    base = base_results()
    first = base.yearly.index[0]
    pd.testing.assert_series_equal(
        changed.yearly.loc[first], base.yearly.loc[first], check_exact=False, rtol=1e-12
    )


@pytest.mark.parametrize("value", EDGES)
@pytest.mark.parametrize("name", SLIDERS)
def test_every_module_reads_the_same_array(name: str, value: float) -> None:
    """Module C keeps the array of the run; module A measures the remaining life expectancy at
    its value for the cohort that turns 65 in the year."""
    parameters = with_value(name, value)
    result = run(parameters)
    expected = reference_ages(parameters, number_of_ages(parameters))
    np.testing.assert_array_equal(result.benefits.reference_age, expected)
    moved = run(with_value(name, value + 0.25 if value < 70 else value - 0.25))
    sex = SLIDERS.index(name)
    column = f"remaining_life_expectancy_{('men', 'women')[sex]}"
    later = result.yearly[column].to_numpy()[1:] != moved.yearly[column].to_numpy()[1:]
    assert later.any()


def test_current_law_has_no_shift() -> None:
    """In the base case the scenario and current law give the same array."""
    parameters = base_inputs()
    n_ages = number_of_ages(parameters)
    np.testing.assert_array_equal(
        reference_ages(parameters, n_ages), current_law_reference_ages(parameters, n_ages)
    )


def test_value_of_a_year_applies_to_the_cohort_turning_65_then() -> None:
    """Men 66 from 2030 on: the man aged 60 in 2026 (born 1966, 65 in 2031) has 66, the man
    aged 64 in 2026 (born 1962, 65 in 2027) keeps 65; women of 1961 keep 64¼ by law."""
    base = base_inputs()
    values = dict(base.values)
    values["reference_age_men"] = np.where(base.years >= 2030, 66.0, 65.0)
    values["reference_age_women"] = np.full(len(base.years), 66.0)
    parameters = replace(base, values=values)
    array = reference_ages(parameters, number_of_ages(parameters))
    k = list(base.years).index(2026)
    assert array[k, 0, 60] == 66.0
    assert array[k, 0, 64] == 65.0
    assert array[k, 1, 65] == 64.25
    assert array[0, :, :].max() <= 65.0


@pytest.mark.parametrize("name", LAW_OF_THE_BASE_YEAR)
def test_a_single_value_on_the_law_of_the_base_year_is_rejected_too(
    name: str, tmp_path: Path
) -> None:
    """A fixed parameter takes no override at all, not even one value (decision Q-2.10)."""
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    value = float(parameter_set.parameters[name].value or 0.0)
    override = {
        "kind": "official",
        "value": value + 1,
        "sources": [{"id": "ahvg_2026", "at": "Art. 21 Abs. 1, S. 15"}],
        "rationale": "Test",
    }
    content = {
        "schema_version": 1,
        "id": "value_on_fixed",
        "label": "Wert auf festem Parameter",
        "description": "Test",
        "based_on": "base",
        "overrides": {name: override},
    }
    path = write_yaml(tmp_path / "value_on_fixed.yaml", content)
    with pytest.raises(ParameterError, match="fester Parameter"):
        load_scenario(path, parameter_set, sources)


@pytest.mark.parametrize(
    "extra",
    [{"path": {2026: 65.0, 2030: 66.0}}, {"scenarios": {"low": 64.0, "high": 66.0}}],
)
def test_the_schema_rejects_a_fixed_parameter_with_a_path_or_scenario_values(
    extra: dict[str, object],
) -> None:
    """Without a slider a parameter has one value only (decision Q-2.10)."""
    data = {
        "label": "Test",
        "description": "Test",
        "unit": "Jahre",
        "kind": "official",
        "scenarios": {},
        "sources": [{"id": "ahvg_2026", "at": "Art. 21 Abs. 1, S. 15"}],
        "rationale": "Test",
    }
    data |= {"value": 65.0} if "path" not in extra else {}
    data |= extra
    with pytest.raises(ValueError, match="fester Parameter ohne Regler"):
        Parameter.model_validate({"id": "fixed_test", **data})
