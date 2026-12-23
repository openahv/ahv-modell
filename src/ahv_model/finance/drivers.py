r"""Drivers of the change of the pay-as-you-go result between two years (analysis, no rating).

Two splits, each for its own table, neither enters the projection:

* :func:`drivers_of_result` splits the change in million francs at prices of 2025 (chapter
  «Finanzierung und Fonds», section «Treiber des Umlageergebnisses 2030–2040»);
* :func:`drivers_of_share` splits the change of the result in percent of the expenditure into
  factors (chapter «Unsicherheit», 2040–2130; Entscheid L-3.3).

**In francs.** At prices of 2025, so that inflation alone moves nothing. The change of the
pay-as-you-go result is the sum of the changes of its parts:

.. math::

    \Delta U = \Delta C + \Delta E^{\text{Bund}} + \Delta E^{\text{MWST}} + \Delta E^{\text{übrige}}
        - \Delta A

The expenditure is the number of old-age pensions :math:`R = R^{\text{CH}} + R^{\text{A}}` (in
Switzerland and abroad, mean of the year, Entscheid C-5.8) times the expenditure per old-age pension
:math:`\bar a = A / R`, which holds the level of the pensions and every other expenditure
(survivors, helplessness allowances, other expenses). Its change splits exactly with the mean of
the two years (midpoint rule):

.. math::

    \Delta A = \tfrac12 (\bar a_1 + \bar a_2)\, \Delta R + \tfrac12 (R_1 + R_2)\, \Delta \bar a

The contributions :math:`C` follow the wage bill (module B); the federal contribution is a share
of the expenditure, so it offsets part of :math:`\Delta A`.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

PENSION_COUNTS = (
    "old_age_pensioners_mean_switzerland_men",
    "old_age_pensioners_mean_switzerland_women",
    "old_age_pensioners_mean_abroad_men",
    "old_age_pensioners_mean_abroad_women",
)
"""Old-age pensions, mean of the year, by place and sex (module C)."""


def drivers_of_result(yearly: pd.DataFrame, first: int, last: int) -> pd.Series:
    """Split the change of the pay-as-you-go result from ``first`` to ``last``, in francs.

    Formulas in the module docstring.

    Parameters
    ----------
    yearly : pandas.DataFrame
        The yearly table of :func:`ahv_model.model.run`.
    first : int
        The first year.
    last : int
        The last year.

    Returns
    -------
    pandas.Series
        Million francs at prices of 2025: ``pensioners`` and ``pension_level`` (each with the
        sign it has in the result, so more pensioners is negative; ``pension_level`` is the
        expenditure per old-age pension and holds every item of the expenditure),
        ``wage_bill``, ``federal_contribution``, ``vat``, ``other_revenue`` and their sum
        ``total``, which equals the change of the pay-as-you-go result.
    """
    years = list(yearly.index)
    price = yearly["price_index"]
    real = yearly.div(price, axis=0)
    count = yearly[list(PENSION_COUNTS)].sum(axis=1)
    per_pension = real["expenditure"] / count
    mean_per_pension = (per_pension[first] + per_pension[last]) / 2
    mean_count = (count[first] + count[last]) / 2

    def change(column: str) -> float:
        values = real[column].to_numpy()
        return float(values[years.index(last)] - values[years.index(first)])

    parts = pd.Series(
        {
            "pensioners": -mean_per_pension * float(count[last] - count[first]),
            "pension_level": -mean_count * float(per_pension[last] - per_pension[first]),
            "wage_bill": change("contributions"),
            "federal_contribution": change("federal_contribution"),
            "vat": change("vat_revenue"),
            "other_revenue": change("casino_levy") + change("other_revenue"),
        }
    )
    parts["total"] = parts.sum()
    return parts


SHARE_PARTS = (
    "workers",
    "structure",
    "indexation",
    "pension_level",
    "rate",
    "federal",
    "vat",
    "other",
)
"""Parts of the change of the pay-as-you-go result in percent of the expenditure, in order."""


def drivers_of_share(yearly: pd.DataFrame, first: int, last: int) -> pd.Series:
    r"""Split the change of the pay-as-you-go result in percent of the expenditure into factors.

    Entscheid L-3.3. With :math:`u = U / A = (C + E^{\text{Bund}} + E^{\text{MWST}} +
    E^{\text{übrige}}) / A - 1`, the contributions per expenditure split into factors, with the
    labour volume :math:`V` and the number of old-age pensions :math:`R = R^{\text{CH}} +
    R^{\text{A}}`, both the mean of the year, the AHV income :math:`L`, the wage index :math:`I_L`
    and the minimum pension :math:`m_{\min}`:

    .. math::

        \frac{C}{A} = \frac{C}{L} \cdot \frac{V}{R} \cdot \frac{L}{V\,I_L}
            \cdot \frac{I_L}{m_{\min}} \cdot \frac{m_{\min}\,R}{A}

    contribution rate, workers per pension (demography), income per FTE against the wage index
    (structural factor), wage index against the minimum pension (mixed index) and expenditure per
    pension in minimum pensions (pension level, survivors, other expenses). The change of
    :math:`C/A` is split in proportion to the change of the logarithm of each factor (exact):
    each factor gets the logarithmic mean of :math:`C/A` in both years times the change of its
    logarithm. The other revenues count with the change of their share of the expenditure.

    Parameters
    ----------
    yearly : pandas.DataFrame
        The yearly table of :func:`ahv_model.model.run`.
    first : int
        The first year.
    last : int
        The last year, after ``first``.

    Returns
    -------
    pandas.Series
        Percentage points of the expenditure, by :data:`SHARE_PARTS`, and their sum ``total``,
        which equals the change of :math:`100\,U / A`.

    Raises
    ------
    ValueError
        If ``last`` is not after ``first``.
    """
    if last <= first:
        raise ValueError(f"Zerlegung: das Jahr {first} muss vor {last} liegen")
    at = yearly.loc[[first, last]]
    expenditure = at["expenditure"]
    count = at[list(PENSION_COUNTS)].sum(axis=1)
    volume = at["labour_volume_of_year_men"] + at["labour_volume_of_year_women"]
    factors = {
        "workers": volume / count,
        "structure": at["ahv_income"] / (volume * at["wage_index"]),
        "indexation": at["wage_index"] / at["minimum_pension"],
        "pension_level": at["minimum_pension"] * count / expenditure,
        "rate": at["contributions"] / at["ahv_income"],
    }
    share = at["contributions"] / expenditure
    change = float(share[last] - share[first])
    log_change = float(np.log(share[last] / share[first]))
    mean = change / log_change if log_change != 0 else float(share[first])  # logarithmic mean
    parts = {name: 100 * mean * float(np.log(f[last] / f[first])) for name, f in factors.items()}
    for name, column in (("federal", "federal_contribution"), ("vat", "vat_revenue")):
        ratio = at[column] / expenditure
        parts[name] = 100 * float(ratio[last] - ratio[first])
    other = (at["casino_levy"] + at["other_revenue"]) / expenditure
    parts["other"] = 100 * float(other[last] - other[first])
    result = pd.Series(parts)
    result["total"] = result.sum()
    return result
