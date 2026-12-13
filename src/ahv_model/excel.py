"""Small helpers to read original Excel files in the scripts that write reference values.

The scripts ``scripts/reference_*.py`` that read an Excel file (decision Q-3.1), and the scripts
that prepare tables and derivations from Excel files (``processed_*`` and
``elastizitaet_neurente.py``), share a few steps: open the file
with the stored results of its formulas, find a sheet, read the value of a cell, tell a number
from text, and make the text of a cell comparable. They are here once.

A file that does not look as expected raises :class:`ahv_model.reference.LayoutError`; the script
then stops instead of writing wrong numbers. Everything that belongs to one file (which sheet,
which cell holds which year, which text a header has) stays in the script of that file.

Needs ``openpyxl`` from the dependency group ``data`` (``uv sync`` installs it). The model itself
does not read Excel files and does not import this module.
"""

from __future__ import annotations

import io
import math
import posixpath
import re
import zipfile
from pathlib import Path

from openpyxl import load_workbook
from openpyxl.utils import column_index_from_string
from openpyxl.utils.exceptions import InvalidFileException
from openpyxl.workbook.workbook import Workbook
from openpyxl.worksheet.worksheet import Worksheet

from ahv_model.reference import LayoutError


def normalise_text(value: object) -> str:
    """Text of a cell in a form that can be compared: blanks at the edges removed.

    Repeated blanks and line breaks become one blank. An empty cell gives an empty text.

    Parameters
    ----------
    value : object
        The value of a cell, as ``openpyxl`` reads it.

    Returns
    -------
    str
        The text, without blanks at the edges and with single blanks inside.
    """
    return "" if value is None else " ".join(str(value).split())


def as_number(value: object) -> float | None:
    """The value of a cell as a number, or ``None`` if it is none.

    Only a finite ``int`` or ``float`` is a number; text, empty cells and ``bool`` are not.

    Parameters
    ----------
    value : object
        The value of a cell, as ``openpyxl`` reads it.

    Returns
    -------
    float or None
        The number, in the unit of the cell; ``None`` if the cell holds no finite number.
    """
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return float(value) if math.isfinite(value) else None


def cell_value(sheet: Worksheet, letter: str, row: int) -> object:
    """Value of the cell in column ``letter`` (``"B"``, ``"BS"``) and row ``row``.

    Parameters
    ----------
    sheet : openpyxl.worksheet.worksheet.Worksheet
        The sheet.
    letter : str
        Column of the cell, as letters.
    row : int
        Row of the cell, counted from 1.

    Returns
    -------
    object
        The stored value of the cell (number, text, date or ``None``).
    """
    return sheet.cell(row=row, column=column_index_from_string(letter)).value


def read_number(sheet: Worksheet, letter: str, row: int, where: str) -> float:
    """The number in the cell in column ``letter`` and row ``row``.

    Parameters
    ----------
    sheet : openpyxl.worksheet.worksheet.Worksheet
        The sheet.
    letter : str
        Column of the cell, as letters.
    row : int
        Row of the cell, counted from 1.
    where : str
        Where the sheet is, for the message (sheet and file).

    Returns
    -------
    float
        The number, in the unit of the cell.

    Raises
    ------
    LayoutError
        If the cell is not a number (see :func:`as_number`).
    """
    found = cell_value(sheet, letter, row)
    number = as_number(found)
    if number is None:
        raise LayoutError(f"{where}: Zelle {letter}{row} ist keine Zahl (gefunden: {found!r})")
    return number


def open_workbook(path: Path) -> Workbook:
    """Open an Excel file with the stored results of its formulas.

    A file whose sheets link to a drawing that is missing is read again without these links
    (:func:`without_missing_parts`).

    Parameters
    ----------
    path : pathlib.Path
        The Excel file.

    Returns
    -------
    openpyxl.workbook.workbook.Workbook
        The workbook, with values instead of formulas.

    Raises
    ------
    LayoutError
        If the file is not an Excel file.
    """
    try:
        return load_workbook(path, data_only=True)
    except KeyError:  # a sheet points to a drawing that the file lacks: read it without that link
        try:
            return load_workbook(without_missing_parts(path), data_only=True)
        except (OSError, zipfile.BadZipFile, InvalidFileException, KeyError) as error:
            raise LayoutError(
                f"«{path.name}» lässt sich nicht als Excel-Datei lesen ({error})"
            ) from error
    except (OSError, zipfile.BadZipFile, InvalidFileException) as error:
        raise LayoutError(
            f"«{path.name}» lässt sich nicht als Excel-Datei lesen ({error})"
        ) from error


RELATIONSHIP = re.compile(r"<Relationship\s[^>]*?/>")
TARGET = re.compile(r'Target="([^"]+)"')


def without_missing_parts(path: Path) -> io.BytesIO:
    """A copy of an Excel file in memory without links to parts that the file does not contain.

    Some files of the BSV (Finanzperspektiven 2020 and 2022) link a sheet to a drawing that is
    missing from the archive; ``openpyxl`` then stops. Cells and their values are not touched;
    only the dangling relationships of the sheets are left out.

    Parameters
    ----------
    path : pathlib.Path
        The Excel file.

    Returns
    -------
    io.BytesIO
        The repaired copy, ready to be read from the start.
    """
    with zipfile.ZipFile(path) as archive:
        names = set(archive.namelist())
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as copy:
            for name in archive.namelist():
                content = archive.read(name)
                if name.startswith("xl/worksheets/_rels/") and name.endswith(".rels"):
                    content = _drop_dangling(content.decode("utf-8"), names).encode("utf-8")
                copy.writestr(name, content)
    buffer.seek(0)
    return buffer


def _drop_dangling(relationships: str, names: set[str]) -> str:
    """The relationships of a sheet without those whose target is not in the archive."""

    def keep(match: re.Match[str]) -> str:
        target = TARGET.search(match.group(0))
        if target is None or 'TargetMode="External"' in match.group(0):
            return match.group(0)
        reference = target.group(1)
        if reference.startswith("/"):  # absolute in the package, as openpyxl writes it
            part = posixpath.normpath(reference.lstrip("/"))
        else:  # relative to the folder of the sheet
            part = posixpath.normpath(posixpath.join("xl/worksheets", reference))
        return match.group(0) if part in names else ""

    return RELATIONSHIP.sub(keep, relationships)


def get_sheet(workbook: Workbook, name: str, path: Path) -> Worksheet:
    """The sheet ``name`` of a workbook.

    Parameters
    ----------
    workbook : openpyxl.workbook.workbook.Workbook
        The workbook.
    name : str
        Name of the sheet, exactly as in the file.
    path : pathlib.Path
        The file, for the message.

    Returns
    -------
    openpyxl.worksheet.worksheet.Worksheet
        The sheet.

    Raises
    ------
    LayoutError
        If the sheet does not exist.
    """
    for sheet in workbook.worksheets:
        if sheet.title == name:
            return sheet
    found = ", ".join(f"«{sheet.title}»" for sheet in workbook.worksheets)
    raise LayoutError(f"Datei «{path.name}»: Blatt «{name}» fehlt (vorhanden: {found})")
