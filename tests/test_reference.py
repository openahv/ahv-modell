"""Reference values: format check, writer and the frame of the scripts (validation/reference/)."""

from pathlib import Path

import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.cli import main
from ahv_model.reference import (
    MAX_PROBLEMS,
    REQUIRED_COLUMNS,
    LayoutError,
    ReferenceValueError,
    check_reference_dir,
    check_reference_file,
    format_value,
    load_reference,
    raw_file,
    reference_csv,
    run_reference_script,
)
from ahv_model.sources import SourceRegistry, load_sources

ROW = {
    "quantity": "expenditure",
    "label": "Total Ausgaben",
    "variant": "geltende_ordnung",
    "scenario": "base",
    "year": "2026",
    "value": "53335",
    "unit": "Mio. CHF",
    "source_id": "office_table",
    "at": "Blatt T1, Zeile 5",
}
"""A valid line with the further column ``variant``."""


def _write(path: Path, *rows: dict[str, str]) -> Path:
    """Write rows as a reference file (all values as text, no checks)."""
    pd.DataFrame(list(rows)).to_csv(path, index=False, lineterminator="\n")
    return path


# --- check ---------------------------------------------------------------------------------------


def test_valid_file_is_accepted_and_loaded(tmp_path: Path, registry: SourceRegistry) -> None:
    path = _write(tmp_path / "a.csv", ROW, {**ROW, "year": "2027", "variant": ""})
    assert check_reference_file(path, registry) == []
    frame = load_reference(path)
    assert list(frame["year"]) == [2026, 2027]
    assert list(frame["value"]) == [53335.0, 53335.0]
    assert list(frame["variant"]) == ["geltende_ordnung", ""]


@pytest.mark.parametrize(
    ("column", "value"),
    [
        ("quantity", "Ausgaben total"),
        ("label", " "),
        ("scenario", "mittel"),
        ("year", "26"),
        ("year", "2201"),
        ("value", "53'335"),
        ("value", "1e5"),
        ("value", "nan"),
        ("unit", ""),
        ("source_id", "unknown_source"),
        ("source_id", "example_dataset"),
        ("source_id", "private_study"),
        ("source_id", "our_decision"),
        ("at", "irgendwo im Bericht"),
        ("at", ""),
    ],
)
def test_invalid_field_is_reported_with_file_line_and_column(
    tmp_path: Path, registry: SourceRegistry, column: str, value: str
) -> None:
    path = _write(tmp_path / "a.csv", ROW, {**ROW, "year": "2027", column: value})
    problems = check_reference_file(path, registry)
    assert len(problems) == 1
    assert problems[0].startswith(f"  - a.csv, Zeile 3: Spalte «{column}»")


def test_key_must_be_unique(tmp_path: Path, registry: SourceRegistry) -> None:
    path = _write(tmp_path / "a.csv", ROW, {**ROW, "value": "1", "label": "anders"})
    assert "Zeile 3: doppelter Schlüssel" in check_reference_file(path, registry)[0]
    other_variant = _write(tmp_path / "b.csv", ROW, {**ROW, "variant": "andere"})
    assert check_reference_file(other_variant, registry) == []


@pytest.mark.parametrize(
    ("content", "message"),
    [
        (b"\xef\xbb\xbfquantity,label\n", "UTF-8 ohne BOM"),
        (b"quantity,label\r\nx,y\r\n", "Zeilenenden LF"),
        (b"\xff\xfe", "nicht als UTF-8-Datei lesbar"),
        (b"quantity,label\nx,y\n", "Pflichtspalten fehlen: scenario, year"),
        (b"", "keine gültige CSV-Datei"),
        (b"a,b\n1,2,3,4\n5\n", "keine gültige CSV-Datei"),
        (",".join(REQUIRED_COLUMNS).encode() + b"\n", "keine Werte"),
    ],
)
def test_broken_file_is_reported(
    tmp_path: Path, registry: SourceRegistry, content: bytes, message: str
) -> None:
    path = tmp_path / "a.csv"
    path.write_bytes(content)
    problems = check_reference_file(path, registry)
    assert len(problems) == 1
    assert message in problems[0]


def test_column_names_must_be_identifiers(tmp_path: Path, registry: SourceRegistry) -> None:
    path = _write(tmp_path / "a.csv", {**ROW, "Preis Basis": "laufend"})
    assert "Zeile 1: Spaltennamen sind keine Kennung: Preis Basis" in "".join(
        check_reference_file(path, registry)
    )


def test_more_than_20_problems_are_cut_short(tmp_path: Path, registry: SourceRegistry) -> None:
    rows = [{**ROW, "year": str(2000 + n), "unit": ""} for n in range(MAX_PROBLEMS + 5)]
    problems = check_reference_file(_write(tmp_path / "a.csv", *rows), registry)
    assert len(problems) == MAX_PROBLEMS + 1
    assert problems[-1] == "  - … und 5 weitere"


def test_folder_is_checked_file_by_file(tmp_path: Path, registry: SourceRegistry) -> None:
    _write(tmp_path / "a.csv", ROW, {**ROW, "year": "2027"})
    _write(tmp_path / "b.csv", {**ROW, "scenario": "mittel"})
    problems, files, values = check_reference_dir(tmp_path, registry)
    assert (files, values) == (2, 3)
    assert [line.split(",")[0] for line in problems] == ["  - b.csv"]
    assert check_reference_dir(tmp_path / "missing", registry) == ([], 0, 0)


def test_repository_reference_files_are_valid(capsys: pytest.CaptureFixture[str]) -> None:
    problems, files, values = check_reference_dir(
        paths.REFERENCE_DIR, load_sources(paths.SOURCES_FILE)
    )
    assert problems == []
    assert files == 11
    assert main(["check"]) == 0
    assert f"ok  Referenzwerte: 11 Dateien, {values} Werte" in capsys.readouterr().out


# --- writer --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("value", "text"),
    [
        (53335.0, "53335"),
        (-1296, "-1296"),
        (0.0, "0"),
        (11.8, "11.8"),
        (41176.57578251, "41176.57578251"),
        (0.1 + 0.2, "0.3"),
        (1 / 3, "0.333333333333333"),
        (0.00001, "0.00001"),
        (-0.000012345, "-0.000012345"),
    ],
)
def test_format_value(value: float, text: str) -> None:
    assert format_value(value) == text


@pytest.mark.parametrize("value", [float("nan"), float("inf"), -float("inf")])
def test_format_value_rejects_numbers_that_are_not_finite(value: float) -> None:
    with pytest.raises(ReferenceValueError, match="keine endliche Zahl"):
        format_value(value)


def _table() -> pd.DataFrame:
    """Rows in an order the writer has to sort; ``revenue`` appears before ``expenditure``."""
    rows = [
        ("revenue", "nominal", "high", 2026, 3.0),
        ("revenue", "nominal", "base", 2027, 2.5),
        ("expenditure", "nominal", "base", 2026, 1.0),
        ("revenue", "nominal", "base", 2026, 2.0),
        ("revenue", "konstant", "actual", 2025, 9.0),
        ("revenue", "konstant", "low", 2026, 8.0),
    ]
    frame = pd.DataFrame(rows, columns=["quantity", "price_basis", "scenario", "year", "value"])
    return frame.assign(label="Text", unit="Mio. CHF", source_id="office_table", at="Blatt T1")


def test_writer_sorts_by_further_columns_scenario_quantity_and_year() -> None:
    lines = reference_csv(_table(), ("price_basis",)).splitlines()
    assert lines[0] == "quantity,label,price_basis,scenario,year,value,unit,source_id,at"
    assert [line.split(",")[0] + line.split(",")[2:6].__repr__() for line in lines[1:]] == [
        "revenue['konstant', 'low', '2026', '8']",
        "revenue['konstant', 'actual', '2025', '9']",
        "revenue['nominal', 'base', '2026', '2']",
        "revenue['nominal', 'base', '2027', '2.5']",
        "expenditure['nominal', 'base', '2026', '1']",
        "revenue['nominal', 'high', '2026', '3']",
    ]


def test_writer_rejects_wrong_tables() -> None:
    with pytest.raises(ReferenceValueError, match="Spalten"):
        reference_csv(_table())  # the further column is not named
    with pytest.raises(ReferenceValueError, match="unbekannte Szenarien: mittel"):
        reference_csv(_table().assign(scenario="mittel"), ("price_basis",))


def test_repository_files_are_exactly_what_the_writer_writes() -> None:
    """Round trip of every reference file: pins the format (order, numbers, quoting)."""
    for path in sorted(paths.REFERENCE_DIR.glob("*.csv")):
        frame = load_reference(path)
        extra = tuple(name for name in frame.columns if name not in REQUIRED_COLUMNS)
        assert reference_csv(frame, extra) == path.read_bytes().decode("utf-8"), path.name


# --- frame of the scripts ------------------------------------------------------------------------


def test_raw_file_finds_the_original_or_names_the_problem(
    tmp_path: Path, registry: SourceRegistry
) -> None:
    for source_id in ("unknown_source", "ahv_law"):
        with pytest.raises(ReferenceValueError, match="hat keine Originaldatei"):
            raw_file(registry, source_id, tmp_path)
    with pytest.raises(ReferenceValueError, match="update-data --only office_table --apply"):
        raw_file(registry, "office_table", tmp_path)
    original = tmp_path / "data" / "raw" / "office_table" / "test.xlsx"
    original.parent.mkdir(parents=True)
    original.write_bytes(b"x")
    assert raw_file(registry, "office_table", tmp_path) == original


def test_script_writes_checks_and_reports_errors(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(paths, "REPO_ROOT", tmp_path)
    target = Path("validation/reference/test.csv")
    table = _table()

    def run(*argv: str, frame: pd.DataFrame = table) -> int:
        return run_reference_script(lambda *_: frame, target, ("price_basis",), "Test", list(argv))

    assert run("--check") == 1  # no file yet
    assert run() == 0
    assert (tmp_path / target).read_bytes().decode("utf-8") == reference_csv(
        table, ("price_basis",)
    )
    assert run("--check") == 0
    assert run("--check", frame=table.assign(value=1.0)) == 1
    assert "weicht vom Ergebnis des Skripts ab" in capsys.readouterr().out

    def broken(*_: object) -> pd.DataFrame:
        raise LayoutError("Zelle B5 ist keine Zahl")

    assert run_reference_script(broken, target, (), "Test", []) == 1
    assert "FEHLER  Zelle B5 ist keine Zahl" in capsys.readouterr().out
