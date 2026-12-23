r"""The cut of the husbands' pensions follows the age at which the wives draw (decision C-3.12).

Method report, chapter «Leistungen», section «Rentenhöhe» (`@eq-plafond-spaeter` and
`@eq-plafond-verschiebung`).

The two pensions of a couple are capped, and the incomes of the years of marriage are split, only
once both spouses draw a pension (Art. 35 para. 1 and Art. 29quinquies para. 3 AHVG). Husbands are
older on average, so many keep their full pension for some years until the wife draws hers. The
ageing factors of the men (decision C-3.8) hold these cuts at the ages of the time when women drew
from 64 on. If women draw later, through AHV 21 or a higher reference age, the cuts come later by
the same number of years; they do not fall away.

**Cuts by age.** Without new cuts the mean pension of a cohort of men would still rise a little,
because widowers receive a supplement (Art. 35bis AHVG). From the age :math:`a_1` on there are no
new cuts and the measured factor is this rise; at the entry age :math:`a^{E}` it is :math:`u_0`,
between them linear, :math:`u(a)`. The new cuts of a year of age are the gap to the measured factor,
below the entry age an assumption (:math:`\ell_0`, falling by the factor :math:`\kappa` per year
from the second year before the entry age on):

.. math::

    \ell(a) = \begin{cases}
        \max\bigl(1 + u(a) - \gamma^{\text{Alt}}_m(a),\ 0\bigr) & a^{E} \le a < a_1 \\
        \ell_0\,\kappa^{\max(a^{E} - 2 - a,\ 0)} & a < a^{E} \\
        0 & a \ge a_1
    \end{cases}
    \qquad
    \ln Q(a) = \sum_{b < a} \ln\bigl(1 - \ell(b)\bigr)

:math:`Q(a)` is the part of the pension a man keeps up to the age :math:`a` after the cuts, linear
in :math:`\ln Q` between two ages.

**Shift.** :math:`A_w(t)` is the age from which women draw at the end of year :math:`t`, and
:math:`s(t) = \varphi\,(A_w(t) - 64)` the shift against the time of the measurement (with the share
:math:`\varphi`, 1 by law). A cohort of men aged :math:`a` in year :math:`t`, whose level the model
carries forward from the age :math:`a_0` (its age in the base year, or the entry age if it enters
later), gets

.. math::

    r_m(a, t) \leftarrow r_m(a, t)\,
        \frac{Q\bigl(a - s(t)\bigr)}{Q(a)} \cdot \frac{Q(a_0)}{Q\bigl(a_0 - s(t_0)\bigr)}

The second factor takes out what the pensions of the base year already hold.
"""

from __future__ import annotations

from dataclasses import replace

import numpy as np

from ahv_model.benefits.couple_cap import share_undone_by_cohort
from ahv_model.benefits.pension_level import PensionLevels
from ahv_model.demography import MEN
from ahv_model.parameters import ResolvedParameters


def age_women_draw_from(claiming_age: np.ndarray) -> np.ndarray:
    r"""Age :math:`A_w(t)` from which women draw their pension at the end of each year.

    The youngest cohort of which a part has reached its claiming age, birthdays spread evenly over
    the year: everybody older than that age draws. If the claiming age jumps by more than a year
    between two cohorts, the age of the last cohort before the jump holds.

    Parameters
    ----------
    claiming_age : numpy.ndarray
        :math:`a^{B}_w(t, a)`, claiming age of the women aged :math:`a` at the end of the year,
        ``[year, age]`` from age 0.

    Returns
    -------
    numpy.ndarray
        :math:`A_w(t)` in years, ``[year]``.
    """
    ages = np.arange(claiming_age.shape[1])
    youngest = np.argmax(claiming_age < ages + 1, axis=1)
    return np.maximum(claiming_age[np.arange(len(claiming_age)), youngest], youngest)


def log_share_kept(
    ageing: np.ndarray,
    entry_age: int,
    n_ages: int,
    cut_before_entry: float,
    ratio_younger: float,
    rise_at_entry: float,
    last_age: int,
) -> np.ndarray:
    r""":math:`\ln Q(a)` at every whole age (formula in the module docstring).

    Parameters
    ----------
    ageing : numpy.ndarray
        :math:`\gamma^{\text{Alt}}_m(a)` of the men from the entry age on, ``[age]``.
    entry_age : int
        :math:`a^{E}`, in years.
    n_ages : int
        Number of ages of the model, from age 0.
    cut_before_entry : float
        :math:`\ell_0`, cut in each of the two years of age before the entry age, share.
    ratio_younger : float
        :math:`\kappa`, factor per year of age below that.
    rise_at_entry : float
        :math:`u_0`, rise without new cuts at the entry age, share.
    last_age : int
        :math:`a_1`, first age without new cuts.

    Returns
    -------
    numpy.ndarray
        :math:`\ln Q(a)`, ``[age]`` from age 0, with :math:`\ln Q(0) = 0`.
    """
    ages = np.arange(n_ages)
    cut = np.zeros(n_ages)
    below = ages < entry_age
    cut[below] = cut_before_entry * ratio_younger ** np.maximum(entry_age - 2 - ages[below], 0)
    between = np.arange(entry_age, last_age)
    rise = np.interp(
        between, [entry_age, last_age], [rise_at_entry, ageing[last_age - entry_age] - 1]
    )
    cut[between] = np.maximum(1 + rise - ageing[between - entry_age], 0)
    return np.concatenate([[0.0], np.cumsum(np.log1p(-cut[:-1]))])


def later_cut_factor(log_kept: np.ndarray, shift: np.ndarray, entry_age: int) -> np.ndarray:
    r"""Factor on the men's mean pension by age and year (@eq-plafond-verschiebung).

    Parameters
    ----------
    log_kept : numpy.ndarray
        :math:`\ln Q(a)`, ``[age]`` (:func:`log_share_kept`).
    shift : numpy.ndarray
        :math:`s(t)` in years, ``[year]``; the first entry is the base year.
    entry_age : int
        :math:`a^{E}`, in years.

    Returns
    -------
    numpy.ndarray
        The factor, ``[year, age]``; exactly 1 in the base year and wherever nothing shifts.
    """
    ages = np.arange(len(log_kept))
    years = np.arange(len(shift))
    known_from = np.where(ages < entry_age, ages, np.maximum(ages - years[:, None], entry_age))

    def kept(age: np.ndarray) -> np.ndarray:
        return np.interp(age, ages, log_kept)

    now = kept(ages - shift[:, None]) - log_kept
    at_start = kept(known_from - shift[0]) - log_kept[known_from]
    return np.exp(now - at_start)


def with_later_couple_cut(
    parameters: ResolvedParameters,
    levels: PensionLevels,
    claiming_age_women: np.ndarray,
    entry_age: int,
    begun: np.ndarray,
    share_claimed: np.ndarray,
) -> PensionLevels:
    """Shift the cuts in the husbands' pensions with the age at which women draw (C-3.12).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: the cap (:func:`ahv_model.benefits.couple_cap.share_undone_by_cohort`),
        ``couple_cut_follows_wife``, ``couple_cut_men_before_entry``,
        ``couple_cut_men_ratio_younger``, ``widowed_rise_men_at_entry`` and
        ``couple_cut_men_last_age``.
    levels : PensionLevels
        Mean pensions with the ageing factors
        (:func:`ahv_model.benefits.pension_level.pension_levels`).
    claiming_age_women : numpy.ndarray
        Claiming age of the women, ``[year, age]``
        (:func:`ahv_model.reference_age.claiming_reference_ages`).
    entry_age : int
        Entry age of the pension statistics.
    begun, share_claimed : numpy.ndarray
        Year in which the cohorts of the men begin and share of their pensions drawn from the
        claiming age on, ``[year, age]`` (:mod:`ahv_model.benefits.new_pensions`).

    Returns
    -------
    PensionLevels
        The levels with the men's pensions changed, up to the maximum pension.
    """
    log_kept = log_share_kept(
        levels.ageing[MEN],
        entry_age,
        levels.by_cohort.shape[2],
        parameters.at_start("couple_cut_men_before_entry"),
        parameters.at_start("couple_cut_men_ratio_younger"),
        parameters.at_start("widowed_rise_men_at_entry"),
        int(parameters.at_start("couple_cut_men_last_age")),
    )
    old_age = parameters.at_start("reference_age_women_cohort_1960")
    shift = parameters["couple_cut_follows_wife"] * (
        age_women_draw_from(claiming_age_women) - old_age
    )
    factor = later_cut_factor(log_kept, shift, entry_age)
    # A higher cap undoes a part of the cut, so there is less to come later (decision C-3.13).
    undone = share_undone_by_cohort(parameters, entry_age, begun, share_claimed)
    factor = factor ** (1 - undone)
    ceiling = parameters["maximum_pension_factor"]

    def raised(level: np.ndarray, by: np.ndarray, limit: np.ndarray) -> np.ndarray:
        return np.where(by != 1, np.minimum(limit, level * by), level)

    by_cohort, new = levels.by_cohort.copy(), levels.new.copy()
    by_cohort[:, MEN] = raised(by_cohort[:, MEN], factor, ceiling[:, None])
    new[:, MEN] = raised(new[:, MEN], factor[:, entry_age], ceiling)
    return replace(levels, by_cohort=by_cohort, new=new)
