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
the full pension (Art. 38 para. 2 AHVG). Against current law with :math:`N_0` years:

.. math::

    \varphi_s(t) = \frac{N_0}{N(t)}\, \frac{\min(n_s(t), N(t))}{\min(n_s(t), N_0)}

and the new pension is :math:`\varphi_s(t)\, r^{N}_s(t)`. Without a reform :math:`\varphi = 1`
exactly. The factor reads the person without gaps; gaps move the whole distribution of the
classes by the same factor, as long as the pension register's shares stay fixed (decision C-3.3).
"""

from __future__ import annotations

import numpy as np

from ahv_model.parameters import ResolvedParameters


def years_credited_earlier(
    earlier: np.ndarray, reference_age: np.ndarray, first_contributing_age: np.ndarray
) -> np.ndarray:
    """Years a reform counts earlier, for the cohort that reaches the reference age in a year.

    The cohort that reaches the reference age in year ``t`` was one year below the first
    contributing age ``a^R - a^B + 1`` years before; it has the earlier years only if the reform
    applied then. A reform therefore reaches the pensions after about 50 years.

    Parameters
    ----------
    earlier : numpy.ndarray
        Years counted earlier by calendar year, ``[year]``.
    reference_age : numpy.ndarray
        Reference age of the cohort that reaches it in the year, ``[year, sex]``.
    first_contributing_age : numpy.ndarray
        First contributing age, ``[year]``.

    Returns
    -------
    numpy.ndarray
        Years counted earlier, ``[year, sex]``.
    """
    credited = np.zeros(reference_age.shape)
    for year in range(len(earlier)):
        lag = np.rint(reference_age[year] - first_contributing_age[year] + 1).astype(int)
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
        ``contribution_count_first_age`` and ``contribution_first_age``.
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
    credited = years_credited_earlier(earlier, reference, parameters["contribution_first_age"])
    first_counted = parameters["contribution_count_first_age"][:, None]
    most = reference - first_counted + credited
    new_years = required[:, None]
    return (current / new_years) * np.minimum(most, new_years) / np.minimum(most, current)
