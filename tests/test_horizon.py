"""Official horizon and continuation.

Entscheid Q-2.6 (Amtlicher Horizont und Fortsetzung).

An official path ends at its ``horizon``. Only an assumption (``continues``) carries it on. The
loader rejects what does not fit; ``resolve`` takes the official values up to the horizon and the
values of the continuation afterwards, or ``NaN`` if there is none. The same holds for the
deviations of a scenario file.
"""

from pathlib import Path
from typing import Any

import numpy as np
import pytest

from ahv_model.parameters import (
    ParameterError,
    ParameterSet,
    evaluate,
    load_parameter_set,
    load_scenario,
    resolve,
)
from ahv_model.sources import SourceRegistry
from tests.helpers import parameter, parameter_file, ref, write_yaml

FIRST_YEAR = 2025
"""First model year of the standard header of ``parameter_file``."""


def _official_path(**changes: Any) -> dict[str, Any]:
    """An official time path 2025 to 2055 with the horizon 2055 and no scenario values."""
    data: dict[str, Any] = {
        "value": None,
        "path": {2025: 0.010, 2055: 0.030},
        "scenarios": {},
        "horizon": 2055,
    }
    data.update(changes)
    return parameter(**data)


def _continuation(target: str = "target", **changes: Any) -> dict[str, Any]:
    """An assumption that continues ``target`` from 2056 on, with its own decision."""
    data: dict[str, Any] = {
        "kind": "assumption",
        "sources": [ref("our_decision")],
        "continues": target,
        "value": None,
        "path": {2056: 0.040, 2096: 0.044},
        "scenarios": {},
    }
    data.update(changes)
    return parameter(**data)


def _load(tmp_path: Path, registry: SourceRegistry, parameters: dict[str, Any]) -> ParameterSet:
    return load_parameter_set(parameter_file(tmp_path, parameters), registry)


def _index(year: int) -> int:
    """Position of a year in the arrays of ``resolve``."""
    return year - FIRST_YEAR


# --- an official value names its horizon -------------------------------------------------------


def test_official_parameter_without_horizon_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    data = parameter(horizon=None)  # the source is a dataset, not a law
    with pytest.raises(ParameterError, match="«horizon» fehlt"):
        _load(tmp_path, registry, {"rate": data})


def test_official_parameter_from_a_law_needs_no_horizon(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    data = parameter(sources=[ref("ahv_law")], horizon=None)
    assert _load(tmp_path, registry, {"rate": data})["rate"].horizon is None


def test_one_law_among_the_sources_is_enough_to_need_no_horizon(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    data = parameter(sources=[ref("office_table"), ref("ahv_law")], horizon=None)
    assert _load(tmp_path, registry, {"rate": data})["rate"].horizon is None


@pytest.mark.parametrize("kind", ["assumption", "calibration"])
def test_horizon_on_a_non_official_parameter_is_rejected(
    tmp_path: Path, registry: SourceRegistry, kind: str
) -> None:
    data = parameter(kind=kind, sources=[ref("our_decision")], horizon=2055)
    with pytest.raises(ParameterError, match="«horizon» gibt es nur bei der Art «official»"):
        _load(tmp_path, registry, {"rate": data})


@pytest.mark.parametrize(
    "changes",
    [
        {"path": {2025: 0.010, 2060: 0.030}, "scenarios": {}},
        {
            "path": {2025: 0.010, 2055: 0.030},
            "scenarios": {"low": {2025: 0.005, 2060: 0.020}, "high": "base"},
        },
    ],
    ids=["base", "scenario"],
)
def test_support_year_after_the_horizon_is_rejected(
    tmp_path: Path, registry: SourceRegistry, changes: dict[str, Any]
) -> None:
    data = parameter(value=None, horizon=2055, **changes)
    with pytest.raises(
        ParameterError, match="Stützjahr 2060 liegt nach dem amtlichen Horizont 2055"
    ):
        _load(tmp_path, registry, {"rate": data})


def test_support_year_at_the_horizon_is_accepted(tmp_path: Path, registry: SourceRegistry) -> None:
    parameter_set = _load(tmp_path, registry, {"rate": _official_path()})
    assert parameter_set["rate"].horizon == 2055


# --- a continuation is an assumption that fits its target ----------------------------------------


def test_continuation_is_accepted_and_found(tmp_path: Path, registry: SourceRegistry) -> None:
    parameters = {"target": _official_path(), "cont": _continuation()}
    parameter_set = _load(tmp_path, registry, parameters)
    continuation = parameter_set.continuation_of("target")
    assert continuation is not None
    assert continuation.id == "cont"
    assert parameter_set.continuation_of("cont") is None


def test_calibration_may_continue_a_path(tmp_path: Path, registry: SourceRegistry) -> None:
    parameters = {"target": _official_path(), "cont": _continuation(kind="calibration")}
    assert _load(tmp_path, registry, parameters).continuation_of("target") is not None


def test_continuation_with_a_constant_value_is_accepted(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameters = {"target": _official_path(), "cont": _continuation(value=0.04, path=None)}
    assert _load(tmp_path, registry, parameters).continuation_of("target") is not None


def test_continues_on_an_official_parameter_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameters = {"target": _official_path(), "other": _official_path(continues="target")}
    with pytest.raises(ParameterError, match="«continues» gibt es nur bei"):
        _load(tmp_path, registry, parameters)


def test_continuing_a_parameter_that_does_not_exist_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameters = {"cont": _continuation("no_such_target")}
    with pytest.raises(ParameterError, match=r"continues: no_such_target.*«horizon»"):
        _load(tmp_path, registry, parameters)


def test_continuing_an_official_parameter_without_horizon_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    law = parameter(
        sources=[ref("ahv_law")], horizon=None, value=None, path={2025: 0.01}, scenarios={}
    )
    with pytest.raises(ParameterError, match=r"continues: law_rate.*«horizon»"):
        _load(tmp_path, registry, {"law_rate": law, "cont": _continuation("law_rate")})


def test_continuing_an_assumption_is_rejected(tmp_path: Path, registry: SourceRegistry) -> None:
    guess = parameter(kind="assumption", sources=[ref("our_decision")])
    with pytest.raises(ParameterError, match=r"continues: guess.*«horizon»"):
        _load(tmp_path, registry, {"guess": guess, "cont": _continuation("guess")})


@pytest.mark.parametrize(
    ("changes", "year"),
    [
        ({"path": {2055: 0.040, 2096: 0.044}}, 2055),
        (
            {"scenarios": {"low": {2040: 0.020, 2096: 0.010}, "high": {2056: 0.044, 2096: 0.050}}},
            2040,
        ),
    ],
    ids=["base", "scenario"],
)
def test_support_year_inside_the_official_range_is_rejected(
    tmp_path: Path, registry: SourceRegistry, changes: dict[str, Any], year: int
) -> None:
    parameters = {"target": _official_path(), "cont": _continuation(**changes)}
    with pytest.raises(ParameterError, match=f"Stützjahr {year} liegt im amtlichen Bereich"):
        _load(tmp_path, registry, parameters)


def test_continuation_with_another_unit_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameters = {"target": _official_path(), "cont": _continuation(unit="Personen")}
    with pytest.raises(ParameterError, match="andere Einheit als «target»"):
        _load(tmp_path, registry, parameters)


def test_two_continuations_of_the_same_parameter_are_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameters = {
        "target": _official_path(),
        "first": _continuation(),
        "second": _continuation(),
    }
    with pytest.raises(ParameterError, match="«second»: «target» hat schon eine Fortsetzung"):
        _load(tmp_path, registry, parameters)


def test_continuing_a_path_that_reaches_the_last_model_year_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    target = _official_path(path={2025: 0.010, 2130: 0.030}, horizon=2130)
    parameters = {"target": target, "cont": _continuation(value=0.04, path=None)}
    with pytest.raises(ParameterError, match="reicht bis zum letzten Modelljahr"):
        _load(tmp_path, registry, parameters)


# --- resolve: official values up to the horizon, then the continuation -----------------------------

CONTINUED_PARAMETERS = {
    "target": _official_path(
        scenarios={
            "low": {2025: 0.008, 2055: 0.020},
            "high": {2025: 0.012, 2055: 0.040},
        }
    ),
    "cont": _continuation(
        path={2056: 0.040, 2096: 0.044},
        scenarios={
            "low": {2056: 0.012, 2096: 0.008},
            "high": {2056: 0.046, 2096: 0.050},
        },
    ),
}
"""Official path to 2055 and its continuation, in the three scenarios. The continuation never
starts at the last official value, so a path that is only carried on would be noticed."""

EXPECTED = {
    "base": {
        2025: 0.010,
        2040: 0.020,
        2055: 0.030,
        2056: 0.040,
        2076: 0.042,
        2096: 0.044,
        2130: 0.044,
    },
    "low": {
        2025: 0.008,
        2040: 0.014,
        2055: 0.020,
        2056: 0.012,
        2076: 0.010,
        2096: 0.008,
        2130: 0.008,
    },
    "high": {
        2025: 0.012,
        2040: 0.026,
        2055: 0.040,
        2056: 0.046,
        2076: 0.048,
        2096: 0.050,
        2130: 0.050,
    },
}
"""By hand: linear between support years (2040 is halfway between 2025 and 2055, 2076 halfway
between 2056 and 2096), constant after the last support year of the continuation."""


@pytest.mark.parametrize("scenario", ["base", "low", "high"])
def test_resolve_takes_official_values_to_the_horizon_and_the_continuation_after_it(
    tmp_path: Path, registry: SourceRegistry, scenario: str
) -> None:
    parameter_set = _load(tmp_path, registry, CONTINUED_PARAMETERS)
    values = resolve(parameter_set, scenario)["target"]
    found = {year: float(values[_index(year)]) for year in EXPECTED[scenario]}
    assert found == pytest.approx(EXPECTED[scenario])
    assert not np.isnan(values).any()


@pytest.mark.parametrize("scenario", ["base", "low", "high"])
def test_resolve_leaves_the_continuation_itself_unchanged(
    tmp_path: Path, registry: SourceRegistry, scenario: str
) -> None:
    parameter_set = _load(tmp_path, registry, CONTINUED_PARAMETERS)
    resolved = resolve(parameter_set, scenario)
    own = evaluate(parameter_set["cont"].spec_for(scenario), resolved.years)
    np.testing.assert_allclose(resolved["cont"], own)


def test_resolve_continuation_is_constant_before_its_first_support_year(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    resolved = resolve(_load(tmp_path, registry, CONTINUED_PARAMETERS), "base")
    assert resolved["cont"][_index(2040)] == pytest.approx(0.040)


def test_resolve_names_the_horizon(tmp_path: Path, registry: SourceRegistry) -> None:
    resolved = resolve(_load(tmp_path, registry, CONTINUED_PARAMETERS), "base")
    assert resolved.official_until == {"target": 2055}


@pytest.mark.parametrize("scenario", ["base", "low"])
def test_resolve_without_continuation_gives_nan_after_the_horizon(
    tmp_path: Path, registry: SourceRegistry, scenario: str
) -> None:
    scenarios = {"low": {2025: 0.008, 2055: 0.020}, "high": "base"}
    parameter_set = _load(tmp_path, registry, {"target": _official_path(scenarios=scenarios)})
    resolved = resolve(parameter_set, scenario)
    values = resolved["target"]
    until = _index(2055)
    assert not np.isnan(values[: until + 1]).any()
    assert np.isnan(values[until + 1 :]).all()
    assert values[_index(2055)] == pytest.approx(EXPECTED[scenario][2055])
    assert values[_index(2040)] == pytest.approx(EXPECTED[scenario][2040])
    assert resolved.official_until == {"target": 2055}


def test_resolve_leaves_other_parameters_without_gap(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameters = {
        "target": _official_path(),
        "law_rate": parameter(sources=[ref("ahv_law")], horizon=None),
    }
    resolved = resolve(_load(tmp_path, registry, parameters), "base")
    assert not np.isnan(resolved["law_rate"]).any()
    assert "law_rate" not in resolved.official_until


def test_resolve_with_horizon_at_the_last_model_year_has_no_gap(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    resolved = resolve(_load(tmp_path, registry, {"rate": parameter()}), "base")
    assert not np.isnan(resolved["rate"]).any()
    assert resolved.official_until == {"rate": 2130}


# --- without_continuation: the official paths that stop at their horizon -------------------------


def _horizons(tmp_path: Path, registry: SourceRegistry) -> list[str]:
    parameters = {
        "open_path": _official_path(),
        "continued_path": _official_path(),
        "continuation": _continuation("continued_path"),
        "start_value": parameter(horizon=2025),
        "full_path": parameter(horizon=2130),
        "law_value": parameter(sources=[ref("ahv_law")], horizon=None),
    }
    return [p.id for p in _load(tmp_path, registry, parameters).without_continuation()]


def test_without_continuation_lists_an_official_path_that_stops_at_its_horizon(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    assert "open_path" in _horizons(tmp_path, registry)


def test_without_continuation_does_not_list_a_continued_path(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    listed = _horizons(tmp_path, registry)
    assert "continued_path" not in listed
    assert "continuation" not in listed


def test_without_continuation_does_not_list_a_start_value(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    assert "start_value" not in _horizons(tmp_path, registry)


def test_without_continuation_does_not_list_a_path_to_the_last_model_year(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    listed = _horizons(tmp_path, registry)
    assert "full_path" not in listed
    assert "law_value" not in listed


def test_without_continuation_lists_only_the_open_path(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    assert _horizons(tmp_path, registry) == ["open_path"]


# --- scenario files: a deviation never ends silently at the horizon -----------------------------
# Entscheid Q-2.5 (Szenariodateien), point 3.


def _scenario(tmp_path: Path, overrides: dict[str, Any]) -> Path:
    content = {
        "schema_version": 1,
        "id": "alternative",
        "label": "Alternative",
        "description": "Test",
        "based_on": "base",
        "overrides": overrides,
    }
    return write_yaml(tmp_path / "scenarios" / "alternative.yaml", content)


def _own_value(**spec: Any) -> dict[str, Any]:
    """A deviation that is an assumption of ours, with a decision."""
    return {
        "kind": "assumption",
        "set_by": "KI (Claude)",
        "sources": [ref("our_decision")],
        "rationale": "Test",
        **spec,
    }


def _set_with_continuation(tmp_path: Path, registry: SourceRegistry) -> ParameterSet:
    return _load(tmp_path, registry, {"target": _official_path(), "after": _continuation()})


def test_deviation_of_an_official_path_alone_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    """Without the continuation the base would take over again after 2055, without notice."""
    parameter_set = _set_with_continuation(tmp_path, registry)
    path = _scenario(tmp_path, {"target": _own_value(value=0.02)})
    with pytest.raises(ParameterError, match=r"gilt nur bis 2055.*«after»"):
        load_scenario(path, parameter_set, registry)


def test_deviation_of_path_and_continuation_holds_after_the_base_year(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    """A single value on a time path holds from the year after the base year on; the base year
    keeps its own value (0.01), as with a slider."""
    parameter_set = _set_with_continuation(tmp_path, registry)
    overrides = {"target": _own_value(value=0.02), "after": _own_value(value=0.025)}
    scenario = load_scenario(_scenario(tmp_path, overrides), parameter_set, registry)
    values = resolve(parameter_set, scenario)["target"]
    assert values[0] == pytest.approx(0.01)
    assert values[1 : _index(2055) + 1] == pytest.approx(0.02)
    assert values[_index(2056) :] == pytest.approx(0.025)


def test_deviation_that_is_an_assumption_is_official_in_no_year(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameter_set = _set_with_continuation(tmp_path, registry)
    overrides = {"target": _own_value(value=0.02), "after": _own_value(value=0.025)}
    scenario = load_scenario(_scenario(tmp_path, overrides), parameter_set, registry)
    assert "target" not in resolve(parameter_set, scenario).official_until
    assert resolve(parameter_set, "base").official_until == {"target": 2055}


def test_official_deviation_stays_official_up_to_the_horizon(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameter_set = _set_with_continuation(tmp_path, registry)
    official = {"value": 0.02, "sources": [ref("office_table")], "rationale": "Test"}
    overrides = {"target": official, "after": _own_value(value=0.025)}
    scenario = load_scenario(_scenario(tmp_path, overrides), parameter_set, registry)
    assert resolve(parameter_set, scenario).official_until == {"target": 2055}


def test_deviation_with_a_support_year_after_the_horizon_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameter_set = _set_with_continuation(tmp_path, registry)
    overrides = {
        "target": _own_value(path={2025: 0.02, 2060: 0.03}),
        "after": _own_value(value=0.025),
    }
    with pytest.raises(ParameterError, match="Stützjahr 2060 liegt nach dem amtlichen Horizont"):
        load_scenario(_scenario(tmp_path, overrides), parameter_set, registry)


def test_deviation_of_a_continuation_inside_the_official_range_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameter_set = _set_with_continuation(tmp_path, registry)
    path = _scenario(tmp_path, {"after": _own_value(path={2050: 0.04, 2096: 0.05})})
    with pytest.raises(ParameterError, match="Stützjahr 2050 liegt im amtlichen Bereich"):
        load_scenario(path, parameter_set, registry)


def test_deviation_of_an_official_path_without_continuation_ends_at_the_horizon(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    """Nothing continues the parameter: the deviation is valid to 2055, then there is no value."""
    parameter_set = _load(tmp_path, registry, {"target": _official_path()})
    scenario = load_scenario(
        _scenario(tmp_path, {"target": _own_value(value=0.02)}), parameter_set, registry
    )
    values = resolve(parameter_set, scenario)["target"]
    assert values[_index(2055)] == pytest.approx(0.02)
    assert np.isnan(values[_index(2056) :]).all()
