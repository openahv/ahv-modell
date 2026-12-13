"""Scripts that write the BFS reference values (scripts/reference_bfs_*.py).

* On the original files (they lie in ``data/raw/``) each script reproduces its CSV file.
* Each check of a script is shown with a small artificial cube: invented numbers, no official
  figures.
"""

from pathlib import Path
from types import ModuleType

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.reference import LayoutError, ReferenceValueError, reference_csv
from ahv_model.sources import load_sources
from tests.helpers import load_script

SZENARIEN = load_script("reference_bfs_szenarien")
BEVOELKERUNG = load_script("reference_bfs_bevoelkerung")
SCRIPTS = pytest.mark.parametrize("module", [SZENARIEN, BEVOELKERUNG], ids=["szenarien", "bilanz"])

Cube = tuple[dict[str, list[str]], np.ndarray]
"""An artificial cube: the values of every dimension, and the numbers."""
BAD_NUMBERS = pytest.mark.parametrize(
    "bad", [np.nan, 1234.5, -3.0], ids=["missing", "not whole", "negative"]
)


def build_from(module: ModuleType, tmp_path: Path, cube: Cube) -> pd.DataFrame:
    """Run ``module.build`` on a cube that takes the place of the original file."""
    dimensions, numbers = cube
    names = list(dimensions)
    lines = [
        'CHARSET="ANSI";',
        "STUB=" + ",".join(f'"{name}"' for name in names[:-1]) + ";",
        f'HEADING="{names[-1]}";',
        *(f'VALUES("{n}")=' + ",".join(f'"{v}"' for v in vs) + ";" for n, vs in dimensions.items()),
        "DATA=",
        " ".join('"."' if np.isnan(x) else str(x) for x in numbers.ravel()),
        ";",
    ]
    registry = load_sources(paths.SOURCES_FILE)
    file = registry.sources[module.SOURCE_ID].file
    assert file is not None
    path = tmp_path / file
    path.parent.mkdir(parents=True)
    path.write_text("\n".join(lines), encoding="cp1252")
    return module.build(registry, tmp_path)


def scenario_cube() -> Cube:
    """3 scenarios, 25 age classes, 32 years; 1000 persons per class (±5 in «hoch» and «tief»)."""
    classes = ["Altersklasse - Total", *(f"{a}-{a + 4} Jahre" for a in range(0, 115, 5))]
    dimensions = {
        "Szenario-Variante": [
            "Referenzszenario A-00-2025",
            "'hohes' Szenario B-00-2025",
            "'tiefes' Szenario C-00-2025",
        ],
        "Staatsangehörigkeit (Kategorie)": ["Staatsangehörigkeit - Total"],
        "Geschlecht": ["Geschlecht - Total"],
        "Altersklasse": [*classes, "115-120 Jahre"],
        "Jahr": [str(year) for year in range(2024, 2056)],
        "Beobachtungseinheit": ["Bevölkerungsstand am 31. Dezember"],
    }
    numbers = np.full((3, 1, 1, 25, 32, 1), 1000.0)
    numbers[1] += 5
    numbers[2] -= 5
    numbers[:, :, :, 0] = numbers[:, :, :, 1:].sum(axis=3)  # the total
    return dimensions, numbers


def balance_cube() -> Cube:
    """11 years, 102 ages; 100 persons per age, nobody without age."""
    ages = ["Alter - Total", "0 Jahre", "1 Jahr", *(f"{a} Jahre" for a in range(2, 99))]
    dimensions = {
        "Jahr": [str(year) for year in range(2015, 2026)],
        "Staatsangehörigkeit (Kategorie)": ["Staatsangehörigkeit (Kategorie) - Total"],
        "Geschlecht": ["Geschlecht - Total"],
        "Alter": [*ages, "99 Jahre und mehr", "Ohne Angabe"],
        "Demografische Komponente": ["Bestand am 31. Dezember"],
    }
    numbers = np.full((11, 1, 1, 102, 1), 100.0)
    numbers[:, :, :, 101] = 0  # «Ohne Angabe»
    numbers[:, :, :, 0] = numbers[:, :, :, 1:].sum(axis=3)  # the total
    return dimensions, numbers


# --------------------------------------------------------------------------------------
# On the original files
# --------------------------------------------------------------------------------------


@SCRIPTS
def test_script_reproduces_the_csv_file_from_the_original(module: ModuleType) -> None:
    try:
        frame = module.build(load_sources(paths.SOURCES_FILE), paths.REPO_ROOT)
    except ReferenceValueError as error:  # the only one that build raises: the file is missing
        pytest.skip(f"Originaldatei nicht auf diesem Rechner: {error}")
    target = paths.REPO_ROOT / module.TARGET
    assert reference_csv(frame) == target.read_bytes().decode("utf-8")


# --------------------------------------------------------------------------------------
# Scenarios: artificial cube
# --------------------------------------------------------------------------------------


def test_scenarios_sum_the_age_classes_of_each_group(tmp_path: Path) -> None:
    frame = build_from(SZENARIEN, tmp_path, scenario_cube())
    value = frame.set_index(["quantity", "scenario", "year"])["value"]
    assert len(frame) == 384
    assert value["population_0_19", "base", 2030] == 4 * 1000
    assert value["population_20_64", "base", 2030] == 9 * 1000
    assert value["population_65_plus", "high", 2030] == 11 * 1005
    assert value["population_total", "low", 2030] == 24 * 995


@BAD_NUMBERS
def test_scenarios_numbers_must_be_finite_whole_and_not_negative(
    tmp_path: Path, bad: float
) -> None:
    dimensions, numbers = scenario_cube()
    numbers[2, 0, 0, 4, 12, 0] = bad  # «tief», «15-19 Jahre», 2036
    with pytest.raises(LayoutError, match="Szenario «low», Jahr 2036: eine Zahl ist nicht"):
        build_from(SZENARIEN, tmp_path, (dimensions, numbers))


def test_scenarios_total_must_be_the_sum_of_the_groups(tmp_path: Path) -> None:
    dimensions, numbers = scenario_cube()
    numbers[0, 0, 0, 0, 6, 0] += 1  # «Referenz», total, 2030
    with pytest.raises(LayoutError, match="Szenario «base», Jahr 2030: Total 24001 ist nicht"):
        build_from(SZENARIEN, tmp_path, (dimensions, numbers))


def test_scenarios_must_be_in_order_from_2025_on(tmp_path: Path) -> None:
    dimensions, numbers = scenario_cube()
    numbers[[1, 2]] = numbers[[2, 1]]  # «hoch» and «tief» swapped
    message = "Jahr 2025: Reihenfolge der Szenarien .* tief 24120, Referenz 24000, hoch 23880"
    with pytest.raises(LayoutError, match=message):  # 2024 is not checked
        build_from(SZENARIEN, tmp_path, (dimensions, numbers))


def test_scenarios_number_of_values_must_be_384(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(SZENARIEN, "YEARS", range(2024, 2055))
    with pytest.raises(LayoutError, match="372 Werte gelesen, erwartet sind 384"):
        build_from(SZENARIEN, tmp_path, scenario_cube())


# --------------------------------------------------------------------------------------
# Balance (observed population): artificial cube
# --------------------------------------------------------------------------------------


def test_balance_sums_the_ages_of_each_group(tmp_path: Path) -> None:
    frame = build_from(BEVOELKERUNG, tmp_path, balance_cube())
    value = frame.set_index(["quantity", "year"])["value"]
    assert len(frame) == 44
    assert set(frame["scenario"]) == {"actual"}
    assert value["population_0_19", 2020] == 20 * 100
    assert value["population_20_64", 2020] == 45 * 100
    assert value["population_65_plus", 2020] == 35 * 100
    assert value["population_total", 2020] == 100 * 100


@BAD_NUMBERS
def test_balance_numbers_must_be_finite_whole_and_not_negative(tmp_path: Path, bad: float) -> None:
    dimensions, numbers = balance_cube()
    numbers[8, 0, 0, 30, 0] = bad  # 2023, «29 Jahre»
    with pytest.raises(LayoutError, match="Jahr 2023: eine Zahl ist nicht"):
        build_from(BEVOELKERUNG, tmp_path, (dimensions, numbers))


def test_balance_unknown_age_must_be_zero(tmp_path: Path) -> None:
    dimensions, numbers = balance_cube()
    numbers[3, 0, 0, 101, 0] = 12  # 2018, «Ohne Angabe»; the total is then wrong, too
    with pytest.raises(LayoutError, match="Jahr 2018: Alter «Ohne Angabe» ist 12 statt 0"):
        build_from(BEVOELKERUNG, tmp_path, (dimensions, numbers))


def test_balance_total_must_be_the_sum_of_the_groups(tmp_path: Path) -> None:
    dimensions, numbers = balance_cube()
    numbers[1, 0, 0, 0, 0] += 1  # 2016, total
    with pytest.raises(LayoutError, match="Jahr 2016: Total 10001 ist nicht die Summe"):
        build_from(BEVOELKERUNG, tmp_path, (dimensions, numbers))


def test_balance_number_of_values_must_be_44(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(BEVOELKERUNG, "YEARS", range(2015, 2025))
    with pytest.raises(LayoutError, match="40 Werte gelesen, erwartet sind 44"):
        build_from(BEVOELKERUNG, tmp_path, balance_cube())
