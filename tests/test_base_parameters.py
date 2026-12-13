"""Values of ``parameters/base.yaml`` compared with their sources: BFS cubes and reference files.

Seven parameters of the population block (fertility, life expectancy, immigration, emigration)
are the yearly values of the BFS scenarios 2025 to 2055, copied into the YAML file. This test
compares them with the cubes on every run, for each of the three official scenarios and for every
year from 2025 to 2055. The cubes lie in ``data/raw/``; no figure is repeated here.
"""

from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.parameters import ParameterSet, evaluate, load_parameter_set
from ahv_model.px import PxTable, read_px
from ahv_model.reference import load_reference, raw_file
from ahv_model.sources import load_sources

TOLERANCE = 1e-9
FIRST_YEAR = 2025
LAST_YEAR = 2055
YEARS = np.arange(FIRST_YEAR, LAST_YEAR + 1)

SCENARIO_DIMENSION = "Szenario-Variante"
YEAR_DIMENSION = "Jahr"
CUBE_SCENARIOS = {
    "base": "Referenzszenario A-00-2025",
    "low": "'tiefes' Szenario C-00-2025",
    "high": "'hohes' Szenario B-00-2025",
}
"""Scenario of the parameter file -> value of ``Szenario-Variante`` in the cubes."""

RATES = "bfs_szenarien_2025_ziffern"
AGE_CLASSES = "bfs_szenarien_2025_altersklassen"
TOTAL_NATIONALITY = "Staatsangehörigkeit - Total"
FERTILITY = "Zusammengefasste Geburtenziffer"
LIFE_EXPECTANCY = "Lebenserwartung im Alter x"


def _rates(sex: str, age: str, unit: str) -> dict[str, str]:
    """Selection in the cube of the rates (Ziffern): everything but scenario and year."""
    return {
        "Staatsangehörigkeit (Kategorie)": TOTAL_NATIONALITY,
        "Geschlecht": sex,
        "Alter": age,
        "Beobachtungseinheit": unit,
    }


def _movement(unit: str) -> dict[str, str]:
    """Selection in the cube of the age classes: everything but scenario and year."""
    return {
        "Staatsangehörigkeit (Kategorie)": TOTAL_NATIONALITY,
        "Geschlecht": "Geschlecht - Total",
        "Altersklasse": "Altersklasse - Total",
        "Beobachtungseinheit": unit,
    }


SELECTIONS = {
    "total_fertility_rate": (RATES, _rates("Frau", "0 Jahre", FERTILITY)),
    "life_expectancy_at_birth_men": (RATES, _rates("Mann", "0 Jahre", LIFE_EXPECTANCY)),
    "life_expectancy_at_birth_women": (RATES, _rates("Frau", "0 Jahre", LIFE_EXPECTANCY)),
    "life_expectancy_at_65_men": (RATES, _rates("Mann", "65 Jahre", LIFE_EXPECTANCY)),
    "life_expectancy_at_65_women": (RATES, _rates("Frau", "65 Jahre", LIFE_EXPECTANCY)),
    "immigration": (AGE_CLASSES, _movement("Einwanderungen")),
    "emigration": (AGE_CLASSES, _movement("Auswanderungen")),
}
"""Parameter -> (source ID of the cube, fixed selection)."""
CASES = [(parameter, scenario) for parameter in SELECTIONS for scenario in CUBE_SCENARIOS]
"""7 parameters x 3 scenarios = 21 comparisons."""
PATH_CASES = [case for case in CASES if case[0] != "emigration"]
"""Emigration is a constant in every scenario; the other six parameters are time paths."""


def _ids(cases: list[tuple[str, str]]) -> list[str]:
    return [f"{parameter}-{scenario}" for parameter, scenario in cases]


@cache
def _parameter_set() -> ParameterSet:
    return load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE))


@cache
def _cube(source_id: str) -> PxTable:
    return read_px(raw_file(load_sources(paths.SOURCES_FILE), source_id, paths.REPO_ROOT))


def _cube_values(parameter: str, scenario: str) -> np.ndarray:
    """The values of the cube for the years 2025 to 2055: one number per year."""
    source_id, fixed = SELECTIONS[parameter]
    cube = _cube(source_id)
    held = {**fixed, SCENARIO_DIMENSION: CUBE_SCENARIOS[scenario]}
    assert [name for name in cube.dimensions if name not in held] == [YEAR_DIMENSION]
    series = np.asarray(cube.select(held))
    return series[[cube.index(YEAR_DIMENSION, str(year)) for year in YEARS]]


@pytest.mark.parametrize(("parameter", "scenario"), CASES, ids=_ids(CASES))
def test_parameter_equals_the_cube_in_every_year(parameter: str, scenario: str) -> None:
    in_file = evaluate(_parameter_set()[parameter].spec_for(scenario), YEARS)
    in_cube = _cube_values(parameter, scenario)
    differing = [
        f"{year}: Parameter {number!r}, Würfel {expected!r}"
        for year, number, expected in zip(YEARS, in_file, in_cube, strict=True)
        if not abs(number - expected) <= TOLERANCE
    ]
    assert differing == [], f"{parameter}, Szenario {scenario}: " + "; ".join(differing)


@pytest.mark.parametrize(("parameter", "scenario"), PATH_CASES, ids=_ids(PATH_CASES))
def test_the_last_support_year_is_the_official_horizon(parameter: str, scenario: str) -> None:
    spec = _parameter_set()[parameter].spec_for(scenario)
    assert isinstance(spec, dict)
    assert max(spec) == LAST_YEAR


@pytest.mark.parametrize("scenario", list(CUBE_SCENARIOS))
def test_emigration_is_a_constant_in_every_scenario(scenario: str) -> None:
    assert isinstance(_parameter_set()["emigration"].spec_for(scenario), float)


# --- parameters from sources of the BSV, compared with the reference files -----------------------
# The original files of the BSV lie only locally (not in the CI). The reference files written from
# them lie in the repository, so these comparisons run everywhere and catch typing errors in
# ``parameters/base.yaml`` (a check of the values against the reference files).

BSV_YEARS = np.arange(2026, 2041)
BSV_SCENARIOS = ["base", "low", "high"]
EXOGENOUS = [
    "inflation",
    "real_wage_growth",
    "structural_factor_men",
    "structural_factor_women",
    "vat_real_growth",
]
"""Parameters that carry the same name as their quantity in ``bsv_exogene_annahmen_2026.csv``."""


@cache
def _reference(name: str) -> pd.DataFrame:
    return load_reference(paths.REFERENCE_DIR / name)


def _percent(parameter: str, scenario: str, years: np.ndarray) -> np.ndarray:
    """The parameter (a share per year) in percent, as the BSV prints it."""
    return 100 * evaluate(_parameter_set()[parameter].spec_for(scenario), years)


@pytest.mark.parametrize("scenario", BSV_SCENARIOS)
def test_vat_growth_equals_the_tables_of_the_bsv_in_every_year(scenario: str) -> None:
    table = _reference("bsv_finanzperspektiven_2026.csv")
    rows = table[
        (table["quantity"] == "vat_growth")
        & (table["variant"] == "geltende_ordnung")
        & (table["price_basis"] == "konstante Preise 2025")
        & (table["scenario"] == scenario)
    ].set_index("year")["value"]
    assert list(rows.index) == list(BSV_YEARS)
    in_file = _percent("vat_real_growth", scenario, BSV_YEARS)
    np.testing.assert_allclose(in_file, rows.to_numpy(), rtol=0, atol=TOLERANCE)


@pytest.mark.parametrize("scenario", BSV_SCENARIOS)
@pytest.mark.parametrize("parameter", EXOGENOUS)
def test_parameter_equals_the_exogenous_assumptions_of_the_bsv(
    parameter: str, scenario: str
) -> None:
    table = _reference("bsv_exogene_annahmen_2026.csv")
    rows = table[(table["quantity"] == parameter) & (table["scenario"] == scenario)]
    assert sorted(rows["year"]) == [2026, 2027, 2028, 2029, 2030, 2040]
    for year, period, value in zip(rows["year"], rows["period"], rows["value"], strict=True):
        if period and parameter == "vat_real_growth":
            continue  # a mean over 2030-2039; the yearly values are compared with the tables above
        years = np.arange(2030, 2040) if period else np.array([year])
        in_file = _percent(parameter, scenario, years)
        np.testing.assert_allclose(in_file, float(value), rtol=0, atol=TOLERANCE, err_msg=str(year))


def _start_value(parameter: str) -> float:
    """The value of a parameter in the base scenario in 2025."""
    spec = _parameter_set()[parameter].spec_for("base")
    return float(evaluate(spec, np.array([2025]))[0])


def test_fund_and_debt_of_the_iv_equal_the_accounts_of_2025() -> None:
    accounts = _reference("ahv_betriebsrechnung_2015_2025.csv")
    capital = accounts[(accounts["quantity"] == "fund") & (accounts["year"] == 2025)]["value"]
    fund_start = _start_value("fund_start")
    assert [fund_start] == list(capital)
    tables = _reference("bsv_finanzperspektiven_2026.csv")
    at_start = tables[(tables["year"] == 2025) & (tables["variant"] == "geltende_ordnung")]
    fund = at_start[at_start["quantity"] == "fund"]["value"]
    without_debt = at_start[at_start["quantity"] == "fund_excl_iv_debt"]["value"]
    assert set(fund) == {round(fund_start)}  # the BSV rounds to millions
    debt = _start_value("iv_debt_to_ahv")
    assert set(fund.to_numpy() - without_debt.to_numpy()) == {round(debt)}
