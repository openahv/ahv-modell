"""Presentation layer: chart, generated documentation, command line."""

import json
import re
from pathlib import Path
from typing import get_args

import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.benefits import YEARLY_COLUMNS as BENEFIT_COLUMNS
from ahv_model.bsv_reconstruction import CONTRIBUTIONS, SHIFTED, Attempt, Reconstruction
from ahv_model.cli import NO_VALUE, format_table, main
from ahv_model.docs_build import build_docs, data_status_table, format_number
from ahv_model.docs_claims import CLAIMS_FILE, SIGNED
from ahv_model.docs_finance import description_sentence, finance_reconstruction_table
from ahv_model.finance_comparison import (
    FINANCE_TOLERANCES,
    PRICE_BASES,
    compare_finances_with_bsv,
    short_note_after_bsv_comparison,
)
from ahv_model.model import load_inputs, run
from ahv_model.parameters import SetBy
from ahv_model.sources import SourceRegistry
from ahv_model.texts import text as catalogue_text
from ahv_model.validation import BSV_CURRENT_PRICES, compare_expenditure_with_bsv

FINANCE_FILES = (
    "finance-results.md",
    "finance-assumptions.md",
    "finance-bsv.md",
    "finance-fund-gap.md",
    "finance-reconstruction.md",
    "finance-drivers.md",
    "validation-bsv-summary.md",
    "back-calculation.md",
    "back-calculation-accounting.md",
    "calibration-factors.md",
    "without-calibration.md",
    "back-calculation-rolling.md",
    "finance-fund-gap-causes.md",
    "finance-vat-variant.md",
    "finance-investment-alternative.md",
)
"""Generated files of the chapters «Finanzierung und Fonds» and «Validierung»."""

AFTER_2040 = re.compile(r"\b(204[1-9]|20[5-9]\d|21\d\d)\b")
"""A calendar year after 2040; a result for it carries the note of Entscheid D-4.7."""


def _table_rows(text: str) -> list[list[str]]:
    """The cells of every line of Markdown tables in the text (separator lines included)."""
    return [
        [cell.strip() for cell in line.strip().strip("|").split(" | ")]
        for line in text.splitlines()
        if line.startswith("|")
    ]


def _headers_and_first_cells(rows: list[list[str]]) -> list[str]:
    """Every cell of a heading line and the first cell of every line."""
    is_separator = [all(re.fullmatch(r":?-+:?", cell) for cell in row) for row in rows]
    cells = [row[0] for row in rows]
    for index, row in enumerate(rows[:-1]):
        if is_separator[index + 1]:
            cells += row
    return cells


def test_build_docs_writes_tables_chart_and_numbers(tmp_path: Path) -> None:
    variables = tmp_path / "_variables.yml"
    written = build_docs(tmp_path / "_generated", variables)
    names = {path.name for path in written}
    assert {
        "sources.md",
        "datenstand.md",
        "parameter-schema.md",
        "parameters-base.md",
        "tolerances.md",
        "_variables.yml",
    } <= names
    numbers = variables.read_text(encoding="utf-8")
    assert all(f"\n{module}:\n" in numbers for module in ("demography", "labour", "benefits"))
    groups = ("validation", "supplement", "sliders")
    assert all(f"\n{group}:\n" in numbers for group in groups)
    assert _unused_variables(numbers, groups) == []
    comparison = compare_expenditure_with_bsv(load_inputs("base"))
    assert f'  expenditure_bfs_within: "{int(comparison["within"].sum())}"' in numbers
    assert f'  expenditure_years: "{len(comparison)}"' in numbers
    # numbers the report quotes: each by hand from the accounts, the statistics or the table
    for line in (
        '  ratio_permanent: "0,99688"',
        '  vat_deviation_2024: "4,1"',
        '  vat_share_matching_from_2023: "0,86"',
        '  vat_yield_growth_2025: "21,7"',
        '  structural_observed_most: "2,86"',
        '  mean_105_peak: "38"',
        '  minimum_pension_min: "1’100"',
    ):
        assert line in numbers, line
    sources = (tmp_path / "_generated" / "sources.md").read_text(encoding="utf-8")
    assert "| ID | Titel |" in sources
    data_status = (tmp_path / "_generated" / "datenstand.md").read_text(encoding="utf-8")
    assert data_status.strip()
    schema = (tmp_path / "_generated" / "parameter-schema.md").read_text(encoding="utf-8")
    assert "`rationale`" in schema and "`slider`" in schema
    tolerances = (tmp_path / "_generated" / "tolerances.md").read_text(encoding="utf-8")
    assert "±5 % einer Jahresausgabe" in tolerances and "±0,5 %" in tolerances
    assert "D-4.1 (26.11.2026)" in tolerances and "D-4.1 (03.12.2026)" in tolerances
    assert "| Basis, Tief, Hoch | 2026–2055 |" in tolerances
    assert "| Szenarien |" in tolerances and "| Entscheid |" in tolerances
    assert "V-2.3 (04.12.2026)" in tolerances and "A-4.1 (26.11.2026)" in tolerances
    # chapter «Unklarheiten und Streitpunkte» (Entscheid L-3.4): tables come from the parameters
    assumptions = (tmp_path / "_generated" / "assumptions.md").read_text(encoding="utf-8")
    first_table, effects = assumptions.split("**Wirkung der Alternativen**")
    lines = first_table.strip().splitlines()
    assert lines[0] == "| Annahme | Wert (Basis) | Einheit | Regler | Festgelegt von | Entscheid |"
    rows = [line.split(" | ") for line in lines[2:]]
    assert len(rows) >= 18 and all(len(cells) == 6 for cells in rows)
    assert {cells[4] for cells in rows} <= set(get_args(SetBy))
    assert all("`" not in cells[0] for cells in rows)  # the identifiers stand in the appendix
    by_label = {cells[0].lstrip("| "): cells for cells in rows}
    growth = by_label[
        "Reales Wachstum der Mehrwertsteuer nach 2040 (nur ohne Bindung an die AHV-Einkommen)"
    ]
    assert growth[2] == "Anteil pro Jahr (0,016 = 1,6 %)"
    # column «Regler»: range and step in full, «–» without slider and for the tables
    assert by_label["Kalibrierungsfaktor der Renten"][3] == "0,985 bis 1,015 (Schritt 0,000001)"
    assert all("e-" not in cells[3] for cells in rows)
    # the path of the life expectancy steers up to 2075, afterwards it is a check (A-3.3)
    men = by_label["Lebenserwartung der Männer bei Geburt nach 2055"]
    assert (
        men[1].startswith("2056: 85,62 → … → 2075: 86,78; ab 2076 ") and "(2130: 89,97)" in men[1]
    )
    mortality = by_label["Sterbewahrscheinlichkeiten nach Alter und Geschlecht nach 2055"]
    assert "ab 2076 mit festen Rückgangsraten" in mortality[1] and mortality[3] == "–"
    # values below 1000 shown with at most four significant digits; the unit says how to read them
    for cells in rows:
        plain = cells[1].replace(",", ".")
        if re.fullmatch(r"-?\d+\.\d+", plain) and abs(float(plain)) < 1000:
            assert len(plain.replace("-", "").replace(".", "").lstrip("0")) <= 4, cells
    # every assumption names its alternatives with sources and effect, or why it has none
    effect_rows = [line for line in effects.splitlines() if line.startswith("| ")]
    assert effect_rows[0] == (
        "| Annahme | Alternative | Quelle | Umlageergebnis 2040 · 2070 · 2130 "
        "| Fonds 2040 · 2070 · 2130 |"
    )
    first_year = "| Anteil einer Änderung der Mehrwertsteuer, der im ersten Jahr eingeht | "
    first_year += catalogue_text("alternatives_none", reason="")
    assert any(line.startswith(first_year) for line in effect_rows)
    # an alternative without any effect in the scenario it starts from says so
    without = catalogue_text(
        "alternative_without_effect", label=catalogue_text("alternative_value", side="tief")
    )
    assert f"| {without} | `bsv_fp_2026_exogene_annahmen` | 0,0 · 0,0 · 0,0 |" in effects
    files = (tmp_path / "_generated" / "scenario-files.md").read_text(encoding="utf-8")
    assert (
        "| Basis (veröffentlichte Annahmen) | −0,15 % bis +1,10 % | 14 von 15 | +5,83 % |" in files
    )
    # a set that starts from «hoch» is compared with «hoch» (Entscheid L-2.1)
    high = [
        line for line in files.splitlines() if line.startswith("| Geburtenrate alternativ, hoch")
    ]
    assert len(high) == 2 and "| BFS hoch |" in high[0]
    identifiers = (tmp_path / "_generated" / "identifiers.md").read_text(encoding="utf-8")
    assert "| `geburtenrate_alternativ_hoch.yaml` |" in identifiers
    assert "| `commuter_pension_lag` |" in identifiers
    _check_tables_of_the_pdf_chapter(tmp_path / "_generated")
    # the report reads generated files without raw HTML: no tags in the tables
    for path in written:
        text = path.read_text(encoding="utf-8")
        if text.startswith("|"):
            assert "<br>" not in text, path.name
    structural = (tmp_path / "_generated" / "structural-factor.md").read_text(encoding="utf-8")
    assert "| 2026 | 0,33 % | 0,41 % |" in structural
    # Entscheid D-4.7: every evaluation after 2040 of a quantity compared with the BSV carries the note
    note = short_note_after_bsv_comparison()
    for name in (
        "labour-results.md",
        "labour-decomposition.md",
        "benefits-results.md",
        "benefits-alternatives.md",
        "assumptions.md",
        "scenario-files.md",
    ):
        assert note in (tmp_path / "_generated" / name).read_text(encoding="utf-8"), name
    # the two charts carry it under the legend; the chart data are JSON, so the text is escaped
    for name in ("labour-contributions.md", "benefits-expenditure.md"):
        chart = (tmp_path / "_generated" / name).read_text(encoding="utf-8")
        assert json.dumps(note)[1:-1] in chart, name
    _check_finance_files(tmp_path / "_generated", names)
    _check_validation_tables(tmp_path / "_generated", names)


def _check_tables_of_the_pdf_chapter(folder: Path) -> None:
    """The chapter «Unklarheiten und Streitpunkte» is also a PDF page by page: no table of text
    has more than six columns; a wider table holds only numbers after its first column. The
    line under the header has as many columns as the header."""
    chapter = (paths.DOCS_DIR / "methodenbericht" / "unklarheiten.qmd").read_text(encoding="utf-8")
    parts = [chapter] + [
        (folder / name).read_text(encoding="utf-8")
        for name in re.findall(r"generated (\S+?\.md)", chapter)
    ]
    tables = [
        (lines[index - 1], line)
        for part in parts
        for lines in [part.splitlines()]
        for index, line in enumerate(lines)
        if re.fullmatch(r"\|(:?-+:?\|)+", line)
    ]
    assert len(tables) > 15
    for header, separator in tables:
        columns = separator.strip("|").split("|")
        assert len(header.strip().strip("|").split("|")) == len(columns), header
        assert len(columns) <= 6 or all(column.endswith(":") for column in columns[1:]), separator


def _check_validation_tables(folder: Path, names: set[str]) -> None:
    """The four generated tables of the back-calculation in the chapters."""
    assert {"income-growth.md", "calibration-alternatives.md", "vat-yield.md"} <= names
    assert "december-ratio.md" in names

    def rows(name: str) -> dict[str, list[str]]:
        return {row[0]: row for row in _table_rows((folder / name).read_text(encoding="utf-8"))}

    growth = rows("income-growth.md")
    assert growth["Einkommen laut Rechnung, Wachstum in Prozent"][1:] == [
        "1,5", "0,9", "1,8", "2,5", "1,4", "3,0", "3,2", "3,2", "3,3", "1,9",
    ]  # fmt: skip
    assert growth["Einkommen im Modell, Wachstum in Prozent"][1] == "2,3"
    assert growth["Einkommen im Modell, Wachstum in Prozent"][6] == "0,5"  # 2021
    vat = rows("vat-yield.md")
    assert vat["Ertrag eines Punktes (Mio. Franken)"][1] == "2’778"  # 2015
    assert vat["Ertrag eines Punktes (Mio. Franken)"][-1] == "3’382"  # 2025
    assert vat["In Prozent des AHV-pflichtigen Einkommens"][1:3] == ["0,765", "0,754"]
    kappa = rows("calibration-alternatives.md")
    assert kappa["0,994952 (Basis)"][1:3] == ["−0,15 % bis +1,10 %", "1 von 15 (ab 2040)"]
    base_fund = compare_finances_with_bsv(load_inputs("base"))
    base_fund = base_fund[
        (base_fund["quantity"] == "fund") & (base_fund["price_basis"] == BSV_CURRENT_PRICES)
    ]
    expected = format_number(float(base_fund.set_index("year")["deviation"].loc[2040]) * 100, 1)
    assert kappa["0,994952 (Basis)"][3] == expected
    assert kappa["1 (kein Faktor)"][2] == "12 von 15 (ab 2029)"
    december = rows("december-ratio.md")
    # net of the repayment claims, as the calibration factor is measured (Entscheid C-5.1)
    assert december["Dezemberbestand mal zwölf"][1:3] == ["0,9947 bis 0,9965", "0,0018"]
    assert december["Dezemberbestand mal zwölf"][4] == "0,9951 und 0,9947"
    mean = december[
        "Mittel zweier Dezember mal zwölf (Vorjahr auf die Minimalrente des Jahres gehoben)"
    ]
    assert mean[1:3] == ["1,0032 bis 1,0051", "0,0019"]


LONG_TERM_FILES = (
    "finance-alternatives.md",
    "longterm-sets.md",
    "longterm-structure.md",
    "longterm-drivers.md",
    "sensitivity.md",
)
"""Generated files with results after 2040: they carry the note of Entscheid D-4.7."""


def _check_finance_files(folder: Path, names: set[str]) -> None:
    """Chapters «Finanzierung und Fonds» and «Validierung»: the files and their numbers."""
    assert set(FINANCE_FILES) <= names
    assert set(LONG_TERM_FILES) <= names
    for name in LONG_TERM_FILES:
        assert short_note_after_bsv_comparison() in (folder / name).read_text(encoding="utf-8")
    # numbers in the rolling back-calculation and the causes of the gap of the fund
    rolling = {
        (row[0], row[1]): row
        for row in _table_rows((folder / "back-calculation-rolling.md").read_text(encoding="utf-8"))
        if len(row) > 1  # the separator line has no spaces between its cells
    }
    assert rolling[("Beiträge", "5 Jahre")][2:] == ["3", "−2,01 %", "2,66 %", "−4,22 % (2017)"]
    assert rolling[("Ausgaben", "1 Jahr")][2:] == ["5", "−0,02 %", "0,10 %", "−0,22 % (2015)"]
    causes = {
        row[0]: row
        for row in _table_rows((folder / "finance-fund-gap-causes.md").read_text(encoding="utf-8"))
    }
    assert causes["2040"][1:3] == ["+2,44", "+4,96"]  # volume, building or assumptions of the BSV
    assert causes["2040"][9:] == ["**+8,15**", "−1,47", "+6,68"]  # gap, start, observed start
    assert causes["2026"][9] == "**−0,09**"
    texts = {name: (folder / name).read_text(encoding="utf-8") for name in FINANCE_FILES}
    for name, text in texts.items():
        rows = _table_rows(text)
        assert len(rows) >= 3, name  # heading, separator, at least one row
        assert "<br>" not in text, name
        late = [cell for cell in _headers_and_first_cells(rows) if AFTER_2040.search(cell)]
        assert not late, (name, late)
    # base year 2025 by hand: 39 313,4 + 10 773,7 + 4 735,2 + 353,2 + 3,2 = 55 178,7 (accounts)
    results = {row[0]: row for row in _table_rows(texts["finance-results.md"])}
    assert results["Einnahmen ohne Kapitalertrag"][2] == "55’178,7"
    assert results["Bundesbeitrag"][2] == "10’773,7"  # 20,2 % of the expenditure 53 334,9
    assert results["Fonds (Kapital der AHV, Stand Ende Jahr)"][2] == "60’359,5"  # fund_start
    assert results["Anlageergebnis"][2] == NO_VALUE  # no investment result in the base year
    # the summary of the comparison with the BSV counts the years of the model's own comparison
    comparison = compare_finances_with_bsv(load_inputs("base"))
    fund = comparison[
        (comparison["quantity"] == "fund") & (comparison["price_basis"] == BSV_CURRENT_PRICES)
    ]
    summary = {row[0]: row for row in _table_rows(texts["finance-bsv.md"])}
    assert summary["Fonds"][2] == f"{int(fund['within'].sum())} von {len(fund)}"
    assert len(fund) == 15
    # the drivers add up to the change of the pay-as-you-go result at prices of 2025
    result = run(load_inputs("base")).yearly["pay_as_you_go_result_2025_prices"]
    total = next(r for r in _table_rows(texts["finance-drivers.md"]) if r[0].startswith("**Total"))
    assert total[1] == f"**{format_number(float(result[2040] - result[2030]))}**"
    assert "BSV-Nachbau: " in texts["validation-bsv-summary.md"]
    assert "Rückrechnung 2016–2025: " in texts["validation-bsv-summary.md"]


def _unused_variables(numbers: str, groups: tuple[str, ...]) -> list[str]:
    """The variables of the groups in the generated file that no chapter of the report uses, and no
    condition on the words beside a number (``zahl_und_wort.yaml``). A number and the same number
    with its sign count as one."""
    texts = "\n".join(
        file.read_text(encoding="utf-8")
        for file in [*sorted(paths.DOCS_DIR.rglob("*.qmd")), paths.REPO_ROOT / "README.md"]
    )
    conditions = CLAIMS_FILE.read_text(encoding="utf-8")

    def used(name: str) -> bool:
        whole = rf"{re.escape(name)}(?![A-Za-z0-9_])"
        return bool(re.search(rf"var\s+{whole}", texts) or re.search(rf"\b{whole}", conditions))

    unused = []
    group = ""
    for line in numbers.splitlines():
        if line and not line.startswith(" "):
            group = line.rstrip(":")
        elif group in groups and line.strip():
            key = line.split(":")[0].strip()
            name = f"{group}.{key}"
            twin = name.removesuffix(SIGNED) if name.endswith(SIGNED) else name + SIGNED
            if not used(name) and not used(twin):
                unused.append(name)
    return unused


def test_description_sentence_keeps_mio_franken_together() -> None:
    text = "Betrag in Mio. Franken laut Rechnung.  Er wächst mit dem Bestand. Der Rest folgt."
    assert description_sentence(text) == "Betrag in Mio. Franken laut Rechnung."
    assert description_sentence(text, last=True) == "Der Rest folgt."


def _attempt(shift: float, fund: float) -> Attempt:
    """An attempt that lowers inflation and uses half of every threshold but that of the fund."""
    uses = {(name, basis, 2040): 0.5 for name in FINANCE_TOLERANCES for basis in PRICE_BASES}
    uses |= {(*CONTRIBUTIONS, 2040): 0.5, ("fund", BSV_CURRENT_PRICES, 2040): fund}
    by_year = pd.Series(uses).rename_axis(["quantity", "price_basis", "year"])
    return Attempt({name: 0.0 for name in SHIFTED} | {"inflation": shift}, by_year)


def test_reconstruction_table_starts_with_the_reconstruction() -> None:
    held, chosen = _attempt(-0.0005, 0.75), _attempt(-0.0002, 0.99)
    text = finance_reconstruction_table(Reconstruction([held], chosen))
    rows = _table_rows(text)
    assert [row[0] for row in rows[2:]] == ["−0,02", "−0,05"]
    assert "0,990" in rows[2]
    assert "1 Kombinationen halten alle Schwellen" in text and "ist erfüllt" in text


def test_reconstruction_table_marks_a_threshold_that_is_exceeded() -> None:
    text = finance_reconstruction_table(Reconstruction([_attempt(-0.0005, 1.25)], None))
    rows = _table_rows(text)
    assert rows[2][0] == "−0,05"  # percentage points
    assert rows[2][1:6] == ["0,00"] * 5
    assert "**1,250**" in rows[2]
    assert rows[2].count("0,500") == len(FINANCE_TOLERANCES) * len(PRICE_BASES)
    assert "Keine Kombination hält alle Schwellen" in text and "1 Läufe" in text


def test_data_status_lists_data_sources_and_laws(registry: SourceRegistry) -> None:
    text = data_status_table(registry)
    assert text.startswith(
        "Stand der Daten: 2 Quellen, abgerufen zwischen dem 01.12.2026 und dem 01.12.2026."
    )
    assert "| Herausgeber | Quelle | Art | Abgerufen am | Originaldatei |" in text
    assert "`office_table`" in text and "01.12.2026" in text
    assert "(https://www.bfs.admin.ch/test/tabelle.xlsx)" in text
    assert "im Repo" in text
    assert "**Gesetze und Verordnungen** (Stand der Fassung):" in text
    assert "| Erlass | Artikel | Stand |" in text
    assert "`ahv_law`" in text and "Art. 1" in text
    for left_out in ("example_dataset", "our_decision"):
        assert left_out not in text


def test_data_status_sorts_by_publisher_then_id(registry: SourceRegistry) -> None:
    text = data_status_table(registry)
    # «BFS» comes before «Ein Institut», whatever the order in the register
    assert text.index("`office_table`") < text.index("`private_study`")


def test_data_status_without_sources_has_no_tables(registry: SourceRegistry) -> None:
    only_decision = SourceRegistry(
        schema_version=1,
        official_publishers=registry.official_publishers,
        sources={"our_decision": registry["our_decision"]},
    )
    assert data_status_table(only_decision) == "Noch keine Quellen mit Abrufdatum.\n"


@pytest.mark.parametrize(
    ("value", "decimals", "expected"),
    [
        (1234567.891, 0, "1’234’568"),
        (-1234.5, 1, "−1’234,5"),
        (0.5, 1, "0,5"),
        (-1e-17, 2, "0,00"),  # a rounding rest has no minus sign
        (-0.004, 2, "0,00"),
        (-0.006, 2, "−0,01"),
        (float("nan"), 0, "–"),
    ],
)
def test_swiss_number_format(value: float, decimals: int, expected: str) -> None:
    assert format_number(value, decimals) == expected


def test_cli_check_and_run(capsys: pytest.CaptureFixture[str], tmp_path: Path) -> None:
    assert main(["check"]) == 0
    csv = tmp_path / "results.csv"
    assert main(["run", "--scenario", "high", "--csv", str(csv)]) == 0
    assert "Modul C (Leistungen)" in capsys.readouterr().out
    assert csv.read_text(encoding="utf-8").startswith("year,")


def test_cli_run_with_scenario_file(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["run", "--scenario", str(paths.SCENARIOS_DIR / "bsv_nachbau.yaml")]) == 0
    assert "Modul A (Demografie)" in capsys.readouterr().out


def test_cli_run_names_the_credits_note_in_the_block_of_module_c(
    capsys: pytest.CaptureFixture[str],
) -> None:
    assert main(["run"]) == 0
    output = capsys.readouterr().out
    assert "Modul C (Leistungen)" in output
    block = output.split("Modul C (Leistungen)")[1]
    assert catalogue_text("credits_note") in block


def test_cli_table_shows_an_empty_value_as_a_dash() -> None:
    yearly = run(load_inputs("base")).yearly
    column = "thirteenth_pension_no_entitlement"
    assert yearly[column].isna().loc[2025]  # no 13th pension in 2025
    text = format_table(yearly[[column, "expenditure"]], BENEFIT_COLUMNS, "{:,.3f}", 10)
    rows = {line.split()[0]: line for line in text.splitlines()[1:]}
    assert NO_VALUE == "–" and NO_VALUE in rows["2025"]
    assert NO_VALUE not in rows["2035"]
    assert "nan" not in text.lower()
