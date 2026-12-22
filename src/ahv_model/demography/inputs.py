r"""From parameters and tables to the inputs of the projection.

Method report: chapter «Demografie», section «Tabellen nach Alter». The tables hold official
cell values, unchanged; everything that turns them into inputs of the projection is a formula in
this module (Entscheid Q-2.8 (Altersprofile als Tabellen)):

* **Open age class.** The model counts single ages up to :math:`\omega - 1` and the open class
  :math:`\omega` (110 and older, the last age of the mortality table). Tables of the BFS that
  reach age 120 are summed from :math:`\omega` on (:func:`sum_oldest_ages`; Entscheid A-1.3
  (Altersgrenze der Rechnung: einzeln bis 109, offene Klasse 110+)).
* **Start population.** The observed population ends with the class «99 und mehr». It is split
  over the ages 99 to :math:`\omega` like the population of the reference scenario of the BFS
  at the same date (:func:`split_oldest_class`; Entscheid A-1.4 (Aufteilung der Klasse «99 und
  mehr» im Startbestand)):

  .. math::

      P_s(a) = P_s(99{+}) \cdot \frac{P^{\text{BFS}}_s(a)}{\sum_{a' \ge 99} P^{\text{BFS}}_s(a')}
      \qquad (a \ge 99)

* **Profiles.** Fertility rates and immigrations by age are divided by their sum, so that only
  their shape is used (:func:`shares`); the level comes from the parameters (Entscheid A-2.2
  (Regler skalieren die Profile)). The division is done in each support year of the table; the
  shares are then interpolated between the support years (not the other way round). Each
  scenario has its own tables with three support years (Entscheid A-2.1 (Tabellen je Szenario
  mit drei Stützjahren)).
* **Mortality.** The mortality factor is solved so that the life expectancy at birth follows
  its path (:mod:`ahv_model.demography.mortality`; Entscheid A-2.3 (Lebenserwartung bei Geburt
  steuert die Sterblichkeit)). After the last mortality table its decline is scaled; from a set
  year on the rates of decline by age stay constant, smaller at the highest ages, and the oldest
  do not fall below a plateau (Entscheid A-3.6 (Sterblichkeit nach 2075: feste Rückgangsraten),
  Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)). The reported factor is that of the ages
  below the taper age.
* **Support points of the life expectancy.** A setting with support points (Entscheid Q-2.12
  (Stützpunkte für Entwicklungen)) moves the life expectancy at birth away from the one of the
  scenario by the deviation :math:`D_s(t)`, in every year up to the last. The mortality of the
  scenario gets a factor :math:`\delta_s(t)` added at every age, chosen so that
  :math:`e_s(t) = e^{\text{ref}}_s(t) + D_s(t)` (Entscheid A-3.9 (Lebenserwartung mit
  Stützpunkten)); the rates of decline after the last steered year stay those of the scenario.
"""

from __future__ import annotations

from dataclasses import replace
from typing import Literal

import numpy as np

from ahv_model.demography.mortality import (
    check_after_steering,
    death_probabilities,
    decline_weight,
    factor_by_age,
    force_of_mortality,
    life_expectancy,
    mortality_factor,
    shift_weight,
)
from ahv_model.demography.projection import DemographyInputs
from ahv_model.developments import deviation
from ahv_model.numerics import solve_increasing
from ahv_model.parameters import ResolvedParameters, ResolvedTable

StartPopulation = Literal["observed", "bfs_scenario", "actual"]
"""Which population the run takes.

``observed`` starts the projection with the observed population at the end of the base year
(results; Entscheid A-1.1 (Stichtag, Alter und Startbestand)); ``bfs_scenario`` with the one of
the scenario of the BFS (comparison with the BFS and the BSV; Entscheid A-4.2 (Startbestand für
den Abgleich mit dem BFS), Entscheid D-4.2 (Startbestand für den Abgleich mit dem BSV));
``actual`` takes the observed population of every year instead of projecting it
(back-calculation; Entscheid V-2.1 (Rückrechnung mit Ist-Eingaben))."""

PROJECTION_INPUTS = (
    "total_fertility_rate",
    "life_expectancy_at_birth_men",
    "life_expectancy_at_birth_women",
    "sex_ratio_at_birth",
    "immigration",
    "emigration",
    "mortality_rates",
    "fertility_rates",
    "immigration_by_age",
    "emigration_rates",
)
"""Parameters and tables that drive the projection after the base year."""


def sum_oldest_ages(by_age: np.ndarray, open_age: int) -> np.ndarray:
    r"""Sum all ages from ``open_age`` on into the open age class.

    Parameters
    ----------
    by_age : numpy.ndarray
        Persons (or shares) by single age, ``[..., age]``; usually from age 0.
    open_age : int
        Position of the open class on the last axis: :math:`\omega` for a table from age 0,
        :math:`\omega - a_0` for a table that starts at age :math:`a_0`.

    Returns
    -------
    numpy.ndarray
        ``[..., 0 to open_age]`` positions, same unit; the last column is the sum of all
        positions from ``open_age``.
    """
    oldest = by_age[..., open_age:].sum(axis=-1, keepdims=True)
    return np.concatenate([by_age[..., :open_age], oldest], axis=-1)


def split_oldest_class(observed: np.ndarray, key: np.ndarray) -> np.ndarray:
    """Split the last class of the observed population like a key (module docstring).

    Parameters
    ----------
    observed : numpy.ndarray
        Persons by age, ``[sex, age]``; the last column is «this age and older».
    key : numpy.ndarray
        Persons of the same ages and older by single age, ``[sex, age]``.

    Returns
    -------
    numpy.ndarray
        Persons, ``[sex, age]``: the observed population with its last class split over the ages
        of the key. The total by sex does not change.
    """
    split = observed[:, -1:] * key / key.sum(axis=1, keepdims=True)
    return np.concatenate([observed[:, :-1], split], axis=1)


def shares(table: ResolvedTable) -> ResolvedTable:
    """The table divided by its sum over sex and age, for every support year.

    Parameters
    ----------
    table : ResolvedTable
        A table by support year, sex and age (fertility rates or immigrations).

    Returns
    -------
    ResolvedTable
        The same table as shares without unit; each support year sums to 1.
    """
    total = table.values.sum(axis=(1, 2), keepdims=True)
    return replace(table, values=table.values / total)


def start_population(parameters: ResolvedParameters, start: StartPopulation) -> np.ndarray:
    """Population at 31 December of the base year.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the tables of the scenario.
    start : StartPopulation
        ``"bfs_scenario"`` takes the population of the scenario of the BFS, any other value the
        observed population (:func:`observed_population`).

    Returns
    -------
    numpy.ndarray
        Persons, ``[sex, age]`` with the open age class.
    """
    if start == "bfs_scenario":
        tables = parameters.tables
        open_age = oldest_age(tables["mortality_rates"])
        return sum_oldest_ages(tables["population_scenarios"].values[0], open_age)
    return observed_population(parameters, int(parameters.years[0]))


def observed_population(parameters: ResolvedParameters, year: int) -> np.ndarray:
    """Observed population at 31 December of a year.

    The shape of the table ``population_observed`` decides how the oldest are handled. There
    are two cases, and nothing else is accepted:

    * **Split.** The table starts at age 0 and ends with the open class of the BFS, «99 years
      and more»: its last age is the first age of ``population_oldest_ages``. The model splits
      that class like the reference scenario of the BFS at the end of 2025
      (:func:`split_oldest_class`; Entscheid A-1.4 (Aufteilung der Klasse «99 und mehr» im
      Startbestand)).
    * **Sum.** The table starts at age 0 and holds single ages up to the open age class of
      the model or beyond (the population of a scenario of the BFS in the test against the
      past, :mod:`ahv_model.hindcast`). The oldest are summed into the open class
      (:func:`sum_oldest_ages`).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the tables ``population_observed``,
        ``population_oldest_ages`` and ``mortality_rates``.
    year : int
        Calendar year.

    Returns
    -------
    numpy.ndarray
        Persons, ``[sex, age]`` with the open age class.

    Raises
    ------
    ValueError
        If the table fits neither case (for example one that ends at age 105); the model would
        treat the oldest wrongly without a word.
    """
    tables = parameters.tables
    open_age = oldest_age(tables["mortality_rates"])
    observed = tables["population_observed"]
    oldest = tables["population_oldest_ages"]
    last_age = observed.first_age + observed.values.shape[-1] - 1
    if observed.first_age == 0 and last_age >= open_age:
        return sum_oldest_ages(observed.at_year(year), open_age)
    if observed.first_age == 0 and last_age == oldest.first_age:
        key = sum_oldest_ages(oldest.values[0], open_age - oldest.first_age)
        return split_oldest_class(observed.at_year(year), key)
    raise ValueError(
        f"Beobachteter Bestand (population_observed) endet beim Alter {last_age}. "
        f"Zulässig sind zwei Fälle: Die Tabelle endet bei der offenen Klasse des BFS "
        f"(Alter {oldest.first_age}, wie population_oldest_ages beginnt); dann wird diese Klasse "
        f"aufgeteilt. Oder sie beginnt bei Alter 0 und reicht bis zur offenen Klasse des "
        f"Modells (Alter {open_age}) oder darüber; dann werden die Ältesten summiert."
    )


def last_official_year(parameters: ResolvedParameters) -> int:
    """The last year in which every input of the projection is an official value.

    Later years are the model's own continuation (Entscheid Q-2.6 (Amtlicher Horizont und
    Fortsetzung)); reports and charts mark them. An input that a scenario file turned into an
    assumption is official in no year; the result is then the base year.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the official horizon of each parameter and table.

    Returns
    -------
    int
        The minimum over :data:`PROJECTION_INPUTS` of the last official year.
    """
    base_year = int(parameters.years[0])
    return min(parameters.official_until.get(name, base_year) for name in PROJECTION_INPUTS)


def demography_inputs(
    parameters: ResolvedParameters, start: StartPopulation = "observed"
) -> DemographyInputs:
    """Build the inputs of :func:`ahv_model.demography.projection.project_population`.

    Solves the mortality factor for the path of the life expectancy at birth (@eq-faktor),
    continues it after the last mortality table (@eq-raten-nach-2075,
    @eq-verschiebung-lebenserwartung), checks the result (Entscheid A-3.8 (Wächter der
    Lebenserwartung nach 2075)) and turns the tables into profiles (module docstring).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the tables of the scenario.
    start : StartPopulation
        The start population (see :data:`StartPopulation`).

    Returns
    -------
    DemographyInputs
        Everything the projection needs, by model year.

    Raises
    ------
    ValueError
        If the life expectancy at birth has no value, cannot be reached with the lower limit of
        mortality, or departs from its path after the steering ends (Entscheid Q-2.11
        (Unstimmige Eingaben brechen den Lauf ab)).
    """
    years = parameters.years
    tables = parameters.tables
    open_age = oldest_age(tables["mortality_rates"])
    force_first, force_last = force_of_mortality(tables["mortality_rates"].values)
    life_expectancy_at_birth = np.stack(
        [
            parameters.references.get(name, parameters[name])
            for name in ("life_expectancy_at_birth_men", "life_expectancy_at_birth_women")
        ],
        axis=1,
    )
    plateau = parameters["mortality_plateau"]
    plateau_age = int(parameters.at_start("mortality_plateau_age"))
    constant_from = int(parameters.at_start("mortality_decline_constant_from"))
    last_table_year = int(tables["mortality_rates"].years[-1])
    shift = np.stack(
        [parameters["life_expectancy_shift_men"], parameters["life_expectancy_shift_women"]],
        axis=1,
    )
    shifted = (
        life_expectancy_at_birth
        + shift_weight(years, last_table_year, constant_from)[:, None] * shift
    )
    steered = years < constant_from  # from F on the rates of decline are fixed, not the path
    if not np.isfinite(shifted[steered]).all():
        raise ValueError("Lebenserwartung bei Geburt ohne Zahl (life_expectancy_at_birth_*)")

    def factor_for(path: np.ndarray) -> np.ndarray:
        """ξ_s(t) that meets a path up to F − 1; later years repeat the last (not used)."""
        factor = np.empty_like(path)
        try:
            factor[steered] = mortality_factor(
                force_first, force_last, path[steered], plateau[steered], plateau_age
            )
        except ArithmeticError as error:
            raise ValueError(
                "Lebenserwartung bei Geburt nicht erreichbar: Die Untergrenze der Sterblichkeit "
                "(mortality_plateau, mortality_plateau_age) lässt bis "
                "mortality_decline_constant_from kein so langes Leben zu"
            ) from error
        factor[~steered] = factor[steered][-1]
        return factor

    factor = factor_for(shifted)
    by_age = factor_by_age(
        factor,
        years,
        last_table_year,
        parameters["mortality_decline_scale"],
        constant_from,
        decline_weight(open_age + 1, parameters.at_start("mortality_decline_taper_age")),
        factor_for(life_expectancy_at_birth) if shift.any() else None,
    )
    death_probability = death_probabilities(force_first, force_last, by_age, plateau, plateau_age)
    check_after_steering(
        death_probability,
        shifted,
        years,
        constant_from,
        parameters.at_start("life_expectancy_tolerance_after_steering"),
        parameters["mortality_decline_scale"],
    )
    if any(name in parameters.supports for name in LIFE_EXPECTANCY):
        by_age = with_supports(
            parameters, force_first, force_last, by_age, death_probability, plateau, plateau_age
        )
        death_probability = death_probabilities(
            force_first, force_last, by_age, plateau, plateau_age
        )
    immigration = tables["immigration_by_age"]
    immigration = replace(immigration, values=sum_oldest_ages(immigration.values, open_age))
    return DemographyInputs(
        years=years,
        start_population=start_population(parameters, start),
        mortality_factor=by_age[:, :, 0],
        death_probability=death_probability,
        total_fertility_rate=parameters["total_fertility_rate"],
        fertility_profile=shares(tables["fertility_rates"]).in_years(years)[:, 0, :],
        first_fertile_age=tables["fertility_rates"].first_age,
        sex_ratio_at_birth=parameters["sex_ratio_at_birth"],
        immigration=parameters["immigration"],
        immigration_profile=shares(immigration).in_years(years),
        emigration=parameters["emigration"],
        emigration_rate=tables["emigration_rates"].in_years(years),
        emigration_limit=parameters.at_start("emigration_rate_limit"),
    )


LIFE_EXPECTANCY = ("life_expectancy_at_birth_men", "life_expectancy_at_birth_women")
"""The paths of the life expectancy at birth, men and women (order of the sex axis)."""


def with_supports(
    parameters: ResolvedParameters,
    force_first: np.ndarray,
    force_last: np.ndarray,
    by_age: np.ndarray,
    death_probability: np.ndarray,
    plateau: np.ndarray,
    plateau_age: int,
) -> np.ndarray:
    r"""The mortality factor of a setting with support points of the life expectancy.

    @eq-stuetzpunkte-lebenserwartung; Entscheid A-3.9 (Lebenserwartung mit Stützpunkten). The
    life expectancy of the scenario :math:`e^{\text{ref}}_s(t)` is the one its mortality gives,
    also after the last steered year. The deviation :math:`D_s(t)` passes through the support
    points measured against it (:func:`ahv_model.developments.deviation`), and a factor
    :math:`\delta_s(t)`, the same at every age, meets the sum:

    .. math::

        \xi_s(a, t) = \xi^{\text{ref}}_s(a, t) + \delta_s(t), \qquad
        e\bigl(q(\xi_s(\cdot, t))\bigr) = e^{\text{ref}}_s(t) + D_s(t)

    A sex without support points keeps its factor.

    Parameters
    ----------
    parameters : ResolvedParameters
        The resolved parameters with ``supports``.
    force_first, force_last : numpy.ndarray
        Force of mortality of the first and the last table, ``[sex, age]``.
    by_age : numpy.ndarray
        :math:`\xi^{\text{ref}}_s(a, t)` of the scenario, ``[year, sex, age]``.
    death_probability : numpy.ndarray
        Death probabilities of the scenario, ``[year, sex, age]``.
    plateau : numpy.ndarray
        :math:`\underline{q}`, share, ``[year]``.
    plateau_age : int
        :math:`a_P` in years.

    Returns
    -------
    numpy.ndarray
        :math:`\xi_s(a, t)`, without unit, ``[year, sex, age]``.

    Raises
    ------
    ValueError
        If the lower limit of mortality allows no such long life in a year.
    """
    years = parameters.years
    reference = life_expectancy(death_probability, 0)  # [year, sex]
    target = reference.copy()
    for sex, name in enumerate(LIFE_EXPECTANCY):
        if name in parameters.supports:
            target[:, sex] += deviation(reference[:, sex], years, parameters.supports[name])
    moved = target != reference

    def life_for(shift: np.ndarray) -> np.ndarray:
        q = death_probabilities(
            force_first, force_last, by_age + shift[..., None], plateau, plateau_age
        )
        return life_expectancy(q, 0)

    try:
        shift = np.where(moved, solve_increasing(life_for, target), 0.0)
    except ArithmeticError as error:
        raise ValueError(
            "Lebenserwartung bei Geburt nicht erreichbar: Die Untergrenze der Sterblichkeit "
            "(mortality_plateau, mortality_plateau_age) lässt kein so langes Leben zu"
        ) from error
    return by_age + shift[..., None]


def oldest_age(mortality_table: ResolvedTable) -> int:
    r"""The open age class :math:`\omega`: the last age of the mortality table.

    Parameters
    ----------
    mortality_table : ResolvedTable
        The table ``mortality_rates``.

    Returns
    -------
    int
        :math:`\omega` in years (110).
    """
    return mortality_table.first_age + mortality_table.values.shape[-1] - 1
