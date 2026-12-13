"""Tables by age and sex: schema, file check, resolving.

Entscheid Q-2.8 (Altersprofile als Tabellen).

A table is listed under ``tables:`` of the parameter file; its numbers lie in a CSV file in
``data/processed/`` in the format of the reference values with the columns ``sex`` and ``age``.
"""

import re
from collections.abc import Sequence
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pytest

from ahv_model.parameters import (
    ParameterError,
    ParameterSet,
    ResolvedTable,
    load_parameter_set,
    resolve,
)
from ahv_model.reference import reference_csv
from ahv_model.sources import SourceRegistry
from ahv_model.tables import load_tables
from tests.helpers import parameter, parameter_file, write_yaml

SEXES = ("men", "women")
TABLE_FILE = "data/processed/demography/mortality.csv"
SCENARIOS_MESSAGE = re.escape("«scenarios» ist [base], [base, low, high] oder [actual]")


# --- helpers: a table entry, its file, the parameter file --------------------------------------


def _entry(**changes: Any) -> dict[str, Any]:
    """A valid table entry: scenario base, years 2025 and 2055, both sexes, ages 0 to 2."""
    data: dict[str, Any] = {
        "label": "Sterbewahrscheinlichkeiten",
        "description": "Ein Profil für Tests.",
        "unit": "Wahrscheinlichkeit",
        "kind": "official",
        "file": TABLE_FILE,
        "scenarios": ["base"],
        "years": [2025, 2055],
        "sexes": ["men", "women"],
        "ages": {"first": 0, "last": 2},
        "bounds": {"min": 0.0, "max": 1.0},
        "sources": ["office_table"],
        "rationale": "Für Tests.",
        "horizon": 2055,
        "after_horizon": "our_decision",
        "set_by": "Projekt OpenAHV",
    }
    data.update(changes)
    if data["after_horizon"] is None and "set_by" not in changes:
        del data["set_by"]
    return data


def _value(scenario: str, year: int, sex: str, age: int) -> float:
    """A different number for every combination, linear in the year, between 0 and 1."""
    scenario_part = {"base": 0.0, "low": 0.2, "high": 0.4, "actual": 0.0}[scenario]
    return scenario_part + 0.1 * SEXES.index(sex) + (year - 2000) / 1000 + age / 10000


def _frame(
    scenarios: Sequence[str] = ("base",),
    years: Sequence[int] = (2025, 2055),
    sexes: Sequence[str] = SEXES,
    ages: Sequence[int] = range(3),
    source: str = "office_table",
) -> pd.DataFrame:
    """All values of a table, one row each, in the columns of a reference file."""
    rows = [
        {
            "quantity": "mortality",
            "label": "Sterbewahrscheinlichkeit",
            "sex": sex,
            "age": age,
            "scenario": scenario,
            "year": year,
            "value": _value(scenario, year, sex, age),
            "unit": "Wahrscheinlichkeit",
            "source_id": source,
            "at": "Tabelle T1, Zeile 3",
        }
        for scenario in scenarios
        for year in years
        for sex in sexes
        for age in ages
    ]
    return pd.DataFrame(rows)


def _expected(
    scenario: str,
    years: Sequence[int] = (2025, 2055),
    sexes: Sequence[str] = SEXES,
    ages: Sequence[int] = range(3),
) -> np.ndarray:
    """The array ``[support year, sex, age]`` that ``_frame`` stands for."""
    return np.array(
        [[[_value(scenario, y, s, a) for a in ages] for s in sexes] for y in years], dtype=float
    )


def _write(
    root: Path,
    frame: pd.DataFrame,
    file: str = TABLE_FILE,
    extra_columns: tuple[str, ...] = ("sex", "age"),
    reverse: bool = False,
) -> None:
    """Write a table file below ``root``; ``reverse`` turns the order of the lines around."""
    text = reference_csv(frame, extra_columns)
    if reverse:
        header, *rows = text.splitlines()
        text = "\n".join([header, *reversed(rows)]) + "\n"
    path = root / file
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def _parameter_file(tmp_path: Path, tables: dict[str, Any]) -> Path:
    """The parameter file with one valid parameter and the given ``tables:``."""
    content = {
        "schema_version": 1,
        "title": "Test",
        "years": {"start": 2025, "end": 2130},
        "parameters": {"rate": parameter()},
        "tables": tables,
    }
    return write_yaml(tmp_path / "base.yaml", content)


def _set(tmp_path: Path, registry: SourceRegistry, tables: dict[str, Any]) -> ParameterSet:
    return load_parameter_set(_parameter_file(tmp_path, tables), registry)


def _loaded(
    tmp_path: Path,
    registry: SourceRegistry,
    frame: pd.DataFrame | None = None,
    entry: dict[str, Any] | None = None,
    reverse: bool = False,
) -> tuple[ParameterSet, dict[str, pd.DataFrame]]:
    """Write the file of the table ``mortality``, load parameters and tables."""
    entry = entry if entry is not None else _entry()
    _write(tmp_path, _frame() if frame is None else frame, entry["file"], reverse=reverse)
    parameter_set = _set(tmp_path, registry, {"mortality": entry})
    return parameter_set, load_tables(parameter_set, registry, tmp_path)


def _load_error(tmp_path: Path, registry: SourceRegistry, frame: pd.DataFrame | None = None) -> str:
    """Write the file, load the tables and return the message of the error."""
    _write(tmp_path, _frame() if frame is None else frame)
    parameter_set = _set(tmp_path, registry, {"mortality": _entry()})
    with pytest.raises(ParameterError) as error:
        load_tables(parameter_set, registry, tmp_path)
    return str(error.value)


@pytest.fixture
def two_sources(registry: SourceRegistry) -> SourceRegistry:
    """The test register with a second official dataset, ``other_office_table``."""
    other = registry["office_table"].model_copy(
        update={
            "id": "other_office_table",
            "url": "https://www.bfs.admin.ch/test/andere.xlsx",
            "file": "data/raw/other_office_table/test.xlsx",
        }
    )
    sources = {**registry.sources, "other_office_table": other}
    return registry.model_copy(update={"sources": sources})


# --- schema: the entry under ``tables:`` -------------------------------------------------------


def test_valid_table_entry_is_accepted(tmp_path: Path, registry: SourceRegistry) -> None:
    table = _set(tmp_path, registry, {"mortality": _entry()}).tables["mortality"]
    assert table.id == "mortality"
    assert table.scenarios == ["base"]
    assert table.ages.last == 2


def test_parameter_file_without_tables_has_none(tmp_path: Path, registry: SourceRegistry) -> None:
    path = parameter_file(tmp_path, {"rate": parameter()})
    assert load_parameter_set(path, registry).tables == {}


@pytest.mark.parametrize("scenarios", [["base", "low", "high"], ["base"], ["actual"]])
def test_allowed_scenario_lists_are_accepted(
    tmp_path: Path, registry: SourceRegistry, scenarios: list[str]
) -> None:
    table = _set(tmp_path, registry, {"mortality": _entry(scenarios=scenarios)}).tables["mortality"]
    assert table.scenarios == scenarios


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"scenarios": ["base", "low"]}, SCENARIOS_MESSAGE),
        ({"scenarios": ["low", "high"]}, SCENARIOS_MESSAGE),
        ({"scenarios": ["high", "low", "base"]}, SCENARIOS_MESSAGE),
        ({"scenarios": ["base", "base"]}, SCENARIOS_MESSAGE),
        ({"scenarios": ["actual", "base"]}, SCENARIOS_MESSAGE),
        ({"scenarios": []}, SCENARIOS_MESSAGE),
        ({"scenarios": ["medium"]}, "Feld «scenarios"),
        ({"years": [2055, 2025]}, "Stützjahre aufsteigend und jedes nur einmal"),
        ({"years": [2025, 2025, 2055]}, "Stützjahre aufsteigend und jedes nur einmal"),
        ({"years": []}, "Feld «years»"),
        ({"sexes": ["women", "men"]}, "«men» vor «women»"),
        ({"sexes": ["men", "men"]}, "«men» vor «women»"),
        ({"sexes": ["men", "women", "men"]}, "«men» vor «women»"),
        ({"sexes": ["other"]}, "Feld «sexes"),
        ({"ages": {"first": 5, "last": 2}}, "«first» darf nicht nach «last» liegen"),
        ({"kind": "assumption"}, "Feld «kind»"),
        ({"file": "data/raw/mortality.csv"}, "Feld «file»"),
        ({"file": "parameters/mortality.csv"}, "Feld «file»"),
        ({"file": "data/processed/mortality.xlsx"}, "Feld «file»"),
        ({"file": "data/processed/../mortality.csv"}, "Feld «file»"),
        ({"sources": []}, "Feld «sources»"),
        ({"sources": ["no_such_source"]}, "unbekannte Quellen-ID «no_such_source»"),
        ({"sources": ["our_decision"]}, "«our_decision» ist keine amtliche Quelle"),
        ({"sources": ["private_study"]}, "«private_study» ist keine amtliche Quelle"),
        ({"sources": ["example_dataset"]}, "«example_dataset» ist keine amtliche Quelle"),
        ({"sources": ["office_table", "our_decision"]}, "«our_decision» ist keine amtliche"),
    ],
)
def test_invalid_table_entry_is_rejected(
    tmp_path: Path, registry: SourceRegistry, changes: dict[str, Any], message: str
) -> None:
    with pytest.raises(ParameterError, match=f"Tabelle «mortality».*{message}"):
        _set(tmp_path, registry, {"mortality": _entry(**changes)})


# --- load_tables: the file -----------------------------------------------------------------------


def test_valid_table_loads_with_integer_ages(tmp_path: Path, registry: SourceRegistry) -> None:
    _, frames = _loaded(tmp_path, registry)
    assert set(frames) == {"mortality"}
    frame = frames["mortality"]
    assert len(frame) == 1 * 2 * 2 * 3  # scenarios * years * sexes * ages
    assert pd.api.types.is_integer_dtype(frame["age"])
    row = frame[(frame["sex"] == "women") & (frame["age"] == 1) & (frame["year"] == 2055)]
    assert float(row["value"].iloc[0]) == pytest.approx(_value("base", 2055, "women", 1))


def test_every_table_of_the_parameter_file_is_loaded(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    second = _entry(file="data/processed/fertility.csv", sexes=["women"], years=[2025])
    _write(tmp_path, _frame())
    _write(tmp_path, _frame(sexes=["women"], years=[2025]), "data/processed/fertility.csv")
    parameter_set = _set(tmp_path, registry, {"mortality": _entry(), "fertility": second})
    frames = load_tables(parameter_set, registry, tmp_path)
    assert set(frames) == {"mortality", "fertility"}
    assert len(frames["fertility"]) == 1 * 1 * 1 * 3


def test_no_tables_load_to_an_empty_result(tmp_path: Path, registry: SourceRegistry) -> None:
    path = parameter_file(tmp_path, {"rate": parameter()})
    assert load_tables(load_parameter_set(path, registry), registry, tmp_path) == {}


def test_values_on_the_bounds_are_accepted(tmp_path: Path, registry: SourceRegistry) -> None:
    frame = _frame()
    frame.loc[0, "value"] = 0.0
    frame.loc[1, "value"] = 1.0
    _, frames = _loaded(tmp_path, registry, frame)
    assert frames["mortality"]["value"].min() == 0.0
    assert frames["mortality"]["value"].max() == 1.0


def test_table_may_cite_several_of_its_sources(
    tmp_path: Path, registry: SourceRegistry, two_sources: SourceRegistry
) -> None:
    frame = _frame()
    frame.loc[0, "source_id"] = "other_office_table"
    entry = _entry(sources=["office_table", "other_office_table"])
    _, frames = _loaded(tmp_path, two_sources, frame, entry)
    assert set(frames["mortality"]["source_id"]) == {"office_table", "other_office_table"}


def test_missing_file_is_rejected(tmp_path: Path, registry: SourceRegistry) -> None:
    parameter_set = _set(tmp_path, registry, {"mortality": _entry()})
    with pytest.raises(ParameterError, match=f"Tabelle «mortality»: Datei «{TABLE_FILE}» fehlt"):
        load_tables(parameter_set, registry, tmp_path)


def test_file_is_looked_up_below_the_repository_root(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    (tmp_path / "root").mkdir()
    _write(tmp_path / "root", _frame())
    parameter_set = _set(tmp_path, registry, {"mortality": _entry()})
    assert set(load_tables(parameter_set, registry, tmp_path / "root")) == {"mortality"}
    with pytest.raises(ParameterError, match="fehlt"):
        load_tables(parameter_set, registry, tmp_path)


@pytest.mark.parametrize(
    ("dropped", "message"),
    [
        (
            {"sex": "women", "age": 1, "year": 2055},
            "1 Werte fehlen, der erste: scenario base, year 2055, sex women, age 1",
        ),
        (
            {"sex": "women"},
            "6 Werte fehlen, der erste: scenario base, year 2025, sex women, age 0",
        ),
        (
            {"year": 2055},
            "6 Werte fehlen, der erste: scenario base, year 2055, sex men, age 0",
        ),
    ],
    ids=["one value", "one sex", "one year"],
)
def test_missing_combination_is_rejected(
    tmp_path: Path, registry: SourceRegistry, dropped: dict[str, Any], message: str
) -> None:
    frame = _frame()
    gone = pd.Series(True, index=frame.index)
    for column, value in dropped.items():
        gone &= frame[column] == value
    error = _load_error(tmp_path, registry, frame[~gone])
    assert f"Tabelle «mortality»: {message}" in error


@pytest.mark.parametrize(
    ("surplus", "message"),
    [
        (
            _frame(years=[2025], sexes=["men"], ages=[3]),
            "scenario base, year 2025, sex men, age 3",
        ),
        (
            _frame(years=[2040], sexes=["men"], ages=[0]),
            "scenario base, year 2040, sex men, age 0",
        ),
        (
            _frame(scenarios=["low"], years=[2025], sexes=["men"], ages=[0]),
            "scenario low, year 2025, sex men, age 0",
        ),
    ],
    ids=["age", "year", "scenario"],
)
def test_surplus_row_is_rejected(
    tmp_path: Path, registry: SourceRegistry, surplus: pd.DataFrame, message: str
) -> None:
    frame = pd.concat([_frame(), surplus], ignore_index=True)
    error = _load_error(tmp_path, registry, frame)
    assert f"Tabelle «mortality»: 1 Zeilen gehören nicht zur Tabelle, die erste: {message}" in error


def test_rows_of_a_sex_the_table_does_not_announce_are_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    _write(tmp_path, _frame())  # both sexes in the file
    parameter_set = _set(tmp_path, registry, {"mortality": _entry(sexes=["women"])})
    with pytest.raises(ParameterError, match="Tabelle «mortality»: 6 Zeilen gehören nicht"):
        load_tables(parameter_set, registry, tmp_path)


def test_combination_with_two_values_is_rejected(tmp_path: Path, registry: SourceRegistry) -> None:
    frame = _frame()
    twin = frame.iloc[[0]].assign(quantity="mortality_copy")  # another key for the file checker
    error = _load_error(tmp_path, registry, pd.concat([frame, twin], ignore_index=True))
    assert "Tabelle «mortality»: eine Kombination aus Szenario, Jahr, Geschlecht und Alter" in error


@pytest.mark.parametrize("bad", [1.5, -0.1])
def test_value_outside_the_bounds_is_rejected(
    tmp_path: Path, registry: SourceRegistry, bad: float
) -> None:
    frame = _frame()
    frame.loc[0, "value"] = bad
    error = _load_error(tmp_path, registry, frame)
    assert f"Tabelle «mortality»: 1 Werte ausserhalb von [0.0, 1.0], der erste: {bad}" in error


def test_row_citing_a_source_the_table_does_not_list_is_rejected(
    tmp_path: Path, two_sources: SourceRegistry
) -> None:
    frame = _frame()
    frame.loc[0, "source_id"] = "other_office_table"
    error = _load_error(tmp_path, two_sources, frame)
    assert "Tabelle «mortality»: Quelle «other_office_table» steht nicht in «sources»" in error


def test_file_with_a_row_without_location_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    frame = _frame()
    frame.loc[0, "at"] = ""
    error = _load_error(tmp_path, registry, frame)
    assert re.search(r"mortality\.csv, Zeile \d+: Spalte «at»", error)


def test_file_with_a_row_from_a_source_that_is_not_official_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    frame = _frame()
    frame.loc[0, "source_id"] = "our_decision"
    error = _load_error(tmp_path, registry, frame)
    assert re.search(r"mortality\.csv, Zeile \d+: Spalte «source_id»", error)


def test_file_that_is_no_reference_file_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    path = tmp_path / TABLE_FILE
    path.parent.mkdir(parents=True)
    path.write_text("a,b\n1,2\n", encoding="utf-8", newline="\n")
    parameter_set = _set(tmp_path, registry, {"mortality": _entry()})
    with pytest.raises(ParameterError, match=r"mortality\.csv: Pflichtspalten fehlen"):
        load_tables(parameter_set, registry, tmp_path)


def test_file_without_the_columns_sex_and_age_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    frame = _frame(sexes=["men"], ages=[0]).drop(columns=["sex", "age"])
    _write(tmp_path, frame, extra_columns=())
    parameter_set = _set(tmp_path, registry, {"mortality": _entry()})
    with pytest.raises(ParameterError, match="Tabelle «mortality»: Spalten fehlen: sex, age"):
        load_tables(parameter_set, registry, tmp_path)


def test_problems_of_all_tables_are_reported_at_once(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    tables = {
        "first": _entry(file="data/processed/first.csv"),
        "second": _entry(file="data/processed/second.csv"),
    }
    parameter_set = _set(tmp_path, registry, tables)
    with pytest.raises(ParameterError) as error:
        load_tables(parameter_set, registry, tmp_path)
    assert "Tabelle «first»" in str(error.value)
    assert "Tabelle «second»" in str(error.value)


# --- resolve: an array [support year, sex, age] per scenario ---------------------------------------


@pytest.mark.parametrize("scenario", ["base", "low", "high"])
def test_table_with_three_scenarios_gives_the_rows_of_the_scenario(
    tmp_path: Path, registry: SourceRegistry, scenario: str
) -> None:
    every = ["base", "low", "high"]
    parameter_set, frames = _loaded(tmp_path, registry, _frame(every), _entry(scenarios=every))
    table = resolve(parameter_set, scenario, frames).tables["mortality"]
    np.testing.assert_allclose(table.values, _expected(scenario))


@pytest.mark.parametrize("scenario", ["base", "low", "high"])
@pytest.mark.parametrize("in_file", ["base", "actual"])
def test_table_with_one_scenario_is_the_same_in_every_scenario(
    tmp_path: Path, registry: SourceRegistry, in_file: str, scenario: str
) -> None:
    parameter_set, frames = _loaded(
        tmp_path, registry, _frame([in_file]), _entry(scenarios=[in_file])
    )
    table = resolve(parameter_set, scenario, frames).tables["mortality"]
    np.testing.assert_allclose(table.values, _expected(in_file))


def test_resolve_without_tables_gives_none(tmp_path: Path, registry: SourceRegistry) -> None:
    parameter_set, _ = _loaded(tmp_path, registry)
    assert resolve(parameter_set, "base").tables == {}


def test_array_is_year_by_sex_by_age_with_men_before_women_whatever_the_file_order(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    ages = list(range(12))  # a text sort would put 10 and 11 before 2
    entry = _entry(ages={"first": 0, "last": 11})
    parameter_set, frames = _loaded(tmp_path, registry, _frame(ages=ages), entry, reverse=True)
    first_line = (tmp_path / TABLE_FILE).read_text(encoding="utf-8").splitlines()[1]
    assert ",women," in first_line  # the file starts with women, last support year, last age
    table = resolve(parameter_set, "base", frames).tables["mortality"]
    assert table.values.shape == (2, 2, 12)
    np.testing.assert_array_equal(table.years, [2025, 2055])
    np.testing.assert_allclose(table.values, _expected("base", ages=ages))


def test_first_age_is_the_first_age_of_the_table(tmp_path: Path, registry: SourceRegistry) -> None:
    entry = _entry(ages={"first": 3, "last": 5})
    parameter_set, frames = _loaded(tmp_path, registry, _frame(ages=[3, 4, 5]), entry)
    table = resolve(parameter_set, "base", frames).tables["mortality"]
    assert table.first_age == 3
    assert table.values.shape == (2, 2, 3)
    assert table.values[0, 0, 0] == pytest.approx(_value("base", 2025, "men", 3))


def test_table_of_one_sex_has_one_sex_axis(tmp_path: Path, registry: SourceRegistry) -> None:
    entry = _entry(sexes=["women"])
    parameter_set, frames = _loaded(tmp_path, registry, _frame(sexes=["women"]), entry)
    table = resolve(parameter_set, "base", frames).tables["mortality"]
    np.testing.assert_allclose(table.values, _expected("base", sexes=["women"]))


def test_resolved_table_in_the_years_follows_the_numbers_of_the_file(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameter_set, frames = _loaded(tmp_path, registry)
    table = resolve(parameter_set, "base", frames).tables["mortality"]
    in_2040 = table.in_years(np.array([2040]))[0]  # the values of the file are linear in the year
    np.testing.assert_allclose(in_2040, _expected("base", years=[2040])[0])


def test_table_with_one_support_year_is_constant_in_time(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    entry = _entry(scenarios=["actual"], years=[2025])
    parameter_set, frames = _loaded(tmp_path, registry, _frame(["actual"], years=[2025]), entry)
    table = resolve(parameter_set, "high", frames).tables["mortality"]
    every_year = table.in_years(np.arange(2025, 2131))
    np.testing.assert_allclose(every_year, np.tile(_expected("actual", years=[2025]), (106, 1, 1)))


# --- ResolvedTable.in_years: the rule of the time paths ---------------------------------------------

SEX_BY_AGE = np.array([[1.0, 2.0], [3.0, 4.0]])
"""The table in the first support year of ``_hand_table``: ``[sex, age]``."""


def _hand_table() -> ResolvedTable:
    """Support years 2025, 2035 and 2055; the whole table is 1, 2 and 4 times ``SEX_BY_AGE``."""
    factors = np.array([1.0, 2.0, 4.0])
    return ResolvedTable(
        years=np.array([2025, 2035, 2055]),
        values=factors[:, None, None] * SEX_BY_AGE,
        first_age=0,
    )


@pytest.mark.parametrize(("year", "factor"), [(2025, 1.0), (2035, 2.0), (2055, 4.0)])
def test_in_years_gives_the_support_values_at_the_support_years(year: int, factor: float) -> None:
    result = _hand_table().in_years(np.array([year]))
    np.testing.assert_array_equal(result[0], factor * SEX_BY_AGE)


@pytest.mark.parametrize(
    ("year", "factor"),
    [
        (2030, 1.5),  # halfway between 2025 (1) and 2035 (2)
        (2026, 1.1),  # one tenth of the way
        (2045, 3.0),  # halfway between 2035 (2) and 2055 (4)
        (2050, 3.5),  # three quarters of the way
    ],
)
def test_in_years_is_linear_between_two_support_years(year: int, factor: float) -> None:
    result = _hand_table().in_years(np.array([year]))
    np.testing.assert_allclose(result[0], factor * SEX_BY_AGE)


@pytest.mark.parametrize(("year", "factor"), [(2000, 1.0), (2024, 1.0), (2056, 4.0), (2130, 4.0)])
def test_in_years_is_constant_before_the_first_and_after_the_last_support_year(
    year: int, factor: float
) -> None:
    result = _hand_table().in_years(np.array([year]))
    np.testing.assert_allclose(result[0], factor * SEX_BY_AGE)


def test_in_years_gives_one_table_per_year() -> None:
    years = np.arange(2020, 2061)
    result = _hand_table().in_years(years)
    assert result.shape == (len(years), 2, 2)
    np.testing.assert_allclose(result[years.tolist().index(2030)], 1.5 * SEX_BY_AGE)


# --- horizon of a table: nothing stays official after it -----------------------------------------
# Entscheid Q-2.8 (Altersprofile als Tabellen), point 2.


def test_table_without_horizon_is_rejected(tmp_path: Path, registry: SourceRegistry) -> None:
    entry = _entry()
    del entry["horizon"]
    with pytest.raises(ParameterError, match="horizon"):
        _set(tmp_path, registry, {"mortality": entry})


def test_support_year_after_the_horizon_of_a_table_is_rejected(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    with pytest.raises(
        ParameterError, match="Stützjahr 2055 liegt nach dem amtlichen Horizont 2040"
    ):
        _set(tmp_path, registry, {"mortality": _entry(horizon=2040)})


def test_table_that_runs_on_after_its_horizon_must_name_a_decision(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    with pytest.raises(ParameterError, match=r"amtlich nur bis 2055.*«after_horizon»"):
        _set(tmp_path, registry, {"mortality": _entry(after_horizon=None)})


def test_table_after_the_horizon_says_who_set_it(tmp_path: Path, registry: SourceRegistry) -> None:
    """An assumption after the horizon names who set it, as a parameter does.

    Entscheid Q-2.9 (Herkunft und Markierung der Annahmen).
    """
    with pytest.raises(ParameterError, match="«set_by» nennt, wer sie festgelegt hat"):
        _set(tmp_path, registry, {"mortality": _entry(set_by=None)})


def test_table_of_start_values_names_no_set_by(tmp_path: Path, registry: SourceRegistry) -> None:
    entry = _entry(years=[2025], horizon=2025, after_horizon=None, set_by="Projekt OpenAHV")
    with pytest.raises(ParameterError, match="nur zusammen mit «after_horizon»"):
        _set(tmp_path, registry, {"mortality": entry})


@pytest.mark.parametrize("source_id", ["office_table", "unknown_source"])
def test_after_horizon_must_be_a_decision(
    tmp_path: Path, registry: SourceRegistry, source_id: str
) -> None:
    with pytest.raises(ParameterError, match="«after_horizon» nennt keinen Entscheid"):
        _set(tmp_path, registry, {"mortality": _entry(after_horizon=source_id)})


def test_table_of_start_values_needs_no_decision(tmp_path: Path, registry: SourceRegistry) -> None:
    """Its horizon is the base year; it is not used afterwards."""
    entry = _entry(years=[2025], horizon=2025, after_horizon=None)
    assert _set(tmp_path, registry, {"mortality": entry}).tables["mortality"].horizon == 2025


def test_resolved_parameters_name_the_last_official_year_of_a_table(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    parameter_set, frames = _loaded(tmp_path, registry)
    assert resolve(parameter_set, "base", frames).official_until["mortality"] == 2055
