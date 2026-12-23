r"""Write the inputs with the knowledge of the time for the test against the past.

One scenario file per start year (``validation/vergangenheit.yaml``):
``parameters/scenarios/vergangenheit_<year>.yaml``. It holds only what a forecast with the
knowledge of the time would have used instead of the observed values of the back-calculation; the
start values of the year stay in ``rueckrechnung_<year>.yaml``, and :mod:`ahv_model.hindcast` puts
both together (Entscheide V-3.4, V-3.5 and V-3.9).

* **Prices and wages** of the version of the BSV financial perspectives with the same last actual
  year (reference files ``bsv_finanzperspektiven_jahrgaenge.csv`` and
  ``bsv_finanzperspektiven_2024.csv``, written from the originals): inflation («Preis») in each
  year; real wage growth from the wage index, :math:`(1 + \text{Lohnindex}) / (1 + \text{Preis}) -
  1`, because the model takes the real wage growth as input; the structural factor of the version
  for men and women alike. The versions of 2020 and 2022 name none: 0.3 percent as an assumption
  (Entscheid V-3.9). For the version of 22.5.2024 it is the 0.3 percent of 16.9.2024, as the test
  plan says.
* **Life expectancy at birth** of the reference scenario of the BFS vintage, read from the cube
  ``px-x-0104000000_103`` (``bfs_szenarien_2015_ziffern``, ``bfs_szenarien_2020_ziffern``).
* **Minimum pension**: the ordinances decided by the end of the start year (Entscheid V-3.5).
  Each of them holds in the start year and in the year after, which had no adjustment; the file
  gives the amount, the pension index and its two components of that ordinance, read from it
  (``rentenanpassung_<year>``). From the second year after the start year the rule of the model
  adjusts the pension.

A value equal to the base case in every year of the run stays out of the file (a scenario file
holds only deviations); a comment says so.

Without an argument the script writes the files; with ``--check`` it only compares them and
returns exit code 1 if one differs.

Usage::

    uv run python scripts/vergangenheit_eingaben.py          # write the files
    uv run python scripts/vergangenheit_eingaben.py --check  # only compare
"""

from __future__ import annotations

import argparse
import io
import re
import sys
import textwrap
from datetime import datetime
from pathlib import Path
from typing import NamedTuple

import numpy as np
import openpyxl
import pandas as pd
from openpyxl.utils import get_column_letter
from pypdf import PdfReader

from ahv_model import paths
from ahv_model.parameters import evaluate, load_parameter_set
from ahv_model.px import read_px
from ahv_model.reference import LayoutError, load_reference, raw_file
from ahv_model.sources import SourceRegistry, load_sources

BSV_FILES = (
    paths.REFERENCE_DIR / "bsv_finanzperspektiven_jahrgaenge.csv",
    paths.REFERENCE_DIR / "bsv_finanzperspektiven_2024.csv",
)
STRUCTURE_ASSUMPTION = 0.003
"""Structural factor where the version names none (Entscheid V-3.9)."""
DECISION = "entscheid_v_3_9"
SET_BY = "KI (Claude)"
LIFE_EXPECTANCY = "Lebenserwartung im Alter x"
WIDTH = 116
"""Width of the lines of the written files."""


class Run(NamedTuple):
    """One start year and where its inputs are."""

    start: int
    last_year: int  # 2025 for test b; 2040 for the start year of test c
    vintage: str  # the version of the BSV, column «vintage» of the reference files
    version: str  # how the version names itself
    bsv_source: str
    where: str  # where the assumptions stand in the file of the version
    bfs_vintage: int
    bfs_source: str
    bfs_variant: str
    bfs_observation: str
    ordinance: int
    structure: tuple[str, str, str] | None = None  # version, source and place of the structure


RUNS = (
    Run(
        2015, 2025, "2016", "Finanzperspektiven 2016, Version 2 vom 16.06.2016", "bsv_fp_2016",
        "Blatt «AHV_gO»", 2015, "bfs_szenarien_2015_ziffern", "Referenzszenario A-00-2015",
        "Variable", 2015,
    ),
    Run(
        2017, 2025, "2018", "Finanzperspektiven 2018, Version vom 12.06.2018", "bsv_fp_2018",
        "Blatt «AHV_gO_d»", 2015, "bfs_szenarien_2015_ziffern", "Referenzszenario A-00-2015",
        "Variable", 2015,
    ),
    Run(
        2019, 2025, "2020", "Finanzperspektiven 2020, Version vom 19.06.2020", "bsv_fp_2020",
        "Blatt «Finanzperspektiven AHV»", 2020, "bfs_szenarien_2020_ziffern",
        "Referenzszenario A-00-2020", "Beobachtungseinheit", 2019,
    ),
    Run(
        2021, 2025, "2022", "Finanzperspektiven 2022 vom 25.05.2022", "bsv_fp_2022",
        "Blatt «Finanzperspektiven AHV»", 2020, "bfs_szenarien_2020_ziffern",
        "Referenzszenario A-00-2020", "Beobachtungseinheit", 2021,
    ),
    Run(
        2023, 2040, "2024-05-22", "Finanzperspektiven vom 22.05.2024, vor der Korrektur",
        "bsv_fp_2024_vernehmlassung",
        "PDF-Seite 31, Annahmen über die wirtschaftliche Entwicklung vom 22.03.2024", 2020,
        "bfs_szenarien_2020_ziffern", "Referenzszenario A-00-2020", "Beobachtungseinheit", 2023,
        (
            "2024-09-16",
            "bsv_fp_2024_korrektur",
            "PDF-Seite 2 (gedruckt 1/6), Exogene Indikatoren, Hinweis 2",
        ),
    ),
)  # fmt: skip
SEXES = {"men": ("Mann", "Männer"), "women": ("Frau", "Frauen")}
Cells = list[tuple[int, float, str]]
Cell = tuple[float, str]


def target(run: Run) -> Path:
    """The scenario file of a start year."""
    return paths.SCENARIOS_DIR / f"vergangenheit_{run.start}.yaml"


def assumption_rows(vintage: str) -> dict[str, Cells]:
    """Quantity -> [(year, percent, cell or «»)] of a version, from the reference files."""
    frame = pd.concat([load_reference(path) for path in BSV_FILES], ignore_index=True)
    rows = frame[(frame["vintage"].astype(str) == vintage) & (frame["price_basis"] == "Prozent")]
    found: dict[str, Cells] = {}
    for quantity, lines in rows.groupby("quantity"):
        years = lines["year"].to_numpy(dtype=int)
        values = lines["value"].to_numpy(dtype=float)
        places = [_cell(str(at)) for at in lines["at"]]
        found[str(quantity)] = sorted(
            (int(year), float(value), place)
            for year, value, place in zip(years, values, places, strict=True)
        )
    return found


def _cell(at: str) -> str:
    """The cell of a location in an Excel file («Zelle M38 …»), or «» in a PDF file."""
    return at.split("Zelle ")[1].split(" ")[0] if "Zelle " in at else ""


def number(value: float) -> str:
    """A share written with at most six decimals (one ten-thousandth of a percent)."""
    text = f"{round(value, 6):.6f}".rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else text


def path_text(values: dict[int, str]) -> str:
    """``    path: {2016: …, 2017: …}`` on lines of at most :data:`WIDTH` characters."""
    items = [f"{year}: {value}" for year, value in values.items()]
    lines, current = [], "    path: {"
    for index, item in enumerate(items):
        piece = item + (", " if index < len(items) - 1 else "}")
        if len(current) + len(piece) > WIDTH:
            lines.append(current.rstrip())
            current = " " * len("    path: {")
        current += piece
    lines.append(current)
    return "\n".join(lines)


def cells(row: Cells, label: str) -> str:
    """«Zellen M38 bis R38» in an Excel file; «Zeile «Preis», Jahre 2024 bis 2028» in a PDF."""
    if not row[0][2]:
        return f"Zeile «{label}», Jahre {row[0][0]} bis {row[-1][0]}"
    return f"Zellen {row[0][2]} bis {row[-1][2]}"


def entry(
    name: str,
    value_line: str,
    sources: list[tuple[str, str]],
    rationale: str,
    assumption: bool = False,
) -> str:
    """One override of the file, with sources and a wrapped rationale."""
    lines = ["", f"  {name}:"]
    if assumption:
        lines += ["    kind: assumption", f"    set_by: {SET_BY}"]
    lines.append(value_line)
    lines.append("    sources:")
    lines += [f'      - {{id: {source}, at: "{at}"}}' for source, at in sources]
    lines.append("    rationale: >-")
    lines.append(textwrap.fill(rationale, WIDTH, initial_indent=" " * 6, subsequent_indent=" " * 6))
    return "\n".join(lines) + "\n"


def comment(text: str) -> str:
    """A comment of the file, wrapped."""
    return "\n" + textwrap.fill(text, WIDTH, initial_indent="  # ", subsequent_indent="  # ") + "\n"


def same_as_base(registry: SourceRegistry, name: str, value: float, run: Run) -> bool:
    """True if the parameter has this value in every year of the run in the base case."""
    parameter = load_parameter_set(paths.BASE_PARAMETERS_FILE, registry)[name]
    years = np.arange(run.start, run.last_year + 1)
    return bool(np.allclose(evaluate(parameter.spec_for("base"), years), value))


def price_and_wages(run: Run, registry: SourceRegistry) -> str:
    """The overrides of inflation, real wage growth and the structural factors."""
    found = assumption_rows(run.vintage)
    if "inflation" not in found or "wage_index_growth" not in found:
        raise LayoutError(f"Fassung {run.vintage}: Lohnindex oder Preis fehlt")
    prices, wages = found["inflation"], found["wage_index_growth"]
    if [year for year, *_ in prices] != [year for year, *_ in wages]:
        raise LayoutError(f"Fassung {run.vintage}: Lohnindex und Preis nennen andere Jahre")
    inflation = {year: number(value / 100) for year, value, _ in prices}
    real = {
        year: number((1 + wage / 100) / (1 + price / 100) - 1)
        for (year, price, _), (_, wage, _) in zip(prices, wages, strict=True)
    }
    price_at = f"{run.where}, {cells(prices, 'Preis')} (Preis, in Prozent)"
    wage_at = f"{run.where}, {cells(wages, 'Lohnindex')} (Lohnindex, in Prozent)"
    text = entry(
        "inflation",
        path_text(inflation),
        [(run.bsv_source, price_at)],
        f"Teuerung («Preis») der {run.version}. Der letzte Wert gilt auch für die späteren Jahre; "
        f"das Basisjahr {run.start} braucht keine Teuerung.",
    )
    text += entry(
        "real_wage_growth",
        path_text(real),
        [(run.bsv_source, wage_at), (run.bsv_source, price_at)],
        "Reales Lohnwachstum aus dem Lohnindex und der Teuerung der Fassung: (1 + Lohnindex) / "
        "(1 + Preis) − 1. Das Modell nimmt das reale Lohnwachstum als Eingabe; mit der Teuerung "
        "ergibt sich wieder der Lohnindex des BSV.",
    )
    return text + structural_factors(run, registry, found.get("structural_change"))


def structural_factors(run: Run, registry: SourceRegistry, structure: Cells | None) -> str:
    """The overrides of the structural factors of men and women."""
    source, where = run.bsv_source, run.where
    if structure is None and run.structure is not None:
        version, source, where = run.structure
        structure = assumption_rows(version)["structural_change"]
    text = ""
    for sex, (_, label) in SEXES.items():
        name = f"structural_factor_{sex}"
        if structure is None:
            text += entry(
                name,
                f"    value: {number(STRUCTURE_ASSUMPTION)}",
                [
                    (DECISION, "Entscheid V-3.9"),
                    ("bsv_fp_2016", "Blatt «AHV_gO», Zellen M37 bis R37 (Strukturwandel)"),
                    ("bsv_fp_2018", "Blatt «AHV_gO_d», Zellen M35 bis R35 (Strukturwandel)"),
                ],
                f"Die {run.version} weist keinen Strukturwandel aus. Annahme: 0,3 Prozent wie "
                f"alle Fassungen, die einen nennen ({label}).",
                assumption=True,
            )
            continue
        values = {value for _, value, _ in structure}
        if len(values) != 1:
            raise LayoutError(f"Fassung {run.vintage}: Strukturfaktor nicht in allen Jahren gleich")
        share = values.pop() / 100
        place = where if not structure[0][2] else f"{where}, {cells(structure, 'Strukturwandel')}"
        if same_as_base(registry, name, share, run):
            text += comment(
                f"{name}: Strukturfaktor des BSV ({place}) {number(share)}, in diesen "
                "Jahren gleich wie im Basisfall; eine Szenariodatei enthält nur Abweichungen."
            )
            continue
        text += entry(
            name,
            f"    value: {number(share)}",
            [(source, f"{place} (Strukturfaktor, in Prozent, in allen Jahren gleich)")],
            "Strukturfaktor des BSV für die Lohnsumme («Strukturwandel»); das BSV nennt eine Zahl, "
            f"das Modell setzt sie für Männer und Frauen gleich ({label}).",
        )
    return text


def life_expectancy(run: Run, registry: SourceRegistry) -> str:
    """The overrides of the life expectancy at birth, from the cube of the BFS vintage."""
    cube = read_px(raw_file(registry, run.bfs_source, paths.REPO_ROOT))
    text = ""
    for sex, (cube_sex, label) in SEXES.items():
        values = {}
        for year in range(run.start, run.last_year + 1):
            cell = {
                "Szenario-Variante": run.bfs_variant,
                "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
                "Geschlecht": cube_sex,
                "Alter": "0 Jahre",
                run.bfs_observation: LIFE_EXPECTANCY,
                "Jahr": str(year),
            }
            values[year] = number(float(cube.select(cell)))
        at = (
            f"Würfel px-x-0104000000_103: Szenario-Variante «{run.bfs_variant}», "
            "Staatsangehörigkeit (Kategorie) «Staatsangehörigkeit - Total», "
            f"Geschlecht «{cube_sex}», Alter «0 Jahre», {run.bfs_observation} «{LIFE_EXPECTANCY}», "
            f"Jahre «{run.start}» bis «{run.last_year}»"
        )
        text += entry(
            f"life_expectancy_at_birth_{sex}",
            path_text(values),
            [(run.bfs_source, at)],
            f"Lebenserwartung bei Geburt des Referenzszenarios des BFS-Jahrgangs {run.bfs_vintage} "
            f"({label}), wie die Bevölkerung des Laufs; auch im Startjahr der Wert des Szenarios.",
        )
    return text


ORDINANCE_PATTERNS = (
    r"Mindestbetrag der vollen Altersrente nach Artikel 34 Absatz 5 AHVG wird auf (\d+) Franken",
    r"einem Rentenindex von (\d+,\d) Punkten",
    r"a\. (\d+,\d) Punkten für die Preisentwicklung",
    r"b\. (\d+,\d) Pun",
)
"""Minimum pension (Art. 3), pension index and its components (Art. 4) of an ordinance."""


def ordinance_values(registry: SourceRegistry, year: int) -> list[float]:
    """Minimum pension, pension index, price and wage component of the ordinance of a year."""
    path = raw_file(registry, f"rentenanpassung_{year}", paths.REPO_ROOT)
    text = " ".join(" ".join(page.extract_text() for page in PdfReader(path).pages).split())
    found = []
    for pattern in ORDINANCE_PATTERNS:
        match = re.search(pattern, text)
        if match is None:
            raise LayoutError(f"{path.name}: «{pattern}» nicht gefunden")
        found.append(float(match.group(1).replace(",", ".")))
    if abs((found[2] + found[3]) / 2 - found[1]) > 0.051:
        raise LayoutError(f"{path.name}: Rentenindex ist nicht das Mittel der Teilstände")
    return found


def minimum_pension(run: Run, registry: SourceRegistry) -> str:
    """The overrides of the minimum pension and the pension index (Entscheid V-3.5)."""
    values = ordinance_values(registry, run.ordinance)
    source = f"rentenanpassung_{run.ordinance}"
    entries = (
        ("minimum_pension", "Art. 3 Abs. 1", "Mindestbetrag der vollen Altersrente"),
        ("pension_index", "Art. 4", "Rentenindex"),
        ("pension_index_price_component", "Art. 4 Bst. a", "Teilstand der Preise"),
        ("pension_index_wage_component", "Art. 4 Bst. b", "Teilstand der Löhne"),
    )
    text = ""
    for (name, article, label), value in zip(entries, values, strict=True):
        shown = f"{value:g}" if name == "minimum_pension" else f"{value:.1f}"
        text += entry(
            name,
            path_text({run.start: shown, run.last_year: shown}),
            [(source, f"{article} ({label} {shown.replace('.', ',')})")],
            f"Verordnungen, die bis Ende des Startjahres {run.start} beschlossen waren: "
            f"Verordnung {run.ordinance % 100:02d}; sie gilt im Startjahr und im Jahr danach. "
            "Danach passt die Regel des Modells an (Mischindex mit Lohn und Teuerung des Laufs; "
            "Entscheid V-3.5).",
        )
    return text + index_levels(run, registry)


ORDINANCE_LEVEL_PATTERNS = (
    r"Konsumentenpreise von (\d+,\d) Punkten \((\w+) (\d{4}) = 100\)",
    r"minallohnindexes von (\d+) Punkten",
)
"""Index levels of Art. 4 of an ordinance: consumer prices (with the basis) and nominal wages."""
MONTHS = {"Juni": 6, "September": 9, "Dezember": 12}
INDEX_BASIS = (1977, MONTHS["September"])
"""Basis of the consumer price index in Art. 51ter para. 1bis AHVV: September 1977 = 100."""
"""Months of the index bases the ordinances name."""


def ordinance_levels(registry: SourceRegistry, year: int) -> tuple[float, tuple[int, int], float]:
    """Price level, its basis (year, month) and wage level that Art. 4 of an ordinance names."""
    path = raw_file(registry, f"rentenanpassung_{year}", paths.REPO_ROOT)
    text = " ".join(" ".join(page.extract_text() for page in PdfReader(path).pages).split())
    prices = re.search(ORDINANCE_LEVEL_PATTERNS[0], text)
    wages = re.search(ORDINANCE_LEVEL_PATTERNS[1], text)
    if prices is None or wages is None or prices.group(2) not in MONTHS:
        raise LayoutError(f"{path.name}: Indexstände in Art. 4 nicht gefunden")
    basis = (int(prices.group(3)), MONTHS[prices.group(2)])
    return float(prices.group(1).replace(",", ".")), basis, float(wages.group(1))


def observed_price_level(registry: SourceRegistry, year: int, basis: tuple[int, int]) -> Cell:
    """Annual mean of the consumer price index of a year on a basis: value and cell."""
    path = raw_file(registry, "bfs_lik_indexierungstabellen", paths.REPO_ROOT)
    sheet = openpyxl.load_workbook(path, read_only=True, data_only=True)["Index_y"]
    rows = list(sheet.iter_rows(values_only=True))
    header = next(row for row in rows if str(row[0]).startswith("Datum"))
    column = next(
        index
        for index, value in enumerate(header)
        if isinstance(value, datetime) and (value.year, value.month) == basis
    )
    number = next(index for index, row in enumerate(rows) if row[0] == year)
    return float(str(rows[number][column])), f"{get_column_letter(column + 1)}{number + 1}"


def observed_wage_level(registry: SourceRegistry, year: int) -> Cell:
    """Nominal wage index (total, June 1939 = 100) of a year: value and cell."""
    path = raw_file(registry, "bfs_lohnindex_t39", paths.REPO_ROOT)
    sheet = openpyxl.load_workbook(path, read_only=True, data_only=True)["2010-2025"]
    rows = list(sheet.iter_rows(values_only=True))
    number = next(index for index, row in enumerate(rows) if str(row[0]).strip() == str(year))
    return float(str(rows[number][1])), f"B{number + 1}"


def index_levels(run: Run, registry: SourceRegistry) -> str:
    """The index levels of the last ordinance and the observed levels of the start year.

    The pension index stands at 100 points at the levels the law names (Art. 51ter para. 1bis
    AHVV); the observed levels of the start year on the same basis express them in the model's
    index (Entscheid C-4.3). The levels of the last ordinance only document its components.
    """
    price, basis, wage = ordinance_levels(registry, run.ordinance)
    observed_price, price_cell = observed_price_level(registry, run.start, INDEX_BASIS)
    observed_wage, wage_cell = observed_wage_level(registry, run.start)
    shown_basis = f"{next(k for k, v in MONTHS.items() if v == basis[1])} {basis[0]} = 100"
    source = f"rentenanpassung_{run.ordinance}"
    why = (
        f"Verordnung {run.ordinance % 100:02d}, die bis Ende des Startjahres {run.start} zuletzt "
        "beschlossen war. Der Wert belegt den Teilstand; die Anpassungen danach messen ab dem "
        "festen Stand des Gesetzes (Art. 51ter Abs. 1bis AHVV; Entscheid C-4.3)."
    )
    start_why = (
        f"Beobachteter Stand des Startjahres {run.start} auf der Indexbasis von Art. 51ter Abs. "
        "1bis AHVV; mit ihm rechnet das Modell den Stand bei 100 Punkten des Rentenindexes in "
        "seinen Index um (Startjahr = 1)."
    )

    def shown(value: float) -> str:
        """Points as the sources write them: wages whole, prices with one decimal."""
        return f"{value:g}" if value > 1000 else f"{value:.1f}"

    return (
        entry(
            "pension_index_price_level",
            path_text({run.start: shown(price), run.last_year: shown(price)}),
            [
                (
                    source,
                    f"Art. 4 Bst. a (Landesindex {shown(price).replace('.', ',')} Punkte, "
                    f"{shown_basis})",
                )
            ],
            why,
        )
        + entry(
            "pension_index_wage_level",
            path_text({run.start: shown(wage), run.last_year: shown(wage)}),
            [(source, f"Art. 4 Bst. b (Nominallohnindex {shown(wage)} Punkte, Juni 1939 = 100)")],
            why,
        )
        + entry(
            "price_index_level_start",
            f"    value: {shown(observed_price)}",
            [
                (
                    "bfs_lik_indexierungstabellen",
                    f"Blatt «Index_y», Zelle {price_cell} (Jahresdurchschnitt {run.start}, "
                    f"September 1977 = 100: {shown(observed_price).replace('.', ',')})",
                )
            ],
            start_why,
        )
        + entry(
            "wage_index_level_start",
            f"    value: {shown(observed_wage)}",
            [
                (
                    "bfs_lohnindex_t39",
                    f"Blatt «2010-2025», Zelle {wage_cell} (Nominallohnindex Total, {run.start}: "
                    f"{shown(observed_wage)})",
                )
            ],
            start_why,
        )
    )


def head(run: Run) -> str:
    """Comment, name and years of the file."""
    about = (
        f"Die Eingaben mit dem Wissen der {run.version} (letztes Ist-Jahr {run.start}): Teuerung, "
        "Lohnindex und Strukturfaktor dieser Fassung (wo sie keinen nennt, 0,3 Prozent nach "
        "Entscheid V-3.9), Lebenserwartung bei Geburt des "
        f"Referenzszenarios des BFS-Jahrgangs {run.bfs_vintage} und die Minimalrente der "
        f"Verordnungen bis Ende des Startjahres. Die Startwerte des Jahres {run.start} stehen in "
        f"rueckrechnung_{run.start}.yaml; src/ahv_model/hindcast.py setzt beides zusammen. "
        "Bevölkerung und Erwerbsquoten des BFS-Jahrgangs stehen in "
        "validation/vergangenheit_tabellen.yaml. Kein Szenario der Zukunft und nicht der Basisfall."
    )
    description = (
        f"Eingaben einer Prognose mit dem Wissen der {run.version} und des BFS-Jahrgangs "
        f"{run.bfs_vintage} für die Prüfung an der Vergangenheit; zusammen mit den Startwerten der "
        f"Rückrechnung {run.start}. Kein Szenario der Zukunft und nicht der Basisfall."
    )
    lines = [
        f"# Prüfung an der Vergangenheit, Startjahr {run.start} "
        "(Testplan validation/vergangenheit.yaml).",
        "#",
        "# Erzeugt von scripts/vergangenheit_eingaben.py aus den Originaldateien; "
        "nicht von Hand ändern.",
        "#",
        textwrap.fill(about, WIDTH, initial_indent="# ", subsequent_indent="# "),
        "",
        "schema_version: 1",
        f"id: vergangenheit_{run.start}",
        f"label: Prüfung an der Vergangenheit, Startjahr {run.start}",
        "description: >-",
        textwrap.fill(description, WIDTH, initial_indent="  ", subsequent_indent="  "),
        "based_on: base",
        "",
        f"years: {{start: {run.start}, end: {run.last_year}}}",
        "",
        "overrides:",
    ]
    return "\n".join(lines) + "\n"


def file_text(run: Run, registry: SourceRegistry) -> str:
    """The whole scenario file of a start year."""
    return (
        head(run)
        + price_and_wages(run, registry)
        + life_expectancy(run, registry)
        + minimum_pension(run, registry)
    )


def main(argv: list[str] | None = None) -> int:
    """Write or check the scenario files."""
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Eingaben der Prüfung an der Vergangenheit")
    parser.add_argument("--check", action="store_true", help="nichts schreiben, nur vergleichen")
    check = parser.parse_args(argv).check
    registry = load_sources(paths.SOURCES_FILE)
    code = 0
    for run in RUNS:
        path = target(run)
        name = path.relative_to(paths.REPO_ROOT).as_posix()
        try:
            text = file_text(run, registry)
        except (LayoutError, ValueError) as error:
            print(f"FEHLER  {name}: {error}")
            code = 1
            continue
        if not check:
            path.write_text(text, encoding="utf-8", newline="\n")
            print(f"geschrieben  {name}")
        elif path.is_file() and path.read_text(encoding="utf-8") == text:
            print(f"ok  {name} ist aktuell")
        else:
            print(f"FEHLER  {name} weicht vom Ergebnis des Skripts ab")
            code = 1
    return code


if __name__ == "__main__":
    sys.exit(main())
