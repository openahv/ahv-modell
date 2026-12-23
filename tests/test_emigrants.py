"""Claims that emigrants take with them (decision C-6.5)."""

from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model.benefits.emigrants import claim_of_an_emigrant, claims_of_emigrants
from ahv_model.demography import population_with_scenario_migration
from ahv_model.model import Results, load_inputs, run
from ahv_model.parameters import Override, Scenario, SourceRef, resolve
from ahv_model.web_export import inputs
from tests.helpers import load_script

OFFICIAL = ("base", "low", "high")
SOURCE = SourceRef(id="test", at="Tabelle T1, Zeile 2")


@cache
def with_migration(
    emigration: float | None = None,
    immigration: float | None = None,
    share: float | None = None,
    based_on: str = "base",
) -> Results:
    """A run whose migration reaches these levels in 2055 and 2130 (as on the website)."""
    overrides: dict[str, Override] = {}
    for name, level in (("emigration", emigration), ("immigration", immigration)):
        if level is not None:
            for parameter, year in ((name, 2055), (f"{name}_after_2055", 2130)):
                overrides[parameter] = Override(
                    support={year: level}, sources=[SOURCE], rationale="Test"
                )
    if share is not None:
        overrides["emigrant_claim_share"] = Override(
            value=share, sources=[SOURCE], rationale="Test"
        )
    scenario = Scenario(
        schema_version=1,
        id="test",
        label="Test",
        description="Test",
        based_on=based_on,  # pyright: ignore[reportArgumentType]
        overrides=overrides,
    )
    data = inputs()
    return run(resolve(data.parameter_set, scenario, data.tables))


@cache
def official(name: str = "base") -> Results:
    return run(load_inputs(name))


def in_percent(yearly: pd.DataFrame) -> pd.Series:
    return 100 * yearly["fund"] / yearly["expenditure"]


# ---- the formulas by hand -----------------------------------------------------------------------------------------


def test_the_claim_counts_the_possible_contribution_years() -> None:
    """λ = 0.38: nothing up to 21; at 43 half a career, 0.38 · 22/44 = 0.19; from 65 on 0.38."""
    claim = claim_of_an_emigrant(load_inputs("base"), 111)
    assert claim[[0, 20, 21, 43, 65, 90]] == pytest.approx([0, 0, 0, 0.19, 0.38, 0.38])


def test_claims_age_die_and_gain_the_additional_emigrants() -> None:
    """One sex, three ages, q = 0.1 at every age, claims 0, 0.5 and 1.

    Year 1: 100 leave at age 1: 100 · 0.5 · 0.95 = 47.5. Year 2: 47.5 · 0.9 = 42.75 at age 2 (the
    open class), and 10 fewer than in the scenario leave at age 2: −10 · 1 · 0.95 = −9.5, together
    33.25. Year 3: the open class keeps its members, 33.25 · 0.9 = 29.925."""
    additional = np.zeros((4, 1, 3))
    additional[0] = np.nan  # the flows of the base year are not computed
    additional[1, 0, 1], additional[2, 0, 2] = 100.0, -10.0
    claims = claims_of_emigrants(additional, np.full((4, 1, 3), 0.1), np.array([0.0, 0.5, 1.0]))
    assert claims[:, 0] == pytest.approx(
        np.array([[0, 0, 0], [0, 47.5, 0], [0, 0, 33.25], [0, 0, 29.925]])
    )


# ---- the value of λ -----------------------------------------------------------------------------------------------


def test_the_share_of_the_claims_is_that_of_its_rule() -> None:
    """The parameter holds the result of the script; December 2015 gives the same within 0.02."""
    script = load_script("anspruch_ausgewanderte")
    share = load_inputs("base").at_start("emigrant_claim_share")
    assert share == round(script.derivation(2025).share, 2)
    assert script.derivation(2015).share == pytest.approx(share, abs=0.02)


@pytest.mark.parametrize("name", OFFICIAL)
def test_the_claims_of_all_emigrants_explain_the_pensions_abroad_of_the_scenarios(
    name: str,
) -> None:
    """2100 all who emigrated before 2026 are over 95: the claims since 2026 and the share of the
    commuters 34 years before give the ratio abroad to Switzerland, which the model takes from
    the trend 2015 to 2025, on a tenth."""
    results, parameters = official(name), load_inputs(name)
    population = results.demography.population
    claims = claims_of_emigrants(
        population.emigrants,
        results.demography.inputs.death_probability,
        claim_of_an_emigrant(parameters, population.population.shape[2]),
    )
    pensioners, level = results.benefits.pensioners, results.benefits.pension_level
    stock = population.population
    rate = np.divide(pensioners, stock, out=np.zeros_like(stock), where=stock > 0)
    year = 2100 - 2025
    emigrants = (claims * rate * level)[year].sum() / (pensioners * level)[year].sum()
    yearly = results.yearly
    found = yearly["old_age_pensions_abroad"] / yearly["old_age_pensions_switzerland"]
    lag = int(parameters.at_start("commuter_pension_lag"))
    assert found.loc[2100] == pytest.approx(
        emigrants + yearly["commuter_share"].loc[2100 - lag], rel=0.1
    )


# ---- in the model -------------------------------------------------------------------------------------------------


@pytest.mark.parametrize("name", OFFICIAL)
def test_the_scenarios_of_the_bfs_have_no_claims_of_their_own(name: str) -> None:
    results = official(name)
    assert population_with_scenario_migration(load_inputs(name), results.demography) is None
    assert (results.yearly["old_age_pensions_abroad_emigrants"] == 0).all()


def test_more_emigration_gives_more_pensions_abroad_and_a_lower_fund() -> None:
    """60 000, 120 000 (scenario) and 180 000 emigrations. Before decision C-6.5 the fund stood
    at 461 instead of 27 percent of a year's expenditure in 2130 with 180 000. From 2035 on: an own
    path starts at the 133 829 measured in 2025 (decision Q-2.12), so in the first years more leave
    than in the scenario with either setting."""
    few, scenario, many = (
        with_migration(60_000.0).yearly,
        official().yearly,
        with_migration(180_000.0).yearly,
    )
    abroad = "old_age_pensions_abroad"
    assert (few[abroad].loc[2035:] < scenario[abroad].loc[2035:]).all()
    assert (scenario[abroad].loc[2030:] < many[abroad].loc[2030:]).all()
    assert (in_percent(few).loc[2035:] > in_percent(scenario).loc[2035:]).all()
    assert (in_percent(scenario).loc[2030:] > in_percent(many).loc[2030:]).all()


def test_only_the_claims_change_the_pensions_abroad() -> None:
    """The rest of the pensions abroad follows the migration of the scenario: up to the calibration
    it is that of the scenario itself."""
    many, scenario = with_migration(180_000.0).yearly, official().yearly
    rest = many["old_age_pensions_abroad"] - many["old_age_pensions_abroad_emigrants"]
    np.testing.assert_allclose(rest, scenario["old_age_pensions_abroad"], rtol=1e-9)


def test_who_comes_and_stays_draws_the_pension_in_switzerland() -> None:
    """More immigration alone leaves the number of emigrants, so the pensions abroad stay (within
    a fiftieth: others leave at other ages); with more emigration they rise."""
    abroad = "old_age_pensions_abroad"
    stay = with_migration(immigration=225_000.0).yearly[abroad]
    leave = with_migration(180_000.0, 225_000.0).yearly[abroad]
    np.testing.assert_allclose(stay, official().yearly[abroad], rtol=0.02)
    assert leave.loc[2100] > 1.2 * stay.loc[2100]


def test_the_additional_pensions_are_as_high_as_the_others_abroad() -> None:
    many, scenario = with_migration(180_000.0).yearly, official().yearly
    for sex in ("men", "women"):
        name = f"mean_pension_abroad_{sex}"
        np.testing.assert_allclose(many[name], scenario[name], rtol=1e-9)


@pytest.mark.parametrize("based_on", OFFICIAL)
def test_no_emigration_at_all_leaves_pensions_abroad(based_on: str) -> None:
    """At the upper end of the range of λ the claims that are missing stay below the pensions
    abroad of the scenario (below zero the run would stop)."""
    share = inputs().parameter_set["emigrant_claim_share"].slider
    assert share is not None
    yearly = with_migration(0.0, share=share.max, based_on=based_on).yearly
    assert (yearly["old_age_pensions_abroad"] > 0).all()


def test_the_claims_grow_with_their_share() -> None:
    low, high = (
        with_migration(180_000.0, share=share).yearly["old_age_pensions_abroad_emigrants"]
        for share in (0.2, 0.4)
    )
    np.testing.assert_allclose(high.loc[2026:], 2 * low.loc[2026:], rtol=1e-9)
