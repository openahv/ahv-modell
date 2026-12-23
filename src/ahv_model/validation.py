"""Thresholds and comparisons with the official projections (validation, stage 4).

The thresholds were fixed before any comparison (Entscheid V-1.1). Each names the decision of the
catalog that fixes it (D-4.1 for the BSV, A-4.1 for the BFS, V-2.3 for the back-calculation) and
the date. They live in ``validation/tolerances.yaml``; the validation code and the method report
read the same file, so they cannot drift apart.

* :func:`compare_population_with_bfs` compares module A with the scenarios of the BFS.
* :func:`compare_contributions_with_bsv` compares module B with the financial perspectives of
  the BSV; :func:`compare_wage_bill_with_bsv` and :func:`compare_fte_growth_with_bsv` compare two
  of its intermediate quantities (without threshold); :func:`explain_contribution_gap_with_bsv`
  splits the deviation of the contributions into its parts (Entscheid D-4.4) and
  :func:`contribution_gap_consequences` shows what it means for the pay-as-you-go result and the
  fund.
* :func:`compare_expenditure_with_bsv`, :func:`explain_expenditure_gap_with_bsv` and
  :func:`compare_minimum_pension_with_bsv` compare module C; :func:`expenditure_alternatives`
  shows the expenditure under the alternatives of ``parameters/scenarios/ausgaben_*.yaml``.

Module D is compared in :mod:`ahv_model.finance_comparison`.
"""

from __future__ import annotations

import datetime as dt
from dataclasses import replace
from enum import StrEnum
from functools import cache
from pathlib import Path
from typing import Literal, Self

import numpy as np
import pandas as pd
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from ahv_model import paths
from ahv_model.decisions import Decision
from ahv_model.demography import StartPopulation
from ahv_model.labour import fte_of_the_year
from ahv_model.model import run
from ahv_model.parameters import ParameterError, ResolvedParameters
from ahv_model.reference import load_reference
from ahv_model.sources import ID_PATTERN
from ahv_model.yaml_io import read_yaml

DECISION_CODE_PATTERN = r"^[GQABCDLV]-\d+\.\d+$"
"""Code of a decision in the catalog, e.g. ``D-4.1``."""

Scenario = Literal["base", "low", "high"]
"""Scenarios of the model that can be compared."""

START_FOR_BSV: StartPopulation = "bfs_scenario"
"""Start population of every comparison with the BSV: the BSV computes with the population
scenarios of the BFS, so with the same input the deviation measures the mechanics
(Entscheid D-4.2). The run with the observed population is shown next to it."""


class Measure(StrEnum):
    """How a deviation is measured (field ``measure`` of a tolerance)."""

    RELATIVE = "relative"
    """|model − reference| / |reference|"""
    SHARE_OF_EXPENDITURE = "share_of_expenditure"
    """|model − reference| / reference expenditure of the same year"""


class Tolerance(BaseModel):
    """Permitted deviation of one quantity from its reference (one entry of the tolerance file).

    The fields are described in the schema; ``limit`` is a share (0.01 = 1 %) of the reference
    or of the expenditure of the reference, as ``measure`` says.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str = Field(pattern=ID_PATTERN)
    quantity: str = Field(min_length=1, description="Grösse, auf Deutsch.")
    reference: str = Field(min_length=1, description="Vergleich mit (Quelle und Stand).")
    scenarios: list[Scenario] = Field(
        min_length=1, description="Szenarien des Modells, die verglichen werden."
    )
    first_year: int = Field(description="Erstes Vergleichsjahr.")
    last_year: int
    measure: Measure
    limit: float = Field(gt=0, description="Zulässige Abweichung als Anteil (0.01 = 1 %).")
    decision: str = Field(
        pattern=DECISION_CODE_PATTERN,
        description="Kürzel des Entscheids im Katalog, der die Toleranz festlegt (z. B. D-4.1).",
    )
    decided: dt.date = Field(description="Datum, an dem die Höhe festgelegt wurde.")
    note: str | None = None

    @property
    def years(self) -> list[int]:
        """The years of the comparison, from the first to the last."""
        return list(range(self.first_year, self.last_year + 1))

    @field_validator("scenarios", mode="after")
    @classmethod
    def _check_scenarios(cls, value: list[Scenario]) -> list[Scenario]:
        if len(set(value)) != len(value):
            raise ValueError("ein Szenario steht mehrmals")
        return value

    @model_validator(mode="after")
    def _check_years(self) -> Self:
        if self.first_year > self.last_year:
            raise ValueError(
                f"«first_year» {self.first_year} liegt nach «last_year» {self.last_year}"
            )
        return self


class Tolerances(BaseModel):
    """Content of ``validation/tolerances.yaml``."""

    model_config = ConfigDict(extra="forbid", frozen=True)

    schema_version: Literal[2]
    tolerances: list[Tolerance] = Field(min_length=1)

    @field_validator("tolerances", mode="after")
    @classmethod
    def _check_ids_unique(cls, value: list[Tolerance]) -> list[Tolerance]:
        ids = [tolerance.id for tolerance in value]
        repeated = sorted({i for i in ids if ids.count(i) > 1})
        if repeated:
            raise ValueError(f"Toleranz-ID mehrmals vergeben: {', '.join(repeated)}")
        return value


def load_tolerances(path: Path) -> Tolerances:
    """Load and check the tolerance file.

    Parameters
    ----------
    path : pathlib.Path
        The file, usually ``validation/tolerances.yaml``.

    Returns
    -------
    Tolerances
        The validated content.

    Raises
    ------
    pydantic.ValidationError
        If the file does not match the schema.
    """
    return Tolerances.model_validate(read_yaml(path))


def check_tolerances(tolerances: Tolerances, catalog: dict[str, Decision]) -> list[str]:
    """Check that the decision of every tolerance stands in the catalog (``uv run ahv check``).

    Parameters
    ----------
    tolerances : Tolerances
        The loaded tolerance file.
    catalog : dict[str, Decision]
        The decisions of the catalog by code (:func:`ahv_model.decisions.load_catalog`).

    Returns
    -------
    list[str]
        One problem line per decision that the catalog does not contain; empty if all exist.
    """
    return [
        f"  - Toleranz «{t.id}»: Entscheid {t.decision} steht nicht im Katalog"
        for t in tolerances.tolerances
        if t.decision not in catalog
    ]


# --------------------------------------------------------------------------------------
# Comparison of module A with the population scenarios of the BFS
# --------------------------------------------------------------------------------------

BFS_REFERENCE_FILE = paths.REFERENCE_DIR / "bfs_szenarien_2025.csv"
"""Population of the three scenarios of the BFS by age group (reference values)."""


def relative_deviation(model: pd.Series, reference: pd.Series) -> pd.Series:
    """Signed deviation ``(model − reference) / reference`` for the years of the reference.

    Parameters
    ----------
    model : pandas.Series
        Model values by year.
    reference : pandas.Series
        Reference values by year, same unit.

    Returns
    -------
    pandas.Series
        Deviation as a share (0.01 = 1 %), for the years of ``reference``.
    """
    return model.loc[reference.index] / reference - 1.0


def compare_population_with_bfs(
    parameters: ResolvedParameters, start: StartPopulation = "bfs_scenario"
) -> pd.DataFrame:
    """Compare the population of the model with the scenario of the BFS, year by year.

    Compared are the quantities that have a tolerance: the total and the age groups 20 to 64
    years and 65 years and older, in the years of the tolerance (Entscheid A-4.1
    (Prüfschwellen gegen die Bevölkerungsszenarien)). Method report: chapter «Demografie»,
    section «Abgleich mit dem BFS».

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario ``base``, ``low`` or ``high``.
    start : StartPopulation
        ``"bfs_scenario"`` starts the model with the population of the scenario of the BFS at
        the end of the base year; the tolerances apply to this run (Entscheid A-4.2
        (Startbestand für den Abgleich mit dem BFS)). ``"observed"`` starts with the observed
        population; that run is reported as well.

    Returns
    -------
    pandas.DataFrame
        One row per quantity and year with the columns ``quantity``, ``scenario``, ``year``,
        ``model`` and ``reference`` (persons), ``deviation`` (signed, as a share), ``limit``
        (share) and ``within``.
    """
    yearly = run(parameters, start).yearly
    reference = load_reference(BFS_REFERENCE_FILE)
    reference = reference[reference["scenario"] == parameters.official_scenario]
    parts = []
    for tolerance in load_tolerances(paths.TOLERANCES_FILE).tolerances:
        if tolerance.id not in yearly.columns or tolerance.id not in set(reference["quantity"]):
            continue
        lines = reference[
            (reference["quantity"] == tolerance.id)
            & reference["year"].between(tolerance.first_year, tolerance.last_year)
        ].set_index("year")["value"]
        deviation = relative_deviation(yearly[tolerance.id], lines)
        parts.append(
            pd.DataFrame(
                {
                    "quantity": tolerance.id,
                    "scenario": parameters.scenario,
                    "year": lines.index,
                    "model": yearly.loc[lines.index, tolerance.id].to_numpy(),
                    "reference": lines.to_numpy(),
                    "deviation": deviation.to_numpy(),
                    "limit": tolerance.limit,
                    "within": (deviation.abs() <= tolerance.limit).to_numpy(),
                }
            )
        )
    return pd.concat(parts, ignore_index=True)


# --------------------------------------------------------------------------------------
# Comparison of module B with the financial perspectives of the BSV
# --------------------------------------------------------------------------------------

BSV_REFERENCE_FILE = paths.REFERENCE_DIR / "bsv_finanzperspektiven_2026.csv"
"""Tables of the financial perspectives of the BSV (reference values)."""

BSV_PRICE_BASIS = "konstante Preise 2025"
"""Price basis of the comparison: the BSV publishes both; the model divides by its price index."""


def compare_contributions_with_bsv(
    parameters: ResolvedParameters, start: StartPopulation = START_FOR_BSV
) -> pd.DataFrame:
    """Compare the contributions of the model with those of the BSV, year by year.

    The model starts with the population of the scenario of the BFS, as the BSV does
    (:data:`START_FOR_BSV`, Entscheid D-4.2). Compared is the column
    ``contributions_2025_prices`` with the column «Beiträge» of the tables of the BSV at constant
    prices of 2025, current law, same scenario (Entscheid D-4.1).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario ``base``, ``low`` or ``high``. The threshold applies
        to ``base`` only.
    start : StartPopulation, optional
        The population the projection starts with.

    Returns
    -------
    pandas.DataFrame
        One row per year with the columns ``quantity``, ``scenario``, ``year``, ``model`` and
        ``reference`` (million francs at prices of 2025), ``deviation`` (signed share),
        ``limit`` and ``within``.
    """
    yearly = run(parameters, start).yearly
    return contribution_deviations(yearly, parameters.official_scenario, parameters.scenario)


def contribution_deviations(yearly: pd.DataFrame, scenario: str, label: str) -> pd.DataFrame:
    """The comparison of :func:`compare_contributions_with_bsv` from a finished run.

    Parameters
    ----------
    yearly : pandas.DataFrame
        The yearly table of a run.
    scenario : str
        The official scenario whose tables of the BSV apply (``base``, ``low``, ``high``).
    label : str
        The name of the scenario for the column ``scenario``.

    Returns
    -------
    pandas.DataFrame
        The rows of :func:`compare_contributions_with_bsv`.
    """
    tolerance = _contributions_tolerance()
    years = _contribution_years()
    lines = bsv_table("contributions", scenario)[years]
    model = yearly.loc[years, "contributions_2025_prices"]
    deviation = relative_deviation(yearly["contributions_2025_prices"], lines)
    return pd.DataFrame(
        {
            "quantity": tolerance.id,
            "scenario": label,
            "year": lines.index,
            "model": model.to_numpy(),
            "reference": lines.to_numpy(),
            "deviation": deviation.to_numpy(),
            "limit": tolerance.limit,
            "within": (deviation.abs() <= tolerance.limit).to_numpy(),
        }
    )


BSV_ASSUMPTIONS_FILE = paths.REFERENCE_DIR / "bsv_exogene_annahmen_2026.csv"
"""Exogenous assumptions of the financial perspectives of the BSV (reference values)."""

BSV_CURRENT_PRICES = "laufende Preise"
"""Price basis of the tables of the BSV for amounts that accumulate in the fund."""


def _contributions_tolerance() -> Tolerance:
    """The threshold of the contributions (Entscheid D-4.1)."""
    return tolerance_of("contributions")


@cache
def tolerance_of(tolerance_id: str) -> Tolerance:
    """One tolerance of ``validation/tolerances.yaml`` (read once per process).

    Parameters
    ----------
    tolerance_id : str
        The ``id`` of the tolerance, e.g. ``"fund"``.

    Returns
    -------
    Tolerance
        The tolerance with that ``id``.
    """
    tolerances = load_tolerances(paths.TOLERANCES_FILE).tolerances
    return next(tolerance for tolerance in tolerances if tolerance.id == tolerance_id)


def _contribution_years() -> list[int]:
    """The years of the comparison of module B with the BSV, from the tolerance file."""
    return _contributions_tolerance().years


@cache
def bsv_reference() -> pd.DataFrame:
    """The reference file of the financial perspectives of the BSV, read once per process.

    Callers filter it into new frames and never change it.

    Returns
    -------
    pandas.DataFrame
        The rows of :data:`BSV_REFERENCE_FILE`.
    """
    return load_reference(BSV_REFERENCE_FILE)


def bsv_table(quantity: str, scenario: str, price_basis: str = BSV_PRICE_BASIS) -> pd.Series:
    """One quantity of the tables of the BSV, current law, by year.

    Parameters
    ----------
    quantity : str
        The quantity of the reference file, e.g. ``"expenditure"``.
    scenario : str
        The scenario of the BSV (``base``, ``low``, ``high``).
    price_basis : str, optional
        :data:`BSV_PRICE_BASIS` (constant prices of 2025, the default) or
        :data:`BSV_CURRENT_PRICES`.

    Returns
    -------
    pandas.Series
        The values by year, million francs (or the unit of the quantity).
    """
    reference = bsv_reference()
    lines = reference[
        (reference["quantity"] == quantity)
        & (reference["variant"] == "geltende_ordnung")
        & (reference["price_basis"] == price_basis)
        & (reference["scenario"] == scenario)
    ]
    return lines.set_index("year")["value"].astype(float)


def _bsv_assumptions(scenario: str, years: list[int]) -> pd.DataFrame:
    """The exogenous assumptions of the BSV by year, as shares (the BSV gives percent).

    The BSV names 2026 to 2029, the mean of 2030 to 2039 and 2040; the mean applies to every
    year from 2030 to 2039.

    Returns
    -------
    pandas.DataFrame
        One row per year, one column per quantity (e.g. ``real_wage_growth``), shares per year.
    """
    assumptions = load_reference(BSV_ASSUMPTIONS_FILE)
    lines = assumptions[assumptions["scenario"] == scenario]
    columns: dict[str, list[float]] = {}
    for quantity in sorted(set(lines["quantity"])):
        rows = lines[lines["quantity"] == quantity]
        named = dict(zip(rows["year"].astype(int), rows["value"].astype(float), strict=True))
        columns[str(quantity)] = [
            named[max(named_year for named_year in named if named_year <= year)] / 100
            for year in years
        ]
    return pd.DataFrame(columns, index=years)


def _weighted_structural_factor(assumptions: pd.DataFrame, share_men: float) -> pd.Series:
    r"""Structural factors of men and women weighted with the share of the men in the AHV income.

    :math:`\theta^{\text{L}}\,\sigma^{\text{Str}}_m(t) + (1 - \theta^{\text{L}})\,
    \sigma^{\text{Str}}_f(t)` (parameter ``ahv_income_share_men``; Entscheid B-1.2), share per
    year.
    """
    return (
        share_men * assumptions["structural_factor_men"]
        + (1 - share_men) * assumptions["structural_factor_women"]
    )


def compare_wage_bill_with_bsv(parameters: ResolvedParameters) -> pd.DataFrame:
    r"""Compare the wage bill of the model with the one implied by the tables of the BSV.

    The BSV does not publish its «AHV-Lohnsumme», only the expenditure in percent of it, rounded
    to one decimal. The implied wage bill is :math:`W = A / (s / 100)` with the expenditure
    :math:`A` and the share :math:`s`; the rounding of :math:`s` alone makes it uncertain by
    :math:`\pm 0.05 / s` (about 0.4 percent). In 2025 it equals the contributions divided by the
    contribution rate within this band, so the model compares :math:`C(t) / \tau(t)` at prices of
    2025. No threshold applies; the comparison explains the one of the contributions.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.

    Returns
    -------
    pandas.DataFrame
        One row per year of the threshold of the contributions with the columns ``year``,
        ``model`` and ``reference`` (million francs at prices of 2025), ``deviation`` (signed
        share) and ``rounding`` (half width of the band, share).
    """
    years = _contribution_years()
    yearly = run(parameters, START_FOR_BSV).yearly.loc[years]
    expenditure = bsv_table("expenditure", parameters.official_scenario)[years]
    share = bsv_table("expenditure_share_of_wage_bill", parameters.official_scenario)[years]
    reference = expenditure / (share / 100)
    model = yearly["contributions_2025_prices"] / yearly["contribution_rate"]
    return pd.DataFrame(
        {
            "year": years,
            "model": model.to_numpy(),
            "reference": reference.to_numpy(),
            "deviation": (model / reference - 1).to_numpy(),
            "rounding": (0.05 / share).to_numpy(),
        }
    )


def compare_fte_growth_with_bsv(parameters: ResolvedParameters) -> pd.DataFrame:
    """Compare the growth of the labour volume in FTE with the assumption of the BSV.

    The BSV names the change of the labour force in FTE for 2026 to 2029, as a mean for 2030 to
    2039 and for 2040, in percent with one decimal. The model gives the growth of its labour
    volume (contributing residents, cross-border commuters and short-term residents) and of the
    resident labour force of all ages alone; for 2030 to 2039 the mean of the yearly growth rates.
    Both are the mean of the year, as the contributions count (Entscheid C-5.8).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.

    Returns
    -------
    pandas.DataFrame
        One row per period with the columns ``period``, ``volume`` and ``resident`` (growth of
        the model, share per year), ``reference`` (BSV, share per year) and ``difference``
        (volume minus reference, percentage points).
    """
    yearly = run(parameters, START_FOR_BSV).yearly
    volume = yearly["labour_volume_of_year_men"] + yearly["labour_volume_of_year_women"]
    at_the_end = yearly[["labour_force_fte_men", "labour_force_fte_women"]].to_numpy()
    resident = pd.Series(fte_of_the_year(parameters, at_the_end).sum(axis=1), index=yearly.index)
    assumptions = load_reference(BSV_ASSUMPTIONS_FILE)
    lines = assumptions[
        (assumptions["quantity"] == "labour_force_fte_growth")
        & (assumptions["scenario"] == parameters.official_scenario)
    ].sort_values("year")
    rows = []
    for year, period, value in zip(lines["year"], lines["period"], lines["value"], strict=True):
        first = int(year)
        last = int(str(period).split("-")[1]) if period else first
        span = list(range(first, last + 1))
        growth_volume = float((volume / volume.shift(1) - 1)[span].mean())
        growth_resident = float((resident / resident.shift(1) - 1)[span].mean())
        rows.append(
            {
                "period": str(period) if period else str(first),
                "volume": growth_volume,
                "resident": growth_resident,
                "reference": float(value) / 100,
                "difference": 100 * (growth_volume - float(value) / 100),
            }
        )
    return pd.DataFrame(rows)


def explain_contribution_gap_with_bsv(
    parameters: ResolvedParameters, start: StartPopulation = START_FOR_BSV
) -> pd.DataFrame:
    r"""Split the deviation of the contributions from the BSV into parts, year by year.

    Entscheid D-4.4. With :math:`C` the contributions of the model and :math:`C^{\mathrm{BSV}}`
    those of the BSV at prices of 2025, :math:`v(u)`, :math:`g_r(u)` and
    :math:`\sigma^{\text{Str}}_s(u)` the assumptions of the BSV (labour force in FTE, real wages,
    structural factor) and :math:`\theta^{\text{L}}` the share of the men in the AHV income
    (parameter ``ahv_income_share_men``):

    .. math::

        \frac{C(t)}{C^{\mathrm{BSV}}(t)} = (1 + d_0)\,(1 + d_V(t))\,(1 + d_B(t))\,(1 + d_R(t))

    * start :math:`1 + d_0 = C(t_0) / C^{\mathrm{BSV}}(t_0)`;
    * labour volume :math:`1 + d_V(t) = \dfrac{V(t) / V(t_0)}{\prod_{u \le t} (1 + v(u))}`, the
      labour volume of the model (mean of the year) against the assumption of the BSV;
    * the BSV itself :math:`1 + d_B(t) = \dfrac{C^{\mathrm{BSV}}(t_0) \prod_{u \le t} (1 + v(u))
      (1 + g_r(u))(1 + \theta^{\text{L}}\sigma^{\text{Str}}_m(u) + (1 - \theta^{\text{L}})
      \sigma^{\text{Str}}_f(u))}{C^{\mathrm{BSV}}(t)}`, its own assumptions against its
      contributions;
    * the rest :math:`d_R(t)`: what the model does differently with the same assumptions
      (factors by sex instead of the weighted mean, the allowance of working pensioners).

    Each assumption of the BSV has one decimal in percent; rounded alone it can move a path by
    :math:`\pm(1.0005^{\,n} - 1)` after :math:`n` years (column ``rounding``).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.
    start : StartPopulation, optional
        The population the projection starts with.

    Returns
    -------
    pandas.DataFrame
        One row per year of the threshold with the columns ``year``, ``deviation``, ``start``,
        ``volume``, ``bsv``, ``rest`` and ``rounding``, all as shares.
    """
    scenario = parameters.official_scenario
    years = _contribution_years()
    yearly = run(parameters, start).yearly
    model = yearly["contributions_2025_prices"].to_dict()
    paid = bsv_table("contributions", scenario).to_dict()
    base_year = int(parameters.years[0])
    projected = list(range(base_year + 1, years[-1] + 1))
    assumptions = _bsv_assumptions(scenario, projected)
    growth = assumptions["labour_force_fte_growth"].to_dict()
    wages = assumptions["real_wage_growth"].to_dict()
    structural = _weighted_structural_factor(
        assumptions, parameters.at_start("ahv_income_share_men")
    ).to_dict()
    volume = (yearly["labour_volume_of_year_men"] + yearly["labour_volume_of_year_women"]).to_dict()
    fte_path = own_path = 1.0
    rows = []
    for year in projected:
        fte_path *= 1 + growth[year]
        own_path *= (1 + growth[year]) * (1 + wages[year]) * (1 + structural[year])
        if year not in years:
            continue
        ratio = float(model[year]) / float(paid[year])
        at_start = float(model[base_year]) / float(paid[base_year])
        by_volume = float(volume[year]) / float(volume[base_year]) / fte_path
        by_bsv = float(paid[base_year]) * own_path / float(paid[year])
        rows.append(
            {
                "year": year,
                "deviation": ratio - 1,
                "start": at_start - 1,
                "volume": by_volume - 1,
                "bsv": by_bsv - 1,
                "rest": ratio / (at_start * by_volume * by_bsv) - 1,
                "rounding": (1 + 0.05 / 100) ** (year - base_year) - 1,
            }
        )
    return pd.DataFrame(rows)


def implied_structural_factor_of_bsv(parameters: ResolvedParameters) -> pd.DataFrame:
    r"""The structural factor that the tables of the BSV imply, year by year (Entscheid B-1.2).

    The BSV does not publish how it applies its structural factors. With its contributions
    :math:`C` at prices of 2025 and its assumptions :math:`v(t)` (labour force in FTE) and
    :math:`g_r(t)` (real wages), the factor it applied to the whole wage bill is

    .. math::

        \hat\sigma(t) = \frac{C(t)}{C(t - 1)\,(1 + v(t))\,(1 + g_r(t))} - 1,

    exact if the contribution rate stays the same (8.7 percent from 2025 to 2040). The rounding
    of :math:`v` and :math:`g_r` to one decimal makes it uncertain by about ±0.1 percentage
    points. The model weights the published factors of men and women with the share of the men
    in the AHV income :math:`\theta^{\text{L}}`:
    :math:`\theta^{\text{L}}\,\sigma^{\text{Str}}_m(t) + (1 - \theta^{\text{L}})\,
    \sigma^{\text{Str}}_f(t)`.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.

    Returns
    -------
    pandas.DataFrame
        One row per year of the threshold of the contributions with the columns ``year``,
        ``implied`` and ``weighted`` (shares per year).
    """
    scenario = parameters.official_scenario
    paid = bsv_table("contributions", scenario)
    years = _contribution_years()
    assumptions = _bsv_assumptions(scenario, years)
    weighted = _weighted_structural_factor(assumptions, parameters.at_start("ahv_income_share_men"))
    volume = assumptions["labour_force_fte_growth"].to_dict()
    wages = assumptions["real_wage_growth"].to_dict()
    rows = []
    for year in years:
        growth = float(paid[year]) / float(paid[year - 1])
        rows.append(
            {
                "year": year,
                "implied": growth / ((1 + volume[year]) * (1 + wages[year])) - 1,
                "weighted": float(weighted[year]),
            }
        )
    return pd.DataFrame(rows)


def contribution_gap_consequences(
    parameters: ResolvedParameters, start: StartPopulation = START_FOR_BSV
) -> pd.DataFrame:
    """What the deviation of the contributions from the BSV means for the result and the fund.

    At current prices: the contributions of the model minus those of the BSV in each year, as a
    share of the expenditure of the BSV in the same year (the measure of the tolerance of the
    pay-as-you-go result), and summed from the first year of the comparison on, as a share of
    the same expenditure (the measure of the tolerance of the fund). The sum leaves out interest
    and assumes that all other items equal those of the BSV; it shows the part of a deviation of
    the fund that the contributions alone cause.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.
    start : StartPopulation, optional
        The population the projection starts with.

    Returns
    -------
    pandas.DataFrame
        One row per year of the threshold of the contributions with the columns ``year``,
        ``difference`` (million francs), ``share`` and ``cumulated_share`` (shares of the
        expenditure) and ``limit_result`` and ``limit_fund`` (the limits of the thresholds).
    """
    scenario = parameters.official_scenario
    years = _contribution_years()
    yearly = run(parameters, start).yearly
    paid = bsv_table("contributions", scenario, BSV_CURRENT_PRICES)[years]
    expenditure = bsv_table("expenditure", scenario, BSV_CURRENT_PRICES)[years]
    difference = yearly.loc[years, "contributions"] - paid
    limits = {
        tolerance.id: tolerance.limit
        for tolerance in load_tolerances(paths.TOLERANCES_FILE).tolerances
    }
    return pd.DataFrame(
        {
            "year": years,
            "difference": difference.to_numpy(),
            "share": (difference / expenditure).to_numpy(),
            "cumulated_share": (difference.cumsum() / expenditure).to_numpy(),
            "limit_result": limits["pay_as_you_go_result"],
            "limit_fund": limits["fund"],
        }
    )


# --------------------------------------------------------------------------------------
# Module C: expenditure
# --------------------------------------------------------------------------------------

BSV_VARIANT_13TH = "finanzierung_13_altersrente"
"""Variant of the tables of the BSV that shows the cost of the 13th old-age pension."""


def compare_expenditure_with_bsv(
    parameters: ResolvedParameters, start: StartPopulation = START_FOR_BSV
) -> pd.DataFrame:
    """Compare the expenditure of the model with that of the BSV, year by year.

    Compared is the column ``expenditure_2025_prices`` with the column «Total Ausgaben» of the
    tables of the BSV at constant prices of 2025, current law, same scenario. The model starts
    with the population of the scenario of the BFS, as the BSV does (:data:`START_FOR_BSV`,
    Entscheid D-4.2); with ``start="observed"`` it starts with the observed population, the run
    shown next to it.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario ``base``, ``low`` or ``high``. The threshold applies
        to ``base`` only (Entscheid D-4.1).
    start : StartPopulation, optional
        The population the projection starts with.

    Returns
    -------
    pandas.DataFrame
        One row per year with the columns ``quantity``, ``scenario``, ``year``, ``model`` and
        ``reference`` (million francs at prices of 2025), ``deviation`` (signed share),
        ``limit`` and ``within``.
    """
    tolerance = tolerance_of("expenditure")
    yearly = run(parameters, start).yearly
    years = tolerance.years
    lines = bsv_table("expenditure", parameters.official_scenario)[years]
    deviation = relative_deviation(yearly["expenditure_2025_prices"], lines)
    return pd.DataFrame(
        {
            "quantity": tolerance.id,
            "scenario": parameters.scenario,
            "year": lines.index,
            "model": yearly.loc[years, "expenditure_2025_prices"].to_numpy(),
            "reference": lines.to_numpy(),
            "deviation": deviation.to_numpy(),
            "limit": tolerance.limit,
            "within": (deviation.abs() <= tolerance.limit).to_numpy(),
        }
    )


def explain_expenditure_gap_with_bsv(
    parameters: ResolvedParameters, start: StartPopulation = START_FOR_BSV
) -> pd.DataFrame:
    """Split the gap between the expenditure of the model and of the BSV, year by year.

    Entscheid D-4.4. The BSV publishes its total expenditure and, in the variant with the
    financing of the 13th old-age pension, the cost of that pension. So the gap has two parts
    that can be measured: the 13th old-age pension and everything else. Both at current prices.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario ``base``.
    start : StartPopulation, optional
        The population the projection starts with.

    Returns
    -------
    pandas.DataFrame
        One row per year 2026–2040: ``model`` and ``reference`` (total expenditure, million
        francs), ``gap`` (model minus reference), ``gap_thirteenth`` and ``gap_other`` (the two
        parts, million francs), and ``thirteenth_deviation`` (13th old-age pension, model
        relative to the BSV, share).
    """
    tolerance = tolerance_of("expenditure")
    years = tolerance.years
    yearly = run(parameters, start).yearly.loc[years]
    reference = bsv_table("expenditure", parameters.official_scenario, BSV_CURRENT_PRICES)[years]
    thirteenth = _bsv_thirteenth_pension(parameters.official_scenario)[years]
    gap = yearly["expenditure"] - reference
    gap_thirteenth = yearly["thirteenth_pension"] - thirteenth
    return pd.DataFrame(
        {
            "model": yearly["expenditure"],
            "reference": reference,
            "gap": gap,
            "gap_thirteenth": gap_thirteenth,
            "gap_other": gap - gap_thirteenth,
            "thirteenth_deviation": yearly["thirteenth_pension"] / thirteenth - 1,
        }
    )


def _bsv_thirteenth_pension(scenario: str) -> pd.Series:
    """Cost of the 13th old-age pension according to the BSV, by year, at current prices."""
    reference = bsv_reference()
    lines = reference[
        (reference["quantity"] == "thirteenth_pension_expenditure")
        & (reference["variant"] == BSV_VARIANT_13TH)
        & (reference["price_basis"] == BSV_CURRENT_PRICES)
        & (reference["scenario"] == scenario)
    ]
    return lines.set_index("year")["value"].astype(float)


def compare_minimum_pension_with_bsv(parameters: ResolvedParameters) -> pd.DataFrame:
    """Compare the minimum pension of the model with the assumptions of the BSV.

    The BSV names the minimum pension for single years and one mean for the period 2030 to
    2039; the model is averaged over the same years.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.

    Returns
    -------
    pandas.DataFrame
        One row per value of the BSV with the columns ``period`` (a year or «2030-2039»),
        ``model`` and ``reference`` in francs per month.
    """
    reference = load_reference(BSV_ASSUMPTIONS_FILE)
    lines = reference[
        (reference["quantity"] == "minimum_pension")
        & (reference["scenario"] == parameters.official_scenario)
    ]
    pension = run(parameters, START_FOR_BSV).yearly["minimum_pension"]
    periods = [str(period) for period in lines["period"]]
    years = [int(year) for year in lines["year"]]
    values = [float(value) for value in lines["value"]]
    rows = []
    for period, year, value in zip(periods, years, values, strict=True):
        if period:
            first, last = (int(part) for part in period.split("-"))
            rows.append((period, float(pension.loc[first:last].mean()), value))
        else:
            rows.append((str(year), float(pension.to_numpy()[year - int(pension.index[0])]), value))
    return pd.DataFrame(rows, columns=["period", "model", "reference"])


EXPENDITURE_ALTERNATIVE_FILES = "ausgaben_*.yaml"
"""Scenario files in ``parameters/scenarios/`` with the alternatives of the expenditure; their
number in the file name gives the order of the table."""


def _expenditure_alternatives() -> tuple[tuple[str, dict[str, float]], ...]:
    """Read the label and the values of each file of :data:`EXPENDITURE_ALTERNATIVE_FILES`.

    Each override of these files has one value (``value``), no time path. The files themselves
    are checked like every scenario file by ``uv run ahv check``.

    Returns
    -------
    tuple[tuple[str, dict[str, float]], ...]
        Per file in the order of the file names: its label and parameter -> value.

    Raises
    ------
    ParameterError
        If an override of such a file has no single value (e.g. a time path).
    """
    alternatives = []
    for path in sorted(paths.SCENARIOS_DIR.glob(EXPENDITURE_ALTERNATIVE_FILES)):
        raw = read_yaml(path)
        changes = {}
        for name, entry in raw["overrides"].items():
            if not isinstance(entry, dict) or entry.get("value") is None:
                raise ParameterError(
                    f"{path.name}: «{name}» braucht einen einzigen Wert (`value`); eine "
                    "Alternative der Ausgaben gilt in jedem Jahr gleich."
                )
            changes[name] = float(entry["value"])
        alternatives.append((str(raw["label"]), changes))
    return tuple(alternatives)


WITHOUT_CALIBRATION = ("Ohne Kalibrierungsfaktor", {"pension_calibration": 1.0})
"""The alternative without the calibration factor of the pensions: factor 1 means no factor. A
scenario file could set it as well, with one value for every year and never a path (Entscheid
V-1.4)."""

EXPENDITURE_ALTERNATIVES = (*_expenditure_alternatives(), WITHOUT_CALIBRATION)
"""Alternatives of the expenditure: label, then the parameters that take one value in every year;
the files of :data:`EXPENDITURE_ALTERNATIVE_FILES` in order, then :data:`WITHOUT_CALIBRATION`."""

HELPLESSNESS_ALTERNATIVE = (
    "Hilflosenentschädigung im festen Verhältnis zu den Altersrenten in der Schweiz"
)
"""Label of the alternative that needs no run of its own."""


def expenditure_alternatives(parameters: ResolvedParameters, years: list[int]) -> pd.DataFrame:
    r"""What the expenditure does when one assumption of module C takes another value.

    One run per alternative of :data:`EXPENDITURE_ALTERNATIVES`: the parameters of the file take
    the given value in every year, everything else stays as in the base case. The run starts
    with the population of the scenario of the BFS, like the comparison with the BSV. The last
    row needs no run. It lets the helplessness allowances :math:`H` grow like the old-age
    pensions in Switzerland :math:`R^{\text{CH}}` instead of like the population by age class
    (Entscheid C-7.1):

    .. math::

        H^{\text{alt}}(t) = H(2025)\, R^{\text{CH}}(t) / R^{\text{CH}}(2025), \qquad
        \text{deviation}(t) = \bigl(H^{\text{alt}}(t) - H(t)\bigr) / A(t)

    with the values of the base run. The other items of the expenditure do not change.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case; not changed.
    years : list[int]
        Years to report.

    Returns
    -------
    pandas.DataFrame
        One row for the base run and one per alternative with the column ``alternative``
        (label), one column per year of ``years`` with the deviation of the expenditure (current
        prices) from the base run, as a share of the expenditure of the base run, and the column
        ``within``: the number of years in which the expenditure lies within the threshold of the
        comparison with the BSV (no alternative changes the prices, so those of the base run
        apply).
    """
    base = run(parameters, START_FOR_BSV).yearly
    rows = [{"alternative": BASE_CASE, **_effect(base["expenditure"], base, years, parameters)}]
    for label, changes in EXPENDITURE_ALTERNATIVES:
        values = dict(parameters.values)
        for name, value in changes.items():
            values[name] = np.full(len(parameters.years), float(value))
        expenditure = run(replace(parameters, values=values), START_FOR_BSV).yearly["expenditure"]
        rows.append({"alternative": label, **_effect(expenditure, base, years, parameters)})
    allowances = base["helplessness_allowances"]
    pensions = base["old_age_pensions_switzerland"]
    allowances_alternative = allowances.iloc[0] * pensions / pensions.iloc[0]
    expenditure = base["expenditure"] + allowances_alternative - allowances
    rows.append(
        {"alternative": HELPLESSNESS_ALTERNATIVE, **_effect(expenditure, base, years, parameters)}
    )
    return pd.DataFrame(rows)


BASE_CASE = "Basisfall"
"""Label of the first row of the alternatives: the base run itself."""

YEARS_WITHIN = "within"
"""Column of the alternatives: years in which the expenditure lies within the threshold."""


def _effect(
    expenditure: pd.Series, base: pd.DataFrame, years: list[int], parameters: ResolvedParameters
) -> dict[int | str, float | int]:
    """Deviation from the base run by year and the number of years within the threshold.

    The threshold is that of :func:`compare_expenditure_with_bsv`: the expenditure at prices of
    2025 against that of the BSV. Both paths share the prices of the base run.

    Returns
    -------
    dict[int | str, float | int]
        Year -> deviation (share of the base run), and :data:`YEARS_WITHIN` -> number of years.
    """
    tolerance = tolerance_of("expenditure")
    compared = tolerance.years
    lines = bsv_table("expenditure", parameters.official_scenario)[compared]
    in_2025_prices = base["expenditure_2025_prices"] * expenditure / base["expenditure"]
    deviation = relative_deviation(in_2025_prices, lines)
    within = int((deviation.abs() <= tolerance.limit).sum())
    return {**_deviation_by_year(expenditure, base, years), YEARS_WITHIN: within}


def _deviation_by_year(
    expenditure: pd.Series, base: pd.DataFrame, years: list[int]
) -> dict[int, float]:
    """Deviation of an expenditure path from the base run, as a share of the base run, by year."""
    deviation = expenditure / base["expenditure"] - 1
    return {year: float(deviation.loc[year]) for year in years}
