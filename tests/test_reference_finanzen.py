"""Scripts that write the operating account of the AHV as reference values.

``scripts/reference_bfs_ahv_finanzen.py`` (BFS, table T 13.04.01.01) and
``scripts/reference_bsv_ahv_finanzen_detail.py`` (BSV, table AHV 2.2).

* ``build`` with the original file gives the file in ``validation/reference/``: only if the
  original is on this computer (the BSV file lies only in ``data/raw-local/``), otherwise skipped.
* Every check of a script strikes on a small artificial workbook (invented numbers) in which one
  cell is changed.
* The two reference files agree on the quantities they share (runs everywhere).
"""

import re
from pathlib import Path
from types import ModuleType
from typing import Any

import pandas as pd
import pytest
from openpyxl import Workbook

from ahv_model import paths
from ahv_model.reference import (
    LayoutError,
    ReferenceValueError,
    load_reference,
    raw_file,
    reference_csv,
)
from ahv_model.sources import load_sources
from tests.helpers import load_script

BFS = load_script("reference_bfs_ahv_finanzen")
BSV = load_script("reference_bsv_ahv_finanzen_detail")
REGISTRY = load_sources(paths.SOURCES_FILE)
BFS_CSV = paths.REFERENCE_DIR / "ahv_betriebsrechnung_2015_2025.csv"
BSV_CSV = paths.REFERENCE_DIR / "ahv_betriebsrechnung_detail_2015_2025.csv"


def build_from(module: ModuleType, workbook: Workbook, tmp_path: Path) -> pd.DataFrame:
    """Save the workbook where the register puts the original file, then run ``build``."""
    file = REGISTRY.sources[module.SOURCE_ID].file
    assert file is not None
    path = tmp_path / file
    path.parent.mkdir(parents=True, exist_ok=True)
    workbook.save(path)
    return module.build(REGISTRY, tmp_path)


def value_and_place(frame: pd.DataFrame, **key: object) -> tuple[Any, Any]:
    """Value and location (``at``) of the one row with these column values."""
    rows = frame
    for column, wanted in key.items():
        rows = rows[rows[column] == wanted]
    assert len(rows) == 1
    return rows["value"].iloc[0], rows["at"].iloc[0]


def skip_without_original(module: ModuleType) -> None:
    """Skip the test if the original file of the script is not on this computer."""
    try:
        raw_file(REGISTRY, module.SOURCE_ID, paths.REPO_ROOT)
    except ReferenceValueError as error:
        pytest.skip(f"Originaldatei nicht auf diesem Rechner: {error}")


# --------------------------------------------------------------------------------------
# The files in the repository come from the original files
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("module", "csv"),
    [pytest.param(BFS, BFS_CSV, id="bfs"), pytest.param(BSV, BSV_CSV, id="bsv_detail")],
)
def test_build_gives_the_file_in_the_repository(module: ModuleType, csv: Path) -> None:
    skip_without_original(module)
    frame = module.build(REGISTRY, paths.REPO_ROOT)
    assert reference_csv(frame, module.EXTRA_COLUMNS) == csv.read_bytes().decode("utf-8")


# --------------------------------------------------------------------------------------
# BFS: artificial workbook with two sheets, the years in the columns
# --------------------------------------------------------------------------------------


def bfs_numbers(year: int) -> dict[int, float]:
    """Invented numbers of one year by row; they satisfy the four identities."""
    v = {9: 1000.0 + year, 11: 300.0, 12: 100.0, 13: 50.0, 14: 10.0}
    v[8] = v[9] + v[11] + v[12] + v[13] + v[14]
    v[16] = v[8] - v[13] - 20.0
    v[22] = v[13]
    v[25] = v[8] - v[13] - v[16]
    v[21] = v[25] + v[22]
    v[29] = 5000.0 + year
    return v


def build_bfs(tmp_path: Path, change: tuple[str, str, Any] | None = None) -> pd.DataFrame:
    """Run ``build`` on an artificial BFS workbook with one cell changed (sheet, cell, value)."""
    workbook = Workbook()
    workbook.remove(workbook["Sheet"])
    for name, columns in BFS.YEAR_COLUMNS.items():
        sheet = workbook.create_sheet(name)
        sheet["A2"] = "Laufende Preise, in Millionen Franken"
        for row, text in BFS.ROW_TEXT.items():
            sheet[f"A{row}"] = text
        for letter, year in columns.items():
            sheet[f"{letter}5"] = year
            for row, number in bfs_numbers(year).items():
                sheet[f"{letter}{row}"] = number
    if change is not None:
        sheet_name, cell, value = change
        workbook[sheet_name][cell] = value
    return build_from(BFS, workbook, tmp_path)


def test_bfs_values_come_from_the_right_cells(tmp_path: Path) -> None:
    frame = build_bfs(tmp_path)
    assert len(frame) == 121
    assert value_and_place(frame, quantity="expenditure", year=2015) == (
        bfs_numbers(2015)[16],
        "Blatt «2010-2019», Zelle G16",
    )
    assert value_and_place(frame, quantity="fund", year=2020) == (
        bfs_numbers(2020)[29],
        "Blatt «2020-2025», Zelle B29",
    )
    numbers = bfs_numbers(2023)  # the one calculated quantity: row 8 minus row 13
    assert value_and_place(frame, quantity="revenue_excl_capital_income", year=2023) == (
        numbers[8] - numbers[13],
        "Blatt «2020-2025», Zelle E8 minus Zelle E13",
    )


@pytest.mark.parametrize(
    ("sheet", "cell", "value", "message"),
    [
        pytest.param(
            "2020-2025",
            "A2",
            "Konstante Preise 2025, in Millionen Franken",
            "Zelle A2 nennt nicht «Laufende Preise, in Millionen Franken»",
            id="price_note",
        ),
        pytest.param("2010-2019", "G5", 2014, "Zelle G5 sollte das Jahr 2015 enthalten", id="year"),
        pytest.param(
            "2010-2019",
            "A13",
            "Kapitalertrag",
            "Zelle A13 sollte «Kapitalertrag 1)» heissen (gefunden: «Kapitalertrag»)",
            id="text_of_a_row",
        ),
        pytest.param("2020-2025", "E9", "k. A.", "Zelle E9 ist keine Zahl", id="number"),
        pytest.param(
            "2020-2025",
            "G22",
            bfs_numbers(2025)[22] + 1,
            "Zeilen 13 = 22 stimmen nicht",
            id="13=22",
        ),
        pytest.param(
            "2010-2019",
            "I21",
            bfs_numbers(2017)[21] + 1,
            "Jahr 2017 (Spalte I): Zeilen 21 = 25 + 22 stimmen nicht",
            id="21=25+22",
        ),
        pytest.param(
            "2020-2025",
            "F16",
            bfs_numbers(2024)[16] + 1,
            "Zeilen 25 = 8 - 13 - 16 stimmen nicht",
            id="25=8-13-16",
        ),
        pytest.param(
            "2010-2019",
            "G14",
            bfs_numbers(2015)[14] + 1,
            "Zeilen 8 = 9 + 11 + 12 + 13 + 14 stimmen nicht",
            id="8=9+11+12+13+14",
        ),
    ],
)
def test_bfs_checks_strike(tmp_path: Path, sheet: str, cell: str, value: Any, message: str) -> None:
    with pytest.raises(LayoutError, match=re.escape(message)):
        build_bfs(tmp_path, (sheet, cell, value))


def test_bfs_identities_hold_to_the_tolerance(tmp_path: Path) -> None:
    row_14 = bfs_numbers(2020)[14]
    assert len(build_bfs(tmp_path / "ok", ("2020-2025", "B14", row_14 + BFS.TOLERANCE / 2))) == 121
    with pytest.raises(LayoutError, match="Zeilen 8 = "):
        build_bfs(tmp_path / "too_much", ("2020-2025", "B14", row_14 + 2 * BFS.TOLERANCE))


def test_bfs_stops_if_the_number_of_values_is_not_the_expected_one(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(BFS, "EXPECTED_VALUES", 5)
    with pytest.raises(LayoutError, match="121 Werte gelesen, erwartet sind 5"):
        build_bfs(tmp_path)


# --------------------------------------------------------------------------------------
# BSV: artificial workbook with one sheet, the years as text in row 3
# --------------------------------------------------------------------------------------

DASH_COLUMNS = 10
"""Columns BS to CB (old accounting) hold a dash in row 37, the post of the new accounting."""


def bsv_numbers(index: int) -> dict[int, float]:
    """Invented numbers of the column with this index (0 to 11) by row; they satisfy the identities."""
    v = {row: 100.0 * row + index for row, _, _ in BSV.ROWS}
    v[25] = sum(v[row] for row in (26, 27, 28, 29, 30, 31))  # Geldleistungen
    v[24] = v[25] + v[32] + v[38]  # Sozialleistungen
    v[47] = v[24] + v[44]  # Ausgaben
    v[48] = v[19] - v[47]
    return v


def build_bsv(tmp_path: Path, change: tuple[str, Any] | None = None) -> pd.DataFrame:
    """Run ``build`` on an artificial BSV workbook with one cell changed (cell, value)."""
    workbook = Workbook()
    workbook.remove(workbook["Sheet"])
    sheet = workbook.create_sheet("AHV_AVS_2.2")
    sheet["B3"] = "In Millionen Franken"
    for row, _, label in BSV.ROWS:
        sheet[f"B{row}"] = BSV.TEXT_IN_B.get(row, label)
    for index, (letter, (text, _, _)) in enumerate(BSV.COLUMNS.items()):
        sheet[f"{letter}3"] = text
        for row, number in bsv_numbers(index).items():
            sheet[f"{letter}{row}"] = "–" if row == 37 and index < DASH_COLUMNS else number
    if change is not None:
        cell, value = change
        sheet[cell] = value
    return build_from(BSV, workbook, tmp_path)


def test_bsv_values_come_from_the_right_cells(tmp_path: Path) -> None:
    frame = build_bsv(tmp_path)
    assert len(frame) == 278
    # the year 2024 stands twice: column CB (old accounting) and CC (adapted to the new one)
    assert value_and_place(frame, quantity="fund", accounting="bis 2024", year=2024) == (
        bsv_numbers(9)[51],
        "Blatt «AHV_AVS_2.2», Zelle CB51",
    )
    assert value_and_place(frame, quantity="fund", accounting="ab 2025 (angepasst)", year=2024) == (
        bsv_numbers(10)[51],
        "Blatt «AHV_AVS_2.2», Zelle CC51",
    )
    assert value_and_place(frame, quantity="vat", accounting="ab 2025", year=2025) == (
        bsv_numbers(11)[11],
        "Blatt «AHV_AVS_2.2», Zelle CD11",
    )


@pytest.mark.parametrize(
    ("cell", "value", "message"),
    [
        pytest.param("B3", "In Franken", "Zelle B3 sollte «In Millionen Franken»", id="unit"),
        pytest.param(
            "BS3", "2015", "Zelle BS3 sollte «2015*» enthalten (gefunden: «2015»)", id="star"
        ),
        pytest.param("CC3", "2024", "Zelle CC3 sollte «1.1.2025» enthalten", id="adapted_column"),
        pytest.param("CD3", "2025", "Zelle CD3 sollte «20259» enthalten", id="footnote_digit"),
        pytest.param(
            "B11", "MWST", "Zelle B11 sollte «Mehrwertsteuer» heissen", id="text_of_a_row"
        ),
        pytest.param(
            "B26", "Renten", "Zelle B26 sollte «Ordentliche Renten» heissen", id="text_of_an_item"
        ),
        pytest.param("CD11", "–", "Zelle CD11 ist keine Zahl", id="number"),
        pytest.param(
            "CD26", "–", "Zelle CD26 ist keine Zahl", id="dash_in_a_row_that_needs_a_value"
        ),
        pytest.param("CD37", "k. A.", "Zelle CD37 ist keine Zahl", id="text_in_the_optional_row"),
        pytest.param("CD37", "-", "Zelle CD37 ist keine Zahl", id="hyphen_is_no_dash"),
        pytest.param(
            "CC47",
            bsv_numbers(10)[47] + 1,
            "Spalte CC (Jahr 2024, ab 2025 (angepasst)): Umlageergebnis (48)",
            id="identity",
        ),
        pytest.param(
            "CD44",
            bsv_numbers(11)[44] + 1,
            "Spalte CD (Jahr 2025, ab 2025): Ausgaben (47) = Sozialleistungen (24) + "
            "Verwaltungs- und Durchführungskosten (44) stimmt nicht",
            id="expenditure_is_the_sum",
        ),
        pytest.param(
            "CD38",
            bsv_numbers(11)[38] + 1,
            "Sozialleistungen (24) = Geldleistungen (25) + Kosten für individuelle Massnahmen (32) "
            "+ Beiträge an Institutionen und Organisationen (38) stimmt nicht",
            id="social_benefits_are_the_sum",
        ),
        pytest.param(
            "BT29",
            bsv_numbers(1)[29] + 1,
            "Spalte BT (Jahr 2016, bis 2024): Geldleistungen (25) = Ordentliche Renten (26) + "
            "Ausserordentliche Renten (27)",
            id="cash_benefits_are_the_sum",
        ),
    ],
)
def test_bsv_checks_strike(tmp_path: Path, cell: str, value: Any, message: str) -> None:
    with pytest.raises(LayoutError, match=re.escape(message)):
        build_bsv(tmp_path, (cell, value))


def test_bsv_identity_holds_to_the_tolerance(tmp_path: Path) -> None:
    row_19 = bsv_numbers(11)[19]
    assert len(build_bsv(tmp_path / "ok", ("CD19", row_19 + BSV.TOLERANCE / 2))) == 278
    with pytest.raises(LayoutError, match="Spalte CD"):
        build_bsv(tmp_path / "too_much", ("CD19", row_19 + 2 * BSV.TOLERANCE))
    row_26 = bsv_numbers(11)[26]  # a part of the sums of the expenditure
    assert len(build_bsv(tmp_path / "ok_sum", ("CD26", row_26 + BSV.TOLERANCE / 2))) == 278
    with pytest.raises(LayoutError, match=r"Geldleistungen \(25\) = "):
        build_bsv(tmp_path / "too_much_sum", ("CD26", row_26 + 2 * BSV.TOLERANCE))


def test_bsv_a_dash_in_row_37_leaves_the_value_out(tmp_path: Path) -> None:
    frame = build_bsv(tmp_path)
    provision = frame[frame["quantity"] == "individual_measures_provision"]
    assert sorted(zip(provision["accounting"], provision["year"], strict=True)) == [
        ("ab 2025", 2025),
        ("ab 2025 (angepasst)", 2024),
    ]
    assert value_and_place(
        frame, quantity="individual_measures_provision", accounting="ab 2025 (angepasst)"
    ) == (bsv_numbers(10)[37], "Blatt «AHV_AVS_2.2», Zelle CC37")
    others = frame[frame["quantity"] != "individual_measures_provision"]
    assert others.groupby("quantity").size().eq(len(BSV.COLUMNS)).all()  # a value in every column


def test_bsv_quantities_stand_in_the_order_of_the_sheet(tmp_path: Path) -> None:
    frame = build_bsv(tmp_path)
    lines = reference_csv(frame, BSV.EXTRA_COLUMNS).splitlines()[1:]
    assert list(dict.fromkeys(line.split(",")[0] for line in lines)) == [q for _, q, _ in BSV.ROWS]


def test_bsv_stops_if_the_number_of_values_is_not_the_expected_one(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(BSV, "EXPECTED_VALUES", 5)
    with pytest.raises(LayoutError, match="278 Werte gelesen, erwartet sind 5"):
        build_bsv(tmp_path)


# --------------------------------------------------------------------------------------
# The two files agree on what they share (only if both originals are there)
# --------------------------------------------------------------------------------------

SHARED_QUANTITIES = [
    "expenditure",
    "contributions",
    "federal_contribution",
    "pay_as_you_go_result",
    "operating_result",
    "fund",
]


def test_bfs_and_bsv_files_agree_on_the_shared_quantities() -> None:
    """Reads only the two reference files, so it also runs without the original files (CI)."""
    bfs = load_reference(BFS_CSV).set_index(["quantity", "year"])["value"]
    detail = load_reference(BSV_CSV)
    # the BFS file has the old accounting to 2024 and the new one for 2025: leave out column CC
    bsv = detail[detail["accounting"] != "ab 2025 (angepasst)"]
    bsv = bsv.set_index(["quantity", "year"])["value"]
    for year in range(2015, 2026):
        for quantity in SHARED_QUANTITIES:
            assert bfs[quantity, year] == pytest.approx(bsv[quantity, year], abs=1e-6), (
                quantity,
                year,
            )
        vat_and_casino_levy = bsv["vat", year] + bsv["casino_levy", year]
        assert bfs["vat_and_casino_levy", year] == pytest.approx(vat_and_casino_levy, abs=1e-6), (
            year
        )
