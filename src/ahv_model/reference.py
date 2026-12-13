"""Reference values: official figures the model is compared with (validation stage 4).

Reference values are numbers published by an office (BSV financial perspectives, BFS
population scenarios) or actual values. The model is compared with them within the
tolerances of ``validation/tolerances.yaml``. They lie as CSV files in
``validation/reference/``, as the office publishes them, for all scenarios and with their
price basis (decision Q-3.1). A script in ``scripts/`` writes each file from an original file
in ``data/raw/`` or, if it may not be redistributed, in ``data/raw-local/``; nobody edits the
files by hand. The chapter «Datenquellen» of the Methodenbericht lists the sources.

No number without origin (decisions Q-1.7 and Q-3.1): every
single value names its source (an ID of ``data/sources.yaml``) and its location in it
(``at``: sheet and cell, table and row, ...). ``uv run ahv check`` rejects a file otherwise
(:func:`check_reference_dir`).

File format: CSV, UTF-8 without BOM, comma as separator, header line, line ending LF, one
line per value. Columns:

* ``quantity``: ID of the quantity, English (same pattern as source IDs), e.g. ``expenditure``
* ``label``: name in German, as in the source, e.g. «Total Ausgaben»
* ``scenario``: ``base``, ``low``, ``high`` or ``actual`` (actual value)
* ``year``: whole number from 1900 to 2200
* ``value``: number with decimal point, no thousands separator, no exponent
* ``unit``: unit as text, e.g. «Mio. CHF»
* ``source_id``: ID of an official source of ``data/sources.yaml`` (no example, no decision);
  a publication counts only with its original file and checksum (decisions Q-1.2 and Q-1.4)
* ``at``: location in the source, checked like ``at`` of a parameter
  (:class:`ahv_model.parameters.SourceRef`, decision Q-1.7)

Further columns are allowed (e.g. ``variant``, ``price_basis``, decision Q-3.1). They are
text and belong to the key of a line: all columns except ``label``, ``value``, ``unit``,
``source_id`` and ``at``. A key occurs only once. Empty fields are allowed only in further
columns.

The module has two halves: reading and checking a file (:func:`load_reference`,
:func:`check_reference_file`, :func:`check_reference_dir`) and writing one for the scripts
(:func:`reference_csv`, :func:`run_reference_script`).
"""

from __future__ import annotations

import argparse
import io
import math
import re
import sys
from collections.abc import Callable
from pathlib import Path

import numpy as np
import pandas as pd
from pydantic import ValidationError

from ahv_model import paths
from ahv_model.parameters import SourceRef, carries_official_value
from ahv_model.sources import ID_PATTERN, SourceRegistry, load_sources

REQUIRED_COLUMNS = ("quantity", "label", "scenario", "year", "value", "unit", "source_id", "at")
"""Columns every file has, in the order of the format description."""
VALUE_COLUMNS = ("label", "value", "unit", "source_id", "at")
"""Columns that do not belong to the key of a line."""
SCENARIOS = ("base", "low", "high", "actual")
"""Allowed values of ``scenario``; also the sort order in the files."""

YEAR_PATTERN = r"19[0-9]{2}|2[01][0-9]{2}|2200"
"""A year from 1900 to 2200."""
NUMBER_PATTERN = r"-?[0-9]+(\.[0-9]+)?"
"""A number with decimal point. No exponent, no ``nan``, no thousands separator."""
MAX_PROBLEMS = 20
"""Problems shown per file; the rest is counted (``… und <k> weitere``)."""
BOM = chr(0xFEFF)
"""Byte order mark; a reference file must not start with it."""


class ReferenceValueError(ValueError):
    """Raised when a table of reference values or an original file cannot be used.

    Examples are an unknown scenario, a value that is not a finite number, a column list that
    does not fit the format or an original file that is missing (decision Q-1.5).
    """


class LayoutError(ValueError):
    """Raised by a script when an original file does not look as expected.

    The script then stops instead of writing wrong numbers: for example a sheet that does not
    exist or a cell that is not a number (see :mod:`ahv_model.excel`).
    """


# --------------------------------------------------------------------------------------
# Reading and checking
# --------------------------------------------------------------------------------------


def load_reference(path: Path) -> pd.DataFrame:
    """Read a reference file: all columns as text, ``year`` as ``int``, ``value`` as ``float``.

    The file is not checked here; ``uv run ahv check`` does that (:func:`check_reference_file`).
    Empty fields stay empty strings, not missing values.

    Parameters
    ----------
    path : pathlib.Path
        The CSV file in ``validation/reference/``.

    Returns
    -------
    pandas.DataFrame
        One row per value, with the columns of the file. ``year`` is an integer in calendar
        years, ``value`` a float in the ``unit`` of its row, all other columns are text.

    Raises
    ------
    FileNotFoundError
        If the file does not exist.
    KeyError
        If the file has no column ``year`` or ``value``.
    ValueError
        If a ``year`` or ``value`` is not a number.
    """
    frame = pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8")
    return frame.astype({"year": int, "value": float})


def check_reference_file(path: Path, registry: SourceRegistry) -> list[str]:
    """List all problems of one reference file, as German lines.

    Checks the format of the module docstring: encoding and line endings, required columns,
    every field, the source of each value (existing, official, no example; decisions Q-1.2 and
    Q-1.4) and its location (decision Q-1.7), and that no key occurs twice. A file without
    values is a problem.

    Parameters
    ----------
    path : pathlib.Path
        The CSV file.
    registry : ahv_model.sources.SourceRegistry
        The source register.

    Returns
    -------
    list of str
        Lines like ``  - datei.csv, Zeile 7: Spalte «value»: …``; the header is line 1. At
        most :data:`MAX_PROBLEMS` problems, then a line ``… und <k> weitere``. Empty if the
        file is valid.
    """
    return _check_file(path, registry)[0]


def check_reference_dir(directory: Path, registry: SourceRegistry) -> tuple[list[str], int, int]:
    """Check all ``*.csv`` files of a folder (sorted by name, not in sub-folders).

    Parameters
    ----------
    directory : pathlib.Path
        The folder, usually ``validation/reference/``.
    registry : ahv_model.sources.SourceRegistry
        The source register.

    Returns
    -------
    problems : list of str
        The problem lines of all files, as in :func:`check_reference_file`.
    n_files : int
        Number of CSV files checked.
    n_values : int
        Number of values (data rows) in these files.

    Notes
    -----
    A folder that does not exist or holds no CSV file gives ``([], 0, 0)``.
    """
    problems: list[str] = []
    files = sorted(directory.glob("*.csv")) if directory.is_dir() else []
    values = 0
    for path in files:
        file_problems, count = _check_file(path, registry)
        problems.extend(file_problems)
        values += count
    return problems, len(files), values


def _check_file(path: Path, registry: SourceRegistry) -> tuple[list[str], int]:
    """Check one file: its problem lines and its number of values.

    Parameters
    ----------
    path : pathlib.Path
        The CSV file.
    registry : ahv_model.sources.SourceRegistry
        The source register.

    Returns
    -------
    tuple of (list of str, int)
        The problem lines (at most :data:`MAX_PROBLEMS` plus one line for the rest) and the
        number of data rows.
    """
    try:
        text = path.read_bytes().decode("utf-8")
    except (OSError, UnicodeDecodeError):
        return [f"  - {path.name}: nicht als UTF-8-Datei lesbar"], 0
    if text.startswith(BOM) or "\r" in text:
        return [f"  - {path.name}: UTF-8 ohne BOM und Zeilenenden LF verlangt"], 0
    try:  # without header: every line must have as many fields as the first one
        lines = pd.read_csv(
            io.StringIO(text), header=None, dtype=str, keep_default_na=False, skip_blank_lines=False
        ).fillna("")
    except (ValueError, pd.errors.ParserError) as error:
        return [f"  - {path.name}: keine gültige CSV-Datei ({error})"], 0
    header = list(lines.iloc[0])
    frame = lines.iloc[1:].set_axis(header, axis=1).reset_index(drop=True)
    missing = [name for name in REQUIRED_COLUMNS if name not in header]
    if missing or len(set(header)) != len(header):
        problem = f"Pflichtspalten fehlen: {', '.join(missing)}" if missing else "Spalten doppelt"
        return [f"  - {path.name}: {problem}"], len(frame)
    if frame.empty:
        return [f"  - {path.name}: keine Werte (nur die Kopfzeile)"], 0
    found = sorted(_problems(frame, registry))
    lines = [f"  - {path.name}, Zeile {row + 2}: {message}" for row, message in found]
    if len(lines) > MAX_PROBLEMS:
        lines = [*lines[:MAX_PROBLEMS], f"  - … und {len(lines) - MAX_PROBLEMS} weitere"]
    return lines, len(frame)


def _problems(frame: pd.DataFrame, registry: SourceRegistry) -> list[tuple[int, str]]:
    """List the problems of the rows of a table.

    Parameters
    ----------
    frame : pandas.DataFrame
        The data rows with the header as column names, all columns as text.
    registry : ahv_model.sources.SourceRegistry
        The source register.

    Returns
    -------
    list of tuple of (int, str)
        Row number counted from 0 (``-1`` for the header) and a German message.
    """
    wrong = {
        "quantity": ~frame["quantity"].str.fullmatch(ID_PATTERN),
        "label": frame["label"].str.strip() == "",
        "scenario": ~frame["scenario"].isin(SCENARIOS),
        "year": ~frame["year"].str.fullmatch(YEAR_PATTERN),
        "value": ~frame["value"].str.fullmatch(NUMBER_PATTERN),
        "unit": frame["unit"].str.strip() == "",
        "source_id": [not _is_official(registry, source_id) for source_id in frame["source_id"]],
        "at": [not _is_location(at) for at in frame["at"]],
    }
    expected = {
        "quantity": "eine Kennung (kleine Buchstaben, Ziffern und «_», am Anfang ein Buchstabe)",
        "label": "ein Text (nicht leer)",
        "scenario": f"eines von {', '.join(SCENARIOS)}",
        "year": "ein Jahr von 1900 bis 2200",
        "value": "eine Zahl mit Dezimalpunkt, ohne Tausendertrennzeichen und ohne Exponent",
        "unit": "ein Text (nicht leer)",
        "source_id": "eine amtliche Quelle aus data/sources.yaml (kein Beispiel; eine "
        "Publikation nur mit Originaldatei und Prüfsumme)",
        "at": "die Fundstelle des Werts (Tabelle, Zeile, Zelle oder Seite)",
    }
    problems: list[tuple[int, str]] = [
        (row, f"Spalte «{column}»: «{frame.at[row, column]}», verlangt ist {expected[column]}")
        for column, mask in wrong.items()
        for row in _rows(mask)
    ]
    odd = [name for name in frame.columns if not re.fullmatch(ID_PATTERN, name)]
    if odd:
        problems.append((-1, f"Spaltennamen sind keine Kennung: {', '.join(odd)}"))
    keys = [name for name in frame.columns if name not in VALUE_COLUMNS]
    problems.extend(
        (row, "doppelter Schlüssel: " + ", ".join(f"{n} «{frame.at[row, n]}»" for n in keys))
        for row in _rows(frame.duplicated(subset=keys))
    )
    breaks = frame.apply(lambda column: column.str.contains("\n")).any(axis=1)
    problems.extend((row, "Zeilenumbruch in einem Feld") for row in _rows(breaks))
    return problems


def _rows(mask: object) -> list[int]:
    """Return the row numbers (from 0) at which a boolean mask is true."""
    return [int(row) for row in np.flatnonzero(np.asarray(mask, dtype=bool))]


def _is_official(registry: SourceRegistry, source_id: str) -> bool:
    """True if the source exists and can carry an official value (an example never can).

    A publication counts only with its original file and checksum (decision Q-1.4); see
    :func:`ahv_model.parameters.carries_official_value`.
    """
    return source_id in registry and carries_official_value(registry, source_id)


def _is_location(at: str) -> bool:
    """True if ``at`` passes the location rule of a parameter (:class:`SourceRef`, decision Q-1.7).

    Parameters
    ----------
    at : str
        The location text of one line of a reference file.
    """
    try:
        SourceRef.model_validate({"id": "x", "at": at})
    except ValidationError:
        return False
    return True


# --------------------------------------------------------------------------------------
# Writing (for the scripts in ``scripts/``)
# --------------------------------------------------------------------------------------


def raw_file(registry: SourceRegistry, source_id: str, repo_root: Path) -> Path:
    """Return the path of the original file of a source (in ``data/raw/`` or ``data/raw-local/``).

    The scripts in ``scripts/`` use this function to find their input, so that a missing file
    gives the same advice everywhere: how to fetch it with ``uv run ahv update-data``
    (decisions Q-1.5 and Q-1.9).

    Parameters
    ----------
    registry : ahv_model.sources.SourceRegistry
        The source register.
    source_id : str
        ID of a source of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository; the ``file`` field of the source is relative to it.

    Returns
    -------
    pathlib.Path
        The path of the file, which exists.

    Raises
    ------
    ReferenceValueError
        If the ID is unknown, the source has no original file or the file is not on this
        computer (the message says how to get it).
    """
    source = registry.sources.get(source_id)
    if source is None or source.file is None:
        raise ReferenceValueError(
            f"Quelle «{source_id}» fehlt in data/sources.yaml oder hat keine Originaldatei"
        )
    path = repo_root / source.file
    if not path.is_file():
        raise ReferenceValueError(
            f"Originaldatei «{source.file}» der Quelle «{source_id}» fehlt "
            f"(holen mit «uv run ahv update-data --only {source_id} --apply»)"
        )
    return path


def format_value(value: float) -> str:
    """Format a number as text: at most 15 significant digits, whole numbers without point.

    Never uses the exponent notation (``0.00001``, not ``1e-05``), as the file format of the
    module docstring requires.

    Parameters
    ----------
    value : float
        The number, in the unit of its row.

    Returns
    -------
    str
        The number, e.g. ``"12345"``, ``"0.5"`` or ``"0.00001"``.

    Raises
    ------
    ReferenceValueError
        If ``value`` is not finite (``nan`` or infinite).
    """
    number = float(value)
    if not math.isfinite(number):
        raise ReferenceValueError(f"Wert «{value}» ist keine endliche Zahl")
    text = format(number, ".15g")
    return np.format_float_positional(float(text), trim="-") if "e" in text else text


def reference_csv(frame: pd.DataFrame, extra_columns: tuple[str, ...] = ()) -> str:
    """Build the text of a reference file for a table of values.

    Column order: ``quantity``, ``label``, ``extra_columns``, ``scenario``, ``year``,
    ``value``, ``unit``, ``source_id``, ``at``. Lines are sorted by ``extra_columns``, then
    ``scenario`` (order of :data:`SCENARIOS`), then ``quantity`` (order of first appearance in
    the table), then ``year``. Values are written with :func:`format_value`. The result is
    deterministic, so a script can compare it with the file on disk (``--check``).

    Parameters
    ----------
    frame : pandas.DataFrame
        One row per value, with exactly the columns above. ``year`` in calendar years; a
        missing value in an extra column becomes an empty field.
    extra_columns : tuple of str, optional
        Names of further text columns that belong to the key, e.g. ``("price_basis",)``
        (decision Q-3.1).

    Returns
    -------
    str
        The CSV text: UTF-8 characters, header line, line ending LF.

    Raises
    ------
    ReferenceValueError
        If the columns are not as expected, a scenario is unknown or a value is not finite.
    """
    columns = [*REQUIRED_COLUMNS[:2], *extra_columns, *REQUIRED_COLUMNS[2:]]
    if sorted(frame.columns) != sorted(columns):
        raise ReferenceValueError(f"Spalten {list(frame.columns)} statt {columns}")
    unknown = sorted(set(frame["scenario"]) - set(SCENARIOS))
    if unknown:
        raise ReferenceValueError(f"unbekannte Szenarien: {', '.join(map(str, unknown))}")
    table = frame[columns].astype({"year": int})
    table[list(extra_columns)] = table[list(extra_columns)].fillna("")
    table["value"] = table["value"].map(format_value)
    table["scenario_rank"] = table["scenario"].map(SCENARIOS.index)
    table["quantity_rank"] = pd.factorize(table["quantity"])[0]
    table = table.sort_values([*extra_columns, "scenario_rank", "quantity_rank", "year"])
    return table[columns].to_csv(index=False, lineterminator="\n")


def run_reference_script(
    build: Callable[[SourceRegistry, Path], pd.DataFrame],
    target: Path,
    extra_columns: tuple[str, ...],
    description: str,
    argv: list[str] | None = None,
) -> int:
    """Run a script of ``scripts/`` that writes one reference file (its ``main``).

    Builds the table with ``build`` (reads the original files), then writes ``target`` or, with
    ``--check``, only compares it with the result. Errors of the original files are printed as
    one line starting with ``FEHLER`` and give exit code 1; they are not raised.

    Parameters
    ----------
    build : collections.abc.Callable
        Function of the script: ``(source register, repository root) -> table``. It raises a
        ``ValueError`` (:class:`ReferenceValueError`, :class:`LayoutError`,
        :class:`ahv_model.px.PxError`) if an original file is missing or not as expected.
    target : pathlib.Path
        The file to write, relative to the repository root.
    extra_columns : tuple of str
        The further columns of the file (see :func:`reference_csv`).
    description : str
        What the script does, for ``--help``.
    argv : list of str, optional
        The command line without the program name; ``None`` takes ``sys.argv``.

    Returns
    -------
    int
        The exit code: 0 = written or up to date, 1 = an error, or the file differs from the
        result of the script (``--check``).
    """
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")  # umlauts on Windows consoles
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--check", action="store_true", help="nichts schreiben, nur vergleichen")
    check = parser.parse_args(argv).check
    path = paths.REPO_ROOT / target
    try:
        frame = build(load_sources(paths.SOURCES_FILE), paths.REPO_ROOT)
        text = reference_csv(frame, extra_columns)
    except ValueError as error:
        print(f"FEHLER  {error}")
        return 1
    if not check:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")
        print(f"geschrieben  {target.as_posix()} ({len(frame)} Werte)")
        return 0
    if path.is_file() and path.read_bytes().decode("utf-8") == text:
        print(f"ok  {target.as_posix()} ist aktuell ({len(frame)} Werte)")
        return 0
    print(f"FEHLER  {target.as_posix()} weicht vom Ergebnis des Skripts ab")
    print("        Neu schreiben: dasselbe Skript ohne --check ausführen.")
    return 1
