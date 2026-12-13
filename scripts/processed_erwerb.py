"""Write the tables of module B (labour) from the cube of the labour force scenarios of the BFS.

Two files in ``data/processed/labour/``. Every line is one cell of the original file, unchanged,
with its source and location (Entscheid Q-2.8; Entscheid B-2.1). The rates stay
in percent, as the BFS publishes them; the formulas of ``src/ahv_model/labour/`` divide by 100.

===================================  ====================================  ====================
File                                 Content                               Source
===================================  ====================================  ====================
``labour_force_participation.csv``   labour force participation rate       ``bfs_szenarien_2025_
                                     (persons), ages 15 to 84              erwerbsbevoelkerung``
``labour_force_participation_        labour force participation rate in    ``bfs_szenarien_2025_
fte.csv``                            full-time equivalents, ages 15 to 84  erwerbsbevoelkerung``
===================================  ====================================  ====================

Both hold the scenarios ``base``, ``low`` and ``high`` in the support years of
:data:`SUPPORT_YEARS`. Between them the model interpolates linearly. With these support years
the labour force of the cube is reproduced to within about 0.15 percent in every year from 2025
to 2055; 2028 is needed because the reference age of women rises to 65 until then (Entscheid
B-2.1).

**Back-calculation 2015 to 2025** (Entscheid V-2.1). Both files hold three more years, 2016,
2019 and 2022, from the SAKE file ``bfs_sake_erwerbsquoten_einzelalter`` (table T 03.02.01.07.01.01,
sheets «Erwerbsquoten» and «Erwerbsquoten in VZÄ», blocks «Männer» and «Frauen»): the means of the
periods 2015-2017, 2018-2020 and 2021-2023, each set to the middle year of its period. The three
scenarios hold the same observed value. The SAKE gives single ages from 15 to 74 only, with no open
top class and no cell marked «X» or in parentheses. The ages 75 to 84, which the table needs in
every year (``check_table``: every combination occurs), therefore take the value of the same age
in 2025 of the reference scenario of the BFS cube, and the location of each such line says so.
That is an assumption of the back-calculation (Entscheid V-2.1; ``set_by`` in the parameters).

Checks (a ``LayoutError`` instead of wrong numbers): every rate is finite and between 0 and 100;
the SAKE sheets hold the period, block and age labels that the script expects, in the expected
cells; every SAKE cell that is read is a number.

Usage::

    uv run python scripts/processed_erwerb.py          # write the two files
    uv run python scripts/processed_erwerb.py --check  # only compare
"""

import math
import sys
from collections.abc import Callable
from functools import cache
from pathlib import Path

import pandas as pd
from openpyxl.worksheet.worksheet import Worksheet

from ahv_model.excel import get_sheet, normalise_text, open_workbook, read_number
from ahv_model.px import PxTable, read_px
from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

TARGET_DIR = Path("data/processed/labour")
EXTRA_COLUMNS = ("sex", "age")

SOURCE_ID = "bfs_szenarien_2025_erwerbsbevoelkerung"
CUBE = "px-x-0301000000_101"
SUPPORT_YEARS = (2025, 2028, 2030, 2035, 2040, 2045, 2050, 2055)
AGES = range(15, 85)
SCENARIOS = {  # scenario of the file -> value of «Szenario-Variante»
    "base": "Referenzszenario A-00-2025",
    "low": "'tiefes' Szenario C-00-2025",
    "high": "'hohes' Szenario B-00-2025",
}
NATIONALITY = "Staatsangehörigkeit - Total"
SEXES = {"men": ("Mann", "Männer"), "women": ("Frau", "Frauen")}  # sex -> (cube, label)

SAKE_SOURCE_ID = "bfs_sake_erwerbsquoten_einzelalter"
SAKE_TABLE = "T 03.02.01.07.01.01"
SAKE_YEARS = {"2015-2017": 2016, "2018-2020": 2019, "2021-2023": 2022}  # period -> middle year
SAKE_AGES = range(15, 75)  # the SAKE gives single ages 15 to 74 and no open top class
SAKE_HEADER_ROW = 77  # periods, in the block «nach Geschlecht und Alter»
SAKE_BLOCKS = {"men": ("Männer", 78), "women": ("Frauen", 139)}  # sex -> (label, row of the label)
SAKE_SHEETS = {  # observation of the cube -> (sheet, column of each period)
    "Erwerbsquote": ("Erwerbsquoten", {"2015-2017": "H", "2018-2020": "I", "2021-2023": "J"}),
    "Erwerbsquote in VZÄ": (
        "Erwerbsquoten in VZÄ",
        {"2015-2017": "G", "2018-2020": "H", "2021-2023": "I"},
    ),
}
FILL_YEAR = 2025  # the year of the cube whose value stands for the ages that the SAKE lacks
FILL_SCENARIO = "base"
EXPECTED_VALUES = len(SCENARIOS) * (len(SUPPORT_YEARS) + len(SAKE_YEARS)) * len(SEXES) * len(AGES)


def age_name(age: int) -> str:
    """The value of the dimension «Alter» for a single age in this cube.

    Parameters
    ----------
    age : int
        Age in completed years.

    Returns
    -------
    str
        The label of the cube, e.g. «.... 15 Jahre».
    """
    return f".... {age} Jahre"


@cache
def cube(path: Path) -> PxTable:
    """Read the cube once, also if both tables use it.

    Parameters
    ----------
    path : pathlib.Path
        The PX file of the cube in ``data/raw/``.

    Returns
    -------
    PxTable
        The cube.
    """
    return read_px(path)


def checked(value: float, where: str) -> float:
    """The rate, if it is a percentage.

    Parameters
    ----------
    value : float
        Participation rate as read, in percent.
    where : str
        Location of the cell, for the message.

    Returns
    -------
    float
        ``value`` unchanged, in percent.

    Raises
    ------
    LayoutError
        If it is not finite or not between 0 and 100.
    """
    if not (math.isfinite(value) and 0 <= value <= 100):
        raise LayoutError(f"{where}: Wert {value} ist keine Quote in Prozent")
    return value


def cube_at(variant: str, cube_sex: str, age: int, observation: str, year: int) -> str:
    """The location of a cell of the cube, as written into the line.

    Parameters
    ----------
    variant : str
        Value of «Szenario-Variante».
    cube_sex : str
        Value of «Geschlecht».
    age : int
        Age in completed years.
    observation : str
        Value of «Beobachtungseinheit» (rate in persons or in FTE).
    year : int
        Calendar year.

    Returns
    -------
    str
        The location, e.g. «Würfel px-x-0301000000_101: Szenario-Variante …, Jahr «2025»».
    """
    return (
        f"Würfel {CUBE}: Szenario-Variante «{variant}», "
        f"Staatsangehörigkeit (Kategorie) «{NATIONALITY}», Geschlecht «{cube_sex}», "
        f"Alter «{age_name(age)}», Beobachtungseinheit «{observation}», Jahr «{year}»"
    )


def sake_sheet(path: Path, sheet: Worksheet, where: str, columns: dict[str, str]) -> None:
    """Check the labels of one SAKE sheet: periods, blocks and ages.

    Parameters
    ----------
    path : pathlib.Path
        The SAKE workbook.
    sheet : Worksheet
        The sheet of the rates in persons or in FTE.
    where : str
        File and sheet, for the message.
    columns : dict[str, str]
        Period -> column letter of the sheet.

    Raises
    ------
    LayoutError
        If a label is not where the script expects it.
    """
    for period, letter in columns.items():
        found = normalise_text(sheet[f"{letter}{SAKE_HEADER_ROW}"].value)
        if found != period:
            raise LayoutError(
                f"{where}: Zelle {letter}{SAKE_HEADER_ROW} sollte «{period}» enthalten "
                f"(gefunden: «{found}»)"
            )
    for label, label_row in SAKE_BLOCKS.values():
        found = normalise_text(sheet[f"A{label_row}"].value)
        if found != label:
            raise LayoutError(
                f"{where}: Zelle A{label_row} sollte «{label}» enthalten (gefunden: «{found}»)"
            )
        for age in SAKE_AGES:
            cell = f"A{label_row + 1 + age - SAKE_AGES[0]}"
            found = normalise_text(sheet[cell].value)
            if found != f"{age} Jahre":
                raise LayoutError(
                    f"{where}: Zelle {cell} sollte «{age} Jahre» enthalten (gefunden: «{found}»)"
                )


def sake_rows(
    registry: SourceRegistry,
    repo_root: Path,
    table: PxTable,
    *,
    observation: str,
    quantity: str,
    label: str,
) -> list[dict[str, object]]:
    """Lines for 2016, 2019 and 2022: SAKE values to age 74, then the value of 2025 to age 84.

    The SAKE value of a period is the same in the three scenarios. For the ages above 74, which
    the SAKE does not give, the line takes the cell of ``FILL_YEAR`` of the reference scenario
    and says so in its location (Entscheid V-2.1).

    Parameters
    ----------
    registry : SourceRegistry
        The sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository.
    table : PxTable
        The cube of the labour force scenarios, for the ages 75 to 84.
    observation : str
        «Erwerbsquote» or «Erwerbsquote in VZÄ».
    quantity : str
        Name of the table, e.g. ``labour_force_participation``.
    label : str
        German label of the quantity.

    Returns
    -------
    list[dict[str, object]]
        One line per scenario, year, sex and age; rates in percent.
    """
    path = raw_file(registry, SAKE_SOURCE_ID, repo_root)
    sheet_name, columns = SAKE_SHEETS[observation]
    sheet = get_sheet(open_workbook(path), sheet_name, path)
    where = f"{path.name}, Blatt «{sheet_name}»"
    sake_sheet(path, sheet, where, columns)
    rows: list[dict[str, object]] = []
    for period, year in SAKE_YEARS.items():
        for sex, (cube_sex, sex_label) in SEXES.items():
            block, label_row = SAKE_BLOCKS[sex]
            for age in AGES:
                if age in SAKE_AGES:
                    cell = f"{columns[period]}{label_row + 1 + age - SAKE_AGES[0]}"
                    value = read_number(sheet, columns[period], int(cell[1:]), where)
                    source_id = SAKE_SOURCE_ID
                    at = (
                        f"Blatt «{sheet_name}», Zelle {cell} (Tabelle {SAKE_TABLE}, Block "
                        f"«{block}», Alter «{age} Jahre», Mittel «{period}», dem Jahr {year} "
                        f"zugeordnet)"
                    )
                else:
                    variant = SCENARIOS[FILL_SCENARIO]
                    cell_at = cube_at(variant, cube_sex, age, observation, FILL_YEAR)
                    value = float(
                        table.select(
                            {
                                "Szenario-Variante": variant,
                                "Staatsangehörigkeit (Kategorie)": NATIONALITY,
                                "Geschlecht": cube_sex,
                                "Alter": age_name(age),
                                "Beobachtungseinheit": observation,
                                "Jahr": str(FILL_YEAR),
                            }
                        )
                    )
                    source_id = SOURCE_ID
                    at = (
                        f"{cell_at}; für {year} übernommen, weil die SAKE (Tabelle {SAKE_TABLE}) "
                        f"nur die Alter {SAKE_AGES[0]} bis {SAKE_AGES[-1]} nennt "
                        f"(Annahme, Entscheid V-2.1)"
                    )
                for scenario in SCENARIOS:
                    rows.append(
                        {
                            "quantity": quantity,
                            "label": f"{label}, {sex_label}, {age} Jahre",
                            "sex": sex,
                            "age": age,
                            "scenario": scenario,
                            "year": year,
                            "value": checked(value, at),
                            "unit": "Prozent der ständigen Wohnbevölkerung",
                            "source_id": source_id,
                            "at": at,
                        }
                    )
    return rows


def participation_rows(
    registry: SourceRegistry, repo_root: Path, *, observation: str, quantity: str, label: str
) -> pd.DataFrame:
    """One row per scenario, year, sex and age for one observation unit.

    The support years come from the cube of the scenarios, the years 2016, 2019 and 2022 from
    the SAKE (:func:`sake_rows`).

    Parameters
    ----------
    registry : SourceRegistry
        The sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository.
    observation : str
        «Erwerbsquote» or «Erwerbsquote in VZÄ».
    quantity : str
        Name of the table, e.g. ``labour_force_participation``.
    label : str
        German label of the quantity.

    Returns
    -------
    pandas.DataFrame
        The table, rates in percent of the permanent resident population.
    """
    table = cube(raw_file(registry, SOURCE_ID, repo_root))
    rows: list[dict[str, object]] = []
    for scenario, variant in SCENARIOS.items():
        for year in SUPPORT_YEARS:
            for sex, (cube_sex, sex_label) in SEXES.items():
                cell = {
                    "Szenario-Variante": variant,
                    "Staatsangehörigkeit (Kategorie)": NATIONALITY,
                    "Geschlecht": cube_sex,
                    "Beobachtungseinheit": observation,
                    "Jahr": str(year),
                }
                for age in AGES:
                    at = cube_at(variant, cube_sex, age, observation, year)
                    value = float(table.select({**cell, "Alter": age_name(age)}))
                    rows.append(
                        {
                            "quantity": quantity,
                            "label": f"{label}, {sex_label}, {age} Jahre",
                            "sex": sex,
                            "age": age,
                            "scenario": scenario,
                            "year": year,
                            "value": checked(value, at),
                            "unit": "Prozent der ständigen Wohnbevölkerung",
                            "source_id": SOURCE_ID,
                            "at": at,
                        }
                    )
    rows += sake_rows(
        registry, repo_root, table, observation=observation, quantity=quantity, label=label
    )
    return pd.DataFrame(rows)


def build_participation(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Labour force participation rate (persons), three scenarios, ages 15 to 84.

    Parameters
    ----------
    registry : SourceRegistry
        The sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository.

    Returns
    -------
    pandas.DataFrame
        The table ``labour_force_participation``, in percent.
    """
    return participation_rows(
        registry,
        repo_root,
        observation="Erwerbsquote",
        quantity="labour_force_participation",
        label="Erwerbsquote",
    )


def build_participation_fte(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Labour force participation rate in full-time equivalents, three scenarios, ages 15 to 84.

    Parameters
    ----------
    registry : SourceRegistry
        The sources of ``data/sources.yaml``.
    repo_root : pathlib.Path
        Root of the repository.

    Returns
    -------
    pandas.DataFrame
        The table ``labour_force_participation_fte``, in percent.
    """
    return participation_rows(
        registry,
        repo_root,
        observation="Erwerbsquote in VZÄ",
        quantity="labour_force_participation_fte",
        label="Erwerbsquote in Vollzeitäquivalenten",
    )


Build = Callable[[SourceRegistry, Path], pd.DataFrame]
TABLES: dict[str, Build] = {
    "labour_force_participation": build_participation,
    "labour_force_participation_fte": build_participation_fte,
}


def with_count_check(name: str) -> Build:
    """The build function of a table, with the check of its number of values.

    Parameters
    ----------
    name : str
        Key of :data:`TABLES`.

    Returns
    -------
    Build
        A function that builds the table and raises ``LayoutError`` if the number of values
        is not :data:`EXPECTED_VALUES`.
    """

    def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
        frame = TABLES[name](registry, repo_root)
        if len(frame) != EXPECTED_VALUES:
            raise LayoutError(f"{name}: {len(frame)} Werte, erwartet {EXPECTED_VALUES}")
        return frame

    return build


def main() -> int:
    """Write or check both files.

    Returns
    -------
    int
        Exit code: 0 if both files are written or equal, 1 if one of them fails.
    """
    description = "Tabellen von Modul B (Erwerb) aus dem Würfel des BFS schreiben"
    codes = [
        run_reference_script(
            with_count_check(name), TARGET_DIR / f"{name}.csv", EXTRA_COLUMNS, description
        )
        for name in TABLES
    ]
    return max(codes)


if __name__ == "__main__":
    sys.exit(main())
