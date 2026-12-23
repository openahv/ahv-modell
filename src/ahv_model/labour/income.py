r"""Labour volume, wages, AHV income and contributions.

Method report, chapter «Erwerb und Lohnsumme». Symbols as in the method report and its glossary;
:math:`t_0 = 2025` is the base year, :math:`s` the sex. Amounts are in Mio. francs at current
prices.

**Labour volume** in full-time equivalents (FTE), @eq-erwerbsvolumen: the contributing resident
labour force (from the age :math:`a^B` on, module :mod:`ahv_model.labour.participation`) plus
cross-border commuters :math:`P^{\mathrm{GG}}_s` and short-term residents
:math:`P^{\mathrm{KA}}_s`. Commuters and short-term residents pay contributions but do not belong
to the permanent resident population; they work as many FTE per person as the contributing
resident labour force of the same sex (Entscheid B-3.1, Entscheid B-3.2):

.. math::

    V_s(t) = \varphi_s(t)\,\bigl(\hat P^{\mathrm{erw}}_s(t) + P^{\mathrm{GG}}_s(t)
        + P^{\mathrm{KA}}_s(t)\bigr), \qquad
    \varphi_s(t) = \frac{\hat P^{\mathrm{VZÄ}}_s(t)}{\hat P^{\mathrm{erw}}_s(t)}

**Wage index**, @eq-lohnwachstum. Nominal wages grow with inflation :math:`\pi` and real wage
growth :math:`g_r` (Entscheid B-1.1):

.. math::

    g_L(t) = \bigl(1 + \pi(t)\bigr)\bigl(1 + g_r(t)\bigr) - 1, \qquad
    I_L(t) = I_L(t-1)\,\bigl(1 + g_L(t)\bigr), \quad I_L(t_0) = 1

The **price index** :math:`I_p` grows the same way with inflation :math:`\pi`. The **structural
index** :math:`I_{S,s}` grows with the structural factor :math:`\sigma^{\text{Str}}_s` of the BSV:
the yearly growth of the AHV income per FTE beyond the wage index, because the wage index keeps
the structure of employment fixed (more women at work, higher qualifications, shifts between
branches; Entscheid B-1.2).

**AHV income** :math:`L_s`, @eq-lohnsumme: all income subject to AHV contributions, including
that of the self-employed and the contribution-equivalent income of the non-employed. The
measured total of the base year is split by sex with the share :math:`\theta^{\text{L}}_s`.
Working pensioners pay only on the income above the allowance :math:`F^{\text{frei}}`
(Art. 4 para. 2 let. b AHVG, Art. 6quater AHVV); :math:`P^R_s` counts them in full years of
allowance (module :mod:`ahv_model.labour.participation`). Who earns less than the allowance has
only the own income free: per person it is the mean :math:`\bar F_s` of
:math:`\min(Y\,I_L\,I_{S,s},\,F^{\text{frei}})` over the incomes :math:`Y` of the working pensioners
(@eq-freibetrag-mittel; Entscheid B-4.5, :func:`exempt_income_per_person`). The income before the
allowance grows with volume, wages and structure, and the exempt income of the year is taken off
(Entscheid B-4.1, Entscheid B-4.2):

.. math::

    L^{\mathrm{brutto}}_s(t_0) =
        \theta^{\text{L}}_s\,L(t_0) + \bar F_s(t_0)\,P^R_s(t_0), \qquad
    L_s(t) = L^{\mathrm{brutto}}_s(t_0)\,\frac{V_s(t)}{V_s(t_0)}\,I_L(t)\,I_{S,s}(t)
        - \bar F_s(t)\,P^R_s(t)

**Contributions**, @eq-beitraege, with the contribution rate :math:`\tau` of employees plus
employers (Art. 5 and 13 AHVG) and the calibration factor :math:`\kappa_C`, fixed in all years
(@eq-kalibrierung; Entscheid B-4.3):

.. math::

    C(t) = \kappa_C\,\tau(t) \sum_s L_s(t)
"""

from __future__ import annotations

from statistics import NormalDist

import numpy as np

from ahv_model.numerics import MILLION


def nominal_wage_growth(inflation: np.ndarray, real_wage_growth: np.ndarray) -> np.ndarray:
    r"""Growth of nominal wages, :math:`g_L = (1 + \pi)(1 + g_r) - 1` (@eq-lohnwachstum).

    Parameters
    ----------
    inflation : numpy.ndarray
        :math:`\pi(t)`, share per year (0.01 = 1 %), ``[year]``.
    real_wage_growth : numpy.ndarray
        :math:`g_r(t)`, share per year, ``[year]`` (Entscheid B-1.1).

    Returns
    -------
    numpy.ndarray
        :math:`g_L(t)`, share per year, ``[year]``.
    """
    return (1 + inflation) * (1 + real_wage_growth) - 1


def index_from_growth(growth: np.ndarray) -> np.ndarray:
    r"""Index with value 1 in the base year that grows by ``growth`` in each later year.

    :math:`I(t_0) = 1`, :math:`I(t) = I(t-1)\,(1 + x(t))` (@eq-lohnwachstum). The growth of the
    base year itself is not used. Gives the wage index :math:`I_L`, the price index :math:`I_p`
    and the structural index :math:`I_{S,s}`.

    Parameters
    ----------
    growth : numpy.ndarray
        Growth :math:`x(t)`, share per year, ``[year]`` or ``[year, sex]``; the first row is
        the base year.

    Returns
    -------
    numpy.ndarray
        The index, without unit, same shape as ``growth``.
    """
    factors = 1 + growth.copy()
    factors[0] = 1
    return np.cumprod(factors, axis=0)


def labour_volume(
    labour_force: np.ndarray, labour_force_fte: np.ndarray, non_residents: np.ndarray
) -> np.ndarray:
    r"""Labour volume, :math:`V = \varphi\,(\hat P^{erw} + P^{GG} + P^{KA})` (@eq-erwerbsvolumen).

    Parameters
    ----------
    labour_force : numpy.ndarray
        Contributing resident labour force :math:`\hat P^{erw}_s(t)`, persons, ``[year, sex]``.
    labour_force_fte : numpy.ndarray
        The same in FTE, :math:`\hat P^{VZÄ}_s(t)`, ``[year, sex]``; with it
        :math:`\varphi_s = \hat P^{VZÄ}_s / \hat P^{erw}_s`, FTE per person.
    non_residents : numpy.ndarray
        Cross-border commuters plus short-term residents :math:`P^{GG}_s + P^{KA}_s`, persons,
        ``[year, sex]`` (Entscheid B-3.1, Entscheid B-3.2).

    Returns
    -------
    numpy.ndarray
        :math:`V_s(t)`, FTE, ``[year, sex]``.
    """
    fte_per_person = labour_force_fte / labour_force
    return fte_per_person * (labour_force + non_residents)


def exempt_income_per_person(
    allowance: np.ndarray,
    income_index: np.ndarray,
    mean_income: float,
    share_below: float,
    threshold: float,
) -> np.ndarray:
    r"""Income of a working pensioner without contributions, mean over all (@eq-freibetrag-mittel).

    The incomes :math:`Y` after the reference age are lognormal with the mean :math:`\mu_Y` and the
    share :math:`p` below the allowance :math:`F_0` for which it was measured. With
    :math:`z = \Phi^{-1}(p)`:

    .. math::

        s_Y = z + \sqrt{z^2 + 2 \ln(\mu_Y / F_0)}, \qquad m_Y = \ln F_0 - z\,s_Y

    They grow with wages and structure, :math:`g = I_L I_{S,s}`. Nobody has more free than the own
    income (Entscheid B-4.5):

    .. math::

        \bar F_s(t) = \mathrm{E}\bigl[\min(Y g, F)\bigr]
            = g\,\mu_Y\,\Phi(k - s_Y) + F\,\bigl(1 - \Phi(k)\bigr), \qquad
        k = \frac{\ln(F / g) - m_Y}{s_Y}

    Parameters
    ----------
    allowance : numpy.ndarray
        :math:`F(t)`, allowance per person and year, ``[year]``; the first row is the base year.
    income_index : numpy.ndarray
        :math:`g_s(t)`, 1 in the base year, ``[year, sex]``.
    mean_income : float
        :math:`\mu_Y`, in the unit of ``allowance``.
    share_below : float
        :math:`p`, share of the incomes below ``threshold``. With 0 everybody earns at least the
        allowance, and it is free in full.
    threshold : float
        :math:`F_0`, the allowance for which :math:`p` was measured, in the unit of ``allowance``.
        It stays when a setting changes the allowance; the incomes do not follow it.

    Returns
    -------
    numpy.ndarray
        :math:`\bar F_s(t)` in the unit of ``allowance``, ``[year, sex]``.
    """
    full = np.broadcast_to(allowance[:, None], income_index.shape)
    if share_below <= 0:
        return full.copy()
    if mean_income <= threshold:
        raise ValueError(
            "Modul B: Das mittlere Erwerbseinkommen nach dem Referenzalter (pensioner_income_mean) "
            "muss über dem Freibetrag liegen, zu dem der Anteil darunter gehört "
            "(pensioner_income_threshold)."
        )
    normal = NormalDist()
    z = normal.inv_cdf(share_below)
    spread = z + np.sqrt(z**2 + 2 * np.log(mean_income / threshold))
    centre = np.log(threshold) - z * spread
    cdf = np.vectorize(normal.cdf, otypes=[float])
    exempt = np.zeros(income_index.shape)
    paid = full > 0  # without an allowance nothing is free
    k = (np.log(full[paid] / income_index[paid]) - centre) / spread
    exempt[paid] = income_index[paid] * mean_income * cdf(k - spread) + full[paid] * (1 - cdf(k))
    return exempt


def gross_income_start(
    income_start: float, share_by_sex: np.ndarray, allowance: np.ndarray, pensioners: np.ndarray
) -> np.ndarray:
    r"""AHV income of the base year before the allowance of working pensioners.

    :math:`L^{\mathrm{brutto}}_s(t_0) =
    \theta^{\text{L}}_s\,L(t_0) + \bar F_s(t_0)\,P^R_s(t_0)` (@eq-lohnsumme). The measured
    income of the base year is already after the allowance (Entscheid B-4.2).

    Parameters
    ----------
    income_start : float
        :math:`L(t_0)`, AHV income of the base year after the allowance, Mio. francs
        (Entscheid B-4.1).
    share_by_sex : numpy.ndarray
        :math:`\theta^{\text{L}}_s`, share of each sex in that income, ``[sex]``, sums to 1.
    allowance : numpy.ndarray
        :math:`\bar F_s(t)`, exempt income per person and year (:func:`exempt_income_per_person`),
        in the unit of ``income_start``, ``[year, sex]`` or the same for both sexes, ``[year]``;
        the first row is the base year.
    pensioners : numpy.ndarray
        Working pensioners :math:`P^R_s(t)` in full years of allowance, ``[year, sex]``.

    Returns
    -------
    numpy.ndarray
        :math:`L^{\mathrm{brutto}}_s(t_0)` in the unit of ``income_start``, ``[sex]``.
    """
    return income_start * share_by_sex + allowance[0] * pensioners[0]


def ahv_income(
    gross_start: np.ndarray,
    volume: np.ndarray,
    wage_index: np.ndarray,
    structural_index: np.ndarray,
    allowance: np.ndarray,
    pensioners: np.ndarray,
) -> np.ndarray:
    r"""AHV income :math:`L_s(t)` after the allowance of working pensioners (@eq-lohnsumme).

    Parameters
    ----------
    gross_start : numpy.ndarray
        :math:`L^{\mathrm{brutto}}_s(t_0)` from :func:`gross_income_start`, Mio. francs,
        ``[sex]``.
    volume : numpy.ndarray
        Labour volume :math:`V_s(t)`, FTE, ``[year, sex]``.
    wage_index : numpy.ndarray
        :math:`I_L(t)`, without unit, ``[year]``.
    structural_index : numpy.ndarray
        :math:`I_{S,s}(t)`, without unit, ``[year, sex]`` (Entscheid B-1.2, Entscheid B-1.4).
    allowance : numpy.ndarray
        :math:`\bar F_s(t)`, exempt income per person and year, in the unit of ``gross_start``,
        ``[year, sex]`` or ``[year]``.
    pensioners : numpy.ndarray
        Working pensioners :math:`P^R_s(t)` in full years of allowance, ``[year, sex]``.

    Returns
    -------
    numpy.ndarray
        :math:`L_s(t)` in the unit of ``gross_start``, ``[year, sex]``.
    """
    exempt = (allowance.T * pensioners.T).T
    volume_index = volume / volume[0]
    gross = gross_start * volume_index * wage_index[:, None] * structural_index
    return gross - exempt


def contributions(
    calibration: np.ndarray, contribution_rate: np.ndarray, income: np.ndarray
) -> np.ndarray:
    r"""Contributions :math:`C(t) = \kappa_C\,\tau(t)\,\sum_s L_s(t)` (@eq-beitraege).

    Parameters
    ----------
    calibration : numpy.ndarray
        :math:`\kappa_C`, without unit, ``[year]``; the same in every year (@eq-kalibrierung;
        Entscheid B-4.3).
    contribution_rate : numpy.ndarray
        :math:`\tau(t)`, employees plus employers, share of the income (0.087 = 8.7 %),
        ``[year]`` (Art. 5 and 13 AHVG).
    income : numpy.ndarray
        :math:`L_s(t)`, Mio. francs, ``[year, sex]``.

    Returns
    -------
    numpy.ndarray
        :math:`C(t)` in the unit of ``income``, ``[year]``.
    """
    return calibration * contribution_rate * income.sum(axis=1)


def personal_contribution_factor(
    share: float, growth: np.ndarray, link_year: float, years: np.ndarray, income: np.ndarray
) -> np.ndarray:
    r"""Contributions when those of the self-employed and non-employed grow on their own.

    @eq-persoenliche-beitraege, decision L-3.6. The share :math:`a` of the contributions of the
    base year that these persons pay themselves grows at its own nominal rate :math:`g(t)` before
    the year :math:`t_L` and like the AHV income :math:`L` from then on; the factor multiplies all
    contributions, so a reform of the rate acts on both parts alike:

    .. math::

        f(t) = 1 - a + a\, \frac{P(t)}{L(t) / L(t_0)}, \qquad
        P(t) = P(t-1) \cdot
        \begin{cases} 1 + g(t) & t < t_L \\ L(t) / L(t-1) & t \ge t_L \end{cases}

    Parameters
    ----------
    share : float
        :math:`a`, share of the contributions of the base year.
    growth : numpy.ndarray
        :math:`g(t)`, share per year, nominal, ``[year]``.
    link_year : float
        :math:`t_L`, first year in which these contributions grow like the income.
    years : numpy.ndarray
        The model years.
    income : numpy.ndarray
        :math:`L(t)`, AHV income of both sexes, ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`f(t)`, ``[year]``; exactly 1 in every year if the link holds from the start.
    """
    if link_year <= years[0] + 1:
        return np.ones(len(years))
    own = np.where(years[1:] < link_year, 1 + growth[1:], income[1:] / income[:-1])
    path = np.concatenate([[1.0], np.cumprod(own)])
    return 1 - share + share * path / (income / income[0])


def earlier_count_contributions(
    population: np.ndarray,
    participation: np.ndarray,
    first_age: int,
    first_counted_age: np.ndarray,
    earlier: np.ndarray,
    minimum_contribution: float,
    index: np.ndarray,
) -> np.ndarray:
    r"""Contributions of the non-employed who pay a year earlier (decision C-3.9).

    A reform can let the contribution years for the pension count :math:`e(t)` years earlier (0 to
    1; a part is a phase-in). Employed persons of that age pay already: their duty starts on
    1 January after the 17th birthday (Art. 3 para. 2 lit. a AHVG). New payers are only the
    non-employed of the age group one year below the first age :math:`a^Z(t)` that counts today;
    they pay the minimum contribution (Art. 3 para. 1bis and Art. 10 para. 1 AHVG):

    .. math::

        \Delta C(t) = e(t)\, M\, w(t) \sum_s P_s(a^Z(t) - 1, t)
        \left(1 - \frac{\tilde\varepsilon_s(a^Z(t) - 1, t)}{100}\right)

    Parameters
    ----------
    population : numpy.ndarray
        Persons by ``[year, sex, age]``.
    participation : numpy.ndarray
        :math:`\tilde\varepsilon_s(a, t)`, participation rates in persons in percent,
        ``[year, sex, age]``, ages from ``first_age``.
    first_age : int
        First age of ``participation``.
    first_counted_age : numpy.ndarray
        :math:`a^Z(t)`, age at 31 December of the first year that counts for the pension,
        ``[year]``.
    earlier : numpy.ndarray
        :math:`e(t)`, ``[year]``.
    minimum_contribution : float
        :math:`M`, minimum contribution of a non-employed person to the AHV in the base year,
        francs a year.
    index : numpy.ndarray
        :math:`w(t)`, index with which the minimum contribution grows (1 in the base year),
        ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`\Delta C(t)`, Mio. francs, ``[year]``; zero without a reform.
    """
    extra = np.zeros(len(earlier))
    for year in np.flatnonzero(earlier):
        age = int(first_counted_age[year]) - 1
        idle = 1 - participation[year, :, age - first_age] / 100
        payers = float((population[year, :, age] * np.maximum(idle, 0.0)).sum())
        extra[year] = earlier[year] * minimum_contribution * index[year] * payers / MILLION
    return extra
