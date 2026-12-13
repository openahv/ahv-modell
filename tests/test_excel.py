"""Helpers for reading original Excel files (``src/ahv_model/excel.py``).

Small artificial Excel files with invented numbers, no official figures.
"""

import zipfile
from pathlib import Path
from typing import Any

import pytest
from openpyxl import Workbook, load_workbook
from openpyxl.chart import BarChart, Reference

from ahv_model import excel
from ahv_model.reference import LayoutError


def _saved(workbook: Workbook, folder: Path) -> Path:
    path = folder / "test.xlsx"
    workbook.save(path)
    return path


def _workbook() -> Workbook:
    """Two sheets; «Zahlen» holds invented values in A1, B2, BS3 and one text in C4."""
    workbook = Workbook()
    sheet = workbook.active
    assert sheet is not None
    sheet.title = "Zahlen"
    sheet["A1"] = 7
    sheet["B2"] = 12.5
    sheet["BS3"] = -0.25
    sheet["C4"] = "k. A."
    workbook.create_sheet("Zweites Blatt")
    return workbook


# --------------------------------------------------------------------------------------
# normalise_text
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        (None, ""),
        ("", ""),
        ("   ", ""),
        ("Total Ausgaben", "Total Ausgaben"),
        ("  Umlageergebnis ", "Umlageergebnis"),
        ("Kapital   ohne\nIV-Schuld", "Kapital ohne IV-Schuld"),
        ("a\t b\r\nc", "a b c"),
        (2025, "2025"),
        (1.5, "1.5"),
    ],
)
def test_normalise_text(value: object, expected: str) -> None:
    assert excel.normalise_text(value) == expected


def test_normalise_text_does_not_join_a_hyphenation() -> None:
    """Only the BSV financial perspectives break headers; their script joins them itself."""
    assert excel.normalise_text("Umlage- ergebnis") == "Umlage- ergebnis"
    assert excel.normalise_text("Umlage-\nergebnis") == "Umlage- ergebnis"


# --------------------------------------------------------------------------------------
# as_number
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("value", "expected"),
    [(0, 0.0), (7, 7.0), (-3, -3.0), (12.5, 12.5), (1e-9, 1e-9), (123456789.0, 123456789.0)],
)
def test_as_number_accepts_int_and_float(value: float, expected: float) -> None:
    number = excel.as_number(value)
    assert number == expected
    assert isinstance(number, float)


@pytest.mark.parametrize(
    "value",
    [None, "", "12", "k. A.", "–", True, False, float("nan"), float("inf"), float("-inf"), [1]],
    ids=repr,
)
def test_as_number_rejects_everything_else(value: object) -> None:
    assert excel.as_number(value) is None


# --------------------------------------------------------------------------------------
# cell_value, read_number
# --------------------------------------------------------------------------------------


def test_cell_value_reads_by_column_letter_and_row() -> None:
    sheet = _workbook()["Zahlen"]
    assert excel.cell_value(sheet, "A", 1) == 7
    assert excel.cell_value(sheet, "B", 2) == 12.5
    assert excel.cell_value(sheet, "BS", 3) == -0.25  # two letters
    assert excel.cell_value(sheet, "C", 4) == "k. A."
    assert excel.cell_value(sheet, "Z", 99) is None  # empty cell


def test_cell_value_is_the_cell_of_the_same_address() -> None:
    sheet = _workbook()["Zahlen"]
    for letter, row in (("A", 1), ("B", 2), ("BS", 3), ("C", 4), ("D", 5)):
        assert excel.cell_value(sheet, letter, row) == sheet[f"{letter}{row}"].value


def test_cell_value_rejects_a_column_that_is_no_letter() -> None:
    sheet = _workbook()["Zahlen"]
    with pytest.raises(ValueError):  # the text of the message is from openpyxl
        excel.cell_value(sheet, "1", 1)


def test_read_number_gives_a_float() -> None:
    sheet = _workbook()["Zahlen"]
    assert excel.read_number(sheet, "A", 1, "Blatt «Zahlen»") == 7.0
    assert excel.read_number(sheet, "BS", 3, "Blatt «Zahlen»") == -0.25


@pytest.mark.parametrize(
    ("cell", "value", "found"),
    [
        ("C4", "k. A.", "'k. A.'"),
        ("D5", None, "None"),
        ("E6", True, "True"),
        ("F7", "–", "'–'"),
        ("G8", float("nan"), "nan"),
    ],
)
def test_read_number_rejects_what_is_no_number(cell: str, value: Any, found: str) -> None:
    sheet = _workbook()["Zahlen"]
    sheet[cell] = value
    letter, row = cell[0], int(cell[1:])
    where = "Blatt «Zahlen» der Datei «test.xlsx»"
    with pytest.raises(LayoutError) as error:
        excel.read_number(sheet, letter, row, where)
    assert str(error.value) == f"{where}: Zelle {cell} ist keine Zahl (gefunden: {found})"


# --------------------------------------------------------------------------------------
# open_workbook
# --------------------------------------------------------------------------------------


def test_open_workbook_reads_an_excel_file(tmp_path: Path) -> None:
    path = _saved(_workbook(), tmp_path)
    workbook = excel.open_workbook(path)
    assert [sheet.title for sheet in workbook.worksheets] == ["Zahlen", "Zweites Blatt"]
    assert excel.cell_value(workbook["Zahlen"], "B", 2) == 12.5


def test_open_workbook_gives_the_stored_result_of_a_formula_not_the_formula(
    tmp_path: Path,
) -> None:
    """A file written by openpyxl stores no result: the cell is empty, not ``=1+1``."""
    workbook = _workbook()
    workbook["Zahlen"]["A2"] = "=1+1"
    sheet = excel.open_workbook(_saved(workbook, tmp_path))["Zahlen"]
    assert excel.cell_value(sheet, "A", 2) is None


def test_open_workbook_rejects_a_file_that_is_no_excel_file(tmp_path: Path) -> None:
    path = tmp_path / "test.xlsx"
    path.write_text("kein Excel", encoding="utf-8")
    with pytest.raises(LayoutError, match=r"«test\.xlsx» lässt sich nicht als Excel-Datei lesen"):
        excel.open_workbook(path)


def test_open_workbook_rejects_a_zip_file_without_excel_content(tmp_path: Path) -> None:
    path = tmp_path / "test.xlsx"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("readme.txt", "kein Excel")
    with pytest.raises(LayoutError, match="Excel-Datei"):
        excel.open_workbook(path)


def test_open_workbook_rejects_a_missing_file(tmp_path: Path) -> None:
    with pytest.raises(LayoutError, match=r"«fehlt\.xlsx» lässt sich nicht als Excel-Datei lesen"):
        excel.open_workbook(tmp_path / "fehlt.xlsx")


def test_open_workbook_rejects_another_file_type(tmp_path: Path) -> None:
    path = tmp_path / "test.csv"
    path.write_text("a,b\n1,2\n", encoding="utf-8")
    with pytest.raises(LayoutError, match=r"«test\.csv» lässt sich nicht als Excel-Datei lesen"):
        excel.open_workbook(path)


def _without_drawing(path: Path, folder: Path) -> Path:
    """A copy of the file without the parts of its drawing and chart.

    The sheet keeps its relationship to the drawing, so it points to a part that the file lacks
    (like the Excel files of the BSV, Finanzperspektiven 2020 and 2022).
    """
    broken = folder / "broken.xlsx"
    with zipfile.ZipFile(path) as source, zipfile.ZipFile(broken, "w") as target:
        for name in source.namelist():
            if not name.startswith(("xl/drawings/", "xl/charts/")):
                target.writestr(name, source.read(name))
    return broken


def test_open_workbook_reads_a_file_whose_sheet_points_to_a_missing_drawing(
    tmp_path: Path,
) -> None:
    """The link is left out; ``openpyxl`` alone stops with a ``KeyError`` on such a file."""
    workbook = _workbook()
    chart = BarChart()
    chart.add_data(Reference(worksheet=workbook["Zahlen"], min_col=1, min_row=1, max_row=2))
    workbook["Zahlen"].add_chart(chart)
    broken = _without_drawing(_saved(workbook, tmp_path), tmp_path)
    with zipfile.ZipFile(broken) as archive:
        sheet_links = archive.read("xl/worksheets/_rels/sheet1.xml.rels").decode()
        assert "drawing" in sheet_links
        assert not any(name.startswith("xl/drawings/") for name in archive.namelist())
    with pytest.raises(KeyError):
        load_workbook(broken, data_only=True)

    sheet = excel.open_workbook(broken)["Zahlen"]
    assert excel.cell_value(sheet, "A", 1) == 7
    assert excel.cell_value(sheet, "B", 2) == 12.5
    assert excel.cell_value(sheet, "BS", 3) == -0.25
    assert excel.cell_value(sheet, "C", 4) == "k. A."


def test_without_missing_parts_drops_only_dangling_links() -> None:
    """A link to a part in the archive stays; so does an external link."""
    relationships = (
        '<Relationships xmlns="x">'
        '<Relationship Id="rId1" Type="drawing" Target="../drawings/drawing1.xml"/>'
        '<Relationship Id="rId2" Type="drawing" Target="../drawings/drawing2.xml"/>'
        '<Relationship Id="rId3" Type="hyperlink" Target="https://beispiel.invalid/a" '
        'TargetMode="External"/>'
        "</Relationships>"
    )
    kept = excel._drop_dangling(relationships, {"xl/drawings/drawing1.xml"})
    assert 'Id="rId1"' in kept
    assert 'Id="rId2"' not in kept
    assert 'Id="rId3"' in kept


def test_without_missing_parts_reads_absolute_targets_in_the_package() -> None:
    """An absolute target («/xl/…», as openpyxl writes it) counts from the root of the package."""
    relationships = (
        '<Relationships xmlns="x">'
        '<Relationship Id="rId1" Type="drawing" Target="/xl/drawings/drawing1.xml"/>'
        '<Relationship Id="rId2" Type="drawing" Target="/xl/drawings/drawing2.xml"/>'
        "</Relationships>"
    )
    kept = excel._drop_dangling(relationships, {"xl/drawings/drawing1.xml"})
    assert 'Id="rId1"' in kept
    assert 'Id="rId2"' not in kept


# --------------------------------------------------------------------------------------
# get_sheet
# --------------------------------------------------------------------------------------


def test_get_sheet_finds_a_sheet_by_name(tmp_path: Path) -> None:
    workbook = _workbook()
    path = tmp_path / "test.xlsx"
    assert excel.get_sheet(workbook, "Zweites Blatt", path).title == "Zweites Blatt"
    assert excel.get_sheet(workbook, "Zahlen", path) is workbook["Zahlen"]


def test_get_sheet_names_the_sheets_that_exist(tmp_path: Path) -> None:
    path = tmp_path / "test.xlsx"
    with pytest.raises(LayoutError) as error:
        excel.get_sheet(_workbook(), "Fehlt", path)
    assert str(error.value) == (
        "Datei «test.xlsx»: Blatt «Fehlt» fehlt (vorhanden: «Zahlen», «Zweites Blatt»)"
    )


def test_get_sheet_takes_the_name_exactly(tmp_path: Path) -> None:
    path = tmp_path / "test.xlsx"
    for name in ("zahlen", "Zahlen ", "Zweites  Blatt"):
        with pytest.raises(LayoutError, match="fehlt"):
            excel.get_sheet(_workbook(), name, path)
