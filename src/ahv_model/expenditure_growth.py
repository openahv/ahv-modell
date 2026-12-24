r"""Where the growth of the expenditure of the AHV comes from (decision C-4.6).

Method report, chapter «Leistungen», section «Woraus das Ausgabenwachstum besteht»
(`@sec-ausgabenwachstum`, equations `@eq-wachstum-produkt` and `@eq-wachstum-zerlegung`).

The expenditure of a year, :math:`A(t)`, is the whole outlay of the AHV, so «100 percent of the
expenditure» (the guideline of Art. 107 para. 3 AHVG) contains everything that makes the outlay
grow: the pension adjustment (the mixed index), the number of pensions, the level of the pensions
and the 13th old-age pension. This module splits the change since the base year
:math:`A(t) - A(t_0)` into these causes. It reads only the yearly table of a run and adds no
assumption.

**Identity behind the split.** Every pension of the model is twelve monthly pensions of the mean
stock of the year in minimum pensions (decisions C-5.2 and C-5.8), so the amount of a benefit
:math:`j` that follows the minimum pension :math:`m_{\min}` is the product of the index of the
minimum pension and a volume at the minimum pension of the base year:

.. math::

    A_j(t) = I(t)\, V_j(t), \qquad I(t) = \frac{m_{\min}(t)}{m_{\min}(t_0)}, \qquad
    I(t) = \underbrace{\frac{I_p(t)}{I_p(t_0)}}_{\text{prices}}\cdot
    \underbrace{\frac{I(t)\, I_p(t_0)}{I_p(t)}}_{\text{beyond prices}}

with the consumer price index :math:`I_p`. The volume of the old-age pensions is the mean number of
pensions of the year :math:`\bar N_j(t)` times the mean pension in minimum pensions
:math:`\bar r_j(t) = V_j(t) / \bar N_j(t)`. The number has to follow the same rule as the amount:
with the number of December the growth over the year would count as a higher mean pension. The
benefits that do not follow the minimum pension (the transition supplements) have :math:`I = 1`.

**Exact split.** A change of a product of factors splits into one share per factor with the
logarithmic mean :math:`L(a, b) = (a - b) / (\ln a - \ln b)` (LMDI-I, Ang 2004):

.. math::

    A_j(t) - A_j(t_0) = L\bigl(A_j(t), A_j(t_0)\bigr)\,\sum_k \ln \frac{x_k(t)}{x_k(t_0)}

with the factors :math:`x_k` of the benefit. The shares add up to the change without a rest.
The 13th old-age pension did not exist in the base year (:math:`A_j(t_0) = 0`); the logarithmic
mean is undefined there, so the whole amount counts as its own cause.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

BASE_COLUMNS = (
    "old_age_pensions_switzerland",
    "old_age_pensions_abroad",
    "survivor_pensions",
    "child_pensions",
    "transition_supplements",
    "thirteenth_pension",
    "helplessness_allowances",
    "other_expenditure",
)
"""The columns of the yearly table that add up to ``expenditure`` in a run without reform lever."""

INDEXED = tuple(column for column in BASE_COLUMNS if column != "transition_supplements")
"""The benefits that follow the minimum pension; the transition supplements are fixed amounts."""

COUNTS = {
    "old_age_pensions_switzerland": (
        "old_age_pensioners_mean_switzerland_men",
        "old_age_pensioners_mean_switzerland_women",
    ),
    "old_age_pensions_abroad": (
        "old_age_pensioners_mean_abroad_men",
        "old_age_pensioners_mean_abroad_women",
    ),
}
"""Old-age pensions -> the columns with the mean number of pensions of the year."""

CAUSES = (
    "prices",
    "beyond_prices",
    "pensioners",
    "mean_pension",
    "thirteenth_pension",
    "other",
)
"""The causes, in the order the website shows them: the pension adjustment by prices and beyond
prices (the share of wages in the mixed index), more old-age pensions, a higher mean pension, the
13th old-age pension, and all other benefits and expenditure. The payments into the pots of a reform
and their relief are a cause of their own, ``pots`` (:func:`growth_causes`)."""


SMALLEST_POT = 1e-3
"""Million francs (a thousand francs) below which the rest is rounding and no payment to a pot."""


def logarithmic_mean(now: np.ndarray, before: float) -> np.ndarray:
    r"""The logarithmic mean :math:`L(a, b) = (a - b) / (\ln a - \ln b)`, with :math:`L(a, a) = a`.

    Parameters
    ----------
    now : numpy.ndarray
        :math:`a`, positive amounts, ``[year]``.
    before : float
        :math:`b`, the positive amount of the base year.

    Returns
    -------
    numpy.ndarray
        :math:`L(a, b)`, ``[year]``, in the unit of the amounts.
    """
    difference = now - before
    logs = np.log(now) - np.log(before)
    same = np.isclose(logs, 0.0, atol=1e-12)
    return np.where(same, now, difference / np.where(same, 1.0, logs))


def _log_ratio(values: np.ndarray) -> np.ndarray:
    r""":math:`\ln (x(t) / x(t_0))` of a positive series, ``[year]``."""
    return np.log(values) - np.log(values[0])


def growth_causes(yearly: pd.DataFrame) -> dict[str, np.ndarray]:
    r"""Split :math:`A(t) - A(t_0)` into its causes, per year (decision C-4.6).

    Parameters
    ----------
    yearly : pandas.DataFrame
        The yearly table of a run: the benefits of :data:`BASE_COLUMNS`, the numbers of old-age
        pensions of :data:`COUNTS`, ``minimum_pension`` and ``price_index``.

    Returns
    -------
    dict[str, numpy.ndarray]
        ``total`` (:math:`A(t) - A(t_0)`), one entry per cause of :data:`CAUSES` and ``pots``,
        what the pots of a reform add or take off; each in million francs at current prices,
        ``[year]``; the causes and ``pots`` add up to ``total``. The shares of a benefit that does
        not exist in the base year (the 13th old-age pension) are all in ``thirteenth_pension``.
        The contribution years of who migrates in addition (decision C-6.6) change the mean
        pension.
    """
    minimum = yearly["minimum_pension"].to_numpy(dtype=float)
    prices = yearly["price_index"].to_numpy(dtype=float)
    index = minimum / minimum[0]
    log_index = _log_ratio(minimum)
    log_prices = _log_ratio(prices)
    log_beyond = log_index - log_prices
    result = {cause: np.zeros(len(yearly)) for cause in CAUSES}
    for column in BASE_COLUMNS:
        amount = yearly[column].to_numpy(dtype=float)
        change = amount - amount[0]
        if column == "thirteenth_pension":
            result["thirteenth_pension"] += change
        elif column == "transition_supplements" or not amount[0] > 0:
            result["other"] += change
        else:
            weight = logarithmic_mean(amount, float(amount[0]))
            volume = amount / index
            if column in COUNTS:
                number = np.sum(
                    [yearly[count].to_numpy(dtype=float) for count in COUNTS[column]], axis=0
                )
                result["pensioners"] += weight * _log_ratio(number)
                result["mean_pension"] += weight * _log_ratio(volume / number)
            else:
                result["other"] += weight * _log_ratio(volume)
            result["prices"] += weight * log_prices
            result["beyond_prices"] += weight * log_beyond
    result["mean_pension"] += yearly["old_age_pensions_migration"].to_numpy(dtype=float)
    total = yearly["expenditure"].to_numpy(dtype=float)
    # The pots of a reform add their payments to the expenditure and take the relief off; that is no
    # benefit above. Without pots the rest is rounding and joins ``other``.
    rest = (total - total[0]) - sum(result.values())
    with_pots = np.abs(rest) > SMALLEST_POT
    result["other"] += np.where(with_pots, 0.0, rest)
    return {"total": total - total[0], **result, "pots": np.where(with_pots, rest, 0.0)}
