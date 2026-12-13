r"""Pension supplement of the transition cohorts of AHV 21 (decisions C-5.4 to C-5.7).

Method report, chapter «Leistungen», section «Rentenzuschlag der Übergangsgeneration (AHV 21)»
(`@sec-rentenzuschlag`, equation `@eq-rentenzuschlag`). Sources: Art. 34bis AHVG,
Art. 53quater AHVV.

Women of the transition cohorts who do not draw their pension early receive a monthly supplement
for life (Art. 34bis AHVG). It is a share :math:`\zeta(c)` of a base supplement that depends on
income; the model uses the mean base supplement :math:`\bar g` (decision C-5.6). With an
incomplete contribution period the supplement is reduced like a partial pension (Art. 53quater
para. 3 AHVV); the model uses the mean ratio :math:`h` of the contribution period to the full one
(decision C-5.7). The supplement is not adjusted to wages and prices (decision C-5.5). Per year:

.. math::

    A^{Z}(t) = 12\, \bar g\, h\, (1 + \alpha)\, \tfrac{1}{2}\bigl(U^{Z}(t - 1) + U^{Z}(t)\bigr),
    \qquad
    U^{Z}(t) = \sum_a \zeta(t - a)\, \max\bigl(R_w(a, t) - e_w\, P_w(a, t),\, 0\bigr)

with the pensioners :math:`R_w`, the population :math:`P_w`, the share :math:`e_w` of the women
of a cohort who draw their pension early (they have no supplement; decision C-5.4) and the
pensions of women abroad relative to those in Switzerland in the base year :math:`\alpha`. Not
modelled: the supplement is rounded up to whole francs (Art. 53quater para. 4 AHVV).
"""

from __future__ import annotations

import numpy as np

from ahv_model.benefits.yearly_amounts import mean_of_year_ends
from ahv_model.demography import WOMEN
from ahv_model.numerics import MILLION
from ahv_model.parameters import ResolvedParameters


def transition_supplements(
    parameters: ResolvedParameters,
    population: np.ndarray,
    recipients: np.ndarray,
    stock_switzerland_start: np.ndarray,
    stock_abroad_start: np.ndarray,
) -> np.ndarray:
    r"""Pension supplements of the transition cohorts, :math:`A^{Z}(t)`.

    The parameter with the shares of the cohorts is a path over years: the value of a year holds
    for the cohort that turns 65 in that year (the reference age of the law of the base year), so
    2026 stands for the cohort 1961 whatever the reference age of a scenario and whatever the
    first year with a share (decision C-5.4). Abroad the supplements are added in the proportion
    of the pensions of women abroad to those in Switzerland in the base year.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the shares :math:`\zeta`, :math:`e_w`, :math:`\bar g` (francs
        per month) and :math:`h`.
    population : numpy.ndarray
        :math:`P_s(a, t)`, persons at 31 December, ``[year, sex, age]``.
    recipients : numpy.ndarray
        :math:`R_s(a, t)`, old-age pensions in Switzerland in December, ``[year, sex, age]``.
    stock_switzerland_start : numpy.ndarray
        Pension sum in Switzerland in December of the base year in minimum pensions, ``[sex]``.
    stock_abroad_start : numpy.ndarray
        The same abroad, ``[sex]``.

    Returns
    -------
    numpy.ndarray
        :math:`A^{Z}(t)`, million francs per year, ``[year]``; zero without a share.
    """
    share = parameters["transition_supplement_share"]
    if not (share > 0).any():
        return np.zeros(len(share))
    with_supplement = supplement_recipients(
        recipients[:, WOMEN],
        population[:, WOMEN],
        parameters["transition_supplement_early_share"],
        share,
        int(parameters.at_start("reference_age_base_year")),
    )
    abroad_share = float(stock_abroad_start[WOMEN] / stock_switzerland_start[WOMEN])
    amount = supplement_amount(
        parameters["transition_supplement_mean"],
        parameters["transition_supplement_contribution_ratio"],
        abroad_share,
        mean_of_year_ends(with_supplement),
    )
    return amount / MILLION


def supplement_recipients(
    pensioners: np.ndarray,
    population: np.ndarray,
    early_share: np.ndarray,
    cohort_share: np.ndarray,
    cohort_age: int,
) -> np.ndarray:
    r"""Weighted number of women with a supplement in December, :math:`U^{Z}(t)`.

    Parameters
    ----------
    pensioners : numpy.ndarray
        :math:`R_w(a, t)`, female pensioners in Switzerland, ``[year, age]``.
    population : numpy.ndarray
        :math:`P_w(a, t)`, female population, ``[year, age]``.
    early_share : numpy.ndarray
        :math:`e_w`, share of the women of a cohort who draw early, ``[year]``.
    cohort_share : numpy.ndarray
        :math:`\zeta`, share of the base supplement of the cohort that reaches ``cohort_age``
        in each model year, ``[year]``.
    cohort_age : int
        The age in years at which ``cohort_share`` places a cohort in a year.

    Returns
    -------
    numpy.ndarray
        :math:`U^{Z}(t)`, persons weighted with their share, ``[year]``.
    """
    n_years, n_ages = pensioners.shape
    entitled = np.maximum(pensioners - early_share[:, None] * population, 0)
    # the cohort aged a in year t reaches cohort_age in year t - a + cohort_age
    position = np.arange(n_years)[:, None] - np.arange(n_ages)[None, :] + cohort_age
    known = (position >= 0) & (position < n_years)
    share = np.where(known, cohort_share[np.clip(position, 0, n_years - 1)], 0)
    return (share * entitled).sum(axis=1)


def supplement_amount(
    mean_base_supplement: np.ndarray,
    contribution_ratio: np.ndarray,
    abroad_share: float,
    mean_recipients: np.ndarray,
) -> np.ndarray:
    r"""Supplements paid in a year, :math:`12\, \bar g\, h\, (1 + \alpha)\, \bar U^{Z}(t)`.

    Parameters
    ----------
    mean_base_supplement : numpy.ndarray
        :math:`\bar g`, francs per month, ``[year]``.
    contribution_ratio : numpy.ndarray
        :math:`h`, mean ratio of the contribution period to the full one, ``[year]``.
    abroad_share : float
        :math:`\alpha`.
    mean_recipients : numpy.ndarray
        :math:`\bar U^{Z}(t)`, mean of :math:`U^{Z}` at the end of the year before and of the
        year, ``[year]``.

    Returns
    -------
    numpy.ndarray
        Francs per year, ``[year]``.
    """
    return 12 * mean_base_supplement * contribution_ratio * (1 + abroad_share) * mean_recipients
