"""Formats of numbers and cells in the report, the command line and the variables of the text.

Numbers follow the Swiss German conventions of the documentation: thousands separator ’,
decimal comma, minus sign − (U+2212). The numbers that the chapters of the
method report quote in their text stand in ``docs/_variables.yml``, one block per group, written
with :func:`variables_block`; nothing is typed by hand (Entscheid G-4.6 (Jede Zahl aus einem
Lauf)).
"""

from __future__ import annotations

import math
from collections.abc import Iterable
from typing import TYPE_CHECKING

from ahv_model.texts import text

if TYPE_CHECKING:
    from ahv_model.parameters import ValueSpec


def format_number(value: float, decimals: int = 0) -> str:
    """A number in the Swiss German format, e.g. ``1’234,5`` or ``−0,25``.

    Parameters
    ----------
    value : float
        The number, in any unit; ``NaN`` means no value.
    decimals : int, optional
        Digits after the decimal comma, by default 0.

    Returns
    -------
    str
        The number with ’ between thousands and a decimal comma; ``–`` for ``NaN``. A value that
        rounds to zero has no minus sign, so a rounding rest never shows as «−0,00».
    """
    if math.isnan(value):
        return "–"
    text = f"{abs(value):,.{decimals}f}".replace(",", "’").replace(".", ",")
    return f"−{text}" if round(value, decimals) < 0 else text


def format_signed(value: float, decimals: int = 0) -> str:
    """A number as :func:`format_number`, with ``+`` before a positive value.

    Parameters
    ----------
    value : float
        The number, usually a difference.
    decimals : int, optional
        Digits after the decimal comma, by default 0.

    Returns
    -------
    str
        For example ``+12,5`` or ``−3``; a value that rounds to zero has no sign.
    """
    rounded = round(value, decimals) + 0.0  # + 0.0 turns −0.0 into 0.0
    sign = "+" if rounded > 0 else ""
    return sign + format_number(rounded, decimals)


def format_percent(share: float, decimals: int = 2) -> str:
    """A share as a signed percentage, e.g. ``+0,15 %``.

    Parameters
    ----------
    share : float
        The share as a decimal fraction (0.0015 = 0.15 percent).
    decimals : int, optional
        Digits after the decimal comma of the percentage, by default 2.

    Returns
    -------
    str
        The percentage with ``+`` before a positive value and the unit «%».
    """
    percent = round(share * 100, decimals) + 0.0  # + 0.0 turns −0.0 into 0.0
    sign = "+" if percent > 0 else ""
    return f"{sign}{format_number(percent, decimals)} %"


def format_plain(value: float) -> str:
    """A parameter value as written in its YAML file, with a decimal comma.

    Parameters
    ----------
    value : float
        The value, in the unit of its parameter; ``NaN`` means no value.

    Returns
    -------
    str
        Up to twelve significant digits without thousands separator, e.g. ``0,0125``; ``–`` for
        ``NaN``.
    """
    if math.isnan(value):
        return "–"
    return f"{value:.12g}".replace(".", ",")


def format_spec(spec: ValueSpec) -> str:
    """A constant or a time path of a parameter for a table cell.

    Parameters
    ----------
    spec : float or dict of int to float
        The value, or the support years with their values.

    Returns
    -------
    str
        The value as :func:`format_plain`, or the support years in order, e.g.
        ``2026: 0,03 → 2050: 0,025``.
    """
    if isinstance(spec, dict):
        return " → ".join(f"{year}: {format_plain(spec[year])}" for year in sorted(spec))
    return format_plain(spec)


def escape_cell(content: str) -> str:
    r"""A text for one cell of a Markdown table: on one line, with ``|`` escaped.

    Parameters
    ----------
    content : str
        Any text, possibly over several lines.

    Returns
    -------
    str
        The words joined by single spaces, every ``|`` written as ``\|``.
    """
    return " ".join(content.split()).replace("|", "\\|")


def year_ranges(years: Iterable[int]) -> str:
    """Years for running text, neighbours joined, e.g. ``2022, 2024 und 2026 bis 2028``.

    Parameters
    ----------
    years : iterable of int
        Calendar years in any order.

    Returns
    -------
    str
        The years in order; ``–`` if there is none.
    """
    runs: list[list[int]] = []
    for year in sorted(set(years)):
        if runs and year == runs[-1][-1] + 1:
            runs[-1].append(year)
        else:
            runs.append([year])
    parts = [
        str(run[0]) if len(run) == 1 else text("years_from_to", first=run[0], last=run[-1])
        for run in runs
    ]
    if len(parts) < 2:
        return "".join(parts) or "–"
    return ", ".join(parts[:-1]) + f" {text('hindcast_and')} {parts[-1]}"


def variables_block(name: str, values: dict[str, str]) -> str:
    """One group of numbers for the text as a block of ``docs/_variables.yml``.

    The chapters quote a value with ``{{< var name.key >}}``. Each value is already formatted and
    stands in quotes, so that YAML keeps it as text («0,25» stays «0,25», not a number).

    Parameters
    ----------
    name : str
        Name of the group, e.g. ``demography``.
    values : dict of str to str
        Key of each variable and its formatted value.

    Returns
    -------
    str
        The block: ``name:`` and one indented line ``key: "value"`` per variable.
    """
    return f"{name}:\n" + "".join(f'  {key}: "{value}"\n' for key, value in values.items())
