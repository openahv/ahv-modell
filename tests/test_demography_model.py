"""Module A as a whole: the run on the real parameters, compared with the BFS.

* The population stays inside the tolerances of ``validation/tolerances.yaml`` in all three
  scenarios (Entscheid A-4.1 (Prüfschwellen gegen die Bevölkerungsszenarien)).
* A full run takes less than 100 ms.
* The values taken from the cubes of the BFS (tables, paths after 2055) are what the cubes hold,
  and the path of the life expectancy after 2075 follows its trend (Entscheid A-3.3
  (Lebenserwartung 2056 bis 2075)).

The formulas themselves are tested with hand calculations in ``test_demography_formulas.py``.
"""

import re
import time
from dataclasses import replace
from functools import cache
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.cli import main
from ahv_model.demography import YEARLY_COLUMNS
from ahv_model.demography.inputs import (
    observed_population,
    oldest_age,
    split_oldest_class,
    sum_oldest_ages,
)
from ahv_model.demography.mortality import life_expectancy
from ahv_model.demography.projection import one_year_older
from ahv_model.docs_build import build_docs
from ahv_model.model import load_inputs, run
from ahv_model.parameters import (
    ParameterSet,
    ResolvedParameters,
    ResolvedTable,
    load_parameter_set,
)
from ahv_model.px import PxTable, read_px
from ahv_model.reference import ReferenceValueError, raw_file, reference_csv
from ahv_model.sources import load_sources
from ahv_model.validation import compare_population_with_bfs
from ahv_model.yaml_io import read_yaml
from tests.helpers import load_script, write_yaml

SCENARIOS = ("base", "low", "high")
BFS_HORIZON = 2055
CUBE_SCENARIOS = {
    "base": "Referenzszenario A-00-2025",
    "low": "'tiefes' Szenario C-00-2025",
    "high": "'hohes' Szenario B-00-2025",
}
SEXES = {"men": "Mann", "women": "Frau"}
SCRIPT = load_script("processed_demografie")
REGISTRY = load_sources(paths.SOURCES_FILE)


@cache
def inputs(scenario: str) -> ResolvedParameters:
    return load_inputs(scenario)


@cache
def parameter_set() -> ParameterSet:
    return load_parameter_set(paths.BASE_PARAMETERS_FILE, REGISTRY)


@cache
def cube(source_id: str) -> PxTable:
    return read_px(raw_file(REGISTRY, source_id, paths.REPO_ROOT))


def at_year(parameters: ResolvedParameters, name: str, year: int) -> float:
    return float(parameters[name][year - int(parameters.years[0])])


# --------------------------------------------------------------------------------------
# Comparison with the scenarios of the BFS
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_population_stays_within_the_tolerances_of_the_bfs_comparison(scenario: str) -> None:
    comparison = compare_population_with_bfs(inputs(scenario))
    assert set(comparison["quantity"]) == {
        "population_total",
        "population_20_64",
        "population_65_plus",
    }
    assert set(comparison["year"]) == set(range(2026, BFS_HORIZON + 1))
    outside = comparison[~comparison["within"]]
    assert outside.empty, outside.to_string()


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_run_with_the_observed_population_is_compared_as_well(scenario: str) -> None:
    """Entscheid A-4.2 (Startbestand für den Abgleich mit dem BFS): this run is reported too; no
    tolerance applies to it."""
    comparison = compare_population_with_bfs(inputs(scenario), "observed")
    assert len(comparison) == 3 * 30
    assert np.isfinite(comparison["deviation"]).all()


@pytest.mark.parametrize(("scenario", "worst"), [("low", -0.0069), ("high", 0.0053)])
def test_tables_of_the_reference_scenario_alone_miss_the_other_scenarios(
    scenario: str, worst: float
) -> None:
    """Entscheid A-1.2 (Ohne Staatsangehörigkeit): without the tables of its own scenario the
    model leaves the tolerance of 0.5 % for the population aged 20 to 64 (−0.69 % in «tief»,
    +0.53 % in «hoch»), because the rates «Total» of the BFS depend on the mix of nationalities."""
    own = inputs(scenario)
    tables = dict(inputs("base").tables)
    tables["population_scenarios"] = own.tables["population_scenarios"]
    comparison = compare_population_with_bfs(replace(own, tables=tables))
    working_age = comparison[comparison["quantity"] == "population_20_64"]
    deviations = working_age["deviation"].to_numpy()
    largest = float(deviations[np.abs(deviations).argmax()])
    assert largest == pytest.approx(worst, abs=0.0001)
    assert not working_age["within"].all()


def test_scenarios_are_ordered_like_those_of_the_bfs() -> None:
    low, base, high = (
        run(inputs(name)).yearly["population_total"] for name in ("low", "base", "high")
    )
    assert (low.loc[2026:] < base.loc[2026:]).all()
    assert (base.loc[2026:] < high.loc[2026:]).all()


# --------------------------------------------------------------------------------------
# The run
# --------------------------------------------------------------------------------------


@pytest.mark.performance
def test_full_run_takes_less_than_100_ms() -> None:
    """Entscheid G-3.4 (Rechenzeit): a full run 2025–2130 takes less than 100 ms (best of 5)."""
    parameters = inputs("base")
    durations = []
    for _ in range(5):
        start = time.perf_counter()
        run(parameters)
        durations.append(time.perf_counter() - start)
    assert min(durations) < 0.100


def test_run_gives_every_intermediate_quantity() -> None:
    results = run(inputs("base"))
    years, ages = 2130 - 2025 + 1, 111
    assert set(YEARLY_COLUMNS) <= set(results.yearly.columns)
    assert {"population_0_19", "population_20_64", "population_65_plus"} <= set(
        results.yearly.columns
    )
    population = results.demography.population
    assert population.population.shape == (years, 2, ages)
    assert population.deaths.shape == population.immigrants.shape == (years, 2, ages)
    assert population.births.shape == (years, 2)
    assert results.demography.inputs.death_probability.shape == (years, 2, ages)
    assert np.isnan(population.deaths[0]).all()  # the base year has no flows
    assert np.isfinite(results.yearly.iloc[1:].to_numpy()).all()


def test_age_groups_add_up_to_the_total() -> None:
    yearly = run(inputs("base")).yearly
    groups = yearly[["population_0_19", "population_20_64", "population_65_plus"]].sum(axis=1)
    assert np.allclose(groups, yearly["population_total"], rtol=1e-12)


def test_start_population_is_the_observed_one_in_every_scenario() -> None:
    """The class «99 und mehr» is split, the totals by sex are those of the BFS."""
    observed = inputs("base").tables["population_observed"].at_year(2025)  # [sex, age 0..99+]
    for scenario in SCENARIOS:
        start = run(inputs(scenario)).demography.population.population[0]
        assert start.sum(axis=1) == pytest.approx(observed.sum(axis=1), rel=1e-12)
        assert start[:, :99] == pytest.approx(observed[:, :99])
        assert start[:, 99:].sum(axis=1) == pytest.approx(observed[:, 99])


def _with_observed(parameters: ResolvedParameters, table: ResolvedTable) -> ResolvedParameters:
    """The parameters with another table ``population_observed``."""
    return replace(parameters, tables={**parameters.tables, "population_observed": table})


def test_observed_population_of_the_base_case_splits_the_oldest_class() -> None:
    """The table of the base case ends at 99 (open class of the BFS): the branch «split»."""
    parameters = inputs("base")
    observed = parameters.tables["population_observed"]
    oldest = parameters.tables["population_oldest_ages"]
    assert observed.first_age + observed.values.shape[-1] - 1 == oldest.first_age
    open_age = oldest_age(parameters.tables["mortality_rates"])
    key = sum_oldest_ages(oldest.values[0], open_age - oldest.first_age)
    expected = split_oldest_class(observed.at_year(2025), key)
    np.testing.assert_array_equal(observed_population(parameters, 2025), expected)
    assert expected.shape == (2, open_age + 1)


def test_observed_population_of_a_vintage_table_sums_the_oldest() -> None:
    """A table with single ages from 0 to 120 (a vintage of the BFS): the branch «sum»."""
    parameters = inputs("base")
    open_age = oldest_age(parameters.tables["mortality_rates"])
    observed = parameters.tables["population_observed"]
    ages = open_age + 11  # reaches beyond the open class of the model
    values = np.arange(1, ages + 2, dtype=float) * np.array([[1.0], [2.0]])
    table = replace(observed, years=observed.years[:1], values=values[None], first_age=0)
    population = observed_population(_with_observed(parameters, table), int(table.years[0]))
    assert population.shape == (2, open_age + 1)
    np.testing.assert_array_equal(population[:, :open_age], values[:, :open_age])
    np.testing.assert_array_equal(population[:, open_age], values[:, open_age:].sum(axis=1))


@pytest.mark.parametrize(("first_age", "last_age"), [(0, 105), (5, 105), (5, 99)])
def test_observed_population_with_another_last_age_is_refused(
    first_age: int, last_age: int
) -> None:
    """A table that ends at 105, or starts above 0, is neither split nor summed: a clear message,
    no guess."""
    parameters = inputs("base")
    observed = parameters.tables["population_observed"]
    open_age = oldest_age(parameters.tables["mortality_rates"])
    assert last_age < open_age or first_age > 0
    width = last_age - first_age + 1
    table = replace(
        observed,
        years=observed.years[:1],
        values=np.ones((1, 2, width)),
        first_age=first_age,
    )
    with pytest.raises(ValueError, match=f"endet beim Alter {last_age}[.]") as error:
        observed_population(_with_observed(parameters, table), int(table.years[0]))
    oldest = parameters.tables["population_oldest_ages"]
    assert f"Alter {oldest.first_age}" in str(error.value)
    assert f"Alter {open_age}" in str(error.value)


def test_start_population_for_the_comparison_is_that_of_the_scenario() -> None:
    for scenario in SCENARIOS:
        table = inputs(scenario).tables["population_scenarios"].values[0]
        start = run(inputs(scenario), "bfs_scenario").demography.population.population[0]
        assert start.sum() == pytest.approx(table.sum(), rel=1e-12)


def test_migration_totals_are_those_of_the_parameters() -> None:
    parameters = inputs("base")
    yearly = run(parameters).yearly
    assert yearly["immigration"].to_numpy()[1:] == pytest.approx(parameters["immigration"][1:])
    assert yearly["emigration"].to_numpy()[1:] == pytest.approx(parameters["emigration"][1:])


MIGRATION_ENDS = [("immigration", 0.0), ("emigration", 250000.0)]
"""Slider ends at which a fixed number of emigrants would outgrow the shrinking population."""


def with_migration(name: str, level: float, limit: float | None = None) -> ResolvedParameters:
    """The base case with one flow at ``level`` in every year after the base year."""
    parameters = inputs("base")
    values = parameters[name].copy()
    values[1:] = level
    changed = {**parameters.values, name: values}
    if limit is not None:
        changed["emigration_rate_limit"] = np.full(len(parameters.years), limit)
    return replace(parameters, values=changed)


@pytest.mark.parametrize(("name", "edge"), MIGRATION_ENDS)
def test_migration_at_a_slider_end_that_empties_the_population_stops_without_the_limit(
    name: str, edge: float
) -> None:
    """Entscheid Q-2.11: without the limit no immigration (or 250'000 emigrations) in every year
    empties the population before 2130. The run stops and names both parameters."""
    with pytest.raises(ValueError, match="läuft leer") as error:
        run(with_migration(name, edge, limit=np.inf))
    assert "(immigration: " in str(error.value) and "(emigration: " in str(error.value)


@pytest.mark.parametrize(("name", "edge"), MIGRATION_ENDS)
def test_the_limit_of_the_emigration_keeps_a_population_at_every_slider_end(
    name: str, edge: float
) -> None:
    """Entscheid A-1.9: the emigrations are those of the setting until the limit binds; from then on
    they are 2.5 times the rates of the BFS on the persons who live there, and no stock is negative."""
    parameters = with_migration(name, edge)
    result = run(parameters)
    emigration = result.yearly["emigration"].to_numpy()[1:]
    asked = parameters["emigration"][1:]
    bound = asked - emigration > 0.5
    first = int(np.argmax(bound))
    assert bound.any()
    assert emigration[:first] == pytest.approx(asked[:first], rel=1e-12)
    population = result.demography.population.population
    assert (population >= 0).all()
    year = first + 1
    at_start = one_year_older(population[year - 1])
    rates = result.demography.inputs.emigration_rate[year]
    could_leave = (rates[:, 1:] * at_start[:, 1:]).sum() + rates[:, 0] @ population[year - 1][:, 0]
    assert emigration[first] == pytest.approx(2.5 * could_leave, rel=1e-12)


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_the_limit_of_the_emigration_never_binds_in_a_scenario_of_the_bfs(scenario: str) -> None:
    """The multiple of the rates stays between 0.77 and 1.16 up to 2130 (Entscheid A-1.9): with
    and without the limit the population is the same, bit for bit."""
    parameters = inputs(scenario)
    free = {**parameters.values, "emigration_rate_limit": np.full(len(parameters.years), np.inf)}
    assert np.array_equal(
        run(parameters).demography.population.population,
        run(replace(parameters, values=free)).demography.population.population,
    )
    result = run(parameters).demography
    multiples = []
    for t in range(1, len(parameters.years)):
        before = result.population.population[t - 1]
        weight = result.inputs.emigration_rate[t] * one_year_older(before)
        weight[:, 0] = result.inputs.emigration_rate[t][:, 0] * before[:, 0]
        multiples.append(parameters["emigration"][t] / weight.sum())
    assert min(multiples) > 0.76 and max(multiples) < 1.16


# --------------------------------------------------------------------------------------
# Mortality and life expectancy
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_life_expectancy_at_birth_follows_its_path(scenario: str) -> None:
    """Up to the last year before constant rates of decline (Entscheid A-3.6); later it follows
    from them."""
    parameters = inputs(scenario)
    yearly = run(parameters).yearly
    steered = parameters.years < parameters.at_start("mortality_decline_constant_from")
    for sex in SEXES:
        path = parameters[f"life_expectancy_at_birth_{sex}"][steered]
        model = yearly[f"life_expectancy_at_birth_{sex}"].to_numpy()[steered]
        assert model == pytest.approx(path, abs=1e-6)


def test_life_expectancy_formula_gives_the_values_of_the_bfs() -> None:
    """From the death probabilities of the BFS (tables 2025 and 2055, reference scenario) the
    formula gives the life expectancy the BFS publishes for the same years, to 0.01 years."""
    parameters = inputs("base")
    table = parameters.tables["mortality_rates"]
    for position, year in enumerate(table.years):
        for index, sex in enumerate(SEXES):
            q = table.values[position, index]
            at_birth = at_year(parameters, f"life_expectancy_at_birth_{sex}", int(year))
            at_65 = at_year(parameters, f"life_expectancy_at_65_{sex}", int(year))
            assert float(life_expectancy(q, 0)) == pytest.approx(at_birth, abs=0.01)
            assert float(life_expectancy(q, 65)) == pytest.approx(at_65, abs=0.01)


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_remaining_life_expectancy_is_close_to_the_official_path_at_65(scenario: str) -> None:
    """Control: the life expectancy at 65 steers nothing. In the years with the reference age 65
    the remaining life expectancy of the model stays within 0.05 years of the path of the BFS.

    Women of the transition cohorts of AHV 21 reach the reference age earlier (64 in 2025 up to
    64.75 in 2028); their remaining life expectancy is measured there and is longer."""
    parameters = inputs(scenario)
    result = run(parameters)
    yearly = result.yearly.loc[:BFS_HORIZON]
    reference_age = result.benefits.reference_age[: len(yearly), :, 65]
    for sex_index, sex in enumerate(SEXES):
        official = parameters[f"life_expectancy_at_65_{sex}"][: len(yearly)]
        model = yearly[f"remaining_life_expectancy_{sex}"].to_numpy()
        at_65 = reference_age[:, sex_index] == 65
        assert np.abs(model[at_65] - official[at_65]).max() < 0.05
        assert (model[~at_65] > official[~at_65]).all()


def test_official_path_without_continuation_has_no_value_after_its_horizon() -> None:
    parameters = inputs("base")
    after = parameters.years > BFS_HORIZON
    assert np.isnan(parameters["life_expectancy_at_65_men"][after]).all()
    assert np.isfinite(parameters["life_expectancy_at_birth_men"]).all()
    assert parameters.official_until["total_fertility_rate"] == BFS_HORIZON


# --------------------------------------------------------------------------------------
# Values after 2055 (Entscheid A-3.1, Entscheid A-3.3)
# --------------------------------------------------------------------------------------

CONSTANT_AFTER_2055 = ("total_fertility_rate", "immigration", "emigration", "sex_ratio_at_birth")


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_fertility_migration_and_sex_ratio_keep_their_value_of_2055(scenario: str) -> None:
    parameters = inputs(scenario)
    after = parameters.years > BFS_HORIZON
    for name in CONSTANT_AFTER_2055:
        assert (parameters[name][after] == at_year(parameters, name, BFS_HORIZON)).all()


@pytest.mark.parametrize("scenario", SCENARIOS)
@pytest.mark.parametrize("sex", list(SEXES))
def test_life_expectancy_after_2055_is_the_cube_and_then_its_trend(scenario: str, sex: str) -> None:
    """2056 to 2075: the values of the cube. 2130: value 2075 + 55 times the mean yearly gain
    from 2065 to 2075, rounded to two decimals (half up); linear in between."""
    continuation = parameter_set()[f"life_expectancy_at_birth_{sex}_after_2055"]
    path = continuation.spec_for(scenario)
    assert isinstance(path, dict)
    cells: Any = cube("bfs_szenarien_2025_ziffern").select(
        {
            "Szenario-Variante": CUBE_SCENARIOS[scenario],
            "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
            "Geschlecht": SEXES[sex],
            "Alter": "0 Jahre",
            "Beobachtungseinheit": "Lebenserwartung im Alter x",
        }
    )
    years = cube("bfs_szenarien_2025_ziffern").dimensions["Jahr"]
    in_cube = {int(year): float(value) for year, value in zip(years, cells, strict=True)}
    assert sorted(path) == [*range(2056, 2076), 2130]
    for year in range(2056, 2076):
        assert path[year] == pytest.approx(in_cube[year], abs=1e-9)
    trend = path[2075] + 55 * (path[2075] - path[2065]) / 10
    assert abs(path[2130] - trend) <= 0.005 + 1e-9  # the trend, rounded to two decimals


def test_sex_ratio_at_birth_is_that_of_the_cube() -> None:
    """Boys per girl in the births of the scenarios, 2025 to 2055: the parameter to 3 decimals."""
    table = cube("bfs_szenarien_2025_einzelalter")
    ratio = parameter_set()["sex_ratio_at_birth"].value
    assert ratio is not None
    for scenario in CUBE_SCENARIOS.values():
        births = {}
        for sex in SEXES.values():
            cells: Any = table.select(
                {
                    "Szenario-Variante": scenario,
                    "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
                    "Geschlecht": sex,
                    "Alter": "Alter - Total",
                    "Beobachtungseinheit": "Lebendgeburten",
                }
            )
            years = table.dimensions["Jahr"]
            births[sex] = pd.Series(np.asarray(cells, dtype=float), index=[int(y) for y in years])
        in_cube = (births["Mann"] / births["Frau"]).loc[2025:BFS_HORIZON]
        assert np.abs(in_cube - ratio).max() < 0.0005


# --------------------------------------------------------------------------------------
# The table files
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("name", list(SCRIPT.TABLES))
def test_table_file_in_the_repository_is_what_the_script_builds(name: str) -> None:
    try:
        frame = SCRIPT.with_count_check(name)(REGISTRY, paths.REPO_ROOT)
    except ReferenceValueError as error:
        pytest.skip(f"Originaldatei nicht auf diesem Rechner: {error}")
    target = paths.REPO_ROOT / SCRIPT.TARGET_DIR / f"{name}.csv"
    assert target.read_bytes().decode("utf-8") == reference_csv(frame, SCRIPT.EXTRA_COLUMNS)


def test_method_report_gets_the_tables_and_charts_of_module_a(tmp_path: Path) -> None:
    written = build_docs(tmp_path / "_generated", tmp_path / "_variables.yml")
    names = {path.name for path in written}
    assert {
        "tables-base.md",
        "demography-results.md",
        "demography-life-expectancy.md",
        "demography-bfs.md",
        "demography-bfs-observed.md",
        "demography-deviation.md",
        "demography-pyramid.md",
    } <= names
    comparison = (tmp_path / "_generated" / "demography-bfs.md").read_text(encoding="utf-8")
    assert comparison.count("| ja |") == 9 and "nein" not in comparison
    parameters = (tmp_path / "_generated" / "parameters-base.md").read_text(encoding="utf-8")
    assert "amtlich bis 2055" in parameters
    assert "Annahme, setzt `total_fertility_rate` fort" in parameters
    # The note under the years after 2055 names every decision that shapes them.
    results = (tmp_path / "_generated" / "demography-results.md").read_text(encoding="utf-8")
    assert "(Entscheide A-3.1 bis A-3.3 und A-3.6)." in results
    life = (tmp_path / "_generated" / "demography-life-expectancy.md").read_text(encoding="utf-8")
    assert "(Entscheide A-3.3 und A-3.6)." in life
    # Every number of chapter A from a run exists; a missing key would show «?var» in the report.
    variables = read_yaml(tmp_path / "_variables.yml")["demography"]
    chapter = (paths.REPO_ROOT / "docs" / "methodenbericht" / "a-demografie.qmd").read_text(
        encoding="utf-8"
    )
    used = set(re.findall(r"\{\{< var demography\.(\w+) >\}\}", chapter))
    assert "remaining_life_expectancy_women_2029" in used
    assert used <= set(variables)


def test_every_table_of_module_a_has_a_file_of_the_script() -> None:
    folder = SCRIPT.TARGET_DIR.as_posix() + "/"
    files = {
        table.file for table in parameter_set().tables.values() if table.file.startswith(folder)
    }
    assert files == {(SCRIPT.TARGET_DIR / f"{name}.csv").as_posix() for name in SCRIPT.TABLES}


# --------------------------------------------------------------------------------------
# Scenario files and the official horizon (Entscheid Q-2.5, Entscheid Q-2.6)
# --------------------------------------------------------------------------------------


def _own_fertility(value: float) -> dict[str, Any]:
    decision = {"id": "entscheid_a_3_3", "at": "Entscheid A-3.3"}
    return {"value": value, "sources": [decision], "rationale": "Test", "set_by": "Projekt OpenAHV"}


def _scenario_file(tmp_path: Path, with_continuation: bool) -> Path:
    """A scenario with a fertility rate of 1.6, up to 2055 and (optionally) afterwards."""
    overrides = {"total_fertility_rate": {**_own_fertility(1.6), "kind": "assumption"}}
    if with_continuation:
        overrides["total_fertility_rate_after_2055"] = _own_fertility(1.6)
    content = {
        "schema_version": 1,
        "id": "more_births",
        "label": "Mehr Geburten",
        "description": "Test",
        "based_on": "base",
        "overrides": overrides,
    }
    return write_yaml(tmp_path / "more_births.yaml", content)


def test_results_name_the_last_official_year() -> None:
    assert run(inputs("base")).demography.official_until == BFS_HORIZON


def test_scenario_file_changes_the_run_before_and_after_the_horizon(tmp_path: Path) -> None:
    parameters = load_inputs(_scenario_file(tmp_path, with_continuation=True))
    rate = parameters["total_fertility_rate"]
    assert (rate[1:] == 1.6).all()  # one value: the years after the base year
    assert rate[0] == inputs("base")["total_fertility_rate"][0]  # the base year stays
    births = run(parameters).yearly["births"]
    base = run(inputs("base")).yearly["births"]
    assert births.loc[2030] > base.loc[2030] and births.loc[2100] > base.loc[2100]


def test_run_with_an_own_fertility_rate_is_official_in_no_year(tmp_path: Path) -> None:
    parameters = load_inputs(_scenario_file(tmp_path, with_continuation=True))
    assert run(parameters).demography.official_until == 2025  # the base year


def test_cli_runs_module_a_for_a_scenario_file(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(["run", "--scenario", str(_scenario_file(tmp_path, with_continuation=True))]) == 0
    output = capsys.readouterr().out
    assert "Modul A" in output


def test_cli_rejects_a_scenario_file_that_ends_at_the_horizon(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(["run", "--scenario", str(_scenario_file(tmp_path, with_continuation=False))]) == 1
    assert "gilt nur bis 2055" in capsys.readouterr().out
