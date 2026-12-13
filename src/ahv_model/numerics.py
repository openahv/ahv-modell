r"""Numerical helpers shared by the modules: no economics, no data.

The modules A to E hold formulas only and no numbers (Entscheid Q-2.1 (Arten von Parametern);
Entscheid G-3.2 (Vier getrennte Schichten)). The constants of a numerical method (number of
steps, precision) are neither empirical nor legal values; they live here.
"""

from __future__ import annotations

from collections.abc import Callable

import numpy as np

ROUNDING_TOLERANCE = 1e-9
"""Difference below which two numbers count as equal (accounting checks, end of a search).

Without unit. Most checks use it relative to the size of what they compare (a gap divided by the
population or the fund, a rest divided by the number of steps of a slider); :func:`solve_increasing`
uses it as an absolute difference in the unit of the function."""

THOUSAND = 1_000
"""Statistics give pension sums in thousand francs."""

MILLION = 1_000_000
"""Amounts of the accounts are in million francs."""

MAX_SECANT_STEPS = 50
"""Upper limit of steps in :func:`solve_increasing`; a smooth function needs fewer than ten."""


def solve_increasing(
    function: Callable[[np.ndarray], np.ndarray], target: np.ndarray
) -> np.ndarray:
    r"""Solve ``function(x) = target`` element by element for a smooth, increasing function.

    Secant method, starting from :math:`x_0 = 0` and :math:`x_1 = 1`. Each step draws a line
    through the last two points and takes the place where it meets the target:

    .. math::

        x_{n+1} = x_n - \bigl(f(x_n) - \text{target}\bigr)
            \cdot \frac{x_n - x_{n-1}}{f(x_n) - f(x_{n-1})}

    An element stops moving once ``|function(x) − target|`` is at most
    :data:`ROUNDING_TOLERANCE`. The model uses it to find the factor that brings the mortality
    table to a given life expectancy at birth (equation ``eq-faktor`` in
    ``docs/methodenbericht/a-demografie.qmd``; Entscheid A-2.3 (Lebenserwartung bei Geburt
    steuert die Sterblichkeit)).

    Parameters
    ----------
    function : Callable[[numpy.ndarray], numpy.ndarray]
        Takes an array ``x`` of the shape of ``target`` and returns ``f(x)`` of the same shape.
        It acts on each element on its own and increases with ``x``.
    target : numpy.ndarray
        The values to reach, in the unit of ``f(x)``.

    Returns
    -------
    numpy.ndarray
        ``x`` with ``function(x) ≈ target``, in the shape of ``target``.

    Raises
    ------
    ArithmeticError
        If an element has not arrived after :data:`MAX_SECANT_STEPS` steps (for example because
        the target cannot be reached or is not a number).
    """
    previous, current = np.zeros_like(target), np.ones_like(target)
    gap_previous, gap_current = function(previous) - target, function(current) - target
    for _ in range(MAX_SECANT_STEPS):
        moving = ~(np.abs(gap_current) <= ROUNDING_TOLERANCE)  # also True for NaN
        if not moving.any():
            return current
        slope = np.ones_like(target)
        np.divide(gap_current - gap_previous, current - previous, out=slope, where=moving)
        step = np.where(moving, gap_current / slope, 0)
        previous, gap_previous = current, gap_current
        current = current - step
        gap_current = function(current) - target
    raise ArithmeticError("Gleichung nicht gelöst: Zielwert nicht erreichbar oder keine Zahl")
