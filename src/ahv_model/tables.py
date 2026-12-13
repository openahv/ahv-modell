"""Tables by age and sex: read and check the files in ``data/processed/``.

Death probabilities, fertility rates and migration by age are tables, not single values
(Entscheid Q-2.8 (Altersprofile als Tabellen)). A table is listed under ``tables:`` in
``parameters/base.yaml`` (schema: class :class:`ahv_model.parameters.Table`) and its values lie
in a CSV file that a script in ``scripts/`` writes from an original file of the BFS.

A table file has the format of the reference values (:mod:`ahv_model.reference`) with the two
further columns ``sex`` (``men``, ``women``) and ``age`` (completed years): one line per value,
each with its source and its location in the source. The files hold only official cell values,
unchanged. Normalising, summing and scaling is done by the formulas of the model.

``uv run ahv check`` rejects a table when

* the file is missing or not a valid reference file (format, official source and location in
  every line),
* a line cites a source that the table does not list,
* a combination of scenario, support year, sex and age is missing, or there is a line that the
  table does not announce (every combination occurs exactly once),
* a value lies outside ``bounds``.
"""

from __future__ import annotations

from itertools import product
from pathlib import Path

import pandas as pd

from ahv_model.parameters import ParameterError, ParameterSet, Table
from ahv_model.reference import check_reference_file, load_reference
from ahv_model.sources import SourceRegistry

KEY_COLUMNS = ["scenario", "year", "sex", "age"]
"""Columns that identify a value of a table."""


def load_tables(
    parameter_set: ParameterSet, sources: SourceRegistry, repo_root: Path
) -> dict[str, pd.DataFrame]:
    """Read and check the file of every table of a parameter set.

    Parameters
    ----------
    parameter_set : ParameterSet
        The validated parameters with their ``tables``.
    sources : SourceRegistry
        The source register.
    repo_root : pathlib.Path
        Root of the repository; the paths of the files are relative to it.

    Returns
    -------
    dict[str, pandas.DataFrame]
        Table ID -> content of the file (``age`` as whole number). Pass it to
        :func:`ahv_model.parameters.resolve`.

    Raises
    ------
    ParameterError
        With a list of all problems found.
    """
    return check_table_files(parameter_set.tables, sources, repo_root)


def check_table_files(
    tables: dict[str, Table], sources: SourceRegistry, repo_root: Path
) -> dict[str, pd.DataFrame]:
    """Read and check the file of every table (body of :func:`load_tables`).

    Also used for the tables of the test against the past
    (``validation/vergangenheit_tabellen.yaml``).

    Parameters
    ----------
    tables : dict[str, Table]
        Table ID -> entry of the table in the parameter file.
    sources : SourceRegistry
        The source register.
    repo_root : pathlib.Path
        Root of the repository; the paths of the files are relative to it.

    Returns
    -------
    dict[str, pandas.DataFrame]
        Table ID -> content of the file (``age`` as whole number).

    Raises
    ------
    ParameterError
        With a list of all problems found.
    """
    frames: dict[str, pd.DataFrame] = {}
    problems: list[str] = []
    for table in tables.values():
        path = repo_root / table.file
        if not path.is_file():
            problems.append(f"  - Tabelle «{table.id}»: Datei «{table.file}» fehlt")
            continue
        file_problems = check_reference_file(path, sources)
        if file_problems:
            file_problems.insert(0, f"  - Tabelle «{table.id}»: Datei «{table.file}» ist ungültig")
        else:
            frame = load_reference(path)
            file_problems = check_table(table, frame)
            frames[table.id] = frame.astype({"age": int}) if not file_problems else frame
        problems.extend(file_problems)
    if problems:
        raise ParameterError("Tabellen:\n" + "\n".join(problems))
    return frames


def check_table(table: Table, frame: pd.DataFrame) -> list[str]:
    """Problems of the content of a table file that is a valid reference file.

    Parameters
    ----------
    table : Table
        The entry of the table in the parameter file.
    frame : pandas.DataFrame
        The content of the file, from :func:`ahv_model.reference.load_reference`.

    Returns
    -------
    list[str]
        One line per problem; empty if the file holds exactly what the table announces: every
        combination of scenario, support year, sex and age once, no line more, every value
        inside ``bounds``, every source one that the table lists.
    """
    context = f"  - Tabelle «{table.id}»"
    missing = [name for name in ("sex", "age") if name not in frame.columns]
    if missing:
        return [f"{context}: Spalten fehlen: {', '.join(missing)}"]
    problems: list[str] = []
    foreign = sorted(set(frame["source_id"]) - set(table.sources))
    if foreign:
        problems.append(f"{context}: Quelle «{foreign[0]}» steht nicht in «sources» der Tabelle")
    ages = range(table.ages.first, table.ages.last + 1)
    expected = {
        (scenario, str(year), sex, str(age))
        for scenario, year, sex, age in product(table.scenarios, table.years, table.sexes, ages)
    }
    found = list(zip(*(frame[column].astype(str) for column in KEY_COLUMNS), strict=True))
    absent = sorted(expected - set(found))
    if absent:
        problems.append(f"{context}: {len(absent)} Werte fehlen, der erste: {_key(absent[0])}")
    surplus = sorted(set(found) - expected)
    if surplus:
        problems.append(
            f"{context}: {len(surplus)} Zeilen gehören nicht zur Tabelle, die erste: "
            f"{_key(surplus[0])}"
        )
    if len(found) != len(set(found)):
        problems.append(
            f"{context}: eine Kombination aus Szenario, Jahr, Geschlecht und Alter doppelt"
        )
    outside = frame[(frame["value"] < table.bounds.min) | (frame["value"] > table.bounds.max)]
    if len(outside):
        problems.append(
            f"{context}: {len(outside)} Werte ausserhalb von [{table.bounds.min}, "
            f"{table.bounds.max}], der erste: {outside['value'].iloc[0]}"
        )
    return problems


def _key(key: tuple[str, ...]) -> str:
    """A key as text for a message."""
    return ", ".join(f"{name} {value}" for name, value in zip(KEY_COLUMNS, key, strict=True))
