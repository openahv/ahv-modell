"""The single entry point of the model: ``run(parameters) → results``.

One computation core: charts, website, reports and tests all call this function. No
formula exists twice (Entscheid G-3.1 (Ein Rechenkern)).

``run`` computes module A (demography), module B (labour and contributions), module C (benefits)
and module D (finance and fund). The reference age by cohort is computed once before the
modules; modules A to C read the same array (Entscheid C-1.1 (Referenzalter je Jahrgang, einmal
für alle Module)). The rule for women by cohort under the law of the base year is equation
``eq-referenzalter`` in ``docs/methodenbericht/c-leistungen.qmd``.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import pandas as pd

from ahv_model import paths
from ahv_model.age_groups import population_by_age_group
from ahv_model.benefits import BenefitsResults, run_benefits
from ahv_model.benefits.emigrants import ScenarioMigration
from ahv_model.benefits.supplementary import run_supplementary_benefits
from ahv_model.demography import (
    DemographyResults,
    StartPopulation,
    number_of_ages,
    population_for_comparison,
    population_with_scenario_migration,
    run_demography,
)
from ahv_model.finance import run_finance
from ahv_model.finance.fund import check_accounts
from ahv_model.labour import LabourResults, run_labour
from ahv_model.parameters import (
    BASE,
    ResolvedParameters,
    Scenario,
    load_parameter_set,
    load_scenario,
    resolve,
)
from ahv_model.reference_age import (
    behavioural_reference_ages,
    claiming_reference_ages,
    current_law_reference_ages,
    draws_under_the_new_law,
    early_drawing_extension,
    reference_age_of_the_year,
    reference_ages,
)
from ahv_model.reforms import apply_to_expenditure, run_birth_capital, run_solidarity_fund
from ahv_model.reforms.capital import CapitalResult
from ahv_model.sources import load_sources
from ahv_model.tables import load_tables


@dataclass(frozen=True)
class Results:
    """Results of one run.

    Attributes
    ----------
    scenario : str
        Name of the scenario.
    yearly : pandas.DataFrame
        One row per year with the aggregated quantities of all modules. Together with
        ``demography`` it holds every intermediate quantity, so a single year can be recomputed
        by hand.
    demography : DemographyResults
        Module A in full detail (by year, sex and age).
    labour : LabourResults
        Module B in full detail (participation rates by year, sex and age).
    benefits : BenefitsResults
        Module C in full detail (pensioners and pension level by year, sex and age). Module D
        has no detail beyond its columns in ``yearly``.
    birth_capital : CapitalResult or None
        The pools of the lever «Kapital pro Geburt» by year of birth; ``None`` if it is off
        (Entscheid D-5.3 (Rentenumwandlung und Kollektiv)).
    """

    scenario: str
    yearly: pd.DataFrame
    demography: DemographyResults
    labour: LabourResults
    benefits: BenefitsResults
    birth_capital: CapitalResult | None = None


def run(parameters: ResolvedParameters, start: StartPopulation = "observed") -> Results:
    """Run the model for one scenario.

    Parameters
    ----------
    parameters : ResolvedParameters
        One value per parameter and year and the tables of the scenario (from
        :func:`load_inputs` or :func:`ahv_model.parameters.resolve`).
    start : {"observed", "bfs_scenario", "actual"}, optional
        The population the projection starts with. ``"observed"`` (default) is the observed
        population at the end of the base year. ``"bfs_scenario"`` is that of the scenario of
        the BFS, for the comparison with the BFS (Entscheid A-4.2 (Startbestand für den
        Abgleich mit dem BFS)). ``"actual"`` takes the observed population of every year instead
        of projecting it, for the back-calculation of a set with its own base year (Entscheid
        V-2.1 (Rückrechnung mit Ist-Eingaben)).

    Returns
    -------
    Results
        The results with every intermediate quantity; the yearly table has one row per model
        year. Amounts are in million francs, persons and pensions are numbers, the minimum
        pension is in francs per month and shares are in percent; the label of each column
        (``YEARLY_COLUMNS`` of each module) names its unit.

    Raises
    ------
    AssertionError
        If an accounting rule is violated (checked on every run): population balance (equation
        ``eq-bilanz`` in ``docs/methodenbericht/a-demografie.qmd``), change of the fund equal to
        the revenue items minus the expenditure items plus the investment result, with no NaN or
        infinite value (equation ``eq-buchhaltung`` in ``docs/methodenbericht/d-finanzen.qmd``).
    ValueError
        If the inputs do not fit together, so that the projection cannot go on, for example a
        population that runs empty, so that a stock would become negative (Entscheid Q-2.11
        (Unstimmige Eingaben brechen den Lauf ab)).
    """
    n_ages = number_of_ages(parameters)
    reference_age = reference_ages(parameters, n_ages)
    current_law = current_law_reference_ages(parameters, n_ages)
    behaviour = behavioural_reference_ages(
        reference_age, current_law, parameters["reference_age_pass_through"]
    )
    working_until = behavioural_reference_ages(
        reference_age, current_law, parameters["reference_age_pass_through_labour"]
    )
    earliest_age_shift = parameters["early_withdrawal_minimum_age_shift"]
    early_years = parameters.at_start("early_withdrawal_years")
    claiming = claiming_reference_ages(
        behaviour, reference_age, current_law, earliest_age_shift, early_years
    )
    window_extension = early_drawing_extension(
        claiming,
        reference_age,
        current_law,
        earliest_age_shift,
        early_years,
        draws_under_the_new_law(parameters, reference_age, current_law, early_years),
    )
    demography = run_demography(
        parameters,
        start,
        reference_age_of_the_year(reference_age, parameters.at_start("reference_age_base_year")),
    )
    population = demography.population.population
    age_groups = population_by_age_group(parameters.years, population)
    labour = run_labour(parameters, population, reference_age, current_law, working_until)
    if parameters.at_start("migration_by_contribution_years") > 0:  # Entscheid C-6.6
        unchanged = population_for_comparison(parameters, demography)
    else:
        unchanged = population_with_scenario_migration(parameters, demography)
    scenario_migration = None
    if unchanged is not None:  # a setting changes who migrates (Entscheide C-6.5 und C-6.6)
        scenario_migration = ScenarioMigration(
            population=unchanged,
            labour=run_labour(
                parameters, unchanged.population, reference_age, current_law, working_until
            ),
        )
    benefits = run_benefits(
        parameters,
        demography,
        labour,
        reference_age,
        claiming,
        window_extension,
        scenario_migration,
    )
    yearly = pd.concat([demography.yearly, age_groups, labour.yearly, benefits.yearly], axis=1)
    supplementary = run_supplementary_benefits(parameters, yearly)
    birth_capital = run_birth_capital(parameters, demography, yearly, reference_age)
    reform = pd.concat(
        [
            birth_capital.yearly,
            run_solidarity_fund(parameters, demography, yearly, supplementary),
        ],
        axis=1,
    )
    yearly = pd.concat([yearly, supplementary], axis=1)
    yearly = apply_to_expenditure(yearly, reform, parameters["thirteenth_pension_twelfths"])
    yearly = pd.concat([yearly, run_finance(parameters, yearly)], axis=1)
    check_accounts(yearly)
    return Results(
        scenario=parameters.scenario,
        yearly=yearly,
        demography=demography,
        labour=labour,
        benefits=benefits,
        birth_capital=birth_capital.pools,
    )


def load_inputs(scenario: str | Path = BASE) -> ResolvedParameters:
    """Load and check ``parameters/base.yaml`` with its tables and resolve one scenario.

    Reads files and takes about a second; :func:`run` itself reads nothing.

    Parameters
    ----------
    scenario : str or pathlib.Path, optional
        ``"base"`` (default), ``"low"``, ``"high"`` or the path of a scenario file with
        deviations (``parameters/scenarios/``; Entscheid Q-2.5 (Szenariodateien)).

    Returns
    -------
    ResolvedParameters
        One value per parameter and model year, and the tables, for the scenario.

    Raises
    ------
    ParameterError
        If a file is invalid; the message lists every problem.
    """
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    tables = load_tables(parameter_set, sources, paths.REPO_ROOT)
    selected: str | Scenario = (
        scenario if isinstance(scenario, str) else load_scenario(scenario, parameter_set, sources)
    )
    return resolve(parameter_set, selected, tables)
