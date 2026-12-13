"""Start values of the back-calculation files against the original files.

The files ``parameters/scenarios/rueckrechnung_<year>.yaml`` (base years 2015, 2017, 2019, 2021
and 2023) hold start values that were copied from sheets and data cubes of the original files.
Every test reads the original again and compares the value in the scenario file with the value
in the original (relative tolerance 1e-9). It also checks that the location named by the file
(``at``) is the cell found for the year or names the year of the cube.

A sheet is read at the column whose header is the year, not at a fixed column. The ordinary
pensions are the sum of two cells, the early old-age pensions the difference of two cubes, the
survivor and child pension sums the sum of several cells.

The BSV files lie only in ``data/raw-local/``; a test skips if its original is not on this
computer.
"""

import functools
import re
from pathlib import Path
from typing import Any, NamedTuple

import pytest
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

from ahv_model import paths
from ahv_model.px import PxTable, read_px
from ahv_model.reference import ReferenceValueError, raw_file
from ahv_model.sources import load_sources
from ahv_model.yaml_io import read_yaml

YEARS = (2015, 2017, 2019, 2021, 2023)
"""Base years of the scenario files."""
LAST_YEAR = 2025
RELATIVE_TOLERANCE = 1e-9
REGISTRY = load_sources(paths.SOURCES_FILE)

Cells = dict[tuple[int, int], object]
"""Values of a sheet by (row, column), both counted from 1; empty cells are missing."""


class SheetSpec(NamedTuple):
    """Where a table lies in an original file."""

    source_id: str
    sheet: str
    header_row: int
    last_row: int


OPERATING_ACCOUNT = SheetSpec("bsv_svs_2026_ahv_finanzen", "AHV_AVS_2.2", 3, 55)
IV_ACCOUNT = SheetSpec("bsv_svs_2026_iv_finanzen", "IV_AI_2.2", 3, 70)
INCOME = SheetSpec("bsv_svs_2026_rahmendaten", "VW_EC_3", 2, 12)
EMPLOYED = SheetSpec("bfs_ets_erwerbstaetige_aufenthaltsstatus", "Jahreswerte", 3, 45)

PENSIONS_BY_RESIDENCE = "bfs_ahv_renten_wohnsitz_staatsangehoerigkeit"
PENSIONS_BY_AGE = "bfs_ahv_renten_alter"
NATIONALITY = "Staatsangehörigkeit (Kategorie)"
NATIONALITY_TOTAL = "Staatsangehörigkeit - Total"
COUNT = "Anzahl Renten"
SUM_IN_THOUSANDS = "Rentensumme in tausend Franken"
SEXES = (("men", "Mann"), ("women", "Frau"))
WIDOWS = ("Witwer/Witwe",)
ORPHAN_TYPES = ("Waise (Vater)", "Waise (Mutter)", "Waise (doppelt)")
CHILD_TYPES = ("Zusatzrente für Kinder (Vater)", "Zusatzrente für Kinder (Mutter)")
ALL_PLACES, BOTH_SEXES = "Wohnsitzstaat - Total", "Geschlecht - Total"
OTHER_SUMS = [
    ("widow_pension_sum_switzerland_start", WIDOWS, "Schweiz", "Frau"),
    ("widow_pension_sum_abroad_start", WIDOWS, "Ausland", "Frau"),
    ("widower_pension_sum_switzerland_start", WIDOWS, "Schweiz", "Mann"),
    ("widower_pension_sum_abroad_start", WIDOWS, "Ausland", "Mann"),
    ("orphan_pension_sum_start", ORPHAN_TYPES, ALL_PLACES, BOTH_SEXES),
    ("child_pension_sum_switzerland_start", CHILD_TYPES, "Schweiz", BOTH_SEXES),
    ("child_pension_sum_abroad_start", CHILD_TYPES, "Ausland", BOTH_SEXES),
    ("spouse_supplement_sum_start", ("Zusatzrente für Ehepartner",), ALL_PLACES, BOTH_SEXES),
]


# --------------------------------------------------------------------------------------
# Reading the original files
# --------------------------------------------------------------------------------------


def original(source_id: str) -> Path:
    """The original file of a source; skips the test if it is not on this computer."""
    try:
        return raw_file(REGISTRY, source_id, paths.REPO_ROOT)
    except ReferenceValueError as error:
        pytest.skip(f"Originaldatei nicht auf diesem Rechner: {error}")


@functools.cache
def sheet_cells(source_id: str, sheet: str, last_row: int) -> Cells:
    """All values of the rows 1 to ``last_row`` of a sheet (the result of every formula)."""
    workbook = load_workbook(original(source_id), read_only=True, data_only=True)
    try:
        worksheet = workbook[sheet]
        worksheet.reset_dimensions()
        cells: Cells = {}
        rows = worksheet.iter_rows(min_row=1, max_row=last_row, values_only=True)
        for row_number, row in enumerate(rows, start=1):
            for column_number, value in enumerate(row, start=1):
                if value is not None:
                    cells[(row_number, column_number)] = value
        return cells
    finally:
        workbook.close()


def year_column(spec: SheetSpec, year: int) -> int:
    """The column whose header is the year (a footnote mark ``*`` may follow the year)."""
    cells = sheet_cells(spec.source_id, spec.sheet, spec.last_row)
    found = [
        column
        for (row, column), value in cells.items()
        if row == spec.header_row and re.fullmatch(rf"{year}\*?", str(value).strip())
    ]
    assert len(found) == 1, f"Jahr {year} in der Kopfzeile von «{spec.sheet}»: {found}"
    return found[0]


def cell(spec: SheetSpec, year: int, row: int) -> tuple[float, str]:
    """Number in the column of the year and the row, and its address (``"BS47"``)."""
    column = year_column(spec, year)
    value = sheet_cells(spec.source_id, spec.sheet, spec.last_row)[(row, column)]
    assert isinstance(value, int | float) and not isinstance(value, bool), (spec.sheet, row, value)
    return float(value), f"{get_column_letter(column)}{row}"


@functools.cache
def cube(source_id: str) -> PxTable:
    """A data cube of the BFS."""
    return read_px(original(source_id))


def cube_value(source_id: str, fixed: dict[str, str]) -> float:
    """The one number of a cube with every dimension held at one value."""
    value = cube(source_id).select(fixed)
    assert isinstance(value, float)
    return value


def pensions_by_residence(
    year: int, pension_type: str, residence: str, sex: str, unit: str
) -> float:
    """Cell of the cube ``px-x-1305000000_101`` (all nationalities)."""
    return cube_value(
        PENSIONS_BY_RESIDENCE,
        {
            "Rententyp": pension_type,
            "Wohnsitzstaat (Kategorie)": residence,
            NATIONALITY: NATIONALITY_TOTAL,
            "Geschlecht": sex,
            "Beobachtungseinheit": unit,
            "Jahr": str(year),
        },
    )


def pensions_by_age_total(year: int, sex: str, unit: str) -> float:
    """Cell of the cube ``px-x-1305000000_103`` for «Alter - Total» (ages from 65 only)."""
    return cube_value(
        PENSIONS_BY_AGE,
        {
            NATIONALITY: NATIONALITY_TOTAL,
            "Geschlecht": sex,
            "Alter": "Alter - Total",
            "Beobachtungseinheit": unit,
            "Jahr": str(year),
        },
    )


# --------------------------------------------------------------------------------------
# Reading the scenario files
# --------------------------------------------------------------------------------------


def scenario(year: int) -> dict[str, Any]:
    """The scenario file of a base year as plain data."""
    return read_yaml(paths.SCENARIOS_DIR / f"rueckrechnung_{year}.yaml")


def override(year: int, name: str) -> dict[str, Any]:
    """One override of a scenario file."""
    return scenario(year)["overrides"][name]


def locations(year: int, name: str) -> list[str]:
    """The texts that name the location (``at``) of an override."""
    return [source["at"] for source in override(year, name)["sources"]]


def assert_names(year: int, name: str, expected: str) -> None:
    """Assert that some location of the override contains the text."""
    assert any(expected in text for text in locations(year, name)), (name, expected)


# --------------------------------------------------------------------------------------
# The files themselves
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("year", YEARS)
def test_file_belongs_to_its_base_year(year: int) -> None:
    data = scenario(year)
    assert data["id"] == f"rueckrechnung_{year}"
    assert data["based_on"] == "base"
    assert data["years"] == {"start": year, "end": LAST_YEAR}


# --------------------------------------------------------------------------------------
# Operating account of the AHV (sheet «AHV_AVS_2.2», old accounting)
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("year", YEARS)
@pytest.mark.parametrize(
    ("name", "row"),
    [
        ("expenditure_start", 47),
        ("helplessness_allowance_start", 29),
        ("vat_revenue_ahv_start", 11),
        ("casino_levy_start", 12),
        ("other_revenue_start", 15),
        ("fund_start", 51),
    ],
)
def test_operating_account_value_is_the_cell_of_the_year(year: int, name: str, row: int) -> None:
    value, address = cell(OPERATING_ACCOUNT, year, row)
    if (year, name) == ONE_OFF_YEAR_AND_ITEM:
        value -= ONE_OFF_CASINO_LEVY_2023
    assert override(year, name)["value"] == pytest.approx(value, rel=RELATIVE_TOLERANCE)
    assert_names(year, name, f"Zelle {address} ")


ONE_OFF_YEAR_AND_ITEM = (2023, "casino_levy_start")
ONE_OFF_CASINO_LEVY_2023 = 109.55
"""One-off amount of the casino levy in June 2023 (revision of the Financial Budget Act), Mio.
francs: compenswiss annual report 2023, p. 47, note 14. It is not a level that carries forward,
so the start value of the back-calculation from 2023 leaves it out (Entscheid V-2.2)."""


@pytest.mark.parametrize("year", YEARS)
def test_ordinary_pensions_are_pensions_plus_repayment_claims(year: int) -> None:
    pensions, pensions_address = cell(OPERATING_ACCOUNT, year, 26)
    claims, claims_address = cell(OPERATING_ACCOUNT, year, 31)
    assert claims < 0
    value = override(year, "ordinary_pensions_start")["value"]
    assert value == pytest.approx(pensions + claims, rel=RELATIVE_TOLERANCE)
    assert_names(year, "ordinary_pensions_start", f"Zelle {pensions_address} ")
    assert_names(year, "ordinary_pensions_start", f"Zelle {claims_address} ")


# --------------------------------------------------------------------------------------
# Debt of the IV to the AHV (sheet «IV_AI_2.2», row 69, shown with a negative sign)
# --------------------------------------------------------------------------------------


def base_iv_debt() -> float:
    """The value of ``iv_debt_to_ahv`` in ``parameters/base.yaml``."""
    return read_yaml(paths.BASE_PARAMETERS_FILE)["parameters"]["iv_debt_to_ahv"]["value"]


@pytest.mark.parametrize("year", YEARS)
def test_iv_debt_is_the_cell_of_the_year_or_the_base_value(year: int) -> None:
    """The debt has not changed since the end of 2017: from then on the base value applies."""
    cell_value, address = cell(IV_ACCOUNT, year, 69)
    assert cell_value < 0
    if year < 2017:
        assert override(year, "iv_debt_to_ahv")["value"] == pytest.approx(
            -cell_value, rel=RELATIVE_TOLERANCE
        )
        assert_names(year, "iv_debt_to_ahv", f"Zelle {address} ")
    else:
        assert "iv_debt_to_ahv" not in scenario(year)["overrides"]
        assert -cell_value == pytest.approx(base_iv_debt(), rel=RELATIVE_TOLERANCE)


# --------------------------------------------------------------------------------------
# Income subject to AHV contributions (sheet «VW_EC_3», row 11)
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("year", YEARS)
def test_income_subject_to_contributions_is_the_cell_of_the_year(year: int) -> None:
    value, address = cell(INCOME, year, 11)
    assert override(year, "ahv_income_start")["value"] == pytest.approx(
        value, rel=RELATIVE_TOLERANCE
    )
    assert_names(year, "ahv_income_start", f"Zelle {address} ")


# --------------------------------------------------------------------------------------
# Employed persons by residence status (sheet «Jahreswerte», in thousands)
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("year", YEARS)
@pytest.mark.parametrize(
    ("name", "row"), [("short_term_residents_men", 29), ("short_term_residents_women", 42)]
)
def test_short_term_residents_are_the_cell_of_the_year_in_persons(
    year: int, name: str, row: int
) -> None:
    value, address = cell(EMPLOYED, year, row)
    assert override(year, name)["value"] == pytest.approx(value * 1000, rel=RELATIVE_TOLERANCE)
    assert_names(year, name, f"Zelle {address} ")


@pytest.mark.parametrize("year", YEARS)
@pytest.mark.parametrize(
    ("name", "row"), [("cross_border_commuters_men", 28), ("cross_border_commuters_women", 41)]
)
def test_cross_border_commuters_are_the_observed_path_from_the_base_year(
    year: int, name: str, row: int
) -> None:
    path = override(year, name)["path"]
    assert list(path) == list(range(year, LAST_YEAR + 1))
    for path_year, value in path.items():
        observed, _ = cell(EMPLOYED, path_year, row)
        assert value == pytest.approx(observed * 1000, rel=RELATIVE_TOLERANCE), path_year
    _, first = cell(EMPLOYED, year, row)
    _, last = cell(EMPLOYED, LAST_YEAR, row)
    assert_names(year, name, f"Zellen {first} bis {last} ")


# --------------------------------------------------------------------------------------
# Old-age, survivor and child pensions in December (cubes px-x-1305000000_101 and _103)
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("year", YEARS)
@pytest.mark.parametrize(("sex_id", "sex"), SEXES)
def test_early_pensions_are_the_difference_of_the_two_cubes(
    year: int, sex_id: str, sex: str
) -> None:
    """Cube 101 counts all old-age pensions in Switzerland, cube 103 only those from age 65."""
    for name, unit in (
        (f"old_age_pensions_early_{sex_id}", COUNT),
        (f"old_age_pension_sum_early_{sex_id}", SUM_IN_THOUSANDS),
    ):
        all_ages = pensions_by_residence(year, "Altersrente", "Schweiz", sex, unit)
        from_65 = pensions_by_age_total(year, sex, unit)
        assert override(year, name)["value"] == pytest.approx(
            all_ages - from_65, rel=RELATIVE_TOLERANCE
        ), name
        assert all_ages > from_65 > 0
        for text in locations(year, name):
            assert f"Jahr «{year}»" in text


@pytest.mark.parametrize("year", YEARS)
@pytest.mark.parametrize(("sex_id", "sex"), SEXES)
def test_pensions_abroad_are_the_cells_of_the_year(year: int, sex_id: str, sex: str) -> None:
    for name, unit in (
        (f"old_age_pensions_abroad_{sex_id}", COUNT),
        (f"old_age_pension_sum_abroad_{sex_id}", SUM_IN_THOUSANDS),
    ):
        value = pensions_by_residence(year, "Altersrente", "Ausland", sex, unit)
        assert override(year, name)["value"] == pytest.approx(value, rel=RELATIVE_TOLERANCE), name
        for text in locations(year, name):
            assert f"Jahr «{year}»" in text
            assert "«Ausland»" in text


@pytest.mark.parametrize("year", YEARS)
@pytest.mark.parametrize(("name", "types", "residence", "sex"), OTHER_SUMS)
def test_survivor_and_child_pension_sums_add_up_the_cells_of_the_year(
    year: int, name: str, types: tuple[str, ...], residence: str, sex: str
) -> None:
    total = sum(
        pensions_by_residence(year, pension_type, residence, sex, SUM_IN_THOUSANDS)
        for pension_type in types
    )
    assert override(year, name)["value"] == pytest.approx(total, rel=RELATIVE_TOLERANCE)
    for text in locations(year, name):
        assert f"Jahr «{year}»" in text
        assert f"«{residence}»" in text and f"«{sex}»" in text
        assert all(f"«{pension_type}»" in text for pension_type in types)
