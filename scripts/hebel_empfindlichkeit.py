"""Sensitivity of the reform levers «Kapital pro Geburt» and «Solidaritätsfonds für EL».

Runs the base scenario with the levers on (30 000 and 5 000 francs per birth from 2030, prices of
the start year) for a real return of 2, 3 and 4 percent, financed by the federal budget or by the
AHV fund, and writes the table to ``docs/hebel-empfindlichkeit.md``. The numbers of the
decisions D-5.1 to D-6.4 and of the pull request come from this table.

Usage: ``uv run python scripts/hebel_empfindlichkeit.py``
"""

from __future__ import annotations

import dataclasses

import numpy as np

from ahv_model import paths
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters

OUTPUT = paths.REPO_ROOT / "docs" / "hebel-empfindlichkeit.md"
RETURN_DIFFERENCES = (0.0, 0.01, 0.02)
"""Difference to the real return of the AHV fund (2 percent): 2, 3 and 4 percent."""


def with_values(parameters: ResolvedParameters, **changes: float) -> ResolvedParameters:
    """The parameters with some values set in every year, as a slider does."""
    values = dict(parameters.values)
    for name, value in changes.items():
        values[name] = np.full(len(parameters.years), float(value))
    return dataclasses.replace(parameters, values=values)


def billions(value: float, prices: float) -> str:
    """Million francs at current prices as billion francs at prices of 2025, one decimal."""
    return f"{value / prices / 1000.0:,.1f}".replace(",", "’").replace(".", ",")


def percent(value: float) -> str:
    """A fund ratio in percent with one decimal."""
    return f"{value:,.1f}".replace(",", "’").replace(".", ",").replace("-", "−")


def capital_rows(base: ResolvedParameters) -> list[str]:
    """One row per return and way of financing for the lever «Kapital pro Geburt»."""
    reference = run(base).yearly
    rows = [
        f"| ohne Hebel | – | – | {percent(reference.loc[2070, 'fund_ratio'])} | "
        f"{percent(reference.loc[2100, 'fund_ratio'])} | 0,0 | 0,0 |"
    ]
    for difference in RETURN_DIFFERENCES:
        for from_ahv in (0.0, 1.0):
            yearly = run(
                with_values(
                    base,
                    birth_capital_amount=30000.0,
                    birth_capital_financed_by_ahv=from_ahv,
                    birth_capital_return_difference=difference,
                )
            ).yearly
            prices = float(yearly.loc[2100, "price_index"])
            rows.append(
                f"| {2 + round(difference * 100)} % | {'AHV-Fonds' if from_ahv else 'Bund'} | "
                f"{billions(yearly.loc[2100, 'birth_capital_fund'], prices)} | "
                f"{percent(yearly.loc[2070, 'fund_ratio'])} | "
                f"{percent(yearly.loc[2100, 'fund_ratio'])} | "
                f"{billions(yearly.loc[2100, 'birth_capital_relief'], prices)} | "
                f"{billions(yearly.loc[2100, 'birth_capital_payments'], prices)} |"
            )
    return rows


def both_rows(base: ResolvedParameters) -> list[str]:
    """One row per return and way of financing with both levers on."""
    rows = []
    for difference in RETURN_DIFFERENCES:
        for from_ahv in (0.0, 1.0):
            yearly = run(
                with_values(
                    base,
                    birth_capital_amount=30000.0,
                    birth_capital_financed_by_ahv=from_ahv,
                    birth_capital_return_difference=difference,
                    solidarity_fund_amount=5000.0,
                    solidarity_fund_financed_by_ahv=from_ahv,
                    solidarity_fund_return_difference=difference,
                )
            ).yearly
            prices = float(yearly.loc[2100, "price_index"])
            empty = yearly[(yearly.index >= 2095) & (yearly["solidarity_fund_covered"] < 1 - 1e-9)]
            empty_year = str(int(empty.index[0])) if len(empty) else "nach 2130"
            rows.append(
                f"| {2 + round(difference * 100)} % | {'AHV-Fonds' if from_ahv else 'Bund'} | "
                f"{empty_year} | {percent(yearly.loc[2070, 'fund_ratio'])} | "
                f"{percent(yearly.loc[2100, 'fund_ratio'])} | "
                f"{billions(yearly.loc[2100, 'birth_capital_relief'], prices)} | "
                f"{percent(100 * yearly.loc[2100, 'solidarity_fund_covered'])} |"
            )
    return rows


def main() -> None:
    """Write the table."""
    base = load_inputs("base")
    header = (
        "| Reale Rendite | Finanzierung | Vermögen 2100 (Mrd. Fr.) | AHV-Fonds 2070 (%) | "
        "AHV-Fonds 2100 (%) | Entlastung der AHV 2100 (Mrd. Fr.) | Einlagen 2100 (Mrd. Fr.) |\n"
        "|---|---|---|---|---|---|---|"
    )
    text = "\n".join(
        [
            "# Empfindlichkeit der Reformhebel",
            "",
            "Erzeugt von `scripts/hebel_empfindlichkeit.py`; Basisszenario, Hebel ab 2030, "
            "Beträge zu Preisen von 2025 (Mrd. Franken), «AHV-Fonds» in Prozent einer "
            "Jahresausgabe.",
            "",
            "## Kapital pro Geburt (30 000 Franken pro Geburt, Wert von 2030)",
            "",
            header,
            *capital_rows(base),
            "",
            "## Beide Hebel (30 000 und 5 000 Franken pro Geburt ab 2030, EL ab 2095)",
            "",
            "Rendite und Finanzierung gelten für beide Hebel. «Solidaritätsfonds leer im Jahr»: "
            "erstes Jahr, in "
            "dem der Solidaritätsfonds die Ergänzungsleistungen zur AHV nicht mehr ganz zahlt. "
            "Deckungsgrad: Anteil der EL zur AHV 2100, den der Fonds zahlt.",
            "",
            "| Reale Rendite | Finanzierung | Solidaritätsfonds leer im Jahr | "
            "AHV-Fonds 2070 (%) | AHV-Fonds 2100 (%) | Entlastung der AHV 2100 (Mrd. Fr.) | "
            "Deckungsgrad der EL 2100 (%) |\n"
            "|---|---|---|---|---|---|---|",
            *both_rows(base),
            "",
        ]
    )
    OUTPUT.write_text(text, encoding="utf-8")
    print(f"{OUTPUT} geschrieben")


if __name__ == "__main__":
    main()
