r"""Module F: Uncertainty – scenarios and sensitivity.

The values of the scenarios low and high are stored inside each parameter; additional parameter
sets live in ``parameters/scenarios/`` and contain only deviations (Entscheid Q-2.5
(Szenariodateien)).

**Sensitivity** (tornado chart; Entscheid L-3.1 (Bandbreiten der Sensitivität)). One assumption
at a time takes a low and a high value, all others stay as in the reference scenario. Its effect
on a key quantity :math:`Y` in a year is, as in equation ``eq-tornado`` of the method report
(``docs/methodenbericht/f-unsicherheit.qmd``):

.. math::

    \Delta_i^{\text{tief}} Y = Y(\theta^{\text{tief}}_i) - Y(\theta^{\text{Basis}}),
    \qquad
    \Delta_i^{\text{hoch}} Y = Y(\theta^{\text{hoch}}_i) - Y(\theta^{\text{Basis}})

Two groups of assumptions: the ranges of ``parameters/sensitivity.yaml`` for the assumptions
after the official horizon (from 2041 or 2056), each checked like a scenario file, and each
component of the population scenarios of the BFS with its own values «tief» and «hoch» from 2026
on. The key quantities are the pay-as-you-go result and the fund, both in percent of the
expenditure of the year.
"""

from __future__ import annotations

from dataclasses import replace
from pathlib import Path
from typing import Literal

import numpy as np
import pandas as pd
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from ahv_model import paths
from ahv_model.model import run
from ahv_model.parameters import (
    BASE,
    Override,
    ParameterError,
    ParameterSet,
    ResolvedParameters,
    Scenario,
    SetBy,
    SourceRef,
    load_parameter_set,
    resolve,
    scenario_problems,
)
from ahv_model.sources import SourceRegistry, load_sources
from ahv_model.tables import load_tables
from ahv_model.texts import text
from ahv_model.yaml_io import read_yaml

SCENARIO_LABELS: dict[str, str] = {
    "low": text("scenario_short_low"),
    "base": text("scenario_short_base"),
    "high": text("scenario_short_high"),
}
"""Labels of the official scenarios (from the text catalogue), in display order."""

SENSITIVITY_FILE = paths.PARAMETERS_DIR / "sensitivity.yaml"
"""Ranges of the assumptions after the official horizon (Entscheid L-3.1 (Bandbreiten der
Sensitivität))."""

BFS_COMPONENTS: dict[str, tuple[str, ...]] = {
    text("component_fertility"): ("total_fertility_rate",),
    text("component_life_expectancy"): (
        "life_expectancy_at_birth_men",
        "life_expectancy_at_birth_women",
    ),
    text("component_immigration"): ("immigration",),
    text("component_emigration"): ("emigration",),
    text("component_cross_border_commuters"): (
        "cross_border_commuters_men",
        "cross_border_commuters_women",
    ),
}
"""The components of the population scenarios of the BFS, each shown on its own: label (from the
text catalogue) -> parameters that take the values of the scenario."""

KEY_QUANTITIES: dict[str, str] = {
    "pay_as_you_go_share": text("key_pay_as_you_go_share"),
    "fund_ratio": text("key_fund_ratio"),
}
"""Key quantities of the sensitivity (columns of the yearly table) and their labels (from the text
catalogue)."""


class Range(BaseModel):
    """A low and a high value for one or more assumptions (``parameters/sensitivity.yaml``).

    Attributes
    ----------
    label : str
        Name of the assumption in the sensitivity table and chart.
    set_by : SetBy
        Who set the range (Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)).
    low : dict[str, float]
        Parameter ID -> value of the low side, in the unit of the parameter.
    high : dict[str, float]
        Parameter ID -> value of the high side, in the unit of the parameter.
    sources : list[SourceRef]
        Sources of the range, each with its location (Entscheid Q-1.7 (Fundstelle je Wert)).
    rationale : str
        Why the range has this width.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    label: str = Field(min_length=1)
    set_by: SetBy
    low: dict[str, float] = Field(min_length=1)
    high: dict[str, float] = Field(min_length=1)
    sources: list[SourceRef] = Field(min_length=1)
    rationale: str = Field(min_length=1)


class SensitivityFile(BaseModel):
    """Content of ``parameters/sensitivity.yaml``.

    Attributes
    ----------
    schema_version : int
        Version of the file format (1).
    based_on : str
        The scenario the ranges deviate from; only ``base``.
    ranges : dict[str, Range]
        Range ID -> range.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    schema_version: Literal[1]
    based_on: Literal["base"]
    ranges: dict[str, Range] = Field(min_length=1)


def with_one_parameter_of(
    parameter_set: ParameterSet,
    base: ResolvedParameters,
    other: ResolvedParameters,
    parameter_id: str,
) -> ResolvedParameters:
    """The base case in which one parameter takes its values of another scenario.

    If the parameter continues an official one after its horizon (``continues``), the official
    parameter takes the other values after the horizon too, as :func:`resolve` does (Entscheid
    Q-2.6 (Amtlicher Horizont und Fortsetzung)). An official parameter already holds the values
    of its continuation after the horizon.

    Parameters
    ----------
    parameter_set : ParameterSet
        The validated parameters.
    base : ResolvedParameters
        The base case.
    other : ResolvedParameters
        The scenario the values come from, e.g. ``low`` or ``high``.
    parameter_id : str
        The parameter that takes the values of ``other``, in the unit of the parameter.

    Returns
    -------
    ResolvedParameters
        A copy of ``base`` with the values of ``parameter_id`` (and of the official parameter it
        continues, after that parameter's horizon) taken from ``other``.
    """
    values = dict(base.values)
    values[parameter_id] = other.values[parameter_id]
    continued = parameter_set[parameter_id].continues
    if continued is not None:
        horizon = parameter_set[continued].horizon
        later = base.years > (horizon if horizon is not None else base.years[-1])
        values[continued] = np.where(later, other.values[continued], base.values[continued])
    return replace(base, values=values)


def range_scenarios(
    path: Path, parameter_set: ParameterSet, sources: SourceRegistry
) -> dict[str, tuple[Range, Scenario, Scenario]]:
    """Each range of the sensitivity file as two checked scenarios, low and high.

    Parameters
    ----------
    path : pathlib.Path
        The sensitivity file (:data:`SENSITIVITY_FILE`).
    parameter_set : ParameterSet
        The validated parameters the ranges deviate from.
    sources : SourceRegistry
        The source register.

    Returns
    -------
    dict[str, tuple[Range, Scenario, Scenario]]
        Range ID -> the range, its low scenario and its high scenario.

    Raises
    ------
    ParameterError
        If the file is invalid or a value breaks a rule of scenario files.
    """
    try:
        content = SensitivityFile.model_validate(read_yaml(path))
    except ValidationError as error:
        raise ParameterError(f"{path}:\n{error}") from error
    result: dict[str, tuple[Range, Scenario, Scenario]] = {}
    problems: list[str] = []
    for range_id, item in content.ranges.items():
        sides = []
        for side, values in (("low", item.low), ("high", item.high)):
            overrides = {
                parameter_id: Override(
                    value=value,
                    sources=item.sources,
                    rationale=item.rationale,
                    set_by=item.set_by,
                )
                for parameter_id, value in values.items()
            }
            scenario = Scenario(
                schema_version=1,
                id=f"{range_id}_{side}",
                label=f"{item.label} ({side})",
                description=item.rationale,
                based_on=content.based_on,
                overrides=overrides,
            )
            problems.extend(
                f"  {range_id} ({side}):{line}"
                for line in scenario_problems(scenario, parameter_set, sources)
            )
            sides.append(scenario)
        result[range_id] = (item, sides[0], sides[1])
    if problems:
        raise ParameterError(f"{path}:\n" + "\n".join(problems))
    return result


def key_quantities(parameters: ResolvedParameters, years: list[int]) -> pd.DataFrame:
    """The columns of :data:`KEY_QUANTITIES` of the yearly table, one row per year.

    Parameters
    ----------
    parameters : ResolvedParameters
        The scenario to run.
    years : list[int]
        The years to keep, e.g. ``[2040, 2070, 2100]``.

    Returns
    -------
    pandas.DataFrame
        One row per year, one column per key quantity, both in percent of the expenditure of the
        year.
    """
    return run(parameters).yearly.loc[years, list(KEY_QUANTITIES)]


def sensitivity(years: list[int]) -> pd.DataFrame:
    """Effect of each assumption, low and high, on the key quantities (module docstring).

    Parameters
    ----------
    years : list[int]
        The years shown, e.g. ``[2040, 2070, 2100]``.

    Returns
    -------
    pandas.DataFrame
        One row per assumption, year and key quantity: ``group``, ``label``, ``year``,
        ``quantity``, ``base``, ``low``, ``high`` (values, in percent of the expenditure of the
        year) and ``effect_low``, ``effect_high`` (differences to the base, in percentage
        points; equation ``eq-tornado``).
    """
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    tables = load_tables(parameter_set, sources, paths.REPO_ROOT)
    base = resolve(parameter_set, BASE, tables)
    runs: list[tuple[str, str, ResolvedParameters, ResolvedParameters]] = []
    for item, low, high in range_scenarios(SENSITIVITY_FILE, parameter_set, sources).values():
        runs.append(
            (
                text("sensitivity_group_after_horizon"),
                item.label,
                resolve(parameter_set, low, tables),
                resolve(parameter_set, high, tables),
            )
        )
    official = {side: resolve(parameter_set, side, tables) for side in ("low", "high")}
    for label, parameter_ids in BFS_COMPONENTS.items():
        sides = {}
        for side, other in official.items():
            changed = base
            for parameter_id in parameter_ids:
                changed = with_one_parameter_of(parameter_set, changed, other, parameter_id)
            sides[side] = changed
        runs.append((text("sensitivity_group_bfs_components"), label, sides["low"], sides["high"]))

    at_base = key_quantities(base, years)
    rows = []
    for group, label, low, high in runs:
        at_low, at_high = key_quantities(low, years), key_quantities(high, years)
        for year in years:
            for quantity in KEY_QUANTITIES:
                rows.append(
                    {
                        "group": group,
                        "label": label,
                        "year": year,
                        "quantity": quantity,
                        "base": at_base.at[year, quantity],
                        "low": at_low.at[year, quantity],
                        "high": at_high.at[year, quantity],
                    }
                )
    table = pd.DataFrame(rows)
    table["effect_low"] = table["low"] - table["base"]
    table["effect_high"] = table["high"] - table["base"]
    return table
