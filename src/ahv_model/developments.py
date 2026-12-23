r"""Support points of a development and reforms of a law: how a setting changes a time path.

Method report: chapter «Unsicherheit», section «Stützpunkte und Reformen» (equations
@eq-stuetzpunkte and @eq-reform-uebergang). Both are ways for a slider of the website and for a
scenario file to change a time path without a jump.

**Support points** (Entscheid Q-2.12 (Stützpunkte für Entwicklungen)). A development, such as the
life expectancy, the fertility rate or the migration, has an official path :math:`S(t)` up to the
official horizon and an assumption that continues it. A setting gives its level :math:`L_k` in a
few years :math:`y_k`, usually 2055 (horizon of the BFS) and 2130 (last model year). The own path
is the official path plus a deviation :math:`D(t)` that passes through the deviations of the
support points, :math:`d_k = L_k - S(y_k)`:

.. math::

    D(t) = d_k + (d_{k+1} - d_k)\, g_k\!\left(\frac{t - y_k}{y_{k+1} - y_k}\right),
    \qquad y_k < t \le y_{k+1}

with :math:`y_0` the base year and :math:`d_0 = M - S(y_0)`, where :math:`M` is the last measured
level (the own path starts where the measurement stands, not where the official path starts; without
a measurement :math:`d_0 = 0`). The start at the measured level is a switch of the setting: by
default on with a support point up to the horizon, off with one after it (Entscheid Q-2.12, point
6). The first segment starts at once and slows down, :math:`g_0(x) = 1 - (1 - x)^2`, like the
distance between the variants of the BFS; every later segment starts and ends flat,
:math:`g_k(x) = 3x^2 - 2x^3`. Each segment arrives flat at its support point: the path has no jump
and no kink. If only the continuation has a support point, the official path stays up to its
horizon (:math:`d = 0` there). After the last support point the deviation stays, but the level in
the last model year stays inside the range of the continuation:
:math:`L_{\text{end}} = \min(\max(S(T) + d_{\text{last}}, L_{\min}), L_{\max})`.

**Reform** (Entscheid Q-2.13 (Reformen mit Startjahr und Übergang)). A law changes at a date,
sometimes with a transition, as the reference age of the women in AHV 21 by three months per
year. Up to the year before the start :math:`t_0` the path stays; from :math:`t_0` on it moves
from the value of the year before, :math:`r_0`, towards the new value :math:`v` by at most
:math:`s` per year, or at once without :math:`s`:

.. math::

    R(t) = r_0 + \operatorname{sign}(v - r_0)\,
        \min\bigl(|v - r_0|,\; s\,(t - t_0 + 1)\bigr), \qquad t \ge t_0

A reform may have several stages, each with its own value, start year and transition (Entscheid
Q-2.13, point 7): every stage applies the same formula to the path of the stages before it, so
:math:`r_0` is the value the path has reached in the year before the stage starts.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from itertools import pairwise

import numpy as np

Stage = tuple[float, int, float | None]
"""One stage of a reform: new value, start year, largest change per year (``None``: at once)."""


@dataclass(frozen=True)
class Supports:
    """The support points of one development (module docstring).

    Attributes
    ----------
    points : tuple[tuple[int, float], ...]
        The support points of the setting, ``(year, level)``, sorted by year; levels in the unit
        of the parameter.
    official_until : int | None
        The official horizon if the setting has no support point up to it: the official path
        stays unchanged up to that year. ``None`` otherwise.
    end_range : tuple[float, float]
        Smallest and largest level in the last model year (the range of the continuation).
    measured : float | None
        The last measured level, in the base year. The own path starts there, not at the official
        path (:math:`d_0 = M - S(y_0)`). ``None``: it starts at the official path (:math:`d_0 = 0`).
    """

    points: tuple[tuple[int, float], ...]
    official_until: int | None
    end_range: tuple[float, float]
    measured: float | None = None


def ease_out(x: np.ndarray) -> np.ndarray:
    r"""First segment of a deviation, :math:`g_0(x) = 1 - (1 - x)^2` (@eq-stuetzpunkte).

    Parameters
    ----------
    x : numpy.ndarray
        Position in the segment, 0 at its start and 1 at its end, without unit.

    Returns
    -------
    numpy.ndarray
        Share of the change of the segment reached, without unit; slope 0 at :math:`x = 1`.
    """
    return 1 - (1 - x) ** 2


def smooth_step(x: np.ndarray) -> np.ndarray:
    r"""Later segments of a deviation, :math:`g_k(x) = 3x^2 - 2x^3` (@eq-stuetzpunkte).

    Parameters
    ----------
    x : numpy.ndarray
        Position in the segment, 0 at its start and 1 at its end, without unit.

    Returns
    -------
    numpy.ndarray
        Share of the change of the segment reached, without unit; slope 0 at both ends.
    """
    return x * x * (3 - 2 * x)


def deviation(reference: np.ndarray, years: np.ndarray, supports: Supports) -> np.ndarray:
    r"""The deviation :math:`D(t)` of a setting from a path (@eq-stuetzpunkte).

    Entscheid Q-2.12 (Stützpunkte für Entwicklungen).

    Parameters
    ----------
    reference : numpy.ndarray
        :math:`S(t)`, the path without the setting, ``[year]``, in the unit of the parameter.
    years : numpy.ndarray
        Calendar years, ``[year]``; the first is the base year.
    supports : Supports
        The support points.

    Returns
    -------
    numpy.ndarray
        :math:`D(t)`, ``[year]``, in the unit of the parameter; in the base year :math:`d_0`
        (0 without a measured level).
    """
    at = {int(year): float(value) for year, value in zip(years, reference, strict=True)}
    first = 0.0 if supports.measured is None else supports.measured - at[int(years[0])]
    knots = [(int(years[0]), first)]
    if supports.official_until is not None:
        knots.append((supports.official_until, 0.0))
    knots += [(year, level - at[year]) for year, level in supports.points]
    last_year = int(years[-1])
    if knots[-1][0] < last_year:
        low, high = supports.end_range
        end = min(max(at[last_year] + knots[-1][1], low), high)
        knots.append((last_year, end - at[last_year]))
    result = np.zeros(len(years))
    result[0] = first
    for number, ((start, before), (end, after)) in enumerate(pairwise(knots)):
        inside = (years > start) & (years <= end)
        x = (years[inside] - start) / (end - start)
        shape = ease_out(x) if number == 0 else smooth_step(x)
        result[inside] = before + (after - before) * shape
    return result


def reform_path(
    own: np.ndarray, years: np.ndarray, value: float, start: int, per_year: float | None
) -> np.ndarray:
    r"""The path of a reform, :math:`R(t)` (@eq-reform-uebergang).

    Entscheid Q-2.13 (Reformen mit Startjahr und Übergang).

    Parameters
    ----------
    own : numpy.ndarray
        The path without the reform, ``[year]``, in the unit of the parameter.
    years : numpy.ndarray
        Calendar years, ``[year]``; ``start`` lies after the first.
    value : float
        :math:`v`, the new value, in the unit of the parameter.
    start : int
        :math:`t_0`, the first year with a changed value.
    per_year : float | None
        :math:`s`, the largest change per year, in the unit of the parameter per year; ``None``
        for a change at once.

    Returns
    -------
    numpy.ndarray
        :math:`R(t)`, ``[year]``, in the unit of the parameter.
    """
    before = years < start
    if per_year is None:
        return np.where(before, own, value)
    first = float(own[before][-1])
    moved = np.minimum(abs(value - first), per_year * (years - start + 1))
    return np.where(before, own, first + np.sign(value - first) * moved)


def staged_reform_path(own: np.ndarray, years: np.ndarray, stages: Iterable[Stage]) -> np.ndarray:
    r"""The path of a reform with one or several stages (@eq-reform-uebergang).

    Entscheid Q-2.13 (Reformen mit Startjahr und Übergang), point 7. Every stage applies
    :func:`reform_path` to the path of the stages before it; with one stage it is that function.

    Parameters
    ----------
    own : numpy.ndarray
        The path without the reform, ``[year]``, in the unit of the parameter.
    years : numpy.ndarray
        Calendar years, ``[year]``.
    stages : iterable of tuple
        The stages in the order of their start years: value, start year, change per year.

    Returns
    -------
    numpy.ndarray
        The path of the reform, ``[year]``, in the unit of the parameter.
    """
    path = own
    for value, start, per_year in stages:
        path = reform_path(path, years, value, start, per_year)
    return path
