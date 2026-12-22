"""BSV reconstruction: whether the rounding of the published assumptions explains the BSV gap.

Entscheid D-4.5; method report, chapter «Finanzierung und Fonds», section «Abgleich mit dem BSV»,
paragraph «BSV-Nachbau».

The six published assumptions of the BSV that the model uses as input are shifted, each by a
fixed amount in every year from 2026 on: −0.05, 0 or +0.05 percentage points, inside the rounding
of the published values (0.1 points). Every combination is run: 3⁶ = 729 runs, no assumption about
the direction in which a threshold moves. A combination holds if every threshold of 2026–2040
holds (Entscheid D-4.1): expenditure, revenue without capital income, pay-as-you-go result and
fund at current prices and at prices of 2025, and the contributions at prices of 2025.

If a combination holds, Entscheid D-4.5 picks among those that hold the one with the smallest
largest shift, then the one with the smallest sum of the absolute shifts, and refines it on a grid
of 0.01 points. Neither is built: :func:`search` stops with an error instead of reporting a coarse
result. No combination holds today, so there is no
reconstruction; the report and the scenario file ``bsv_nachbau.yaml`` show the best attempt, the
combination whose largest use of a threshold is smallest (Entscheid D-4.6).
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from itertools import product

import numpy as np
import pandas as pd

from ahv_model.finance_comparison import finance_deviations
from ahv_model.model import run
from ahv_model.parameters import ResolvedParameters
from ahv_model.texts import text
from ahv_model.validation import BSV_PRICE_BASIS, START_FOR_BSV, contribution_deviations

SHIFTED = (
    "inflation",
    "real_wage_growth",
    "structural_factor_men",
    "structural_factor_women",
    "vat_real_growth",
    "fund_real_return",
)
"""Published assumptions of the BSV that are inputs of the model (names of the parameters)."""

CONTINUATIONS = {
    "inflation": "inflation_after_2040",
    "real_wage_growth": "real_wage_growth_after_2040",
    "structural_factor_men": "structural_factor_men_after_2040",
    "structural_factor_women": "structural_factor_women_after_2040",
    "vat_real_growth": "vat_real_growth_after_2040",
    "fund_real_return": "fund_real_return_after_2040",
}
"""The continuations after 2040 take the value of 2040, so they move with it."""

ALONG = {"fund_real_return": ("fund_debt_real_interest",)}
"""Parameters that move with an assumption: the formula that meets the tables of the BSV computes a
negative capital with the same rate as a positive one (Entscheide D-2.3 and D-2.5)."""

LARGEST_SHIFT = 0.0005
"""±0.05 percentage points (as a share): inside the rounding of the published assumptions."""

STEPS = (-LARGEST_SHIFT, 0.0, LARGEST_SHIFT)
"""The shifts of one assumption on the grid, as shares."""

FIRST_SHIFTED_YEAR = 2026
"""The assumptions of the BSV apply from 2026; earlier values are measured."""

CONTRIBUTIONS = ("contributions", BSV_PRICE_BASIS)
"""Key of the threshold of the contributions in :attr:`Attempt.usage` (prices of 2025)."""


@dataclass(frozen=True)
class Attempt:
    """One combination of shifts and how far it uses the thresholds.

    Attributes
    ----------
    shifts : dict[str, float]
        Shift per assumption of :data:`SHIFTED`, as a share (0.0005 = 0.05 percentage points).
    usage : pandas.Series
        Largest deviation of 2026–2040 divided by its limit, indexed by quantity and price
        basis; at most 1 means within the threshold in every year.
    """

    shifts: dict[str, float]
    usage: pd.Series

    @property
    def holds(self) -> bool:
        """Whether every threshold holds in every year."""
        return bool((self.usage <= 1).all())

    @property
    def largest_shift(self) -> float:
        """The largest absolute shift, as a share."""
        return max(abs(shift) for shift in self.shifts.values())

    @property
    def sum_of_shifts(self) -> float:
        """The sum of the absolute shifts, as a share."""
        return sum(abs(shift) for shift in self.shifts.values())


def shifted(parameters: ResolvedParameters, shifts: dict[str, float]) -> ResolvedParameters:
    """Shift each assumption from 2026 on, together with its continuation after 2040.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case.
    shifts : dict[str, float]
        Shift per assumption of :data:`SHIFTED`, as a share per year.

    Returns
    -------
    ResolvedParameters
        The parameters with the shifted paths; values up to 2025 are unchanged.
    """
    values = dict(parameters.values)
    moved = parameters.years >= FIRST_SHIFTED_YEAR
    for name, shift in shifts.items():
        for target in (name, CONTINUATIONS[name], *ALONG.get(name, ())):
            values[target] = np.where(moved, values[target] + shift, values[target])
    return replace(parameters, values=values)


def attempt(parameters: ResolvedParameters, shifts: dict[str, float]) -> Attempt:
    """Run the model with the shifts once and measure every threshold of 2026–2040.

    The run starts with the population of the scenario of the BFS (:data:`START_FOR_BSV`,
    Entscheid D-4.2).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case.
    shifts : dict[str, float]
        Shift per assumption of :data:`SHIFTED`, as a share; ``{}`` runs the parameters as they
        are.

    Returns
    -------
    Attempt
        The shifts and the use of each threshold.
    """
    moved = shifted(parameters, shifts)
    yearly = run(moved, START_FOR_BSV).yearly
    finances = finance_deviations(yearly, parameters.official_scenario)
    largest = (
        finances.assign(usage=finances["deviation"].abs() / finances["limit"])
        .groupby(["quantity", "price_basis"])["usage"]
        .max()
    )
    contributions = contribution_deviations(yearly, parameters.official_scenario, "base")
    usage = contributions["deviation"].abs() / contributions["limit"]
    largest[CONTRIBUTIONS] = float(usage.max())
    return Attempt(shifts=shifts, usage=largest)


def grid(parameters: ResolvedParameters) -> list[Attempt]:
    """Run every combination of −0.05, 0 and +0.05 percentage points per assumption.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case.

    Returns
    -------
    list[Attempt]
        One attempt per combination, 3⁶ = 729.
    """
    return [
        attempt(parameters, dict(zip(SHIFTED, combination, strict=True)))
        for combination in product(STEPS, repeat=len(SHIFTED))
    ]


def best_attempt(attempts: list[Attempt]) -> Attempt:
    """The combination whose largest use of a threshold is smallest (for the report).

    Ties go to the smaller sum of the absolute shifts.

    Parameters
    ----------
    attempts : list[Attempt]
        Attempts of the grid.

    Returns
    -------
    Attempt
        The best attempt.
    """
    return min(attempts, key=lambda a: (float(a.usage.max()), a.sum_of_shifts))


def search(parameters: ResolvedParameters) -> list[Attempt]:
    """Run the full grid and stop if a combination holds (Entscheid D-4.5, point 4).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case.

    Returns
    -------
    list[Attempt]
        Every attempt of the grid, for the report; none of them holds.

    Raises
    ------
    NotImplementedError
        If a combination holds: the finer grid of 0.01 percentage points and the choice among
        the combinations that hold are then needed and not built.
    """
    attempts = grid(parameters)
    if any(a.holds for a in attempts):
        raise NotImplementedError(text("reconstruction_finer_grid_needed"))
    return attempts
