"""Write the key results that the decisions cite: ``docs/entscheidungen/kernzahlen.md``.

A number in the field «Wirkung» of a decision comes from a run that anyone can repeat. This
script runs the base case, the scenarios Tief and Hoch and every additional parameter set in
``parameters/scenarios/`` (without the inputs of the back calculation and of the test against
the past, whose results stand in the chapter «Validierung») and writes one page with the key
results. A test runs the script again and compares the page.

Usage::

    uv run python scripts/kernzahlen_entscheide.py           # write the page
    uv run python scripts/kernzahlen_entscheide.py --check   # exit code 1 if the page is stale
"""

from __future__ import annotations

import argparse
import sys

import pandas as pd

from ahv_model import paths
from ahv_model.docs_build import format_number
from ahv_model.model import run
from ahv_model.parameters import load_parameter_set, load_scenario, resolve
from ahv_model.sources import load_sources
from ahv_model.tables import load_tables

PAGE = paths.REPO_ROOT / "docs" / "entscheidungen" / "kernzahlen.md"
SKIPPED_PREFIXES = ("rueckrechnung_", "vergangenheit_", "ausgaben_")
"""Scenario files not shown here: those that start in another base year (their results stand in
«Validierung») and the alternatives of the expenditure (their table stands in «Leistungen»)."""

YEARS = (2025, 2030, 2035, 2040, 2050, 2070, 2100, 2130)
SCENARIO_YEARS = (2030, 2040, 2050, 2070, 2100, 2130)
OFFICIAL = {"base": "Basis", "low": "Tief", "high": "Hoch"}

QUANTITIES = {
    "fund": ("Fonds, Mio. Franken", 0),
    "fund_2025_prices": ("Fonds zu Preisen von 2025, Mio. Franken", 0),
    "fund_ratio": ("Fonds in % der Ausgaben", 1),
    "pay_as_you_go_result": ("Umlageergebnis, Mio. Franken", 0),
    "expenditure": ("Ausgaben, Mio. Franken", 0),
    "revenue_excl_capital_income": ("Einnahmen ohne Kapitalertrag, Mio. Franken", 0),
    "contributions": ("Beiträge, Mio. Franken", 0),
    "minimum_pension": ("Minimalrente, Franken im Monat", 0),
}
"""Columns of the yearly results on the page: label and decimals."""

SCENARIO_QUANTITIES = ("fund", "fund_ratio", "pay_as_you_go_result", "expenditure")

INTRO = """\
# Kernzahlen der Läufe

Erzeugt von `uv run python scripts/kernzahlen_entscheide.py`. Nicht von Hand ändern; ein
Test rechnet die Läufe neu und vergleicht diese Seite. Die Entscheide nennen ihre Zahlen mit
einem Verweis auf diese Seite. Zum [Entscheidkatalog](README.md); Begriffe:
[Begriffe und Abkürzungen](README.md#begriffe).

Beträge nominal in Millionen Franken, wenn nicht anders angegeben. «Fonds» ist der AHV-Fonds, wie
ihn die Finanzperspektiven des BSV ausweisen (mit der Schuld der IV). Die Werte nach 2040 zeigen die
geltende Ordnung ohne Reformen; das Modell verfehlt beim Fonds die Prüfschwelle gegen das BSV
(Kapitel «Validierung»)."""
"""Head of the page (the lines are part of the page, not of the code)."""

SCENARIO_INTRO = """\
Je Datei die Werte und die Differenz zum Ausgangsszenario. Die Rückrechnung und die Prüfung an der
Vergangenheit stehen im Kapitel «Validierung»."""


def yearly_results() -> tuple[dict[str, pd.DataFrame], dict[str, tuple[str, str, pd.DataFrame]]]:
    """Yearly results of the official scenarios and of each additional parameter set.

    Returns
    -------
    tuple[dict[str, pd.DataFrame], dict[str, tuple[str, str, pd.DataFrame]]]
        The results of ``base``, ``low`` and ``high``, and per scenario file its label, its
        starting scenario and its results.
    """
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    tables = load_tables(parameter_set, sources, paths.REPO_ROOT)
    official = {name: run(resolve(parameter_set, name, tables)).yearly for name in OFFICIAL}
    others: dict[str, tuple[str, str, pd.DataFrame]] = {}
    for path in sorted(paths.SCENARIOS_DIR.glob("*.yaml")):
        if path.name.startswith(SKIPPED_PREFIXES):
            continue
        scenario = load_scenario(path, parameter_set, sources)
        result = run(resolve(parameter_set, scenario, tables)).yearly
        others[path.stem] = (scenario.label, scenario.based_on, result)
    return official, others


def official_table(official: dict[str, pd.DataFrame]) -> list[str]:
    """Markdown table: each key quantity in Basis, Tief and Hoch, by year."""
    lines = [
        "| Grösse | Szenario | " + " | ".join(str(year) for year in YEARS) + " |",
        "|---|---|" + "---:|" * len(YEARS),
    ]
    for column, (label, decimals) in QUANTITIES.items():
        for name, scenario_label in OFFICIAL.items():
            values = official[name].loc[list(YEARS), column]
            cells = " | ".join(format_number(float(v), decimals) for v in values)
            lines.append(f"| {label} | {scenario_label} | {cells} |")
    return lines


def scenario_section(
    stem: str, label: str, based_on: str, result: pd.DataFrame, start: pd.DataFrame
) -> list[str]:
    """Heading and table of one scenario file: values and differences to its starting scenario."""
    lines = [
        f"### {stem}",
        "",
        f"{label}. Datei `parameters/scenarios/{stem}.yaml`, "
        f"Ausgangsszenario «{OFFICIAL[based_on]}».",
        "",
        "| Grösse | " + " | ".join(str(year) for year in SCENARIO_YEARS) + " |",
        "|---|" + "---:|" * len(SCENARIO_YEARS),
    ]
    years = list(SCENARIO_YEARS)
    for column in SCENARIO_QUANTITIES:
        quantity, decimals = QUANTITIES[column]
        values = result.loc[years, column]
        differences = values - start.loc[years, column]
        cells = " | ".join(format_number(float(v), decimals) for v in values)
        lines.append(f"| {quantity} | {cells} |")
        lines.append(
            f"| Differenz zu «{OFFICIAL[based_on]}» | "
            + " | ".join(format_number(float(d), decimals) for d in differences)
            + " |"
        )
    lines.append("")
    return lines


def page() -> str:
    """The whole page as Markdown."""
    official, others = yearly_results()
    lines = [
        *INTRO.splitlines(),
        "",
        "## Basisfall und die Szenarien Tief und Hoch",
        "",
        *official_table(official),
        "",
        "## Zusätzliche Parametersätze",
        "",
        *SCENARIO_INTRO.splitlines(),
        "",
    ]
    for stem, (label, based_on, result) in others.items():
        lines.extend(scenario_section(stem, label, based_on, result, official[based_on]))
    return "\n".join(lines).rstrip() + "\n"


def main(argv: list[str] | None = None) -> int:
    """Write the page, or with ``--check`` report whether it is up to date."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true", help="nur prüfen, nichts schreiben")
    args = parser.parse_args(argv)
    content = page()
    if args.check:
        current = PAGE.read_text(encoding="utf-8") if PAGE.is_file() else ""
        if current != content:
            print(f"{PAGE.relative_to(paths.REPO_ROOT)} ist veraltet: Skript neu ausführen.")
            return 1
        return 0
    PAGE.write_text(content, encoding="utf-8", newline="\n")
    print(f"geschrieben: {PAGE.relative_to(paths.REPO_ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
