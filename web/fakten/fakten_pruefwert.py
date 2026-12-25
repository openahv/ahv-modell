"""One value that says whether the numbers behind people's own charts are still the same.

A chart or talk somebody published keeps the numbers of the day it was approved. When the series it
is made of change, the team computes it again, and the page says that there are newer numbers. The
fingerprint of the model does not notice that, since the series of the charts are not part of it.

Only what a reader sees as a number counts: values, years, units and the names of the series. Texts
around them do not, or every corrected sentence would make the team compute everything again. The
build of the platform joins this value with the one of the model (``write_model`` in
``web/plattform.py``).
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Iterable, Mapping
from typing import Any

COUNTED = {
    "id",
    "x",
    "y",
    "unit",
    "decimals",
    "kind",
    "measured_to",
    "steps",
    "until",
    "label",
    "short",
    "alone",
    "alone_short",
}
"""The fields of a series that are its numbers, years, unit and names."""
PARTLY = {"guide": ("y",), "breaks": ("from", "to", "kind")}
"""A line for a target and spans of years. They are drawn, but the words next to them do not count."""
LEFT_OUT = {"sources", "as_of", "axis"}
"""Where the numbers are from, and the axis. They change without a new number."""
FROM_THE_MODEL = {"id", "column", "times", "unit", "decimals", "alone", "alone_short"}
"""How a column of the model becomes a series. ``times`` turns shares into months, for example."""


def counted(entry: Mapping[str, Any], fields: Iterable[str]) -> dict[str, Any]:
    """The fields of one series that count, in a fixed order."""
    found = {field: entry[field] for field in sorted(fields) if field in entry}
    for field, parts in PARTLY.items():
        if field in entry:
            several = entry[field] if isinstance(entry[field], list) else [entry[field]]
            found[field] = [[one.get(part) for part in parts] for one in several]
    return found


def fingerprint(
    charts: Mapping[str, Mapping[str, Mapping[str, Any]]], model: Iterable[Mapping[str, Any]]
) -> str:
    """SHA-256 over every series the website delivers.

    Parameters
    ----------
    charts
        Name of the chart, then name of the series in its data (``s1``), then the series.
    model
        The columns of the model people may choose, as in ``daten/fakten/reihen.json``.
    """
    whole = {
        "charts": {
            name: {key: counted(entry, COUNTED) for key, entry in series.items()}
            for name, series in charts.items()
        },
        "model": {entry["id"]: counted(entry, FROM_THE_MODEL) for entry in model},
    }
    text = json.dumps(whole, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(text.encode()).hexdigest()
