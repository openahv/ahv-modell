r"""Reference age by year, sex and age: the one array that modules A, B and C read.

Method report, chapter «Leistungen», section «Referenzalter je Jahrgang (AHV 21)» (equation
`@eq-referenzalter`). Decisions C-1.1 and C-1.3. The law fixes the reference age by cohort (year
of birth; Art. 21 AHVG). The model computes it once, before the modules, for each year :math:`t`,
sex :math:`s` and age :math:`a` at 31 December, so that every module means the same:

.. math::

    a^{R}_s(t, a) = \text{reference age of the cohort } c = t - a

* The value of a year in the parameters ``reference_age_men`` and ``reference_age_women``
  applies to the cohort that reaches the reference age of current law in that year, from the
  year after the base year on (:func:`reference_age_of_cohorts`).
* A lower reference age holds in no year before the law does: until then the cohort keeps the
  reference age in force (decision C-1.5).
* In the base year, which is observed, and for everybody who had reached the reference age by
  then, the reference age of current law applies (``reference_age_base_year``; decision C-1.3).
* Women of the cohorts up to the transition of AHV 21 have the values the law fixes by cohort
  (:func:`reference_age_by_cohort`; transitional provisions of the amendment of 17 December 2021,
  letter a).

The reform sliders of the reference age are only ``reference_age_men`` and
``reference_age_women``; they act from the year after the base year on and move no base year.
The parameters of the law of the base year (``reference_age_base_year``, the values by cohort of
AHV 21) have no slider, and a scenario cannot give them a time path (decision C-1.3). The same
array under current law (:func:`current_law_reference_ages`) tells module B how far a scenario
moves the participation rates, which belong to current law.
"""

from __future__ import annotations

import numpy as np

from ahv_model.demography import WOMEN
from ahv_model.labour import SEX_NAMES
from ahv_model.parameters import ResolvedParameters

TRANSITION_COHORTS = (
    "reference_age_women_cohort_1961",
    "reference_age_women_cohort_1962",
    "reference_age_women_cohort_1963",
)
"""Reference ages of the cohorts after the last one with the old reference age, in order."""


def reference_ages(parameters: ResolvedParameters, n_ages: int) -> np.ndarray:
    r"""Reference age of the cohort at each age, :math:`a^{R}_s(t, a)` (module docstring).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.
    n_ages : int
        Number of ages of the model, from age 0.

    Returns
    -------
    numpy.ndarray
        Reference age in years, ``[year, sex, age]``.
    """
    general = {name: parameters[f"reference_age_{name}"] for name in SEX_NAMES}
    return _by_cohort(parameters, general, n_ages)


def current_law_reference_ages(parameters: ResolvedParameters, n_ages: int) -> np.ndarray:
    """The same array under current law: every cohort has the reference age of the base year.

    Module B moves the participation rates by the difference to this array, because the rates
    of the BFS belong to current law.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.
    n_ages : int
        Number of ages of the model, from age 0.

    Returns
    -------
    numpy.ndarray
        Reference age in years, ``[year, sex, age]``.
    """
    current_law = np.full(len(parameters.years), parameters.at_start("reference_age_base_year"))
    return _by_cohort(parameters, {name: current_law for name in SEX_NAMES}, n_ages)


def _by_cohort(
    parameters: ResolvedParameters, general: dict[str, np.ndarray], n_ages: int
) -> np.ndarray:
    """Reference age by cohort from a general reference age per year and sex."""
    current_law = parameters.at_start("reference_age_base_year")
    reference_age = np.empty((len(parameters.years), len(SEX_NAMES), n_ages))
    for sex, name in enumerate(SEX_NAMES):
        reference_age[:, sex] = reference_age_of_cohorts(general[name], n_ages, current_law)
    reference_age[:, WOMEN] = reference_age_by_cohort(
        parameters.years,
        reference_age[:, WOMEN],
        parameters.at_start("ahv21_last_cohort_old_reference_age"),
        parameters.at_start("reference_age_women_cohort_1960"),
        np.array([parameters.at_start(name) for name in TRANSITION_COHORTS]),
    )
    return reference_age


def behavioural_reference_ages(
    reference_age: np.ndarray, current_law: np.ndarray, pass_through: np.ndarray
) -> np.ndarray:
    r"""The reference age that behaviour follows, :math:`a^{V}_s(t, a)` (decision C-1.4).

    Another reference age moves the labour force participation of the older ages (module B)
    by the share :math:`\lambda^{\text{E}}(t)` of the change only (parameter
    ``reference_age_pass_through_labour``); a rise moves the number of old-age pensions (module C)
    by the share :math:`\lambda(t)` (parameter ``reference_age_pass_through``,
    :func:`claiming_reference_ages`). The function gives both, each with its share. The law
    itself, which fixes the survivors'
    pensions, the contribution years and the allowance after the reference age, follows the
    full reference age :math:`a^{R}_s(t, a)`:

    .. math::

        a^{V}_s(t, a) = \bar a^{R}_s(t, a)
            + \lambda(t)\,\bigl(a^{R}_s(t, a) - \bar a^{R}_s(t, a)\bigr)

    With :math:`\lambda = 1` (the default for the claim; for the work it is 0.5, both as the BSV
    counts since May 2026) behaviour follows the reference age exactly, to the last bit, and in the
    base case
    (:math:`a^{R} = \bar a^{R}`) every :math:`\lambda` gives the same result.

    Parameters
    ----------
    reference_age : numpy.ndarray
        :math:`a^{R}_s(t, a)` in years, ``[year, sex, age]`` (:func:`reference_ages`).
    current_law : numpy.ndarray
        :math:`\bar a^{R}_s(t, a)`, the same under current law, in years, ``[year, sex, age]``
        (:func:`current_law_reference_ages`).
    pass_through : numpy.ndarray
        :math:`\lambda(t)`, share of the rise that reaches behaviour, ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`a^{V}_s(t, a)` in years, ``[year, sex, age]``; the array ``reference_age``
        itself where :math:`\lambda = 1`.
    """
    share = pass_through[:, None, None]
    moved = current_law + share * (reference_age - current_law)
    return np.where(share == 1.0, reference_age, moved)


def claiming_reference_ages(
    behaviour: np.ndarray,
    reference_age: np.ndarray,
    current_law: np.ndarray,
    minimum_age_shift: np.ndarray,
    early_years: float,
) -> np.ndarray:
    r"""The age at which a cohort claims its old-age pension (decisions C-1.4 and C-1.5).

    After a rise :math:`\Delta = a^{R} - \bar a^{R} > 0` the cohort claims at the age
    :math:`a^{V}` that behaviour follows (:func:`behavioural_reference_ages`), but not before the
    earliest age of early drawing, :math:`\bar a^{R} - n^{\text{V}}_0 + \mu\,\Delta`. After a fall
    (:math:`\Delta < 0`) it claims at the new reference age: the full pension is due from there on,
    and who waits receives a supplement of the same value (Art. 39 AHVG).

    .. math::

        a^{B}_s(t, a) = \begin{cases}
            \max\bigl(a^{V}_s(t, a),\ \bar a^{R}_s(t, a) - n^{\text{V}}_0 + \mu(t)\,\Delta\bigr)
                & \Delta > 0 \\
            a^{R}_s(t, a) & \Delta \le 0
        \end{cases}

    Parameters
    ----------
    behaviour : numpy.ndarray
        :math:`a^{V}_s(t, a)`, ``[year, sex, age]`` (:func:`behavioural_reference_ages`).
    reference_age : numpy.ndarray
        :math:`a^{R}_s(t, a)`, ``[year, sex, age]`` (:func:`reference_ages`).
    current_law : numpy.ndarray
        :math:`\bar a^{R}_s(t, a)`, ``[year, sex, age]`` (:func:`current_law_reference_ages`).
    minimum_age_shift : numpy.ndarray
        :math:`\mu(t)`, share of the rise by which the earliest age of early drawing rises,
        ``[year]``.
    early_years : float
        :math:`n^{\text{V}}_0`, years of early drawing under current law.

    Returns
    -------
    numpy.ndarray
        :math:`a^{B}_s(t, a)` in years, ``[year, sex, age]``.
    """
    rise = reference_age - current_law
    earliest = current_law - early_years + minimum_age_shift[:, None, None] * rise
    return np.where(rise > 0, np.maximum(behaviour, earliest), reference_age)


def early_drawing_extension(
    claiming: np.ndarray,
    reference_age: np.ndarray,
    current_law: np.ndarray,
    minimum_age_shift: np.ndarray,
    early_years: float | np.ndarray,
    new_law: np.ndarray | None = None,
) -> np.ndarray:
    r"""Years by which the window of early drawing grows past current law (decision C-1.4).

    The law fixes the earliest age of early drawing (Art. 40 para. 1 AHVG: from the completed 63rd
    year), not a number of years before the reference age. With current law the window runs from
    that age to the reference age, :math:`n^{\text{V}}_0` years. If the reference age rises by
    :math:`\Delta = a^{R} - \bar a^{R}` and the cohort claims at the age :math:`a^{B}`
    (:func:`claiming_reference_ages`), the window grows by

    .. math::

        e = \max\bigl((a^{B} - \bar a^{R}) - \mu\,\max(\Delta, 0),\ -n^{\text{V}}_0\bigr)

    years if the earliest age rises by the share :math:`\mu` of the rise
    (parameter ``early_withdrawal_minimum_age_shift``); after a rise that is
    :math:`(\lambda - \mu)\,\Delta`. With :math:`\mu = 0`, the law, the earliest age stays and the
    window grows after a rise and shrinks after a fall, at most until it is closed; with
    :math:`\mu = \lambda` it keeps its length after a rise. After a fall the earliest age stays,
    whatever :math:`\mu` is (decision C-1.5). The reference age of current law gives exactly 0.
    A cohort that could draw early before the reform keeps the earliest age of current law
    (:math:`g = 0`, :func:`draws_under_the_new_law`): for it :math:`\mu\,\Delta` counts 0.

    Parameters
    ----------
    claiming : numpy.ndarray
        :math:`a^{B}_s(t, a)`, ``[year, sex, age]`` (:func:`claiming_reference_ages`).
    reference_age : numpy.ndarray
        :math:`a^{R}_s(t, a)`, ``[year, sex, age]`` (:func:`reference_ages`).
    current_law : numpy.ndarray
        :math:`\bar a^{R}_s(t, a)`, ``[year, sex, age]`` (:func:`current_law_reference_ages`).
    minimum_age_shift : numpy.ndarray
        :math:`\mu(t)`, share of the rise by which the earliest age of early drawing rises,
        ``[year]``.
    early_years : float or numpy.ndarray
        :math:`n^{\text{V}}_0`, years of early drawing under current law; an array of the shape of
        ``claiming`` for a window that differs by cohort (decision C-1.6).
    new_law : numpy.ndarray or None
        :math:`g`, ``[year, sex, age]`` (:func:`draws_under_the_new_law`); ``None`` is 1.

    Returns
    -------
    numpy.ndarray
        :math:`e`, years, ``[year, sex, age]``; 0 wherever the reference age is that of current
        law.
    """
    rise = reference_age - current_law
    moved = minimum_age_shift[:, None, None] * np.maximum(rise, 0.0)
    if new_law is not None:
        moved = np.where(new_law, moved, 0.0)
    extension = (claiming - current_law) - moved
    return np.where(rise != 0, np.maximum(extension, -early_years), 0.0)


def start_of_the_reform(parameters: ResolvedParameters) -> np.ndarray:
    """First year after the base year with another reference age than that of current law.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.

    Returns
    -------
    numpy.ndarray
        Calendar year, ``[sex]``; infinite without another reference age.
    """
    current_law = parameters.at_start("reference_age_base_year")
    start = np.full(len(SEX_NAMES), np.inf)
    for sex, name in enumerate(SEX_NAMES):
        changed = parameters.years[1:][parameters[f"reference_age_{name}"][1:] != current_law]
        if changed.size:
            start[sex] = changed[0]
    return start


def law_in_force(
    parameters: ResolvedParameters, reference_age: np.ndarray, current_law: np.ndarray
) -> np.ndarray:
    r"""Reference age of the law in force in each year: a reform counts from its first year on.

    :func:`reference_ages` gives a cohort its higher reference age at every age, because the
    participation rates rise before the reform starts (decision B-2.2). The pensions of the years
    before the reform follow the law of these years (decision C-1.7).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.
    reference_age, current_law : numpy.ndarray
        :math:`a^{R}_s` and :math:`\bar a^{R}_s`, ``[year, sex, age]``.

    Returns
    -------
    numpy.ndarray
        Reference age in years, ``[year, sex, age]``.
    """
    before = parameters.years[:, None] < start_of_the_reform(parameters)[None, :]
    return np.where(before[:, :, None], current_law, reference_age)


def draws_under_the_new_law(
    parameters: ResolvedParameters,
    reference_age: np.ndarray,
    current_law: np.ndarray,
    early_years: float | np.ndarray,
) -> np.ndarray:
    r"""Whether a cohort begins to draw early only once the reform is in force (decision C-1.7).

    Who draws early before a higher reference age is in force keeps the law of that day: the
    earliest age and the cut. The model lets the early drawers of a cohort begin at the earliest
    age, so the cohort is under the new law if it reaches the earliest age of current law in the
    first year :math:`S_s` of the reform or later:

    .. math::

        g_s(t, a) = \begin{cases}
            1 & t - \bigl(a - (\bar a^{R}_s - n^{\text{V}}_0)\bigr) \ge S_s \\
            0 & \text{otherwise}
        \end{cases}

    After a fall of the reference age :math:`g = 1`: it holds in no year before the law does.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters; without ``early_cut_by_years_drawn`` every cohort is under the new law,
        as before version 1.1.
    reference_age, current_law : numpy.ndarray
        :math:`a^{R}_s` and :math:`\bar a^{R}_s`, ``[year, sex, age]``.
    early_years : float or numpy.ndarray
        :math:`n^{\text{V}}_0`, as in :func:`early_drawing_extension`.

    Returns
    -------
    numpy.ndarray
        :math:`g_s`, ``[year, sex, age]``.
    """
    if not parameters.at_start("early_cut_by_years_drawn"):
        return np.ones(reference_age.shape, dtype=bool)
    age = np.arange(reference_age.shape[2])
    reached = parameters.years[:, None, None] - (age - (current_law - early_years))
    start = start_of_the_reform(parameters)
    return (reference_age <= current_law) | (reached >= start[None, :, None])


def reference_age_of_the_year(reference_age: np.ndarray, current_law: float) -> np.ndarray:
    """Reference age of the cohort reaching the age of current law in each year.

    This is the value a year stands for in the parameters (the cohort that turns 65 then); for
    women of the transition cohorts it is the value of their cohort.

    Parameters
    ----------
    reference_age : numpy.ndarray
        :math:`a^{R}_s(t, a)` in years, ``[year, sex, age]``.
    current_law : float
        Reference age of current law in years.

    Returns
    -------
    numpy.ndarray
        Reference age in years, ``[year, sex]``.
    """
    return reference_age[:, :, int(current_law)]


def reference_age_of_cohorts(
    reference_age: np.ndarray, n_ages: int, current_law_age: float
) -> np.ndarray:
    r"""Reference age of the cohort aged :math:`a` at the end of year :math:`t`, without AHV 21.

    The parameter names a reference age per year. It applies to the cohort that reaches the
    reference age of current law :math:`a^{R}_0` in that year, from the year after the base
    year :math:`t_0` on. Who reached it up to the base year keeps it, and in the base year
    itself, which is observed, everybody has the reference age of current law (decisions C-1.1
    and C-1.3):

    .. math::

        a^{R}(t, a) =
        \begin{cases}
            a^{R}\bigl(t - a + \lfloor a^{R}_0 \rfloor\bigr)
                & t > t_0 \text{ and } t - a + \lfloor a^{R}_0 \rfloor > t_0 \\
            a^{R}_0 & \text{otherwise}
        \end{cases}

    So another reference age, whether in every year or from some year on, moves the cohorts that
    follow. It changes neither the base year nor the pensions of those who had reached the
    reference age by then.

    A cohort whose reference age falls below current law would reach it before the law is in
    force. Until then the lowest reference age that has been in force since the base year holds
    (decision C-1.5):

    .. math::

        a^{R}(t, a) \leftarrow \max\Bigl(a^{R}(t, a),\ \min_{t_0 < y \le t} a^{R}(y)\Bigr)
        \qquad \text{if } a^{R}(t, a) < a^{R}_0

    Parameters
    ----------
    reference_age : numpy.ndarray
        Reference age per year in years, ``[year]``; the first entry is the base year.
    n_ages : int
        Number of ages of the model, from age 0.
    current_law_age : float
        :math:`a^{R}_0`, the reference age of current law in years, to which the statistics of
        the base year belong.

    Returns
    -------
    numpy.ndarray
        Reference age in years, ``[year, age]``; cohorts that reach the age after the last
        model year take its value.
    """
    n_years = len(reference_age)
    reached = np.arange(n_years)[:, None] - np.arange(n_ages)[None, :] + int(current_law_age)
    by_cohort = reference_age[np.clip(reached, 0, n_years - 1)].astype(float)
    by_cohort[reached <= 0] = current_law_age
    by_cohort[0] = current_law_age
    in_force = np.concatenate([[current_law_age], reference_age[1:]])
    lowest = np.minimum.accumulate(in_force)[:, None]
    return np.where(by_cohort < current_law_age, np.maximum(by_cohort, lowest), by_cohort)


def reference_age_by_cohort(
    years: np.ndarray,
    general: np.ndarray,
    last_old_cohort: float,
    old_age: float,
    step_ages: np.ndarray,
) -> np.ndarray:
    r"""Reference age :math:`a^{R}_w(c)` of the women aged :math:`a` at the end of year :math:`t`.

    The law fixes the reference age of women by cohort :math:`c = t - a`: the old age up to the
    last cohort before the transition, then one step per cohort, then the general reference age
    of the cohort (equation `@eq-referenzalter`; decision C-1.1):

    .. math::

        a^{R}_w(c) =
        \begin{cases}
            a^{R}_{\text{old}} & c \le c_0 \\
            \min\bigl(a^{R}_{k},\ a^{R}(t, a)\bigr) & c = c_0 + k,\ k = 1, \dots, K \\
            a^{R}(t, a) & c > c_0 + K
        \end{cases}

    Parameters
    ----------
    years : numpy.ndarray
        The model years.
    general : numpy.ndarray
        :math:`a^{R}(t, a)`, reference age of each cohort without the transition, in years,
        ``[year, age]`` (:func:`reference_age_of_cohorts`).
    last_old_cohort : float
        :math:`c_0`, the last year of birth with the old reference age.
    old_age : float
        :math:`a^{R}_{\text{old}}`, in years.
    step_ages : numpy.ndarray
        :math:`a^{R}_1, \dots, a^{R}_K` of the cohorts :math:`c_0 + 1, \dots`, in years.

    Returns
    -------
    numpy.ndarray
        Reference age in years, ``[year, age]``.
    """
    cohort = years[:, None] - np.arange(general.shape[1])[None, :]
    step = (cohort - last_old_cohort).astype(int)
    by_cohort = general.astype(float)
    by_cohort[step <= 0] = old_age
    for position, age in enumerate(step_ages):
        cells = step == position + 1
        by_cohort[cells] = np.minimum(age, general[cells])
    return by_cohort
