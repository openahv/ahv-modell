"""The uncertain assumptions for the website, with their effect on the fund (decision L-3.6).

Every number comes from a run: each alternative alone on the base case, and the runs with several
alternatives together (:attr:`ahv_model.assumptions.AssumptionSet.together`). Effects are never
added up. The texts stand in ``web/texts/<language>/unsicher.yaml``; the build of the website joins
them.
"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from typing import Any

import pandas as pd

from ahv_model import web_export
from ahv_model.assumptions import PREFIX, Assumption
from ahv_model.model import run
from ahv_model.parameters import BASE, SourceRef
from ahv_model.sources import SourceKind

YEARS = (2030, 2040, 2050, 2070)
"""Years for which the file names the fund."""

ORDER_YEAR = 2070
"""The assumptions are ordered by the size of their effect on the fund in this year."""

LARGE_EFFECT = 5.0
"""From this effect in :data:`ORDER_YEAR` on, in percentage points of one year's expenditure, an
assumption gets a card of its own; the smaller ones share a line."""


def for_site() -> dict[str, Any]:
    """The uncertain assumptions with the numbers of their runs.

    Returns
    -------
    dict[str, Any]
        ``based_on``, ``years``, ``base`` (the fund and the landmarks of the base case),
        ``assumptions`` (largest effect first, each with ``decision``, ``open_since``,
        ``base_only``, ``overlap``, ``large``, ``sources`` of the base value and
        ``alternatives``) and ``together``. An alternative and a run together hold ``values``
        (the settings for :func:`ahv_model.web_export.calculate`), ``fund_ratio``, ``effect``
        (difference to the base case) and ``landmarks``.
    """
    content = web_export.inputs().assumptions
    base = _yearly({})
    entries = [
        _entry(key, assumption, base["fund_ratio"])
        for key, assumption in content.assumptions.items()
    ]
    entries.sort(key=_largest_effect, reverse=True)
    return {
        "based_on": BASE,
        "years": list(YEARS),
        "base": {
            "fund_ratio": _in_years(base["fund_ratio"]),
            "landmarks": web_export.landmarks(base),
        },
        "assumptions": entries,
        "together": [
            {"id": name, **_run(content.settings(name), base["fund_ratio"])}
            for name in content.together
        ],
    }


def _yearly(values: Mapping[str, str]) -> pd.DataFrame:
    return run(web_export.resolved_settings(BASE, values)).yearly


def _in_years(series: pd.Series) -> dict[str, float]:
    return {str(year): float(series.loc[year]) for year in YEARS}


def _run(values: Mapping[str, str], base: pd.Series) -> dict[str, Any]:
    yearly = _yearly(values)
    return {
        "values": dict(values),
        "fund_ratio": _in_years(yearly["fund_ratio"]),
        "effect": _in_years(yearly["fund_ratio"] - base),
        "landmarks": web_export.landmarks(yearly),
    }


def _entry(key: str, assumption: Assumption, base: pd.Series) -> dict[str, Any]:
    alternatives = [
        {
            "id": name,
            "parameters": list(overrides),
            "sources": _sources(ref for o in overrides.values() for ref in o.sources),
            **_run({PREFIX + key: name}, base),
        }
        for name, overrides in assumption.alternatives.items()
    ]
    entry = {
        "id": key,
        **assumption.model_dump(include={"decision", "open_since", "base_only", "overlap"}),
        "sources": _sources(assumption.base_sources),
        "alternatives": alternatives,
    }
    return {**entry, "large": _largest_effect(entry) >= LARGE_EFFECT}


def _largest_effect(entry: Mapping[str, Any]) -> float:
    return max(abs(a["effect"][str(ORDER_YEAR)]) for a in entry["alternatives"])


def _sources(refs: Iterable[SourceRef]) -> list[dict[str, str | None]]:
    """The sources with their location, each once and without the decisions of the catalog."""
    register = web_export.inputs().sources
    outside = [ref for ref in refs if register[ref.id].kind != SourceKind.DECISION]
    return list({(ref.id, ref.at): {"id": ref.id, "at": ref.at} for ref in outside}.values())
