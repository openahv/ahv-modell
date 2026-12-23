"""Scripts that write the BSV reference values (reference_bsv_finanzperspektiven.py and
reference_bsv_exogene_annahmen.py in ``scripts/``).

* On the original files (``data/raw-local/``, never in the CI) each script reproduces its CSV file.
* Each check of a script is shown with small artificial files or a short text: invented numbers,
  no official figures.
"""

from pathlib import Path
from typing import Any

import pytest
from openpyxl import Workbook
from openpyxl.worksheet.worksheet import Worksheet

from ahv_model import paths
from ahv_model.reference import LayoutError, ReferenceValueError, load_reference, reference_csv
from ahv_model.sources import load_sources
from tests.helpers import load_script

FINANZ = load_script("reference_bsv_finanzperspektiven")
EXOGEN = load_script("reference_bsv_exogene_annahmen")
EINKOMMEN = load_script("reference_bsv_ahv_einkommen")
EARLIER = load_script("reference_bsv_fruehere_fassungen")
IV_DEBT = load_script("reference_bsv_iv_schuld")
REGISTRY = load_sources(paths.SOURCES_FILE)
MAIN, MEASURES = "Finanzierung 13 rente", "Massnahmen Fin 13 rente"
BOTH = pytest.mark.parametrize(
    "module",
    [FINANZ, EXOGEN, EINKOMMEN, EARLIER, IV_DEBT],
    ids=["finanzperspektiven", "exogene", "einkommen", "fruehere_fassungen", "iv_schuld"],
)


# --------------------------------------------------------------------------------------
# The files in the repository
# --------------------------------------------------------------------------------------


@BOTH
def test_file_in_the_repository_is_what_the_script_builds(module: Any) -> None:
    try:
        frame = module.build(REGISTRY, paths.REPO_ROOT)
    except ReferenceValueError as error:
        pytest.skip(f"Originaldatei nicht auf diesem Rechner: {error}")
    target = paths.REPO_ROOT / module.TARGET
    assert target.read_bytes().decode("utf-8") == reference_csv(frame, module.EXTRA_COLUMNS)


@BOTH
def test_file_in_the_repository_has_the_expected_number_of_values(module: Any) -> None:
    """Also in the CI, where the originals are missing."""
    assert len(load_reference(paths.REPO_ROOT / module.TARGET)) == module.EXPECTED_VALUES


# --------------------------------------------------------------------------------------
# Finanzperspektiven: artificial Excel files in place of the four originals
# --------------------------------------------------------------------------------------


def _number(row: int, letter: str) -> float:
    """An invented number for a cell; whole in odd rows."""
    value = ord(letter) * 100 + row
    return value if row % 2 else value + 0.5


def _fill(sheet: Worksheet, letter: str, first_row: int) -> None:
    for row in range(first_row, 28):
        sheet[f"{letter}{row}"] = _number(row, letter)


def _workbook(price_basis: str, main_sheets: Any, measures_sheet: str | None) -> Workbook:
    """A file laid out like the BSV file, with invented numbers."""
    workbook = Workbook()
    workbook.remove(workbook["Sheet"])
    for name in main_sheets:
        sheet = workbook.create_sheet(name)
        sheet["A4"] = f"Beträge in Millionen Franken zu {FINANZ.PRICE_NOTE[price_basis]}"
        sheet["G10"] = "(1)"
        sheet["A32"] = "(1) Vorjahresveränderungsraten in %"
        for letter, _, label, _ in FINANZ.MAIN_COLUMNS:
            sheet[f"{letter}8"] = label.replace("ergebnis", "- ergebnis")  # as the BSV breaks it
            _fill(sheet, letter, 12)
        _fill(sheet, "G", 13)
    if measures_sheet:
        sheet = workbook.create_sheet(measures_sheet)
        for letter, header, _, _ in FINANZ.MEASURE_COLUMNS:
            sheet[f"{letter}7"] = header
            _fill(sheet, letter, 12)
    for sheet in workbook.worksheets:
        for row in range(12, 28):
            sheet[f"A{row}"] = 2025 + row - 12
    return workbook


def finanz_build(tmp_path: Path, edit: tuple[str, str, Any] | None = None) -> Any:
    """``build`` on artificial files; ``edit`` = (sheet, cell, value) changes a cell of the files."""
    for source_id, _, price_basis, sheets, measures_sheet in FINANZ.FILES:
        workbook = _workbook(price_basis, sheets, measures_sheet)
        if edit and edit[0] in workbook.sheetnames:
            workbook[edit[0]][edit[1]] = edit[2]
        path = tmp_path / str(REGISTRY.sources[source_id].file)
        path.parent.mkdir(parents=True, exist_ok=True)
        workbook.save(path)
    return FINANZ.build(REGISTRY, tmp_path)


def test_finanzperspektiven_reads_artificial_files(tmp_path: Path) -> None:
    frame = finanz_build(tmp_path)
    assert len(frame) == 2296
    assert reference_csv(frame, FINANZ.EXTRA_COLUMNS).count("\n") == 2297
    rows = frame.to_dict("records")
    first = next(r for r in rows if r["quantity"] == "expenditure" and r["year"] == 2025)
    assert (first["value"], first["label"]) == (_number(12, "B"), "Total Ausgaben")
    assert first["at"] == "Blatt «Referenzszenario», Zelle B12"
    growth = [r for r in rows if r["quantity"] == "vat_growth" and r["scenario"] == "low"]
    assert len(growth) == 2 * 15  # two files with the main sheet «Szenario tief», 2026 to 2040
    assert {r["year"] - 2013 for r in growth} == set(range(13, 28))
    assert all(r["at"] == f"Blatt «Szenario tief», Zelle G{r['year'] - 2013}" for r in growth)
    effect = {
        r["at"] for r in rows if r["quantity"] == "measure_total_effect" and r["year"] == 2040
    }
    assert effect == {f"Blatt «{MEASURES}», Zelle G27", f"Blatt «{MEASURES} NOM», Zelle G27"}


@pytest.mark.parametrize(
    ("sheet", "cell", "value", "message"),
    [
        # header of a column that is read
        (
            "Finanzierung 13 rente",
            "B8",
            "Total Einnahmen",
            "Zelle B8 sollte «Total Ausgaben» heissen",
        ),
        (MEASURES, "B7", "13. Rente", "Zelle B7 sollte «13. Altersrente»"),
        # mark «(1)» of the rates of change
        (MAIN, "G10", None, r"Zelle G10 sollte «\(1\)» heissen"),
        (MAIN, "G10", "(2)", r"Zelle G10 sollte «\(1\)» heissen"),
        # note «(1) Vorjahresveränderungsraten …» below the table
        (MAIN, "A32", None, "Fussnote"),
        (MAIN, "A32", "(1) Beträge in Millionen Franken", "Fussnote"),
        (MAIN, "A32", "Vorjahresveränderungsraten in %", "Fussnote"),
        # years in column A
        (MAIN, "A12", 2024, "Zelle A12 sollte das Jahr 2025"),
        (MAIN, "A27", 2041, "Zelle A27 sollte das Jahr 2040"),
        (MAIN, "A15", "2028", "Zelle A15 sollte das Jahr 2028"),
        (MEASURES, "A12", 2026, "Zelle A12 sollte das Jahr 2025"),
        # price basis
        (MAIN, "A4", "Beträge zu laufenden Preisen", "Zelle A4 nennt nicht"),
        # every cell read is a number
        (MAIN, "D15", "k. A.", "Zelle D15 ist keine Zahl"),
        (MAIN, "D15", None, "Zelle D15 ist keine Zahl"),
        (MAIN, "D15", True, "Zelle D15 ist keine Zahl"),
        (MAIN, "G20", None, "Zelle G20 ist keine Zahl"),
        (MEASURES, "C20", "x", "Zelle C20 ist keine Zahl"),
    ],
)
def test_finanzperspektiven_wrong_layout_is_rejected(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    sheet: str,
    cell: str,
    value: Any,
    message: str,
) -> None:
    monkeypatch.setattr(FINANZ, "FILES", FINANZ.FILES[2:3])  # one file with a measure sheet
    with pytest.raises(LayoutError, match=message):
        finanz_build(tmp_path, (sheet, cell, value))


def test_finanzperspektiven_wrong_number_of_values_is_rejected(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(FINANZ, "FILES", FINANZ.FILES[2:3])  # 271 + 64 values, not 2296
    with pytest.raises(LayoutError, match="335 Werte gelesen, erwartet sind 2296"):
        finanz_build(tmp_path)


# --------------------------------------------------------------------------------------
# Exogene Annahmen: a short artificial text in place of the PDF
# --------------------------------------------------------------------------------------


def _row(label: str, first: str = "1.5%") -> str:
    return f"{label} {first} 1.5% 1.5% 1.5% 1.5% 1.5%"


def _text(hoch: int = 80, tief: int = 40) -> str:
    """A page like the PDF: four blocks, the titles at the end. The net migration 2026 (in
    thousands) is 60 in the block «Referenzszenario» and ``hoch`` and ``tief`` in the others."""
    levels = {"Referenzszenario": 60, "Szenario hoch": hoch, "Szenario tief": tief}
    lines = ["Eidgenössisches Departement des Innern"]
    for title, _, rows in EXOGEN.BLOCKS:
        lines.append(EXOGEN.HEADER_LINE)
        for label, quantity, unit in rows:
            note = " (Jahre)" if title == "Referenzszenario" else " (in Jahren)"
            first = f"{levels[title]}’000" if quantity == "net_migration" else "1.5%"
            lines.append(_row(label + (note if unit == "Jahre" else ""), first))
    lines += ["BSV 02.07.2026", "Szenario «tief»", "Exogene Annahmen, Indikatoren"]
    lines += ["Alle Szenarien", "Referenzszenario", "Szenario «hoch»"]
    return "\n".join(lines) + "\n"


def test_exogene_annahmen_reads_an_artificial_text() -> None:
    records = EXOGEN.parse_text(_text())
    assert len(records) == 216
    inflation = [r for r in records if r["quantity"] == "inflation" and r["year"] == 2030]
    assert {r["scenario"] for r in inflation} == {"base", "low", "high"}  # block «Alle Szenarien»
    assert {r["period"] for r in inflation} == {"2030-2039"}
    assert {r["label"] for r in inflation} == {
        "Jahresteuerung (Veränderung LIK) (Mittel 2030–2039)"
    }
    assert all(r["period"] == "" for r in records if r["year"] != 2030)
    men = [r for r in records if r["quantity"] == "life_expectancy_at_65_men" and r["year"] == 2026]
    label = "Lebenserwartung ab 65 Jahre, Männer"
    assert {r["label"] for r in men} == {label}  # the note on the unit is only in ``at``
    assert {r["scenario"]: r["at"].split("Zeile «")[1].split("»")[0] for r in men} == {
        "base": f"{label} (Jahre)",
        "high": f"{label} (in Jahren)",
        "low": f"{label} (in Jahren)",
    }
    assert records[0]["at"] == (
        "S. 1, Tabelle «Exogene Annahmen, Indikatoren», Block «Alle Szenarien», "
        "Zeile «Jahresteuerung (Veränderung LIK)», Spalte «2026»"
    )


@pytest.mark.parametrize(
    ("old", "new", "message"),
    [
        # table title, block titles and date stand in the text
        ("Exogene Annahmen, Indikatoren\n", "", "Zeile «Exogene Annahmen, Indikatoren» fehlt"),
        ("Szenario «tief»\n", "", "Zeile «Szenario tief» fehlt"),
        ("BSV 02.07.2026\n", "", "Zeile «BSV 02.07.2026» fehlt"),
        # four header lines
        (EXOGEN.HEADER_LINE + "\n", "", "3 Kopfzeilen"),
        ("BSV 02", EXOGEN.HEADER_LINE + "\nBSV 02", "5 Kopfzeilen"),
        # rows: number, label, number of values
        (
            _row("Strukturfaktor Frauen") + "\n",
            "",
            "«Referenzszenario»: 7 Zeilen gefunden, erwartet 8",
        ),
        (
            "Strukturfaktor Männer",
            "Strukturfaktor Frauen",
            "«Strukturfaktor Frauen» gefunden, erwartet «Strukturfaktor Männer»",
        ),
        (" (in Jahren)", " (Jahre alt)", "erwartet «Lebenserwartung ab 65 Jahre, Männer»"),
        (
            _row("Strukturfaktor Männer"),
            _row("Strukturfaktor Männer")[:-5],
            "5 Werte gefunden, erwartet 6",
        ),
        (
            _row("Strukturfaktor Männer"),
            _row("Strukturfaktor Männer") + " 1.5%",
            "7 Werte gefunden, erwartet 6",
        ),
    ],
)
def test_exogene_annahmen_wrong_layout_is_rejected(old: str, new: str, message: str) -> None:
    with pytest.raises(LayoutError, match=message):
        EXOGEN.parse_text(_text().replace(old, new, 1))


@pytest.mark.parametrize(("hoch", "tief"), [(40, 80), (60, 60), (80, 60)])
def test_exogene_annahmen_blocks_hoch_and_tief_must_not_be_swapped(hoch: int, tief: int) -> None:
    with pytest.raises(LayoutError, match="Reihenfolge der Blöcke"):
        EXOGEN.parse_text(_text(hoch, tief))


def test_exogene_annahmen_build_checks_the_number_of_values(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pdf = tmp_path / str(REGISTRY.sources[EXOGEN.SOURCE_ID].file)
    pdf.parent.mkdir(parents=True)
    pdf.write_bytes(b"")  # not read: the text comes from the next line
    monkeypatch.setattr(EXOGEN, "extract_text", lambda path: _text())
    assert len(EXOGEN.build(REGISTRY, tmp_path)) == 216
    monkeypatch.setattr(EXOGEN, "EXPECTED_VALUES", 215)
    with pytest.raises(LayoutError, match="216 Werte gelesen, erwartet sind 215"):
        EXOGEN.build(REGISTRY, tmp_path)


def test_exogene_annahmen_file_that_is_no_pdf_is_rejected(tmp_path: Path) -> None:
    path = tmp_path / "test.pdf"
    path.write_text("kein PDF", encoding="utf-8")
    with pytest.raises(LayoutError, match="PDF"):
        EXOGEN.extract_text(path)


def test_finanzperspektiven_2024_page_that_cannot_be_read_is_rejected(tmp_path: Path) -> None:
    """A file that is no PDF stops the script with a ``LayoutError``, not a traceback."""
    path = tmp_path / "test.pdf"
    path.write_text("kein PDF", encoding="utf-8")
    with pytest.raises(LayoutError, match="Seite 3"):
        load_script("reference_bsv_2024").page_text(path, 3)


# --------------------------------------------------------------------------------------
# Earlier versions of the Finanzperspektiven: labels and numbers of the assumptions
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("label", "year"), [("2010", 2010), ("2011 - 2013", 2011), ("ab 2014", 2014), ("Ab 2010", 2010)]
)
def test_an_assumption_for_several_years_starts_with_the_first(label: str, year: int) -> None:
    assert EARLIER.first_year(label) == year


def test_a_label_without_a_year_is_refused() -> None:
    with pytest.raises(LayoutError, match="kein Jahr"):
        EARLIER.first_year("später")


def test_a_number_with_a_decimal_comma_is_read_and_a_word_refused() -> None:
    assert EARLIER.percent("2,4", "Zelle B35") == 2.4
    assert EARLIER.percent(1.5, "Zelle B35") == 1.5
    with pytest.raises(LayoutError, match="Zelle B35"):
        EARLIER.percent("offen", "Zelle B35")
