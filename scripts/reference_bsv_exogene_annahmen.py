"""Write the exogenous assumptions of the BSV financial perspectives 2026 as reference values.

Reads the PDF «Exogene Annahmen und Indikatoren für die Finanzperspektiven der AHV 2026» (source
``bsv_fp_2026_exogene_annahmen``, original file only in ``data/raw-local/``, decision Q-1.5; read
with ``pypdf``) and writes ``validation/reference/bsv_exogene_annahmen_2026.csv``. The BSV
publishes the assumptions for the three scenarios (decision Q-3.1); every line names its source
and its place in the table (column ``at``, decision Q-1.7). The units are percent, persons,
francs per month and years, as the quantity says.

The PDF has one page with one table in four blocks. ``pypdf`` lists the blocks one after the
other, each starting with the line ``2026 2027 2028 2029 2030-2039 2040``; the block titles stand
at the end of the text. So the blocks are assigned by their order, as ``BLOCKS`` lists them with
their rows. The block «Alle Szenarien» applies to base, low and high: each value is written
three times. The values are copied (``0.6%`` becomes 0.6, ``1’260`` becomes 1260); there is no
calculation. The column «2030-2039» is a mean over the period: ``year`` 2030, ``period``
``2030-2039`` and «(Mittel 2030–2039)» in the label. ``at`` names the row as the PDF prints it,
with the note on the unit («(Jahre)», «(in Jahren)»); ``quantity`` and ``label`` leave it out.

Checks (``LayoutError`` if one fails): the table title, the four block titles and the date
«BSV 02.07.2026» stand in the text; four header lines; every block has the expected rows with the
expected labels (the note on the unit is not compared) and six values in each; the net migration
2026 is lower in «Szenario tief» than in «Referenzszenario» and higher in «Szenario hoch»
(secures the order of the blocks); 216 values in total.

Usage::

    uv run python scripts/reference_bsv_exogene_annahmen.py          # write the CSV file
    uv run python scripts/reference_bsv_exogene_annahmen.py --check  # only compare
"""

from __future__ import annotations

import re
import sys
from pathlib import Path
from typing import Any

import pandas as pd
from pypdf import PdfReader
from pypdf.errors import PdfReadError

from ahv_model.reference import LayoutError, raw_file, run_reference_script
from ahv_model.sources import SourceRegistry

SOURCE_ID = "bsv_fp_2026_exogene_annahmen"
TARGET = Path("validation/reference/bsv_exogene_annahmen_2026.csv")
EXTRA_COLUMNS = ("period",)
TABLE_TITLE, DATE = "Exogene Annahmen, Indikatoren", "BSV 02.07.2026"
HEADS = ("2026", "2027", "2028", "2029", "2030-2039", "2040")
HEADER_LINE = " ".join(HEADS)
EXPECTED_VALUES = 216  # (4 rows x 3 scenarios + 3 blocks x 8 rows) x 6 columns

# Rows of the blocks: label in the PDF (without the note on the unit), quantity, unit
COMMON_ROWS = (
    ("Jahresteuerung (Veränderung LIK)", "inflation", "%"),
    ("Veränderung Lohnindex nominal", "nominal_wage_growth", "%"),
    ("Veränderung Lohnindex real", "real_wage_growth", "%"),
    ("Minimalrente in CHF, laufende Preise", "minimum_pension", "CHF pro Monat"),
)
SCENARIO_ROWS = (
    ("Wanderungssaldo (Anzahl Personen)", "net_migration", "Personen"),
    ("Veränderung Bevölkerung 65+ in der Schweiz", "population_65_plus_growth", "%"),
    ("Veränderung Erwerbsbevölkerung in VZÄ", "labour_force_fte_growth", "%"),
    ("MWST-Entwicklung (sportevent-bereinigt) real", "vat_real_growth", "%"),
    ("Strukturfaktor Männer", "structural_factor_men", "%"),
    ("Strukturfaktor Frauen", "structural_factor_women", "%"),
    ("Lebenserwartung ab 65 Jahre, Männer", "life_expectancy_at_65_men", "Jahre"),
    ("Lebenserwartung ab 65 Jahre, Frauen", "life_expectancy_at_65_women", "Jahre"),
)
# The blocks in the order of the document: title, scenarios, rows
BLOCKS = (
    ("Alle Szenarien", ("base", "low", "high"), COMMON_ROWS),
    ("Referenzszenario", ("base",), SCENARIO_ROWS),
    ("Szenario hoch", ("high",), SCENARIO_ROWS),
    ("Szenario tief", ("low",), SCENARIO_ROWS),
)

ROW = re.compile(r"(.+?)((?: -?[0-9][0-9’]*(?:\.[0-9]+)?%?)+)")
"""A row of the table: the label, then the values («0.6%», «-0.2%», «1’260», «20.9»)."""
UNIT_NOTE = re.compile(r" \((?:Jahre|in Jahren)\)$")
"""Note on the unit at the end of a label; the PDF prints «(Jahre)» in one block, «(in Jahren)»."""


def extract_text(path: Path) -> str:
    """The text of the only page of the PDF.

    Parameters
    ----------
    path : Path
        The PDF file.

    Returns
    -------
    str
        The text of the page, lines as ``pypdf`` gives them.

    Raises
    ------
    LayoutError
        If the file is not a PDF that can be read or has not exactly one page.
    """
    try:
        pages = PdfReader(path).pages
        if len(pages) != 1:
            raise LayoutError(f"«{path.name}» hat {len(pages)} Seiten statt einer")
        return pages[0].extract_text()
    except (OSError, PdfReadError) as error:
        raise LayoutError(f"«{path.name}» lässt sich nicht als PDF lesen ({error})") from error


def split_blocks(text: str) -> list[list[re.Match[str]]]:
    """The rows of each block (label and values of every line) from the text of the page.

    Parameters
    ----------
    text : str
        The text of the page.

    Returns
    -------
    list[list[re.Match[str]]]
        One list per block, in the order of the text. A match holds the printed label (group 1)
        and the printed values (group 2) of one row.

    Raises
    ------
    LayoutError
        If the table title, the date or a block title is missing, or the number of header lines
        differs from the number of blocks.
    """
    lines = [" ".join(line.replace("«", "").replace("»", "").split()) for line in text.splitlines()]
    lines = [line for line in lines if line]
    for expected in (TABLE_TITLE, DATE, *(title for title, _, _ in BLOCKS)):
        if expected not in lines:
            raise LayoutError(f"Zeile «{expected}» fehlt im Text der Seite")
    starts = [index for index, line in enumerate(lines) if line == HEADER_LINE]
    if len(starts) != len(BLOCKS):
        raise LayoutError(f"{len(starts)} Kopfzeilen «{HEADER_LINE}», erwartet {len(BLOCKS)}")
    ends = [*starts[1:], len(lines)]
    blocks = []
    for start, end in zip(starts, ends, strict=True):
        rows = []
        for line in lines[start + 1 : end]:
            match = ROW.fullmatch(line)
            if match is None:  # the rows of a block end at the first line that is no table row
                break
            rows.append(match)
        blocks.append(rows)
    return blocks


def block_records(block: tuple, found: list[re.Match[str]]) -> list[dict[str, Any]]:
    """Check the rows of a block against ``BLOCKS``; one record per value and scenario.

    Parameters
    ----------
    block : tuple
        An entry of ``BLOCKS``: title, scenarios and expected rows (label, quantity, unit).
    found : list[re.Match[str]]
        The rows of the block as :func:`split_blocks` returns them.

    Returns
    -------
    list[dict[str, Any]]
        One record per value and scenario (six values per row); ``value`` in the unit of the
        row (percent, persons, francs per month or years).

    Raises
    ------
    LayoutError
        If the number of rows, a label or the number of values in a row is not as expected.
    """
    title, scenarios, rows = block
    if len(found) != len(rows):
        raise LayoutError(f"Block «{title}»: {len(found)} Zeilen gefunden, erwartet {len(rows)}")
    records: list[dict[str, Any]] = []
    for (label, quantity, unit), match in zip(rows, found, strict=True):
        printed, numbers = match[1], match[2].split()
        if UNIT_NOTE.sub("", printed) != label:
            raise LayoutError(f"Block «{title}»: «{printed}» gefunden, erwartet «{label}»")
        if len(numbers) != len(HEADS):
            raise LayoutError(
                f"Block «{title}», Zeile «{label}»: {len(numbers)} Werte gefunden, "
                f"erwartet {len(HEADS)}"
            )
        for head, number in zip(HEADS, numbers, strict=True):
            period = "-" in head
            records += [
                {
                    "quantity": quantity,
                    "label": f"{label} (Mittel {head.replace('-', '–')})" if period else label,
                    "period": head if period else "",
                    "scenario": scenario,
                    "year": int(head[:4]),
                    "value": float(number.replace("%", "").replace("’", "")),
                    "unit": unit,
                    "source_id": SOURCE_ID,
                    "at": f"S. 1, Tabelle «{TABLE_TITLE}», Block «{title}», "
                    f"Zeile «{printed}», Spalte «{head}»",
                }
                for scenario in scenarios
            ]
    return records


def check_scenario_order(records: list[dict[str, Any]]) -> None:
    """Net migration 2026 must be lower in «Szenario tief» and higher in «Szenario hoch».

    The block titles stand at the end of the text, so this secures that «hoch» and «tief» are not
    swapped.

    Parameters
    ----------
    records : list[dict[str, Any]]
        All records; the net migration of 2026 is in persons.

    Raises
    ------
    LayoutError
        If the net migration 2026 is not ``low < base < high``.
    """
    net = {
        r["scenario"]: r["value"]
        for r in records
        if r["quantity"] == "net_migration" and r["year"] == 2026
    }
    if not net["low"] < net["base"] < net["high"]:
        raise LayoutError(
            "Reihenfolge der Blöcke nicht wie erwartet (Referenzszenario, hoch, tief): "
            f"Wanderungssaldo 2026 ist {net['base']:g} im Referenzszenario, {net['high']:g} im "
            f"dritten und {net['low']:g} im vierten Block; hoch müsste über, tief unter dem "
            "Referenzszenario liegen"
        )


def parse_text(text: str) -> list[dict[str, Any]]:
    """The records (one per value and scenario) of the text of the page.

    Parameters
    ----------
    text : str
        The text of the page.

    Returns
    -------
    list[dict[str, Any]]
        The records of all blocks, checked against ``BLOCKS`` and for the order of the scenarios.

    Raises
    ------
    LayoutError
        If a block or the order of the scenarios is not as expected.
    """
    records: list[dict[str, Any]] = []
    for block, found in zip(BLOCKS, split_blocks(text), strict=True):
        records += block_records(block, found)
    check_scenario_order(records)
    return records


def build(registry: SourceRegistry, repo_root: Path) -> pd.DataFrame:
    """Read the PDF and return the table of reference values.

    Parameters
    ----------
    registry : SourceRegistry
        The register of the sources (``data/sources.yaml``); it gives the path of the original
        file (decision Q-1.5).
    repo_root : Path
        The root of the repository.

    Returns
    -------
    pandas.DataFrame
        216 rows with the columns ``quantity``, ``label``, ``period``, ``scenario`` (``base``,
        ``low`` or ``high``), ``year``, ``value`` (in the unit of the row), ``unit``,
        ``source_id`` and ``at`` (table, block, row and column, decision Q-1.7).

    Raises
    ------
    LayoutError
        If the PDF does not look as the module docstring says or the number of values differs
        from 216.
    ReferenceValueError
        If the source or its original file is missing.
    """
    records = parse_text(extract_text(raw_file(registry, SOURCE_ID, repo_root)))
    if len(records) != EXPECTED_VALUES:
        raise LayoutError(f"{len(records)} Werte gelesen, erwartet sind {EXPECTED_VALUES}")
    return pd.DataFrame(records)


if __name__ == "__main__":
    description = "Referenzwerte aus den exogenen Annahmen des BSV 2026 schreiben"
    sys.exit(run_reference_script(build, TARGET, EXTRA_COLUMNS, description))
