"""Parameter schema: what is accepted, what is rejected, how values are resolved."""

import ast
import sys
import unicodedata
from pathlib import Path

import numpy as np
import pytest
from hypothesis import given
from hypothesis import strategies as st

from ahv_model import paths
from ahv_model.parameters import (
    WHOLE_NUMBER_UNITS,
    ParameterError,
    ParameterKind,
    clean_location,
    evaluate,
    interpolate_path,
    load_parameter_set,
    load_scenario,
    resolve,
    schema_fields,
)
from ahv_model.sources import SourceRegistry, load_sources
from tests.helpers import parameter, parameter_file, ref, write_yaml

# --- accepted ---------------------------------------------------------------------------


def test_valid_parameter_is_accepted(tmp_path: Path, registry: SourceRegistry) -> None:
    path = parameter_file(tmp_path, {"wage_growth": parameter()})
    parameter_set = load_parameter_set(path, registry)
    assert parameter_set["wage_growth"].kind == ParameterKind.OFFICIAL
    assert parameter_set["wage_growth"].id == "wage_growth"


def test_time_path_and_empty_scenarios_are_accepted(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    data = parameter(value=None, path={2025: 0.01, 2055: 0.03}, scenarios={})
    parameter_set = load_parameter_set(parameter_file(tmp_path, {"rate": data}), registry)
    assert parameter_set["rate"].spec_for("low") == {2025: 0.01, 2055: 0.03}


def test_decision_is_a_valid_source_for_an_assumption(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    data = parameter(kind="assumption", sources=[ref("our_decision")])
    load_parameter_set(parameter_file(tmp_path, {"rate": data}), registry)


# --- rejected ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"sources": []}, "sources"),
        ({"sources": [ref("no_such_source")]}, "unbekannte Quellen-ID"),
        ({"sources": [ref("example_dataset")]}, "nur ein Beispiel"),
        ({"value": 0.07}, "ausserhalb des Reglerbereichs"),
        ({"scenarios": {"low": -0.01, "high": 0.03}}, "ausserhalb des Reglerbereichs"),
        ({"value": None, "path": {2025: 0.01, 2050: 0.09}}, "ausserhalb des Reglerbereichs"),
        ({"path": {2025: 0.01}}, "genau eines von"),
        ({"value": None}, "genau eines von"),
        ({"scenarios": None}, "scenarios"),
        ({"scenarios": {"medium": 0.02}}, "scenarios"),
        ({"rationale": ""}, "rationale"),
        ({"slider": {"min": 0.05, "max": 0.0, "step": 0.001}}, "kleiner als max"),
        ({"kind": "guess"}, "kind"),
        ({"colour": "blue"}, "colour"),
    ],
)
def test_invalid_parameter_is_rejected(
    tmp_path: Path, registry: SourceRegistry, changes: dict, message: str
) -> None:
    path = parameter_file(tmp_path, {"rate": parameter(**changes)})
    with pytest.raises(ParameterError, match=message):
        load_parameter_set(path, registry)


def test_invalid_id_is_rejected(tmp_path: Path, registry: SourceRegistry) -> None:
    with pytest.raises(ParameterError, match="id"):
        load_parameter_set(parameter_file(tmp_path, {"Wage-Growth": parameter()}), registry)


def test_all_problems_are_reported_at_once(tmp_path: Path, registry: SourceRegistry) -> None:
    path = parameter_file(
        tmp_path,
        {"a": parameter(sources=[ref("unknown_a")]), "b": parameter(sources=[ref("unknown_b")])},
    )
    with pytest.raises(ParameterError) as error:
        load_parameter_set(path, registry)
    assert "unknown_a" in str(error.value) and "unknown_b" in str(error.value)


MODULE_PACKAGES = ("demography", "labour", "benefits", "finance", "reforms")
ALLOWED_NUMBERS = {0, 1, 2, 12, 100}
"""Mathematical constants and conversions (halves, months, percent). Empirical and legal
values belong in parameter files (Entscheid Q-2.1 (Arten von Parametern), point 4)."""


def test_module_code_contains_no_empirical_or_legal_numbers() -> None:
    """The modules A–E hold formulas only; every other number is a parameter with a source."""
    found = []
    for package in MODULE_PACKAGES:
        for path in (paths.REPO_ROOT / "src" / "ahv_model" / package).rglob("*.py"):
            for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
                if (
                    isinstance(node, ast.Constant)
                    and isinstance(node.value, int | float)
                    and not isinstance(node.value, bool)
                    and node.value not in ALLOWED_NUMBERS
                ):
                    found.append(f"{path.name}:{node.lineno}: {node.value}")
    assert found == []


# --- the real files ------------------------------------------------------------------------


def test_repository_parameter_files_are_valid() -> None:
    sources = load_sources(paths.SOURCES_FILE)
    base = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    for scenario_file in paths.SCENARIOS_DIR.glob("*.yaml"):
        load_scenario(scenario_file, base, sources)


# --- scenario files contain only deviations ------------------------------------------------


def _scenario(tmp_path: Path, overrides: dict, based_on: str = "base") -> Path:
    content = {
        "schema_version": 1,
        "id": "alternative",
        "label": "Alternative",
        "description": "Test",
        "based_on": based_on,
        "overrides": overrides,
    }
    return write_yaml(tmp_path / "scenarios" / "alternative.yaml", content)


def test_scenario_with_deviation_is_accepted_and_resolved(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    base = load_parameter_set(parameter_file(tmp_path, {"rate": parameter()}), registry)
    override = {
        "value": 0.04,
        "kind": "assumption",
        "set_by": "KI (Claude)",
        "sources": [ref("our_decision")],
        "rationale": "Test",
    }
    scenario = load_scenario(_scenario(tmp_path, {"rate": override}), base, registry)
    assert resolve(base, scenario)["rate"][0] == pytest.approx(0.04)
    assert resolve(base, "base")["rate"][0] == pytest.approx(0.02)


@pytest.mark.parametrize(
    ("parameter_id", "value", "based_on", "message"),
    [
        ("rate", 0.02, "base", "nur Abweichungen"),
        ("rate", 0.01, "low", "nur Abweichungen"),
        ("rate", 0.09, "base", "ausserhalb des Reglerbereichs"),
        ("no_such_rate", 0.03, "base", "kein solcher Parameter"),
    ],
)
def test_invalid_scenario_is_rejected(
    tmp_path: Path,
    registry: SourceRegistry,
    parameter_id: str,
    value: float,
    based_on: str,
    message: str,
) -> None:
    base = load_parameter_set(parameter_file(tmp_path, {"rate": parameter()}), registry)
    override = {"value": value, "sources": [ref("our_decision")], "rationale": "Test"}
    with pytest.raises(ParameterError, match=message):
        load_scenario(_scenario(tmp_path, {parameter_id: override}, based_on), base, registry)


def test_same_values_pass_only_when_the_kind_changes(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    """An override with the values of the base case is no deviation, unless it sets an official
    value as an assumption of its own (so the file names who set it)."""
    base = load_parameter_set(parameter_file(tmp_path, {"rate": parameter()}), registry)
    relabel = {
        "value": 0.02,
        "kind": "assumption",
        "set_by": "KI (Claude)",
        "sources": [ref("our_decision")],
        "rationale": "Test",
    }
    scenario = load_scenario(_scenario(tmp_path, {"rate": relabel}), base, registry)
    assert resolve(base, scenario)["rate"][0] == pytest.approx(0.02)
    same_kind = {"value": 0.02, "kind": "official", "sources": [ref("office_table")]}
    with pytest.raises(ParameterError, match="nur Abweichungen"):
        load_scenario(
            _scenario(tmp_path, {"rate": {**same_kind, "rationale": "Test"}}), base, registry
        )


def test_official_scenarios_use_parameter_values(tmp_path: Path, registry: SourceRegistry) -> None:
    data = {"a": parameter(), "b": parameter(scenarios={"low": "base", "high": 0.04})}
    base = load_parameter_set(parameter_file(tmp_path, data), registry)
    low, high = resolve(base, "low"), resolve(base, "high")
    assert low["a"][0] == pytest.approx(0.01)
    assert high["a"][0] == pytest.approx(0.03)
    assert low["b"][0] == pytest.approx(0.02)  # "base": same as the base value
    assert high["b"][0] == pytest.approx(0.04)
    assert len(low.years) == 2130 - 2025 + 1


# --- time paths ------------------------------------------------------------------------------


def test_time_path_hand_example() -> None:
    years = np.arange(2020, 2061)
    values = interpolate_path({2025: 1.0, 2055: 1.6}, years)
    assert values[0] == 1.0  # before the first support year: constant
    assert values[years.tolist().index(2040)] == pytest.approx(1.3)  # halfway: linear
    assert values[-1] == 1.6  # after the last support year: constant


support = st.dictionaries(
    st.integers(min_value=2000, max_value=2200),
    st.floats(min_value=-1e6, max_value=1e6, allow_nan=False),
    min_size=1,
    max_size=8,
)


@given(support)
def test_time_path_hits_support_years_and_stays_within_bounds(path: dict[int, float]) -> None:
    years = np.arange(1990, 2211)
    values = interpolate_path(path, years)
    for year, value in path.items():
        assert values[year - 1990] == pytest.approx(value, rel=1e-9, abs=1e-6)
    assert values.min() >= min(path.values()) - 1e-6
    assert values.max() <= max(path.values()) + 1e-6
    assert values[-1] == path[max(path)]  # constant after the last support year


@given(st.floats(min_value=-100, max_value=100, allow_nan=False))
def test_constant_value_is_the_same_every_year(value: float) -> None:
    assert np.all(evaluate(value, np.arange(2025, 2131)) == value)


def test_schema_fields_cover_the_required_fields() -> None:
    names = {name for name, _, _ in schema_fields()}
    required = {
        "id",
        "label",
        "description",
        "unit",
        "kind",
        "value",
        "path",
        "scenarios",
        "slider",
        "sources",
        "rationale",
    }
    assert required <= names
    assert all(description for _, _, description in schema_fields())


# --- every source reference names the location of the value ---------------------------------
# Entscheid Q-1.7 (Fundstelle je Wert).


@pytest.mark.parametrize(
    ("sources", "message"),
    [
        ([ref("office_table", at=None)], "Fundstelle «at» fehlt"),
        ([ref("our_decision", at=None)], "Fundstelle «at» fehlt"),
        ([ref("office_table", at="   ")], "«at» ist leer"),
        (["office_table"], "sources"),  # a bare ID is not enough
        ([{"id": "office_table", "at": "T1", "page": 3}], "page"),
    ],
)
def test_source_reference_needs_a_location(
    tmp_path: Path, registry: SourceRegistry, sources: list, message: str
) -> None:
    path = parameter_file(tmp_path, {"rate": parameter(sources=sources)})
    with pytest.raises(ParameterError, match=message):
        load_parameter_set(path, registry)


def test_scenario_override_needs_a_location(tmp_path: Path, registry: SourceRegistry) -> None:
    base = load_parameter_set(parameter_file(tmp_path, {"rate": parameter()}), registry)
    override = {"value": 0.04, "sources": [ref("our_decision", at=None)], "rationale": "Test"}
    with pytest.raises(ParameterError, match="Fundstelle"):
        load_scenario(_scenario(tmp_path, {"rate": override}), base, registry)


# --- an official parameter needs an official source -----------------------------------------
# Entscheid Q-2.1 (Arten von Parametern).


@pytest.mark.parametrize(
    ("sources", "accepted"),
    [
        ([ref("office_table")], True),
        ([ref("ahv_law")], True),
        ([ref("our_decision"), ref("office_table")], True),
        ([ref("our_decision")], False),
        ([ref("private_study")], False),
        ([ref("private_study"), ref("our_decision")], False),
    ],
)
def test_official_parameter_needs_an_official_source(
    tmp_path: Path, registry: SourceRegistry, sources: list, accepted: bool
) -> None:
    path = parameter_file(tmp_path, {"rate": parameter(kind="official", sources=sources)})
    if accepted:
        load_parameter_set(path, registry)
    else:
        with pytest.raises(ParameterError, match="amtliche"):
            load_parameter_set(path, registry)


def test_assumption_and_calibration_may_rest_on_our_own_decision(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    for kind in ("assumption", "calibration"):
        data = parameter(kind=kind, sources=[ref("our_decision")])
        load_parameter_set(parameter_file(tmp_path, {"rate": data}), registry)


def test_alternative_scenario_may_override_an_official_value_with_a_decision(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    base = load_parameter_set(parameter_file(tmp_path, {"rate": parameter()}), registry)
    override = {
        "value": 0.045,
        "kind": "assumption",
        "set_by": "KI (Claude)",
        "sources": [ref("our_decision")],
        "rationale": "Alternative",
    }
    load_scenario(_scenario(tmp_path, {"rate": override}), base, registry)


# --- every assumption says who set it -------------------------------------------------------
# Entscheid Q-2.9 (Herkunft und Markierung der Annahmen).


@pytest.mark.parametrize("kind", ["assumption", "calibration"])
def test_assumption_without_set_by_is_rejected(
    tmp_path: Path, registry: SourceRegistry, kind: str
) -> None:
    data = parameter(kind=kind, sources=[ref("our_decision")], set_by=None)
    with pytest.raises(ParameterError, match="wer den Wert festgelegt hat"):
        load_parameter_set(parameter_file(tmp_path, {"rate": data}), registry)


@pytest.mark.parametrize("who", ["jemand", "Projektteam", "KI"])
def test_set_by_with_unknown_name_is_rejected(
    tmp_path: Path, registry: SourceRegistry, who: str
) -> None:
    data = parameter(kind="assumption", sources=[ref("our_decision")], set_by=who)
    with pytest.raises(ParameterError, match="set_by"):
        load_parameter_set(parameter_file(tmp_path, {"rate": data}), registry)


def test_official_value_names_no_set_by(tmp_path: Path, registry: SourceRegistry) -> None:
    data = parameter(set_by="Projekt OpenAHV")
    with pytest.raises(ParameterError, match="nur bei den Arten"):
        load_parameter_set(parameter_file(tmp_path, {"rate": data}), registry)


def test_deviation_that_is_an_assumption_says_who_set_it(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    base = load_parameter_set(parameter_file(tmp_path, {"rate": parameter()}), registry)
    override = {
        "value": 0.045,
        "kind": "assumption",
        "sources": [ref("our_decision")],
        "rationale": "Alternative",
    }
    with pytest.raises(ParameterError, match="wer den Wert festgelegt hat"):
        load_scenario(_scenario(tmp_path, {"rate": override}), base, registry)


def test_every_assumption_of_the_repository_says_who_set_it() -> None:
    """Parameters of kind assumption or calibration and tables after their horizon say who set them.

    Entscheid Q-2.9 (Herkunft und Markierung der Annahmen).
    """
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE))
    own = (ParameterKind.ASSUMPTION, ParameterKind.CALIBRATION)
    assumptions = [p for p in parameter_set.parameters.values() if p.kind in own]
    tables = [t for t in parameter_set.tables.values() if t.after_horizon is not None]
    assert assumptions and tables
    assert all(p.set_by for p in assumptions)
    assert all(t.set_by for t in tables)


def test_deviation_with_an_official_source_names_no_set_by(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    """An official value stays official; «set_by» is the only problem and is named as such."""
    base = load_parameter_set(parameter_file(tmp_path, {"rate": parameter()}), registry)
    override = {
        "value": 0.04,
        "sources": [ref("office_table")],
        "rationale": "Amtlicher Wert",
        "set_by": "Projekt OpenAHV",
    }
    with pytest.raises(ParameterError, match="nur bei den Arten") as error:
        load_scenario(_scenario(tmp_path, {"rate": override}), base, registry)
    assert "nur mit einer amtlichen Quelle" not in str(error.value)


def test_constant_calibration_factors_that_no_scenario_file_changes() -> None:
    """Contributions and pensions have one fixed factor each, measured in the start year.

    Entscheid B-4.3 (Kalibrierungsfaktor der Beiträge), Entscheid C-5.2 (Kalibrierungsfaktor der
    Renten) and Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte).
    """
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    calibrations = [
        p for p in parameter_set.parameters.values() if p.kind == ParameterKind.CALIBRATION
    ]
    assert sorted(p.id for p in calibrations) == ["contribution_calibration", "pension_calibration"]
    scenarios = [
        load_scenario(path, parameter_set, sources) for path in paths.SCENARIOS_DIR.glob("*.yaml")
    ]
    for factor in calibrations:
        assert factor.value is not None and factor.path is None and factor.scenarios == {}
        assert all(factor.id not in scenario.overrides for scenario in scenarios)


# --- scenario values are given for both sides or not at all ---------------------------------
# Entscheid Q-2.4 (Szenariowerte im Parameter).


@pytest.mark.parametrize(
    ("scenarios", "message"),
    [
        ({"low": 0.01}, "beide Werte"),
        ({"high": 0.04}, "beide Werte"),
        ({"low": 0.02, "high": 0.03}, "gleich wie die Basis"),
        ({"low": 0.01, "high": 0.02}, "gleich wie die Basis"),
        ({"low": "basis", "high": 0.03}, "scenarios"),
        ({"low": "base", "high": 0.09}, "ausserhalb des Reglerbereichs"),
    ],
)
def test_incomplete_scenarios_are_rejected(
    tmp_path: Path, registry: SourceRegistry, scenarios: dict, message: str
) -> None:
    path = parameter_file(tmp_path, {"rate": parameter(scenarios=scenarios)})
    with pytest.raises(ParameterError, match=message):
        load_parameter_set(path, registry)


def test_same_time_path_as_base_is_rejected(tmp_path: Path, registry: SourceRegistry) -> None:
    path_value = {2025: 0.01, 2055: 0.03}
    data = parameter(value=None, path=path_value, scenarios={"low": path_value, "high": "base"})
    with pytest.raises(ParameterError, match="gleich wie die Basis"):
        load_parameter_set(parameter_file(tmp_path, {"rate": data}), registry)


def test_base_marks_a_side_that_equals_the_base(tmp_path: Path, registry: SourceRegistry) -> None:
    data = {
        "one_side": parameter(scenarios={"low": 0.01, "high": "base"}),
        "both": parameter(scenarios={"low": "base", "high": "base"}),
        "equal": parameter(scenarios={}),
    }
    base = load_parameter_set(parameter_file(tmp_path, data), registry)
    high, low = resolve(base, "high"), resolve(base, "low")
    assert high["one_side"][0] == pytest.approx(0.02)
    assert low["one_side"][0] == pytest.approx(0.01)
    assert high["both"][0] == low["both"][0] == pytest.approx(0.02)
    assert high["equal"][0] == pytest.approx(0.02)


# --- strict rules of the schema ------------------------------------------------------------
# Locations (Entscheid Q-1.7 (Fundstelle je Wert)), own values (Entscheid Q-2.1 (Arten von
# Parametern)), numbers and years (Entscheid Q-2.2 (Schreibweise der Werte und Einheiten)) and
# scenario files (Entscheid Q-2.5 (Szenariodateien)).


@pytest.mark.parametrize(
    ("at", "accepted"),
    [
        ("Blatt T1, Zeile 12", True),
        ("Art. 34ter Abs. 2", True),
        ("Abschnitt «Entscheid»", True),
        (12, True),  # a page or row number
        ("​", False),  # invisible
        ("﻿ ⁠", False),
        ("-", False),
        ("TODO", False),
        ("siehe Quelle", False),
    ],
)
def test_location_must_be_usable(
    tmp_path: Path, registry: SourceRegistry, at: object, accepted: bool
) -> None:
    data = parameter(sources=[{"id": "office_table", "at": at}])
    path = parameter_file(tmp_path, {"rate": data})
    if accepted:
        load_parameter_set(path, registry)
    else:
        with pytest.raises(ParameterError, match=r"leer|ungenau"):
            load_parameter_set(path, registry)


def test_cleaning_a_location_keeps_what_is_visible_for_every_character() -> None:
    """The table of characters gives the same as looking at every character of the text by itself."""

    def one_by_one(text: str) -> str:
        shown = []
        for character in unicodedata.normalize("NFKC", text):
            category = unicodedata.category(character)
            if character in "\t\r\n" or category.startswith("Z"):
                shown.append(" ")
            elif not category.startswith(("C", "M")):
                shown.append(character)
        return " ".join("".join(shown).split())

    characters = [chr(c) for c in range(sys.maxunicode + 1) if not 0xD800 <= c <= 0xDFFF]
    # In blocks: a character next to others, so the normalisation joins them as in a real text.
    for start in range(0, len(characters), 500):
        text = "a".join(characters[start : start + 500])
        assert clean_location(text) == one_by_one(text), f"block from character {start}"


def test_every_value_needs_its_own_location(tmp_path: Path, registry: SourceRegistry) -> None:
    only_base = parameter(auto_cover=False, sources=[ref("office_table")])
    with pytest.raises(ParameterError, match=r"Kein Quellenverweis für \['high', 'low'\]"):
        load_parameter_set(parameter_file(tmp_path, {"rate": only_base}), registry)
    split = parameter(
        auto_cover=False,
        sources=[
            ref("office_table", "Blatt T1, Zeile 12", ["base"]),
            ref("office_table", "Blatt T2, Zeile 12", ["low", "high"]),
        ],
    )
    load_parameter_set(parameter_file(tmp_path, {"rate": split}), registry)
    wrong = parameter(
        auto_cover=False,
        scenarios={"low": 0.01, "high": "base"},
        sources=[ref("office_table", covers=["base", "low", "high"])],
    )
    with pytest.raises(ParameterError, match="«for» nennt"):
        load_parameter_set(parameter_file(tmp_path, {"rate": wrong}), registry)


def test_official_values_need_official_locations(tmp_path: Path, registry: SourceRegistry) -> None:
    data = parameter(
        auto_cover=False,
        sources=[
            ref("office_table", covers=["base"]),
            ref("our_decision", "Abschnitt «Entscheid»", ["low", "high"]),
        ],
    )
    with pytest.raises(ParameterError, match=r"für \['high', 'low'\] eine amtliche Quelle"):
        load_parameter_set(parameter_file(tmp_path, {"rate": data}), registry)


@pytest.mark.parametrize("kind", ["assumption", "calibration"])
def test_own_values_need_a_decision(tmp_path: Path, registry: SourceRegistry, kind: str) -> None:
    data = parameter(kind=kind, sources=[ref("private_study")])
    with pytest.raises(ParameterError, match="braucht einen Entscheid"):
        load_parameter_set(parameter_file(tmp_path, {"rate": data}), registry)


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"value": True}, "value"),
        ({"value": "0.02"}, "value"),
        ({"scenarios": {"low": False, "high": 0.03}}, "scenarios"),
        ({"value": None, "path": {2025: 0.02, "2025": 0.03}}, "path"),
        ({"scenarios": {"low": 0.01, "high": {}}}, "scenarios"),
        ({"scenarios": {"low": "basis", "high": 0.03}}, "kein Szenariowert"),
        ({"scenarios": {"low": 0.01, "high": {2025: 0.02}}}, "in jedem Modelljahr gleich"),
        ({"scenarios": {"low": 0.01, "high": {2025: 0.02, 2130: 0.02}}}, "gleich wie die Basis"),
    ],
)
def test_numbers_years_and_equal_values_are_strict(
    tmp_path: Path, registry: SourceRegistry, changes: dict, message: str
) -> None:
    path = parameter_file(tmp_path, {"rate": parameter(**changes)})
    with pytest.raises(ParameterError, match=message):
        load_parameter_set(path, registry)


def test_scenario_file_names_its_base_and_differs_somewhere(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    base = load_parameter_set(parameter_file(tmp_path, {"rate": parameter()}), registry)
    override = {
        "path": {2025: 0.02, 2130: 0.02},
        "sources": [ref("our_decision")],
        "rationale": "x",
    }
    with pytest.raises(ParameterError, match="in jedem Modelljahr gleich"):
        load_scenario(_scenario(tmp_path, {"rate": override}), base, registry)
    content = {"schema_version": 1, "id": "x", "label": "x", "description": "x", "overrides": {}}
    with pytest.raises(ParameterError, match="based_on"):
        load_scenario(write_yaml(tmp_path / "s.yaml", content), base, registry)


# --- publications need their original file; deviations in scenario files --------------------
# Entscheid Q-2.1 (Arten von Parametern), Entscheid Q-2.5 (Szenariodateien).


def _registry_with(registry: SourceRegistry, **extra: dict) -> SourceRegistry:
    from ahv_model.sources import Source

    sources = dict(registry.sources)
    for key, entry in extra.items():
        sources[key] = Source.model_validate({**entry, "id": key})
    return SourceRegistry(
        schema_version=1, official_publishers=registry.official_publishers, sources=sources
    )


BSV_REPORT = {
    "title": "Bericht (Testeintrag)",
    "publisher": "BSV",
    "kind": "publication",
    "url": "https://www.bsv.admin.ch/test/bericht.pdf",
    "retrieved": "2026-12-01",
    "license": "frei",
}


def test_official_value_from_a_publication_needs_its_original_file(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    without = _registry_with(registry, bsv_report=BSV_REPORT)
    data = parameter(sources=[ref("bsv_report", "S. 12, Tabelle 3")])
    path = parameter_file(tmp_path, {"rate": data})
    with pytest.raises(ParameterError, match="Originaldatei mit Prüfsumme"):
        load_parameter_set(path, without)
    with_file = _registry_with(
        registry,
        bsv_report={**BSV_REPORT, "file": "data/raw/bsv_report/bericht.pdf", "sha256": "a" * 64},
    )
    load_parameter_set(path, with_file)
    local = _registry_with(
        registry,
        bsv_report={
            **BSV_REPORT,
            "file": "data/raw-local/bsv_report/bericht.pdf",
            "sha256": "a" * 64,
            "redistributable": False,
            "retrieval": "PDF auf der Seite des BSV laden",
        },
    )
    load_parameter_set(path, local)


def test_official_parameter_in_a_scenario_file_needs_an_official_source(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    base = load_parameter_set(parameter_file(tmp_path, {"rate": parameter()}), registry)
    cases = [
        ({"sources": [ref("private_study")]}, "nur mit einer amtlichen Quelle"),
        ({"sources": [ref("our_decision")]}, "nur mit einer amtlichen Quelle"),
        ({"kind": "assumption", "sources": [ref("private_study")]}, "braucht einen Entscheid"),
    ]
    for changes, message in cases:
        override = {"value": 0.04, "rationale": "x", **changes}
        with pytest.raises(ParameterError, match=message):
            load_scenario(_scenario(tmp_path, {"rate": override}), base, registry)
    for changes in (
        {"sources": [ref("office_table", "Blatt T2, Zeile 4")]},
        {"kind": "assumption", "set_by": "Projekt OpenAHV", "sources": [ref("our_decision")]},
    ):
        override = {"value": 0.04, "rationale": "x", **changes}
        load_scenario(_scenario(tmp_path, {"rate": override}), base, registry)


def test_assumption_in_a_scenario_file_needs_a_decision(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    data = parameter(kind="assumption", sources=[ref("our_decision")])
    base = load_parameter_set(parameter_file(tmp_path, {"rate": data}), registry)
    override = {"value": 0.04, "sources": [ref("private_study")], "rationale": "x"}
    with pytest.raises(ParameterError, match="braucht einen Entscheid"):
        load_scenario(_scenario(tmp_path, {"rate": override}), base, registry)


@pytest.mark.parametrize("entry", [["eine", "Liste"], "ein Text", 3])
def test_entry_that_is_not_a_mapping_is_reported(
    tmp_path: Path, registry: SourceRegistry, entry: object
) -> None:
    with pytest.raises(ParameterError, match="erwartet eine Zuordnung"):
        load_parameter_set(parameter_file(tmp_path, {"rate": entry}), registry)


# --- a scenario file sets a parameter in whole steps only on the steps of its slider ------------

YEAR_PARAMETER = {
    "unit": "Jahr",
    "value": 2040.0,
    "scenarios": {},
    "slider": {"min": 2025.0, "max": 2100.0, "step": 1.0},
}
"""A parameter that counts in whole years, like the last year of the trends."""


@pytest.mark.parametrize(("value", "accepted"), [(2041.0, True), (2040.5, False)])
def test_a_scenario_file_sets_a_year_only_on_a_step_of_its_slider(
    tmp_path: Path, registry: SourceRegistry, value: float, accepted: bool
) -> None:
    base = load_parameter_set(
        parameter_file(tmp_path, {"last_year": parameter(**YEAR_PARAMETER)}), registry
    )
    assert base["last_year"].takes_whole_steps
    override = {"value": value, "sources": [ref("office_table")], "rationale": "x"}
    path = _scenario(tmp_path, {"last_year": override})
    if accepted:
        load_scenario(path, base, registry)
    else:
        with pytest.raises(ParameterError, match="zwischen den Schritten des Reglers"):
            load_scenario(path, base, registry)


@pytest.mark.parametrize(
    "unit", ["Franken pro Monat (laufende Preise)", "Renten", "Personen pro Jahr", "Punkte"]
)
def test_amounts_index_points_and_counts_may_lie_between_the_steps(
    tmp_path: Path, registry: SourceRegistry, unit: str
) -> None:
    """The model reads them as decimal numbers, even where the slider moves in whole steps."""
    data = parameter(**{**YEAR_PARAMETER, "unit": unit})
    base = load_parameter_set(parameter_file(tmp_path, {"amount": data}), registry)
    assert not base["amount"].takes_whole_steps
    override = {"value": 2040.5, "sources": [ref("office_table")], "rationale": "x"}
    load_scenario(_scenario(tmp_path, {"amount": override}), base, registry)


def test_an_age_with_a_note_in_brackets_counts_in_whole_years(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    data = parameter(**{**YEAR_PARAMETER, "unit": "Jahre (Alter am 31. Dezember)"})
    base = load_parameter_set(parameter_file(tmp_path, {"age": data}), registry)
    assert base["age"].takes_whole_steps


def test_a_slider_with_own_values_between_its_steps_takes_any_value(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    """A year such as 2040.25: its own value is not on a step, so the steps do not bind."""
    data = parameter(**{**YEAR_PARAMETER, "value": 2040.25})
    base = load_parameter_set(parameter_file(tmp_path, {"last_year": data}), registry)
    assert not base["last_year"].takes_whole_steps
    override = {"value": 2040.5, "sources": [ref("office_table")], "rationale": "x"}
    load_scenario(_scenario(tmp_path, {"last_year": override}), base, registry)


def test_sliders_in_fractions_never_bind_to_their_steps(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    base = load_parameter_set(parameter_file(tmp_path, {"rate": parameter()}), registry)
    assert not base["rate"].takes_whole_steps  # step 0.001
    override = {"value": 0.0125, "sources": [ref("office_table")], "rationale": "x"}
    load_scenario(_scenario(tmp_path, {"rate": override}), base, registry)


def test_the_parameters_in_whole_steps_of_the_repository_are_years_ages_and_pairs() -> None:
    sources = load_sources(paths.SOURCES_FILE)
    base = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    whole = [p for p in base.parameters.values() if p.takes_whole_steps]
    ids = {p.id for p in whole}
    assert {"pension_trend_last_year", "commuter_pension_lag", "mortality_plateau_age"} <= ids
    assert {"ageing_factor_pairs", "contribution_first_age"} <= ids
    assert not {"minimum_pension", "iv_debt_repayment", "emigration", "fund_real_return"} & ids
    assert {p.unit.split(" (")[0] for p in whole} <= set(WHOLE_NUMBER_UNITS)
