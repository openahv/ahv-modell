"""Children's pensions by the age of children and parents (Entscheid C-2.10)."""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pytest

from ahv_model import paths
from ahv_model.benefits.children import births_by_parent, children_by_age, claims
from ahv_model.demography import MEN, WOMEN
from ahv_model.model import Results, load_inputs, run
from ahv_model.parameters import ResolvedParameters
from ahv_model.reference_age import current_law_reference_ages


@cache
def inputs(name: str = "base") -> ResolvedParameters:
    if name == "base":
        return load_inputs(name)
    return load_inputs(paths.SCENARIOS_DIR / f"{name}.yaml")


@cache
def base() -> Results:
    return run(inputs())


def counted_claims(name: str, sex: int) -> dict[int, float]:
    parameters = inputs(name)
    outcome = base() if name == "base" else run(parameters, "actual")
    children = children_by_age(parameters, outcome.demography, 25)
    children[:, 1 - sex] = 0
    ages = current_law_reference_ages(parameters, children.shape[2])
    number = claims(parameters, children, ages, np.full(len(ages), 25.0))
    return dict(zip(parameters.years.tolist(), number.tolist(), strict=True))


@pytest.mark.parametrize(
    ("sex", "pensions"),
    [
        (MEN, {2015: 15_185, 2020: 18_359, 2025: 22_828}),
        (WOMEN, {2015: 1_201, 2020: 1_655, 2025: 2_093}),
    ],
)
def test_the_count_meets_the_pensions_of_the_statistics(sex: int, pensions: dict[int, int]) -> None:
    """Children's pensions in Switzerland by sex of the parent (BFS, cube 101), without a fit."""
    number = counted_claims("rueckrechnung_2015", sex)
    for year, value in pensions.items():
        assert number[year] == pytest.approx(value, rel=0.09), year


def test_children_of_one_cohort_of_fathers_by_hand() -> None:
    """Men aged 66 at the end of 2025 were 49 in 2008 when a child now aged 17 was born: 362 births
    in the table, less the fathers who died between 50 and 66."""
    outcome = base()
    children = children_by_age(inputs(), outcome.demography, 25)
    q = outcome.demography.inputs.death_probability[0, MEN]
    alive = np.prod(1 - q[50:67])
    assert children[0, MEN, 66, 17] == pytest.approx(362 * alive)
    assert 0.9 < alive < 0.95


def test_births_of_a_later_year_add_up_to_the_children_of_age_zero() -> None:
    births = births_by_parent(inputs(), base().demography, 24)
    newborn = base().demography.population.population[:, :, 0].sum(axis=1)
    for sex in (MEN, WOMEN):
        np.testing.assert_allclose(births[25:, sex].sum(axis=1), newborn[1:])


def test_claims_by_hand() -> None:
    """One father of 65 and one of 66, each with a child of 17 and one of 19. With the reference
    age 65 it is 2 · (1 + 0.8 · 0.84), with 65.5 the father of 65 counts half, with the age limit 18
    only the younger child counts."""
    children = np.zeros((1, 2, 111, 25))
    children[0, MEN, 65:67, [17, 19]] = 1
    ages = np.full((1, 2, 111), 65.0)
    both = 1 + 0.8 * 0.84
    parameters = inputs()
    assert claims(parameters, children, ages, np.array([25.0]))[0] == pytest.approx(2 * both)
    assert claims(parameters, children, ages + 0.5, np.array([25.0]))[0] == pytest.approx(
        1.5 * both
    )
    assert claims(parameters, children, ages, np.array([18.0]))[0] == pytest.approx(2)


def with_lever(name: str, value: float) -> ResolvedParameters:
    """The base case with another value from 2030 on."""
    parameters = inputs()
    path = np.where(parameters.years >= 2030, value, parameters[name])
    return replace(parameters, values={**parameters.values, name: path})


def test_the_pension_of_a_child_follows_the_new_pension_of_the_men() -> None:
    """Forty percent of the pension by income (Art. 35ter AHVG): the new pension of the men falls by
    0.0034 of 1.5912 a year up to 2040, together 3.2 percent, and so does each children's pension."""
    fixed = replace(
        inputs(),
        values={
            **inputs().values,
            "child_pension_follows_new_pension": np.zeros(len(inputs().years)),
            "amounts_from_two_year_ends": np.zeros(len(inputs().years)),
        },
    )
    moving = replace(
        fixed,
        values={**fixed.values, "child_pension_follows_new_pension": np.ones(len(inputs().years))},
    )

    def per_child(parameters: ResolvedParameters) -> np.ndarray:
        yearly = run(parameters).yearly
        return (yearly["child_pensions"] - yearly["spouse_supplements"]).to_numpy()

    ratio = per_child(moving) / per_child(fixed)
    assert ratio[2030 - 2025] == pytest.approx(1 - 5 * 0.0034 / 1.5912, abs=1e-5)
    assert ratio[2040 - 2025] == pytest.approx(1 - 15 * 0.0034 / 1.5912, abs=1e-5)


def test_neither_the_cap_nor_the_cut_of_early_drawing_touches_the_pension_of_a_child() -> None:
    """Both change the pension that is paid, not the one that belongs to the income."""
    before = base().yearly["child_pensions"]
    for name, value in (("couple_pension_cap_factor", 2.0), ("early_withdrawal_reduction_rate", 0)):
        after = run(with_lever(name, value)).yearly["child_pensions"]
        assert after.to_numpy() == pytest.approx(before.to_numpy()), name


def test_a_reference_age_of_66_ends_a_quarter_of_the_childrens_pensions() -> None:
    """Births by age of the parents: 23 to 25 percent of the children have a parent in the first
    year after 65 (counter-check: 21 to 24 percent). Without a reform nothing changes."""
    parameters = inputs()
    values = dict(parameters.values)
    rise = np.where(parameters.years >= 2030, 1.0, 0.0)
    for sex in ("men", "women"):
        values[f"reference_age_{sex}"] = parameters[f"reference_age_{sex}"] + rise
    later = run(replace(parameters, values=values)).yearly["child_pensions"]
    left = later / base().yearly["child_pensions"]
    assert left.loc[2026:2029].to_numpy() == pytest.approx(1)
    assert ((left.loc[2031:2070] > 0.74) & (left.loc[2031:2070] < 0.80)).all()
