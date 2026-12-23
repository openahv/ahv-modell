"""How the key results of a pull request differ from those of the main branch (``ahv compare``).

The CI writes the key results of both checkouts with ``scripts/key_results.py`` and calls
``uv run ahv compare MAIN.csv PR.csv``; the table goes into the summary of the run (Entscheid
G-4.5 (Verschiebung der Ergebnisse in jedem Pull Request)). The token of the CI only reads: there
is no comment in the pull request and no threshold.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

import pandas as pd

from ahv_model.formatting import format_number, format_percent
from ahv_model.texts import text

if TYPE_CHECKING:
    from pathlib import Path

COLUMNS = ("scenario", "quantity", "year", "value")
"""Columns of a file of key results (``scripts/key_results.py``)."""

LABELS = {
    "population_total": text("compare_population_total"),
    "population_65_plus": text("compare_population_65_plus"),
    "contributions": text("compare_contributions"),
    "expenditure": text("compare_expenditure"),
    "revenue_excl_capital_income": text("compare_revenue_excl_capital_income"),
    "pay_as_you_go_result": text("compare_pay_as_you_go_result"),
    "fund": text("compare_fund"),
    "fund_ratio": text("key_fund_ratio"),
}
"""Label of each key quantity (column of the yearly results) in the table."""

SCENARIO_LABELS = {
    "base": text("scenario_short_base"),
    "low": text("scenario_short_low"),
    "high": text("scenario_short_high"),
}
"""Label of each official scenario in the table."""


def read_key_results(path: Path) -> pd.DataFrame:
    """Read a file of key results and check that it has the columns of :data:`COLUMNS`.

    Parameters
    ----------
    path : pathlib.Path
        CSV file written by ``scripts/key_results.py``.

    Returns
    -------
    pandas.DataFrame
        The key results, one row per scenario, quantity and year.

    Raises
    ------
    OSError
        If the file cannot be read.
    ValueError
        If it is not a CSV file or lacks one of the columns.
    """
    results = pd.read_csv(path)
    missing = [column for column in COLUMNS if column not in results.columns]
    if missing:
        raise ValueError(text("compare_columns_missing", file=path, columns=", ".join(missing)))
    return results


def compare_results(before: pd.DataFrame, after: pd.DataFrame) -> pd.DataFrame:
    """Join the key results of the main branch and of a pull request, value by value.

    Parameters
    ----------
    before : pandas.DataFrame
        Key results of the main branch: ``scenario``, ``quantity``, ``year``, ``value``.
    after : pandas.DataFrame
        Key results of the pull request, in the same form.

    Returns
    -------
    pandas.DataFrame
        One row per scenario, quantity and year: ``main``, ``pull_request``, ``difference``
        (pull request minus main, in the unit of the quantity) and ``relative`` (difference
        divided by the absolute value of main). A quantity that only one side has keeps an empty
        value on the other side.
    """
    keys = ["scenario", "quantity", "year"]
    joined = before.merge(after, on=keys, how="outer", suffixes=("_main", "_pr"))
    joined = joined.rename(columns={"value_main": "main", "value_pr": "pull_request"})
    joined["difference"] = joined["pull_request"] - joined["main"]
    joined["relative"] = joined["difference"] / joined["main"].abs()
    return joined


def markdown(comparison: pd.DataFrame) -> str:
    """The comparison as a Markdown table for the summary of the CI run.

    Parameters
    ----------
    comparison : pandas.DataFrame
        The result of :func:`compare_results`.

    Returns
    -------
    str
        A heading, the number of values that moved among those of both sides, the number of
        values that only one side has with their quantities, and the table: values of one side
        first, then those that moved.
    """
    one_side = comparison["main"].isna() != comparison["pull_request"].isna()
    changed = comparison["difference"].abs() > 0
    ordered = pd.concat(
        [comparison[one_side], comparison[changed], comparison[~one_side & ~changed]]
    )
    lines = [
        "## " + text("compare_title"),
        "",
        text("compare_changed", changed=int(changed.sum()), total=int((~one_side).sum())),
    ]
    if one_side.any():
        quantities = dict.fromkeys(str(name) for name in comparison.loc[one_side, "quantity"])
        names = [LABELS.get(name, name) for name in quantities]
        count = int(one_side.sum())
        lines += ["", text("compare_one_side", count=count, quantities=", ".join(names))]
    lines += [
        "",
        text("compare_header"),
        "|---|---|---:|---:|---:|---:|---:|",
    ]
    for _, row in ordered.iterrows():
        lines.append(
            f"| {SCENARIO_LABELS.get(row['scenario'], row['scenario'])} "
            f"| {LABELS.get(row['quantity'], row['quantity'])} | {row['year']} "
            f"| {format_number(row['main'], 1)} | {format_number(row['pull_request'], 1)} "
            f"| {format_number(row['difference'], 1)} | {_relative(row['relative'])} |"
        )
    return "\n".join(lines) + "\n"


def _relative(share: float) -> str:
    """A relative change as a signed percentage with three decimals; ``–`` without a value."""
    return "–" if pd.isna(share) else format_percent(share, 3)
