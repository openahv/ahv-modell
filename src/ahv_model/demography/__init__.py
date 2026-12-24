"""Module A: Demography.

Cohort-component method as used by the BFS: population by sex and age 0 to 110+, births,
deaths and migration. Method report, chapter «Demografie»; decisions in group A of the catalog
(``docs/entscheidungen/A-1-fortschreibung-der-bevoelkerung.md`` to ``A-4-abgleich-mit-dem-bfs.md``).

* :mod:`ahv_model.demography.mortality`: death probabilities and life expectancy
* :mod:`ahv_model.demography.projection`: one year of the projection, step by step
* :mod:`ahv_model.demography.inputs`: from parameters and tables to the inputs

:func:`run_demography` is what :func:`ahv_model.model.run` calls.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, replace

import numpy as np
import pandas as pd

from ahv_model.demography.inputs import (
    StartPopulation,
    demography_inputs,
    last_official_year,
    observed_population,
    oldest_age,
)
from ahv_model.demography.mortality import life_expectancy, life_expectancy_at
from ahv_model.demography.projection import (
    MEN,
    WOMEN,
    DemographyInputs,
    Population,
    check_population,
    emigrants_by_age,
    one_year_older,
    project_population,
)
from ahv_model.numerics import ROUNDING_PERSONS
from ahv_model.parameters import POPULATION_PARAMETERS, ResolvedParameters

YEARLY_COLUMNS: dict[str, tuple[str, str]] = {
    "population_total": ("Ständige Wohnbevölkerung am 31. Dezember", "Personen"),
    "births": ("Lebendgeburten", "Personen pro Jahr"),
    "deaths": ("Todesfälle", "Personen pro Jahr"),
    "immigration": ("Einwanderungen", "Personen pro Jahr"),
    "emigration": ("Auswanderungen", "Personen pro Jahr"),
    "net_migration": ("Wanderungssaldo", "Personen pro Jahr"),
    "total_fertility_rate": ("Zusammengefasste Geburtenziffer", "Kinder je Frau"),
    "mortality_factor_men": ("Sterblichkeitsfaktor ξ der Männer", "ohne Einheit"),
    "mortality_factor_women": ("Sterblichkeitsfaktor ξ der Frauen", "ohne Einheit"),
    "life_expectancy_at_birth_men": ("Lebenserwartung der Männer bei Geburt", "Jahre"),
    "life_expectancy_at_birth_women": ("Lebenserwartung der Frauen bei Geburt", "Jahre"),
    "remaining_life_expectancy_men": ("Restlebenserwartung der Männer ab Referenzalter", "Jahre"),
    "remaining_life_expectancy_women": ("Restlebenserwartung der Frauen ab Referenzalter", "Jahre"),
}
"""Columns of the yearly table of module A: German label and unit."""


@dataclass(frozen=True)
class DemographyResults:
    """Results of module A with every intermediate quantity.

    Attributes
    ----------
    inputs : DemographyInputs
        What the projection used (death probabilities, profiles, totals per year).
    population : Population
        Population and movements by year, sex and age, in persons.
    yearly : pandas.DataFrame
        One row per year with the columns of :data:`YEARLY_COLUMNS`.
    official_until : int
        Last year in which every input is an official value (BFS: 2055). Later years are the
        model's own continuation (Entscheid Q-2.6 (Amtlicher Horizont und Fortsetzung));
        reports and charts mark them.
    """

    inputs: DemographyInputs
    population: Population
    yearly: pd.DataFrame
    official_until: int


def number_of_ages(parameters: ResolvedParameters) -> int:
    r"""Number of ages of the model, from age 0 to the open age class of the mortality table.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the table ``mortality_rates``.

    Returns
    -------
    int
        :math:`\omega + 1` (Entscheid A-1.3 (Altersgrenze der Rechnung: einzeln bis 109, offene
        Klasse 110+)).
    """
    return oldest_age(parameters.tables["mortality_rates"]) + 1


def run_demography(
    parameters: ResolvedParameters,
    start: StartPopulation,
    reference_age_of_year: np.ndarray,
) -> DemographyResults:
    """Project the population of one scenario and check the accounting rules.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the tables of the scenario.
    start : StartPopulation
        ``"observed"`` starts with the observed population at the end of the base year,
        ``"bfs_scenario"`` with the population of the scenario of the BFS (comparison with the
        BFS and the BSV), ``"actual"`` takes the observed population of every year
        (back-calculation); see :data:`ahv_model.demography.inputs.StartPopulation`.
    reference_age_of_year : numpy.ndarray
        Reference age in years of the cohort that turns 65 in each year (age of current law),
        ``[year, sex]`` (:func:`ahv_model.reference_age.reference_age_of_the_year`); the
        remaining life expectancy is measured from there.

    Returns
    -------
    DemographyResults
        Inputs, population and the yearly table of module A.

    Raises
    ------
    ValueError
        If the inputs do not fit: the population runs empty, the life expectancy cannot be
        reached, or a table of the observed population has an unknown shape (Entscheid Q-2.11
        (Unstimmige Eingaben brechen den Lauf ab)).
    AssertionError
        If the population balance is violated, a population is missing or the start
        population is negative (:func:`ahv_model.demography.projection.check_population`).
    """
    inputs = demography_inputs(parameters, start)
    if start == "actual":
        population = actual_population(parameters)
    else:
        population = project_population(inputs)
        check_population(population)
    return DemographyResults(
        inputs=inputs,
        population=population,
        yearly=yearly_table(inputs, population, reference_age_of_year),
        official_until=last_official_year(parameters),
    )


def actual_population(parameters: ResolvedParameters) -> Population:
    """The observed population of every model year, without its movements (back-calculation).

    Entscheid V-2.1 (Rückrechnung mit Ist-Eingaben). Births, deaths and migrations are not
    computed and stay ``NaN``; the modules B to D read only the population.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters whose table ``population_observed`` covers every model year.

    Returns
    -------
    Population
        The observed population at 31 December in persons, ``[year, sex, age]``.

    Raises
    ------
    ValueError
        If a year has no observed population or a value is negative.
    """
    years = parameters.years
    population = np.stack([observed_population(parameters, int(year)) for year in years])
    if (population < 0).any():
        raise ValueError("Die beobachtete Bevölkerung enthält negative Werte")
    empty = np.full(population.shape, np.nan)
    return Population(
        years=years,
        population=population,
        births=np.full((len(years), population.shape[1]), np.nan),
        deaths=empty,
        immigrants=empty,
        emigrants=empty,
    )


def emigration_multiple(inputs: DemographyInputs, result: Population) -> np.ndarray:
    r"""Emigrations as a multiple of rates times persons, :math:`k(t)` (@eq-vergleichslauf).

    Parameters
    ----------
    inputs : DemographyInputs
        What the projection used.
    result : Population
        The projection.

    Returns
    -------
    numpy.ndarray
        Without unit, ``[year]``; 1 in the base year.
    """
    multiple = np.ones(len(inputs.years))
    for t in range(1, len(multiple)):
        before = result.population[t - 1]
        at_rates = emigrants_by_age(
            math.inf, inputs.emigration_rate[t], one_year_older(before), before[:, 0], 1.0
        )
        multiple[t] = result.emigrants[t].sum() / at_rates.sum()
    return multiple


def official_inputs(parameters: ResolvedParameters, inputs: DemographyInputs) -> DemographyInputs:
    """The inputs of module A in the official scenario, with the start population of the run.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with ``scenario_paths``. Tables that a scenario file replaces stay.
    inputs : DemographyInputs
        Inputs of the run.

    Returns
    -------
    DemographyInputs
        The same without any deviation of a parameter.
    """
    values = {**parameters.values, **parameters.scenario_paths}
    official = replace(parameters, values=values, supports={}, references={})
    return replace(
        demography_inputs(official, "observed"), start_population=inputs.start_population
    )


def population_for_comparison(
    parameters: ResolvedParameters, demography: DemographyResults
) -> Population | None:
    r"""The population of the run if everybody migrated as in the official scenario (C-6.6).

    Same fertility and same mortality as the run (the births follow from the women who live here in
    the comparison), immigrations of the scenario, and emigrations by the rates of the scenario:
    :math:`k(t)` times rate times persons, with the :math:`k(t)` of the official scenario
    (:func:`emigration_multiple`). A fixed number would not do: with fewer births the same number
    means that more adults leave, and they take fewer contribution years with them.

    Only the paths of :data:`ahv_model.parameters.POPULATION_PARAMETERS` count as a deviation.
    Module A never reads the others, so another structural factor or minimum pension needs no
    second population.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with ``scenario_paths``.
    demography : DemographyResults
        The projection of the run.

    Returns
    -------
    Population or None
        ``None`` if module A runs without a deviation from the scenario, or if the run takes the
        observed population and has no migration of its own.
    """
    inputs = demography.inputs
    same = all(
        np.array_equal(path, parameters[name], equal_nan=True)
        for name, path in parameters.scenario_paths.items()
        if name in POPULATION_PARAMETERS
    )
    if same or np.isnan(demography.population.emigrants[1:]).all():
        return None
    official = official_inputs(parameters, inputs)
    multiple = emigration_multiple(official, project_population(official))
    comparison = project_population(
        replace(
            inputs,
            immigration=official.immigration,
            emigration=np.full(len(multiple), math.inf),
            emigration_rate=inputs.emigration_rate * multiple[:, None, None],
            emigration_limit=1.0,
        )
    )
    return without_rounding_noise(comparison, demography.population)


def without_rounding_noise(comparison: Population, result: Population) -> Population:
    """The comparison with the values of the run wherever both agree to a millionth of a person.

    The run sets the number of emigrants, the comparison computes it from rates. In years without a
    deviation the two differ in the last digits only, and these must not count as migrants: a
    setting that acts from 2056 on leaves the years before as they are, bit for bit (Entscheid
    Q-2.12 (Stützpunkte für Entwicklungen)).

    Parameters
    ----------
    comparison : Population
        The population to compare with.
    result : Population
        The population of the run.

    Returns
    -------
    Population
        ``comparison`` without differences below :data:`ahv_model.numerics.ROUNDING_PERSONS`.
    """

    def cleaned(own: np.ndarray, of_the_run: np.ndarray) -> np.ndarray:
        return np.where(np.abs(own - of_the_run) <= ROUNDING_PERSONS, of_the_run, own)

    return replace(
        comparison,
        population=cleaned(comparison.population, result.population),
        births=cleaned(comparison.births, result.births),
        deaths=cleaned(comparison.deaths, result.deaths),
        immigrants=cleaned(comparison.immigrants, result.immigrants),
        emigrants=cleaned(comparison.emigrants, result.emigrants),
    )


def population_with_scenario_migration(
    parameters: ResolvedParameters, demography: DemographyResults
) -> Population | None:
    """The population if immigrations and emigrations followed the official scenario.

    Every other setting stays (fertility, mortality, limit of the emigration rates). The
    difference of the emigrations tells who takes a claim abroad because of the setting
    (Entscheid C-6.5 (Ansprüche der Ausgewanderten)). The rule without decision C-6.6, for
    comparison only (parameter ``migration_by_contribution_years`` = 0).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with ``scenario_paths``.
    demography : DemographyResults
        The projection of the run.

    Returns
    -------
    Population or None
        ``None`` if the migration is that of the scenario, or if the run takes the observed
        population and has no migration of its own.
    """
    inputs = demography.inputs
    scenario = parameters.scenario_paths
    immigration = scenario.get("immigration", inputs.immigration)
    emigration = scenario.get("emigration", inputs.emigration)
    same = np.array_equal(immigration, inputs.immigration, equal_nan=True) and np.array_equal(
        emigration, inputs.emigration, equal_nan=True
    )
    if same or np.isnan(demography.population.emigrants[1:]).all():
        return None
    return project_population(replace(inputs, immigration=immigration, emigration=emigration))


def yearly_table(
    inputs: DemographyInputs, result: Population, reference_age_of_year: np.ndarray
) -> pd.DataFrame:
    """One row per year: population, movements, fertility, mortality and life expectancy.

    The remaining life expectancy is the period life expectancy (@eq-restlebenserwartung) at the
    reference age of the cohort that turns 65 in the year (age of current law), from the death
    probabilities of the same year (Entscheid A-1.8 (Restlebenserwartung als Periodenwert)).

    Parameters
    ----------
    inputs : DemographyInputs
        The inputs of the projection.
    result : Population
        The projected population.
    reference_age_of_year : numpy.ndarray
        Reference age in years, ``[year, sex]`` (see :func:`run_demography`).

    Returns
    -------
    pandas.DataFrame
        The columns of :data:`YEARLY_COLUMNS`, indexed by year.
    """
    q = inputs.death_probability
    columns: dict[str, np.ndarray] = {
        "population_total": result.population.sum(axis=(1, 2)),
        "births": result.births.sum(axis=1),
        "deaths": result.deaths.sum(axis=(1, 2)),
        "immigration": result.immigrants.sum(axis=(1, 2)),
        "emigration": result.emigrants.sum(axis=(1, 2)),
        "total_fertility_rate": inputs.total_fertility_rate,
    }
    columns["net_migration"] = columns["immigration"] - columns["emigration"]
    for sex, name in ((MEN, "men"), (WOMEN, "women")):
        columns[f"mortality_factor_{name}"] = inputs.mortality_factor[:, sex]
        columns[f"life_expectancy_at_birth_{name}"] = life_expectancy(q[:, sex], 0)
        columns[f"remaining_life_expectancy_{name}"] = life_expectancy_at(
            q[:, sex], reference_age_of_year[:, sex]
        )
    ordered = {name: columns[name] for name in YEARLY_COLUMNS}
    return pd.DataFrame(ordered, index=pd.Index(result.years, name="year"))
