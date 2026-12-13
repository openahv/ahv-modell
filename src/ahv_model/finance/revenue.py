r"""Revenue without capital income: federal contribution, VAT and the other revenue.

Method report, chapter «Finanzierung und Fonds», section «Einnahmen» (@eq-einnahmen to
@eq-uebrige). Symbols as in the method report; amounts in million francs at current prices.

**Federal contribution** (Art. 103 para. 1 AHVG; Entscheid D-1.1): a share
:math:`\alpha_{\text{Bund}}(t)` of the expenditure :math:`A(t)` of the same year,

.. math::

    E^{\text{Bund}}(t) = \alpha_{\text{Bund}}(t)\, A(t)

**VAT** (@eq-mwst; Entscheid D-1.2). The AHV receives the yield of a number of percentage points
of the VAT,

.. math::

    p^{\text{AHV}}(t) = \beta^{\text{D}}(t)\, \bar p^{D}(t) + \bigl(\bar p(t) - \bar p^{D}(t)\bigr),
    \qquad E^{\text{MWST}}(t) = Y^{\text{P}}(t)\, p^{\text{AHV}}(t)

with the points of the standard rate for the AHV :math:`p(t)` (1 up to 2023, 1.4 since 2024),
the demography point :math:`p^{D}` of 1999 and the share :math:`\beta^{\text{D}}(t)` of it that
goes to the AHV (83 % up to 2019, then all).

*First year of a change* (@eq-mwst-quartal; Entscheid D-1.3). The VAT is settled per quarter and
paid within 60 days after the quarter (Art. 35 para. 1 and Art. 86 para. 1 MWSTG), so the receipts
of a year are the tax of the fourth quarter of the year before and of the first three quarters of
the year. A change of the points reaches the receipts with the share :math:`s^{\text{Q}}` (three
quarters) in its first year:

.. math::

    \bar p(t) = s^{\text{Q}}\, p(t) + (1 - s^{\text{Q}})\, p(t-1)

and the same for :math:`\bar p^{D}`. The share :math:`\beta^{\text{D}}` divides the receipts of
the year and has no delay. The points are zero after the last year :math:`t^{\text{bis}}` in which
the VAT may be levied (Art. 196 no. 14 para. 1 BV: until the end of 2035; the base case assumes it
is extended; Entscheid D-1.4).

*Yield of one point* (@eq-mwst-grundlage). :math:`Y^{\text{P}}(t)` starts with the VAT of the base
year divided by the points of the AHV and grows with its base:

.. math::

    Y^{\text{P}}(t) = Y^{\text{P}}(t-1)\,\bigl(1 + g^{Y}(t)\bigr), \qquad
    1 + g^{Y}(t) = \begin{cases}
        \bigl(1 + g^{\text{MWST}}(t)\bigr)\bigl(1 + \pi(t)\bigr) & t < t^{L} \\
        \bigl(L(t) / L(t-1)\bigr)\,\bigl(1 + \vartheta^{\text{MWST}}(t)\bigr) & t \ge t^{L}
    \end{cases}

:math:`g^{\text{MWST}}` is the real growth of the VAT that the BSV assumes up to 2040 (after 2040
an assumption, used only if :math:`t^{L}` lies later); in the back-calculation 2016–2025 it is the
growth of the nominal GDP deflated with the inflation :math:`\pi` (Entscheid D-1.2). From the year
:math:`t^{L}` on the base grows with the AHV income :math:`L`, and the ratio of the base to the
income changes by :math:`\vartheta^{\text{MWST}}` per year (0 in the base case; Entscheid D-1.5).

**Casino levy and other revenue** (recourse and other income; @eq-uebrige; Entscheid D-1.6) stay
at their nominal value of the base year and grow with the AHV income from their own year
:math:`t^{L}_{\text{übrige}}` on:

.. math::

    E^{\text{Spiel}}(t) = E^{\text{Spiel}}(t-1)
        \cdot \begin{cases} 1 & t < t^{L}_{\text{übrige}} \\
            L(t) / L(t-1) & t \ge t^{L}_{\text{übrige}} \end{cases}

and the same for the other revenue :math:`E^{\text{übrige}}`.
"""

from __future__ import annotations

import numpy as np


def federal_contribution(rate: np.ndarray, expenditure: np.ndarray) -> np.ndarray:
    r"""Federal contribution, :math:`E^{\text{Bund}}(t) = \alpha_{\text{Bund}}(t)\, A(t)`.

    Art. 103 para. 1 AHVG; Entscheid D-1.1; @eq-einnahmen.

    Parameters
    ----------
    rate : numpy.ndarray
        :math:`\alpha_{\text{Bund}}(t)`, share of the expenditure (0.202 = 20.2 %), ``[year]``.
    expenditure : numpy.ndarray
        :math:`A(t)`, expenditure of the AHV, million francs, ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`E^{\text{Bund}}(t)`, million francs, ``[year]``.
    """
    return rate * expenditure


def vat_points_for_ahv(
    points: np.ndarray, demography_points: np.ndarray, demography_share: np.ndarray
) -> np.ndarray:
    r"""VAT points that go to the AHV, :math:`p^{\text{AHV}}` (@eq-mwst; Entscheid D-1.2).

    .. math::

        p^{\text{AHV}}(t) = \beta^{\text{D}}(t)\, \bar p^{D}(t)
            + \bigl(\bar p(t) - \bar p^{D}(t)\bigr)

    Parameters
    ----------
    points : numpy.ndarray
        :math:`\bar p(t)`, points of the standard rate for the AHV as the receipts of the year
        carry them (:func:`points_received`), percentage points, ``[year]``.
    demography_points : numpy.ndarray
        :math:`\bar p^{D}(t)`, the demography point as received, percentage points, ``[year]``.
    demography_share : numpy.ndarray
        :math:`\beta^{\text{D}}(t)`, share of the demography point that goes to the AHV,
        ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`p^{\text{AHV}}(t)`, percentage points, ``[year]``.
    """
    return demography_share * demography_points + (points - demography_points)


def points_received(points: np.ndarray, first_year_share: np.ndarray) -> np.ndarray:
    r"""Points as the receipts of the year carry them (@eq-mwst-quartal; Entscheid D-1.3).

    :math:`\bar p(t) = s^{\text{Q}}\,p(t) + (1 - s^{\text{Q}})\,p(t-1)`. In the base year
    :math:`\bar p = p`, because its receipts are the accounts.

    Parameters
    ----------
    points : numpy.ndarray
        :math:`p(t)`, points of the tax rates in force in the year, percentage points,
        ``[year]``.
    first_year_share : numpy.ndarray
        :math:`s^{\text{Q}}`, share of a change that reaches the receipts in its first year,
        ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`\bar p(t)`, percentage points, ``[year]``.
    """
    previous = np.concatenate([points[:1], points[:-1]])
    return first_year_share * points + (1 - first_year_share) * previous


def levied(points: np.ndarray, years: np.ndarray, last_year: np.ndarray) -> np.ndarray:
    r"""The points in the years the VAT may be levied, zero after :math:`t^{\text{bis}}`.

    Art. 196 no. 14 para. 1 BV; Entscheid D-1.4.

    Parameters
    ----------
    points : numpy.ndarray
        Points of the tax rate, percentage points, ``[year]``.
    years : numpy.ndarray
        Calendar years, ``[year]``.
    last_year : numpy.ndarray
        :math:`t^{\text{bis}}`, last year in which the VAT is levied, ``[year]``.

    Returns
    -------
    numpy.ndarray
        The points, zero after the last year, percentage points, ``[year]``.
    """
    return np.where(years <= last_year, points, 0.0)


def income_growth(income: np.ndarray) -> np.ndarray:
    r"""Growth factor of the AHV income, :math:`L(t) / L(t-1)`.

    Parameters
    ----------
    income : numpy.ndarray
        :math:`L(t)`, AHV income, million francs, ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`L(t) / L(t-1)`, without unit, ``[year]``; 1 in the base year.
    """
    return np.concatenate([[1.0], income[1:] / income[:-1]])


def vat_base_growth(
    real_growth: np.ndarray,
    inflation: np.ndarray,
    income_factor: np.ndarray,
    follows_income: np.ndarray,
    ratio_trend: np.ndarray,
) -> np.ndarray:
    r"""Growth factor of the yield of one VAT point, :math:`1 + g^{Y}(t)` (@eq-mwst-grundlage).

    By the real growth and inflation before :math:`t^{L}` (Entscheid D-1.2), with the AHV income
    and the trend of the ratio from :math:`t^{L}` on (Entscheid D-1.5); formula in the module
    docstring.

    Parameters
    ----------
    real_growth : numpy.ndarray
        :math:`g^{\text{MWST}}(t)`, real growth of the VAT, share per year, ``[year]``; NaN
        after its horizon is allowed where the income applies.
    inflation : numpy.ndarray
        :math:`\pi(t)`, share per year, ``[year]``.
    income_factor : numpy.ndarray
        :math:`L(t) / L(t-1)` (:func:`income_growth`), ``[year]``.
    follows_income : numpy.ndarray
        ``True`` from the year :math:`t^{L}` on, ``[year]``.
    ratio_trend : numpy.ndarray
        :math:`\vartheta^{\text{MWST}}(t)`, change of the ratio of the base to the income,
        share per year, ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`1 + g^{Y}(t)`, without unit, ``[year]``.
    """
    with np.errstate(invalid="ignore"):  # no real growth after its horizon: not used there
        by_assumption = (1 + real_growth) * (1 + inflation)
    return np.where(follows_income, income_factor * (1 + ratio_trend), by_assumption)


def grown(start: float, factor: np.ndarray) -> np.ndarray:
    """Carry a value of the base year forward with a growth factor per year.

    Parameters
    ----------
    start : float
        Value in the base year, in its own unit (here million francs).
    factor : numpy.ndarray
        Growth factor :math:`1 + g(t)` per year, ``[year]``; ``factor[0]`` (the base year) is
        not used.

    Returns
    -------
    numpy.ndarray
        The value in each year, same unit as ``start``, ``[year]``; ``start`` in the base year.
    """
    return start * np.cumprod(np.concatenate([[1.0], factor[1:]]))


def fixed_then_with_income(
    start: float, income_factor: np.ndarray, follows_income: np.ndarray
) -> np.ndarray:
    r"""Nominal value of the base year, from :math:`t^{L}_{\text{übrige}}` on with the AHV income.

    @eq-uebrige; Entscheid D-1.6.

    Parameters
    ----------
    start : float
        Value in the base year, million francs.
    income_factor : numpy.ndarray
        :math:`L(t) / L(t-1)` (:func:`income_growth`), ``[year]``.
    follows_income : numpy.ndarray
        ``True`` from the year :math:`t^{L}_{\text{übrige}}` on, ``[year]``.

    Returns
    -------
    numpy.ndarray
        The amount in each year, million francs, ``[year]``.
    """
    return grown(start, np.where(follows_income, income_factor, 1.0))
