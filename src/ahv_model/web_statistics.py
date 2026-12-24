"""The small statistic of each variable on the cards of the calculator.

Before a reader sets a variable, its card shows what was measured or was law and how the BFS and
the BSV calculate with it (Entscheid Q-2.10 (Regler und Reglerbereiche), point 10). This module
collects the past and the published assumptions of the BSV, every value with its source and its
location. The paths of the scenarios come with the parameters
(:func:`ahv_model.web_export.parameter_entry`), the own path comes from the run of the model.

* **Measured rates**: inflation, growth of the real wages and the real return of the fund since
  1994, from the series behind the stochastic projection (Entscheid L-4.3). The return is computed
  with :func:`ahv_model.stochastic.fund_real_returns`; the others are published values.
* **Laws**: the values of the law since the first year of the time path in
  ``parameters/base.yaml`` (2015).
* **Developments** (births, life expectancy, migration): their measured past is part of
  :func:`ahv_model.web_export.cards`; here stands only its summary.
* **BSV**: the exogenous assumptions of the current financial perspectives. For the migration the
  BSV publishes the balance and for the life expectancy the years left at 65, not the quantity of
  the card; the entry says so (``same``).
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

import numpy as np
import pandas as pd

from ahv_model import paths, stochastic
from ahv_model.parameters import BASE, Parameter, ParameterSet, evaluate, is_law
from ahv_model.reference import load_reference

DEVELOPMENTS_FILE = paths.REFERENCE_DIR / "bfs_annahmen_1981_2025.csv"
"""The measured past of the developments (:data:`ahv_model.web_export.PAST_OF_ASSUMPTIONS_FILE`)."""

BSV_FILE = paths.REFERENCE_DIR / "bsv_exogene_annahmen_2026.csv"
"""The exogenous assumptions of the financial perspectives of the BSV."""

MEASURED_RATES = {"inflation": 0.01, "real_wage_growth": 0.01}
"""Rates with a published series -> factor from percent to the share the model uses."""

FUND_RETURN = "fund_real_return"
"""The real return of the fund: computed from accounts and prices (Entscheid L-4.3)."""

FUND_RETURN_DECISION = "L-4.3"

BSV_QUANTITIES: dict[str, tuple[str, float]] = {
    "inflation": ("inflation", 0.01),
    "real_wage_growth": ("real_wage_growth", 0.01),
    "structural_factor_men": ("structural_factor_men", 0.01),
    "structural_factor_women": ("structural_factor_women", 0.01),
    "vat_real_growth": ("vat_real_growth", 0.01),
    "immigration": ("net_migration", 1.0),
    "emigration": ("net_migration", 1.0),
    "life_expectancy_at_birth_men": ("life_expectancy_at_65_men", 1.0),
    "life_expectancy_at_birth_women": ("life_expectancy_at_65_women", 1.0),
}
"""Parameter -> quantity of the BSV and the factor to the unit of the parameter."""

MEAN_YEARS = (10, 30)
"""Windows of the means of a yearly series, in years up to its last one."""


def _past(years: Sequence[int], values: Sequence[float], unit: str) -> dict[str, Any]:
    return {
        "years": [int(year) for year in years],
        "values": [float(value) for value in values],
        "unit": unit,
    }


def measured_rate(parameter: Parameter) -> dict[str, Any]:
    """The published series of a rate, as shares, with source and location per year."""
    rows = load_reference(stochastic.SERIES_FILE)
    rows = rows[rows["quantity"] == parameter.id].sort_values("year")
    values = [round(float(v) * MEASURED_RATES[parameter.id], 12) for v in rows["value"]]
    return {
        **_past(list(rows["year"]), values, parameter.unit),
        "source": rows["source_id"].iloc[0],
        "at": list(rows["at"]),
    }


def measured_return(parameter: Parameter) -> dict[str, Any]:
    """The real return of the fund per year, computed from accounts and prices (L-4.3)."""
    series = stochastic.fund_real_returns(stochastic.measured_series())
    rows = load_reference(stochastic.SERIES_FILE)
    source = rows[rows["quantity"] == "investment_result"]["source_id"].iloc[0]
    return {
        **_past(list(series.index), list(series), parameter.unit),
        "source": source,
        "decision": FUND_RETURN_DECISION,
    }


def law_past(parameter: Parameter, base_year: int) -> dict[str, Any] | None:
    """The values of a law up to the base year; ``None`` if its time path starts with it."""
    if parameter.path is None or min(parameter.path) >= base_year:
        return None
    years = np.arange(min(parameter.path), base_year + 1)
    past = _past(years.tolist(), list(evaluate(parameter.spec_for(BASE), years)), parameter.unit)
    return {**past, "law": True}


def summary(past: Mapping[str, Any]) -> dict[str, Any]:
    """The figures of a past series: last, lowest and highest value and the means.

    A mean stands only where every year of its window is measured. For a law the summary names the
    first year of the value that holds today (``since``), if the series shows the change.
    """
    series: dict[int, float] = dict(zip(past["years"], past["values"], strict=True))
    last = max(series)

    def point(year: int) -> dict[str, Any]:
        return {"year": year, "value": series[year]}

    result: dict[str, Any] = {"last": point(last)}
    if past.get("law"):
        changed = [year for year, value in series.items() if value != series[last]]
        result["since"] = max(changed) + 1 if changed else None
        return result
    # of several years with the same value the latest one counts
    for name, extreme in (("lowest", min(series.values())), ("highest", max(series.values()))):
        result[name] = point(max(year for year, value in series.items() if value == extreme))
    means = []
    for length in MEAN_YEARS:
        window = range(last - length + 1, last + 1)
        if set(window) <= set(series):
            mean = float(np.mean([series[year] for year in window]))
            means.append({"from": window[0], "to": last, "value": mean})
    return {**result, "means": means}


def bsv_view(parameter_id: str) -> dict[str, Any] | None:
    """What the BSV assumes for a variable, by scenario and year, or ``None``.

    ``same`` says whether the quantity is the one of the parameter; the unit is then that of the
    parameter, otherwise the published one.
    """
    if parameter_id not in BSV_QUANTITIES:
        return None
    quantity, factor = BSV_QUANTITIES[parameter_id]
    rows = load_reference(BSV_FILE)
    rows = rows[rows["quantity"] == quantity]
    single, decade = rows[rows["period"] == ""], rows[rows["period"] != ""]
    scenarios = list(dict.fromkeys(rows["scenario"]))

    def values(lines: pd.DataFrame, scenario: str) -> list[float]:
        chosen = lines[lines["scenario"] == scenario].sort_values("year")
        return [round(float(value) * factor, 12) for value in chosen["value"]]

    first = single.iloc[0]
    return {
        "same": quantity == parameter_id,
        "label": first["label"],
        "unit": first["unit"],
        "years": sorted({int(year) for year in single["year"]}),
        "values": {scenario: values(single, scenario) for scenario in scenarios},
        "mean": {
            "period": decade["period"].iloc[0],
            "values": {scenario: values(decade, scenario)[0] for scenario in scenarios},
        },
        "source": first["source_id"],
        "at": first["at"],
    }


def statistics(parameter_set: ParameterSet) -> dict[str, Any]:
    """The past, its summary and the view of the BSV for every slider that has one of them.

    Returns
    -------
    dict[str, Any]
        Parameter -> ``past`` (``years``, ``values``, ``unit``, ``source`` and ``at`` or
        ``decision``, ``law``; left out for a development, whose past stands in the cards),
        ``summary`` (:func:`summary`) and ``bsv`` (:func:`bsv_view`), each or ``None``.
    """
    base_year = parameter_set.years.start
    developments = load_reference(DEVELOPMENTS_FILE)
    result: dict[str, Any] = {}
    for parameter in parameter_set.parameters.values():
        if parameter.slider is None or not parameter.slider.offered_on_site:
            continue
        rows = developments[developments["quantity"] == parameter.id].sort_values("year")
        past, shown = None, None
        if len(rows):
            shown = _past(list(rows["year"]), list(rows["value"]), parameter.unit)
        elif parameter.id in MEASURED_RATES:
            past = measured_rate(parameter)
        elif parameter.id == FUND_RETURN:
            past = measured_return(parameter)
        elif is_law(parameter, parameter_set):
            past = law_past(parameter, base_year)
        shown = shown or past
        bsv = bsv_view(parameter.id)
        if shown is None and bsv is None:
            continue
        result[parameter.id] = {
            "past": past,
            "summary": summary(shown) if shown is not None else None,
            "bsv": bsv,
        }
    return result
