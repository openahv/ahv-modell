r"""Women: widows in the pension statistics, early drawing of the transition cohorts (C-1.6).

Method report, chapter «Leistungen», section «Bezugsquote» (`@eq-witwen-statistik`,
`@eq-quote-frauen`, `@eq-vorbezug-uebergang` and `@eq-hoehe-vorbezug-frauen`).

**Widows in the statistics.** The statistics by age count the widows' pensions of women who have
reached the reference age among the old-age pensions, the statistics by type do not. The model takes
them out of the old-age pensions from the entry age :math:`a^{E}` on, with the same share at every
age, and adds them to the difference of the two statistics, the old-age pensions below
:math:`a^{E}`:

.. math::

    R_w(a) = R^{\text{obs}}_w(a)\,\Bigl(1 - \frac{W}{\sum_b R^{\text{obs}}_w(b)}\Bigr), \qquad
    R^{\text{V}}_w = R^{\text{V,obs}}_w + W

and the same for the sums with the mean pension :math:`r^{W}` of these widows. Their pensions stay
in the widows' pensions (decision C-2.1). For the Decembers of the ageing factors (decision C-3.8)
the number is :math:`W(y) = W(t_0) - g^{W}(t_0 - y)` and the mean pension follows the minimum
pension.

**Year of the reference age.** Women reach it below :math:`a^{E}`, where the statistics give no
ages. Between the year of the reference age and the year after the rate rises as for the men:

.. math::

    \beta_w(0) = \beta_w(1)\,\frac{\beta_m(0)}{\beta_m(1)}

**Early drawing.** Women of the cohorts 1961 to 1969 may draw from the age of 62 on, with smaller
cuts (Art. 40c AHVG): their window has :math:`n_c = \bar a^{R}(c) - 62` years, that of the others
:math:`n^{\text{V}}`. The rate is :math:`v_{\text{Ü}}(t)` in the transition cohorts and
:math:`v_{\text{N}}` in the others. It rises from the year in which the smaller cuts came into
force (2025) until the window has its full length; in the base year it is the one that meets the
pensions counted below :math:`a^{E}`:

.. math::

    \beta_w(d) = u^{\beta}(d)\,\beta_w(0) + u^{v}(d, n_c)\,v_c \quad (d \le 0), \qquad
    v(t_0) = \frac{R^{\text{V}}_w - \beta_w(0) \sum_{a < a^{E}} P_w\,u^{\beta}}
        {\sum_{a < a^{E}} P_w\,u^{v}}

With another reference age the window grows or shrinks by :math:`e` like that of the others
(decision C-1.4). It closes after :math:`n_c` years, not after :math:`n^{\text{V}}`: nobody draws
before the age of 62 (:func:`window_change`).

**Level below the entry age.** Who has reached the reference age draws a new pension without a cut,
who draws early a smaller one. With the part :math:`\phi = u^{\beta} \beta_w(0) / \beta_w(d)` of the
pensions of a cell:

.. math::

    r_w(a, t) = r^{N}_w(t)\,\bigl(\phi + (1 - \phi)\,\varepsilon_c\bigr)

with :math:`\varepsilon_c = \varepsilon_{\text{Ü}}` in the transition cohorts from 2025 on and the
men's level :math:`\varepsilon_m(a, t)` in the others (the same cuts by law, also with another rate:
:func:`ahv_model.benefits.pension_level.change_of_early_level`); in the base year the one
that meets the sum below :math:`a^{E}`. From :math:`a^{E}` on the pensions of the transition
cohorts differ from those of the cohorts before by the factor :math:`z_{\text{Ü}}`: more of them
draw early, with smaller cuts.
"""

from __future__ import annotations

from dataclasses import dataclass, replace

import numpy as np

from ahv_model.benefits.pension_level import PensionLevels, change_of_early_level
from ahv_model.benefits.pensioners import interpolation_weights
from ahv_model.demography import WOMEN
from ahv_model.numerics import THOUSAND
from ahv_model.parameters import ResolvedParameters
from ahv_model.reference_age import early_drawing_extension


def rule_applies(parameters: ResolvedParameters) -> bool:
    """Whether the rule of decision C-1.6 is on (parameter ``women_take_up_rule``)."""
    return parameters.at_start("women_take_up_rule") > 0


def without_widows(parameters: ResolvedParameters) -> ResolvedParameters:
    """The pension statistics with the widows counted among the old-age pensions taken out.

    Formula in the module docstring (@eq-witwen-statistik), for the base year and the years before
    it. Without the rule the parameters stay as they are.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the pension statistics, ``widows_in_old_age_statistics``,
        ``widows_in_old_age_statistics_growth``, ``widows_in_old_age_statistics_mean`` and the
        history of the minimum pension.

    Returns
    -------
    ResolvedParameters
        A copy with the changed tables and start values of the women.
    """
    if not rule_applies(parameters):
        return parameters
    widows = parameters.at_start("widows_in_old_age_statistics")
    mean = parameters.at_start("widows_in_old_age_statistics_mean")
    growth = parameters.at_start("widows_in_old_age_statistics_growth")
    base_year, minimum = int(parameters.years[0]), parameters.at_start("minimum_pension")
    counts = parameters.tables["old_age_pensions_switzerland"]
    sums = parameters.tables["old_age_pension_sums_switzerland"]
    number, amount = counts.values.copy(), sums.values.copy()
    for row, year in enumerate(counts.years):
        if year > base_year or year not in {base_year, *parameters.history["minimum_pension"]}:
            continue  # later Decembers are not read; without a minimum pension neither
        before = parameters.history["minimum_pension"].get(int(year), minimum)
        counted = max(widows - growth * (base_year - year), 0.0)
        share = counts.values[row, WOMEN] / counts.values[row, WOMEN].sum()
        number[row, WOMEN] -= counted * share
        francs = mean * (before if year < base_year else minimum) / minimum
        amount[row, WOMEN] -= counted * share * francs / THOUSAND
    early = "old_age_pensions_early_women"
    early_sum = "old_age_pension_sum_early_women"
    return replace(
        parameters,
        tables={
            **parameters.tables,
            "old_age_pensions_switzerland": replace(counts, values=number),
            "old_age_pension_sums_switzerland": replace(sums, values=amount),
        },
        values={
            **parameters.values,
            early: parameters[early] + widows,
            early_sum: parameters[early_sum] + widows * mean / THOUSAND,
        },
    )


@dataclass(frozen=True)
class EarlyDrawing:
    r"""Early drawing of the women, cell by cell (decision C-1.6).

    Attributes
    ----------
    cells : numpy.ndarray
        Whether the cell takes the values below instead of the profile, ``[year, sex, age]``.
    years : numpy.ndarray
        :math:`n_c`, years of early drawing under current law, ``[year, sex, age]``.
    rate : numpy.ndarray
        :math:`v_c`, rate of early drawing, share, ``[year, sex, age]``.
    level : numpy.ndarray
        :math:`\varepsilon_c`, pension drawn early against the new pension, same shape.
    transition : numpy.ndarray
        Whether the cell belongs to a woman of the transition cohorts, ``[year, age]``.
    """

    cells: np.ndarray
    years: np.ndarray
    rate: np.ndarray
    level: np.ndarray
    transition: np.ndarray


def early_drawing_of_women(
    parameters: ResolvedParameters,
    current_law: np.ndarray,
    population_start: np.ndarray,
    first_rate: float,
    new_pension_start: float,
    level_men: float,
    entry_age: int,
) -> EarlyDrawing | None:
    r"""Window, rate and level of early drawing of the women by year and age.

    Formulas in the module docstring (@eq-vorbezug-uebergang and @eq-hoehe-vorbezug-frauen).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters after :func:`without_widows`.
    current_law : numpy.ndarray
        Reference age of current law by cohort, ``[year, sex, age]``.
    population_start : numpy.ndarray
        Women at the end of the base year, ``[age]``.
    first_rate : float
        :math:`\beta_w(0)`.
    new_pension_start : float
        New pension of the women in the base year, francs per month.
    level_men : float
        :math:`\varepsilon_m`.
    entry_age : int
        :math:`a^{E}`.

    Returns
    -------
    EarlyDrawing or None
        ``None`` without the rule.

    Raises
    ------
    ValueError
        If the start values give a rate or a level outside 0 to 1.
    """
    if not rule_applies(parameters):
        return None
    ages = np.arange(current_law.shape[2])
    cohort = parameters.years[:, None] - ages[None, :]
    last_old = parameters.at_start("ahv21_last_cohort_old_reference_age")
    last = parameters.at_start("early_withdrawal_transition_last_cohort")
    transition = (cohort > last_old) & (cohort <= last)
    from_age = parameters.at_start("early_withdrawal_transition_first_age")
    years = np.where(
        transition,
        current_law[:, WOMEN] - from_age,
        parameters.at_start("early_withdrawal_years"),
    )
    rate = np.where(
        transition,
        parameters["early_withdrawal_rate_transition"][:, None],
        parameters.at_start("early_withdrawal_rate_women"),
    )
    in_force = parameters.years[:, None] >= parameters.at_start("early_withdrawal_transition_start")
    level = np.full(transition.shape, level_men)
    level[:, :entry_age] *= change_of_early_level(parameters, entry_age)
    level = np.where(
        transition & in_force, parameters.at_start("early_pension_level_transition"), level
    )
    # The base year is observed: one rate and one level that meet the number and the sum below 65.
    at_first, at_early = interpolation_weights(ages - current_law[0, WOMEN], years[0])
    below = ages < entry_age
    at_reference = first_rate * (population_start * at_first)[below].sum()
    pensions = parameters.at_start("old_age_pensions_early_women")
    early = pensions - at_reference
    rate[0] = early / (population_start * at_early)[below].sum()
    in_new_pensions = (
        parameters.at_start("old_age_pension_sum_early_women") * THOUSAND / new_pension_start
    )
    level[0] = (in_new_pensions - at_reference) / early
    if not (0 <= rate[0, 0] <= 1 and 0 <= level[0, 0] <= 1):
        raise ValueError(
            "Modul C: Die Altersrenten der Frauen unter 65 Jahren im Basisjahr ergeben beim "
            f"Vorbezug eine Quote von {rate[0, 0]:.3f} und eine Rentenhöhe von {level[0, 0]:.3f}. "
            "Startwerte der AHV-Statistik, Bevölkerung und Referenzalter passen nicht zusammen."
        )
    shape = current_law.shape
    cells = np.zeros(shape, dtype=bool)
    cells[:, WOMEN] = True

    def for_women(values: np.ndarray) -> np.ndarray:
        full = np.zeros(shape)
        full[:, WOMEN] = values
        return full

    return EarlyDrawing(cells, for_women(years), for_women(rate), for_women(level), transition)


def window_change(
    parameters: ResolvedParameters,
    early: EarlyDrawing | None,
    extension: np.ndarray | None,
    claiming: np.ndarray,
    reference_age: np.ndarray,
    current_law: np.ndarray,
    new_law: np.ndarray,
) -> np.ndarray | None:
    r"""Years by which another reference age changes the window of early drawing.

    :math:`e` of decision C-1.4 for everybody but the women of the transition cohorts: their window
    of :math:`n_c` years closes after :math:`n_c` years, at the age of 62 (Art. 40c AHVG).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with ``early_withdrawal_minimum_age_shift``.
    early : EarlyDrawing or None
        :func:`early_drawing_of_women`.
    extension : numpy.ndarray or None
        :func:`ahv_model.reference_age.early_drawing_extension` for the window of
        :math:`n^{\text{V}}` years, ``[year, sex, age]``; ``None`` without another reference age.
    claiming, reference_age, current_law : numpy.ndarray
        Reference age that the take-up follows, that of the run and that of current law, same shape.
    new_law : numpy.ndarray
        :math:`g` for the windows of the cohorts
        (:func:`ahv_model.reference_age.draws_under_the_new_law`), same shape.

    Returns
    -------
    numpy.ndarray or None
        :math:`e` in years, same shape; ``extension`` itself without the rule.
    """
    if early is None or extension is None:
        return extension
    own = early_drawing_extension(
        claiming,
        reference_age,
        current_law,
        parameters["early_withdrawal_minimum_age_shift"],
        early.years,
        new_law,
    )
    return np.where(early.cells, own, extension)


def factor_of_the_transition(
    parameters: ResolvedParameters, early: EarlyDrawing | None, shape: tuple[int, ...], entry: int
) -> np.ndarray:
    r"""Factor :math:`z_{\text{Ü}}` on the pensions of the transition cohorts from the entry age on.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: ``transition_new_pension_factor``.
    early : EarlyDrawing or None
        :func:`early_drawing_of_women`; ``None`` gives 1 everywhere.
    shape : tuple of int
        Shape of the result, ``(year, sex, age)``.
    entry : int
        :math:`a^{E}`.

    Returns
    -------
    numpy.ndarray
        1 for every cohort that entered the statistics up to the base year and for the others
        outside the transition.
    """
    factor = np.ones(shape)
    if early is not None:
        ages = np.arange(shape[2])
        entered = parameters.years[:, None] - (ages[None, :] - entry) > parameters.years[0]
        factor[:, WOMEN] = np.where(
            early.transition & entered & (ages >= entry),
            parameters.at_start("transition_new_pension_factor"),
            1.0,
        )
    return factor


def with_early_drawing_of_women(
    parameters: ResolvedParameters,
    levels: PensionLevels,
    early: EarlyDrawing | None,
    first_rate: float,
    offset: np.ndarray,
    window_extension: np.ndarray | None,
    entry_age: int,
) -> PensionLevels:
    r"""The women's pensions below the entry age by what they draw, and those of the transition.

    :math:`r_w(a, t) = r^{N}_w(t)(\phi + (1 - \phi)\varepsilon_c)` below the entry age, the factor
    :math:`z_{\text{Ü}}` from it on (@eq-hoehe-vorbezug-frauen).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: ``transition_new_pension_factor`` and ``maximum_pension_factor``.
    levels : PensionLevels
        Mean pensions of :func:`ahv_model.benefits.pension_level.pension_levels`.
    early : EarlyDrawing or None
        :func:`early_drawing_of_women`; ``None`` leaves the levels as they are.
    first_rate : float
        :math:`\beta_w(0)`.
    offset : numpy.ndarray
        :math:`d`, years past the claiming age, ``[year, sex, age]``.
    window_extension : numpy.ndarray or None
        Years by which a higher reference age lengthens the window, same shape.
    entry_age : int
        :math:`a^{E}`.

    Returns
    -------
    PensionLevels
        The levels with the women's pensions changed.
    """
    if early is None:
        return levels
    extension = 0.0 if window_extension is None else window_extension[:, WOMEN]
    at_first, at_early = interpolation_weights(offset[:, WOMEN], early.years[:, WOMEN] + extension)
    drawn_at_reference = at_first * first_rate
    drawn = drawn_at_reference + at_early * early.rate[:, WOMEN]
    part = np.divide(drawn_at_reference, drawn, out=np.zeros(drawn.shape), where=drawn > 0)
    mixed = part + (1 - part) * early.level[:, WOMEN]
    by_cohort, new = levels.by_cohort.copy(), levels.new.copy()
    below = slice(None, entry_age)
    by_cohort[:, WOMEN, below] = new[:, [WOMEN]] * mixed[:, below]
    factor = factor_of_the_transition(parameters, early, by_cohort.shape, entry_age)[:, WOMEN]
    ceiling = parameters["maximum_pension_factor"]
    raised = np.minimum(ceiling[:, None], by_cohort[:, WOMEN] * factor)
    by_cohort[:, WOMEN] = np.where(factor != 1, raised, by_cohort[:, WOMEN])
    new[:, WOMEN] = np.minimum(ceiling, new[:, WOMEN] * factor[:, entry_age])
    return replace(levels, by_cohort=by_cohort, new=new)
