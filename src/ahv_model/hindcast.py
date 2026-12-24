r"""Test against the past: forecasts with the knowledge of the time, next to the BSV.

The test plan ``validation/vergangenheit.yaml`` fixes the start years, the inputs, the order of the
decomposition and the thresholds before the first run (Entscheid V-1.1, Prüfschwellen vorab
festgelegt). The method report describes the test in the chapter «Validierung», section «Prüfung
an der Vergangenheit»; the decisions are V-3.1 to V-3.13 (test b) and V-4.1 (test c).

**Inputs of a run.** A run starts in a start year :math:`t_0` (the last actual year) and uses the
mechanics of the rolling back-calculation (test a, Entscheid V-2.5): the same core
:func:`ahv_model.model.run` with the start values of
``parameters/scenarios/rueckrechnung_<t0>.yaml`` and the population of every year instead of module
A (``start="actual"``). What a forecaster knew
at the date of the BSV version replaces what the back-calculation takes from later years, by group
(Entscheid V-3.2, Stichtag des Wissens):

* ``population``: the population by age of the reference scenario of the BFS vintage
  (``validation/vergangenheit_tabellen.yaml``), its participation rates and life expectancy
  (``parameters/scenarios/vergangenheit_<t0>.yaml``), and the cross-border commuters held at their
  value of the start year (Entscheid V-3.4);
* ``inflation``: the price assumption of the BSV version;
* ``wages``: its wage index and structural change (Entscheid V-3.9), and the yield of a VAT point
  growing with the AHV income of the run from :math:`t_0 + 1` (Entscheid V-3.8). The structural
  change of the run is its scenario, so new pensions see no deviation from it (Entscheid C-3.7);
* ``minimum_pension``: the minimum pension of the ordinances decided by the end of the start year
  (in force in the start year and the year after), afterwards the rule of the model
  (Entscheid V-3.5);
* ``trends``: the trends of the new pensions and of the pensions abroad, measured by the rule of
  the base case with the data up to the start year (:func:`trends_until`, Entscheid V-3.7).

A group in ``actual`` keeps the input of the back-calculation. With every group actual the run is
the back-calculation itself (test a).

**Law** (Entscheid V-3.3). ``later`` is the law of the base case (all reforms in force by 2025).
``then`` is the law of the main series of the BSV version: a reform the version did not include
keeps the values of the start year in every year; the reference age of the women of the cohorts of
the transition is that of the last cohort before it; a year (the ruling on widowers' pensions) lies
after the run.

**Errors** (method report, @eq-fehler and @eq-preisbasis). For a quantity :math:`X` with forecast
:math:`\hat X_{t_0}(t)` and actual value :math:`X(t)`:

.. math::

    e^{\text{V}}_{t_0}(t) = \frac{\hat X_{t_0}(t) - X(t)}{X(t)} \quad\text{or}\quad
    e^{\text{V}}_{t_0}(t) = \frac{\hat X_{t_0}(t) - X(t)}{A(t)}

(relative; or as a share of the actual expenditure :math:`A`, for the pay-as-you-go result and the
fund), at the horizon :math:`H = t - t_0`. At the prices of the version (price basis year
:math:`t^{\text{P}}`) the forecast is divided by its own price index,
:math:`\hat X_{t_0}(t)\,I_p(t^{\text{P}})/I_p(t)`, as the BSV does with its price assumption, and
the actual value by the consumer price index,
:math:`X(t)\,I^{\text{LIK}}(t^{\text{P}})/I^{\text{LIK}}(t)`.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, replace
from functools import cache
from pathlib import Path
from typing import Literal

import numpy as np
import pandas as pd

from ahv_model import paths
from ahv_model.back_calculation import accounts
from ahv_model.benefits.pension_adjustment import last_change
from ahv_model.benefits.thirteenth import thirteenth_pension
from ahv_model.model import run
from ahv_model.numerics import THOUSAND
from ahv_model.parameters import (
    PROJECTED_ONLY,
    ModelYears,
    ParameterError,
    ParameterSet,
    ResolvedParameters,
    ResolvedTable,
    Scenario,
    load_parameter_set,
    load_scenario,
    read_tables,
    resolve,
    resolve_table,
)
from ahv_model.px import PxTable, read_px
from ahv_model.reference import load_reference, raw_file
from ahv_model.sources import SourceRegistry, load_sources
from ahv_model.tables import check_table_files, load_tables
from ahv_model.yaml_io import read_yaml

PLAN_FILE = paths.REPO_ROOT / "validation" / "vergangenheit.yaml"
"""The test plan."""
TABLES_FILE = paths.REPO_ROOT / "validation" / "vergangenheit_tabellen.yaml"
"""The tables of the BFS vintages (population and participation rates by age)."""
BSV_FILES = (
    paths.REFERENCE_DIR / "bsv_finanzperspektiven_jahrgaenge.csv",
    paths.REFERENCE_DIR / "bsv_finanzperspektiven_2024.csv",
)
"""Earlier versions of the BSV financial perspectives (2016 to 2022; 22.5. and 16.9.2024)."""
PRICE_INDEX_FILE = paths.REFERENCE_DIR / "lik_jahresmittel_2014_2025.csv"
"""The consumer price index of the BFS, annual means 2014–2025 (actual values at other prices)."""

Law = Literal["then", "later"]
"""``then``: the law of the main series of the BSV version; ``later``: the law of the base case."""
Group = Literal["population", "inflation", "wages", "minimum_pension", "trends"]
"""A group of inputs that the knowledge of the time replaces (module docstring)."""
GROUPS: tuple[Group, ...] = ("population", "inflation", "wages", "minimum_pension", "trends")
DECOMPOSITION: tuple[Group, ...] = ("population", "inflation", "wages")
"""The groups the decomposition replaces after the law, in this order (test plan)."""
REST: tuple[Group, ...] = ("minimum_pension", "trends")
"""The groups that make the rest besides the error of test a, in this order."""
IndexFrom = Literal["start_year", "last_ordinance"]
"""Where the rule of the minimum pension measures wages and prices from (:class:`Plan`)."""

GROUP_PARAMETERS: dict[Group, tuple[str, ...]] = {
    "population": ("life_expectancy_at_birth_men", "life_expectancy_at_birth_women"),
    "inflation": ("inflation",),
    "wages": ("real_wage_growth", "structural_factor_men", "structural_factor_women"),
    "minimum_pension": (
        "minimum_pension",
        "pension_index",
        "pension_index_price_component",
        "pension_index_wage_component",
        "pension_index_price_level",
        "pension_index_wage_level",
        "price_index_level_start",
        "wage_index_level_start",
    ),
}
"""Parameters a file ``vergangenheit_<year>.yaml`` may set, by group."""

START_LEVELS = {
    "pension_index_base_wage_index": ("wage_index_level_start", "pension_index_wage_component"),
    "pension_index_base_price_index": (
        "price_index_level_start",
        "pension_index_price_component",
    ),
}
"""How the run of the plan measures from the index of the start year (key: the level at 100
points; value: the observed level of the start year and the component of the last ordinance). There
the index of the start year stands in for the index of the last ordinance: 100 points lie where the
component of the ordinance and the level of the start year put them. The rule of the base case takes
the levels at 100 points from the law (Entscheid C-4.3)."""

TREND_PARAMETERS = tuple(
    f"{name}_{sex}"
    for name in (
        "new_pension_trend",
        "abroad_pension_ratio_trend",
        "abroad_pension_count_ratio_trend",
    )
    for sex in ("men", "women")
)
"""The trends of module C that group ``trends`` measures up to the start year (Entscheid V-3.7)."""

GROUP_TABLES: dict[Group, dict[str, str]] = {
    "population": {
        "population_observed": "population_bfs_{vintage}",
        "labour_force_participation": "labour_force_participation_bfs_{vintage}",
        "labour_force_participation_fte": "labour_force_participation_fte_bfs_{vintage}",
    },
}
"""Table of the model -> table of the BFS vintage that replaces it, by group."""

FIXED_AT_START: dict[Group, tuple[str, ...]] = {
    "population": ("cross_border_commuters_men", "cross_border_commuters_women"),
}
"""Parameters held at their value of the start year (test plan, ``cross_border_commuters``)."""

VAT_LINK = "vat_income_link_year"
"""From this year the yield of a VAT point grows with the AHV income (group ``wages``)."""

TRANSITION_COHORTS = (
    "reference_age_women_cohort_1961",
    "reference_age_women_cohort_1962",
    "reference_age_women_cohort_1963",
)
"""The reference ages of the women of the transition of AHV 21 (law of then: as the last cohort
before it)."""
LAST_OLD_COHORT = "reference_age_women_cohort_1960"
"""The reference age of the last cohort of women before the transition of AHV 21."""
YEAR_PARAMETERS = ("widower_ruling_first_year", "early_withdrawal_transition_start")
"""Parameters whose value is a year: under the law of then it lies after the run."""

ENTRY_AGE = 65
"""Age of the new pensions in the statistics (first age of the pension tables of module C)."""

QUANTITIES = ("expenditure", "revenue_excl_capital_income", "pay_as_you_go_result", "fund")
"""The quantities test b compares, in million francs."""
SHARE_OF_EXPENDITURE = ("pay_as_you_go_result", "fund")
"""The quantities whose error is a share of the actual expenditure, not of their own value."""


# --------------------------------------------------------------------------------------
# The test plan
# --------------------------------------------------------------------------------------


@dataclass(frozen=True)
class PlanRun:
    r"""One start year of test b (``test_b.runs`` of the plan; Entscheid V-3.1).

    Attributes
    ----------
    start_year : int
        The last actual year of the forecast, :math:`t_0`.
    required : bool
        ``True`` if the plan requires the start year, ``False`` for an additional one.
    bfs_vintage : int
        Year of the BFS population scenarios the run takes.
    bsv_vintage : str
        The BSV version it is compared with (a year, or a date ``YYYY-MM-DD``).
    price_basis_year : int
        The price basis :math:`t^{\text{P}}` of that version.
    law_then : tuple of str
        The reforms the version included (ids of ``reforms`` in the plan).
    knowledge : str
        Cut-off date of the knowledge (``YYYY-MM-DD``): the date of the BSV version, not the end of
        the start year (Entscheid V-3.2).
    """

    start_year: int
    required: bool
    bfs_vintage: int
    bsv_vintage: str
    price_basis_year: int
    law_then: tuple[str, ...]
    knowledge: str


@dataclass(frozen=True)
class Threshold:
    """A threshold of test b (``test_b.thresholds``; Entscheide V-1.1 and V-3.11).

    Attributes
    ----------
    id : str
        ``b1``, ``b2`` or ``b3``.
    quantity : str
        The quantity it judges (one of :data:`QUANTITIES`).
    law : {"then", "later"}
        The law of the runs it judges.
    price_basis : str
        ``vintage`` (prices of the version) or ``current``.
    statistic : str
        ``every_error`` or ``mean_absolute_by_horizon`` (:func:`check_threshold`).
    limits : tuple
        For ``every_error``: pairs of horizons and the limit for them, as a share (0.05 = 5 %).
    margin_over_bsv : float
        For ``mean_absolute_by_horizon``: what the model may lie above the BSV, as a share.
    horizons : tuple of int
        For ``mean_absolute_by_horizon``: the horizons it judges.
    separate_years : tuple of int
        Years the plan also shows without (b2: 2020–2022).
    wording : str
        The wording of the plan, in German.
    """

    id: str
    quantity: str
    law: Law
    price_basis: str
    statistic: str
    limits: tuple[tuple[tuple[int, ...], float], ...]
    margin_over_bsv: float
    horizons: tuple[int, ...]
    separate_years: tuple[int, ...]
    wording: str


Change = Callable[[PlanRun, ResolvedParameters], ResolvedParameters]
"""Changes the parameters of a run before it starts (side calculations, ``scripts/``)."""


@dataclass(frozen=True)
class Plan:
    """The test plan as the code reads it, and the variants of its runs.

    Every field but the last two comes from ``validation/vergangenheit.yaml``. The last two make
    the runs beside the plan with :func:`dataclasses.replace`; they change no verdict
    (Entscheid V-3.12, Urteile zu den Schwellen b1 bis b3).

    Attributes
    ----------
    runs : tuple of PlanRun
        The start years of test b.
    horizons : tuple of int
        The horizons the statistics of test b show.
    last_actual_year : int
        The last year with actual values (operating accounts).
    reforms : dict
        Id of a reform -> the parameters it changes (law of then, Entscheid V-3.3).
    thresholds : tuple of Threshold
        The thresholds b1 to b3.
    test_c : dict
        The section ``test_c`` of the plan (Entscheid V-4.1).
    index_from : {"start_year", "last_ordinance"}
        Where the rule of the minimum pension measures wages and prices from after the last
        ordinance a run knows. ``start_year`` in the run of the plan: the index levels of the start
        year stand in for those of the last ordinance (:data:`START_LEVELS`). ``last_ordinance``:
        the rule of the base case, which measures from the levels of the law at 100 points
        (Entscheid C-4.3), in the run beside the plan.
    change : callable or None
        Changes the parameters of every run of :func:`hindcast_inputs` (side calculations of
        ``scripts/vergangenheit_nebenrechnungen.py``); ``None`` in the runs of the plan.
    """

    runs: tuple[PlanRun, ...]
    horizons: tuple[int, ...]
    last_actual_year: int
    reforms: dict[str, tuple[str, ...]]
    thresholds: tuple[Threshold, ...]
    test_c: dict[str, object]
    index_from: IndexFrom = "start_year"
    change: Change | None = None


def load_plan(path: Path = PLAN_FILE) -> Plan:
    """Read the test plan.

    Parameters
    ----------
    path : pathlib.Path
        The plan file, by default :data:`PLAN_FILE`.

    Returns
    -------
    Plan
        The plan, with the run of the plan (``index_from="start_year"``, no change).

    Raises
    ------
    ParameterError
        If a field the code needs is missing or not valid.
    """
    raw = read_yaml(path)
    try:
        runs = tuple(
            PlanRun(
                start_year=int(entry["start_year"]),
                required=bool(entry["required"]),
                bfs_vintage=int(entry["bfs_vintage"]),
                bsv_vintage=str(entry["bsv_vintage"]),
                price_basis_year=int(entry["price_basis_year"]),
                law_then=tuple(entry["law_then"]),
                knowledge=str(entry["knowledge"]),
            )
            for entry in raw["test_b"]["runs"]
        )
        thresholds = tuple(
            Threshold(
                id=str(entry["id"]),
                quantity=str(entry["quantity"]),
                law=entry["law"],
                price_basis=str(entry["price_basis"]),
                statistic=str(entry["statistic"]),
                limits=tuple(
                    (tuple(int(h) for h in limit["horizons"]), float(limit["limit"]))
                    for limit in entry.get("limits", [])
                ),
                margin_over_bsv=float(entry.get("margin_over_bsv", 0.0)),
                horizons=tuple(int(h) for h in entry.get("horizons", [])),
                separate_years=tuple(int(y) for y in entry.get("separate_years", [])),
                wording=str(entry["wording"]),
            )
            for entry in raw["test_b"]["thresholds"]
        )
        return Plan(
            runs=runs,
            horizons=tuple(int(h) for h in raw["horizons"]),
            last_actual_year=int(raw["last_actual_year"]),
            reforms={r["id"]: tuple(r["parameters"]) for r in raw["reforms"]},
            thresholds=thresholds,
            test_c=dict(raw["test_c"]),
        )
    except (KeyError, TypeError, ValueError) as error:
        raise ParameterError(f"{path}: Feld fehlt oder ist ungültig ({error})") from error


# --------------------------------------------------------------------------------------
# Inputs of a run
# --------------------------------------------------------------------------------------


@cache
def _inputs_of_the_model() -> tuple[SourceRegistry, ParameterSet, dict[str, pd.DataFrame]]:
    """Sources, parameter set and table files, read once."""
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    return sources, parameter_set, load_tables(parameter_set, sources, paths.REPO_ROOT)


@cache
def hindcast_tables() -> dict[str, ResolvedTable]:
    """The tables of the BFS vintages, checked against their sources and checksums.

    Returns
    -------
    dict
        Id of a table of ``validation/vergangenheit_tabellen.yaml`` -> the table, resolved for
        the base case (persons by sex, age and year, or shares).

    Raises
    ------
    ParameterError
        If an entry or a file is not valid.
    """
    sources, _, _ = _inputs_of_the_model()
    entries = read_yaml(TABLES_FILE).get("tables")
    tables, problems = read_tables(entries, sources)
    if problems:
        raise ParameterError(f"{TABLES_FILE}:\n" + "\n".join(problems))
    frames = check_table_files(tables, sources, paths.REPO_ROOT)
    return {
        table_id: resolve_table(tables[table_id], frames[table_id], "base") for table_id in tables
    }


def scenario_file(kind: str, start_year: int) -> Path:
    """The scenario file of a start year.

    Parameters
    ----------
    kind : str
        ``rueckrechnung`` (test a) or ``vergangenheit`` (the inputs of the time).
    start_year : int
        The start year :math:`s`.

    Returns
    -------
    pathlib.Path
        ``parameters/scenarios/<kind>_<start year>.yaml``.
    """
    return paths.SCENARIOS_DIR / f"{kind}_{start_year}.yaml"


@cache
def _scenario(path: Path) -> Scenario:
    """A scenario file, read and checked once."""
    sources, parameter_set, _ = _inputs_of_the_model()
    return load_scenario(path, parameter_set, sources)


def _resolved(scenario: Scenario, years: ModelYears) -> ResolvedParameters:
    """A scenario resolved over other years."""
    _, parameter_set, tables = _inputs_of_the_model()
    return resolve(parameter_set, scenario.model_copy(update={"years": years}), tables)


def hindcast_inputs(
    plan_run: PlanRun,
    plan: Plan,
    law: Law,
    actual: frozenset[Group] = frozenset(),
    last_year: int | None = None,
) -> ResolvedParameters:
    """The parameters of a run with the knowledge of the time (module docstring).

    Parameters
    ----------
    plan_run : PlanRun
        The start year and its vintages.
    plan : Plan
        The test plan: the reforms of the law of then, where the rule of the minimum pension
        measures from (``index_from``) and an optional change of the parameters (``change``).
    law : {"then", "later"}
        The law of the BSV version or the law of the base case (Entscheid V-3.3).
    actual : frozenset of str
        The groups that keep the input of the back-calculation (test a).
    last_year : int, optional
        The last year of the run; by default the last year of the file with the inputs of the
        time (``vergangenheit_<start year>.yaml``). Test b ends with the last actual year,
        because the groups in ``actual`` know nothing later.

    Returns
    -------
    ResolvedParameters
        The parameters of the back-calculation of the start year with the inputs of the time.

    Raises
    ------
    ParameterError
        If the file of the time sets a parameter of no group, or ``plan.index_from`` is neither
        ``start_year`` nor ``last_ordinance``.
    """
    vintage = _scenario(scenario_file("vergangenheit", plan_run.start_year))
    rolling = _scenario(scenario_file("rueckrechnung", plan_run.start_year))
    assert vintage.years is not None
    years = ModelYears(start=vintage.years.start, end=last_year or vintage.years.end)
    back = _resolved(rolling, years)
    then = _resolved(vintage, years)
    known = {name for names in GROUP_PARAMETERS.values() for name in names}
    unknown = sorted(set(vintage.overrides) - known)
    if unknown:
        raise ParameterError(f"«{vintage.id}» setzt Parameter ohne Gruppe: {unknown}")
    values = dict(back.values)
    tables = dict(back.tables)
    for group in GROUPS:
        if group in actual:
            continue
        for name in GROUP_PARAMETERS.get(group, ()):
            # The file of the time leaves out a value equal to the base case; the base case is
            # then the value of the time, never the observed value of the back-calculation.
            values[name] = then.values[name]
        for name in FIXED_AT_START.get(group, ()):
            values[name] = np.full(len(back.years), values[name][0])
        for model_table, own in GROUP_TABLES.get(group, {}).items():
            tables[model_table] = hindcast_tables()[own.format(vintage=plan_run.bfs_vintage)]
        if group == "wages":
            values[VAT_LINK] = np.full(len(back.years), float(back.years[0] + 1))
        if group == "trends":
            for name, trend in trends_until(plan_run.start_year).items():
                values[name] = np.full(len(back.years), trend)
    if law == "then":
        values = law_of_then(values, plan_run, plan, back.years)
    if plan.index_from not in ("start_year", "last_ordinance"):
        raise ParameterError(f"Plan: unbekannter Bezug der Minimalrente «{plan.index_from}»")
    if plan.index_from == "start_year":
        last_legal = last_change(values["pension_index"])
        for base_level, (start_level, component) in START_LEVELS.items():
            values[base_level] = 100 * values[start_level] / values[component][last_legal]
        ordinance = values["minimum_pension"][last_legal] / values["pension_index"][last_legal]
        values["minimum_pension_at_100_points"] = np.full(len(back.years), 100 * ordinance)
    parameters = replace(back, scenario=vintage.id, values=values, tables=tables)
    if plan.change is not None:
        parameters = plan.change(plan_run, parameters)
    # What the version assumed is the scenario of the run; the path of the base case is knowledge
    # of 2026 (Entscheid C-3.7).
    scenario = {name: parameters.values[name].copy() for name in PROJECTED_ONLY}
    return replace(parameters, scenario_paths={**parameters.scenario_paths, **scenario})


def law_of_then(
    values: dict[str, np.ndarray], plan_run: PlanRun, plan: Plan, years: np.ndarray
) -> dict[str, np.ndarray]:
    """The values under the law of the main series of the BSV version (Entscheid V-3.3).

    A reform the version did not include keeps the values of the start year in every year; the
    reference age of the women of the cohorts of the transition is that of the last cohort before
    it; a year (the ruling on widowers' pensions) lies after the run.

    Parameters
    ----------
    values : dict
        Name of a parameter -> its values, one per year of the run.
    plan_run : PlanRun
        The start year; ``law_then`` names the reforms the version included.
    plan : Plan
        The test plan (``reforms``: the parameters of each reform).
    years : numpy.ndarray
        The years of the run.

    Returns
    -------
    dict
        The values with the reforms the version did not know undone.
    """
    changed = dict(values)
    for reform, names in plan.reforms.items():
        if reform in plan_run.law_then:
            continue
        for name in names:
            if name in TRANSITION_COHORTS:
                changed[name] = values[LAST_OLD_COHORT].copy()
            elif name in YEAR_PARAMETERS:
                changed[name] = np.full(len(years), float(years[-1] + 1))
            else:
                changed[name] = np.full(len(years), values[name][0])
    return changed


# --------------------------------------------------------------------------------------
# Runs and errors
# --------------------------------------------------------------------------------------


def model_forecast(
    parameters: ResolvedParameters, price_basis_year: int
) -> dict[str, pd.DataFrame]:
    r"""The quantities of a run at current prices and at the prices of the version.

    Parameters
    ----------
    parameters : ResolvedParameters
        The parameters of the run (:func:`hindcast_inputs`).
    price_basis_year : int
        The price basis :math:`t^{\text{P}}`; the run divides by its own price index,
        :math:`I_p(t)/I_p(t^{\text{P}})` (@eq-preisbasis).

    Returns
    -------
    dict
        ``current`` and ``vintage``: one row per year, one column per quantity of
        :data:`QUANTITIES` and the investment result, in million francs.
    """
    yearly = run(parameters, "actual").yearly
    current = yearly[[*QUANTITIES, "investment_result"]]
    index = yearly["price_index"]
    return {"current": current, "vintage": current.mul(index[price_basis_year] / index, axis=0)}


@cache
def actual_values() -> pd.DataFrame:
    """The operating accounts as in test a, with the consumer price index.

    Returns
    -------
    pandas.DataFrame
        One row per year: the columns of :data:`QUANTITIES` and the investment result in million
        francs, and ``consumer_price_index`` (annual mean, :data:`PRICE_INDEX_FILE`).
    """
    table = accounts()[[*QUANTITIES, "investment_result"]].copy()
    index = load_reference(PRICE_INDEX_FILE).set_index("year")["value"].astype(float)
    table["consumer_price_index"] = index.reindex(table.index)
    return table


def actual_at(price_basis: str, price_basis_year: int) -> pd.DataFrame:
    r"""The accounts at current prices or at the prices of a version.

    Parameters
    ----------
    price_basis : str
        ``current`` or ``vintage``.
    price_basis_year : int
        The price basis :math:`t^{\text{P}}` of the version; at its prices each value is multiplied
        by :math:`I^{\text{LIK}}(t^{\text{P}})/I^{\text{LIK}}(t)` with the consumer price index
        :math:`I^{\text{LIK}}` (@eq-preisbasis).

    Returns
    -------
    pandas.DataFrame
        One row per year, the columns of :data:`QUANTITIES` and the investment result, in million
        francs.
    """
    actual = actual_values()
    values = actual[[*QUANTITIES, "investment_result"]]
    if price_basis == "current":
        return values
    cpi = actual["consumer_price_index"]
    return values.mul(cpi[price_basis_year] / cpi, axis=0)


def errors(
    forecast: dict[str, pd.DataFrame], start_year: int, price_basis_year: int, last_year: int
) -> pd.DataFrame:
    r"""Errors of a forecast against the accounts, at current prices and the prices of the version.

    The error is :math:`e^{\text{V}}_{t_0}(t)` of @eq-fehler: forecast minus actual, divided by the
    actual value or, for the pay-as-you-go result and the fund, by the actual expenditure.

    Parameters
    ----------
    forecast : dict
        ``current`` and ``vintage``: one row per year with the columns of :data:`QUANTITIES`
        (from :func:`model_forecast` or :func:`bsv_forecast`), in million francs.
    start_year : int
        The last actual year of the forecast, :math:`t_0`.
    price_basis_year : int
        The price basis :math:`t^{\text{P}}` of the version.
    last_year : int
        The last year with actual values.

    Returns
    -------
    pandas.DataFrame
        One row per quantity, price basis and year after the start year: ``quantity``,
        ``price_basis``, ``year``, ``horizon``, ``forecast``, ``actual`` (million francs),
        ``error`` (share).
    """
    rows = []
    for basis, table in forecast.items():
        observed = actual_at(basis, price_basis_year)
        years = [int(y) for y in table.index if start_year < y <= last_year]
        for quantity in QUANTITIES:
            scale_column = "expenditure" if quantity in SHARE_OF_EXPENDITURE else quantity
            values = table.loc[years, quantity].to_numpy(dtype=float)
            references = observed.loc[years, quantity].to_numpy(dtype=float)
            scales = observed.loc[years, scale_column].to_numpy(dtype=float)
            for year, value, reference, scale in zip(
                years, values, references, scales, strict=True
            ):
                if np.isnan(value):
                    continue
                rows.append(
                    {
                        "quantity": quantity,
                        "price_basis": basis,
                        "year": year,
                        "horizon": year - start_year,
                        "forecast": value,
                        "actual": reference,
                        "error": (value - reference) / scale,
                    }
                )
    return pd.DataFrame(rows)


@cache
def bsv_reference() -> pd.DataFrame:
    """The reference values of the earlier versions of the BSV (:data:`BSV_FILES`).

    Returns
    -------
    pandas.DataFrame
        The rows of both files: ``vintage``, ``quantity``, ``price_basis``, ``year``, ``value``
        (million francs, percent for the assumptions).
    """
    return pd.concat([load_reference(path) for path in BSV_FILES], ignore_index=True)


def bsv_forecast(plan_run: PlanRun) -> dict[str, pd.DataFrame] | None:
    r"""The main series of the BSV version at current prices and at its own prices.

    At its own prices the values as published. At current prices: the file of the BSV where it
    published one, otherwise the values at its own prices times its price index :math:`I_p(t)`, 1
    in the price basis year :math:`t^{\text{P}}` and growing with the price assumption of the
    version (its last value holds for the later years).

    Parameters
    ----------
    plan_run : PlanRun
        The start year; ``bsv_vintage`` and ``price_basis_year`` name the version.

    Returns
    -------
    dict or None
        ``None`` if the reference files have no such version; otherwise ``current`` and
        ``vintage`` with one row per year and the columns of :data:`QUANTITIES` in million francs,
        empty (``NaN``) where the version has no value (the versions of 2024 only give the
        expenditure).
    """
    frame = bsv_reference()
    rows = frame[frame["vintage"].astype(str) == plan_run.bsv_vintage]
    if rows.empty:
        return None
    basis = plan_run.price_basis_year
    real = rows[rows["price_basis"] == f"Preise {basis}"]
    years = sorted(int(y) for y in real["year"].unique())
    prices = rows[rows["quantity"] == "inflation"].set_index("year")["value"].astype(float) / 100
    growth = pd.Series(
        [float(prices[prices.index <= y].iloc[-1]) if y > basis else 0.0 for y in years],
        index=years,
    )
    index = (1 + growth).cumprod()
    published = rows[rows["price_basis"] == "laufende Preise"]
    vintage = pd.DataFrame(index=pd.Index(years, name="year"))
    current = pd.DataFrame(index=pd.Index(years, name="year"))
    for quantity in QUANTITIES:
        at_vintage = real[real["quantity"] == quantity].set_index("year")["value"].astype(float)
        nominal = published[published["quantity"] == quantity].set_index("year")["value"]
        vintage[quantity] = at_vintage.reindex(years)
        current[quantity] = (
            nominal.astype(float).reindex(years) if len(nominal) else vintage[quantity] * index
        )
    return {"current": current, "vintage": vintage}


# --------------------------------------------------------------------------------------
# Test b: errors by horizon, thresholds, decomposition
# --------------------------------------------------------------------------------------


def run_errors(
    plan_run: PlanRun,
    plan: Plan,
    law: Law,
    actual: frozenset[Group] = frozenset(),
) -> pd.DataFrame:
    """The errors of one run of the model up to the last actual year.

    Parameters
    ----------
    plan_run : PlanRun
        The start year.
    plan : Plan
        The test plan (:func:`hindcast_inputs`).
    law : {"then", "later"}
        The law of the run.
    actual : frozenset of str
        The groups that keep the input of the back-calculation.

    Returns
    -------
    pandas.DataFrame
        The columns of :func:`errors` and ``source`` (``model``), ``start_year``, ``law``.
    """
    parameters = hindcast_inputs(plan_run, plan, law, actual, plan.last_actual_year)
    forecast = model_forecast(parameters, plan_run.price_basis_year)
    table = errors(forecast, plan_run.start_year, plan_run.price_basis_year, plan.last_actual_year)
    return table.assign(source="model", start_year=plan_run.start_year, law=law)


def bsv_errors(plan_run: PlanRun, plan: Plan) -> pd.DataFrame | None:
    """The errors of the main series of the BSV version.

    Parameters
    ----------
    plan_run : PlanRun
        The start year and its BSV version.
    plan : Plan
        The test plan (last actual year).

    Returns
    -------
    pandas.DataFrame or None
        The columns of :func:`errors` and ``source`` (``bsv``), ``start_year``, ``law``
        (``then``); ``None`` without such a version.
    """
    forecast = bsv_forecast(plan_run)
    if forecast is None:
        return None
    table = errors(forecast, plan_run.start_year, plan_run.price_basis_year, plan.last_actual_year)
    return table.assign(source="bsv", start_year=plan_run.start_year, law="then")


def errors_of_test_b(plan: Plan, actual: frozenset[Group] = frozenset()) -> pd.DataFrame:
    """The errors of every start year: the model under both laws and the BSV.

    Parameters
    ----------
    plan : Plan
        The test plan, or a variant of it (``index_from``, ``change``).
    actual : frozenset of str
        Groups of inputs the model takes from test a instead of the time; empty for the main
        run, ``{"trends"}`` for the variant with the trends of the base case (Entscheid V-3.7).

    Returns
    -------
    pandas.DataFrame
        One row per source, start year, law, price basis, quantity and year: the columns of
        :func:`errors` and ``source`` (``model``, ``bsv``), ``start_year``, ``law``.
    """
    frames = []
    for plan_run in plan.runs:
        frames += [run_errors(plan_run, plan, law, actual) for law in ("then", "later")]
        bsv = bsv_errors(plan_run, plan)
        if bsv is not None:
            frames.append(bsv)
    return pd.concat(frames, ignore_index=True)


@dataclass(frozen=True)
class ThresholdResult:
    """The verdict on one threshold of test b.

    Attributes
    ----------
    threshold : Threshold
        The threshold of the plan.
    passed : bool
        ``True`` if every value it covers lies within.
    rows : pandas.DataFrame
        The values it covers, one row per value, with ``limit`` and ``within``.
    passed_without_separate_years : bool or None
        The verdict without the years the plan shows separately (b2: 2020–2022), or ``None`` if
        it names none.
    """

    threshold: Threshold
    passed: bool
    rows: pd.DataFrame
    passed_without_separate_years: bool | None


def check_threshold(threshold: Threshold, table: pd.DataFrame) -> ThresholdResult:
    r"""Apply one threshold of the plan to the errors of test b (Entscheid V-3.11).

    ``every_error``: every error of the model with a horizon of the limit lies within it,
    :math:`|e^{\text{V}}_{t_0}(t_0 + H)|` at most the limit of the horizon :math:`H`.
    ``mean_absolute_by_horizon`` (@eq-b3): for each horizon :math:`H`, the mean absolute error of
    the model over the start years :math:`\mathcal S_H` that reach it and have a BSV version is at
    most the mean absolute error of the BSV of the same start years plus the margin
    (``margin_over_bsv``).

    Parameters
    ----------
    threshold : Threshold
        The threshold of the plan.
    table : pandas.DataFrame
        The errors of test b (:func:`errors_of_test_b`).

    Returns
    -------
    ThresholdResult
        The verdict and the values it covers. For ``every_error`` one row per error with
        ``limit`` and ``within``; for ``mean_absolute_by_horizon`` one row per horizon with
        ``start_years``, ``model``, ``bsv``, ``limit`` (shares) and ``within``.

    Raises
    ------
    ParameterError
        If the plan names a statistic the code does not know.
    """
    chosen = table[
        (table["quantity"] == threshold.quantity) & (table["price_basis"] == threshold.price_basis)
    ]
    if threshold.statistic == "every_error":
        model = chosen[(chosen["source"] == "model") & (chosen["law"] == threshold.law)]
        parts = []
        for horizons, limit in threshold.limits:
            part = model[model["horizon"].isin(horizons)].assign(limit=limit)
            parts.append(part.assign(within=part["error"].abs() <= limit))
        rows = pd.concat(parts, ignore_index=True)
        passed = bool(rows["within"].all())
        separate = None
        if threshold.separate_years:
            others = rows[~rows["year"].isin(threshold.separate_years)]
            separate = bool(others["within"].all())
        return ThresholdResult(threshold, passed, rows, separate)
    if threshold.statistic == "mean_absolute_by_horizon":
        bsv = chosen[chosen["source"] == "bsv"]
        model = chosen[(chosen["source"] == "model") & (chosen["law"] == threshold.law)]
        rows = []
        for horizon in threshold.horizons:
            ours = model[model["horizon"] == horizon]
            theirs = bsv[bsv["horizon"] == horizon]
            starts = sorted(set(ours["start_year"]) & set(theirs["start_year"]))
            if not starts:
                continue
            model_mae = float(ours[ours["start_year"].isin(starts)]["error"].abs().mean())
            bsv_mae = float(theirs[theirs["start_year"].isin(starts)]["error"].abs().mean())
            limit = bsv_mae + threshold.margin_over_bsv
            rows.append(
                {
                    "horizon": horizon,
                    "start_years": ", ".join(str(s) for s in starts),
                    "model": model_mae,
                    "bsv": bsv_mae,
                    "limit": limit,
                    "within": model_mae <= limit,
                }
            )
        frame = pd.DataFrame(rows)
        return ThresholdResult(threshold, bool(frame["within"].all()), frame, None)
    raise ParameterError(f"Schwelle «{threshold.id}»: unbekannte Statistik «{threshold.statistic}»")


def error_statistics(table: pd.DataFrame, horizons: tuple[int, ...]) -> pd.DataFrame:
    """Mean, mean absolute and largest error by source, law, price basis, quantity and horizon.

    Parameters
    ----------
    table : pandas.DataFrame
        The errors of test b (:func:`errors_of_test_b`).
    horizons : tuple of int
        The horizons to show.

    Returns
    -------
    pandas.DataFrame
        One row per source, law, price basis, quantity and horizon: ``runs`` (number of start
        years), ``mean``, ``mean_absolute``, ``largest`` (shares) and ``largest_start``.
    """
    rows = []
    keys = ["source", "law", "price_basis", "quantity"]
    for key, group in table[table["horizon"].isin(horizons)].groupby([*keys, "horizon"]):
        largest = group.iloc[int(np.argmax(group["error"].abs().to_numpy()))]
        rows.append(
            {
                **dict(zip([*keys, "horizon"], key, strict=True)),
                "runs": len(group),
                "mean": float(group["error"].mean()),
                "mean_absolute": float(group["error"].abs().mean()),
                "largest": float(largest["error"]),
                "largest_start": int(largest["start_year"]),
            }
        )
    return pd.DataFrame(rows)


def decomposition(plan_run: PlanRun, plan: Plan) -> pd.DataFrame:
    """Decomposition of the error of the run under the law of then (@eq-zerlegung, V-3.13).

    Step by step, the law, then the groups of :data:`DECOMPOSITION` take the input of test a, each
    in addition to the previous ones. A step's part is the contribution of the input of the time
    to the error: the error before the step minus the error after it. The rest (``rest``) is split
    the same way into the minimum pension by the rule instead of the ordinances and the trends up
    to the start year instead of those of the base case, and leaves the error of test a, in which
    every input is actual. The parts add up to the error of the run under the law of then. The
    law and each group are also replaced alone (``single``, same sign), to show how much the order
    matters.

    Parameters
    ----------
    plan_run : PlanRun
        The start year.
    plan : Plan
        The test plan.

    Returns
    -------
    pandas.DataFrame
        One row per component, price basis, quantity and year: ``component``, ``kind``
        (``step``, ``rest``, ``single``, ``total``), ``price_basis``, ``quantity``, ``year``,
        ``horizon``, ``error`` (share of the actual value or of the actual expenditure) and
        ``start_year``.
    """

    def keyed(law: Law, actual: frozenset[Group]) -> pd.Series:
        table = run_errors(plan_run, plan, law, actual)
        return table.set_index(["price_basis", "quantity", "year", "horizon"])["error"]

    start = keyed("then", frozenset())
    parts: list[tuple[str, str, pd.Series]] = [("total", "total", start)]
    previous = keyed("later", frozenset())
    parts.append(("law", "step", start - previous))
    for position, group in enumerate(DECOMPOSITION):
        current = keyed("later", frozenset(DECOMPOSITION[: position + 1]))
        parts.append((group, "step", previous - current))
        previous = current
    for group in REST:
        current = keyed(
            "later", frozenset(DECOMPOSITION) | frozenset(REST[: REST.index(group) + 1])
        )
        parts.append((group, "rest", previous - current))
        previous = current
    parts.append(("back_calculation", "rest", previous))
    parts.append(("law", "single", start - keyed("later", frozenset())))
    for group in GROUPS:
        parts.append((group, "single", start - keyed("then", frozenset({group}))))
    frames = [
        series.rename("error").reset_index().assign(component=name, kind=kind)
        for name, kind, series in parts
    ]
    return pd.concat(frames, ignore_index=True).assign(start_year=plan_run.start_year)


def fund_split(table: pd.DataFrame) -> pd.DataFrame:
    """The error of the fund split into its sources, without a run (@eq-fonds-zerlegung).

    The fund of a year is the fund of the start year plus the pay-as-you-go results and the
    investment results since then. The error of the fund is therefore the sum of the errors in
    the pay-as-you-go result, the sum of the errors in the investment result and a rest: the
    breaks of the accounting (:func:`accounting_breaks`), which the model does not have.

    Parameters
    ----------
    table : pandas.DataFrame
        Forecast and actual values of one run at current prices: one row per year with the
        columns ``pay_as_you_go_result``, ``investment_result`` and ``fund`` of the forecast and
        the same with the suffix ``_actual``, in million francs.

    Returns
    -------
    pandas.DataFrame
        One row per year: ``pay_as_you_go_result``, ``investment_result``, ``rest`` and ``fund``,
        in million francs (forecast minus actual).
    """
    gap = pd.DataFrame(index=table.index)
    for name in ("pay_as_you_go_result", "investment_result", "fund"):
        gap[name] = table[name] - table[f"{name}_actual"]
    split = pd.DataFrame(index=table.index)
    split["pay_as_you_go_result"] = gap["pay_as_you_go_result"].cumsum()
    split["investment_result"] = gap["investment_result"].cumsum()
    split["fund"] = gap["fund"]
    split["rest"] = split["fund"] - split["pay_as_you_go_result"] - split["investment_result"]
    return split


def accounting_breaks() -> pd.Series:
    r"""Years in which the actual fund changes by more than its results: breaks of the accounting.

    .. math::

        \Delta F^{\text{RL}}(t) = F(t) - F(t-1) - U(t) - K(t)

    with the fund :math:`F`, the pay-as-you-go result :math:`U` and the investment result
    :math:`K` of the operating accounts (test a, @eq-fonds-zerlegung). The new accounting of 2025
    restates 2024 (Entscheid V-2.3, Prüfschwelle der Rückrechnung und Rechnungslegung).

    Returns
    -------
    pandas.Series
        :math:`\Delta F^{\text{RL}}(t)` in million francs, only the years where it is not zero
        after rounding to
        one million.
    """
    table = actual_values()
    breaks = table["fund"].diff() - table["pay_as_you_go_result"] - table["investment_result"]
    return breaks[breaks.round().abs() > 0]


# --------------------------------------------------------------------------------------
# Test c and the new pensions of test a (c3)
# --------------------------------------------------------------------------------------


def rule_against_ordinances(plan: Plan) -> pd.DataFrame:
    """The minimum pension by the rule of the model against the ordinances (Entscheid V-3.12).

    Every input is actual except the minimum pension: from the start year on, the rule of the
    model adjusts it with the measured wages and prices, from where ``plan.index_from`` says.
    Compared with the ordinances, which test a takes as they are.

    Parameters
    ----------
    plan : Plan
        The test plan, or the variant with the rule of the base case.

    Returns
    -------
    pandas.DataFrame
        One row per start year and year after it: ``start_year``, ``year``, ``rule`` and
        ``ordinance`` in francs per month.
    """
    rule_groups: frozenset[Group] = frozenset(g for g in GROUPS if g != "minimum_pension")
    frames = []
    for plan_run in plan.runs:
        last = plan.last_actual_year
        by_rule = hindcast_inputs(plan_run, plan, "later", rule_groups, last)
        by_law = hindcast_inputs(plan_run, plan, "later", frozenset(GROUPS), last)
        rule = run(by_rule, "actual").yearly["minimum_pension"]
        ordinance = run(by_law, "actual").yearly["minimum_pension"]
        frames.append(
            pd.DataFrame(
                {
                    "start_year": plan_run.start_year,
                    "year": [int(y) for y in by_rule.years],
                    "rule": rule.to_numpy(dtype=float),
                    "ordinance": ordinance.to_numpy(dtype=float),
                }
            )
        )
    table = pd.concat(frames, ignore_index=True)
    return table[table["year"] > table["start_year"]].reset_index(drop=True)


def new_pension_levels(plan: Plan) -> pd.DataFrame:
    """The level of the new pensions in minimum pensions, model of test a against the statistics.

    Check c3 of the plan. For every start year of the back-calculation (test a) up to the last
    actual year: the level of the new pensions of the model (``new_pension_level_<sex>``) and of
    the statistics, the mean old-age pension of the 65-year-olds in Switzerland in December divided
    by the minimum pension of the year (tables ``old_age_pension_sums_switzerland`` and
    ``old_age_pensions_switzerland``).

    Parameters
    ----------
    plan : Plan
        The test plan.

    Returns
    -------
    pandas.DataFrame
        One row per start year, sex and year after the start year: ``start_year``, ``sex``,
        ``year``, ``horizon``, ``model`` and ``statistics`` (in minimum pensions) and
        ``deviation`` (model / statistics − 1).
    """
    rows = []
    for plan_run in plan.runs:
        parameters = hindcast_inputs(
            plan_run, plan, "later", frozenset(GROUPS), plan.last_actual_year
        )
        yearly = run(parameters, "actual").yearly
        counts = parameters.tables["old_age_pensions_switzerland"]
        sums = parameters.tables["old_age_pension_sums_switzerland"]
        age = ENTRY_AGE - counts.first_age
        for position, year in enumerate(int(y) for y in parameters.years):
            if position == 0:
                continue
            pension = float(parameters["minimum_pension"][position])
            for index, sex in enumerate(("men", "women")):
                mean = sums.at_year(year)[index, age] * THOUSAND / counts.at_year(year)[index, age]
                model = yearly[f"new_pension_level_{sex}"].to_numpy(dtype=float)[position]
                statistics = float(mean) / pension
                rows.append(
                    {
                        "start_year": plan_run.start_year,
                        "sex": sex,
                        "year": year,
                        "horizon": year - plan_run.start_year,
                        "model": model,
                        "statistics": statistics,
                        "deviation": model / statistics - 1,
                    }
                )
    return pd.DataFrame(rows)


@dataclass(frozen=True)
class ResultOfTestC:
    """The run of test c against the versions of the BSV of 2024 (Entscheid V-4.1).

    Attributes
    ----------
    expenditure : pandas.DataFrame
        One row per year from the start year to the last year: the expenditure of the model at
        the prices of the start year (``model``), of each variant of the plan (column named by its
        id) and of the BSV versions (``before_correction``, ``corrected``), in million francs.
    checks : dict
        The checks of c2: the expenditure of the last year (million francs) and the real growth of
        the last seven years of the model (share per year, @eq-c2), and whether each lies closer
        to the corrected version.
    """

    expenditure: pd.DataFrame
    checks: dict[str, float | bool]


C_VERSIONS = {"before_correction": "2024-05-22", "corrected": "2024-09-16"}
"""Columns of test c -> versions of the BSV of 2024 in the reference files."""
GROWTH_YEARS = 7
"""Years of the real growth in c2 (2033–2040)."""
WAGES_FROM = 2029
"""First year of the variant with the wage index of 16.9.2024 (the version of 22.5.2024 names
wages and prices only up to 2028)."""


def plan_run_of_test_c(plan: Plan) -> PlanRun:
    """The start year of test c as a run: the law of 2024, the BFS vintage of the plan.

    Parameters
    ----------
    plan : Plan
        The test plan (section ``test_c``).

    Returns
    -------
    PlanRun
        The run with the start year, the BFS vintage, the price basis and the cut-off date of
        test c, compared with the version of 22.5.2024.
    """
    section = plan.test_c
    compare = section["compare"]
    assert isinstance(compare, dict)
    return PlanRun(
        start_year=int(str(section["start_year"])),
        required=True,
        bfs_vintage=int(str(section["bfs_vintage"])),
        bsv_vintage=C_VERSIONS["before_correction"],
        price_basis_year=int(compare["price_basis_year"]),
        law_then=tuple(plan.reforms),
        knowledge=str(section["knowledge"]),
    )


def with_wages_of(
    parameters: ResolvedParameters, version: str, first_year: int
) -> ResolvedParameters:
    r"""The parameters with the wage index and prices of another BSV version from a year on.

    The real wage growth is :math:`(1 + \text{Lohnindex}) / (1 + \text{Preis}) - 1`, both of the
    version; the last value of the version holds for the later years.

    Parameters
    ----------
    parameters : ResolvedParameters
        The parameters of a run.
    version : str
        The BSV version (date ``YYYY-MM-DD``) in the reference files.
    first_year : int
        The first year that takes the values of the version.

    Returns
    -------
    ResolvedParameters
        The parameters with ``real_wage_growth`` and ``inflation`` (shares per year) of the
        version from ``first_year``.
    """
    frame = bsv_reference()
    rows = frame[frame["vintage"].astype(str) == version]
    wages = rows[rows["quantity"] == "wage_index_growth"].set_index("year")["value"] / 100
    prices = rows[rows["quantity"] == "inflation"].set_index("year")["value"] / 100
    values = dict(parameters.values)
    real = values["real_wage_growth"].copy()
    inflation = values["inflation"].copy()
    for position, year in enumerate(int(y) for y in parameters.years):
        if year < first_year:
            continue
        wage = float(wages[wages.index <= year].iloc[-1])
        price = float(prices[prices.index <= year].iloc[-1])
        real[position] = (1 + wage) / (1 + price) - 1
        inflation[position] = price
    return replace(parameters, values={**values, "real_wage_growth": real, "inflation": inflation})


def expenditure_with_flat_thirteenth(yearly: pd.DataFrame, twelfths: np.ndarray) -> np.ndarray:
    r"""The expenditure with the 13th old-age pension as a flat supplement of 8.33 percent.

    As the BSV computed it in 2024 and as the plan of test c says (Entscheid V-4.1): one twelfth
    of all old-age pensions of the year, in Switzerland and abroad, :math:`A_{13} = \kappa_{13} /
    12 \cdot A_{\text{AR}}`. It is the formula of the model (:func:`thirteenth_pension`,
    @eq-13-altersrente) without the pensions of those who die before December; the rest of the
    expenditure stays as the model computes it.

    Parameters
    ----------
    yearly : pandas.DataFrame
        The yearly results of a run (million francs).
    twelfths : numpy.ndarray
        :math:`\kappa_{13}`, the twelfths of the 13th pension by year (parameter
        ``thirteenth_pension_twelfths``).

    Returns
    -------
    numpy.ndarray
        The expenditure by year, in million francs.
    """
    items = ("switzerland", "abroad", "migration")
    old_age = (
        yearly[[f"old_age_pensions_{name}" for name in items]].to_numpy(dtype=float).sum(axis=1)
    )
    flat = thirteenth_pension(twelfths, old_age, np.zeros(len(old_age)))
    return (
        yearly["expenditure"].to_numpy(dtype=float)
        - yearly["thirteenth_pension"].to_numpy(dtype=float)
        + flat
    )


def c_expenditure(parameters: ResolvedParameters, basis: int, flat: bool) -> np.ndarray:
    """Expenditure of a run of test c at the prices of the basis year.

    Parameters
    ----------
    parameters : ResolvedParameters
        The parameters of the run.
    basis : int
        The price basis year (2023).
    flat : bool
        ``True`` for the 13th pension as a flat twelfth (:func:`expenditure_with_flat_thirteenth`),
        ``False`` for the mechanics of the model.

    Returns
    -------
    numpy.ndarray
        The expenditure by year, in million francs at the prices of ``basis``.
    """
    yearly = run(parameters, "actual").yearly
    nominal = (
        expenditure_with_flat_thirteenth(yearly, parameters["thirteenth_pension_twelfths"])
        if flat
        else yearly["expenditure"].to_numpy(dtype=float)
    )
    index = yearly["price_index"].to_numpy(dtype=float)
    position = int(np.flatnonzero(parameters.years == basis)[0])
    return nominal * index[position] / index


def real_growth(expenditure: pd.Series) -> float:
    r"""Mean real growth per year over the last :data:`GROWTH_YEARS` years of a series (@eq-c2).

    .. math::

        g^{\text{c2}} = \left(\frac{A(T)}{A(T - 7)}\right)^{1/7} - 1

    with the expenditure :math:`A` at the prices of one year and the last year :math:`T` (c2:
    2033–2040).

    Parameters
    ----------
    expenditure : pandas.Series
        The expenditure by year at the prices of one year.

    Returns
    -------
    float
        :math:`g^{\text{c2}}`, as a share per year.
    """
    values = expenditure.to_numpy(dtype=float)
    return float((values[-1] / values[-1 - GROWTH_YEARS]) ** (1 / GROWTH_YEARS) - 1)


def run_test_c(plan: Plan) -> ResultOfTestC:
    """Test c: the expenditure up to the last year of the plan against the versions of 2024.

    Main run: the inputs of the time (trends up to the start year) and the 13th old-age pension as
    a flat supplement of 8.33 percent. Variants of the plan: the 13th pension by the mechanics of
    the model, the wage index of 16.9.2024 from 2029, and the trends of the base case
    (Entscheid V-4.1, Test zum Fehler von 2024).

    Parameters
    ----------
    plan : Plan
        The test plan, or the variant with the rule of the base case.

    Returns
    -------
    ResultOfTestC
        The expenditure of every column by year and the checks of c2.
    """
    plan_run = plan_run_of_test_c(plan)
    parameters = hindcast_inputs(plan_run, plan, "later")
    basis = plan_run.price_basis_year
    table = pd.DataFrame(index=pd.Index([int(y) for y in parameters.years], name="year"))
    table["model"] = c_expenditure(parameters, basis, flat=True)
    table["thirteenth_mechanics"] = c_expenditure(parameters, basis, flat=False)
    wages = with_wages_of(parameters, C_VERSIONS["corrected"], WAGES_FROM)
    table["wage_after_2028"] = c_expenditure(wages, basis, flat=True)
    trends = hindcast_inputs(plan_run, plan, "later", frozenset({"trends"}))
    table["trends_2026"] = c_expenditure(trends, basis, flat=True)
    frame = bsv_reference()
    for column, version in C_VERSIONS.items():
        rows = frame[
            (frame["vintage"].astype(str) == version)
            & (frame["quantity"] == "expenditure")
            & (frame["price_basis"] == f"Preise {basis}")
        ]
        table[column] = rows.set_index("year")["value"].astype(float).reindex(table.index)
    checks_of_plan = {check["id"]: check for check in plan.test_c["checks"]}  # type: ignore[union-attr]
    c2 = checks_of_plan["c2"]
    level = float(table["model"].to_numpy(dtype=float)[-1])
    growth = real_growth(table["model"])
    targets = c2["expenditure_2040"]
    rates = c2["real_growth_2033_2040"]
    checks: dict[str, float | bool] = {
        "expenditure_last_year": level,
        "real_growth": growth,
        "expenditure_closer_to_corrected": abs(level - targets["corrected"])
        < abs(level - targets["before_correction"]),
        "growth_closer_to_corrected": abs(growth - rates["corrected"])
        < abs(growth - rates["before_correction"]),
    }
    return ResultOfTestC(table, checks)


# --------------------------------------------------------------------------------------
# Trends with the data up to the start year (Entscheid V-3.7)
# --------------------------------------------------------------------------------------

MINIMUM_PENSION_FILE = paths.REFERENCE_DIR / "ahv_minimalrente_2001_2026.csv"
"""Minimum pensions 2001–2026 (table AHV 5.1 of the BSV), francs per month."""
AGE_CUBE = "bfs_ahv_renten_alter"
"""Source id of the cube of the AHV statistics by age (mean pension in francs)."""
RESIDENCE_CUBE = "bfs_ahv_renten_wohnsitz_staatsangehoerigkeit"
"""Source id of the cube of the AHV statistics by residence (sum and number of pensions)."""
NEW_PENSION_YEARS = 5
"""The trend of the new pensions is the mean change of the last five years (Entscheid C-3.6)."""
NEW_PENSION_LAST_YEAR = {"men": 2024}
"""Last year of data for the trend of the new pensions, by sex (Entscheid C-3.6, point 1). In 2025
the wives draw a quarter of a year later under AHV 21, so the cut of the husbands comes later and
their new pension is higher. The model computes this itself (Entscheid C-3.12)."""
ABROAD_YEARS = 11
"""The trends abroad are the slope through the ratios of the last eleven years (Entscheid C-3.6)."""
TREND_DECIMALS = 4
"""The trends of the base case are rounded to four decimals (step of their slider)."""
CUBE_SEXES = {"men": "Mann", "women": "Frau"}
"""Sex in the model -> its label in the cubes of the AHV statistics."""
TOTAL_NATIONALITY = {"Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total"}
"""The cell of the cubes over all nationalities."""


@cache
def _cube(source_id: str) -> PxTable:
    """A cube of the AHV statistics in ``data/raw/``, read once."""
    sources, _, _ = _inputs_of_the_model()
    return read_px(raw_file(sources, source_id, paths.REPO_ROOT))


def trends_until(last_year: int) -> dict[str, float]:
    r"""The six trends of module C, measured by the rule of the base case up to a year.

    * New pensions (``new_pension_trend_<sex>``): :math:`(r_s(T) - r_s(T - 5)) / 5` with the mean
      old-age pension of the 65-year-olds in Switzerland in December divided by the minimum
      pension of the year (cube ``px-x-1305000000_103``, «Renten-Mittelwert in Franken»;
      minimum pensions of the table AHV 5.1 of the BSV; Entscheid C-3.6, point 2). For the men
      :math:`T` is 2024 at the latest (:data:`NEW_PENSION_LAST_YEAR`).
    * Pensions abroad (``abroad_pension_ratio_trend_<sex>`` for the sum,
      ``abroad_pension_count_ratio_trend_<sex>`` for the number): slope of the least-squares
      line through the ratio abroad to Switzerland of the old-age pensions in the eleven years
      up to :math:`T` (cube ``px-x-1305000000_101``; Entscheide C-3.6, point 3, and C-6.1).

    Each is rounded to four decimals, as in the base case. The base case leaves 2025 out of the
    line of the women abroad, because AHV 21 lowers that stock (Entscheid C-3.6, point 1); no
    window of the test against the past reaches 2025.

    Parameters
    ----------
    last_year : int
        :math:`T`, the last year of data (the start year of a run).

    Returns
    -------
    dict
        Name of the parameter -> trend per year (minimum pensions for the new pensions, ratio for
        the pensions abroad).

    Raises
    ------
    ParameterError
        If a cell the rule needs is missing, so that a trend has no value.
    """
    minimum = load_reference(MINIMUM_PENSION_FILE).set_index("year")["value"].astype(float)
    ages, places = _cube(AGE_CUBE), _cube(RESIDENCE_CUBE)
    trends: dict[str, float] = {}
    for sex, cube_sex in CUBE_SEXES.items():
        level = {}
        last = min(last_year, NEW_PENSION_LAST_YEAR.get(sex, last_year))
        for year in (last - NEW_PENSION_YEARS, last):
            cell = {
                **TOTAL_NATIONALITY,
                "Geschlecht": cube_sex,
                "Alter": f"{ENTRY_AGE} Jahre",
                "Beobachtungseinheit": "Renten-Mittelwert in Franken",
                "Jahr": str(year),
            }
            level[year] = float(ages.select(cell)) / float(minimum[year])
        change = (level[last] - level[last - NEW_PENSION_YEARS]) / NEW_PENSION_YEARS
        trends[f"new_pension_trend_{sex}"] = round(change, TREND_DECIMALS)
        years = np.arange(last_year - ABROAD_YEARS + 1, last_year + 1)
        for name, unit in (
            ("abroad_pension_ratio_trend", "Rentensumme in tausend Franken"),
            ("abroad_pension_count_ratio_trend", "Anzahl Renten"),
        ):
            ratios = []
            for year in years:
                cell = {
                    **TOTAL_NATIONALITY,
                    "Rententyp": "Altersrente",
                    "Geschlecht": cube_sex,
                    "Beobachtungseinheit": unit,
                    "Jahr": str(year),
                }
                abroad = float(places.select({**cell, "Wohnsitzstaat (Kategorie)": "Ausland"}))
                home = float(places.select({**cell, "Wohnsitzstaat (Kategorie)": "Schweiz"}))
                ratios.append(abroad / home)
            slope = float(np.polyfit(years, ratios, 1)[0])
            trends[f"{name}_{sex}"] = round(slope, TREND_DECIMALS)
    missing = [name for name, value in trends.items() if not np.isfinite(value)]
    if missing:
        raise ParameterError(
            f"Trends bis {last_year}: keine Zahl für {', '.join(missing)}; den Würfeln der "
            "AHV-Statistik fehlen Jahre des Fensters"
        )
    return trends
