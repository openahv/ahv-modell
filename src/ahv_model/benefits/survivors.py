r"""Survivors', children's and supplementary pensions in December (decisions C-2.1 to C-2.8).

Method report, chapter «Leistungen», section «Weitere Leistungen» (`@sec-weitere-leistungen`).
:math:`t_0` is the base year, :math:`P_s(a, t)` the population at 31 December, :math:`q_s(a, t)`
the death probability (module A), :math:`\lambda(a)` the weight of an age below a bound
(:mod:`ahv_model.benefits.drivers`).

Each part starts with its sum in December of the base year, in minimum pensions, and follows a
driver from law and demography, value(t) = start value times driver(t) / driver(:math:`t_0`):

* **Widows in Switzerland** follow the deaths of men, **widowers in Switzerland** those of women
  (decisions C-2.1 and C-2.2; Art. 23–24 and 24b AHVG).
* **Widows and widowers abroad** follow the old-age pensions abroad of the other sex times its
  death rate from the bound on (decision C-2.4).
* **Orphans** follow the deaths of both sexes below a fixed age (parameter
  ``orphan_driver_age_limit``, 65 in the base case; decision C-2.5;
  Art. 25 AHVG).
* **Children's pensions** in Switzerland follow the children with a claim, counted from the births
  by age of the parents; abroad the old-age pensions times the share of persons below the age limit
  in the population, and the effect of a reform from the count (decisions C-2.6 and C-2.10;
  Art. 22ter AHVG; :mod:`ahv_model.benefits.children`). The pension of a child is a share of that
  of the parent (Art. 35ter AHVG): it follows the new pension of the men.
* **Supplementary pensions for spouses** run off (decision C-2.7).

**Deaths** (decision C-2.8; equation `@eq-treiber-hinterlassene`) are the deaths the death
probabilities of the year let expect in the population at the end of the year, from the first age of
contributions :math:`a^{B}(t)` up to below a bound :math:`a^{G}`:

.. math::

    D^{\text{H}}_s(t) = \sum_{a \ge a^{B}(t)} q_s(a, t)\,P_s(a, t)\,\lambda(a)

The bound belongs to the person who survives: for the deaths of men (widows) it is the reference
age of the women of the same year of birth, for the deaths of women (widowers) that of the men. A
widow's pension ends when the widow draws the higher old-age pension (Art. 24b AHVG), not with an
age of the deceased. The death rate from the bound on is

.. math::

    q^{\text{H}}_s(t) = \frac{\sum_a q_s(a, t)\,P_s(a, t)\,\bigl(1 - \lambda(a)\bigr)}
        {\sum_a P_s(a, t)\,\bigl(1 - \lambda(a)\bigr)}

At a bound that is not a whole number (women born 1961 to 1963: 64.25 to 64.75) the age in which
it lies counts in part: with 64.25 the age 64 counts by a quarter below and by three quarters
above the bound.

**Widowers after the ruling of the ECHR** (decision C-2.3; equation `@eq-witwer-egmr`). An
additional stock with a yearly inflow :math:`z^{\text{EGMR}}` that follows the deaths of women
:math:`D^{\text{H}}_w` and an exit rate :math:`x^{\text{EGMR}}`, from the first year
:math:`t^{\text{EGMR}}` of the new rule on:

.. math::

    Z^{\text{EGMR}}(t) = Z^{\text{EGMR}}(t-1)\,\bigl(1 - x^{\text{EGMR}}\bigr)
        + z^{\text{EGMR}}\,\frac{D^{\text{H}}_w(t)}{D^{\text{H}}_w(t_0)},
    \qquad t \ge t^{\text{EGMR}}

**Supplementary pensions for spouses** run off by a share :math:`r` per year:
value(t) = start value times :math:`(1 - r)^{t - t_0}`.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from ahv_model.benefits.children import PensionerCounts, child_pension_drivers
from ahv_model.benefits.drivers import population_between, scaled_with
from ahv_model.demography import MEN, WOMEN, DemographyResults
from ahv_model.numerics import THOUSAND
from ahv_model.parameters import ResolvedParameters
from ahv_model.year_before import ages_on_1_january

GROUPS = ("widows", "widowers", "orphans", "children", "spouses")
"""The groups of :class:`SurvivorAndChildPensions`, in the order of its method ``stock``."""


@dataclass(frozen=True)
class SurvivorAndChildPensions:
    """Survivors', children's and supplementary pensions in December, in minimum pensions.

    Each field is ``[year]``, in Switzerland and abroad together.

    Attributes
    ----------
    widows : numpy.ndarray
        Widows' pensions (decisions C-2.1 and C-2.4).
    widowers : numpy.ndarray
        Widowers' pensions, with the additional stock after the ruling of the ECHR (decisions
        C-2.2 to C-2.4).
    orphans : numpy.ndarray
        Orphans' pensions (decision C-2.5).
    children : numpy.ndarray
        Children's pensions to old-age pensioners (decision C-2.6).
    spouses : numpy.ndarray
        Supplementary pensions for spouses (decision C-2.7).
    widowers_after_ruling : numpy.ndarray
        The additional stock of widowers' pensions after the ruling of the ECHR, part of
        ``widowers`` (decision C-2.3).
    changed_on_1_january : dict of str to numpy.ndarray
        Pensions of the December before under the rules of the year, ``[year - 1]``, for the groups
        that a reform of the reference age or of the age limit changes at once (decision C-5.8):
        widows, widowers and children.
    """

    widows: np.ndarray
    widowers: np.ndarray
    orphans: np.ndarray
    children: np.ndarray
    spouses: np.ndarray
    widowers_after_ruling: np.ndarray
    changed_on_1_january: dict[str, np.ndarray]

    def stock(self) -> np.ndarray:
        """All groups side by side, ``[year, group]`` in the order of :data:`GROUPS`."""
        return np.stack([getattr(self, group) for group in GROUPS], axis=1)

    def on_1_january(self) -> np.ndarray:
        """The same on 1 January of every year after the base year, ``[year - 1, group]``."""
        opening = self.stock()[:-1]
        for group, pensions in self.changed_on_1_january.items():
            opening[:, GROUPS.index(group)] = pensions
        return opening


def survivor_and_child_pensions(
    parameters: ResolvedParameters,
    demography: DemographyResults,
    reference_age: np.ndarray,
    current_law: np.ndarray,
    counts: PensionerCounts,
    pension_start: float,
    new_pension_men: np.ndarray,
) -> SurvivorAndChildPensions:
    """Survivors', children's and supplementary pensions in December of each year.

    Each part starts with its sum in December of the base year and follows its driver (module
    docstring); the widowers have, from the first year of the new rule on, an additional stock
    after the ruling of the ECHR.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario; the start values are in thousand francs per month.
    demography : DemographyResults
        Results of module A: population and death probabilities.
    reference_age : numpy.ndarray
        Reference age of the cohort at each age in years, ``[year, sex, age]``.
    current_law : numpy.ndarray
        The same under current law.
    counts : PensionerCounts
        Number of old-age pensions in Switzerland and abroad in December.
    pension_start : float
        Minimum pension of the base year in francs per month; it turns the start values into
        minimum pensions.
    new_pension_men : numpy.ndarray
        New pension of the men by contribution years and income against the base year, ``[year]``
        (:class:`ahv_model.benefits.pension_level.PensionLevels`). The pension of a child follows
        it if ``child_pension_follows_new_pension`` is 1.

    Returns
    -------
    SurvivorAndChildPensions
        The pensions in December by group, in minimum pensions.
    """
    years = parameters.years
    population = demography.population.population
    q = demography.inputs.death_probability
    first_age = parameters["contribution_first_age"]
    # The bound belongs to the survivor: men's deaths up to the women's reference age of their
    # year of birth (widows), women's deaths up to the men's (widowers).
    survivor_age = reference_age[:, ::-1, :]
    deaths = deaths_between(q, population, first_age, survivor_age)  # [year, sex]
    rate_old = death_rate_from(q, population, survivor_age)
    # On 1 January a lower reference age holds at once: widowed people get their old-age pension.
    then = ages_on_1_january(reference_age)[:, ::-1, :]
    here = deaths_between(q[:-1], population[:-1], first_age[:-1], then) / deaths[:-1]
    abroad_then = counts.on_1_january * death_rate_from(q[:-1], population[:-1], then)
    abroad_then = abroad_then / rate_old[:-1]
    orphan_bound = parameters["orphan_driver_age_limit"]
    parent_deaths = deaths_between(q, population, first_age, orphan_bound).sum(axis=1)
    count_abroad = counts.abroad

    def start(name: str) -> float:
        return parameters.at_start(name) * THOUSAND / pension_start

    widows_here = scaled_with(start("widow_pension_sum_switzerland_start"), deaths[:, MEN])
    widows_abroad = scaled_with(
        start("widow_pension_sum_abroad_start"), count_abroad[:, MEN] * rate_old[:, MEN]
    )
    total_widowers = start("widower_pension_sum_switzerland_start") + start(
        "widower_pension_sum_abroad_start"
    )
    ruling_year = int(parameters.at_start("widower_ruling_first_year"))
    if years[0] >= ruling_year:  # the level before the ruling, at most the sum of the base year
        before = {
            place: min(
                parameters.at_start(f"widower_level_before_ruling_{place}") * THOUSAND,
                start(f"widower_pension_sum_{place}_start"),
            )
            for place in ("switzerland", "abroad")
        }
    else:
        before = {
            place: start(f"widower_pension_sum_{place}_start")
            for place in ("switzerland", "abroad")
        }
    after_ruling = stock_with_inflow(
        total_widowers - sum(before.values()),
        parameters.at_start("widower_ruling_inflow") * THOUSAND,
        parameters["widower_ruling_exit_rate"],
        deaths[:, WOMEN],
        ruling_year,
        years,
    )
    widowers_here = scaled_with(before["switzerland"], deaths[:, WOMEN])
    widowers_abroad = scaled_with(before["abroad"], count_abroad[:, WOMEN] * rate_old[:, WOMEN])
    orphans = scaled_with(start("orphan_pension_sum_start"), parent_deaths)
    in_switzerland, abroad, children_then = child_pension_drivers(
        parameters, demography, reference_age, current_law, counts
    )
    follows = parameters["child_pension_follows_new_pension"]
    each = 1 + follows * (new_pension_men - 1)  # pension of a child against the base year
    children = scaled_with(
        start("child_pension_sum_switzerland_start"), in_switzerland * each
    ) + scaled_with(start("child_pension_sum_abroad_start"), abroad * each)
    spouses = running_off(
        start("spouse_supplement_sum_start"), parameters["spouse_supplement_decline"]
    )
    return SurvivorAndChildPensions(
        widows=widows_here + widows_abroad,
        widowers=widowers_here + widowers_abroad + after_ruling,
        orphans=orphans,
        children=children,
        spouses=spouses,
        widowers_after_ruling=after_ruling,
        changed_on_1_january={
            "widows": widows_here[:-1] * here[:, MEN] + widows_abroad[:-1] * abroad_then[:, MEN],
            "widowers": widowers_here[:-1] * here[:, WOMEN]
            + widowers_abroad[:-1] * abroad_then[:, WOMEN]
            + after_ruling[:-1],
            "children": children[:-1] * children_then,
        },
    )


def deaths_between(
    death_probability: np.ndarray,
    population: np.ndarray,
    first_age: int | np.ndarray,
    upper_age: np.ndarray,
) -> np.ndarray:
    r"""Expected deaths from ``first_age`` up to below the bound, :math:`D^{\text{H}}_s(t)`.

    Formula in the module docstring (decision C-2.8).

    Parameters
    ----------
    death_probability : numpy.ndarray
        :math:`q_s(a, t)`, probability to die in the year, ``[year, sex, age]``.
    population : numpy.ndarray
        :math:`P_s(a, t)`, persons at 31 December, ``[year, sex, age]``.
    first_age : int or numpy.ndarray
        :math:`a^{B}`, in years, as in :func:`ahv_model.benefits.drivers.population_between`.
    upper_age : numpy.ndarray
        :math:`a^{G}`, in years, as in :func:`ahv_model.benefits.drivers.population_between`.

    Returns
    -------
    numpy.ndarray
        :math:`D^{\text{H}}_s(t)`, persons, ``[year, sex]``.
    """
    return population_between(death_probability * population, first_age, upper_age)


def death_rate_from(
    death_probability: np.ndarray, population: np.ndarray, upper_age: np.ndarray
) -> np.ndarray:
    r"""Death rate of the persons from the bound on, :math:`q^{\text{H}}_s(t)` (decision C-2.4).

    Formula in the module docstring.

    Parameters
    ----------
    death_probability : numpy.ndarray
        :math:`q_s(a, t)`, ``[year, sex, age]``.
    population : numpy.ndarray
        :math:`P_s(a, t)`, persons, ``[year, sex, age]``.
    upper_age : numpy.ndarray
        :math:`a^{G}`, in years, as in :func:`ahv_model.benefits.drivers.population_between`.

    Returns
    -------
    numpy.ndarray
        :math:`q^{\text{H}}_s(t)`, share per year, ``[year, sex]``.
    """
    deaths = death_probability * population
    older_deaths = deaths.sum(axis=2) - population_between(deaths, 0, upper_age)
    older = population.sum(axis=2) - population_between(population, 0, upper_age)
    return older_deaths / older


def stock_with_inflow(
    start: float,
    inflow: float,
    exit_rate: np.ndarray,
    driver: np.ndarray,
    from_year: int,
    years: np.ndarray,
) -> np.ndarray:
    r"""Additional stock :math:`Z^{\text{EGMR}}(t)` from ``from_year`` on (module docstring).

    Before ``from_year`` the stock stays at its start value (decision C-2.3).

    Parameters
    ----------
    start : float
        :math:`Z^{\text{EGMR}}(t_0)`, in any unit (the model uses minimum pensions).
    inflow : float
        :math:`z^{\text{EGMR}}`, in the unit of ``start`` per year.
    exit_rate : numpy.ndarray
        :math:`x^{\text{EGMR}}`, share per year, ``[year]``.
    driver : numpy.ndarray
        :math:`D^{\text{H}}_w(t)`, ``[year]``; the first entry is the base year.
    from_year : int
        :math:`t^{\text{EGMR}}`, calendar year.
    years : numpy.ndarray
        Calendar years, ``[year]``.

    Returns
    -------
    numpy.ndarray
        :math:`Z^{\text{EGMR}}(t)`, ``[year]``, in the unit of ``start``.
    """
    stock = np.full(len(years), float(start))
    for i in range(1, len(years)):
        if years[i] >= from_year:
            stock[i] = stock[i - 1] * (1 - exit_rate[i]) + inflow * driver[i] / driver[0]
        else:
            stock[i] = stock[i - 1]
    return stock


def running_off(start: float, decline: np.ndarray) -> np.ndarray:
    r"""A stock without new cases that falls by a share :math:`r` a year (decision C-2.7).

    Parameters
    ----------
    start : float
        The value of the base year, in any unit.
    decline : numpy.ndarray
        :math:`r`, share per year, ``[year]``; each year uses its own value.

    Returns
    -------
    numpy.ndarray
        ``start`` times :math:`(1 - r)^{t - t_0}`, ``[year]``.
    """
    kept = np.concatenate([[1.0], 1 - decline[1:]])
    return start * np.cumprod(kept)
