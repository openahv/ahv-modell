"""Write the key results of one checkout of the model to a CSV file (comparison with main).

The CI runs this script with the environment of ``main`` and with that of the pull request and
then compares the two files with ``uv run ahv compare`` (Entscheid G-4.5 (Verschiebung der
Ergebnisse in jedem Pull Request)). It uses only ``load_inputs`` and ``run``, which every
version of the model has, and skips columns that a version does not compute yet.

Usage: ``uv run python scripts/key_results.py OUT.csv``
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd

from ahv_model.model import load_inputs, run

SCENARIOS = ("base", "low", "high")
"""Scenarios of the comparison."""

QUANTITIES = (
    "population_total",
    "population_65_plus",
    "contributions",
    "expenditure",
    "revenue_excl_capital_income",
    "pay_as_you_go_result",
    "fund",
    "fund_ratio",
)
"""Columns of the yearly table that are compared."""

YEARS = (2030, 2035, 2040, 2070, 2100, 2130)
"""Years of the comparison with the BSV and of the long term; ``ahv compare`` adds the note of
Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040) to the years after the comparison."""


def key_results() -> pd.DataFrame:
    """The key results of this checkout.

    Returns
    -------
    pandas.DataFrame
        One row per scenario, quantity and year, with the columns ``scenario``, ``quantity``,
        ``year`` and ``value`` (persons, or million francs, or percent of the expenditure, as the
        quantity says). A quantity that the model does not compute is left out.
    """
    rows = []
    for scenario in SCENARIOS:
        yearly = run(load_inputs(scenario)).yearly
        for quantity in QUANTITIES:
            if quantity not in yearly.columns:
                continue
            for year in YEARS:
                rows.append((scenario, quantity, year, float(yearly[quantity].astype(float)[year])))
    return pd.DataFrame(rows, columns=["scenario", "quantity", "year", "value"])


if __name__ == "__main__":
    key_results().to_csv(Path(sys.argv[1]), index=False)
