r"""Cohort-component projection of the population by sex and age (method of the BFS).

Method report: chapter «Demografie», section «Ein Jahr in sechs Schritten». Conventions:
Entscheid A-1.1 (Stichtag, Alter und Startbestand), Entscheid A-1.5 (Wanderung brutto statt
netto) and Entscheid A-1.6 (Wanderung und Geburten im Lauf des Jahres).

The population :math:`P_s(a, t)` is counted at 31 December of year :math:`t`, by sex :math:`s`
and age :math:`a` in completed years, :math:`a = 0, \dots, \omega` with the open age class
:math:`\omega` (110 and older). One year is computed in six steps:

1. **Start of the year** (@eq-jahresanfang). Everybody is one year older; :math:`J_s(a, t)`
   counts the persons who reach age :math:`a` during year :math:`t`:

   .. math::

       J_s(a, t) = P_s(a - 1, t - 1) \quad (1 \le a < \omega), \qquad
       J_s(\omega, t) = P_s(\omega - 1, t - 1) + P_s(\omega, t - 1)

2. **Immigration** (@eq-einwanderung) is a total times a profile by sex and age that sums to 1:
   :math:`W^{+}_s(a, t) = N^{+}(t) \cdot \eta_s(a, t)`.

3. **Emigration** (@eq-auswanderung) is a total, spread in proportion to emigration rate times
   population:

   .. math::

       W^{-}_s(a, t) = N^{-}(t) \cdot
           \frac{\nu_s(a, t)\, J_s(a, t)}{\sum_{s', a'} \nu_{s'}(a', t)\, J_{s'}(a', t)}

   For age 0 the newborns of the year are not known yet at this step; the children aged 0 at
   the end of the year before stand in for them in the weight.

   The rates of an age then are the official rates times one factor :math:`N^{-} / \sum \nu J`,
   close to 1 in the scenarios of the BFS. A setting that shrinks the population would raise it
   without end, because the total does not shrink with the persons who can leave. So the factor has
   an upper limit :math:`\kappa` (@eq-auswanderung-grenze, Entscheid A-1.9 (Obergrenze der
   Auswanderung)):

   .. math::

       N^{-}_{\text{eff}}(t) = \min\Bigl(N^{-}(t),\;
           \kappa \sum_{s', a'} \nu_{s'}(a', t)\, J_{s'}(a', t)\Bigr)

4. **Deaths** (@eq-todesfaelle). Persons who arrive or leave count for half the year:

   .. math::

       D_s(a, t) = q_s(a, t) \cdot
           \Bigl( J_s(a, t) + \tfrac{1}{2}\,\bigl(W^{+}_s(a, t) - W^{-}_s(a, t)\bigr) \Bigr)

5. **End of the year** (@eq-fortschreibung):
   :math:`P_s(a, t) = J_s(a, t) + W^{+}_s(a, t) - W^{-}_s(a, t) - D_s(a, t)`.

6. **Births** (@eq-geburten) come from the mean number of women during the year and a fertility
   profile :math:`\tilde f(a, t)` that sums to 1, scaled to the total fertility rate; they are
   split by the sex ratio at birth :math:`\gamma` (boys per girl, Entscheid A-1.7
   (Geschlechterverhältnis bei Geburt)):

   .. math::

       G(t) = \mathrm{TFR}(t) \sum_a \tilde f(a, t)\, \frac{J_w(a, t) + P_w(a, t)}{2}, \qquad
       G_m = G\, \frac{\gamma}{1 + \gamma}, \quad G_w = G\, \frac{1}{1 + \gamma}

   The newborns are the start of the year for age 0, :math:`J_s(0, t) = G_s(t)`; steps 4 and 5
   then apply to them like to every other age.

The women of fertile age at the end of the year do not depend on the births of the year, so
step 6 can use them before the newborns are added.

Steps 4 and 5 together give :math:`P = (1 - q)\,J + (1 - q/2)\,(W^{+} - W^{-})`. With
:math:`0 \le q \le 1` a stock can only turn negative if the emigrations of an age exceed what
lives and immigrates there. The limit of step 3 keeps the share that leaves an age at
:math:`\kappa \nu`, far below 1; should a stock turn negative all the same (a very high limit in
a scenario file), the projection stops (:func:`check_no_negative_stock`).
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from ahv_model.numerics import ROUNDING_TOLERANCE

MEN, WOMEN = 0, 1
"""Position of the sexes in every array (order of :data:`ahv_model.parameters.SEXES`)."""

SEX_NAMES = ("Männer", "Frauen")
"""German names of the sexes for messages, in the order of :data:`MEN` and :data:`WOMEN`."""


@dataclass(frozen=True)
class DemographyInputs:
    r"""Everything the projection needs, one value per model year where it changes over time.

    Attributes
    ----------
    years : numpy.ndarray
        The model years; the first one is the base year, ``[year]``.
    start_population : numpy.ndarray
        Population at 31 December of the base year in persons, ``[sex, age]``.
    mortality_factor : numpy.ndarray
        Mortality factor ξ of the ages below the taper age, without unit, ``[year, sex]``.
    death_probability : numpy.ndarray
        Prospective death probabilities ``q``, share, ``[year, sex, age]``.
    total_fertility_rate : numpy.ndarray
        Children per woman, ``[year]``.
    fertility_profile : numpy.ndarray
        Share :math:`\tilde f` of each age of the mother in the total fertility rate,
        ``[year, fertile age]``; sums to 1 in every year.
    first_fertile_age : int
        Age in years of the first column of ``fertility_profile``.
    sex_ratio_at_birth : numpy.ndarray
        :math:`\gamma`, boys per girl, ``[year]``.
    immigration : numpy.ndarray
        :math:`N^{+}`, immigrations in persons per year, ``[year]``.
    immigration_profile : numpy.ndarray
        Share :math:`\eta` of each sex and age in the immigrations, ``[year, sex, age]``; sums
        to 1 in every year.
    emigration : numpy.ndarray
        :math:`N^{-}`, emigrations in persons per year, ``[year]``.
    emigration_rate : numpy.ndarray
        Emigration rates :math:`\nu`, ``[year, sex, age]``; their proportions spread the total,
        their level counts only for the limit.
    emigration_limit : float
        :math:`\kappa`, largest multiple of the emigration rates, without unit (Entscheid A-1.9);
        infinity for no limit.
    """

    years: np.ndarray
    start_population: np.ndarray
    mortality_factor: np.ndarray
    death_probability: np.ndarray
    total_fertility_rate: np.ndarray
    fertility_profile: np.ndarray
    first_fertile_age: int
    sex_ratio_at_birth: np.ndarray
    immigration: np.ndarray
    immigration_profile: np.ndarray
    emigration: np.ndarray
    emigration_rate: np.ndarray
    emigration_limit: float = math.inf


@dataclass(frozen=True)
class Population:
    """The population and its movements, by year, sex and age, in persons.

    The flows of the base year are not computed and are ``NaN``.

    Attributes
    ----------
    years : numpy.ndarray
        The model years, ``[year]``.
    population : numpy.ndarray
        :math:`P`, population at 31 December, ``[year, sex, age]``.
    births : numpy.ndarray
        :math:`G`, live births by sex of the child, ``[year, sex]``.
    deaths : numpy.ndarray
        :math:`D`, deaths by the age reached in the year, ``[year, sex, age]``.
    immigrants : numpy.ndarray
        :math:`W^{+}`, immigrations, ``[year, sex, age]``.
    emigrants : numpy.ndarray
        :math:`W^{-}`, emigrations, ``[year, sex, age]``.
    """

    years: np.ndarray
    population: np.ndarray
    births: np.ndarray
    deaths: np.ndarray
    immigrants: np.ndarray
    emigrants: np.ndarray


def one_year_older(population: np.ndarray) -> np.ndarray:
    """Step 1: the population at the start of the next year (@eq-jahresanfang).

    Parameters
    ----------
    population : numpy.ndarray
        :math:`P(t - 1)`, persons at 31 December, ``[sex, age]``.

    Returns
    -------
    numpy.ndarray
        :math:`J(t)`, persons by the age reached in the year, ``[sex, age]``. Age 0 is empty (the
        births of the year follow in step 6); the open age class keeps its members and takes
        those of the age below.
    """
    at_start = np.zeros_like(population)
    at_start[:, 1:] = population[:, :-1]
    at_start[:, -1] += population[:, -1]
    return at_start


def emigrants_by_age(
    total: float,
    rate: np.ndarray,
    at_start: np.ndarray,
    children_aged_0: np.ndarray,
    limit: float = math.inf,
) -> np.ndarray:
    r"""Step 3: spread the emigrations of a year over sex and age (@eq-auswanderung).

    With a limit :math:`\kappa` at most :math:`\kappa \sum \nu J` persons leave
    (@eq-auswanderung-grenze, Entscheid A-1.9 (Obergrenze der Auswanderung)).

    Parameters
    ----------
    total : float
        :math:`N^{-}(t)`, emigrations of the year in persons.
    rate : numpy.ndarray
        Emigration rates :math:`\nu(t)`, ``[sex, age]``; only their proportions count.
    at_start : numpy.ndarray
        :math:`J(t)`, persons at the start of the year, ``[sex, age]`` (age 0 empty).
    children_aged_0 : numpy.ndarray
        Children aged 0 at the end of the year before, persons, ``[sex]``. They stand in for the
        newborns of the year in the weight of age 0, which are not known yet.
    limit : float
        :math:`\kappa`, largest multiple of the rates, without unit; infinity for no limit.

    Returns
    -------
    numpy.ndarray
        :math:`W^{-}(t)`, emigrations in persons, ``[sex, age]``; they add up to ``total``, or to
        :math:`\kappa \sum \nu J` where that is less.
    """
    weight = rate * at_start
    weight[:, 0] = rate[:, 0] * children_aged_0
    if total > limit * weight.sum():
        return limit * weight
    return total * weight / weight.sum()


def deaths_and_end_of_year(
    at_start: np.ndarray,
    immigrants: np.ndarray,
    emigrants: np.ndarray,
    death_probability: np.ndarray,
) -> tuple[np.ndarray, np.ndarray]:
    """Steps 4 and 5: deaths of the year and population at 31 December.

    @eq-todesfaelle and @eq-fortschreibung. All arguments have the same shape, for example
    ``[sex, age]``.

    Parameters
    ----------
    at_start : numpy.ndarray
        :math:`J(t)`, persons at the start of the year.
    immigrants : numpy.ndarray
        :math:`W^{+}(t)`, immigrations in persons.
    emigrants : numpy.ndarray
        :math:`W^{-}(t)`, emigrations in persons.
    death_probability : numpy.ndarray
        :math:`q(t)`, share.

    Returns
    -------
    tuple of numpy.ndarray
        :math:`D(t)`, deaths in persons, and :math:`P(t)`, persons at the end of the year.
    """
    deaths = death_probability * (at_start + (immigrants - emigrants) / 2)
    at_end = at_start + immigrants - emigrants - deaths
    return deaths, at_end


def births_by_sex(
    total_fertility_rate: float,
    fertility_profile: np.ndarray,
    women_at_start: np.ndarray,
    women_at_end: np.ndarray,
    sex_ratio_at_birth: float,
) -> np.ndarray:
    r"""Step 6: live births of a year, split into boys and girls (@eq-geburten).

    Parameters
    ----------
    total_fertility_rate : float
        :math:`\mathrm{TFR}(t)`, children per woman.
    fertility_profile : numpy.ndarray
        :math:`\tilde f(t)`, share of each fertile age, ``[fertile age]``; sums to 1.
    women_at_start : numpy.ndarray
        :math:`J_w(t)`, women of fertile age at the start of the year, ``[fertile age]``.
    women_at_end : numpy.ndarray
        :math:`P_w(t)`, women of fertile age at the end of the year, ``[fertile age]``.
    sex_ratio_at_birth : float
        :math:`\gamma`, boys per girl.

    Returns
    -------
    numpy.ndarray
        :math:`G_m(t)` and :math:`G_w(t)`, births in persons, ``[boys, girls]``.
    """
    mean_women = (women_at_start + women_at_end) / 2
    births = total_fertility_rate * (fertility_profile * mean_women).sum()
    girls = births / (1 + sex_ratio_at_birth)
    return np.array([births - girls, girls])


def project_population(inputs: DemographyInputs) -> Population:
    """Carry the population forward year by year (steps 1 to 6 of the module docstring).

    Parameters
    ----------
    inputs : DemographyInputs
        Start population, rates, profiles and totals of every model year.

    Returns
    -------
    Population
        The population at 31 December and the movements of every year, in persons.

    Raises
    ------
    ValueError
        If a stock turns negative (:func:`check_no_negative_stock`); the projection stops in
        that year.
    """
    n_years = len(inputs.years)
    shape = (n_years, *inputs.start_population.shape)
    population = np.empty(shape)
    deaths = np.full(shape, np.nan)
    immigrants = np.full(shape, np.nan)
    emigrants = np.full(shape, np.nan)
    births = np.full((n_years, 2), np.nan)
    first = inputs.first_fertile_age
    fertile = slice(first, first + inputs.fertility_profile.shape[1])

    population[0] = inputs.start_population
    for t in range(1, n_years):
        q = inputs.death_probability[t]
        at_start = one_year_older(population[t - 1])
        immigrants[t] = inputs.immigration[t] * inputs.immigration_profile[t]
        emigrants[t] = emigrants_by_age(
            inputs.emigration[t],
            inputs.emigration_rate[t],
            at_start,
            population[t - 1][:, 0],
            inputs.emigration_limit,
        )
        _, women_at_end = deaths_and_end_of_year(
            at_start[WOMEN], immigrants[t, WOMEN], emigrants[t, WOMEN], q[WOMEN]
        )
        births[t] = births_by_sex(
            inputs.total_fertility_rate[t],
            inputs.fertility_profile[t],
            at_start[WOMEN, fertile],
            women_at_end[fertile],
            inputs.sex_ratio_at_birth[t],
        )
        at_start[:, 0] = births[t]
        deaths[t], population[t] = deaths_and_end_of_year(at_start, immigrants[t], emigrants[t], q)
        check_no_negative_stock(
            int(inputs.years[t]), population[t], inputs.immigration[t], inputs.emigration[t]
        )
    return Population(
        years=inputs.years,
        population=population,
        births=births,
        deaths=deaths,
        immigrants=immigrants,
        emigrants=emigrants,
    )


def check_no_negative_stock(
    year: int, at_end: np.ndarray, immigration: float, emigration: float
) -> None:
    """Stop the projection when the population runs empty (Entscheid Q-2.11).

    Only emigration can make a stock negative (module docstring). With the limit of the emigration
    rates (Entscheid A-1.9) no setting of the sliders does; without it, or with a very high one in
    a scenario file, far more emigrations than immigrations over decades empty the population,
    first at some age. The run stops in the
    first such year, with the year, sex and age and the two parameters of migration, instead of
    computing on with a negative population.

    Parameters
    ----------
    year : int
        Calendar year of ``at_end``.
    at_end : numpy.ndarray
        :math:`P(t)`, persons at the end of the year, ``[sex, age]``.
    immigration : float
        :math:`N^{+}(t)`, immigrations of the year in persons (parameter ``immigration``).
    emigration : float
        :math:`N^{-}(t)`, emigrations of the year in persons (parameter ``emigration``).

    Raises
    ------
    ValueError
        If a stock is negative; the message names the most negative one (a missing number,
        NaN, is left to :func:`check_population`).
    """
    if not (at_end < 0).any():
        return
    sex, age = np.unravel_index(int(np.nanargmin(at_end)), at_end.shape)
    oldest = " und mehr" if age == at_end.shape[1] - 1 else ""
    raise ValueError(
        f"Modul A: Die Bevölkerung läuft leer. Im Jahr {year} wird der Bestand der "
        f"{SEX_NAMES[int(sex)]} im Alter {age}{oldest} negativ "
        f"({_persons(float(at_end[sex, age]))} Personen): In diesem Alter wandern mehr Personen "
        f"aus, als dort nach Abzug der Todesfälle leben und einwandern. Einwanderungen "
        f"(immigration: {_persons(immigration)} pro Jahr) und Auswanderungen (emigration: "
        f"{_persons(emigration)} pro Jahr) passen nicht zusammen. Die Einwanderungen höher oder "
        "die Auswanderungen tiefer setzen."
    )


def check_population(result: Population) -> None:
    """Accounting checks of every run (Entscheid Q-2.11, point 3; @eq-bilanz).

    * No negative population in any year, sex and age. It comes first: with a negative stock the
      relative gap of the balance below would have the wrong sign and pass.
    * Balance: ``P(t) = P(t − 1) + births − deaths + immigrations − emigrations`` for each sex,
      within :data:`ahv_model.numerics.ROUNDING_TOLERANCE` of the stock.

    Parameters
    ----------
    result : Population
        The projected population and its movements.

    Raises
    ------
    AssertionError
        If a check fails, also if a number is not finite; the message names the first year.
    """
    not_negative = (result.population >= 0).all(axis=(1, 2))  # False for NaN
    if not not_negative.all():
        year = int(result.years[int(np.argmin(not_negative))])
        raise AssertionError(f"Negativer oder fehlender Bestand im Jahr {year}")
    stock = result.population.sum(axis=2)  # [year, sex]
    change = (
        result.births[1:]
        - result.deaths[1:].sum(axis=2)
        + result.immigrants[1:].sum(axis=2)
        - result.emigrants[1:].sum(axis=2)
    )
    gap = np.abs(stock[1:] - stock[:-1] - change) / stock[1:]
    holds = (gap <= ROUNDING_TOLERANCE).all(axis=1)  # False for NaN
    if not holds.all():
        year = int(result.years[1:][int(np.argmin(holds))])
        raise AssertionError(f"Bevölkerungsbilanz verletzt im Jahr {year}")


def _persons(value: float) -> str:
    """Persons in Swiss format for messages: ’ between thousands, − for minus.

    Whole persons; below one person as many decimals as the first digit that is not zero
    needs, so a small negative stock does not read «−0» or «−0,0».

    Parameters
    ----------
    value : float
        Number of persons.

    Returns
    -------
    str
        The number, e.g. «120’000», «−0,3» or «−0,000004».
    """
    decimals = 0
    if 0 < abs(value) < 1:
        decimals = max(1, -math.floor(math.log10(abs(value))))
    return f"{value:,.{decimals}f}".replace(",", "’").replace(".", ",").replace("-", "−")
