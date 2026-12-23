"""BSV reconstruction: whether the rounding of the published assumptions explains the BSV gap.

Entscheid D-4.5; method report, chapter «Finanzierung und Fonds», section «Abgleich mit dem BSV»,
paragraph «BSV-Nachbau».

The six published assumptions of the BSV that the model uses as input are shifted, each by a
fixed amount in every year from 2026 on: −0.05, 0 or +0.05 percentage points, inside the rounding
of the published values (0.1 points). Every combination is run: 3⁶ = 729 runs, no assumption about
the direction in which a threshold moves. A combination holds if every threshold of 2026–2040
holds (Entscheid D-4.1): expenditure, revenue without capital income, pay-as-you-go result and
fund at current prices and at prices of 2025, and the contributions at prices of 2025.

If a combination holds, a finer grid of 0.01 points follows (:func:`finer_search`). Among those
that hold, Entscheid D-4.5 picks the one with the smallest largest shift, then the smallest sum of
the absolute shifts, then the smallest use of a threshold. It is the scenario file
``bsv_nachbau.yaml``. If none holds, there is no reconstruction, and the report and the file show
the best attempt, the combination whose largest use of a threshold is smallest (Entscheid D-4.6).
"""

from __future__ import annotations

from dataclasses import dataclass, replace
from functools import cached_property
from itertools import groupby, product

import numpy as np
import pandas as pd

from ahv_model.finance_comparison import finance_deviations
from ahv_model.model import run
from ahv_model.parameters import ResolvedParameters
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

ROUNDED = SHIFTED[:2]
"""The assumptions that move the minimum pension. Its rounding to 5 francs makes steps, so the finer
search runs the model for every pair of their shifts; in the others the model is almost linear."""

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

FINE_STEP = 0.0001
"""0.01 percentage points: the step of the finer grid."""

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
    by_year : pandas.Series
        The deviations of 2026–2040 divided by their limits, with their sign, indexed by
        quantity, price basis and year; between −1 and 1 means within the threshold.
    """

    shifts: dict[str, float]
    by_year: pd.Series

    @cached_property
    def usage(self) -> pd.Series:
        """Largest absolute use of 2026–2040, indexed by quantity and price basis."""
        return self.by_year.abs().groupby(level=["quantity", "price_basis"]).max()

    @property
    def largest_use(self) -> float:
        """The largest use of any threshold."""
        return float(self.usage.max())

    @property
    def holds(self) -> bool:
        """Whether every threshold holds in every year."""
        return self.largest_use <= 1

    @property
    def largest_shift(self) -> float:
        """The largest absolute shift, as a share."""
        return max(abs(shift) for shift in self.shifts.values())

    @property
    def sum_of_shifts(self) -> float:
        """The sum of the absolute shifts, as a share."""
        return sum(abs(shift) for shift in self.shifts.values())


@dataclass(frozen=True)
class Reconstruction:
    """The result of :func:`search`.

    Attributes
    ----------
    attempts : list[Attempt]
        Every attempt of the grid of 0.05 percentage points (729 runs).
    chosen : Attempt or None
        The BSV reconstruction: the choice of Entscheid D-4.5 on the grid of 0.01 percentage
        points; None if no attempt holds.
    """

    attempts: list[Attempt]
    chosen: Attempt | None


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
    yearly = run(shifted(parameters, shifts), START_FOR_BSV).yearly
    finances = finance_deviations(yearly, parameters.official_scenario)
    quantity, basis = CONTRIBUTIONS
    contributions = contribution_deviations(yearly, parameters.official_scenario, "base").assign(
        quantity=quantity, price_basis=basis
    )
    rows = pd.concat([finances, contributions]).set_index(["quantity", "price_basis", "year"])
    return Attempt(shifts=shifts, by_year=rows["deviation"] / rows["limit"])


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
    return min(attempts, key=lambda a: (a.largest_use, a.sum_of_shifts))


def finer_search(parameters: ResolvedParameters, attempts: list[Attempt]) -> Attempt:
    r"""The BSV reconstruction on the grid of 0.01 percentage points (Entscheid D-4.5, point 4).

    From the smallest largest shift (0.01 points) upwards, every combination is a candidate whose
    predicted use of the thresholds is at most 1 plus the largest error of the prediction. Real
    runs decide, from the smallest sum of the shifts upwards. The prediction starts from a real
    run for the shifts of inflation and real wages alone (:data:`ROUNDED`) and adds the other four
    with fixed slopes, for every threshold and year:

    .. math::

        \hat u(s) = u(s_1, s_2, 0, 0, 0, 0) + \sum_{i=3}^{6} b_i\, s_i, \qquad
        b_i = \frac{\sum_k s_{ik}\, u_k}{\sum_k s_{ik}^2}

    with the sums over the attempts :math:`k` of the coarse grid, on which its error is measured.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case.
    attempts : list[Attempt]
        Every attempt of the grid of 0.05 percentage points; at least one of them holds.

    Returns
    -------
    Attempt
        Of the combinations that hold, the one with the smallest largest shift, then the smallest
        sum of the shifts, then the smallest largest use of a threshold.
    """
    steps = np.array([[a.shifts[name] for name in SHIFTED] for a in attempts]) / FINE_STEP
    uses = np.array([a.by_year.to_numpy() for a in attempts])
    others = steps[:, len(ROUNDED) :]
    slopes = others.T @ uses / (others**2).sum(axis=0)[:, None]
    centres = {
        tuple(np.rint(step[: len(ROUNDED)])): use
        for step, use, other in zip(steps, uses, others, strict=True)
        if not other.any()
    }
    predicted = np.array([centres[tuple(np.rint(step[: len(ROUNDED)]))] for step in steps])
    predicted += others @ slopes
    error = np.abs(np.abs(predicted).max(axis=1) - np.abs(uses).max(axis=1)).max()

    def run_with(combination: tuple[int, ...]) -> Attempt:
        shifts = {n: step * FINE_STEP for n, step in zip(SHIFTED, combination, strict=True)}
        return attempt(parameters, shifts)

    unshifted = (0,) * others.shape[1]
    for bound in range(1, round(LARGEST_SHIFT / FINE_STEP) + 1):
        one = range(-bound, bound + 1)
        rest = np.array(list(product(one, repeat=others.shape[1])))
        moves = rest @ slopes
        candidates = []
        for pair in product(one, repeat=len(ROUNDED)):
            if pair not in centres:
                centres[pair] = run_with((*pair, *unshifted)).by_year.to_numpy()
            near = np.abs(centres[pair] + moves).max(axis=1) <= 1 + error
            candidates += [(*pair, *(int(step) for step in row)) for row in rest[near]]
        candidates = [c for c in candidates if max(map(abs, c)) == bound]
        for _, group in groupby(sorted(candidates, key=_sum), key=_sum):
            holding = [a for a in map(run_with, group) if a.holds]
            if holding:
                return min(holding, key=lambda a: a.largest_use)
    raise AssertionError("the finer grid contains the coarse one, on which an attempt holds")


def _sum(combination: tuple[int, ...]) -> int:
    """The sum of the absolute shifts of a combination, in steps."""
    return sum(map(abs, combination))


def search(parameters: ResolvedParameters) -> Reconstruction:
    """Run the full grid and, if a combination holds, the finer search (Entscheid D-4.5).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case.

    Returns
    -------
    Reconstruction
        Every attempt of the grid, for the report, and the BSV reconstruction, if there is one.
    """
    attempts = grid(parameters)
    holds = any(a.holds for a in attempts)
    return Reconstruction(attempts, finer_search(parameters, attempts) if holds else None)
