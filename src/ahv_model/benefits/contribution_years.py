r"""Contribution years for a full pension: factor on new pensions (decision C-3.9).

Method report, chapter «Leistungen», section «Beitragsjahre für eine volle Rente»
(`@sec-beitragsjahre`, equation `@eq-beitragsjahre`).

The model does not follow contribution years by person (decision C-3.2). The change of the
number :math:`N` of years for a full pension therefore acts on the level of the new pensions
:math:`r^{N}_s(t)` through the maximum number of years a person can have,
:math:`n_s(t) = a^{R}_s(t) - a^{Z} + c_s(t)`. The years count from 1 January after the 20th
birthday (age :math:`a^{Z}` at the end of the year, parameter ``contribution_count_first_age``)
to the reference age :math:`a^{R}_s(t)` (Art. 29bis para. 2 AHVG), plus the years :math:`c_s(t)`
a reform counts earlier. A person with :math:`n` years has the share :math:`\min(n, N) / N` of
the full pension (Art. 38 para. 2 AHVG). Contributions paid before the counted years, from the age
of 18 to 20 («Jugendjahre»), fill missing years (Art. 52b AHVV). The share :math:`v` of the
pensions belongs to people without other gaps who have such years: the reform cuts nothing for
them. Up to :math:`N_0` years, those of current law, the duration of a cohort is complete with the
years it can have (Art. 29ter para. 1 AHVG), with a lower reference age fewer than :math:`N_0`;
only a requirement above :math:`N_0` leaves years missing:

.. math::

    \varphi^{\max}_s(t) = \begin{cases} \min(n_s(t), N(t)) / N(t) & N(t) > N_0 \\
    1 & N(t) \le N_0 \end{cases},
    \qquad \varphi_s(t) = 1 - (1 - v)\,\bigl(1 - \varphi^{\max}_s(t)\bigr)

and the new pension is :math:`\varphi_s(t)\, r^{N}_s(t)`. Without a reform :math:`\varphi = 1`
exactly; :math:`v = 0` is the upper limit of the cut. Who has gaps loses the same share
:math:`1 - \varphi^{\max}` as who has none and no early years.
"""

from __future__ import annotations

import numpy as np

from ahv_model.parameters import ResolvedParameters


def years_credited_earlier(
    earlier: np.ndarray, reference_age: np.ndarray, first_counted_age: np.ndarray
) -> np.ndarray:
    """Years a reform counts earlier, for the cohort that reaches the reference age in a year.

    The cohort that reaches the reference age in year ``t`` was one year below the first age that
    counts today ``a^R - a^Z + 1`` years before; everybody has the earlier year only if the reform
    applied then. A reform therefore reaches the pensions after a whole working life, 45 years.

    Parameters
    ----------
    earlier : numpy.ndarray
        Years counted earlier by calendar year, ``[year]``.
    reference_age : numpy.ndarray
        Reference age of the cohort that reaches it in the year, ``[year, sex]``.
    first_counted_age : numpy.ndarray
        First age that counts for the pension today, ``[year]``.

    Returns
    -------
    numpy.ndarray
        Years counted earlier, ``[year, sex]``.
    """
    credited = np.zeros(reference_age.shape)
    for year in range(len(earlier)):
        lag = np.rint(reference_age[year] - first_counted_age[year] + 1).astype(int)
        for sex, steps in enumerate(lag):
            if year - steps >= 0:
                credited[year, sex] = earlier[year - steps]
    return credited


def new_pension_factor(
    parameters: ResolvedParameters, reference_age: np.ndarray, entry_age: int
) -> np.ndarray:
    r"""Factor :math:`\varphi_s(t)` on the new pensions (module docstring).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: ``full_pension_contribution_years``, ``contribution_years_earlier``,
        ``contribution_count_first_age`` and ``youth_years_fill_share``.
    reference_age : numpy.ndarray
        Reference age by cohort, ``[year, sex, age]``.
    entry_age : int
        Age at which a cohort enters the pension statistics (65 years).

    Returns
    -------
    numpy.ndarray
        :math:`\varphi_s(t)`, ``[year, sex]``; exactly 1 without a reform.
    """
    required = parameters["full_pension_contribution_years"]
    current = float(parameters.at_start("full_pension_contribution_years"))
    earlier = parameters["contribution_years_earlier"]
    if np.all(required == current) and not np.any(earlier):
        return np.ones((len(required), reference_age.shape[1]))
    reference = reference_age[:, :, entry_age]
    first_counted = parameters["contribution_count_first_age"]
    credited = years_credited_earlier(earlier, reference, first_counted)
    most = reference - first_counted[:, None] + credited
    new_years = required[:, None]
    factor = np.where(new_years > current, np.minimum(most, new_years) / new_years, 1.0)
    filled = parameters["youth_years_fill_share"][:, None]
    return np.where(factor < 1, 1.0 - (1.0 - filled) * (1.0 - factor), factor)
