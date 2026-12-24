"""Write what the model says for the charts of the platform as a small table.

Four charts of ``web/fakten/`` show no official figure but a calculation of the model: when the fund
is used up, how many points of VAT or of the contribution rate would fill the gap, and what a
measure brings. No formula stands here. The script asks the model (``ahv_model.web_export``) the
same questions as the calculator of the website and writes the answers to
``web/fakten/modell/rechnungen.csv``, in the format of the official tables, with the day of the
calculation.

One run takes a fraction of a second and all of them about half a minute, so a test calculates the
whole table again (``tests/test_plattform_grafiken_fakten.py``). Whoever changes the model runs this
script once more.

Usage (exit code 0 = ok, 1 = the table differs from the model)::

    uv run python scripts/fakten_rechnungen.py                  # calculate and write everything
    uv run python scripts/fakten_rechnungen.py --check          # only compare
"""

from __future__ import annotations

import argparse
import io
import math
import sys
from collections.abc import Iterator, Mapping
from datetime import date
from functools import cache
from pathlib import Path
from typing import Any

import pandas as pd
from ruamel.yaml import YAML

from ahv_model import paths, web_export
from ahv_model.reference import load_reference, reference_csv

TARGET = paths.REPO_ROOT / "web" / "fakten" / "modell" / "rechnungen.csv"
EXAMPLES = paths.REPO_ROOT / "web" / "examples.yaml"
SOURCE = "openahv_modell"
"""Key of the model in ``web/fakten/quellen.yaml``."""
LAST = web_export.NEED_YEAR
"""Last year of these charts, the same as that of the financing need on the website."""
STARTS = range(2028, 2041)
"""Years in which a higher rate could begin: the first realistic one to ten years after 2030."""

WHOSE = {"base": "BFS Referenz", "low": "BFS tief", "high": "BFS hoch"}
"""How the scenarios of the population are called on the website (decision L-1.1)."""

Row = dict[str, Any]


def row(quantity: str, label: str, scenario: str, year: int, value: float, unit: str) -> Row:
    """One value with the run it comes from."""
    if not math.isfinite(value):
        raise ValueError(f"{quantity} {scenario} {year}: das Modell gibt keine Zahl")
    return {
        "quantity": quantity,
        "label": label,
        "scenario": scenario,
        "year": year,
        "value": float(f"{value:.10g}"),
        "unit": unit,
        "source_id": SOURCE,
        "at": f"{label}, Szenario «{WHOSE[scenario]}»",
    }


def yearly_of(scenario: str, values: Mapping[str, Any]) -> pd.DataFrame:
    """Every year of a run with these settings of the calculator."""
    return web_export.run(web_export.resolved_settings(scenario, values)).yearly


@cache
def unchanged(scenario: str) -> pd.DataFrame:
    """The run of the law as it is, for one scenario of the population."""
    return yearly_of(scenario, {})


# --------------------------------------------------------------------------------------
# The parts of the table
# --------------------------------------------------------------------------------------

FUND = {
    "fund": "Kapital am Jahresende",
    "iv_debt": "Schuld der IV bei der AHV am Jahresende",
    "expenditure": "Ausgaben",
    "revenue_excl_capital_income": "Einnahmen ohne Ertrag des Fonds",
}
"""Column of the model -> its name. The law as it is, nothing changed."""


def fonds() -> Iterator[Row]:
    """The fund, the expenditure and the revenue of every year to come."""
    for scenario in web_export.OFFICIAL:
        yearly = unchanged(scenario).loc[:LAST].iloc[1:]  # the first year is the last observed one
        for quantity, label in FUND.items():
            for year, value in yearly[quantity].items():
                yield row(quantity, label, scenario, int(str(year)), float(value), "Mio. CHF")


NEED = {
    "vat_points": "Nötige Prozentpunkte Mehrwertsteuer",
    "contribution_points": "Nötige Prozentpunkte Lohnbeitrag",
}


def bedarf() -> Iterator[Row]:
    """The points needed for every scenario and every year in which a higher rate could begin."""
    for scenario in web_export.OFFICIAL:
        for start in STARTS:
            need = web_export.financing_need(
                scenario, {}, unchanged(scenario), start=start, year=LAST
            )
            for quantity, label in NEED.items():
                if need[quantity] is None:
                    raise ValueError(f"{label}, ab {start}, {scenario}: keine Antwort")
                yield row(quantity, label, scenario, start, need[quantity], "Prozentpunkte")


def measures() -> dict[str, tuple[str, Mapping[str, Any]]]:
    """Each measure with its name and its settings, those of the sliders of the website."""
    now = web_export.resolved_settings(web_export.BASE, {}).values
    start = web_export.REFORM_START

    def more(amount: float, *names: str) -> dict[str, Any]:
        return {
            name: {"reform": {"value": round(float(now[name][-1]) + amount, 6), "start": start}}
            for name in names
        }

    examples = YAML(typ="safe").load(EXAMPLES.read_text(encoding="utf-8"))["examples"]
    older = next(one for one in examples if one["id"] == "referenzalter_66")
    return {
        "vat_point": ("Mehrwertsteuer plus 1 Prozentpunkt", more(1, web_export.NEED_VAT)),
        "contribution_point": (
            "Lohnbeitrag plus 1 Prozentpunkt",
            more(0.005, *web_export.NEED_CONTRIBUTIONS),
        ),
        "reference_age_66": ("Referenzalter 66", older["values"]),
        "federal_point": (
            "Bundesbeitrag plus 1 Prozentpunkt der Ausgaben",
            more(0.01, "federal_contribution_rate"),
        ),
    }


def massnahmen() -> Iterator[Row]:
    """What each measure alone adds to the result of the AHV, in prices of 2025."""
    column = "pay_as_you_go_result_2025_prices"
    before = unchanged(web_export.BASE)[column]
    for quantity, (label, values) in measures().items():
        gain = yearly_of(web_export.BASE, values)[column] - before
        for year, value in gain.loc[web_export.REFORM_START : LAST].items():
            unit = "Mio. CHF, Preise 2025"
            yield row(quantity, label, web_export.BASE, int(str(year)), float(value), unit)


# --------------------------------------------------------------------------------------
# Command
# --------------------------------------------------------------------------------------


def table(rows: list[Row], day: date) -> str:
    """The text of the table; every value carries the day of the calculation."""
    frame = pd.DataFrame(rows).assign(computed=day.isoformat())
    return reference_csv(frame, ("computed",))


def differences(rows: list[Row], path: Path = TARGET) -> list[str]:
    """Values of the model that stand differently in the table, or not at all."""
    if not path.is_file():
        return [f"{path.name} fehlt"]
    stored = {
        (one["quantity"], one["scenario"], one["year"]): one["value"]
        for one in load_reference(path).to_dict("records")
    }
    keys = {(one["quantity"], one["scenario"], one["year"]) for one in rows}
    problems = [f"{' '.join(map(str, key))}: steht zu viel da" for key in stored if key not in keys]
    for one in rows:
        key = (one["quantity"], one["scenario"], one["year"])
        if key not in stored or not math.isclose(stored[key], one["value"], rel_tol=1e-6):
            problems.append(f"{' '.join(map(str, key))}: {stored.get(key)} statt {one['value']}")
    return problems


def main(argv: list[str] | None = None) -> int:
    """Write the table or compare it with the model."""
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument("--check", action="store_true", help="nichts schreiben, nur vergleichen")
    arguments = parser.parse_args(argv)
    rows = [*fonds(), *bedarf(), *massnahmen()]
    if not arguments.check:
        TARGET.write_text(table(rows, date.today()), encoding="utf-8", newline="\n")
        print(f"geschrieben  {TARGET.name} ({len(rows)} Werte)")
        return 0
    problems = differences(rows)
    for problem in problems[:10]:
        print(f"FEHLER  {problem}")
    print(f"{'FEHLER' if problems else 'ok'}  {len(rows)} Werte, {len(problems)} anders")
    return int(bool(problems))


if __name__ == "__main__":
    sys.exit(main())
