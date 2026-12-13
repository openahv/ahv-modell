r"""Distribution of the old-age pensions by pension scale and level (decision C-3.3).

Method report, chapter «Leistungen», section «Rentenverteilung» (`@sec-rentenverteilung`).

A full pension (pension scale 44) needs contributions in every year from 21 to the reference age;
each missing year lowers the pension by one forty-fourth (Art. 38 AHVG, Art. 52 AHVV). The pension
register counts the old-age pensions by classes of the pension scale and shows how many reach the
minimum or the maximum pension of their scale. The model keeps the shares of the classes
:math:`k` fixed:

.. math::

    R_k(t) = R(t)\, \frac{R^{\text{obs}}_k}{\sum_j R^{\text{obs}}_j}

for the classes :math:`k` of the pension scale; the shares at the minimum and at the maximum
pension relate to the same total. The distribution does not act on the expenditure, which follows
from the mean pensions.
"""

from __future__ import annotations

import numpy as np

from ahv_model.parameters import ResolvedParameters

SCALE_CLASSES = ("scale_1_15", "scale_16_30", "scale_31_43", "scale_44")
"""Classes of the pension scale in the statistics; the last one is the full pension."""

PENSION_CLASSES = (*SCALE_CLASSES, "at_minimum", "at_maximum")
"""Classes of the distribution: by pension scale, and at the minimum or maximum of the scale."""

CLASS_LABELS = {
    "scale_1_15": "Rentenskalen 1 bis 15",
    "scale_16_30": "Rentenskalen 16 bis 30",
    "scale_31_43": "Rentenskalen 31 bis 43",
    "scale_44": "Vollrenten (Rentenskala 44)",
    "at_minimum": "Minimalrente ihrer Skala",
    "at_maximum": "Maximalrente ihrer Skala",
}
"""German labels of :data:`PENSION_CLASSES` for the yearly table."""


def distribution_columns(
    parameters: ResolvedParameters, count_in_switzerland: np.ndarray, count_abroad: np.ndarray
) -> dict[str, np.ndarray]:
    """Old-age pensions by pension scale and level, in Switzerland and abroad, per year.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the observed pensions of each class
        (``pensions_<class>_<place>``).
    count_in_switzerland : numpy.ndarray
        Old-age pensions in Switzerland in December, ``[year]``.
    count_abroad : numpy.ndarray
        Old-age pensions abroad in December, ``[year]``.

    Returns
    -------
    dict of str to numpy.ndarray
        Column ``pensions_<class>_<place>`` of the yearly table to pensions, ``[year]``.
    """
    all_pensions = {"switzerland": count_in_switzerland, "abroad": count_abroad}
    columns = {}
    for place, pensions in all_pensions.items():
        observed = np.array(
            [parameters.at_start(f"pensions_{name}_{place}") for name in PENSION_CLASSES]
        )
        by_class = pensions_by_class(pensions, observed, observed[: len(SCALE_CLASSES)].sum())
        for position, name in enumerate(PENSION_CLASSES):
            columns[f"pensions_{name}_{place}"] = by_class[:, position]
    return columns


def pensions_by_class(
    pensions: np.ndarray, observed: np.ndarray, observed_total: float
) -> np.ndarray:
    r"""Pensions in each class, :math:`R_k(t) = R(t)\, R^{\text{obs}}_k / R^{\text{obs}}`.

    Parameters
    ----------
    pensions : numpy.ndarray
        :math:`R(t)`, all old-age pensions, ``[year]``.
    observed : numpy.ndarray
        :math:`R^{\text{obs}}_k`, observed pensions of the classes, ``[class]``.
    observed_total : float
        :math:`R^{\text{obs}}`, observed pensions in the classes of the pension scale together.

    Returns
    -------
    numpy.ndarray
        Pensions, ``[year, class]``.
    """
    return pensions[:, None] * observed[None, :] / observed_total
