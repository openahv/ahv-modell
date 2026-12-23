"""Bandwidth of earlier forecasts: how far past forecasts were off (decision V-5.1).

The band is read from the pairs «forecast against the value that occurred» that the repository
already holds: the model's forecasts with the knowledge of then and the financial perspectives of
the BSV, both from the test against the past (:mod:`ahv_model.hindcast`, test b). For every
quantity and every horizon (years after the start year) it takes the largest absolute error of
these pairs. It is **not** a probability: it says how far earlier forecasts were off, nothing
about how likely a deviation is (decision V-5.1).

Nothing here changes a value of the model. The band is derived from the errors of test b and
written to ``validation/prognosen/bandbreite.csv`` by ``scripts/bandbreite.py``.
"""

from __future__ import annotations

import pandas as pd

from ahv_model import paths

BAND_FILE = paths.REPO_ROOT / "validation" / "prognosen" / "bandbreite.csv"
"""The band, written by ``scripts/bandbreite.py``."""

MIN_START_YEARS = 2
"""A horizon gets a band only if at least this many start years have pairs for it: with one start
year the band would be one single course of events."""

# quantity of the website -> (quantity of test b, price basis of the errors, kind of the band)
#   points          error in percentage points of the expenditure (fund in percent, result share)
#   of_expenditure  error as a share of the expenditure of the same year (fund, result in francs)
#   of_value        error as a share of the value itself (expenditure, revenue)
BAND_QUANTITIES: dict[str, tuple[str, str, str]] = {
    "fund_ratio": ("fund", "current", "points"),
    "pay_as_you_go_share": ("pay_as_you_go_result", "current", "points"),
    "fund": ("fund", "current", "of_expenditure"),
    "fund_2025_prices": ("fund", "vintage", "of_expenditure"),
    "pay_as_you_go_result": ("pay_as_you_go_result", "current", "of_expenditure"),
    "pay_as_you_go_result_2025_prices": ("pay_as_you_go_result", "vintage", "of_expenditure"),
    "expenditure": ("expenditure", "current", "of_value"),
    "expenditure_2025_prices": ("expenditure", "vintage", "of_value"),
    "revenue_excl_capital_income": ("revenue_excl_capital_income", "current", "of_value"),
    "revenue_excl_capital_income_2025_prices": (
        "revenue_excl_capital_income",
        "vintage",
        "of_value",
    ),
}
"""The quantities that get a band, and which errors of test b they take."""

COLUMNS = [
    "quantity",
    "price_basis",
    "horizon",
    "pairs",
    "start_years",
    "too_low",
    "largest",
    "band",
]


def pairs_of_test_b(errors: pd.DataFrame) -> pd.DataFrame:
    """The pairs the band is made of: model and BSV, each with the law and knowledge of then.

    Parameters
    ----------
    errors : pandas.DataFrame
        The errors of test b (:func:`ahv_model.hindcast.errors_of_test_b`).

    Returns
    -------
    pandas.DataFrame
        The rows with ``law == "then"`` (the BSV rows are always ``then``).
    """
    return errors[errors["law"] == "then"]


def bandwidth_table(errors: pd.DataFrame) -> pd.DataFrame:
    """Largest earlier error by quantity and horizon, and the band built from it.

    ``largest`` is the largest absolute error of the pairs at the horizon (a share of the actual
    value or of the actual expenditure, :func:`ahv_model.hindcast.errors`). ``band`` is the largest
    ``largest`` up to this horizon, so the band never narrows with the horizon: a longer horizon
    has no smaller error than a shorter one that was seen. ``too_low`` counts the pairs whose
    forecast lay below what occurred: the band is drawn to both sides, but the errors were not
    evenly spread (decision V-5.1). Horizons with fewer than
    :data:`MIN_START_YEARS` start years get no row: there is no experience with such forecasts.

    Parameters
    ----------
    errors : pandas.DataFrame
        The errors of test b (:func:`ahv_model.hindcast.errors_of_test_b`).

    Returns
    -------
    pandas.DataFrame
        The :data:`COLUMNS`, one row per quantity of test b, price basis and horizon.
    """
    pairs = pairs_of_test_b(errors)
    needed = {(quantity, basis) for quantity, basis, _ in BAND_QUANTITIES.values()}
    rows = []
    for quantity, basis in sorted(needed):
        chosen = pairs[(pairs["quantity"] == quantity) & (pairs["price_basis"] == basis)]
        grouped = chosen.groupby("horizon")
        summary = pd.DataFrame(
            {
                "pairs": grouped.size(),
                "start_years": grouped["start_year"].nunique(),
                "too_low": grouped["error"].apply(lambda errors_: int((errors_ < 0).sum())),
                "largest": grouped["error"].apply(lambda errors_: float(errors_.abs().max())),
            }
        ).sort_index()
        summary = summary[summary["start_years"] >= MIN_START_YEARS]
        summary["band"] = summary["largest"].cummax()
        columns = [summary.index.to_numpy().tolist()] + [
            summary[name].to_numpy().tolist()
            for name in ("pairs", "start_years", "too_low", "largest", "band")
        ]
        for horizon, pair_count, start_years, too_low, largest, band in zip(*columns, strict=True):
            rows.append(
                {
                    "quantity": quantity,
                    "price_basis": basis,
                    "horizon": int(horizon),
                    "pairs": int(pair_count),
                    "start_years": int(start_years),
                    "too_low": int(too_low),
                    "largest": float(largest),
                    "band": float(band),
                }
            )
    return pd.DataFrame(rows, columns=COLUMNS)


def to_csv(table: pd.DataFrame) -> str:
    """The table as CSV text with LF line ends and 10 significant digits (same on every system)."""
    return table.to_csv(index=False, lineterminator="\n", float_format="%.10g")


def read_band() -> pd.DataFrame:
    """The band as written to :data:`BAND_FILE`."""
    return pd.read_csv(BAND_FILE)


def band_for_site(table: pd.DataFrame, base_year: int) -> dict:
    """The band of every quantity of the website, as the website reads it.

    Parameters
    ----------
    table : pandas.DataFrame
        The band (:func:`read_band`).
    base_year : int
        The start year of the website's runs; horizon 1 is the year after it.

    Returns
    -------
    dict
        ``base_year``, ``last_horizon`` (the longest horizon with a band for every quantity),
        ``min_start_years``, and ``quantities``: for every quantity of :data:`BAND_QUANTITIES` its
        ``kind``, ``half`` (half width per horizon 1, 2, …: percentage points for ``points``,
        a share otherwise), ``pairs`` (number of pairs per horizon) and ``too_low`` (how many of
        them forecast less than occurred).
    """
    quantities = {}
    for column, (quantity, basis, kind) in BAND_QUANTITIES.items():
        rows = table[(table["quantity"] == quantity) & (table["price_basis"] == basis)]
        rows = rows.sort_values("horizon")
        scale = 100.0 if kind == "points" else 1.0
        quantities[column] = {
            "kind": kind,
            "half": [float(value) * scale for value in rows["band"]],
            "pairs": [int(value) for value in rows["pairs"]],
            "too_low": [int(value) for value in rows["too_low"]],
        }
    return {
        "base_year": base_year,
        "last_horizon": min(len(entry["half"]) for entry in quantities.values()),
        "min_start_years": MIN_START_YEARS,
        "quantities": quantities,
    }
